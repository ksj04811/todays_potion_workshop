import { storeMode, ensureMailbox, listMail, createOrder, respondOrder, deliverOrder, listPotions, photoUrlFor } from './store.js';
import { describeIngredients } from './data.js';

const statusText = { pending: '답장 대기', accepted: '주문 수락', declined: '주문 거절', delivered: '포션 도착' };
const $ = id => document.getElementById(id);

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function createMailbox({ getUser, getProfile, showScreen, showToast }) {
  let orders = [];
  let deliveries = [];
  let activeOrder = null;
  let deliveryPotions = [];
  let photoUrls = [];
  let opened = false;
  let requestId = 0;

  function releasePhotos() {
    for (const url of photoUrls) URL.revokeObjectURL(url);
    photoUrls = [];
  }

  function clear() {
    requestId++;
    releasePhotos();
    orders = []; deliveries = []; activeOrder = null; deliveryPotions = [];
    $('myMailboxCode').textContent = '············';
    $('incomingOrders').replaceChildren();
    $('outgoingOrders').replaceChildren();
    $('deliveryPanel').hidden = true;
  }

  function addButton(row, text, onClick) {
    const button = element('button', '', text);
    button.type = 'button';
    button.addEventListener('click', onClick);
    row.append(button);
  }

  async function showDeliveryPhoto(container, delivery, renderId) {
    if (!delivery.photo_path || storeMode !== 'cloud') return;
    try {
      const url = await photoUrlFor({ photo_path: delivery.photo_path });
      if (renderId !== requestId) { URL.revokeObjectURL(url); return; }
      photoUrls.push(url);
      const img = element('img');
      img.src = url;
      img.alt = '보내 받은 포션의 사진';
      container.append(img);
    } catch { container.append(element('p', '', '공유된 사진을 불러오지 못했어요.')); }
  }

  function deliveryDetails(card, delivery, renderId) {
    if (!delivery) return;
    const snapshot = delivery.snapshot || {};
    card.append(element('p', 'letter-meta', '받은 포션'));
    for (const [field, label] of [['title', '이름'], ['effect', '효과'], ['date', '날짜'], ['time', '시간'], ['emotion', '기분'], ['story', '이야기']]) {
      if (snapshot[field] !== undefined && snapshot[field] !== null && snapshot[field] !== '') {
        card.append(element('p', field === 'story' ? 'letter-request' : '', `${label}: ${snapshot[field]}`));
      }
    }
    if (snapshot.ingredients) {
      card.append(element('p', '', `재료: ${describeIngredients(snapshot.ingredients) || '없음'}`));
    }
    if (delivery.message) card.append(element('p', 'letter-request', `전할 말: ${delivery.message}`));
    showDeliveryPhoto(card, delivery, renderId);
  }

  function renderOrders() {
    const renderId = ++requestId;
    releasePhotos();
    const user = getUser();
    for (const [containerId, incoming] of [['incomingOrders', true], ['outgoingOrders', false]]) {
      const container = $(containerId);
      container.replaceChildren();
      const visible = orders.filter(order => incoming ? order.recipient_id === user?.id || order.id === 'demo-order' : order.sender_id === user?.id);
      if (!visible.length) container.append(element('p', 'mailbox-notice', incoming ? '아직 받은 주문이 없어요.' : '아직 보낸 주문이 없어요.'));
      for (const order of visible) {
        const card = element('article', 'letter-card');
        card.append(element('h4', '', incoming ? `${order.sender_name}님의 주문` : `${order.recipient_name}님에게 보낸 주문`));
        card.append(element('p', 'letter-meta', `${statusText[order.status] || order.status} · ${new Date(order.created_at).toLocaleString('ko-KR')}`));
        card.append(element('p', 'letter-request', order.request_text));
        const delivery = deliveries.find(item => item.order_id === order.id);
        if (delivery) deliveryDetails(card, delivery, renderId);
        if (incoming && (order.status === 'pending' || order.status === 'accepted')) {
          const actions = element('div', 'letter-actions');
          if (order.status === 'pending') {
            addButton(actions, '주문 수락', () => answer(order.id, true));
            addButton(actions, '거절', () => answer(order.id, false));
          } else addButton(actions, '포션 보내기', () => openDelivery(order));
          card.append(actions);
        }
        container.append(card);
      }
    }
  }

  async function refresh() {
    if (storeMode !== 'cloud') {
      $('myMailboxCode').textContent = '체험 모드';
      $('mailboxNotice').textContent = '화면 체험 중입니다. 실제 주문과 전송에는 Google 로그인과 Supabase 설정이 필요해요.';
      orders = [{ id: 'demo-order', recipient_id: 'local-demo', sender_name: '샘플 손님', recipient_name: getProfile()?.name || '나', request_text: '조용한 밤을 위한 포션을 부탁해요.', status: 'accepted', created_at: new Date().toISOString() }];
      deliveries = [];
      renderOrders();
      return;
    }
    try {
      $('mailboxNotice').textContent = '우편함을 불러오는 중…';
      const [code, mail] = await Promise.all([ensureMailbox(getProfile().name), listMail()]);
      $('myMailboxCode').textContent = code;
      orders = mail.orders; deliveries = mail.deliveries;
      $('mailboxNotice').textContent = '우편함 코드를 아는 사람이 주문을 보낼 수 있어요.';
      renderOrders();
    } catch (error) {
      $('mailboxNotice').textContent = `우편함을 불러오지 못했어요: ${error.message || '서버를 확인해 주세요.'}`;
    }
  }

  async function answer(id, accept) {
    try { await respondOrder(id, accept); await refresh(); showToast(accept ? '주문을 수락했어요.' : '주문을 거절했어요.'); }
    catch (error) { showToast(error.message || '답장을 보내지 못했어요.'); }
  }

  async function openDelivery(order) {
    activeOrder = order;
    $('deliveryForm').reset();
    $('deliveryOrderText').textContent = `${order.sender_name}님: ${order.request_text}`;
    const select = $('deliveryPotion');
    select.replaceChildren();
    try {
      const potions = await listPotions(getUser());
      deliveryPotions = potions;
      for (const potion of potions) {
        const option = element('option', '', `${potion.title} · ${potion.record_date}`);
        option.value = potion.id;
        select.append(option);
      }
      if (!potions.length) {
        const option = element('option', '', '보관한 포션이 없어요. 먼저 일기를 써 주세요.');
        option.value = '';
        select.append(option);
      }
      $('sendDeliveryButton').disabled = storeMode !== 'cloud' || !potions.length;
      updateDeliveryOptions();
      $('deliveryPanel').hidden = false;
      $('deliveryPanel').scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (error) { showToast(error.message || '포션을 불러오지 못했어요.'); }
  }

  function updateDeliveryOptions() {
    const potion = deliveryPotions.find(item => item.id === $('deliveryPotion').value);
    for (const [field, available] of [['photo', !!(potion?.photo_path || potion?.photo_blob)], ['story', !!potion?.story]]) {
      const input = document.querySelector(`input[name="shareField"][value="${field}"]`);
      input.disabled = !available;
      if (!available) input.checked = false;
    }
  }

  async function open() {
    if (!getProfile()) return;
    if (storeMode === 'cloud' && !getUser()) return;
    showScreen('mailbox');
    opened = true;
    const live = storeMode === 'cloud';
    $('orderForm').querySelectorAll('input,textarea,button').forEach(control => { control.disabled = !live; });
    $('copyMailboxCode').disabled = !live;
    await refresh();
  }

  function bind() {
    $('deliveryPotion').addEventListener('change', updateDeliveryOptions);
    $('copyMailboxCode').addEventListener('click', async () => {
      try { await navigator.clipboard.writeText($('myMailboxCode').textContent); showToast('우편함 코드를 복사했어요.'); }
      catch { showToast('코드를 길게 눌러 복사해 주세요.'); }
    });
    $('orderForm').addEventListener('submit', async event => {
      event.preventDefault();
      const button = $('sendOrderButton');
      button.disabled = true;
      try {
        await createOrder($('recipientCode').value, $('orderRequest').value);
        $('orderForm').reset();
        await refresh();
        showToast('주문을 보냈어요.');
      } catch (error) { showToast(error.message || '주문을 보내지 못했어요.'); }
      finally { button.disabled = false; }
    });
    $('deliveryForm').addEventListener('submit', async event => {
      event.preventDefault();
      if (!activeOrder) return;
      const share = Object.fromEntries([...document.querySelectorAll('input[name="shareField"]:checked')].map(input => [input.value, true]));
      if (!Object.keys(share).length) { showToast('보여줄 내용을 하나 이상 골라주세요.'); return; }
      const labels = { title: '이름', effect: '효과', photo: '첫 사진', story: '첫 장의 이야기', date: '날짜·시간', emotion: '기분', ingredients: '재료' };
      if (!window.confirm(`${activeOrder.sender_name}님에게 ${Object.keys(share).map(key => labels[key]).join(', ')}을(를) 보내시겠어요?`)) return;
      const button = $('sendDeliveryButton');
      button.disabled = true;
      try {
        await deliverOrder(activeOrder.id, $('deliveryPotion').value, $('deliveryMessage').value, share);
        activeOrder = null;
        $('deliveryPanel').hidden = true;
        $('deliveryForm').reset();
        await refresh();
        showToast('포션을 전달했어요.');
      } catch (error) { showToast(error.message || '포션을 보내지 못했어요.'); }
      finally { button.disabled = false; }
    });
    $('cancelDeliveryButton').addEventListener('click', () => { activeOrder = null; $('deliveryPanel').hidden = true; });
  }

  return { open, refresh, bind, clear, releasePhotos, get opened() { return opened; } };
}
