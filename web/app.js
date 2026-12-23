import { preparePhoto } from './colors.js';
import { ingredients, describeIngredients, makeDefaultCopy } from './data.js';
import { matchedIngredientKeys } from './ingredient-rules.js';
import { storeMode, supabase, currentUser, readWorkshopProfile, saveWorkshopProfile, signIn, signOut, savePotion, listPotions, setPotionFavorite, updatePotionCopy, updatePotionRecordItems, itemUrlFor, removePotion, removeAccount, resetWorkshop } from './store.js';
import { createPotionCabinet } from './potion-cabinet.js';
import { emotionAxes, emotionLevel, stirringEmotionPalette } from './emotions.js';
import { mediaKinds, usableUrl } from './media.js';

const $ = id => document.getElementById(id);
const screenNames = ['registration', 'home', 'journal', 'ingredients', 'process', 'brew', 'result', 'cabinet'];
const brewPreview = import.meta.env.DEV && new URLSearchParams(location.search).get('preview') === 'brew';
// Scale desktop 1440 x 900 scenes uniformly. Short windows use the available
// width and let the document scroll vertically.
function updateDesktopBookScale() {
  const widthScale = window.innerWidth / 1440;
  const scale = window.innerHeight <= 760
    ? widthScale
    : Math.min(widthScale, window.innerHeight / 900);
  const journalScale = window.innerWidth < 1440
    ? window.innerHeight < 900 ? 1 : Math.min((window.innerWidth - 32) / 473, window.innerHeight / 900)
    : window.innerHeight < 900 ? widthScale : Math.min(widthScale, window.innerHeight / 900);
  const root = document.documentElement.style;
  root.setProperty('--desktop-book-scale', String(scale));
  root.setProperty('--desktop-stage-heading-size', `${42 * journalScale / scale}px`);
  root.setProperty('--desktop-book-button-ratio', String(Math.min(1, 1.2 / scale)));
  root.setProperty('--desktop-book-button-scale', String(Math.min(scale, 1.2)));
  root.setProperty('--journal-scale', String(journalScale));
  root.setProperty('--journal-button-ratio', String(Math.min(1, 1.2 / journalScale)));
  root.setProperty('--journal-ghost-width', `${38 / (window.innerWidth > 700 ? journalScale : 1)}px`);
}
updateDesktopBookScale();
window.addEventListener('resize', updateDesktopBookScale);
const singleJournalPage = () => window.matchMedia('(max-width:1439px)').matches;
let preferredJournalPage = 1;
const startingWater = ['#9AA6BE', '#A98C75', '#68758F'];
const POTION_ASSET_SIZE = 'lg';
const potionAssetUrls = POTION_ASSET_SIZE === 'sm'
  ? import.meta.glob([
    '../assets/potions/sm/bottles/*/{empty,liquid,highlight}.webp',
    '../assets/potions/sm/stoppers/*.webp',
  ], { query: '?url', import: 'default' })
  : import.meta.glob([
    '../assets/potions/lg/bottles/*/{empty,liquid,highlight}.webp',
    '../assets/potions/lg/stoppers/*.webp',
  ], { query: '?url', import: 'default' });
const bottleIds = new Set(['01-round', '02-kite', '03-arch', '04-hexagon', '05-triangular', '06-square', '07-drop', '08-spindle', '09-squat', '10-testtube', '11-heart']);
// Visible bottom edge in each 1024px bottle sprite. Anchor desktop bottles by
// their painted edge so different silhouettes sit equally close to the panel.
const bottleBottomPixels = {
  '01-round': 812, '02-kite': 839, '03-arch': 884, '04-hexagon': 834,
  '05-triangular': 774, '06-square': 841, '07-drop': 818, '08-spindle': 921,
  '09-squat': 674, '10-testtube': 934, '11-heart': 812,
};
const stopperIds = {
  기쁨: '01-joy', 신뢰: '02-trust', 두려움: '03-fear', 놀람: '04-surprise', 슬픔: '05-sadness', 혐오: '06-disgust',
  분노: '07-anger', 기대: '08-anticipation', 애정: '09-affection', 좌절: '10-disappointment', 위축: '11-shame',
};
const DEFAULT_LIP = { y: 30.8, curve: 1.7 };
const LIP_OVERRIDES = {
  '02-kite': { y: 30.5, curve: 1.9 },
  '03-arch': { y: 32.4, curve: 1.4 },
  '04-hexagon': { y: 30.7, curve: 1.7 },
  '05-triangular': { y: 30.5, curve: 2.1 },
  '06-square': { y: 30.7, curve: 1.7 },
  '07-drop': { y: 30.9, curve: 1.9 },
  '08-spindle': { y: 30.5, curve: 2.1 },
  '09-squat': { y: 31.1, curve: 1.7 },
  '10-testtube': { y: 31.1, curve: 2.1 },
  '11-heart': { y: 30.5, curve: 2.3 },
};
const state = {
  user: null, profile: null, screen: 'registration', photoBlob: null, photoUrl: null, photoName: '', photoSize: null, palette: [], stirPalette: [], photoReadId: 0,
  entries: [], entryIndex: 0, pageCount: 1, currentKind: 'photo', currentAudioBlob: null, currentAudioName: '', linkUrl: '', attachmentMode: 'file', attachmentCleared: false, materialKeys: [], counts: {}, order: [], processRemaining: [], processPage: 0, processBusy: false,
  traceProgress: 0, tracePointerId: null, brewDone: false, draftId: null, dirty: false, aiSource: 'fallback', selectedBottleId: '01-round',
  potions: [], cabinetFocusDate: null, cabinetView: 'calendar', selectedPotion: null, editingPotion: null,
};
let toastTimer;
let mailboxToastTimer;
let processDrag;
let potionCabinet;
let resultTransitioning = false;
let recordBookRender = 0;
let recordBookUrls = [];
let detailBottleRender = 0;
let resultBottleRender = 0;
let spiralTracePoints = [];
const CABINET_MOTION_MS = 480;
let cabinetMotionTimer;
let cabinetMotionToken = 0;

function selectedEmotion() { return document.querySelector('input[name="emotion"]:checked')?.value || emotionAxes[0].name; }
function renderEmotionScale() {
  const axis = emotionAxes.find(item => item.name === selectedEmotion()) || emotionAxes[0];
  const slider = $('emotionIntensity');
  const value = Number(slider.value);
  const progress = Math.max(0, Math.min(100, (value - Number(slider.min)) / (Number(slider.max) - Number(slider.min)) * 100));
  slider.parentElement.style.setProperty('--emotion-gradient', `linear-gradient(to right, ${axis.colors[0]} 0%, ${axis.colors[1]} 33.333%, ${axis.colors[2]} 66.667%, ${axis.colors[3]} 100%)`);
  slider.parentElement.style.setProperty('--emotion-progress', `${progress}%`);
  slider.setAttribute('aria-valuetext', emotionLevel(axis.name, value));
  $('emotionScale').replaceChildren(...axis.levels.map((level, index) => {
    const span = document.createElement('span'); span.textContent = level;
    span.classList.toggle('active', Math.round(value) === index + 1);
    return span;
  }));
}
function renderEmotions() {
  $('emotionGrid').replaceChildren(...emotionAxes.map((axis, index) => {
    const label = document.createElement('label');
    const input = document.createElement('input'); input.type = 'radio'; input.name = 'emotion'; input.value = axis.name; input.checked = index === 0;
    const span = document.createElement('span'); span.textContent = axis.name;
    span.style.setProperty('--emotion-base', axis.color);
    label.append(input, span); return label;
  }));
  renderEmotionScale();
}

function getPotionCabinet() {
  potionCabinet ||= createPotionCabinet($('potionCabinet'), { onOpenPotion: openDetail });
  return potionCabinet;
}

function showToast(message, inAccountDialog = false) {
  const toast = $('toast');
  const container = inAccountDialog ? $('accountDialog') : document.body;
  if (toast.parentElement !== container) container.append(toast);
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.hidden = true; }, 4500);
}

function showMailboxToast() {
  const toast = $('mailboxToast');
  toast.hidden = false;
  clearTimeout(mailboxToastTimer);
  mailboxToastTimer = setTimeout(() => { toast.hidden = true; }, 3500);
}

async function updateHomeCauldron() {
  const section = $('homeScreen');
  const profile = state.profile;
  try {
    const potions = await listPotions(state.user);
    if (state.screen !== 'home' || state.profile !== profile) return;
    const palette = (Array.isArray(potions[0]?.palette) ? potions[0].palette : [])
      .slice(0, 3).filter(color => /^#[\da-f]{6}$/i.test(color));
    section.dataset.homePalette = JSON.stringify(palette);
    section.dispatchEvent(new CustomEvent('home-palette-change', { detail: palette }));
  } catch (error) {
    console.error('가마솥의 마지막 포션 색을 불러오지 못했습니다.', error);
  }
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
    $('book').style.setProperty('--journal-left-art', "url('/candlelit/book-left.webp')");
    $('book').style.setProperty('--journal-right-art', "url('/candlelit/book-right.webp')");
  }
  if (section.classList.contains('desk-screen')) section.style.backgroundImage = "url('/candlelit/desk.webp')";
  if (section.id === 'brewScreen' || section.id === 'processScreen') section.style.backgroundImage = "url('/candlelit/workshop.webp')";
  if (section.id === 'resultScreen') section.style.backgroundImage = "url('/candlelit/workshop.webp')";
  if (section.id === 'cabinetScreen') section.style.backgroundImage = "url('/candlelit/shop.webp')";
}

function showScreen(name) {
  if (state.screen === 'cabinet' && name !== 'cabinet') cancelCabinetMotion();
  const direction = state.screen === 'home' && name === 'cabinet' ? 'left'
    : state.screen === 'home' && name === 'journal' ? 'down' : '';
  const update = () => {
    for (const item of screenNames) {
      const section = $(`${item}Screen`);
      section.hidden = item !== name;
      if (item === name) loadArt(section);
    }
    state.screen = name;
    if (name === 'home') {
      import('./figma-home.jsx').then(({ mountFigmaHome }) => mountFigmaHome($('homeScreen')))
        .catch(error => console.error('공방 화면 효과를 불러오지 못했습니다.', error));
      updateHomeCauldron();
    } else {
      $('mailboxToast').hidden = true;
      clearTimeout(mailboxToastTimer);
    }
    if (name === 'ingredients') {
      import('./figma-ingredients.jsx').then(({ mountFigmaIngredients }) => mountFigmaIngredients($('ingredientsScreen')))
        .catch(error => console.error('재료 화면 효과를 불러오지 못했습니다.', error));
    }
    if (name === 'process') {
      import('./figma-cauldron-ingredients.jsx').then(({ mountFigmaCauldronIngredients }) => mountFigmaCauldronIngredients($('processScreen')))
        .catch(error => console.error('가마솥 재료 화면 효과를 불러오지 못했습니다.', error));
    }
    if (name === 'brew') {
      import('./figma-brew.jsx').then(({ mountFigmaBrew }) => mountFigmaBrew($('brewScreen')))
        .catch(error => console.error('가마솥 화면 효과를 불러오지 못했습니다.', error));
    }
    if (name === 'cabinet') {
      import('./figma-cabinet.jsx').then(({ mountFigmaCabinet }) => mountFigmaCabinet($('cabinetScreen')))
        .catch(error => console.error('물약장 화면 효과를 불러오지 못했습니다.', error));
    }
    window.scrollTo({ top: 0, behavior: 'instant' });
    const heading = $(`${name}Heading`) || $('homeTitle');
    heading?.focus?.({ preventScroll: true });
  };
  if (direction && document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    document.documentElement.dataset.homeTransition = direction;
    const transition = document.startViewTransition(update);
    transition.finished.finally(() => { delete document.documentElement.dataset.homeTransition; });
  } else update();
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
  state.photoBlob = null; state.photoUrl = null; state.photoName = ''; state.photoSize = null;
  $('photoPreview').hidden = true;
  $('photoPreview').removeAttribute('src');
  for (const id of ['musicPreview', 'videoPreview']) { $(id).pause(); $(id).removeAttribute('src'); $(id).hidden = true; }
  $('attachmentPreview').hidden = true;
  $('attachmentInfo').hidden = true;
  $('attachmentGuidance').hidden = false;
  $('attachmentName').textContent = '';
  $('attachmentMeta').textContent = '';
  $('photoError').textContent = '';
}

