import { createClient } from '@supabase/supabase-js';

const projectUrl = import.meta.env.VITE_SUPABASE_URL;
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const cabinetPreview = import.meta.env.DEV && new URLSearchParams(window.location.search).get('preview') === 'cabinet';
export const storeMode = cabinetPreview ? 'demo' : projectUrl && publishableKey ? 'cloud' : import.meta.env.DEV ? 'demo' : 'unconfigured';
export const supabase = storeMode === 'cloud' ? createClient(projectUrl, publishableKey, {
  auth: { flowType: 'pkce', autoRefreshToken: true, persistSession: true, detectSessionInUrl: true },
}) : null;

const dbName = cabinetPreview ? 'todays-potion-workshop-cabinet-preview' : 'todays-potion-workshop-demo';
const demoProfileKey = cabinetPreview ? 'todays-potion-workshop-cabinet-preview-profile' : 'todays-potion-workshop-profile';
const workshopThemes = new Set(['summer', 'spring', 'autumn', 'winter']);

function validWorkshopProfile(value) {
  const name = typeof value?.name === 'string' ? value.name.trim() : '';
  const theme = value?.theme;
  return name && name.length <= 24 && workshopThemes.has(theme) ? { name, theme } : null;
}
function openDemoDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(dbName, 1);
    request.onupgradeneeded = () => request.result.createObjectStore('potions', { keyPath: 'id' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
async function demoRequest(method, value) {
  const db = await openDemoDb();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction('potions', method === 'getAll' ? 'readonly' : 'readwrite');
      const store = transaction.objectStore('potions');
      const request = method === 'put' ? store.put(value) : method === 'delete' ? store.delete(value) : store.getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
      transaction.onerror = () => reject(transaction.error);
    });
  } finally { db.close(); }
}

export async function currentUser() {
  if (storeMode === 'demo') return { id: 'local-demo', email: '이 브라우저의 체험 기록' };
  if (storeMode !== 'cloud') return null;
  const { data, error } = await supabase.auth.getUser();
  if (error && error.name !== 'AuthSessionMissingError') throw error;
  return data.user || null;
}

export function readWorkshopProfile(user) {
  if (storeMode === 'demo') {
    try { return validWorkshopProfile(JSON.parse(localStorage.getItem(demoProfileKey))); }
    catch { return null; }
  }
  if (storeMode !== 'cloud' || !user) return null;
  return validWorkshopProfile({
    name: user.user_metadata?.workshop_name,
    theme: user.user_metadata?.workshop_theme,
  });
}

export async function saveWorkshopProfile(profile, user) {
  const valid = validWorkshopProfile(profile);
  if (!valid) throw new Error('이름과 공방 분위기를 확인해 주세요.');
  if (storeMode === 'demo') {
    localStorage.setItem(demoProfileKey, JSON.stringify(valid));
    return valid;
  }
  if (!user || !supabase) throw new Error('Google로 로그인한 뒤 등록해 주세요.');
  const { error } = await supabase.auth.updateUser({ data: {
    workshop_name: valid.name,
    workshop_theme: valid.theme,
  } });
  if (error) throw new Error('공방 등록을 저장하지 못했어요. 다시 시도해 주세요.');
  return valid;
}

export async function signIn() {
  if (!supabase) throw new Error('서버 설정이 필요합니다.');
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: window.location.origin + window.location.pathname, scopes: 'openid email profile' },
  });
  if (error) throw error;
}

export async function signOut() {
  if (!supabase) return;
  const { error } = await supabase.auth.signOut({ scope: 'local' });
  if (error) throw error;
}

