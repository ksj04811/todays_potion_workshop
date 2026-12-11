import { createClient } from 'npm:@supabase/supabase-js@2';

const emotions = new Set(['잔잔함', '기쁨', '설렘', '나른함', '무거움']);
const keys = ['berry', 'leaf', 'flower'] as const;
const names: Record<string, string> = { berry: '밤그늘 열매', leaf: '은빛 잎', flower: '달꽃' };
const actions: Record<string, string> = { berry: '빻기', leaf: '자르기', flower: '추출하기' };

function headers(req: Request) {
  const origin = req.headers.get('origin') || '';
  const allowed = (Deno.env.get('APP_ORIGINS') || 'http://localhost:5173').split(',').map(value => value.trim());
  return {
    'Access-Control-Allow-Origin': allowed.includes(origin) ? origin : allowed[0],
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Content-Type': 'application/json',
    'Vary': 'Origin',
  };
}
function respond(req: Request, status: number, value: unknown) {
  return new Response(JSON.stringify(value), { status, headers: headers(req) });
}
function publishableKey() {
  try { return JSON.parse(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS') || '{}').default || Deno.env.get('SUPABASE_ANON_KEY'); }
  catch { return Deno.env.get('SUPABASE_ANON_KEY'); }
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: headers(req) });
  if (req.method !== 'POST') return respond(req, 405, { error: 'method_not_allowed' });
  const authorization = req.headers.get('authorization');
  if (!authorization) return respond(req, 401, { error: 'sign_in_required' });
  const client = createClient(Deno.env.get('SUPABASE_URL')!, publishableKey()!, {
    global: { headers: { Authorization: authorization } },
  });
  const { data: userData, error: userError } = await client.auth.getUser();
  if (userError || !userData.user) return respond(req, 401, { error: 'sign_in_required' });
  let body: Record<string, unknown>;
  try { body = await req.json(); }
  catch { return respond(req, 400, { error: 'invalid_json' }); }
  const palette = body.palette;
  const emotion = body.emotion;
  const ingredientCounts = body.ingredients;
  if (!Array.isArray(palette) || palette.length < 1 || palette.length > 3 ||
      !palette.every(color => typeof color === 'string' && /^#[0-9a-fA-F]{6}$/.test(color)) ||
      typeof emotion !== 'string' || !emotions.has(emotion) ||
      !ingredientCounts || typeof ingredientCounts !== 'object' || Array.isArray(ingredientCounts)) {
    return respond(req, 400, { error: 'invalid_summary' });
  }
  const counts = ingredientCounts as Record<string, unknown>;
  if (!keys.every(key => Number.isInteger(counts[key]) && Number(counts[key]) >= 0 && Number(counts[key]) <= 6) ||
      keys.reduce((sum, key) => sum + Number(counts[key]), 0) < 1 ||
      keys.reduce((sum, key) => sum + Number(counts[key]), 0) > 6) {
    return respond(req, 400, { error: 'invalid_ingredients' });
  }
  const apiKey = Deno.env.get('GEMINI_API_KEY');
  if (!apiKey) return respond(req, 503, { error: 'ai_unconfigured' });
  const { data: claimed, error: claimError } = await client.rpc('claim_ai_request');
  if (claimError) return respond(req, 500, { error: 'quota_check_failed' });
  if (!claimed) return respond(req, 429, { error: 'daily_limit' });
  const ingredientText = keys.filter(key => Number(counts[key]) > 0)
    .map(key => `${names[key]} ${counts[key]}개 (${actions[key]})`).join(', ');
  const prompt = `당신은 하루를 돌아보는 판타지 일기 공방의 작가입니다. 아래 요약만 사용해 한국어 포션 이름과 허구적인 효과 설명을 한 개씩 새로 만드세요. 의료적 효능, 치료, 진단을 약속하지 마세요. 이름은 4~24자, 효과는 15~100자로 따뜻하고 구체적으로 쓰세요. 사진이나 일기 원문은 제공되지 않았습니다.\n사진의 대표색: ${palette.join(', ')}\n감정: ${emotion}\n재료와 가공: ${ingredientText}`;
  const schema = { type: 'object', properties: { title: { type: 'string' }, effect: { type: 'string' } }, required: ['title', 'effect'] };
  try {
    const response = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey, 'Api-Revision': '2026-05-20' },
      signal: AbortSignal.timeout(15000),
      body: JSON.stringify({ model: 'gemini-3.1-flash-lite', store: false, input: prompt,
        generation_config: { max_output_tokens: 300, thinking_level: 'minimal' },
        response_format: { type: 'text', mime_type: 'application/json', schema } }),
    });
    if (!response.ok) return respond(req, response.status === 429 ? 429 : 502, { error: 'ai_unavailable' });
    const result = await response.json();
    const output = JSON.parse(result.output_text);
    const title = String(output.title || '').trim().slice(0, 40);
    const effect = String(output.effect || '').trim().slice(0, 160);
    if (!title || !effect) throw new Error('empty');
    return respond(req, 200, { title, effect });
  } catch { return respond(req, 502, { error: 'ai_unavailable' }); }
});
