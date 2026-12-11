import { storeMode, supabase } from './store.js';

export async function generatePotionCopy(summary) {
  if (storeMode !== 'cloud') return { title: '', effect: '', source: 'fallback', message: '체험 모드: AI 사용 불가. 직접 입력해 주세요.' };
  try {
    const { data, error } = await supabase.functions.invoke('generate-potion-copy', { body: summary });
    if (error || !data || typeof data.title !== 'string' || typeof data.effect !== 'string') throw error || new Error('invalid result');
    const title = data.title.trim().slice(0, 40);
    const effect = data.effect.trim().slice(0, 160);
    if (!title || !effect) throw new Error('empty result');
    return { title, effect, source: 'gemini', message: '' };
  } catch {
    return { title: '', effect: '', source: 'fallback', message: 'AI 생성 실패. 직접 입력해 주세요.' };
  }
}
