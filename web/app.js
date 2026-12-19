import { analyzePhoto } from './colors.js';
import { ingredients, describeIngredients, makeDefaultCopy } from './data.js';
import { matchedIngredientKeys } from './ingredient-rules.js';
import { storeMode, supabase, currentUser, readWorkshopProfile, saveWorkshopProfile, signIn, signOut, savePotion, listPotions, setPotionFavorite, photoUrlFor, itemUrlFor, removePotion, removeAccount } from './store.js';
import { createPotionCabinet } from './potion-cabinet.js';
import { mediaKinds, usableUrl } from './media.js';
import { emotionAxes, emotionLevel, stirringEmotionPalette } from './emotions.js';

const $ = id => document.getElementById(id);
const screenNames = ['registration', 'home', 'journal', 'ingredients', 'process', 'brew', 'result', 'cabinet'];
const state = {
  user: null, profile: null, screen: 'registration', photoBlob: null, photoUrl: null, photoName: '', photoPalette: [], palette: [], stirPalette: [], photoReadId: 0,
  entries: [], entryIndex: 0, pageCount: 1, currentKind: 'photo', currentAudioBlob: null, currentAudioName: '', materialKeys: [], counts: {}, order: [], processRemaining: [], processPage: 0, processBusy: false,
  traceProgress: 0, tracePointerId: null, brewDone: false, draftId: null, dirty: false, aiSource: 'fallback',
  potions: [], cabinetFocusDate: null, selectedPotion: null, detailUrls: [], soundOn: localStorage.getItem('potion-sound') !== 'off',
};
let toastTimer;
let mailboxToastTimer;
let audioContext;
let processDrag;
let potionCabinet;
let resultTransitioning = false;

function selectedEmotion() { return document.querySelector('input[name="emotion"]:checked')?.value || emotionAxes[0].name; }
function renderEmotionScale() {
  const axis = emotionAxes.find(item => item.name === selectedEmotion()) || emotionAxes[0];
  const value = Number($('emotionIntensity').value);
  $('emotionIntensity').setAttribute('aria-valuetext', emotionLevel(axis.name, value));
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
    label.append(input, span); return label;
  }));
  renderEmotionScale();
}

function getPotionCabinet() {
  potionCabinet ||= createPotionCabinet($('potionCabinet'), { onOpenPotion: openDetail });
  return potionCabinet;
}

function showToast(message) {
  const toast = $('toast');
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
    const color = potions[0]?.palette?.[0];
    const residue = /^#[\da-f]{6}$/i.test(color || '') ? color : '';
    section.dataset.homeResidue = residue;
    section.dispatchEvent(new CustomEvent('home-residue-change', { detail: residue }));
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
  }
  if (section.classList.contains('desk-screen')) section.style.backgroundImage = "url('/candlelit/desk.webp')";
  if (section.id === 'brewScreen' || section.id === 'processScreen') section.style.backgroundImage = "url('/candlelit/workshop.webp')";
  if (section.id === 'cabinetScreen') section.style.backgroundImage = "url('/candlelit/shop.webp')";
}

function showScreen(name) {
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
    $('homeNav').hidden = name === 'home' || name === 'registration' || name === 'journal' || name === 'ingredients' || name === 'process' || name === 'brew' || name === 'cabinet';
    $('accountButton').hidden = name === 'home' || name === 'journal' || name === 'ingredients' || name === 'process' || name === 'brew' || name === 'cabinet';
    $('cursorLight').hidden = true;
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
  state.photoBlob = null; state.photoUrl = null; state.photoName = ''; state.photoPalette = []; state.palette = [];
  $('photoPreview').hidden = true;
  $('photoPreview').removeAttribute('src');
  $('photoFilename').textContent = '';
  $('photoFilename').hidden = true;
  $('photoError').textContent = '';
}

function resetDraft() {
  state.photoReadId++;
  clearPhoto();
  state.entries = [];
  state.entryIndex = 0; state.pageCount = 1; state.currentAudioBlob = null; state.currentAudioName = '';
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
  state.dirty = false;
  resetDraft();
  state.potions = [];
  state.cabinetFocusDate = null;
  state.selectedPotion = null;
  $('potionCabinet').replaceChildren();
  potionCabinet = null;
  $('potionDetail').hidden = true;
  releaseDetailPhoto();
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
  $('book').dataset.page = String(page);
  $('bookPageIndicator').textContent = `Page ${state.entryIndex + 1} of ${state.pageCount}`;
  const mobile = window.matchMedia('(max-width:700px)').matches;
  $('bookBack').hidden = state.entryIndex === 0 && !(mobile && page === 2);
  $('bookBack').textContent = '이전 페이지';
  const showingLeftPage = mobile && page === 1;
  $('bookNext').textContent = showingLeftPage || state.entryIndex + 1 < state.pageCount ? '다음 페이지' : '페이지 추가';
  $('bookNext').disabled = false;
  $('finishJournalButton').hidden = false;
  $('finishJournalButton').textContent = '입력 완료';
}

