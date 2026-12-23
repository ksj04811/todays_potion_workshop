import { createClient } from 'npm:@supabase/supabase-js@2';

function getKey(name: string, legacy: string) {
  try { return JSON.parse(Deno.env.get(name) || '{}').default || Deno.env.get(legacy); }
  catch { return Deno.env.get(legacy); }
}
function headers(req: Request) {
  const origin = req.headers.get('origin') || '';
  const allowed = (Deno.env.get('APP_ORIGINS') || 'http://localhost:5173').split(',').map(value => value.trim());
  return { 'Access-Control-Allow-Origin': allowed.includes(origin) ? origin : allowed[0],
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Content-Type': 'application/json', 'Vary': 'Origin' };
}
function respond(req: Request, status: number, value: unknown) {
  return new Response(JSON.stringify(value), { status, headers: headers(req) });
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: headers(req) });
  if (req.method !== 'POST') return respond(req, 405, { error: 'method_not_allowed' });
  const authorization = req.headers.get('authorization');
  if (!authorization) return respond(req, 401, { error: 'sign_in_required' });
  const url = Deno.env.get('SUPABASE_URL')!;
  const client = createClient(url, getKey('SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: authorization } },
  });
  const { data: userData, error: userError } = await client.auth.getUser();
  if (userError || !userData.user) return respond(req, 401, { error: 'sign_in_required' });

  const admin = createClient(url, getKey('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY')!);
  const userId = userData.user.id;
  try {
    for (const bucket of ['potion-photos', 'potion-media']) {
      while (true) {
        const { data: objects, error: listError } = await admin.storage.from(bucket).list(userId, { limit: 100 });
        if (listError) throw listError;
        if (!objects?.length) break;
        const paths = objects.map(object => `${userId}/${object.name}`);
        const { error: removeError } = await admin.storage.from(bucket).remove(paths);
        if (removeError) throw removeError;
      }
    }
    const { error: potionsError } = await admin.from('potions').delete().eq('owner_id', userId);
    if (potionsError) throw potionsError;
    const { error: requestsError } = await admin.from('ai_requests').delete().eq('owner_id', userId);
    if (requestsError) throw requestsError;
    const { error: profileError } = await admin.auth.admin.updateUserById(userId, {
      user_metadata: { ...userData.user.user_metadata, workshop_name: null, workshop_theme: null },
    });
    if (profileError) throw profileError;
    return respond(req, 200, { reset: true });
  } catch { return respond(req, 500, { error: 'reset_failed' }); }
});
