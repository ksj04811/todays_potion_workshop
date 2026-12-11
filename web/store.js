import { createClient } from '@supabase/supabase-js';

const projectUrl = import.meta.env.VITE_SUPABASE_URL;
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const storeMode = projectUrl && publishableKey ? 'cloud' : import.meta.env.DEV ? 'demo' : 'unconfigured';
export const supabase = storeMode === 'cloud' ? createClient(projectUrl, publishableKey, {
  auth: { flowType: 'pkce', autoRefreshToken: true, persistSession: true, detectSessionInUrl: true },
}) : null;

const dbName = 'todays-potion-workshop-demo';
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

export async function savePotion(record, photoBlob, user) {
  if (storeMode === 'unconfigured') throw new Error('서버 설정이 필요합니다.');
  if (storeMode === 'demo') {
    const saved = { ...record, owner_id: user.id, photo_blob: photoBlob, photo_path: null };
    await demoRequest('put', saved);
    return saved;
  }
  if (!user) throw new Error('로그인 후 보관할 수 있습니다.');
  const photoPath = `${user.id}/${record.id}-${crypto.randomUUID()}.jpg`;
  const { error: uploadError } = await supabase.storage.from('potion-photos').upload(photoPath, photoBlob, {
    contentType: 'image/jpeg', upsert: false, cacheControl: '3600',
  });
  if (uploadError) throw new Error('사진 저장에 실패했어요. 다시 시도해 주세요.');
  const row = { ...record, owner_id: user.id, photo_path: photoPath };
  const { data, error: insertError } = await supabase.from('potions').insert(row).select().single();
  if (insertError) {
    const { data: existing } = await supabase.from('potions').select('*').eq('id', record.id).maybeSingle();
    await supabase.storage.from('potion-photos').remove([photoPath]);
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

export async function photoUrlFor(record) {
  if (record.photo_blob) return URL.createObjectURL(record.photo_blob);
  if (!record.photo_path || !supabase) return null;
  const { data, error } = await supabase.storage.from('potion-photos').download(record.photo_path);
  if (error) throw new Error('사진을 불러오지 못했어요.');
  return URL.createObjectURL(data);
}

export async function removePotion(record) {
  if (storeMode === 'demo') { await demoRequest('delete', record.id); return; }
  if (!supabase) throw new Error('서버 설정이 필요합니다.');
  const { error } = await supabase.from('potions').delete().eq('id', record.id);
  if (error) throw error;
  if (record.photo_path) {
    const { error: imageError } = await supabase.storage.from('potion-photos').remove([record.photo_path]);
    if (imageError) throw new Error('포션은 삭제됐지만 사진 삭제에 실패했습니다. 계정 삭제로 남은 사진을 정리할 수 있습니다.');
  }
}

export async function removeAccount() {
  if (storeMode === 'demo') {
    for (const record of await demoRequest('getAll')) await demoRequest('delete', record.id);
    return;
  }
  if (!supabase) throw new Error('서버 설정이 필요합니다.');
  const { error } = await supabase.functions.invoke('delete-account');
  if (error) throw new Error('계정 삭제에 실패했어요. 잠시 후 다시 시도해 주세요.');
  await supabase.auth.signOut({ scope: 'local' });
}
