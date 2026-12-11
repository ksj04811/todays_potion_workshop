import { analyzePhoto } from './colors.js';
import { ingredients, describeIngredients, makeDefaultCopy } from './data.js';
import { generatePotionCopy } from './ai.js';
import { storeMode, supabase, currentUser, readWorkshopProfile, saveWorkshopProfile, signIn, signOut, savePotion, listPotions, photoUrlFor, itemUrlFor, removePotion, removeAccount } from './store.js';
import { createMailbox } from './mailbox.js';
import { mediaKinds, ingredientFor, ingredientCounts, usableUrl } from './media.js';

const $ = id => document.getElementById(id);
const screenNames = ['registration', 'home', 'journal', 'ingredients', 'process', 'brew', 'result', 'cabinet', 'mailbox'];
const state = {
  user: null, profile: null, screen: 'registration', photoBlob: null, photoUrl: null, photoName: '', photoPalette: [], palette: [], photoReadId: 0,
  entries: [], counts: { berry: 0, leaf: 0, flower: 0, feather: 0 }, order: [], processIndex: 0, processProgress: 0,
  stirAngle: null, stirDistance: 0, brewDone: false, draftId: null, dirty: false, aiSource: 'fallback',
  potions: [], cabinetPage: 0, selectedPotion: null, detailUrls: [], soundOn: localStorage.getItem('potion-sound') !== 'off',
};
let toastTimer;
let audioContext;
let flowerTimer;
const mailbox = createMailbox({ getUser: () => state.user, getProfile: () => state.profile, showScreen, showToast });

function showToast(message) {
  const toast = $('toast');
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.hidden = true; }, 4500);
}

function loadArt(section) {
  section.querySelectorAll('img[data-src]').forEach(img => {
    if (img.dataset.fallbackSrc) img.addEventListener('error', () => {
      if (img.src.endsWith(img.dataset.fallbackSrc)) return;
      img.src = img.dataset.fallbackSrc;
    });
    img.src = img.dataset.src;
    img.removeAttribute('data-src');
  });
  if (section.id === 'journalScreen') {
    $('bookPageOne').style.backgroundImage = "url('/candlelit/book-left.webp')";
    $('bookPageTwo').style.backgroundImage = "url('/candlelit/book-right.webp')";
  }
  if (section.classList.contains('desk-screen')) section.style.backgroundImage = "url('/candlelit/desk.webp')";
  if (section.id === 'brewScreen') section.style.backgroundImage = "url('/candlelit/workshop.webp')";
}

function showScreen(name) {
  if (state.screen === 'mailbox' && name !== 'mailbox') mailbox.releasePhotos();
  for (const item of screenNames) {
    const section = $(`${item}Screen`);
    section.hidden = item !== name;
    if (item === name) loadArt(section);
  }
  state.screen = name;
  $('cabinetNav').hidden = !state.profile || name === 'home' || name === 'registration';
  window.scrollTo({ top: 0, behavior: 'instant' });
  const heading = $(`${name}Heading`) || $('homeTitle');
  heading?.focus?.({ preventScroll: true });
}

function leavingDraft() {
  if (!state.dirty) return true;
  if (!window.confirm('아직 보관하지 않은 포션이 있어요. 화면을 떠날까요?')) return false;
  state.dirty = false;
  return true;
}