export async function savePotion(record, user) {
  if (storeMode === 'unconfigured') throw new Error('서버 설정이 필요합니다.');
  if (storeMode === 'demo') {
    const photo = record.record_items.find(item => item.kind === 'photo');
    const saved = { ...record, owner_id: user.id, photo_blob: photo?.blob || null, photo_path: null };
    await demoRequest('put', saved);
    return saved;
  }
  if (!user) throw new Error('로그인 후 보관할 수 있습니다.');
  const uploaded = [];
  let photoPath = null;
  const items = [];
  try {
    for (const item of record.record_items) {
      const { blob, ...saved } = item;
      if (blob) {
        const photo = item.kind === 'photo';
        const bucket = photo ? 'potion-photos' : 'potion-media';
        const extension = (photo && blob.type === 'image/jpeg' ? 'jpg' : item.name?.split('.').pop() || 'bin').replace(/[^a-z0-9]/gi, '').slice(0, 12) || 'bin';
        const path = `${user.id}/${record.id}-${item.id}-${crypto.randomUUID()}.${extension}`;
        const { error } = await supabase.storage.from(bucket).upload(path, blob, {
          contentType: blob.type || 'application/octet-stream', upsert: false, cacheControl: '3600',
        });
        if (error) throw new Error('첨부 파일 저장에 실패했어요. 다시 시도해 주세요.');
        uploaded.push({ bucket, path });
        saved[photo ? 'photo_path' : 'media_path'] = path;
        if (photo && !photoPath) photoPath = path;
      }
      items.push(saved);
    }
  } catch (error) {
    for (const { bucket, path } of uploaded) await supabase.storage.from(bucket).remove([path]);
    throw error;
  }
  const row = { ...record, record_items: items, owner_id: user.id, photo_path: photoPath };
  const { data, error: insertError } = await supabase.from('potions').insert(row).select().single();
  if (insertError) {
    const { data: existing } = await supabase.from('potions').select('*').eq('id', record.id).maybeSingle();
    for (const { bucket, path } of uploaded) await supabase.storage.from(bucket).remove([path]);
    if (existing) return existing;
    throw new Error('기록 저장에 실패했어요. 다시 시도해 주세요.');
  }
  return data;
}

export async function listPotions(user) {
  if (storeMode === 'demo') return (await demoRequest('getAll')).sort((a, b) => b.created_at.localeCompare(a.created_at));
  if (!user || !supabase) return [];
  const { data, error } = await supabase.from('potions').select('*').order('created_at', { ascending: false });
  if (error) throw error;
  return data;
}

export async function setPotionFavorite(record, isFavorite, user) {
  if (storeMode === 'demo') {
    const saved = { ...record, is_favorite: isFavorite };
    await demoRequest('put', saved);
    return saved;
  }
  if (!user || !supabase) throw new Error('로그인 후 즐겨찾기를 바꿀 수 있습니다.');
  const { data, error } = await supabase.from('potions')
    .update({ is_favorite: isFavorite })
    .eq('id', record.id)
    .eq('owner_id', user.id)
    .select('is_favorite')
    .single();
  if (error) throw new Error('즐겨찾기를 저장하지 못했어요. 다시 시도해 주세요.');
  return { ...record, is_favorite: data.is_favorite };
}

export async function updatePotionCopy(record, title, effect, user) {
  const nextTitle = title.trim();
  const nextEffect = effect.trim();
  if (!nextTitle || nextTitle.length > 40 || !nextEffect || nextEffect.length > 160) {
    throw new Error('포션 이름과 효과를 확인해 주세요.');
  }
  if (storeMode === 'demo') {
    const saved = { ...record, title: nextTitle, effect: nextEffect };
    await demoRequest('put', saved);
    return saved;
  }
  if (!user || !supabase) throw new Error('로그인 후 수정할 수 있습니다.');
  const { data, error } = await supabase.from('potions')
    .update({ title: nextTitle, effect: nextEffect })
    .eq('id', record.id)
    .eq('owner_id', user.id)
    .select('title,effect')
    .single();
  if (error) throw new Error('포션 정보를 저장하지 못했어요. 다시 시도해 주세요.');
  return { ...record, title: data.title, effect: data.effect };
}