function setAttachmentMode(mode) {
  state.attachmentMode = mode;
  $('fileAttachment').hidden = mode !== 'file';
  $('linkAttachment').hidden = mode !== 'link';
  $('attachmentMode').textContent = mode === 'file' ? '링크 첨부' : '파일 첨부';
  $('attachmentMode').setAttribute('aria-pressed', String(mode === 'link'));
}

function showAttachment(file, kind, url = '') {
  $('attachmentGuidance').hidden = true;
  $('attachmentName').textContent = file.name || '이름 없는 파일';
  $('attachmentName').title = file.name || '';
  const size = Number.isFinite(file.size) ? (file.size < 1024 ? `${file.size} B` : file.size < 1048576 ? `${(file.size / 1024).toFixed(1)} KB` : `${(file.size / 1048576).toFixed(1)} MB`) : '크기 정보 없음';
  $('attachmentMeta').textContent = `${fileTypeName(file)} · ${size}`;
  $('attachmentInfo').hidden = false;
  $('attachmentPreview').hidden = !url || !['photo', 'music', 'voice', 'video'].includes(kind);
  for (const id of ['photoPreview', 'musicPreview', 'videoPreview']) { $(id).hidden = true; if (id !== 'photoPreview') $(id).pause(); }
  const target = kind === 'photo' ? $('photoPreview') : ['music', 'voice'].includes(kind) ? $('musicPreview') : kind === 'video' ? $('videoPreview') : null;
  if (target && url) { target.src = url; target.hidden = false; }
}

function resetDraft() {
  resultBottleRender++;
  state.selectedBottleId = '01-round';
  $('potionBottleShape').value = state.selectedBottleId;
  state.editingPotion = null;
  delete $('journalScreen').dataset.editingRecord;
  $('cancelRecordEdit').hidden = true;
  state.photoReadId++;
  clearPhoto();
  state.palette = [];
  state.entries = [];
  state.entryIndex = 0; state.pageCount = 1; state.currentAudioBlob = null; state.currentAudioName = '';
  state.linkUrl = ''; state.attachmentCleared = false; $('attachmentUrl').value = ''; setAttachmentMode('file');
  state.materialKeys = []; state.counts = {};
  state.order = []; state.processRemaining = []; state.processPage = 0; state.processBusy = false;
  state.traceProgress = 0; state.tracePointerId = null; state.brewDone = false; state.stirPalette = [];
  state.draftId = crypto.randomUUID(); state.dirty = false; state.aiSource = 'fallback';
  $('recordStory').value = '';
  $('recordWeather').value = '';
  $('recordCompanions').value = '';
  state.currentKind = 'photo';
  $('entryError').textContent = '';
  document.querySelector('input[name="emotion"]').checked = true;
  $('emotionIntensity').value = '2'; renderEmotionScale();
  dateTimeDefaults();
  updateJournalStatus();
  $('prepareButton').disabled = true;
  setBookPage(1);
  $('saveError').textContent = '';
  $('aiStatus').textContent = '';
}

function clearPrivateView() {
  cancelCabinetMotion();
  detailBottleRender++;
  recordBookRender++;
  recordBookUrls.forEach(url => URL.revokeObjectURL(url));
  recordBookUrls = [];
  state.dirty = false;
  resetDraft();
  state.potions = [];
  state.cabinetFocusDate = null;
  state.selectedPotion = null;
  state.cabinetView = 'calendar';
  $('potionCabinet').replaceChildren();
  potionCabinet = null;
  $('potionDetail').hidden = true;
  delete $('cabinetScreen').dataset.detailOpen;
  $('cabinetScreen').dataset.cabinetView = 'calendar';
}

function newPotion() {
  if (storeMode === 'unconfigured') { showToast('현재 사용할 수 없습니다.'); return; }
  if (storeMode === 'cloud' && !state.user) { openAccount(); return; }
  if (!state.profile) { showScreen('registration'); return; }
  if (!leavingDraft()) return;
  resetDraft();
  showScreen('journal');
}

function setBookPage(page) {
  preferredJournalPage = page;
  $('book').dataset.page = String(page);
  $('bookPageIndicator').textContent = `Page ${state.entryIndex + 1} of ${state.pageCount}`;
  const singlePage = singleJournalPage();
  $('bookBack').hidden = state.entryIndex === 0 && !(singlePage && page === 2);
  $('bookBack').textContent = '이전 페이지';
  const showingLeftPage = singlePage && page === 1;
  $('bookNext').textContent = showingLeftPage || state.entryIndex + 1 < state.pageCount ? '다음 페이지' : '페이지 추가';
  $('bookNext').disabled = false;
  $('finishJournalButton').hidden = false;
  $('finishJournalButton').textContent = state.editingPotion ? '변경 저장' : '입력 완료';
}

async function choosePhoto(file) {
  if (!file) return;
  const reading = ++state.photoReadId;
  $('photoError').textContent = '';
  try {
    const result = await preparePhoto(file);
    if (reading !== state.photoReadId) { URL.revokeObjectURL(result.previewUrl); return; }
    clearPhoto();
    state.photoBlob = result.blob;
    state.photoUrl = result.previewUrl;
    state.photoName = file.name;
    state.photoSize = file.size;
    state.dirty = true;
    showAttachment(file, 'photo', result.previewUrl);
    $('entryError').textContent = '';
    updateJournalStatus();
  } catch (error) {
    if (reading !== state.photoReadId) return;
    clearPhoto();
    state.photoBlob = file; state.photoName = file.name; state.photoSize = file.size;
    state.photoUrl = URL.createObjectURL(file); state.dirty = true;
    showAttachment(file, 'photo', state.photoUrl);
    $('photoError').textContent = '';
    updateJournalStatus();
  }
}

