const weekdays = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const pad = value => String(value).padStart(2, '0');

function dateKey(record) {
  const value = record.record_date || record.created_at?.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return null;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day ? value : null;
}

function monthFor(key) {
  const [year, month] = key.split('-').map(Number);
  return new Date(year, month - 1, 1);
}

function localToday() {
  const now = new Date();
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

// The cabinet owns its calendar, month navigation, and day list. The caller supplies
// records and decides what opening a potion does, so this group can be reused.
export function createPotionCabinet(root, { onOpenPotion }) {
  root.innerHTML = `
    <div class="cabinet-art">
      <img class="cabinet-frame" src="/candlelit/cabinet.webp" alt="" aria-hidden="true">
      <img class="cabinet-parchment" src="/candlelit/cabinet-parchment.webp" alt="" aria-hidden="true">
      <div class="cabinet-calendar" role="group">
        <div class="cabinet-calendar-heading"><span class="cabinet-month"></span><span class="cabinet-year"></span></div>
        <div class="cabinet-calendar-grid"></div>
      </div>
    </div>
    <div class="cabinet-month-nav">
      <button class="text-link cabinet-prev" type="button" aria-label="이전 달">← 이전 달</button>
      <span class="cabinet-month-label"></span>
      <button class="text-link cabinet-next" type="button" aria-label="다음 달">다음 달 →</button>
    </div>
    <p id="cabinetEmpty" class="cabinet-empty scene-note dark-note" hidden>아직 보관한 포션이 없어요.</p>
    <div class="cabinet-day-records" hidden></div>`;

  const calendar = root.querySelector('.cabinet-calendar');
  const grid = root.querySelector('.cabinet-calendar-grid');
  const dayRecords = root.querySelector('.cabinet-day-records');
  const monthLabel = root.querySelector('.cabinet-month-label');
  let records = [];
  let month = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  let selectedDate = null;
  let initialized = false;

  function recordsOn(key) {
    return records.filter(record => dateKey(record) === key);
  }

  function firstRecordDateInMonth() {
    const prefix = `${month.getFullYear()}-${pad(month.getMonth() + 1)}-`;
    const record = records.find(item => dateKey(item)?.startsWith(prefix));
    return record ? dateKey(record) : null;
  }

  function selectDate(key) {
    selectedDate = key;
    render();
  }

  function renderDayList() {
    dayRecords.replaceChildren();
    const selected = selectedDate ? recordsOn(selectedDate) : [];
    dayRecords.hidden = selected.length === 0;
    if (!selected.length) return;

    const heading = document.createElement('h3');
    const [year, monthNumber, day] = selectedDate.split('-').map(Number);
    heading.textContent = `${year}년 ${monthNumber}월 ${day}일의 포션`;
    dayRecords.append(heading);
    for (const record of selected) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'cabinet-item';
      button.setAttribute('aria-label', `${record.title}, 기록 보기`);
      const title = document.createElement('strong');
      title.textContent = record.title;
      const effect = document.createElement('span');
      effect.textContent = record.effect || '';
      button.append(title, effect);
      button.addEventListener('click', () => onOpenPotion(record));
      dayRecords.append(button);
    }
  }

  function render() {
    const year = month.getFullYear();
    const monthNumber = month.getMonth() + 1;
    const today = localToday();
    const firstWeekday = new Date(year, monthNumber - 1, 1).getDay();
    const days = new Date(year, monthNumber, 0).getDate();
    const rows = Math.max(5, Math.ceil((firstWeekday + days) / 7));
    const monthName = `${year}년 ${monthNumber}월`;
    root.querySelector('.cabinet-month').textContent = monthNumber;
    root.querySelector('.cabinet-year').textContent = year;
    monthLabel.textContent = monthName;
    calendar.setAttribute('aria-label', `${monthName} 포션 달력`);
    grid.style.setProperty('--calendar-rows', rows);
    grid.replaceChildren();

    for (const [index, label] of weekdays.entries()) {
      const header = document.createElement('span');
      header.className = `cabinet-weekday weekday-${index}`;
      header.textContent = label;
      grid.append(header);
    }
    for (let cell = 0; cell < rows * 7; cell++) {
      const day = cell - firstWeekday + 1;
      const key = `${year}-${pad(monthNumber)}-${pad(day)}`;
      const entries = day >= 1 && day <= days ? recordsOn(key) : [];
      const element = document.createElement(entries.length ? 'button' : 'span');
      element.className = 'cabinet-day';
      if (cell % 7 === 0) element.classList.add('weekday-0');
      if (cell % 7 === 6) element.classList.add('weekday-6');
      if (cell >= (rows - 1) * 7) element.classList.add('last-row');
      if (day >= 1 && day <= days) {
        const number = document.createElement('span');
        number.textContent = day;
        element.append(number);
        if (key === today) element.setAttribute('aria-current', 'date');
      } else {
        element.setAttribute('aria-hidden', 'true');
      }
      if (entries.length) {
        element.type = 'button';
        element.classList.add('has-potions');
        element.setAttribute('aria-label', `${monthNumber}월 ${day}일, 포션 ${entries.length}개`);
        element.setAttribute('aria-pressed', String(selectedDate === key));
        const mark = document.createElement('span');
        mark.className = 'cabinet-day-mark';
        mark.setAttribute('aria-hidden', 'true');
        element.append(mark);
        element.addEventListener('click', () => selectDate(key));
      }
      grid.append(element);
    }
    root.querySelector('.cabinet-empty').hidden = records.length > 0;
    renderDayList();
  }

  root.querySelector('.cabinet-prev').addEventListener('click', () => {
    month = new Date(month.getFullYear(), month.getMonth() - 1, 1);
    selectedDate = firstRecordDateInMonth();
    render();
  });
  root.querySelector('.cabinet-next').addEventListener('click', () => {
    month = new Date(month.getFullYear(), month.getMonth() + 1, 1);
    selectedDate = firstRecordDateInMonth();
    render();
  });

  return {
    setPotions(nextRecords, { focusDate } = {}) {
      records = Array.isArray(nextRecords) ? nextRecords : [];
      const validFocus = dateKey({ record_date: focusDate });
      if (validFocus) {
        month = monthFor(validFocus);
        selectedDate = recordsOn(validFocus).length ? validFocus : null;
      } else if (!initialized && records.length) {
        const latestDate = dateKey(records[0]);
        if (latestDate) {
          month = monthFor(latestDate);
          selectedDate = latestDate;
        }
      } else if (selectedDate && !recordsOn(selectedDate).length) {
        selectedDate = null;
      }
      initialized = true;
      render();
    },
  };
}
