import { makeDefaultCopy } from './data.js';
import { storeMode, supabase } from './store.js';

export async function generatePotionCopy(summary) {
  const fallback = makeDefaultCopy(summary);
  if (storeMode !== 'cloud') return { ...fallback, source: 'fallback', message: 'AI를 사용할 수 없어 기본 문구를 넣었습니다.' };
  try {
    const { data, error } = await supabase.functions.invoke('generate-potion-copy', { body: summary });
    if (error || !data || typeof data.title !== 'string' || typeof data.effect !== 'string') throw error || new Error('invalid result');
    const title = data.title.trim().slice(0, 40);
    const effect = data.effect.trim().slice(0, 160);
    if (!title || !effect) throw new Error('empty result');
    return { title, effect, source: 'gemini', message: 'AI 초안을 만들었습니다. 원하는 문구로 바꿀 수 있어요.' };
  } catch {
    return { ...fallback, source: 'fallback', message: 'AI 초안을 만들지 못해 기본 문구를 넣었습니다. 수정한 뒤 보관할 수 있어요.' };
  }
}