function dateTimeDefaults() {
  const now = new Date();
  const pad = n => String(n).padStart(2, '0');
  $('recordDate').value = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  $('recordTime').value = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

function clearPhoto() {
  if (state.photoUrl) URL.revokeObjectURL(state.photoUrl);
  state.photoBlob = null; state.photoUrl = null; state.photoName = ''; state.photoPalette = []; state.palette = [];
  $('photoPreview').hidden = true;
  $('photoPreview').removeAttribute('src');
  $('photoPlaceholder').hidden = false;
  $('photoReplace').hidden = true;
  $('photoFilename').textContent = '사진 없이 시작하면 글이 첫 재료가 돼요.';
  $('journalPalette').replaceChildren();
  $('photoError').textContent = '';
}

function resetDraft() {
  state.photoReadId++;
  clearPhoto();
  state.entries = [];
  state.counts = { berry: 0, leaf: 0, flower: 0, feather: 0 };
  state.order = []; state.processIndex = 0; state.processProgress = 0;
  state.stirDistance = 0; state.brewDone = false;
  state.draftId = crypto.randomUUID(); state.dirty = false; state.aiSource = 'fallback';
  $('recordStory').value = '';
  $('recordWeather').value = '';
  $('recordCompanions').value = '';
  $('entryKind').value = 'photo';
  $('entryFile').value = '';
  $('entryUrl').value = '';
  $('entryStory').value = '';
  $('entryWeather').value = '';
  $('entryCompanions').value = '';
  $('entryError').textContent = '';
  updateEntryFields();
  $('aiConsent').checked = false;
  document.querySelector('input[name="emotion"][value="잔잔함"]').checked = true;
  dateTimeDefaults();
  $('entryTime').value = $('recordTime').value;
  renderEntryList();
  $('prepareButton').disabled = true;
  setBookPage(1);
  $('saveError').textContent = '';
  $('aiStatus').textContent = '';
}

function clearPrivateView() {
  state.dirty = false;
  resetDraft();
  state.potions = [];
  state.selectedPotion = null;
  $('cabinetGrid').replaceChildren();
  $('potionDetail').hidden = true;
  releaseDetailPhoto();
  mailbox.clear();
}

function newPotion() {
  if (storeMode === 'unconfigured') { showToast('서버 설정 후 시작할 수 있습니다.'); return; }
  if (storeMode === 'cloud' && !state.user) { openAccount(); return; }
  if (!state.profile) { showScreen('registration'); return; }
  if (!leavingDraft()) return;
  resetDraft();
  showScreen('journal');
}

function setBookPage(page) {
  $('book').dataset.page = String(page);
  $('bookProgress').textContent = `${page} / 2`;
  $('bookBack').textContent = page === 1 ? '공방으로' : '이전 쪽';
  $('bookNext').textContent = page === 1 ? '다음 쪽' : '재료 확인하기';
}

function renderSwatches(container, palette) {
  container.replaceChildren();
  for (const color of palette) {
    const swatch = document.createElement('span');
    swatch.className = 'swatch';
    swatch.style.backgroundColor = color;
    swatch.title = color;
    container.append(swatch);
  }
}

async function choosePhoto(file) {
  if (!file) return;
  const reading = ++state.photoReadId;
  $('photoError').textContent = '';
  $('photoFilename').textContent = '사진의 색을 살펴보고 있어요…';
  try {
    const result = await analyzePhoto(file);
    if (reading !== state.photoReadId) { URL.revokeObjectURL(result.previewUrl); return; }
    clearPhoto();
    state.photoBlob = result.blob;
    state.photoUrl = result.previewUrl;
    state.photoName = file.name;
    state.photoPalette = result.palette;
    state.palette = result.palette;
    state.dirty = true;
    $('photoPreview').src = result.previewUrl;
    $('photoPreview').hidden = false;
    $('photoPlaceholder').hidden = true;
    $('photoReplace').hidden = false;
    $('photoFilename').textContent = `${file.name} · 보관용 ${Math.round(result.blob.size / 1024)}KB`;
    renderSwatches($('journalPalette'), state.palette);
    renderEntryList();
  } catch (error) {
    if (reading !== state.photoReadId) return;
    $('photoFilename').textContent = state.photoBlob ? `${state.photoName} · 이전 사진을 유지했어요.` : '사진을 다시 골라주세요.';
    $('photoError').textContent = error.message || '사진을 읽지 못했어요.';
  }
}

function readRecord() {
  const first = getEntries()[0];
  return {
    record_date: $('recordDate').value,
    record_time: first?.time || $('recordTime').value,
    emotion: first?.mood || '잔잔함',
    story: first?.story || '',
  };
}

function primaryEntry() {
  const story = $('recordStory').value.trim();
  if (!state.photoBlob && !story) return null;
  return {
    id: 'primary', kind: state.photoBlob ? 'photo' : 'text', story,
    time: $('recordTime').value, mood: document.querySelector('input[name="emotion"]:checked')?.value || '잔잔함',
    weather: $('recordWeather').value, companions: $('recordCompanions').value.trim(),
    name: state.photoBlob ? state.photoName : '첫 글', blob: state.photoBlob || undefined,
    palette: state.photoBlob ? state.photoPalette : undefined,
  };
}

function getEntries() { return [primaryEntry(), ...state.entries].filter(Boolean); }

function updateEntryFields() {
  const kind = $('entryKind').value;
  $('entryFileField').hidden = !['photo', 'voice', 'music'].includes(kind);
  $('entryUrlField').hidden = !['video', 'voice', 'music'].includes(kind);
  $('entryLocationFields').hidden = kind !== 'location';
  $('entryFileField').firstChild.textContent = kind === 'photo' ? '사진 파일' : '음성·음악 파일 또는 아래 링크';
  $('entryFile').accept = kind === 'photo' ? 'image/*' : 'audio/*';
  $('entryFile').value = '';
  $('entryUrl').value = '';
  $('entryError').textContent = '';
}

function renderEntryList() {
  const entries = getEntries();
  state.counts = ingredientCounts(entries);
  const firstPhoto = entries.find(entry => entry.kind === 'photo');
  state.palette = firstPhoto?.palette || ['#ab9684'];
  renderSwatches($('journalPalette'), state.palette);
  const list = $('journalEntryList');
  list.replaceChildren();
  entries.forEach((entry, index) => {
    const row = document.createElement('div'); row.className = 'record-item-row';
    const copy = document.createElement('div');
    const title = document.createElement('strong');
    title.textContent = `${index + 1}. ${mediaKinds[entry.kind].label} → ${ingredients[ingredientFor(entry.kind)].name}`;
    const summary = document.createElement('span');
    summary.textContent = `${entry.time || ''} ${entry.name || entry.url || entry.story || ''}`.trim().slice(0, 90);
    copy.append(title, summary); row.append(copy);
    if (entry.id !== 'primary') {
      const remove = document.createElement('button'); remove.type = 'button'; remove.textContent = '삭제';
      remove.setAttribute('aria-label', `${index + 1}번 기록 삭제`);
      remove.addEventListener('click', () => { state.entries = state.entries.filter(item => item.id !== entry.id); state.dirty = true; renderEntryList(); });
      row.append(remove);
    }
    list.append(row);
  });
  if (state.screen === 'ingredients') renderIngredients();
}

async function addEntry() {
  const kind = $('entryKind').value;
  const file = $('entryFile').files[0];
  const url = usableUrl($('entryUrl').value.trim());
  const story = $('entryStory').value.trim();
  const entry = { id: crypto.randomUUID(), kind, story, time: $('entryTime').value || $('recordTime').value,
    mood: $('entryMood').value, weather: $('entryWeather').value, companions: $('entryCompanions').value.trim() };
  $('entryError').textContent = '';
  if (getEntries().length >= 8) { $('entryError').textContent = '한 병에는 기록을 8개까지 담을 수 있어요.'; return; }
  if (kind === 'text' && !story) { $('entryError').textContent = '글 항목에는 이야기를 적어주세요.'; return; }
  if (kind === 'video' && !url) { $('entryError').textContent = 'https://로 시작하는 동영상 링크를 적어주세요.'; return; }
  if (['voice', 'music'].includes(kind) && !file && !url) { $('entryError').textContent = '소리 파일이나 링크를 넣어주세요.'; return; }
  if (kind === 'location') {
    const lat = Number($('entryLat').value), lon = Number($('entryLon').value);
    if (!$('entryLat').value || !$('entryLon').value || !Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
      $('entryError').textContent = '위도와 경도를 확인해 주세요.'; return;
    }
    entry.lat = lat; entry.lon = lon;
  }
  if (url) entry.url = url;
  if (kind === 'photo') {
    if (!file) { $('entryError').textContent = '사진을 골라주세요.'; return; }
    try {
      const analyzed = await analyzePhoto(file);
      URL.revokeObjectURL(analyzed.previewUrl);
      entry.blob = analyzed.blob; entry.palette = analyzed.palette; entry.name = file.name;
    } catch (error) { $('entryError').textContent = error.message || '사진을 읽지 못했어요.'; return; }
  } else if (file) {
    if (!file.type.startsWith('audio/') || file.size > 10 * 1024 * 1024) { $('entryError').textContent = '10MB 이하의 소리 파일을 골라주세요.'; return; }
    entry.blob = file; entry.name = file.name; entry.mime = file.type;
  }
  state.entries.push(entry);
  state.dirty = true;
  $('entryFile').value = ''; $('entryUrl').value = ''; $('entryStory').value = ''; $('entryCompanions').value = '';
  renderEntryList();
}

function renderIngredients() {
  const entries = getEntries();
  const grid = $('ingredientGrid'); grid.replaceChildren();
  entries.forEach((entry, index) => {
    const key = ingredientFor(entry.kind), item = ingredients[key];
    const card = document.createElement('article'); card.className = 'ingredient-card'; card.dataset.ingredient = key;
    const img = document.createElement('img'); img.src = item.art; img.alt = item.name;
    const title = document.createElement('h3'); title.textContent = `${index + 1}. ${item.name}`;
    const source = document.createElement('p'); source.className = 'entry-source'; source.textContent = `${mediaKinds[entry.kind].label} 기록에서 생성`;
    card.append(img, title, source); grid.append(card);
  });
  $('prepareButton').disabled = entries.length === 0;
  $('ingredientSummary').textContent = entries.length ? `${entries.length}개 자동 생성 · ${describeIngredients(state.counts)}` : '노트에 기록을 하나 이상 추가해 주세요.';
}

function currentIngredientKey() { return ingredientFor(state.order[state.processIndex]?.kind); }

function renderProcess() {
  const key = currentIngredientKey();
  const item = ingredients[key];
  $('processHeading').textContent = `${item.name} ${item.action}`;
  const entry = state.order[state.processIndex];
  $('processDescription').textContent = `${state.processIndex + 1}/${state.order.length} · ${mediaKinds[entry.kind].label} 기록에서 생긴 재료를 가공합니다.`;
  $('processIngredient').src = item.art;
  $('processIngredient').alt = item.name;
  $('processTool').dataset.kind = key;
  $('processStage').dataset.stage = String(state.processProgress);
  $('processAction').textContent = item.button;
  $('processStatus').textContent = item.instruction;
  $('processNext').disabled = true;
  $('processNext').textContent = state.processIndex === state.order.length - 1 ? '가마솥으로' : '다음 재료';
  $('processPad').setAttribute('aria-label', item.instruction);
}

function sound(kind) {
  if (!state.soundOn) return;
  try {
    audioContext ||= new (window.AudioContext || window.webkitAudioContext)();
    audioContext.resume();
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    const now = audioContext.currentTime;
    const frequency = kind === 'crush' ? 125 : kind === 'cut' ? 420 : kind === 'extract' ? 660 : 290;
    oscillator.type = kind === 'crush' ? 'triangle' : 'sine';
    oscillator.frequency.setValueAtTime(frequency, now);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(60, frequency * .57), now + .18);
    gain.gain.setValueAtTime(.0001, now);
    gain.gain.exponentialRampToValueAtTime(.08, now + .02);
    gain.gain.exponentialRampToValueAtTime(.0001, now + .22);
    oscillator.connect(gain).connect(audioContext.destination);
    oscillator.start(now); oscillator.stop(now + .23);
  } catch { /* Audio is optional when a browser blocks playback. */ }
}