function fileKind(file) {
  const type = file.type || '';
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  if (type.startsWith('image/') || ['jpg', 'jpeg', 'png', 'webp', 'gif', 'heic', 'avif', 'bmp', 'tiff'].includes(ext)) return 'photo';
  if (type.startsWith('video/') || ['mp4', 'mov', 'webm', 'mkv', 'avi'].includes(ext)) return 'video';
  if (type.startsWith('audio/') || ['mp3', 'm4a', 'wav', 'ogg', 'flac', 'aac'].includes(ext)) return ['mp3', 'm4a', 'flac', 'aac'].includes(ext) ? 'music' : 'voice';
  return 'file';
}
function fileTypeName(file) {
  const extension = file.name.includes('.') ? file.name.split('.').pop()?.toUpperCase() : '';
  return extension ? `${extension} 파일` : file.type || '파일';
}
function normalizedLinkUrl(value) {
  const raw = value.trim();
  if (!raw) return null;
  const scheme = /^([a-z][a-z\d+.-]*):/i.exec(raw);
  if (scheme && !/^https?:\/\//i.test(raw) && !((scheme[1].includes('.') || scheme[1] === 'localhost') && /:\d+(?:\/|$)/.test(raw))) return null;
  return usableUrl(/^https?:\/\//i.test(raw) ? raw : `https://${raw.replace(/^\/\//, '')}`);
}
function linkKind(value) {
  const url = normalizedLinkUrl(value);
  if (!url) return 'file';
  const parsed = new URL(url);
  const path = parsed.pathname.toLowerCase();
  if (/\.(jpg|jpeg|png|webp|gif|avif|heic)(?:$)/.test(path)) return 'photo';
  if (/\.(mp4|mov|webm|mkv)(?:$)/.test(path) || /(^|\.)(youtube\.com|youtu\.be|vimeo\.com)$/.test(parsed.hostname)) return 'video';
  if (/\.(mp3|m4a|flac|aac|ogg|wav)(?:$)/.test(path) || /(^|\.)(spotify\.com|soundcloud\.com|music\.apple\.com)$/.test(parsed.hostname)) return 'music';
  return 'file';
}
async function chooseAttachment(file) {
  if (!file) return;
  state.attachmentCleared = false;
  const kind = fileKind(file);
  if (kind === 'photo') {
    if (state.currentKind !== 'photo') { state.currentKind = 'photo'; updateEntryFields(); }
    state.attachmentCleared = false;
    state.linkUrl = '';
    await choosePhoto(file);
    return;
  }
  if (state.currentKind !== kind) { state.currentKind = kind; updateEntryFields(); }
  state.attachmentCleared = false;
  clearPhoto();
  state.linkUrl = '';
  state.currentAudioBlob = file; state.currentAudioName = file.name; state.dirty = true;
  state.photoUrl = ['music', 'voice', 'video'].includes(kind) ? URL.createObjectURL(file) : null;
  showAttachment(file, kind, state.photoUrl);
  updateJournalStatus();
}

function readRecord() {
  const first = getEntries()[0];
  return {
    record_date: first?.date || $('recordDate').value,
    record_time: first?.time || $('recordTime').value,
    emotion: first?.mood || emotionAxes[0].name,
    story: first?.story || '',
  };
}

function getEntries() { return state.entries; }

function updateEntryFields(resetMedia = true) {
  if (resetMedia) {
    state.photoReadId++;
    clearPhoto();
    state.currentAudioBlob = null; state.currentAudioName = ''; state.linkUrl = ''; state.attachmentCleared = true; $('attachmentUrl').value = ''; setAttachmentMode('file');
    $('entryError').textContent = ''; $('photoError').textContent = '';
    state.dirty = true;
    updateJournalStatus();
  }
}

function updateJournalStatus() {
  setBookPage(Number($('book').dataset.page || 1));
}

function editorHasContent() {
  return !!(state.photoBlob || state.currentAudioBlob || state.linkUrl || $('attachmentUrl').value.trim() || $('recordStory').value.trim());
}

function commitEntry() {
  const existing = state.entries[state.entryIndex];
  const rawLink = state.attachmentMode === 'link' ? $('attachmentUrl').value.trim() : '';
  const link = rawLink ? normalizedLinkUrl(rawLink) : '';
  if (rawLink && !link) { $('photoError').textContent = '올바른 웹 주소를 입력해 주세요.'; return false; }
  if (link) { $('attachmentUrl').value = link; state.linkUrl = link; }
  const kind = link ? $('attachmentKind').value : state.photoBlob ? 'photo' : state.currentAudioBlob ? state.currentKind : state.attachmentCleared ? 'text' : existing?.kind || 'text';
  const story = $('recordStory').value.trim();
  $('entryError').textContent = ''; $('photoError').textContent = '';
  const fail = message => { $('entryError').textContent = message; return false; };
  if (!$('recordDate').value || !$('recordTime').value) return fail('날짜와 시간을 적어주세요.');
  if (kind === 'text' && !story) return fail('파일이나 이야기를 입력해 주세요.');
  const id = existing?.id || crypto.randomUUID();
  const entry = { ...(existing?.kind === kind ? existing : {}), id, kind, date: $('recordDate').value, time: $('recordTime').value,
    story, mood: selectedEmotion(), intensity: Number($('emotionIntensity').value),
    weather: $('recordWeather').value.trim(), companions: $('recordCompanions').value.trim() };
  if (kind === 'photo') delete entry.palette;
  if (link) { entry.url = link; entry.name = new URL(link).hostname; delete entry.blob; delete entry.photo_path; delete entry.media_path; }
  if (kind === 'photo' && state.photoBlob) { entry.blob = state.photoBlob; entry.name = state.photoName; entry.size = state.photoSize; delete entry.photo_path; delete entry.url; }
  if (['voice', 'music', 'video', 'file'].includes(kind) && state.currentAudioBlob) {
    entry.blob = state.currentAudioBlob; entry.name = state.currentAudioName; entry.mime = state.currentAudioBlob.type; entry.size = state.currentAudioBlob.size; delete entry.url;
    delete entry.media_path;
  }
  state.entries[state.entryIndex] = entry;
  state.dirty = true;
  updateJournalStatus();
  return true;
}

function loadEntry(index) {
  state.photoReadId++;
  clearPhoto();
  state.currentAudioBlob = null; state.currentAudioName = ''; state.linkUrl = '';
  state.entryIndex = index;
  const entry = state.entries[index];
  state.attachmentCleared = false;
  state.currentKind = entry?.kind || 'photo';
  state.linkUrl = entry?.url || '';
  $('attachmentUrl').value = state.linkUrl;
  $('attachmentKind').value = entry?.kind && ['photo', 'video', 'music', 'voice'].includes(entry.kind) ? entry.kind : 'file';
  setAttachmentMode(state.linkUrl ? 'link' : 'file');
  $('recordStory').value = entry?.story || '';
  $('recordWeather').value = entry?.weather || '';
  $('recordCompanions').value = entry?.companions || '';
  const emotionInput = [...document.querySelectorAll('input[name="emotion"]')].find(input => input.value === entry?.mood) || document.querySelector('input[name="emotion"]');
  emotionInput.checked = true;
  $('emotionIntensity').value = String(entry?.intensity || 2); renderEmotionScale();
  dateTimeDefaults();
  if (entry?.date) $('recordDate').value = entry.date;
  else if (state.entries[0]?.date) $('recordDate').value = state.entries[0].date;
  if (entry?.time) $('recordTime').value = entry.time;
  $('entryError').textContent = ''; $('photoError').textContent = '';
  if (entry?.kind === 'photo' && entry.blob) {
    state.photoBlob = entry.blob; state.photoName = entry.name;
    state.photoSize = entry.size ?? entry.blob.size;
    state.photoUrl = URL.createObjectURL(entry.blob);
    showAttachment({ name: entry.name || '사진', size: state.photoSize, type: entry.mime }, 'photo', state.photoUrl);
  }
  if (entry?.kind === 'photo' && !entry.blob && entry.photo_path) {
    const reading = state.photoReadId;
    showAttachment({ name: entry.name || '사진', size: entry.size, type: entry.mime }, 'photo');
    itemUrlFor(entry, blob => { if (!Number.isFinite(entry.size)) entry.size = blob.size; }).then(url => {
      if (!url) return;
      if (reading !== state.photoReadId || state.entries[state.entryIndex]?.id !== entry.id) { URL.revokeObjectURL(url); return; }
      state.photoUrl = url;
      showAttachment({ name: entry.name || '사진', size: entry.size, type: entry.mime }, 'photo', url);
    }).catch(() => { $('photoError').textContent = '사진을 불러오지 못했어요.'; });
  }
  if (['voice', 'music', 'video', 'file'].includes(entry?.kind) && entry.blob) {
    state.currentAudioBlob = entry.blob; state.currentAudioName = entry.name || '소리 파일';
    state.photoUrl = ['music', 'voice', 'video'].includes(entry.kind) ? URL.createObjectURL(entry.blob) : null;
    showAttachment({ name: state.currentAudioName, size: entry.size ?? entry.blob.size, type: entry.mime }, entry.kind, state.photoUrl);
  }
  if (['voice', 'music', 'video', 'file'].includes(entry?.kind) && !entry.blob && entry.media_path) {
    showAttachment({ name: entry.name || '첨부 파일', size: entry.size, type: entry.mime }, entry.kind);
    if (['music', 'voice', 'video'].includes(entry.kind)) {
      const reading = state.photoReadId;
      itemUrlFor(entry, blob => { if (!Number.isFinite(entry.size)) entry.size = blob.size; }).then(url => {
        if (!url) return;
        if (reading !== state.photoReadId || state.entries[state.entryIndex]?.id !== entry.id) { URL.revokeObjectURL(url); return; }
        state.photoUrl = url;
        showAttachment({ name: entry.name || '첨부 파일', size: entry.size, type: entry.mime }, entry.kind, url);
      }).catch(() => { $('photoError').textContent = '미리보기를 불러오지 못했어요.'; });
    }
    else if (!Number.isFinite(entry.size)) {
      const reading = state.photoReadId;
      itemUrlFor(entry, blob => { entry.size = blob.size; }).then(url => {
        URL.revokeObjectURL(url);
        if (reading === state.photoReadId && state.entries[state.entryIndex]?.id === entry.id)
          showAttachment({ name: entry.name || '첨부 파일', size: entry.size, type: entry.mime }, entry.kind);
      }).catch(() => { $('photoError').textContent = '파일 크기를 불러오지 못했어요.'; });
    }
  }
  updateJournalStatus();
}

function turnToEntry(index, page = 1) {
  loadEntry(index);
  setBookPage(page);
}

function renderIngredients() {
  const keys = state.materialKeys;
  const rowSizes = { 1: [1], 2: [2], 3: [3], 4: [4], 5: [3, 2], 6: [3, 3], 7: [4, 3], 8: [4, 4] }[keys.length] || [];
  const grid = $('ingredientGrid'); grid.replaceChildren();
  grid.dataset.count = String(keys.length);
  grid.setAttribute('aria-label', '등록 조건에 맞는 재료');
  let offset = 0;
  for (const rowSize of rowSizes) {
    const row = document.createElement('div'); row.className = 'ingredient-row';
    for (const key of keys.slice(offset, offset + rowSize)) {
      const item = ingredients[key];
      const card = document.createElement('article'); card.className = 'ingredient-card'; card.dataset.ingredient = key;
      const artFrame = document.createElement('div'); artFrame.className = 'ingredient-art-frame';
      const img = document.createElement('img'); img.src = item.art; img.alt = ''; img.loading = 'lazy';
      artFrame.append(img);
      const title = document.createElement('h3'); title.textContent = item.name;
      const criterion = document.createElement('p'); criterion.className = 'ingredient-criterion'; criterion.textContent = item.criterion;
      card.append(artFrame, title, criterion); row.append(card);
    }
    grid.append(row);
    offset += rowSize;
  }
  $('prepareButton').disabled = keys.length === 0;
  $('ingredientSummary').textContent = keys.length ? `등록 조건에 맞는 재료 ${keys.length}개가 생겼어요.` : '조건에 맞는 재료가 없어요. 노트에 기록을 더해 주세요.';
}

function renderProcess() {
  const remaining = state.processRemaining;
  const lastPage = Math.max(0, remaining.length - 2);
  state.processPage = Math.max(0, Math.min(state.processPage, lastPage));
  const cards = remaining.slice(state.processPage, state.processPage + 2).map(({ key, index }) => {
    const ingredient = ingredients[key];
    const card = document.createElement('article');
    card.className = 'process-card';
    card.dataset.index = String(index);
    const image = document.createElement('img');
    image.className = 'process-card-image';
    image.src = ingredient.art;
    image.alt = '';
    image.draggable = false;
    image.tabIndex = 0;
    image.setAttribute('role', 'button');
    image.setAttribute('aria-label', `${ingredient.name}을 가마솥에 넣기`);
    const name = document.createElement('span');
    name.className = 'process-card-name';
    name.textContent = ingredient.name;
    card.append(image, name);
    return card;
  });
  $('processCards').replaceChildren(...cards);
  $('processPrevious').hidden = remaining.length <= 2 || state.processPage === 0;
  $('processNext').hidden = remaining.length <= 2 || state.processPage === lastPage;
  $('processCount').textContent = `${state.order.length - remaining.length} / ${state.order.length} 재료 넣음`;
  $('processBoil').hidden = remaining.length !== 0;
}

function isOverProcessWater(x, y) {
  const rect = $('processWater').getBoundingClientRect();
  const dx = (x - rect.left - rect.width / 2) / (rect.width / 2);
  const dy = (y - rect.top - rect.height / 2) / (rect.height / 2);
  return dx * dx + dy * dy <= 1;
}

function addProcessIngredient(index) {
  if (state.processBusy) return;
  if (!state.processRemaining.some(candidate => candidate.index === index)) return;
  const card = $('processCards').querySelector(`[data-index="${index}"]`);
  if (!card) return;
  state.processBusy = true;
  card.classList.add('is-consumed');
  const cauldron = $('processCauldron');
  cauldron.classList.add('is-infusing');
  setTimeout(() => {
    cauldron.classList.remove('is-infusing');
    state.processRemaining = state.processRemaining.filter(candidate => candidate.index !== index);
    state.processBusy = false;
    renderProcess();
  }, 1500);
}

function stopProcessDrag(event, cancel = false) {
  if (!processDrag || processDrag.pointerId !== event.pointerId) return;
  const { image, ghost, index } = processDrag;
  ghost.remove();
  image.classList.remove('is-dragging');
  $('processCauldron').classList.remove('is-target');
  processDrag = null;
  if (!cancel && isOverProcessWater(event.clientX, event.clientY)) addProcessIngredient(index);
}

function setPotionColors(element, palette) {
  element.style.setProperty('--liquid', palette[0] || '#a18dac');
  element.style.setProperty('--liquid-2', palette[1] || palette[0] || '#ccb6b3');
  element.style.setProperty('--liquid-3', palette[2] || palette[1] || palette[0] || '#9ba898');
}

function strongestEmotionName(entries) {
  const strongest = new Map();
  for (const entry of entries) {
    if (!emotionAxes.some(axis => axis.name === entry.mood)) continue;
    const strength = Math.max(1, Math.min(4, Number(entry.intensity) || 1));
    if (!strongest.has(entry.mood) || strength > strongest.get(entry.mood)) strongest.set(entry.mood, strength);
  }
  return [...strongest].sort((a, b) => b[1] - a[1])[0]?.[0];
}

function stopperLipClipPath(bottleId) {
  const { y, curve } = LIP_OVERRIDES[bottleId] || DEFAULT_LIP;
  const curvePoints = Array.from({ length: 9 }, (_, index) => {
    const t = index / 8;
    return `${62 - 24 * t}% ${Number((y + curve * (1 - ((t - 0.5) * 2) ** 2)).toFixed(4))}%`;
  });
  return `polygon(0% 0%, 100% 0%, 100% ${y}%, ${curvePoints.join(', ')}, 0% ${y}%)`;
}

async function renderBottle(bottle, bottleId, stopperId, palette, isCurrent = () => true) {
  const resolvedBottleId = bottleIds.has(bottleId) ? bottleId : '01-round';
  const resolvedStopperId = Object.values(stopperIds).includes(stopperId) ? stopperId : '01-joy';
  const assetUrl = file => potionAssetUrls[`../assets/potions/${POTION_ASSET_SIZE}/${file}`]();
  const bottleRoot = `bottles/${resolvedBottleId}/`;
  const [emptyUrl, liquidUrl, highlightUrl, stopperUrl] = await Promise.all([
    assetUrl(`${bottleRoot}empty.webp`), assetUrl(`${bottleRoot}liquid.webp`),
    assetUrl(`${bottleRoot}highlight.webp`), assetUrl(`stoppers/${resolvedStopperId}.webp`),
  ]);
  if (!isCurrent()) return;
  bottle.dataset.shape = resolvedBottleId;
  if (bottle.id === 'detailBottle') {
    const bottom = bottleBottomPixels[resolvedBottleId] ?? 1024;
    bottle.style.setProperty('--detail-bottle-anchor', `${(-bottom / 1024 * 100).toFixed(3)}%`);
    const lift = bottom > bottleBottomPixels['01-round']
      ? Math.ceil((bottom - bottleBottomPixels['01-round']) * 330 / 1024) + 2 : 0;
    bottle.style.setProperty('--detail-bottle-translate', `${-lift}px`);
  }
  setPotionColors(bottle, palette);
  const isDisappointment = resolvedStopperId === '10-disappointment';
  bottle.style.setProperty('--stopper-lip-clip', isDisappointment ? 'none' : stopperLipClipPath(resolvedBottleId));
  const stopperBack = bottle.querySelector('.bottle-stopper-back');
  if (isDisappointment) {
    stopperBack.hidden = true;
    stopperBack.removeAttribute('src');
  } else {
    stopperBack.src = stopperUrl;
    stopperBack.hidden = false;
  }
  bottle.querySelector('.bottle-base').src = emptyUrl;
  bottle.style.setProperty('--bottle-liquid-mask', `url("${liquidUrl}")`);
  bottle.querySelector('.bottle-highlight').src = highlightUrl;
  bottle.querySelector('.bottle-stopper-top').src = stopperUrl;
}

async function renderResultBottle() {
  const renderId = ++resultBottleRender;
  const bottleId = state.selectedBottleId;
  const stopperId = stopperIds[strongestEmotionName(state.entries)] || '01-joy';
  try {
    await renderBottle($('resultBottle'), bottleId, stopperId, state.palette,
      () => renderId === resultBottleRender);
  } catch (error) {
    if (renderId === resultBottleRender) throw error;
    return;
  }
  if (renderId === resultBottleRender) {
    $('resultBottle').setAttribute('aria-label', `완성된 ${$('potionBottleShape').selectedOptions[0].textContent}`);
  }
}

function blendColor(from, to, fraction) {
  const amount = Math.max(0, Math.min(1, fraction));
  const channel = offset => Math.round(
    parseInt(from.slice(offset, offset + 2), 16) * (1 - amount)
    + parseInt(to.slice(offset, offset + 2), 16) * amount,
  ).toString(16).padStart(2, '0');
  return `#${channel(1)}${channel(3)}${channel(5)}`;
}

function revealBrewColors() {
  const palette = state.stirPalette;
  const count = palette.length;
  const revealed = [0, 1, 2].map(slot => {
    const index = Math.min(slot, count - 1);
    return blendColor(startingWater[slot], palette[index] || startingWater[slot], state.traceProgress * count - index);
  });
  setPotionColors($('cauldron'), revealed);
}

function prepareBrew() {
  state.traceProgress = 0; state.tracePointerId = null; state.brewDone = false;
  state.stirPalette = stirringEmotionPalette(state.entries);
  state.palette = state.stirPalette;
  $('finishButton').disabled = true;
  $('finishButton').hidden = true;
  $('brewStatus').textContent = '점선 소용돌이를 따라 드래그해 주세요.';
  $('cauldron').classList.remove('is-stirring');
  buildSpiralGuide();
  showScreen('brew');
  renderTrace();
}

function completeStir() {
  if (state.brewDone) return;
  state.brewDone = true;
  state.tracePointerId = null;
  state.traceProgress = 1;
  renderTrace();
  $('finishButton').disabled = false;
  $('finishButton').hidden = false;
  $('cauldron').classList.add('is-stirring');
  $('brewStatus').textContent = '';
}

function buildSpiralGuide() {
  let distance = 0;
  let previous;
  spiralTracePoints = Array.from({ length: 181 }, (_, index) => {
    const progress = index / 180;
    const radius = 1 - progress * .88;
    const angle = -.3 + progress * Math.PI * 3.5;
    const x = Number((160 + 144 * radius * Math.cos(angle)).toFixed(2));
    const y = Number((40 + 32 * radius * Math.sin(angle)).toFixed(2));
    if (previous) distance += Math.hypot(x - previous.x, y - previous.y);
    previous = { x, y };
    return { distance, command: `${index ? 'L' : 'M'}${x} ${y}` };
  });
  $('stirGuide').setAttribute('d', spiralTracePoints.map(point => point.command).join(' '));
}

function renderTrace() {
  const path = $('stirGuide');
  const length = path.getTotalLength();
  const covered = length * state.traceProgress;
  const tip = path.getPointAtLength(covered);
  let trace = '';
  if (covered > 0) {
    for (const point of spiralTracePoints) {
      if (point.distance >= covered) break;
      trace += `${point.command} `;
    }
    trace += `L${tip.x} ${tip.y}`;
  }
  for (const id of ['stirGlow', 'stirTrace']) $(id).setAttribute('d', trace);
  $('stirTip').setAttribute('cx', tip.x);
  $('stirTip').setAttribute('cy', tip.y);
  const percent = Math.round(state.traceProgress * 100);
  $('stirPad').setAttribute('aria-valuenow', String(percent));
  $('stirPad').setAttribute('aria-valuetext', `${percent}% 진행`);
  revealBrewColors();
}

function tracePointOnScreen(length, rect = $('stirSvg').getBoundingClientRect()) {
  const path = $('stirGuide');
  const point = path.getPointAtLength(length);
  return { x: rect.left + point.x / 320 * rect.width, y: rect.top + point.y / 80 * rect.height };
}

function distanceToTrace(event, length, rect) {
  const point = tracePointOnScreen(length, rect);
  return Math.hypot(event.clientX - point.x, event.clientY - point.y);
}

function stopTracing(event) {
  if (state.tracePointerId !== event.pointerId) return;
  state.tracePointerId = null;
  if ($('stirPad').hasPointerCapture(event.pointerId)) $('stirPad').releasePointerCapture(event.pointerId);
  if (!state.brewDone && state.traceProgress > 0) {
    $('brewStatus').textContent = `젓기 ${Math.round(state.traceProgress * 100)}% · 빛나는 지점부터 다시 드래그해 주세요.`;
  }
}

function traceMove(event) {
  if (state.tracePointerId !== event.pointerId || state.brewDone) return;
  const pot = $('cauldron').getBoundingClientRect();
  if (event.clientX < pot.left || event.clientX > pot.right || event.clientY < pot.top || event.clientY > pot.bottom) {
    stopTracing(event);
    return;
  }
  const path = $('stirGuide');
  const total = path.getTotalLength();
  const current = total * state.traceProgress;
  const limit = Math.min(total, current + Math.max(34, total * .09));
  const svgRect = $('stirSvg').getBoundingClientRect();
  let best = current;
  let distance = distanceToTrace(event, current, svgRect);
  for (let position = current + 2; position <= limit; position += 2) {
    const candidate = distanceToTrace(event, position, svgRect);
    if (candidate < distance) { best = position; distance = candidate; }
  }
  if (limit === total && distanceToTrace(event, total, svgRect) < distance) {
    best = total;
    distance = distanceToTrace(event, total, svgRect);
  }
  const threshold = Math.max(18, Math.min(27, svgRect.width * .075));
  if (best > current && distance <= threshold) {
    state.traceProgress = best / total;
    renderTrace();
    $('brewStatus').textContent = `젓기 ${Math.round(state.traceProgress * 100)}%`;
    if (state.traceProgress >= .995) completeStir();
  }
}

async function prepareResult() {
  if (!state.brewDone || resultTransitioning) return;
  resultTransitioning = true;
  $('finishButton').disabled = true;
  setPotionColors($('resultBottle'), state.palette);
  await renderResultBottle();
  const record = readRecord();
  const summary = { palette: state.palette, emotion: record.emotion, ingredients: { ...state.counts } };
  const initial = makeDefaultCopy(summary);
  $('potionTitle').value = initial.title;
  $('potionEffect').value = initial.effect;
  $('resultMeta').textContent = `${record.record_date} ${record.record_time} · ${record.emotion} · ${describeIngredients(state.counts)}`;
  $('saveError').textContent = '';
  state.aiSource = 'fallback';
  $('aiStatus').textContent = '';
  loadArt($('resultScreen'));
  if (!Element.prototype.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    showScreen('result');
    resultTransitioning = false;
    return;
  }
  const surface = $('stirPad').getBoundingClientRect();
  const x = surface.left + surface.width / 2;
  const y = surface.top + surface.height / 2;
  const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) + 36;
  const waveFrame = (offset, blur, spread, outerColor, innerColor, fill) => {
    const width = surface.width + (radius * 2 - surface.width) * offset;
    const height = surface.height + (radius * 2 - surface.height) * offset;
    return {
      offset, left: `${x - width / 2}px`, top: `${y - height / 2}px`,
      width: `${width}px`, height: `${height}px`,
      boxShadow: `0 0 ${blur}px ${spread}px ${outerColor}, inset 0 0 ${blur}px ${spread}px ${innerColor}`,
      backgroundColor: fill,
    };
  };
  const waves = Array.from({ length: 3 }, () => {
    const wave = document.createElement('div');
    wave.className = 'brew-result-wave';
    wave.setAttribute('aria-hidden', 'true');
    return wave;
  });
  document.body.append(...waves);
  try {
    await Promise.all(waves.map((wave, index) => wave.animate([
      waveFrame(0, 10, 0, '#f9e7bdcc', '#f9e7bd99', index === 0 ? '#f5eab377' : 'transparent'),
      waveFrame(.2, 18, 3, '#f9e7bdbb', '#f9e7bd88', 'transparent'),
      waveFrame(.85, 24, 5, '#f9e7bd66', '#f9e7bd44', 'transparent'),
      waveFrame(1, 28, 7, '#f9e7bd00', '#f9e7bd00', 'transparent'),
    ], { duration: 1000, delay: index * 150, easing: 'cubic-bezier(.2,.7,.35,1)', fill: 'forwards' }).finished));
    showScreen('result');
  } catch {
    if (state.screen === 'brew') showScreen('result');
  } finally {
    waves.forEach(wave => wave.remove());
    resultTransitioning = false;
  }
}

async function saveCurrentPotion() {
  if (brewPreview) {
    $('saveError').textContent = '젓기 미리보기에서는 포션을 저장하지 않습니다.';
    return;
  }
  const title = $('potionTitle').value.trim();
  const effect = $('potionEffect').value.trim();
  if (!title || !effect) { $('saveError').textContent = '이름과 효과를 모두 적어주세요.'; return; }
  const row = {
    id: state.draftId, created_at: new Date().toISOString(), ...readRecord(), palette: state.palette,
    ingredients: state.counts, appearance: { bottle: state.selectedBottleId, stopper: stopperIds[strongestEmotionName(state.entries)] || '01-joy', palette: state.palette },
    record_items: getEntries(),
    title, effect, ai_source: state.aiSource,
  };
  $('savePotion').disabled = true;
  $('saveError').textContent = '';
  try {
    await savePotion(row, state.user);
    state.dirty = false;
    state.cabinetFocusDate = row.record_date;
    showToast('포션을 물약장에 보관했어요.');
    showScreen('home');
  } catch (error) {
    $('saveError').textContent = error.message || '저장에 실패했어요. 다시 시도해 주세요.';
  } finally { $('savePotion').disabled = false; }
}

function cabinetMotionEnabled() {
  return state.screen === 'cabinet'
    && window.matchMedia('(min-width: 1150px) and (prefers-reduced-motion: no-preference)').matches;
}

function cancelCabinetMotion() {
  cabinetMotionToken++;
  clearTimeout(cabinetMotionTimer);
  delete $('cabinetScreen').dataset.cabinetMotion;
  if (state.cabinetView === 'calendar') $('potionDetail').hidden = true;
}

function finishCabinetMotion(hideDetail = false) {
  const token = ++cabinetMotionToken;
  clearTimeout(cabinetMotionTimer);
  cabinetMotionTimer = setTimeout(() => {
    if (token !== cabinetMotionToken) return;
    if (hideDetail) setCabinetView('calendar');
    delete $('cabinetScreen').dataset.cabinetMotion;
  }, CABINET_MOTION_MS + 30);
}

function setCabinetView(view) {
  state.cabinetView = view;
  $('cabinetScreen').dataset.cabinetView = view;
  $('potionDetail').hidden = view === 'calendar';
  $('potionDetail').inert = view === 'calendar';
}

function resetDetailEdits() {
  $('detailEditForm').hidden = true;
  $('detailReadView').hidden = false;
  $('detailRecipe').hidden = false;
  $('detailBottomActions').hidden = true;
  $('recordBookEditForm').hidden = true;
  $('potionDetail').querySelector('.cabinet-record-scroll').hidden = false;
  $('potionDetail').querySelector('.cabinet-record-actions').hidden = false;
}

function closeDetail(resetCalendar = true, animate = false) {
  const closing = animate && state.cabinetView === 'potion' && cabinetMotionEnabled()
    && $('detailEditForm').hidden && $('recordBookEditForm').hidden;
  cancelCabinetMotion();
  if (closing) $('cabinetScreen').dataset.cabinetMotion = 'closing';
  detailBottleRender++;
  recordBookRender++;
  recordBookUrls.forEach(url => URL.revokeObjectURL(url));
  recordBookUrls = [];
  state.selectedPotion = null;
  if (closing) $('potionDetail').inert = true;
  else setCabinetView('calendar');
  delete $('potionDetail').dataset.recordId;
  delete $('cabinetScreen').dataset.detailOpen;
  resetDetailEdits();
  if (resetCalendar && potionCabinet) potionCabinet.setPotions(state.potions);
  if (closing) finishCabinetMotion(true);
  window.scrollTo({ top: 0, behavior: 'instant' });
}

function mediaFormatLabel(entry) {
  const url = usableUrl(entry.url || entry.link || '');
  const candidates = [entry.name, entry.photo_path, entry.media_path, url && new URL(url).pathname];
  for (const candidate of candidates) {
    const extension = /\.([a-z0-9]{1,8})$/i.exec(candidate || '')?.[1]?.toUpperCase();
    if (extension && extension !== 'BIN') return extension;
  }
  const mime = (entry.mime || entry.blob?.type || '').split(';')[0].toLowerCase();
  const known = { 'image/jpeg': 'JPG', 'image/png': 'PNG', 'image/webp': 'WEBP', 'image/gif': 'GIF',
    'image/avif': 'AVIF', 'audio/mpeg': 'MP3', 'audio/mp4': 'M4A', 'audio/x-m4a': 'M4A',
    'audio/wav': 'WAV', 'audio/webm': 'WEBM', 'audio/ogg': 'OGG', 'audio/flac': 'FLAC',
    'video/mp4': 'MP4', 'video/quicktime': 'MOV', 'video/webm': 'WEBM' };
  return known[mime] || (url ? 'LINK' : '');
}

function recordBookEntry(entry, index) {
  const article = document.createElement('article');
  article.className = `cabinet-record-entry${entry.kind === 'text' ? ' is-text' : ''}`;
  const top = document.createElement('div'); top.className = 'cabinet-entry-top';
  const heading = document.createElement('strong'); heading.textContent = `${index + 1}. ${entry.time || '시간 미상'}`;
  const meta = document.createElement('span');
  meta.textContent = mediaKinds[entry.kind]?.label || '기록';
  top.append(heading, meta);
  const layout = document.createElement('div'); layout.className = 'cabinet-entry-layout';
  const left = document.createElement('div'); left.className = 'cabinet-entry-left';
  if (entry.kind !== 'text') {
    const media = document.createElement('div'); media.className = 'cabinet-entry-media';
    const mediaContent = document.createElement('div'); mediaContent.className = 'cabinet-entry-media-content';
    mediaContent.textContent = entry.name || mediaKinds[entry.kind]?.label || '첨부 매체';
    const mediaActions = document.createElement('div'); mediaActions.className = 'cabinet-entry-media-actions';
    const mediaEdit = document.createElement('button'); mediaEdit.type = 'button'; mediaEdit.className = 'cabinet-entry-media-action is-edit';
    mediaEdit.textContent = '수정'; mediaEdit.setAttribute('aria-label', `${index + 1}번째 첨부 매체 수정`);
    mediaEdit.addEventListener('click', () => editRecordEntry(index));
    const mediaDelete = document.createElement('button'); mediaDelete.type = 'button'; mediaDelete.className = 'cabinet-entry-media-action is-delete';
    mediaDelete.textContent = '삭제'; mediaDelete.setAttribute('aria-label', `${index + 1}번째 첨부 매체 삭제`);
    mediaDelete.addEventListener('click', () => deleteRecordAttachment(index, mediaDelete));
    mediaActions.append(mediaEdit, mediaDelete);
    const format = document.createElement('span'); format.className = 'cabinet-entry-media-format';
    format.textContent = mediaFormatLabel(entry);
    format.hidden = !format.textContent;
    media.append(mediaContent, format, mediaActions);
    left.append(media);
    const url = usableUrl(entry.url || entry.link || '');
    if (url) {
      const link = document.createElement('a'); link.href = url; link.target = '_blank'; link.rel = 'noopener noreferrer';
      link.textContent = entry.name || url; mediaContent.replaceChildren(link);
    } else if (entry.blob || entry.photo_path || entry.media_path) {
      const token = recordBookRender;
      itemUrlFor(entry).then(src => {
        if (!src) return;
        if (token !== recordBookRender || !mediaContent.isConnected) { URL.revokeObjectURL(src); return; }
        recordBookUrls.push(src);
        let element;
        if (entry.kind === 'photo') { element = document.createElement('img'); element.alt = entry.name || '기록 사진'; element.loading = 'lazy'; }
        else if (entry.kind === 'video') { element = document.createElement('video'); element.controls = true; element.preload = 'none'; }
        else if (entry.kind === 'voice' || entry.kind === 'music') { element = document.createElement('audio'); element.controls = true; element.preload = 'none'; }
        else { element = document.createElement('a'); element.download = entry.name || '첨부 파일'; element.textContent = entry.name || '첨부 파일 열기'; }
        if (element.tagName === 'A') element.href = src; else element.src = src;
        mediaContent.replaceChildren(element);
      }).catch(() => { mediaContent.textContent = '첨부 매체를 불러오지 못했어요.'; });
    }
  }
  const tags = document.createElement('div'); tags.className = 'cabinet-entry-tags';
  if (entry.mood) {
    const axis = emotionAxes.find(item => item.name === entry.mood);
    const strength = Math.max(1, Math.min(4, Math.round(Number(entry.intensity) || 1)));
    const mood = document.createElement('span'); mood.className = 'cabinet-entry-chip cabinet-entry-mood';
    mood.textContent = axis ? emotionLevel(entry.mood, strength) : entry.mood;
    mood.title = entry.mood;
    mood.style.backgroundColor = axis?.colors[strength - 1] || '#ead5b7';
    if (strength === 3) mood.style.color = '#0a0807';
    if (strength === 4) mood.style.color = '#fff8ec';
    tags.append(mood);
  }
  if (entry.weather?.trim()) {
    const weather = entry.weather.trim();
    const icon = { 맑음: '☀️', 흐림: '☁️', 비: '🌧️', 눈: '❄️', 바람: '💨' }[weather] || '🌤️';
    const chip = document.createElement('span'); chip.className = 'cabinet-entry-chip';
    chip.textContent = `${icon} ${weather}`;
    tags.append(chip);
  }
  if (entry.companions?.trim()) {
    const chip = document.createElement('span'); chip.className = 'cabinet-entry-chip';
    chip.textContent = `👤 ${entry.companions.trim()}`;
    tags.append(chip);
  }
  const story = document.createElement('div'); story.className = 'cabinet-entry-story';
  story.textContent = entry.story || '이 항목에 적힌 이야기가 없어요.';
  if (entry.kind === 'text') layout.append(tags, story);
  else { left.append(tags); layout.append(left, story); }
  const edit = document.createElement('button'); edit.type = 'button'; edit.className = 'cabinet-entry-edit';
  edit.textContent = '수정'; edit.setAttribute('aria-label', `${index + 1}번째 기록 수정`);
  edit.addEventListener('click', () => editRecordEntry(index));
  article.append(top, layout, edit);
  return article;
}

function recordEntriesFor(record) {
  if (record.record_items?.length) return record.record_items;
  return [{ id: record.id, kind: record.photo_path || record.photo_blob ? 'photo' : 'text',
    photo_path: record.photo_path || null, blob: record.photo_blob || null,
    date: record.record_date, time: record.record_time, mood: record.emotion, story: record.story || '' }];
}

function renderRecordBook(record) {
  recordBookRender++;
  recordBookUrls.forEach(url => URL.revokeObjectURL(url));
  recordBookUrls = [];
  $('recordBookTitle').textContent = record.title;
  const sameDay = potionsOnDate(record.record_date);
  $('recordBookNumber').textContent = `${Math.max(0, sameDay.findIndex(item => item.id === record.id)) + 1}번째 기록`;
  const diaryDate = /^(\d{4})-(\d{2})-(\d{2})$/.exec(record.record_date || '');
  $('recordBookDate').textContent = diaryDate ? `${diaryDate[1]}.${diaryDate[2]}.${diaryDate[3]}` : '날짜 미상';
  const createdAt = new Date(record.created_at || '');
  $('recordBookCreated').textContent = Number.isNaN(createdAt.getTime()) ? ''
    : `작성 ${new Intl.DateTimeFormat('ko-KR', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).format(createdAt)}`;
  $('recordBookEffect').textContent = record.effect || '';
  const ingredientList = $('recordBookIngredients'); ingredientList.replaceChildren();
  for (const [key, count] of Object.entries(record.ingredients || {})) {
    if (!ingredients[key] || Number(count) <= 0) continue;
    const card = document.createElement('div'); card.className = 'cabinet-ingredient-card';
    const img = document.createElement('img'); img.src = ingredients[key].art; img.alt = ''; img.loading = 'lazy';
    const title = document.createElement('strong'); title.textContent = ingredients[key].name;
    const amount = document.createElement('span'); amount.textContent = `${count}개`;
    card.append(img, title, amount); ingredientList.append(card);
  }
  if (!ingredientList.children.length) {
    const empty = document.createElement('p'); empty.textContent = '이 포션에 남은 재료 정보가 없어요.'; ingredientList.append(empty);
  }
  const entries = recordEntriesFor(record);
  $('recordBookEntries').replaceChildren(...entries.map(recordBookEntry));
  $('recordBookFavorite').setAttribute('aria-pressed', String(!!record.is_favorite));
  $('recordBookFavorite').textContent = record.is_favorite ? '★ 즐겨찾기' : '☆ 즐겨찾기';
  $('potionDetail').querySelector('.cabinet-record-scroll').scrollTop = 0;
}

function editRecordEntry(index) {
  const record = state.selectedPotion;
  if (!record) return;
  state.editingPotion = record;
  state.entries = recordEntriesFor(record).map(item => ({ ...item }));
  state.pageCount = state.entries.length;
  $('journalScreen').dataset.editingRecord = 'true';
  $('cancelRecordEdit').hidden = false;
  loadEntry(index);
  state.dirty = false;
  showScreen('journal');
  setBookPage(1);
}

async function deleteRecordAttachment(index, button) {
  const record = state.selectedPotion;
  const entries = record ? recordEntriesFor(record) : [];
  const entry = entries[index];
  if (!entry || entry.kind === 'text' || !window.confirm('이 항목의 첨부 매체를 삭제할까요? 이야기는 남습니다.')) return;
  button.disabled = true;
  const textEntry = {
    id: entry.id || crypto.randomUUID(), kind: 'text', date: entry.date || record.record_date,
    time: entry.time || record.record_time, story: entry.story || '', mood: entry.mood || record.emotion,
    intensity: entry.intensity, weather: entry.weather || '', companions: entry.companions || '',
  };
  try {
    const saved = await updatePotionRecordItems(record, entries.map((item, itemIndex) => itemIndex === index ? textEntry : item), state.user);
    Object.assign(record, saved);
    if (state.selectedPotion === record) renderRecordBook(record);
    showToast('첨부 매체를 삭제했어요. 이야기는 남아 있어요.');
  } catch (error) {
    button.disabled = false;
    showToast(error.message || '첨부 매체를 삭제하지 못했어요.');
  }
}

function potionsOnDate(key) {
  return state.potions
    .filter(record => (record.record_date || record.created_at?.slice(0, 10)) === key)
    .sort((a, b) => String(a.created_at || '').localeCompare(String(b.created_at || ''))
      || String(a.id || '').localeCompare(String(b.id || '')));
}

function orderedPotions() {
  return [...state.potions].sort((a, b) =>
    String(a.record_date || a.created_at?.slice(0, 10) || '').localeCompare(String(b.record_date || b.created_at?.slice(0, 10) || ''))
    || String(a.created_at || '').localeCompare(String(b.created_at || ''))
    || String(a.id || '').localeCompare(String(b.id || '')));
}

async function openCabinet() {
  if (storeMode === 'cloud' && !state.user) { openAccount(); return; }
  if (!state.profile) { showScreen('registration'); return; }
  if (!leavingDraft()) return;
  closeDetail(false);
  showScreen('cabinet');
  getPotionCabinet().setPotions([]);
  try {
    state.potions = await listPotions(state.user);
    getPotionCabinet().setPotions(state.potions, { focusDate: state.cabinetFocusDate });
    state.cabinetFocusDate = null;
  }
  catch { showToast('물약장을 불러오지 못했어요. 다시 시도해 주세요.'); }
}

function sizeDetailEffectInput() {
  const input = $('detailEffectInput');
  input.style.height = 'auto';
  input.style.height = `${input.scrollHeight}px`;
}

function updateDetailNavigation() {
  const record = state.selectedPotion;
  const ordered = orderedPotions();
  const index = ordered.findIndex(item => item.id === record?.id);
  const detailEditing = !$('detailEditForm').hidden;
  const editing = detailEditing || !$('recordBookEditForm').hidden;
  $('detailPrevious').hidden = index <= 0;
  $('detailNext').hidden = index < 0 || index >= ordered.length - 1;
  $('detailPrevious').disabled = editing;
  $('detailNext').disabled = editing;
  $('recordBookPrevious').disabled = index <= 0 || editing;
  $('recordBookNext').disabled = index < 0 || index >= ordered.length - 1 || editing;
  $('detailRecipe').hidden = detailEditing;
  $('detailBottomActions').hidden = !detailEditing || state.cabinetView !== 'potion';
  $('detailRecipe').disabled = editing;
}

function openDetail(record) {
  if (!record) return;
  const reversingClose = $('cabinetScreen').dataset.cabinetMotion === 'closing';
  if (reversingClose) {
    cancelCabinetMotion();
    $('cabinetScreen').dataset.cabinetMotion = 'opening';
  }
  const opening = state.cabinetView === 'calendar' && cabinetMotionEnabled();
  if (state.cabinetView === 'calendar') cancelCabinetMotion();
  if (opening) {
    $('cabinetScreen').dataset.cabinetMotion = 'opening';
    $('potionDetail').hidden = false;
    $('potionDetail').getBoundingClientRect();
  }
  state.selectedPotion = record;
  setCabinetView(state.cabinetView === 'recipe' ? 'recipe' : 'potion');
  $('potionDetail').dataset.recordId = record.id;
  $('cabinetScreen').dataset.detailOpen = 'true';
  resetDetailEdits();
  $('detailEditError').textContent = '';
  $('detailTitle').textContent = record.title;
  $('detailDate').textContent = [record.record_date, record.record_time, record.emotion].filter(Boolean).join(' · ');
  $('detailEffect').textContent = record.effect;
  $('potionDetail').querySelector('.detail-info-panel').scrollTop = 0;
  if (state.cabinetView === 'recipe') renderRecordBook(record);
  updateFavoriteButton(record);
  updateDetailNavigation();
  const renderId = ++detailBottleRender;
  const appearance = record.appearance || {};
  $('detailBottle').style.opacity = '0';
  $('detailBottle').style.visibility = 'visible';
  renderBottle($('detailBottle'), appearance.bottle, appearance.stopper, appearance.palette || record.palette || [],
    () => renderId === detailBottleRender && state.selectedPotion?.id === record.id)
    .then(async () => {
      if (renderId !== detailBottleRender) return;
      await Promise.all([...$('detailBottle').querySelectorAll('img')].filter(image => image.src)
        .map(image => image.decode().catch(() => {})));
      if (renderId === detailBottleRender) $('detailBottle').style.opacity = '1';
    })
    .catch(error => { if (renderId === detailBottleRender) showToast(error.message || '물약병을 불러오지 못했어요.'); });
  $('detailBottle').setAttribute('aria-label', `${record.title} 물약병`);
  if (opening || reversingClose) finishCabinetMotion();
  window.scrollTo({ top: 0, behavior: 'instant' });
}

function moveDetail(offset) {
  const record = state.selectedPotion;
  if (!record || !$('detailEditForm').hidden || !$('recordBookEditForm').hidden) return;
  const ordered = orderedPotions();
  const index = ordered.findIndex(item => item.id === record.id);
  const next = ordered[index + offset];
  if (next) {
    openDetail(next);
    getPotionCabinet().setPotions(state.potions, { focusDate: next.record_date });
  }
}
function updateFavoriteButton(record) {
  const favorite = !!record.is_favorite;
  const button = $('detailFavorite');
  button.setAttribute('aria-pressed', String(favorite));
  button.setAttribute('aria-label', favorite ? '즐겨찾기 해제' : '즐겨찾기');
  button.querySelector('img').src = favorite ? '/candlelit/cabinet-star-gold.webp' : '/candlelit/cabinet-star-silver.webp';
  button.querySelector('span').textContent = favorite ? '즐겨찾기 해제' : '즐겨찾기';
  $('recordBookFavorite').setAttribute('aria-pressed', String(favorite));
  $('recordBookFavorite').textContent = favorite ? '★ 즐겨찾기' : '☆ 즐겨찾기';
}

function googleName(user) {
  const metadata = user?.user_metadata || {};
  return String(metadata.name || metadata.full_name || metadata.preferred_username || user?.email?.split('@')[0] || '마법사님').trim().slice(0, 24) || '마법사님';
}

async function refreshAccount() {
  try { state.user = await currentUser(); }
  catch { state.user = null; }
  state.profile = readWorkshopProfile(state.user);
  $('accountInfo').textContent = state.user?.email || '';
  $('registrationError').textContent = '';
  $('registrationGoogleButton').hidden = storeMode !== 'cloud' || !!state.user;
  $('registrationForm').hidden = !state.user || !!state.profile;
  $('enterFromEntranceButton').hidden = !state.profile;
  $('entranceSettingsButton').hidden = !state.profile;
  const stage = !state.user ? 'signin' : state.profile ? 'ready' : 'setup';
  $('registrationScreen').dataset.stage = stage;
  $('registrationIntro').hidden = stage === 'signin';
  $('signInContent').hidden = stage !== 'signin';
  $('signInError').textContent = storeMode === 'unconfigured' ? 'Google 로그인 연결 설정이 필요합니다.' : '';
  $('registrationIntro').innerHTML = stage === 'setup' ? '공방에서 부를 이름을 적고<br>나만의 포션 이야기를 시작하세요.' : '';
  $('signInCopy').textContent = 'Google 계정으로 공방의 문을 열어보세요.';
  $('workshopName').placeholder = googleName(state.user);
  $('workshopWelcome').textContent = state.profile ? `${state.profile.name}님의 공방에 오신 것을 환영해요.` : '';
  $('homeScreen').dataset.theme = state.profile?.theme || '';
  $('nicknameInput').value = state.profile?.name || '';
  $('startButton').disabled = storeMode === 'unconfigured';
  $('cauldronJournalButton').disabled = storeMode === 'unconfigured';
  if (!brewPreview && (!state.user || !state.profile) && state.screen !== 'registration') showScreen('registration');
}

function openAccount() {
  refreshAccount().then(() => {
    if (!state.user || !state.profile) return;
    $('nicknameError').textContent = '';
    $('accountDialog').showModal();
  }).catch(error => showToast(error.message));
}

let confirmedDataAction;
function confirmDataAction(kind) {
  const deleting = kind === 'delete';
  $('confirmDataHeading').textContent = deleting ? '계정을 삭제할까요?' : '공방을 초기화할까요?';
  $('confirmDataCopy').textContent = deleting
    ? 'Google 로그인 계정과 모든 포션·첨부 파일을 삭제합니다. 되돌릴 수 없습니다.'
    : '모든 포션·첨부 파일과 공방 이름을 지웁니다.\nGoogle 계정은 유지됩니다.';
  $('confirmDataAction').textContent = deleting ? '계정 삭제' : '전체 초기화';
  $('confirmDataError').textContent = '';
  confirmedDataAction = kind;
  $('confirmDataDialog').showModal();
}

function bindEvents() {
  $('viewCabinetButton').addEventListener('click', openCabinet);
  $('mailboxButton').addEventListener('click', showMailboxToast);
  $('cabinetHomeButton').addEventListener('click', () => showScreen('home'));
  $('startButton').addEventListener('click', newPotion);
  $('cauldronJournalButton').addEventListener('click', newPotion);
  $('newPotionButton').addEventListener('click', newPotion);
  $('entranceSettingsButton').addEventListener('click', openAccount);
  $('homeSettingsButton').addEventListener('click', openAccount);
  $('enterFromEntranceButton').addEventListener('click', () => { if (state.profile) showScreen('home'); });
  $('registrationGoogleButton').addEventListener('click', async () => { try { await signIn(); } catch (error) { $('signInError').textContent = error.message; } });
  $('registrationForm').addEventListener('submit', async event => {
    event.preventDefault();
    const name = $('workshopName').value.trim() || $('workshopName').placeholder;
    $('registrationError').textContent = '';
    $('enterWorkshopButton').disabled = true;
    try {
      state.profile = await saveWorkshopProfile({ name }, state.user);
      await refreshAccount();
      showScreen('home');
    } catch (error) { $('registrationError').textContent = error.message || '공방 등록을 저장하지 못했어요.'; }
    finally { $('enterWorkshopButton').disabled = false; }
  });
  $('nicknameForm').addEventListener('submit', async event => {
    event.preventDefault();
    const button = $('saveNicknameButton');
    $('nicknameError').textContent = '';
    button.disabled = true;
    try {
      state.profile = await saveWorkshopProfile({ name: $('nicknameInput').value }, state.user);
      await refreshAccount();
      showToast('공방 주인 이름을 변경했습니다.', true);
    } catch (error) { $('nicknameError').textContent = error.message || '이름을 저장하지 못했어요.'; }
    finally { button.disabled = false; }
  });
  $('accountDialog').addEventListener('close', () => {
    const toast = $('toast');
    if (toast.parentElement === $('accountDialog')) document.body.append(toast);
  });
  $('signOutButton').addEventListener('click', async () => {
    if (!leavingDraft()) return;
    try { await signOut(); clearPrivateView(); $('accountDialog').close(); await refreshAccount(); showScreen('registration'); }
    catch { showToast('로그아웃하지 못했어요.'); }
  });
  $('deleteAccountButton').addEventListener('click', () => confirmDataAction('delete'));
  $('resetWorkshopButton').addEventListener('click', () => confirmDataAction('reset'));
  $('cancelDataAction').addEventListener('click', () => $('confirmDataDialog').close());
  $('confirmDataAction').addEventListener('click', async () => {
    const button = $('confirmDataAction');
    button.disabled = true;
    $('confirmDataError').textContent = '';
    try {
      if (confirmedDataAction === 'delete') await removeAccount();
      else await resetWorkshop();
      clearPrivateView();
      $('confirmDataDialog').close();
      $('accountDialog').close();
      await refreshAccount();
      showScreen('registration');
      showToast(confirmedDataAction === 'delete' ? '계정과 기록을 삭제했습니다.' : '공방을 초기화했습니다.');
    } catch (error) { $('confirmDataError').textContent = error.message || '요청을 완료하지 못했어요.'; }
    finally { button.disabled = false; }
  });
  $('photoInput').addEventListener('change', event => { const file = event.target.files[0]; event.target.value = ''; chooseAttachment(file); });
  $('attachmentMode').addEventListener('click', () => {
    state.photoReadId++;
    clearPhoto(); state.currentAudioBlob = null; state.currentAudioName = ''; state.linkUrl = '';
    state.attachmentCleared = true;
    $('attachmentUrl').value = ''; $('attachmentKind').value = 'file';
    setAttachmentMode(state.attachmentMode === 'file' ? 'link' : 'file');
    state.dirty = true; updateJournalStatus();
    if (state.attachmentMode === 'link') $('attachmentUrl').focus();
  });
  $('attachmentUrl').addEventListener('input', () => {
    state.linkUrl = $('attachmentUrl').value.trim();
    state.attachmentCleared = !state.linkUrl;
    $('attachmentKind').value = linkKind(state.linkUrl);
    $('linkHint').textContent = normalizedLinkUrl(state.linkUrl) ? '매체 종류를 확인하고 필요하면 바꿔 주세요.' : '웹 주소를 입력해 주세요.';
    $('photoError').textContent = ''; state.dirty = true; updateJournalStatus();
  });
  $('attachmentUrl').addEventListener('blur', () => {
    const normalized = normalizedLinkUrl($('attachmentUrl').value);
    if (normalized) { $('attachmentUrl').value = normalized; state.linkUrl = normalized; }
  });
  $('attachmentKind').addEventListener('change', () => { state.dirty = true; updateJournalStatus(); });
  $('photoPreview').addEventListener('error', () => {
    $('photoPreview').hidden = true;
  });
  const dropZone = $('photoDropZone');
  for (const name of ['dragenter', 'dragover']) dropZone.addEventListener(name, event => { event.preventDefault(); dropZone.classList.add('dragover'); });
  for (const name of ['dragleave', 'drop']) dropZone.addEventListener(name, event => { event.preventDefault(); dropZone.classList.remove('dragover'); });
  dropZone.addEventListener('drop', event => { if (event.dataTransfer.files[0]) chooseAttachment(event.dataTransfer.files[0]); });
  for (const id of ['recordDate', 'recordTime', 'recordStory', 'recordWeather', 'recordCompanions']) $(id).addEventListener('input', () => { state.dirty = true; $('entryError').textContent = ''; });
  $('emotionGrid').addEventListener('change', () => { state.dirty = true; renderEmotionScale(); });
  $('emotionIntensity').addEventListener('input', () => { state.dirty = true; renderEmotionScale(); });
  $('bookPageOne').addEventListener('focusin', () => { preferredJournalPage = 1; });
  $('bookPageTwo').addEventListener('focusin', () => { preferredJournalPage = 2; });
  $('bookBack').addEventListener('click', () => {
    if (singleJournalPage() && $('book').dataset.page === '2') { setBookPage(1); return; }
    if (state.entryIndex > 0) {
      if ((state.entryIndex < state.entries.length || editorHasContent()) && !commitEntry()) return;
      turnToEntry(state.entryIndex - 1, singleJournalPage() ? 2 : 1);
    }
  });
  $('bookNext').addEventListener('click', () => {
    if (singleJournalPage() && $('book').dataset.page === '1') {
      setBookPage(2); return;
    }
    if (!commitEntry()) return;
    state.pageCount = Math.max(state.pageCount, state.entryIndex + 2);
    turnToEntry(state.entryIndex + 1);
  });
  $('finishJournalButton').addEventListener('click', async () => {
    if (!(state.entryIndex === state.entries.length && state.entries.length && !editorHasContent()) && !commitEntry()) return;
    $('finishJournalButton').disabled = true;
    try {
      if (state.editingPotion) {
        const editedId = state.editingPotion.id;
        const saved = await updatePotionRecordItems(state.editingPotion, getEntries(), state.user);
        state.dirty = false;
        state.editingPotion = null;
        delete $('journalScreen').dataset.editingRecord;
        $('cancelRecordEdit').hidden = true;
        await openCabinet();
        openDetail(state.potions.find(item => item.id === editedId) || saved);
        showToast('기록을 수정했어요.');
        return;
      }
      const previousRecords = await listPotions(state.user);
      state.materialKeys = matchedIngredientKeys(getEntries(), previousRecords);
      state.counts = Object.fromEntries(state.materialKeys.map(key => [key, 1]));
      renderIngredients(); showScreen('ingredients');
    } catch (error) {
      console.error('재료 조건을 확인하지 못했습니다.', error);
      $('entryError').textContent = '이전 기록을 불러오지 못해 재료를 확인할 수 없어요. 다시 시도해 주세요.';
    } finally { $('finishJournalButton').disabled = false; }
  });
  $('cancelRecordEdit').addEventListener('click', async () => {
    const editedId = state.editingPotion?.id;
    state.dirty = false;
    state.editingPotion = null;
    delete $('journalScreen').dataset.editingRecord;
    $('cancelRecordEdit').hidden = true;
    await openCabinet();
    const record = state.potions.find(item => item.id === editedId);
    if (record) openDetail(record);
  });
  $('ingredientsBack').addEventListener('click', () => { showScreen('journal'); setBookPage(2); });
  window.addEventListener('resize', () => {
    if (state.screen !== 'journal') return;
    setBookPage(preferredJournalPage);
  });
  $('prepareButton').addEventListener('click', () => {
    state.order = [...state.materialKeys];
    state.processRemaining = state.order.map((key, index) => ({ key, index }));
    state.processPage = 0; state.processBusy = false;
    setPotionColors($('processCauldron'), startingWater);
    renderProcess(); showScreen('process');
  });
  $('processPrevious').addEventListener('click', () => { state.processPage--; renderProcess(); });
  $('processNext').addEventListener('click', () => { state.processPage++; renderProcess(); });
  $('processBoil').addEventListener('click', () => { if (!state.processRemaining.length && !state.processBusy) prepareBrew(); });
  const processCards = $('processCards');
  processCards.addEventListener('pointerdown', event => {
    const image = event.target.closest('.process-card-image');
    if (!image || processDrag || state.processBusy || (event.pointerType === 'mouse' && event.button !== 0)) return;
    event.preventDefault();
    const ghost = document.createElement('img');
    ghost.className = 'process-drag-image';
    ghost.src = image.src;
    ghost.alt = '';
    ghost.style.left = `${event.clientX}px`;
    ghost.style.top = `${event.clientY}px`;
    document.body.append(ghost);
    image.classList.add('is-dragging');
    image.setPointerCapture(event.pointerId);
    processDrag = { image, ghost, pointerId: event.pointerId, index: Number(image.closest('.process-card').dataset.index) };
  });
  window.addEventListener('pointermove', event => {
    if (!processDrag || processDrag.pointerId !== event.pointerId) return;
    processDrag.ghost.style.left = `${event.clientX}px`;
    processDrag.ghost.style.top = `${event.clientY}px`;
    $('processCauldron').classList.toggle('is-target', isOverProcessWater(event.clientX, event.clientY));
  });
  window.addEventListener('pointerup', event => stopProcessDrag(event));
  window.addEventListener('pointercancel', event => stopProcessDrag(event, true));
  processCards.addEventListener('keydown', event => {
    if ((event.key !== 'Enter' && event.key !== ' ') || !event.target.matches('.process-card-image')) return;
    event.preventDefault();
    addProcessIngredient(Number(event.target.closest('.process-card').dataset.index));
  });
  const stirPad = $('stirPad');
  stirPad.addEventListener('pointerdown', event => {
    if (state.brewDone || state.tracePointerId !== null) return;
    const length = $('stirGuide').getTotalLength() * state.traceProgress;
    const svgRect = $('stirSvg').getBoundingClientRect();
    const threshold = Math.max(22, Math.min(32, svgRect.width * .08));
    if (distanceToTrace(event, length, svgRect) > threshold) {
      $('brewStatus').textContent = '빛나는 지점에서 시작해 점선을 따라 드래그해 주세요.';
      return;
    }
    state.tracePointerId = event.pointerId;
    stirPad.setPointerCapture(event.pointerId);
    event.preventDefault();
  });
  stirPad.addEventListener('pointermove', traceMove);
  stirPad.addEventListener('pointerup', stopTracing);
  stirPad.addEventListener('pointercancel', stopTracing);
  stirPad.addEventListener('keydown', event => {
    if (!['ArrowRight', 'ArrowUp', 'Enter', ' '].includes(event.key) || state.brewDone) return;
    event.preventDefault();
    state.traceProgress = Math.min(1, state.traceProgress + .05);
    renderTrace();
    $('brewStatus').textContent = `젓기 ${Math.round(state.traceProgress * 100)}%`;
    if (state.traceProgress >= 1) completeStir();
  });
  $('finishButton').addEventListener('click', prepareResult);
  $('potionBottleShape').addEventListener('change', () => {
    state.selectedBottleId = $('potionBottleShape').value;
    state.dirty = true;
    $('saveError').textContent = '';
    renderResultBottle().catch(() => { $('saveError').textContent = '병 미리보기를 불러오지 못했어요. 다시 선택해 주세요.'; });
  });
  $('savePotion').addEventListener('click', saveCurrentPotion);
  $('potionCabinet').addEventListener('click', event => {
    if (event.target.closest('.cabinet-prev, .cabinet-next')) {
      if (state.selectedPotion) closeDetail(false);
      return;
    }
    const dayButton = event.target.closest('.cabinet-day.is-date');
    if (!dayButton || !$('potionCabinet').contains(dayButton)) return;
    const year = Number($('potionCabinet').querySelector('.cabinet-year')?.textContent);
    const month = Number($('potionCabinet').querySelector('.cabinet-month')?.textContent);
    const day = Number(dayButton.querySelector('span')?.textContent);
    if (!year || !month || !day) return;
    const key = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const first = potionsOnDate(key)[0];
    if (first) openDetail(first);
    else if (state.selectedPotion) closeDetail(false, true);
  }, true);
  $('closeDetail').addEventListener('click', () => closeDetail(false, true));
  $('closeRecipe').addEventListener('click', () => {
    recordBookRender++;
    recordBookUrls.forEach(url => URL.revokeObjectURL(url));
    recordBookUrls = [];
    resetDetailEdits();
    setCabinetView('potion');
    updateDetailNavigation();
    $('detailRecipe').focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: 'instant' });
  });
  $('detailRecipe').addEventListener('click', () => {
    if (!state.selectedPotion || !$('detailEditForm').hidden) return;
    setCabinetView('recipe');
    renderRecordBook(state.selectedPotion);
    $('closeRecipe').focus();
  });
  $('detailPrevious').addEventListener('click', () => moveDetail(-1));
  $('detailNext').addEventListener('click', () => moveDetail(1));
  $('recordBookPrevious').addEventListener('click', () => moveDetail(-1));
  $('recordBookNext').addEventListener('click', () => moveDetail(1));
  $('recordIngredientsPrevious').addEventListener('click', () => $('recordBookIngredients').scrollBy({ left: -$('recordBookIngredients').clientWidth * .8, behavior: 'smooth' }));
  $('recordIngredientsNext').addEventListener('click', () => $('recordBookIngredients').scrollBy({ left: $('recordBookIngredients').clientWidth * .8, behavior: 'smooth' }));
  $('recordBookFavorite').addEventListener('click', () => $('detailFavorite').click());
  $('recordBookEdit').addEventListener('click', () => {
    const record = state.selectedPotion;
    if (!record) return;
    $('recordBookTitleInput').value = record.title;
    $('recordBookEffectInput').value = record.effect;
    $('recordBookEditError').textContent = '';
    $('potionDetail').querySelector('.cabinet-record-scroll').hidden = true;
    $('potionDetail').querySelector('.cabinet-record-actions').hidden = true;
    $('recordBookEditForm').hidden = false;
    updateDetailNavigation();
    $('recordBookTitleInput').focus();
  });
  $('detailEffectInput').addEventListener('input', sizeDetailEffectInput);
  window.addEventListener('resize', () => {
    if (!$('detailEditForm').hidden) sizeDetailEffectInput();
  });
  $('detailEdit').addEventListener('click', () => {
    const record = state.selectedPotion;
    if (!record) return;
    $('detailEffectInput').value = record.effect;
    $('detailEditError').textContent = '';
    $('detailReadView').hidden = true;
    $('detailEditForm').hidden = false;
    sizeDetailEffectInput();
    updateDetailNavigation();
    $('detailEffectInput').focus();
  });
  $('detailCancel').addEventListener('click', () => {
    $('detailEditForm').hidden = true;
    $('detailReadView').hidden = false;
    updateDetailNavigation();
    $('detailEdit').focus();
  });
  $('detailBottomCancel').addEventListener('click', () => $('detailCancel').click());
  $('detailEditForm').addEventListener('submit', async event => {
    event.preventDefault();
    const record = state.selectedPotion;
    if (!record) return;
    const saveButton = $('detailSave');
    saveButton.disabled = true;
    $('detailBottomSave').disabled = true;
    $('detailEditError').textContent = '';
    try {
      const saved = await updatePotionCopy(record, record.title, $('detailEffectInput').value, state.user);
      record.title = saved.title;
      record.effect = saved.effect;
      $('detailTitle').textContent = saved.title;
      $('detailEffect').textContent = saved.effect;
      $('recordBookEffect').textContent = saved.effect;
      $('detailEditForm').hidden = true;
      $('detailReadView').hidden = false;
      updateDetailNavigation();
      $('detailEdit').focus();
      showToast('포션 정보를 수정했어요.');
    } catch (error) {
      $('detailEditError').textContent = error.message || '수정하지 못했어요. 다시 시도해 주세요.';
    } finally {
      saveButton.disabled = false;
      $('detailBottomSave').disabled = false;
    }
  });
  $('recordBookCancel').addEventListener('click', () => {
    resetDetailEdits();
    updateDetailNavigation();
    $('recordBookEdit').focus();
  });
  $('recordBookEditForm').addEventListener('submit', async event => {
    event.preventDefault();
    const record = state.selectedPotion;
    if (!record) return;
    const saveButton = $('recordBookSave');
    saveButton.disabled = true;
    $('recordBookEditError').textContent = '';
    try {
      const saved = await updatePotionCopy(record, $('recordBookTitleInput').value, $('recordBookEffectInput').value, state.user);
      record.title = saved.title;
      record.effect = saved.effect;
      $('detailTitle').textContent = saved.title;
      $('detailEffect').textContent = saved.effect;
      $('detailBottle').setAttribute('aria-label', `${saved.title} 물약병`);
      $('recordBookTitle').textContent = saved.title;
      $('recordBookEffect').textContent = saved.effect;
      resetDetailEdits();
      updateDetailNavigation();
      $('recordBookEdit').focus();
      showToast('포션 정보를 수정했어요.');
    } catch (error) {
      $('recordBookEditError').textContent = error.message || '포션 정보를 수정하지 못했어요. 다시 시도해 주세요.';
    } finally { saveButton.disabled = false; }
  });
  $('detailFavorite').addEventListener('click', async () => {
    const record = state.selectedPotion;
    if (!record) return;
    const button = $('detailFavorite');
    button.disabled = true;
    try {
      const saved = await setPotionFavorite(record, !record.is_favorite, state.user);
      record.is_favorite = saved.is_favorite;
      updateFavoriteButton(record);
      getPotionCabinet().setPotions(state.potions, { focusDate: record.record_date });
      showToast(record.is_favorite ? '즐겨찾기에 추가했어요.' : '즐겨찾기를 해제했어요.');
    } catch (error) {
      showToast(error.message || '즐겨찾기를 바꾸지 못했어요.');
    } finally {
      button.disabled = false;
    }
  });
  $('deletePotion').addEventListener('click', async () => {
    const record = state.selectedPotion;
    if (!record || !window.confirm('이 포션과 첨부 파일을 삭제할까요?')) return;
    const button = $('deletePotion');
    button.disabled = true;
    let deleteError;
    try { await removePotion(record); }
    catch (error) { deleteError = error; }
    try {
      state.potions = await listPotions(state.user);
      getPotionCabinet().setPotions(state.potions);
      if (!state.potions.some(item => item.id === record.id)) closeDetail(false);
      showToast(deleteError?.message || '포션을 삭제했습니다.');
    } catch (error) { showToast(deleteError?.message || error.message || '삭제 후 목록을 갱신하지 못했어요.'); }
    finally { button.disabled = false; }
  });
  window.addEventListener('beforeunload', event => { if (state.dirty) { event.preventDefault(); event.returnValue = ''; } });
  if (supabase) supabase.auth.onAuthStateChange(event => {
    if (event === 'SIGNED_OUT') clearPrivateView();
    setTimeout(refreshAccount, 0);
  });
}

renderEmotions();
bindEvents();
if (brewPreview) {
  state.entries = [{
    id: 'brew-preview', date: new Date().toISOString().slice(0, 10), time: '12:00',
    mood: '기쁨', intensity: 2, story: '',
  }];
  prepareBrew();
} else {
  refreshAccount();
}

let fireflyRequested = false;
function loadFireflyCursor(event) {
  if (fireflyRequested || (event.pointerType !== 'mouse' && event.pointerType !== 'pen')) return;
  fireflyRequested = true;
  document.removeEventListener('pointermove', loadFireflyCursor);
  const pointer = { x: event.clientX, y: event.clientY };
  import('./firefly-cursor.jsx').then(({ mountFireflyCursor }) => mountFireflyCursor(pointer))
    .catch(error => console.error('반딧불 커서 빛을 불러오지 못했습니다.', error));
}
document.addEventListener('pointermove', loadFireflyCursor, { passive: true });
