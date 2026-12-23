(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const state = {photoReady: false, name: '', reading: 0, brewing: false};
  const colors = window.PotionColors;
  const emotionColors = {
    '잔잔함': [140, 168, 152], '기쁨': [238, 199, 115], '설렘': [237, 175, 196],
    '나른함': [155, 135, 172], '무거움': [110, 130, 189],
  };
  const selectedColor = () => emotionColors[document.querySelector('input[name="emotion"]:checked')?.value] || [188, 174, 146];
  function updateEmotionColor() {
    if (!state.photoReady) return;
    const color = colors.hex(selectedColor());
    $('colorSwatch').style.background = color;
    $('colorHex').textContent = color.toUpperCase();
  }
  document.querySelectorAll('input[name="emotion"]').forEach(input => input.addEventListener('change', updateEmotionColor));
  const scene = document.querySelector('.scene');
  const input = $('photoInput');
  function setRecordDefaults() {
    const now = new Date();
    const pad = value => String(value).padStart(2, '0');
    if (!$('recordDate').value) $('recordDate').value = now.getFullYear() + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate());
    if (!$('recordTime').value) $('recordTime').value = pad(now.getHours()) + ':' + pad(now.getMinutes());
  }
  function readRecord() {
    setRecordDefaults();
    return {date: $('recordDate').value, time: $('recordTime').value, story: $('recordStory').value.trim(), emotion: document.querySelector('input[name="emotion"]:checked')?.value || ''};
  }
  function openJournal() { if (!state.brewing && !$('journalDialog').open) $('journalDialog').showModal(); }
  $('notebookButton').addEventListener('click', openJournal);
  $('cauldronButton').addEventListener('click', openJournal);
  document.querySelectorAll('[data-close]').forEach(button => button.addEventListener('click', () => $(button.dataset.close).close()));
  document.querySelectorAll('dialog').forEach(dialog => dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
  }));
  function showError(message) { $('uploadError').textContent = message; }
  async function chooseFile(file) {
    if (!file) return;
    const reading = ++state.reading;
    state.photoReady = false; $('brewButton').disabled = true; showError('');
    $('diaryFields').hidden = true;
    $('photoPreview').hidden = true; $('uploadPlaceholder').hidden = false;
    $('replacePhoto').hidden = true; $('fileName').textContent = '사진을 준비하고 있어요…';
    $('colorHex').textContent = '—'; $('colorSwatch').style.background = '#bcae92';
    if (!file.type.startsWith('image/')) { $('fileName').textContent = '사진을 다시 골라주세요'; showError('이미지 파일을 선택해주세요.'); return; }
    if (file.size > 20 * 1024 * 1024) { $('fileName').textContent = '사진을 다시 골라주세요'; showError('20MB 이하의 사진을 골라주세요.'); return; }
    const objectURL = URL.createObjectURL(file);
    try {
      const photo = await new Promise((resolve, reject) => { const image = new Image(); image.onload = () => resolve(image); image.onerror = () => reject(new Error('decode')); image.src = objectURL; });
      if (reading !== state.reading) return;
      const preview = document.createElement('canvas');
      const scale = Math.min(1, 640 / Math.max(photo.naturalWidth, photo.naturalHeight));
      preview.width = Math.max(1, Math.round(photo.naturalWidth * scale));
      preview.height = Math.max(1, Math.round(photo.naturalHeight * scale));
      preview.getContext('2d').drawImage(photo, 0, 0, preview.width, preview.height);
      $('photoPreview').src = preview.toDataURL('image/jpeg', .85);
      $('photoPreview').hidden = false; $('uploadPlaceholder').hidden = true; $('replacePhoto').hidden = false;
      setRecordDefaults(); $('diaryFields').hidden = false;
      state.photoReady = true; state.name = file.name;
      $('fileName').textContent = file.name; updateEmotionColor(); $('brewButton').disabled = false;
    } catch (error) {
      if (reading !== state.reading) return;
      $('fileName').textContent = '사진을 다시 골라주세요';
      showError('사진을 읽지 못했어요. JPG, PNG 또는 WEBP 사진으로 다시 골라주세요.');
    } finally { URL.revokeObjectURL(objectURL); }
  }
  input.addEventListener('change', () => { const file = input.files[0]; input.value = ''; chooseFile(file); });
  const dropZone = $('dropZone');
  ['dragenter', 'dragover'].forEach(type => dropZone.addEventListener(type, event => {event.preventDefault(); dropZone.classList.add('is-dragover');}));
  ['dragleave', 'drop'].forEach(type => dropZone.addEventListener(type, event => {event.preventDefault(); dropZone.classList.remove('is-dragover');}));
  dropZone.addEventListener('drop', event => { if (event.dataTransfer.files.length) chooseFile(event.dataTransfer.files[0]); });
  $('sampleButton').addEventListener('click', () => {
    const canvas = document.createElement('canvas'); canvas.width = 400; canvas.height = 320;
    const ctx = canvas.getContext('2d'); const gradient = ctx.createLinearGradient(0, 0, 400, 320);
    gradient.addColorStop(0, '#172640'); gradient.addColorStop(.55, '#447578'); gradient.addColorStop(1, '#b1b5a1');
    ctx.fillStyle = gradient; ctx.fillRect(0, 0, 400, 320);
    ctx.fillStyle = '#e5d8ac'; ctx.beginPath(); ctx.arc(105, 75, 32, 0, Math.PI * 2); ctx.fill();
    [[40,45],[180,60],[300,34],[350,120],[250,95],[150,140]].forEach(([x,y]) => {ctx.beginPath();ctx.arc(x,y,2,0,Math.PI*2);ctx.fill();});
    canvas.toBlob(blob => {if (blob) chooseFile(new File([blob], '공방의 밤하늘.png', {type:'image/png'}));}, 'image/png');
  });
  $('brewButton').addEventListener('click', () => {
    if (!state.photoReady || state.brewing) return;
    state.brewing = true; $('brewButton').disabled = true;
    const rgb = selectedColor(); const name = state.name; const record = readRecord();
    document.documentElement.style.setProperty('--potion', colors.hex(rgb));
    scene.classList.add('has-color', 'is-brewing');
    $('sceneStatus').textContent = '오늘의 마음이 한 병의 물약으로 모이고 있어요…';
    $('journalDialog').close();
    setTimeout(() => {
      $('liquidLight').setAttribute('stop-color', colors.hex(colors.shade(rgb, .35)));
      $('liquidDark').setAttribute('stop-color', colors.hex(colors.shade(rgb, -.24)));
      $('liquidSurface').setAttribute('fill', colors.hex(colors.shade(rgb, .18)));
      $('resultSwatch').style.background = colors.hex(rgb);
      $('resultDate').textContent = new Intl.DateTimeFormat('ko-KR', {year:'numeric',month:'long',day:'numeric'}).format(new Date(record.date + 'T12:00:00')) + ' · ' + record.time;
      $('resultFile').textContent = name;
      $('resultDiary').hidden = !(record.story || record.emotion);
      $('resultStory').textContent = record.story; $('resultStory').hidden = !record.story;
      $('resultEmotion').textContent = record.emotion; $('resultEmotion').hidden = !record.emotion;
      scene.classList.remove('is-brewing'); state.brewing = false; $('brewButton').disabled = false;
      $('sceneStatus').textContent = '오늘의 포션 완성 · 다른 순간도 담아보세요';
      $('resultDialog').showModal();
    }, 900);
  });
  $('makeAnother').addEventListener('click', () => {
    $('resultDialog').close();
    state.reading++; state.photoReady = false; state.name = '';
    $('photoPreview').hidden = true; $('photoPreview').removeAttribute('src');
    $('uploadPlaceholder').hidden = false; $('replacePhoto').hidden = true; $('diaryFields').hidden = true;
    $('fileName').textContent = '아직 재료를 고르지 않았어요';
    $('colorHex').textContent = '—'; $('colorSwatch').style.background = '#bcae92';
    $('recordStory').value = ''; $('recordDate').value = ''; $('recordTime').value = '';
    document.querySelector('input[name="emotion"][value=""]').checked = true;
    $('brewButton').disabled = true; showError(''); scene.classList.remove('has-color');
    $('sceneStatus').textContent = '아래 노트를 눌러 사진 한 장을 골라주세요';
    openJournal();
  });
})();