function processAction() {
  const key = currentIngredientKey();
  if (!key) return;
  const target = key === 'flower' ? 1 : 3;
  if (state.processProgress >= target) return;
  state.processProgress++;
  $('processStage').dataset.stage = String(key === 'flower' ? 3 : state.processProgress);
  $('processStage').classList.add('is-striking');
  setTimeout(() => $('processStage').classList.remove('is-striking'), 220);
  sound(ingredients[key].sound);
  if (state.processProgress >= target) {
    $('processStatus').textContent = `${ingredients[key].name} 가공 완료 · 가마솥에 넣을 준비가 됐어요.`;
    $('processNext').disabled = false;
    $('processAction').disabled = true;
  } else {
    $('processStatus').textContent = `${ingredients[key].name} ${state.processProgress} / ${target}`;
  }
}

function setPotionColors(element, palette) {
  element.style.setProperty('--liquid', palette[0] || '#a18dac');
  element.style.setProperty('--liquid-2', palette[1] || palette[0] || '#ccb6b3');
  element.style.setProperty('--liquid-3', palette[2] || palette[0] || '#9ba898');
}

function prepareBrew() {
  state.stirDistance = 0; state.stirAngle = null; state.brewDone = false;
  $('finishButton').disabled = true;
  $('stirButton').disabled = false;
  $('brewStatus').textContent = '손가락이나 마우스로 가마솥을 원형으로 저어주세요.';
  $('cauldron').classList.remove('is-stirring');
  setPotionColors($('cauldron'), state.palette);
  renderSwatches($('brewPalette'), state.palette);
  showScreen('brew');
}