async function choosePhoto(file) {
  if (!file) return;
  const reading = ++state.photoReadId;
  $('photoError').textContent = '';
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
    $('photoFilename').textContent = fileTypeName(file);
    $('photoFilename').hidden = false;
    $('entryError').textContent = '';
    updateJournalStatus();
  } catch (error) {
    if (reading !== state.photoReadId) return;
    clearPhoto();
    state.photoBlob = file; state.photoName = file.name; state.photoPalette = ['#ab9684'];
    state.photoUrl = URL.createObjectURL(file); state.dirty = true;
    $('photoPreview').src = state.photoUrl; $('photoPreview').hidden = false;
    $('photoFilename').textContent = fileTypeName(file);
    $('photoFilename').hidden = false;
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
async function chooseAttachment(file) {
  if (!file) return;
  const kind = fileKind(file);
  if (kind === 'photo') {
    if (state.currentKind !== 'photo') { state.currentKind = 'photo'; updateEntryFields(); }
    await choosePhoto(file);
    return;
  }
  if (state.currentKind !== kind) { state.currentKind = kind; updateEntryFields(); }
  clearPhoto();
  state.currentAudioBlob = file; state.currentAudioName = file.name; state.dirty = true;
  $('photoFilename').textContent = fileTypeName(file);
  $('photoFilename').hidden = false;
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
    state.currentAudioBlob = null; state.currentAudioName = '';
    $('entryError').textContent = ''; $('photoError').textContent = '';
    state.dirty = true;
    updateJournalStatus();
  }
}

function updateJournalStatus() {
  const firstPhotoIndex = state.entries.findIndex(entry => entry.kind === 'photo');
  const currentPhotoFirst = !!state.photoBlob && state.currentKind === 'photo' && (firstPhotoIndex < 0 || state.entryIndex <= firstPhotoIndex);
  state.palette = (currentPhotoFirst ? state.photoPalette : state.entries[firstPhotoIndex]?.palette) || ['#ab9684'];
  setBookPage(Number($('book').dataset.page || 1));
}

function editorHasContent() {
  return !!(state.photoBlob || state.currentAudioBlob || $('recordStory').value.trim());
}

function commitEntry() {
  const kind = state.photoBlob ? 'photo' : state.currentAudioBlob ? state.currentKind : 'text';
  const story = $('recordStory').value.trim();
  $('entryError').textContent = ''; $('photoError').textContent = '';
  const fail = message => { $('entryError').textContent = message; return false; };
  if (!$('recordDate').value || !$('recordTime').value) return fail('날짜와 시간을 적어주세요.');
  if (kind === 'text' && !story) return fail('파일이나 이야기를 입력해 주세요.');
  const existing = state.entries[state.entryIndex];
  const id = existing?.id || crypto.randomUUID();
  const entry = { id, kind, date: $('recordDate').value, time: $('recordTime').value,
    story, mood: selectedEmotion(), intensity: Number($('emotionIntensity').value),
    weather: $('recordWeather').value, companions: $('recordCompanions').value.trim() };
  if (kind === 'photo') { entry.blob = state.photoBlob; entry.name = state.photoName; entry.palette = state.photoPalette; }
  if (['voice', 'music', 'video', 'file'].includes(kind) && state.currentAudioBlob) {
    entry.blob = state.currentAudioBlob; entry.name = state.currentAudioName; entry.mime = state.currentAudioBlob.type;
  }
  state.entries[state.entryIndex] = entry;
  state.dirty = true;
  updateJournalStatus();
  return true;
}