export async function updatePotionRecordItems(record, recordItems, user) {
  if (!recordItems.length || recordItems.length > 8) throw new Error('기록은 1개부터 8개까지 저장할 수 있어요.');
  const first = recordItems[0];
  const fields = { record_date: first.date || record.record_date, record_time: first.time || record.record_time,
    emotion: first.mood || record.emotion, story: first.story || '' };
  if (storeMode === 'demo') {
    const photo = recordItems.find(item => item.kind === 'photo');
    const saved = { ...record, ...fields, record_items: recordItems, photo_blob: photo?.blob || null, photo_path: null };
    await demoRequest('put', saved);
    return saved;
  }
  if (!user || !supabase) throw new Error('로그인 후 수정할 수 있습니다.');
  const uploaded = [];
  const items = [];
  try {
    for (const item of recordItems) {
      const { blob, ...saved } = item;
      if (blob) {
        const photo = item.kind === 'photo';
        const bucket = photo ? 'potion-photos' : 'potion-media';
        const extension = (photo && blob.type === 'image/jpeg' ? 'jpg' : item.name?.split('.').pop() || 'bin').replace(/[^a-z0-9]/gi, '').slice(0, 12) || 'bin';
        const path = `${user.id}/${record.id}-${item.id}-${crypto.randomUUID()}.${extension}`;
        const { error } = await supabase.storage.from(bucket).upload(path, blob, { contentType: blob.type || 'application/octet-stream', upsert: false, cacheControl: '3600' });
        if (error) throw new Error('수정한 첨부 파일을 저장하지 못했어요.');
        saved[photo ? 'photo_path' : 'media_path'] = path;
        uploaded.push({ bucket, path });
      }
      items.push(saved);
    }
    const photoPath = items.find(item => item.kind === 'photo' && item.photo_path)?.photo_path || null;
    const { data, error } = await supabase.from('potions').update({ ...fields, record_items: items, photo_path: photoPath })
      .eq('id', record.id).eq('owner_id', user.id).select().single();
    if (error) throw new Error('기록을 수정하지 못했어요. 다시 시도해 주세요.');
    const oldPaths = [record.photo_path && ['potion-photos', record.photo_path],
      ...(record.record_items || []).flatMap(item => [item.photo_path && ['potion-photos', item.photo_path], item.media_path && ['potion-media', item.media_path]])].filter(Boolean);
    const kept = new Set(items.flatMap(item => [item.photo_path, item.media_path]).filter(Boolean));
    for (const [bucket, path] of oldPaths) if (!kept.has(path)) await supabase.storage.from(bucket).remove([path]);
    return data;
  } catch (error) {
    for (const { bucket, path } of uploaded) await supabase.storage.from(bucket).remove([path]);
    throw error;
  }
}

export async function photoUrlFor(record) {
  if (record.photo_blob) return URL.createObjectURL(record.photo_blob);
  if (!record.photo_path || !supabase) return null;
  const { data, error } = await supabase.storage.from('potion-photos').download(record.photo_path);
  if (error) throw new Error('사진을 불러오지 못했어요.');
  return URL.createObjectURL(data);
}

export async function itemUrlFor(item) {
  if (item.blob) return URL.createObjectURL(item.blob);
  const path = item.photo_path || item.media_path;
  if (!path || !supabase) return null;
  const bucket = item.photo_path ? 'potion-photos' : 'potion-media';
  const { data, error } = await supabase.storage.from(bucket).download(path);
  if (error) throw new Error('첨부 파일을 불러오지 못했어요.');
  return URL.createObjectURL(data);
}

export async function removePotion(record) {
  if (storeMode === 'demo') { await demoRequest('delete', record.id); return; }
  if (!supabase) throw new Error('서버 설정이 필요합니다.');
  const { error } = await supabase.from('potions').delete().eq('id', record.id);
  if (error) throw error;
  const photos = [...new Set([record.photo_path, ...(record.record_items || []).map(item => item.photo_path)].filter(Boolean))];
  const media = [...new Set((record.record_items || []).map(item => item.media_path).filter(Boolean))];
  let failed = false;
  for (const [bucket, paths] of [['potion-photos', photos], ['potion-media', media]]) {
    if (!paths.length) continue;
    const { error: removeError } = await supabase.storage.from(bucket).remove(paths);
    if (removeError) failed = true;
  }
  if (failed) throw new Error('포션은 삭제됐지만 첨부 파일 삭제에 실패했습니다. 계정 삭제로 남은 파일을 정리할 수 있습니다.');
}

export async function removeAccount() {
  if (storeMode === 'demo') {
    for (const record of await demoRequest('getAll')) await demoRequest('delete', record.id);
    localStorage.removeItem(demoProfileKey);
    return;
  }
  if (!supabase) throw new Error('서버 설정이 필요합니다.');
  const { error } = await supabase.functions.invoke('delete-account');
  if (error) throw new Error('계정 삭제에 실패했어요. 잠시 후 다시 시도해 주세요.');
  await supabase.auth.signOut({ scope: 'local' });
}