function completeStir() {
  if (state.brewDone) return;
  state.brewDone = true;
  $('finishButton').disabled = false;
  $('stirButton').disabled = true;
  $('cauldron').classList.add('is-stirring');
  $('brewStatus').textContent = '빛깔과 재료가 하나로 어우러졌어요. 포션을 완성하세요.';
  sound('brew');
}

function stirAngleFor(event) {
  const rect = $('stirPad').getBoundingClientRect();
  return Math.atan2(event.clientY - rect.top - rect.height / 2, event.clientX - rect.left - rect.width / 2);
}

async function prepareResult() {
  if (!state.brewDone) return;
  setPotionColors($('resultBottle'), state.palette);
  const record = readRecord();
  const summary = { palette: state.palette, emotion: record.emotion, ingredients: { ...state.counts }, processing: state.order.map(entry => `${ingredientFor(entry.kind)}:${ingredients[ingredientFor(entry.kind)].action}`) };
  const initial = makeDefaultCopy(summary);
  $('potionTitle').value = initial.title;
  $('potionEffect').value = initial.effect;
  $('resultMeta').textContent = `${record.record_date} ${record.record_time} · ${record.emotion} · ${describeIngredients(state.counts)}`;
  $('saveError').textContent = '';
  showScreen('result');
  if (!$('aiConsent').checked) {
    state.aiSource = 'fallback';
    $('aiStatus').textContent = '기본 문구를 넣었습니다. 원하는 문구로 바꿀 수 있어요.';
    return;
  }
  $('potionTitle').readOnly = $('potionEffect').readOnly = true;
  $('savePotion').disabled = true;
  $('aiStatus').textContent = 'AI가 이름과 효과를 생각하고 있어요…';
  const result = await generatePotionCopy(summary);
  $('potionTitle').value = result.title;
  $('potionEffect').value = result.effect;
  state.aiSource = result.source;
  $('aiStatus').textContent = result.message;
  $('potionTitle').readOnly = $('potionEffect').readOnly = false;
  $('savePotion').disabled = false;
}