function loadEntry(index) {
  state.photoReadId++;
  clearPhoto();
  state.currentAudioBlob = null; state.currentAudioName = '';
  state.entryIndex = index;
  const entry = state.entries[index];
  state.currentKind = entry?.kind || 'photo';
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
    state.photoBlob = entry.blob; state.photoName = entry.name; state.photoPalette = entry.palette || [];
    state.photoUrl = URL.createObjectURL(entry.blob);
    $('photoPreview').src = state.photoUrl; $('photoPreview').hidden = false;
    $('photoFilename').textContent = entry.name ? fileTypeName({ name: entry.name }) : '이미지 파일';
    $('photoFilename').hidden = false;
  }
  if (['voice', 'music', 'video', 'file'].includes(entry?.kind) && entry.blob) {
    state.currentAudioBlob = entry.blob; state.currentAudioName = entry.name || '소리 파일';
  }
  if (state.currentAudioName) { $('photoFilename').textContent = fileTypeName({ name: state.currentAudioName, type: entry.mime }); $('photoFilename').hidden = false; }
  updateJournalStatus();
}

function turnToEntry(index) {
  loadEntry(index);
  setBookPage(1);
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
  sound('brew');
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
  const startingWater = ['#9AA6BE', '#A98C75', '#68758F'];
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
  $('brewStatus').textContent = '소용돌이를 완성했어요. 포션을 완성하세요.';
  sound('brew');
}

function buildSpiralGuide() {
  const points = Array.from({ length: 181 }, (_, index) => {
    const progress = index / 180;
    const radius = 1 - progress * .88;
    const angle = -.3 + progress * Math.PI * 3.5;
    return `${index ? 'L' : 'M'}${(160 + 144 * radius * Math.cos(angle)).toFixed(2)} ${(40 + 32 * radius * Math.sin(angle)).toFixed(2)}`;
  });
  const path = points.join(' ');
  for (const id of ['stirGuide', 'stirGlow', 'stirTrace']) $(id).setAttribute('d', path);
}

function renderTrace() {
  const path = $('stirGuide');
  const length = path.getTotalLength();
  const covered = length * state.traceProgress;
  for (const id of ['stirGlow', 'stirTrace']) $(id).style.strokeDasharray = `${covered} ${length + 1}`;
  const tip = path.getPointAtLength(covered);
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
  const pot = $('cauldron').getBoundingClientRect();
  const x = pot.left + pot.width * .5;
  const y = pot.top + pot.height * .18;
  const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) + 4;
  const glow = document.createElement('div');
  glow.className = 'brew-result-glow';
  glow.setAttribute('aria-hidden', 'true');
  glow.style.setProperty('--glow-x', `${x}px`);
  glow.style.setProperty('--glow-y', `${y}px`);
  document.body.append(glow);
  try {
    await glow.animate([
      { clipPath: `circle(0px at ${x}px ${y}px)` },
      { clipPath: `circle(${radius}px at ${x}px ${y}px)` },
    ], { duration: 520, easing: 'ease-out', fill: 'forwards' }).finished;
    showScreen('result');
    await glow.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 380, easing: 'ease-in', fill: 'forwards' }).finished;
  } catch {
    if (state.screen === 'brew') showScreen('result');
  } finally {
    glow.remove();
    resultTransitioning = false;
  }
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
    state.cabinetFocusDate = row.record_date;
    showToast('포션을 물약장에 보관했어요.');
    await openCabinet();
  } catch (error) {
    $('saveError').textContent = error.message || '저장에 실패했어요. 다시 시도해 주세요.';
  } finally { $('savePotion').disabled = false; }
}

function releaseDetailPhoto() {
  for (const url of state.detailUrls) URL.revokeObjectURL(url);
  state.detailUrls = [];
  $('detailPhoto').hidden = true;
  $('detailPhoto').removeAttribute('src');
  $('detailEntries').replaceChildren();
}