async function saveCurrentPotion() {
  const title = $('potionTitle').value.trim();
  const effect = $('potionEffect').value.trim();
  if (!title || !effect) { $('saveError').textContent = '이름과 효과를 모두 적어주세요.'; return; }
  const row = {
    id: state.draftId, created_at: new Date().toISOString(), ...readRecord(), palette: state.palette,
    ingredients: state.counts, appearance: { bottle: 'potion-hero', palette: state.palette },
    record_items: getEntries(),
    title, effect, ai_source: state.aiSource,
  };
  $('savePotion').disabled = true;
  $('saveError').textContent = '';
  try {
    await savePotion(row, state.user);
    state.dirty = false;
    showToast('포션을 물약장에 보관했어요.');
    await openCabinet();
  } catch (error) {
    $('saveError').textContent = error.message || '저장에 실패했어요. 다시 시도해 주세요.';
  } finally { $('savePotion').disabled = false; }
}

function bottleMarkup() {
  return '<span class="bottle"><img src="/candlelit/potion-hero.webp" alt=""><span class="bottle-tint"></span><span class="bottle-sparkles"></span></span>';
}

function releaseDetailPhoto() {
  for (const url of state.detailUrls) URL.revokeObjectURL(url);
  state.detailUrls = [];
  $('detailPhoto').hidden = true;
  $('detailPhoto').removeAttribute('src');
  $('detailEntries').replaceChildren();
}

function renderCabinet() {
  const grid = $('cabinetGrid');
  grid.replaceChildren();
  const pages = Math.max(1, Math.ceil(state.potions.length / 12));
  state.cabinetPage = Math.max(0, Math.min(state.cabinetPage, pages - 1));
  const visible = state.potions.slice(state.cabinetPage * 12, state.cabinetPage * 12 + 12);
  for (const record of visible) {
    const button = document.createElement('button');
    button.type = 'button'; button.className = 'cabinet-item';
    button.setAttribute('aria-label', `${record.title}, ${record.record_date} 기록 보기`);
    button.innerHTML = bottleMarkup();
    setPotionColors(button.querySelector('.bottle'), record.palette || []);
    button.addEventListener('click', () => openDetail(record));
    grid.append(button);
  }
  $('cabinetEmpty').hidden = state.potions.length > 0;
  $('cabinetPrev').hidden = state.cabinetPage === 0;
  $('cabinetNext').hidden = state.cabinetPage >= pages - 1;
  $('cabinetPageLabel').textContent = state.potions.length ? `${state.cabinetPage + 1} / ${pages}` : '';
}

async function openCabinet() {
  if (storeMode === 'cloud' && !state.user) { openAccount(); return; }
  if (!state.profile) { showScreen('registration'); return; }
  if (!leavingDraft()) return;
  state.selectedPotion = null;
  $('potionDetail').hidden = true;
  releaseDetailPhoto();
  showScreen('cabinet');
  try { state.potions = await listPotions(state.user); renderCabinet(); }
  catch { showToast('물약장을 불러오지 못했어요. 다시 시도해 주세요.'); }
}

async function openDetail(record) {
  state.selectedPotion = record;
  $('potionDetail').dataset.ready = 'false';
  $('potionDetail').hidden = false;
  $('detailTitle').textContent = record.title;
  $('detailDate').textContent = `${record.record_date} ${record.record_time} · ${record.emotion}`;
  $('detailEffect').textContent = `효과: ${record.effect}`;
  $('detailStory').textContent = record.story || '이날은 짧은 이야기를 남기지 않았어요.';
  $('detailIngredients').textContent = `재료: ${describeIngredients(record.ingredients || {})}`;
  releaseDetailPhoto();
  const items = Array.isArray(record.record_items) ? record.record_items : [];
  $('detailStory').hidden = items.length > 0;
  if (items.length) {
    for (const [index, item] of items.entries()) {
      if (!mediaKinds[item.kind]) continue;
      const card = document.createElement('section'); card.className = 'detail-entry';
      const heading = document.createElement('h4'); heading.textContent = `${index + 1}. ${mediaKinds[item.kind].label} · ${ingredients[ingredientFor(item.kind)].name}`;
      const meta = document.createElement('p'); meta.textContent = [item.time, item.mood, item.weather, item.companions && `함께한 사람: ${item.companions}`].filter(Boolean).join(' · ');
      card.append(heading, meta);
      if (item.story) { const story = document.createElement('p'); story.textContent = item.story; card.append(story); }
      if (item.url && usableUrl(item.url)) {
        const link = document.createElement('a'); link.href = usableUrl(item.url); link.target = '_blank'; link.rel = 'noopener noreferrer'; link.textContent = item.url;
        card.append(link);
      }
      if (item.kind === 'location' && Number.isFinite(item.lat) && Number.isFinite(item.lon)) {
        const lat = item.lat, lon = item.lon, delta = .008;
        const map = document.createElement('iframe'); map.loading = 'lazy'; map.title = `${index + 1}번 기록의 지도`;
        map.referrerPolicy = 'no-referrer';
        map.src = `https://www.openstreetmap.org/export/embed.html?bbox=${lon-delta},${lat-delta},${lon+delta},${lat+delta}&layer=mapnik&marker=${lat},${lon}`;
        card.append(map);
        const mapLink = document.createElement('a');
        mapLink.href = `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=15/${lat}/${lon}`;
        mapLink.target = '_blank'; mapLink.rel = 'noopener noreferrer'; mapLink.textContent = '지도를 새 창에서 열기';
        card.append(mapLink);
      }
      $('detailEntries').append(card);
      if (item.blob || item.photo_path || item.media_path) {
        try {
          const url = await itemUrlFor(item);
          if (state.selectedPotion !== record) { if (url) URL.revokeObjectURL(url); return; }
          if (url) {
            state.detailUrls.push(url);
            const media = document.createElement(item.kind === 'photo' ? 'img' : 'audio');
            media.src = url;
            if (item.kind === 'photo') media.alt = item.name || '기록 사진';
            else media.controls = true;
            card.append(media);
          }
        } catch (error) { showToast(error.message); }
      }
    }
    $('potionDetail').dataset.ready = 'true';
    $('potionDetail').scrollIntoView({ behavior: 'smooth', block: 'start' });
    return;
  }
  try {
    const url = await photoUrlFor(record);
    if (state.selectedPotion !== record) { if (url) URL.revokeObjectURL(url); return; }
    if (url) { state.detailUrls.push(url); $('detailPhoto').src = url; $('detailPhoto').hidden = false; }
  } catch (error) { showToast(error.message); }
  $('potionDetail').dataset.ready = 'true';
  $('potionDetail').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

async function refreshAccount() {
  try { state.user = await currentUser(); }
  catch { state.user = null; }
  state.profile = readWorkshopProfile(state.user);
  const status = storeMode === 'demo' ? '체험 모드 · 이 브라우저에만 보관됩니다' :
    storeMode === 'unconfigured' ? '서버 설정 전 · 공개 서비스는 아직 사용할 수 없습니다' :
    state.user ? `${state.user.email || '로그인됨'} · 비공개로 보관됩니다` : '기록을 보관하려면 Google로 로그인하세요';
  $('homeAccountStatus').textContent = status;
  $('accountInfo').textContent = status;
  $('registrationStatus').textContent = status;
  $('registrationGoogleButton').hidden = storeMode !== 'cloud' || !!state.user;
  $('registrationForm').hidden = storeMode === 'unconfigured' || (storeMode === 'cloud' && !state.user);
  if (state.user && !state.profile && !$('workshopName').value) {
    $('workshopName').value = (state.user.user_metadata?.full_name || '').slice(0, 24);
  }
  $('workshopWelcome').textContent = state.profile ? `${state.profile.name}님의 공방에 오신 것을 환영해요.` : '';
  $('homeScreen').dataset.theme = state.profile?.theme || '';
  $('signInButton').hidden = storeMode !== 'cloud' || !!state.user;
  $('signOutButton').hidden = storeMode !== 'cloud' || !state.user;
  $('deleteAccountButton').hidden = storeMode === 'unconfigured' || (storeMode === 'cloud' && !state.user);
  $('cabinetNav').hidden = !state.profile || state.screen === 'home' || state.screen === 'registration';
  $('accountButton').textContent = state.user && storeMode === 'cloud' ? '내 계정' : '계정';
  $('startButton').disabled = storeMode === 'unconfigured';
  if (!state.profile && state.screen !== 'registration') showScreen('registration');
  else if (state.profile && state.screen === 'registration') showScreen('home');
}

function openAccount() { refreshAccount().then(() => $('accountDialog').showModal()); }

function bindEvents() {
  $('homeNav').addEventListener('click', () => { if (leavingDraft()) showScreen(state.profile ? 'home' : 'registration'); });
  $('cabinetNav').addEventListener('click', openCabinet);
  $('viewCabinetButton').addEventListener('click', openCabinet);
  $('cabinetHomeButton').addEventListener('click', () => showScreen('home'));
  $('mailboxButton').addEventListener('click', () => mailbox.open());
  $('mailboxHomeButton').addEventListener('click', () => showScreen('home'));
  mailbox.bind();
  $('startButton').addEventListener('click', newPotion);
  $('newPotionButton').addEventListener('click', newPotion);
  $('accountButton').addEventListener('click', openAccount);
  $('registrationGoogleButton').addEventListener('click', async () => { try { await signIn(); } catch (error) { $('registrationError').textContent = error.message; } });
  $('registrationForm').addEventListener('submit', async event => {
    event.preventDefault();
    const name = $('workshopName').value.trim();
    const theme = document.querySelector('input[name="workshopTheme"]:checked')?.value;
    $('registrationError').textContent = '';
    $('enterWorkshopButton').disabled = true;
    try {
      state.profile = await saveWorkshopProfile({ name, theme }, state.user);
      await refreshAccount();
      showScreen('home');
    } catch (error) { $('registrationError').textContent = error.message || '공방 등록을 저장하지 못했어요.'; }
    finally { $('enterWorkshopButton').disabled = false; }
  });
  $('signInButton').addEventListener('click', async () => { try { await signIn(); } catch (error) { showToast(error.message); } });
  $('signOutButton').addEventListener('click', async () => {
    if (!leavingDraft()) return;
    try { await signOut(); clearPrivateView(); $('accountDialog').close(); await refreshAccount(); showScreen('registration'); }
    catch { showToast('로그아웃하지 못했어요.'); }
  });
  $('deleteAccountButton').addEventListener('click', async () => {
    if (!window.confirm('계정과 모든 포션·사진을 삭제합니다. 되돌릴 수 없어요. 삭제할까요?')) return;
    try { await removeAccount(); clearPrivateView(); $('accountDialog').close(); await refreshAccount(); showScreen('registration'); showToast('계정과 기록을 삭제했습니다.'); }
    catch (error) { showToast(error.message); }
  });
  $('soundToggle').addEventListener('click', () => {
    state.soundOn = !state.soundOn;
    localStorage.setItem('potion-sound', state.soundOn ? 'on' : 'off');
    $('soundToggle').textContent = state.soundOn ? '소리 켜짐' : '소리 꺼짐';
    $('soundToggle').setAttribute('aria-pressed', String(state.soundOn));
  });
  $('soundToggle').textContent = state.soundOn ? '소리 켜짐' : '소리 꺼짐';
  $('soundToggle').setAttribute('aria-pressed', String(state.soundOn));
  $('photoInput').addEventListener('change', event => { const file = event.target.files[0]; event.target.value = ''; choosePhoto(file); });
  const dropZone = $('photoDropZone');
  for (const name of ['dragenter', 'dragover']) dropZone.addEventListener(name, event => { event.preventDefault(); dropZone.classList.add('dragover'); });
  for (const name of ['dragleave', 'drop']) dropZone.addEventListener(name, event => { event.preventDefault(); dropZone.classList.remove('dragover'); });
  dropZone.addEventListener('drop', event => { if (event.dataTransfer.files[0]) choosePhoto(event.dataTransfer.files[0]); });
  $('sampleButton').addEventListener('click', async () => {
    try { const blob = await (await fetch('/candlelit/front.webp')).blob(); await choosePhoto(new File([blob], '공방의 밤.webp', { type: 'image/webp' })); }
    catch { $('photoError').textContent = '샘플 사진을 읽지 못했어요.'; }
  });
  for (const id of ['recordStory', 'recordTime', 'recordWeather', 'recordCompanions']) $(id).addEventListener('input', () => { state.dirty = true; renderEntryList(); });
  document.querySelectorAll('input[name="emotion"]').forEach(input => input.addEventListener('change', () => { state.dirty = true; renderEntryList(); }));
  $('entryKind').addEventListener('change', updateEntryFields);
  $('addEntryButton').addEventListener('click', addEntry);
  $('entryUseLocation').addEventListener('click', () => {
    if (!navigator.geolocation) { $('entryError').textContent = '이 브라우저에서는 위치를 읽을 수 없어요. 좌표를 직접 입력해 주세요.'; return; }
    navigator.geolocation.getCurrentPosition(position => {
      $('entryLat').value = String(position.coords.latitude.toFixed(6));
      $('entryLon').value = String(position.coords.longitude.toFixed(6));
      $('entryError').textContent = '';
    }, () => { $('entryError').textContent = '위치를 읽지 못했어요. 좌표를 직접 입력할 수 있어요.'; });
  });
  $('bookBack').addEventListener('click', () => {
    if ($('book').dataset.page === '2') setBookPage(1);
    else if (leavingDraft()) showScreen('home');
  });
  $('bookNext').addEventListener('click', () => {
    if ($('book').dataset.page === '1') {
      if (!$('recordDate').value || !$('recordTime').value) { $('photoError').textContent = '날짜와 시간을 적어주세요.'; return; }
      setBookPage(2);
      $('journalHeading').scrollIntoView({ block: 'start' });
    } else {
      if (!getEntries().length) { $('entryError').textContent = '사진이나 글, 다른 매체를 하나 이상 기록해 주세요.'; return; }
      renderIngredients(); showScreen('ingredients');
    }
  });
  $('ingredientsBack').addEventListener('click', () => { showScreen('journal'); setBookPage(2); });
  $('prepareButton').addEventListener('click', () => {
    state.order = getEntries();
    state.processIndex = 0; state.processProgress = 0;
    $('processAction').disabled = false; renderProcess(); showScreen('process');
  });
  $('processAction').addEventListener('click', processAction);
  $('processNext').addEventListener('click', () => {
    if (state.processIndex < state.order.length - 1) {
      state.processIndex++; state.processProgress = 0; $('processAction').disabled = false; renderProcess();
    } else prepareBrew();
  });
  const processPad = $('processPad');
  processPad.addEventListener('pointerdown', event => {
    processPad.setPointerCapture(event.pointerId);
    const key = currentIngredientKey();
    if (key === 'berry' || key === 'feather') processAction();
    if (key === 'leaf') processPad.dataset.startX = String(event.clientX);
    if (key === 'flower') flowerTimer = setTimeout(processAction, 620);
  });
  processPad.addEventListener('pointerup', event => {
    clearTimeout(flowerTimer);
    if (currentIngredientKey() === 'leaf' && Math.abs(event.clientX - Number(processPad.dataset.startX)) > 45) processAction();
  });
  processPad.addEventListener('pointercancel', () => clearTimeout(flowerTimer));
  processPad.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); processAction(); } });
  const stirPad = $('stirPad');
  stirPad.addEventListener('pointerdown', event => { if (state.brewDone) return; stirPad.setPointerCapture(event.pointerId); state.stirAngle = stirAngleFor(event); });
  stirPad.addEventListener('pointermove', event => {
    if (!stirPad.hasPointerCapture(event.pointerId) || state.brewDone) return;
    const angle = stirAngleFor(event);
    let change = angle - state.stirAngle;
    if (change > Math.PI) change -= 2 * Math.PI;
    if (change < -Math.PI) change += 2 * Math.PI;
    if (Math.abs(change) < 1.2) state.stirDistance += Math.abs(change);
    state.stirAngle = angle;
    $('stirSpoon').style.transform = `rotate(${Math.round(angle * 180 / Math.PI)}deg)`;
    $('brewStatus').textContent = `젓기 ${Math.min(100, Math.round(state.stirDistance / (2 * Math.PI) * 100))}%`;
    if (state.stirDistance >= 2 * Math.PI) completeStir();
  });
  stirPad.addEventListener('pointerup', () => { state.stirAngle = null; });
  stirPad.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); completeStir(); } });
  $('stirButton').addEventListener('click', completeStir);
  $('finishButton').addEventListener('click', prepareResult);
  $('savePotion').addEventListener('click', saveCurrentPotion);
  $('cabinetPrev').addEventListener('click', () => { state.cabinetPage--; renderCabinet(); });
  $('cabinetNext').addEventListener('click', () => { state.cabinetPage++; renderCabinet(); });
  $('closeDetail').addEventListener('click', () => { state.selectedPotion = null; $('potionDetail').hidden = true; releaseDetailPhoto(); });
  $('deletePotion').addEventListener('click', async () => {
    if (!state.selectedPotion || !window.confirm('이 포션과 첨부 파일을 삭제할까요?')) return;
    try { await removePotion(state.selectedPotion); state.selectedPotion = null; $('potionDetail').hidden = true; releaseDetailPhoto(); state.potions = await listPotions(state.user); renderCabinet(); showToast('포션을 삭제했습니다.'); }
    catch (error) { showToast(error.message || '삭제하지 못했어요.'); }
  });
  window.addEventListener('beforeunload', event => { if (state.dirty) { event.preventDefault(); event.returnValue = ''; } });
  if (supabase) supabase.auth.onAuthStateChange(event => {
    if (event === 'SIGNED_OUT') clearPrivateView();
    setTimeout(refreshAccount, 0);
  });
}

bindEvents();
refreshAccount();