async function openCabinet() {
  if (storeMode === 'cloud' && !state.user) { openAccount(); return; }
  if (!state.profile) { showScreen('registration'); return; }
  if (!leavingDraft()) return;
  state.selectedPotion = null;
  $('potionDetail').hidden = true;
  releaseDetailPhoto();
  showScreen('cabinet');
  try {
    state.potions = await listPotions(state.user);
    getPotionCabinet().setPotions(state.potions, { focusDate: state.cabinetFocusDate });
    state.cabinetFocusDate = null;
  }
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
  updateFavoriteButton(record);
  releaseDetailPhoto();
  const items = Array.isArray(record.record_items) ? record.record_items : [];
  $('detailStory').hidden = items.length > 0;
  if (items.length) {
    for (const [index, item] of items.entries()) {
      if (!mediaKinds[item.kind]) continue;
      const card = document.createElement('section'); card.className = 'detail-entry';
      const heading = document.createElement('h4'); heading.textContent = `${index + 1}. ${mediaKinds[item.kind].label}`;
      const meta = document.createElement('p'); meta.textContent = [item.date || record.record_date, item.time, item.mood, item.weather, item.companions && `함께한 사람: ${item.companions}`].filter(Boolean).join(' · ');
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
            const media = ['photo', 'video', 'voice', 'music'].includes(item.kind) ? document.createElement(item.kind === 'photo' ? 'img' : item.kind === 'video' ? 'video' : 'audio') : document.createElement('a');
            media.src = url;
            if (item.kind === 'photo') media.alt = item.name || '기록 사진';
            else if (item.kind === 'file') { media.href = url; media.download = item.name || '첨부 파일'; media.textContent = `${item.name || '첨부 파일'} 내려받기`; }
            else media.controls = true;
            card.append(media);
            if (item.kind !== 'file') {
              const download = document.createElement('a'); download.href = url; download.download = item.name || '첨부 파일';
              download.textContent = '첨부 파일 내려받기'; card.append(download);
            }
          }
        } catch (error) { showToast(error.message); }
      }
    }
    $('potionDetail').dataset.ready = 'true';
    if (window.matchMedia('(max-width: 700px)').matches) $('potionDetail').scrollIntoView({ behavior: 'smooth', block: 'start' });
    return;
  }
  try {
    const url = await photoUrlFor(record);
    if (state.selectedPotion !== record) { if (url) URL.revokeObjectURL(url); return; }
    if (url) { state.detailUrls.push(url); $('detailPhoto').src = url; $('detailPhoto').hidden = false; }
  } catch (error) { showToast(error.message); }
  $('potionDetail').dataset.ready = 'true';
  if (window.matchMedia('(max-width: 700px)').matches) $('potionDetail').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function updateFavoriteButton(record) {
  const favorite = !!record.is_favorite;
  const button = $('detailFavorite');
  button.setAttribute('aria-pressed', String(favorite));
  button.querySelector('img').src = favorite ? '/candlelit/cabinet-star-gold.webp' : '/candlelit/cabinet-star-silver.webp';
  button.querySelector('span').textContent = favorite ? '즐겨찾기 해제' : '즐겨찾기';
}

async function refreshAccount() {
  try { state.user = await currentUser(); }
  catch { state.user = null; }
  state.profile = readWorkshopProfile(state.user);
  $('accountInfo').textContent = state.user?.email || '';
  $('accountInfo').hidden = !state.user?.email;
  $('registrationError').textContent = storeMode === 'unconfigured' ? '서비스를 준비 중입니다.' : '';
  $('registrationGoogleButton').hidden = storeMode !== 'cloud' || !!state.user;
  $('registrationForm').hidden = storeMode === 'unconfigured' || (storeMode === 'cloud' && !state.user);
  $('registrationScreen').dataset.stage = storeMode === 'cloud' && !state.user ? 'signin' : 'setup';
  $('registrationScreen').querySelector('.home-copy').innerHTML = storeMode === 'cloud' && !state.user
    ? 'Google 계정으로 공방 문을 열고<br>오늘의 기록을 포션으로 남겨보세요.'
    : '공방에서 부를 이름을 적고<br>나만의 포션 이야기를 시작하세요.';
  if (state.user && !state.profile && !$('workshopName').value) {
    $('workshopName').value = (state.user.user_metadata?.full_name || '').slice(0, 24);
  }
  $('workshopWelcome').textContent = state.profile ? `${state.profile.name}님의 공방에 오신 것을 환영해요.` : '';
  $('homeScreen').dataset.theme = state.profile?.theme || '';
  $('signInButton').hidden = storeMode !== 'cloud' || !!state.user;
  $('signOutButton').hidden = storeMode !== 'cloud' || !state.user;
  $('deleteAccountButton').hidden = storeMode === 'unconfigured' || (storeMode === 'cloud' && !state.user);
  $('homeNav').hidden = state.screen === 'home' || state.screen === 'registration' || state.screen === 'journal' || state.screen === 'ingredients' || state.screen === 'process' || state.screen === 'cabinet';
  $('accountButton').hidden = state.screen === 'home' || state.screen === 'journal' || state.screen === 'ingredients' || state.screen === 'process' || state.screen === 'cabinet';
  $('deleteAccountButton').textContent = storeMode === 'demo' ? '모든 기록 삭제' : '계정과 모든 기록 삭제';
  $('accountButton').textContent = storeMode !== 'cloud' ? '설정' : state.user ? '내 계정' : '계정';
  $('accountHeading').textContent = storeMode === 'cloud' ? '공방 계정' : '공방 설정';
  $('startButton').disabled = storeMode === 'unconfigured';
  $('cauldronJournalButton').disabled = storeMode === 'unconfigured';
  if (!state.profile && state.screen !== 'registration') showScreen('registration');
  else if (state.profile && state.screen === 'registration') showScreen('home');
}

function openAccount() { refreshAccount().then(() => $('accountDialog').showModal()); }

function bindEvents() {
  $('homeNav').addEventListener('click', () => { if (leavingDraft()) showScreen(state.profile ? 'home' : 'registration'); });
  $('viewCabinetButton').addEventListener('click', openCabinet);
  $('mailboxButton').addEventListener('click', showMailboxToast);
  $('cabinetHomeButton').addEventListener('click', () => showScreen('home'));
  $('startButton').addEventListener('click', newPotion);
  $('cauldronJournalButton').addEventListener('click', newPotion);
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
  $('photoInput').addEventListener('change', event => { const file = event.target.files[0]; event.target.value = ''; chooseAttachment(file); });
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
  $('bookBack').addEventListener('click', () => {
    if (window.matchMedia('(max-width:700px)').matches && $('book').dataset.page === '2') { setBookPage(1); return; }
    if (state.entryIndex > 0) {
      if ((state.entryIndex < state.entries.length || editorHasContent()) && !commitEntry()) return;
      turnToEntry(state.entryIndex - 1);
    }
  });
  $('bookNext').addEventListener('click', () => {
    if (window.matchMedia('(max-width:700px)').matches && $('book').dataset.page === '1') {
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
      const previousRecords = await listPotions(state.user);
      state.materialKeys = matchedIngredientKeys(getEntries(), previousRecords);
      state.counts = Object.fromEntries(state.materialKeys.map(key => [key, 1]));
      renderIngredients(); showScreen('ingredients');
    } catch (error) {
      console.error('재료 조건을 확인하지 못했습니다.', error);
      $('entryError').textContent = '이전 기록을 불러오지 못해 재료를 확인할 수 없어요. 다시 시도해 주세요.';
    } finally { $('finishJournalButton').disabled = false; }
  });
  $('ingredientsBack').addEventListener('click', () => { showScreen('journal'); setBookPage(2); });
  window.addEventListener('resize', () => { if (state.screen === 'journal') setBookPage(Number($('book').dataset.page || 1)); });
  $('prepareButton').addEventListener('click', () => {
    state.order = [...state.materialKeys];
    state.processRemaining = state.order.map((key, index) => ({ key, index }));
    state.processPage = 0; state.processBusy = false;
    $('processCauldron').style.removeProperty('--liquid');
    $('processCauldron').style.removeProperty('--liquid-2');
    $('processCauldron').style.removeProperty('--liquid-3');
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
  $('savePotion').addEventListener('click', saveCurrentPotion);
  $('closeDetail').addEventListener('click', () => { state.selectedPotion = null; $('potionDetail').hidden = true; releaseDetailPhoto(); });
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
    if (!state.selectedPotion || !window.confirm('이 포션과 첨부 파일을 삭제할까요?')) return;
    try { await removePotion(state.selectedPotion); state.selectedPotion = null; $('potionDetail').hidden = true; releaseDetailPhoto(); state.potions = await listPotions(state.user); getPotionCabinet().setPotions(state.potions); showToast('포션을 삭제했습니다.'); }
    catch (error) { showToast(error.message || '삭제하지 못했어요.'); }
  });
  window.addEventListener('beforeunload', event => { if (state.dirty) { event.preventDefault(); event.returnValue = ''; } });
  if (supabase) supabase.auth.onAuthStateChange(event => {
    if (event === 'SIGNED_OUT') clearPrivateView();
    setTimeout(refreshAccount, 0);
  });
}

renderEmotions();
bindEvents();
refreshAccount();

const cursorLight = $('cursorLight');
if (window.matchMedia('(pointer: fine) and (prefers-reduced-motion: no-preference)').matches) {
  let cursorFrame = 0;
  let cursorX = 0;
  let cursorY = 0;
  document.addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse' && event.pointerType !== 'pen') return;
    if (state.screen === 'home') { cursorLight.hidden = true; return; }
    cursorX = event.clientX;
    cursorY = event.clientY;
    cursorLight.hidden = false;
    if (cursorFrame) return;
    cursorFrame = requestAnimationFrame(() => {
      cursorLight.style.transform = `translate3d(${cursorX - 101}px, ${cursorY - 101}px, 0)`;
      cursorFrame = 0;
    });
  }, { passive: true });
  document.addEventListener('pointerleave', () => { cursorLight.hidden = true; });
}
