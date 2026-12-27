firebase.initializeApp(firebaseConfig);
const auth = firebase.auth(), db = firebase.firestore();
const app = document.getElementById('app'), $ = s => app.querySelector(s);
let stop = () => {};
let openWith = ''; // người đang mở khung chat
const show = h => { stop(); stop = () => {}; openWith = ''; removeBanner(); app.innerHTML = h; };
const fail = e => alert(e.message);
const el = (tag, cls, text) => { const e = document.createElement(tag); e.className = cls; if (text) e.textContent = text; return e; };

function nav(uid, active) {
  const n = el('nav', '');
  [['Ghép', match, '💞'], ['Phòng', rooms, '🎙️'], ['Bảng tin', feed, '📰'], ['Chat', inbox, '💬'], ['Tôi', me, '👤']].forEach(([t, go, icon]) => {
    const b = el('button', t === active ? 'on' : '');
    b.append(el('span', 'ico', icon), el('span', '', t));
    if (t === 'Chat' && unread.size) b.classList.add('dot');
    b.onclick = () => go(uid); n.append(b);
  });
  app.append(n);
}
// ===== VIP và quảng cáo =====
// Mã THỬ NGHIỆM của Google. Khi phát hành, thay bằng mã AdMob của bạn và đặt AD_TEST = false
const AD_TEST = true;
const AD_BANNER = 'ca-app-pub-3940256099942544/6300978111';
const AD_REWARD = 'ca-app-pub-3940256099942544/5224354917';
const FREE_MATCHES = 10, AD_BONUS = 3, ADS_PER_DAY = 5;
const AdMob = window.Capacitor?.Plugins?.AdMob; // chỉ có trong APK
const adReady = AdMob ? AdMob.initialize().catch(() => {}) : null;
let vip = false, vipUntil = null, bannerOn = false;
async function loadVip(uid) {
  try {
    const d = await db.doc('vip/' + uid).get();
    vipUntil = d.exists ? d.data().until.toDate() : null;
  } catch (e) { vipUntil = null; }
  vip = !!vipUntil && vipUntil > new Date();
  if (!vip) prefs.g = ''; // lọc giới tính là quyền lợi VIP
  return vip;
}
function removeBanner() {
  if (!bannerOn) return;
  bannerOn = false;
  AdMob.removeBanner().catch(() => {});
}
async function showBanner(uid, list) {
  if (!AdMob || await loadVip(uid) || !list.isConnected) return;
  try {
    await adReady;
    if (!list.isConnected) return;
    bannerOn = true;
    list.style.marginBottom = '60px';
    await AdMob.showBanner({ adId: AD_BANNER, adSize: 'BANNER', position: 'BOTTOM_CENTER', margin: $('nav')?.offsetHeight || 0, isTesting: AD_TEST });
    if (!list.isConnected) { bannerOn = true; removeBanner(); }
  } catch (e) {}
}
// Lượt ghép trong ngày (lưu trên máy)
function quota(uid) {
  const day = new Date().toDateString();
  let q;
  try { q = JSON.parse(localStorage.getItem('quota_' + uid)); } catch (e) {}
  return q && q.day === day ? q : { day, used: 0, ads: 0 };
}
const saveQuota = (uid, q) => { try { localStorage.setItem('quota_' + uid, JSON.stringify(q)); } catch (e) {} };
const matchesLeft = uid => { const q = quota(uid); return Math.max(0, FREE_MATCHES + q.ads * AD_BONUS - q.used); };
// Trả về true nếu người dùng xem hết quảng cáo
async function watchAd() {
  await adReady;
  const handles = [];
  let earned = false;
  try {
    let done;
    const closed = new Promise(ok => done = ok);
    handles.push(await AdMob.addListener('onRewardedVideoAdReward', () => earned = true));
    handles.push(await AdMob.addListener('onRewardedVideoAdDismissed', () => setTimeout(done, 300)));
    handles.push(await AdMob.addListener('onRewardedVideoAdFailedToShow', () => done()));
    await AdMob.prepareRewardVideoAd({ adId: AD_REWARD, isTesting: AD_TEST });
    AdMob.showRewardVideoAd().then(() => earned = true).catch(() => done());
    await closed;
  } catch (e) { alert('Chưa tải được quảng cáo. Hãy thử lại sau.'); }
  handles.forEach(h => h.remove());
  return earned;
}
function outOfMatches(uid) {
  show(`<div class="row"><button id="back" class="soft" aria-label="Quay lại">←</button><h2 class="grow center">Hết lượt ghép</h2></div>
  <div class="call"><div class="ring">💞</div><p>Bạn đã dùng hết lượt ghép hôm nay.</p><button id="ad">🎬 Xem quảng cáo, thêm ${AD_BONUS} lượt</button><button id="govip" class="soft">👑 Xem quyền lợi VIP</button></div>`);
  $('#back').onclick = () => match(uid);
  $('#govip').onclick = () => vipPage(uid, () => match(uid));
  const ad = $('#ad');
  if (!AdMob || quota(uid).ads >= ADS_PER_DAY) ad.remove();
  ad.onclick = async () => {
    ad.disabled = true;
    const ok = await watchAd();
    if (ok) { const q = quota(uid); q.ads++; saveQuota(uid, q); }
    if (!ad.isConnected) return;
    ad.disabled = false;
    if (ok) matching(uid);
  };
}
async function vipPage(uid, back) {
  const box = page('VIP', back);
  box.classList.add('help');
  box.textContent = 'Đang tải…';
  await loadVip(uid);
  if (!box.isConnected) return;
  const hero = el('div', 'vip-hero');
  hero.append(el('span', 'crown', '👑'), el('b', '', 'Sóng Âm VIP'),
    el('span', '', vip ? 'Bạn là VIP đến ' + vipUntil.toLocaleDateString('vi') : `Hôm nay còn ${matchesLeft(uid)} lượt ghép miễn phí`));
  const perks = el('div', 'perks');
  [['👀', 'Xem ai ghé thăm', 'Mở toàn bộ khách'], ['💞', 'Ghép không giới hạn', 'Không lo hết lượt'],
    ['⚧', 'Lọc giới tính', 'Gặp đúng người'], ['🚫', 'Không quảng cáo', 'Trò chuyện liền mạch']].forEach(([i, t, d]) => {
    const c = el('div', 'perk');
    c.append(el('span', 'ico', i), el('b', '', t), el('small', '', d));
    perks.append(c);
  });
  const buy = button(vip ? 'Đang sử dụng VIP' : 'Nâng cấp VIP (sắp mở bán)', () => alert('Gói VIP sắp mở bán.'), 'gold');
  buy.disabled = vip;
  box.replaceChildren(hero, perks, buy, el('small', '', 'Mã tài khoản: ' + uid),
    button('Sao chép mã', () => navigator.clipboard.writeText(uid).then(() => alert('Đã sao chép.')).catch(fail)));
}
// ===== Ai đã xem bạn =====
function recordVisit(uid, id) {
  const data = { on: true, at: now(), n: firebase.firestore.FieldValue.increment(1) };
  db.doc(`users/${id}/visits/${uid}`).set(data, { merge: true }).catch(() => {});
  db.doc(`users/${uid}/visited/${id}`).set(data, { merge: true }).catch(() => {});
}
// Khách đã mở khóa bằng quảng cáo trong hôm nay
function unlocked(uid) {
  try {
    const x = JSON.parse(localStorage.getItem('seen_' + uid));
    if (x.day === new Date().toDateString()) return x.ids;
  } catch (e) {}
  return [];
}
const ago = d => {
  if (!d) return 'Trước đây';
  const m = Math.floor((Date.now() - d) / 60000);
  return m < 1 ? 'Bây giờ' : m < 60 ? m + ' phút trước' : m < 1440 ? Math.floor(m / 60) + ' giờ trước' : Math.floor(m / 1440) + ' ngày trước';
};
async function visitors(uid, tab = 'visits') {
  show(`<div class="row"><button class="plain" id="back" aria-label="Quay lại">←</button><h2 class="grow center">Ghé thăm</h2></div>
  <div class="row tabs"></div><div class="summary" hidden></div><div class="list">Đang tải…</div><div class="unlock"></div>`);
  $('#back').onclick = () => me(uid);
  [['visits', 'Ai đã xem tôi'], ['visited', 'Tôi đã xem ai']].forEach(([id, t]) => $('.tabs').append(button(t, () => visitors(uid, id), 'tab grow' + (id === tab ? ' on' : ''))));
  const box = $('.list'), sum = $('.summary'), foot = $('.unlock'), mine = tab === 'visits';
  try {
    const [q, b, on] = await Promise.all([db.collection(`users/${uid}/${tab}`).limit(200).get(), db.collection(`users/${uid}/blocks`).get(),
      onlineIds().catch(() => new Set()), loadVip(uid)]);
    const blocked = new Set(b.docs.map(d => d.id)), open = new Set(unlocked(uid));
    const all = q.docs.filter(d => !blocked.has(d.id)).map(d => ({ id: d.id, at: d.data().at?.toDate(), n: d.data().n || 1 }))
      .sort((x, y) => (y.at || 0) - (x.at || 0)).slice(0, 50);
    const people = await Promise.all(all.map(async v => ({ ...v, ...(await db.doc('users/' + v.id).get()).data() })));
    if (!box.isConnected) return;
    const list = people.filter(p => p.name);
    const hidden = p => mine && !vip && !open.has(p.id);
    if (mine) {
      const today = new Date().toDateString();
      const stat = (n, t) => { const e = el('div', ''); e.append(el('b', '', String(n)), el('small', '', t)); return e; };
      sum.append(stat(list.filter(p => p.at?.toDateString() === today).length, 'Khách hôm nay'), stat(list.length, 'Khách gần đây'));
      sum.hidden = false;
    }
    box.replaceChildren(...list.map(p => {
      const lock = hidden(p), text = el('span', 'grow');
      const row = button('', () => lock ? alert('Xem quảng cáo hoặc nâng cấp VIP để mở khóa.') : userPage(uid, p.id), 'person plain');
      const who = { Nam: 'Anh ấy', 'Nữ': 'Cô ấy' }[p.gender] || 'Một người';
      const pic = lock ? el('span', 'av blur', '🙂') : avatar(p);
      text.append(el('b', '', (lock ? who + ' đã ghé thăm bạn' : p.name) + ({ Nam: ' ♂', 'Nữ': ' ♀' }[p.gender] || '')),
        el('div', 'last', (on.has(p.id) ? '🟢 ' : '') + ago(p.at)));
      row.append(pic, text, el('small', '', p.n + ' lần'));
      return row;
    }));
    if (!list.length) box.textContent = mine ? 'Chưa có ai ghé thăm.' : 'Bạn chưa xem trang của ai.';
    const locked = list.filter(hidden);
    if (!locked.length) return;
    const ad = button('🎬 Mở khóa 3 khách ghé thăm', async () => {
      ad.disabled = true;
      if (await watchAd()) {
        const ids = unlocked(uid).concat(locked.slice(0, 3).map(p => p.id));
        try { localStorage.setItem('seen_' + uid, JSON.stringify({ day: new Date().toDateString(), ids })); } catch (e) {}
        if (ad.isConnected) return visitors(uid);
      }
      ad.disabled = false;
    }, 'adbtn');
    ad.append(el('em', '', 'AD'));
    const up = button('👑 Nâng cấp lên VIP', () => vipPage(uid, () => visitors(uid)), 'gold');
    up.append(el('small', '', 'Mở khóa tất cả khách ghé thăm'));
    if (AdMob) foot.append(ad);
    foot.append(up);
  } catch (e) { if (box.isConnected) box.textContent = 'Chưa tải được. Hãy kiểm tra mạng và Firestore rules.'; fail(e); }
}
async function others(uid) {
  const [u, b] = await Promise.all([db.collection('users').limit(50).get(), db.collection(`users/${uid}/blocks`).get()]);
  const blocked = new Set(b.docs.map(d => d.id));
  return u.docs.filter(d => d.id !== uid && !blocked.has(d.id)).map(d => ({ id: d.id, name: d.data().name, color: d.data().color, gender: d.data().gender, age: d.data().age, city: d.data().city, mood: d.data().mood }));
}
const lastSent = new Map();
// Chặn gửi lại đúng nội dung đó vào cùng một nơi trong 10 giây
function repeated(place, text) {
  const last = lastSent.get(place);
  if (last && last.text === text && Date.now() - last.time < 10000) { alert('Bạn vừa gửi tin này rồi.'); return true; }
  lastSent.set(place, { text, time: Date.now() });
  return false;
}
async function inbox(uid, find = '', contacts = false) {
  show(`<div class="row"><button id="menu" class="plain" aria-label="Mở menu">☰</button><h2 class="grow center">${contacts ? 'Liên lạc' : 'Trò chuyện'}</h2></div>
  <div class="pop" hidden></div><div class="row strip"></div><div class="list">Đang tải…</div>`);
  nav(uid, 'Chat');
  const pop = $('.pop'), box = $('.list'), strip = $('.strip');
  showBanner(uid, box);
  $('#menu').onclick = () => pop.hidden = !pop.hidden;
  pop.append(item('👤 Thêm bạn', () => people(uid)),
    item('🔍 Tìm chat', () => inbox(uid, (prompt('Nhập tên cần tìm:') || '').trim())),
    item('📇 Liên lạc', () => inbox(uid, '', true)),
    item('🛟 Trung tâm hỗ trợ', () => support(() => inbox(uid), uid)),
    item('🎧 Phản hồi', async () => {
      const text = (prompt('Góp ý của bạn:') || '').trim().slice(0, 500);
      if (!text) return;
      try { await db.collection('reports').add({ by: uid, about: 'feedback', text }); alert('Đã gửi. Cảm ơn bạn!'); } catch (e) { fail(e); }
    }));
  ROOMS.forEach(([id, name, icon]) => strip.append(button(`${icon} ${name}`, () => openRoom(uid, id, name), 'soft mini grow')));
  try {
    let l = (await others(uid)).filter(p => p.name.toLowerCase().includes(find.toLowerCase()));
    if (contacts) {
      const f = new Set((await db.collection(`users/${uid}/follows`).get()).docs.map(d => d.id));
      l = l.filter(p => f.has(p.id));
    }
    const rows = await Promise.all(l.map(async p => {
      const q = await db.collection('chats/' + [uid, p.id].sort().join('_') + '/messages').orderBy('at').limitToLast(1).get();
      return { ...p, m: q.empty ? null : q.docs[0].data() };
    }));
    const out = rows.filter(p => contacts || p.m).sort((a, b) => (b.m?.at?.toMillis() || 0) - (a.m?.at?.toMillis() || 0));
    box.replaceChildren(...out.map(p => {
      const b = button('', () => chat(uid, p.id, p.name), 'person plain'), text = el('span', 'grow');
      text.append(el('b', '', p.name), el('div', 'last', p.m ? (p.m.from === uid ? 'Bạn: ' : '') + p.m.text : 'Chạm để nhắn tin'));
      b.append(avatar(p), text, el('small', '', p.m?.at ? p.m.at.toDate().toLocaleTimeString('vi', { hour: '2-digit', minute: '2-digit' }) : ''));
      return b;
    }));
    if (!out.length) box.textContent = 'Không có cuộc trò chuyện nào.';
  } catch (e) { fail(e); }
}
const ANIMALS = ['🐱', '🐼', '🐰', '🐸', '🐬', '🦊', '🐨', '🐯'];
const COLORS = ['#dcd9ff', '#ffd9c2', '#c9e8ff', '#d9f2d0', '#ffc9da'];
function avatar(p) {
  const a = el('span', 'av', ANIMALS[[...(p.id || p.name)].reduce((n, c) => n + c.charCodeAt(0), 0) % ANIMALS.length]);
  if (p.color) a.style.background = p.color;
  if (p.id) photoOf(p.id).then(url => { if (url) { a.textContent = ''; a.style.backgroundImage = `url("${url}")`; } });
  return a;
}
// Ảnh đại diện: chỉ hiện cho người khác sau khi quản trị viên duyệt
const photos = new Map();
const isPhoto = s => /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(s);
function photoOf(id) {
  if (!photos.has(id)) photos.set(id, db.doc('photos/' + id).get()
    .then(d => d.exists && (d.data().ok || id === auth.currentUser.uid) && isPhoto(d.data().data) ? d.data().data : null)
    .catch(() => null));
  return photos.get(id);
}
function overlay() {
  const over = el('div', 'over'), box = el('div', 'box');
  over.append(box); document.body.append(over);
  return { over, box };
}
// Kéo, phóng to, xoay ảnh ngay trên máy; trả về null nếu bấm Hủy
function editPhoto(file) {
  return new Promise((ok, no) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onerror = () => { URL.revokeObjectURL(url); no(new Error('Không đọc được ảnh này.')); };
    img.onload = () => {
      URL.revokeObjectURL(url);
      const { over, box } = overlay(), c = el('canvas', ''), g = c.getContext('2d'), zoom = el('input', '');
      c.width = c.height = 240;
      zoom.type = 'range'; zoom.min = 1; zoom.max = 4; zoom.step = 0.01; zoom.value = 1; zoom.setAttribute('aria-label', 'Phóng to');
      let turn = 0, x = 0, y = 0, last = null;
      const draw = () => {
        const k = 240 / Math.min(img.width, img.height) * zoom.value;
        const w = (turn % 2 ? img.height : img.width) * k, h = (turn % 2 ? img.width : img.height) * k;
        const mx = (w - 240) / 2, my = (h - 240) / 2;
        x = Math.max(-mx, Math.min(mx, x)); y = Math.max(-my, Math.min(my, y));
        g.fillStyle = '#fff'; g.fillRect(0, 0, 240, 240);
        g.save(); g.translate(120 + x, 120 + y); g.rotate(turn * Math.PI / 2);
        g.drawImage(img, -img.width * k / 2, -img.height * k / 2, img.width * k, img.height * k);
        g.restore();
      };
      c.onpointerdown = e => { last = e; c.setPointerCapture(e.pointerId); };
      c.onpointermove = e => {
        if (!last) return;
        const r = 240 / c.clientWidth;
        x += (e.clientX - last.clientX) * r; y += (e.clientY - last.clientY) * r; last = e; draw();
      };
      c.onpointerup = c.onpointercancel = () => last = null;
      zoom.oninput = draw;
      const close = data => { over.remove(); ok(data); };
      box.append(el('b', '', 'Chỉnh ảnh: kéo để di chuyển'), c, zoom,
        button('↻ Xoay ảnh', () => { turn = (turn + 1) % 4; x = y = 0; draw(); }, 'soft'),
        button('Dùng ảnh này', () => close(c.toDataURL('image/jpeg', 0.8)), ''),
        button('Hủy', () => close(null), 'soft'));
      draw();
    };
    img.src = url;
  });
}
function picker(onPick) {
  const wrap = el('label', 'pick'), face = el('span', 'face', '📷'), input = el('input', '');
  input.type = 'file'; input.accept = 'image/*';
  input.onchange = async () => {
    const file = input.files[0];
    input.value = '';
    if (!file) return;
    try {
      const data = await editPhoto(file);
      if (!data) return;
      await onPick(data);
      face.textContent = ''; face.style.backgroundImage = `url("${data}")`;
    } catch (e) { fail(e); }
  };
  wrap.append(face, el('span', '', 'Chọn ảnh đại diện'), input);
  return { wrap, face };
}
// Mã cảm xúc phải khớp với Firestore rules
const MOODS = [['', 'Không đặt'], ['vui', '😄 Đang vui'], ['buon', '😢 Hơi buồn'], ['yeudoi', '🥰 Yêu đời'], ['chill', '😌 Thư giãn'],
  ['met', '😴 Mệt mỏi'], ['buc', '😤 Bực bội'], ['tamsu', '🥺 Cần tâm sự']];
const moodText = p => p.mood ? (MOODS.find(m => m[0] === p.mood) || ['', ''])[1] : '';
function moodGrid(now, pick) {
  const grid = el('div', 'moods');
  MOODS.forEach(([id, text]) => {
    const b = button(text, () => {
      [...grid.children].forEach(x => x.classList.toggle('sel', x === b));
      pick(id);
    }, 'soft' + (id === now ? ' sel' : ''));
    grid.append(b);
  });
  return grid;
}
function chooseMood(uid, now, done = () => me(uid)) {
  const { over, box } = overlay();
  box.append(el('b', '', 'Hôm nay bạn thấy thế nào?'), moodGrid(now, async mood => {
    try { await db.doc('users/' + uid).update({ mood }); over.remove(); done(); } catch (e) { fail(e); }
  }), button('✍️ Viết trạng thái lên bảng tin', async () => { over.remove(); await feed(uid, 'Mới nhất'); $('#write')?.click(); }, ''),
    button('Đóng', () => over.remove(), 'soft'));
}
const savePhoto = async (uid, data) => { await db.doc('photos/' + uid).set({ data, ok: false }); photos.delete(uid); };
const PHOTO_RULE = 'Nghiêm cấm ảnh 18+. Ảnh được duyệt trước khi người khác nhìn thấy.';
const now = () => firebase.firestore.FieldValue.serverTimestamp();
async function report(uid, x) {
  const reason = prompt('Lý do báo cáo và chặn (ví dụ: dưới 18 tuổi, quấy rối):');
  if (!reason) return;
  try {
    await db.collection('reports').add({ by: uid, about: x.from, text: x.text || '', reason: reason.slice(0, 300), ...(x.img && { img: x.img }), ...(x.post && { post: x.post }) });
    await db.doc(`users/${uid}/blocks/${x.from}`).set({ on: true });
    alert('Đã báo cáo và chặn.');
  } catch (e) { fail(e); }
}
// Dùng chung cho phòng chat và bảng tin
async function board(uid, ref, newest) {
  const box = $('.list'), tx = $('#tx'), send = $('#send');
  try {
    const name = (await db.doc('users/' + uid).get()).data().name;
    const blocked = new Set((await db.collection(`users/${uid}/blocks`).get()).docs.map(d => d.id));
    if (!box.isConnected) return;
    stop = ref.orderBy('at').limitToLast(50).onSnapshot(s => {
      const docs = s.docs.map(d => d.data()).filter(x => !blocked.has(x.from));
      if (newest) docs.reverse();
      box.replaceChildren(...docs.map(x => {
        const c = el('div', 'm' + (newest ? ' post' : x.from === uid ? ' me' : ''));
        c.append(el('b', '', x.name), el('div', '', x.text));
        if (x.from !== uid) {
          const r = el('button', 'soft small', 'Báo cáo');
          r.onclick = () => report(uid, x); c.append(r);
        }
        return c;
      }));
      if (!newest) box.scrollTop = box.scrollHeight;
    }, fail);
    send.onclick = () => {
      const text = tx.value.trim(); if (!text || repeated(ref.path, text)) return;
      tx.value = '';
      ref.add({ from: uid, name, text, at: now() }).catch(e => { lastSent.delete(ref.path); tx.value = text; fail(e); });
    };
  } catch (e) { fail(e); }
}
const composer = hint => `<div class="list"></div><div class="row"><input id="tx" class="grow" maxlength="500" placeholder="${hint}"><button id="send">Gửi</button></div>`;
const ROOMS = [['chill', 'Trò chuyện vui', '🎉'], ['music', 'Âm nhạc', '🎵'], ['talk', 'Tâm sự tối nay', '🌙']];
// ===== Kim cương, khung avatar, quà =====
const FRAMES = [['gold', 'Khung Nắng Vàng', 200, '✨'], ['rose', 'Khung Hoa Đào', 300, '🌸'], ['ocean', 'Khung Đại Dương', 500, '🐚'], ['galaxy', 'Khung Ngân Hà', 1000, '🪐']];
const GIFTS = [['hoa', 'Hoa hồng', 10, '🌹'], ['gau', 'Gấu bông', 99, '🧸'], ['nhan', 'Nhẫn', 199, '💍'], ['vuongmien', 'Vương miện', 999, '👑'], ['tenlua', 'Tên lửa', 1999, '🚀']];
const DIAMOND_PER_AD = 10, DIAMOND_ADS = 5;
const walletRef = uid => db.doc('wallet/' + uid);
async function wallet(uid) {
  let d = await walletRef(uid).get();
  if (!d.exists) {
    await walletRef(uid).set({ bal: 0, spent: 0, ads: 0, at: now(), items: [], frame: '', lastGift: '' });
    d = await walletRef(uid).get();
  }
  return d.data();
}
const utcDay = d => d.toISOString().slice(0, 10);
async function earnDiamonds(uid) {
  if (!await watchAd()) return;
  try {
    await db.runTransaction(async t => {
      const w = (await t.get(walletRef(uid))).data();
      const ads = w.at && utcDay(w.at.toDate()) === utcDay(new Date()) ? w.ads + 1 : 1;
      if (ads > DIAMOND_ADS) throw new Error('Hôm nay bạn đã nhận đủ kim cương từ quảng cáo.');
      t.update(walletRef(uid), { bal: w.bal + DIAMOND_PER_AD, ads, at: now() });
    });
    alert('Bạn nhận được ' + DIAMOND_PER_AD + ' 💎');
  } catch (e) { fail(e); }
}
async function shop(uid, back = () => match(uid), tab = 'frames') {
  show(`<div class="night"></div><div class="row"><button class="plain" id="back" aria-label="Quay lại">←</button><h2 class="grow center">Cửa hàng</h2></div>
  <div class="row tabs"></div><div class="list"><div class="grid3">Đang tải…</div></div><div class="row wallet"></div>`);
  $('#back').onclick = back;
  [['frames', '🖼️ Khung avatar'], ['gifts', '🎁 Quà tặng']].forEach(([id, t]) => $('.tabs').append(button(t, () => shop(uid, back, id), 'tab grow' + (id === tab ? ' on' : ''))));
  const grid = $('.grid3'), bar = $('.wallet');
  try {
    const w = await wallet(uid);
    if (!grid.isConnected) return;
    const again = () => { if (grid.isConnected) shop(uid, back, tab); };
    grid.replaceChildren(...(tab === 'frames' ? FRAMES : GIFTS).map(([id, name, price, icon]) => {
      const owned = w.items.includes(id), used = w.frame === id;
      const card = button('', async () => {
        if (tab === 'gifts') return alert('Vào phòng chat rồi bấm 🎁 để tặng quà.');
        try {
          if (owned) await walletRef(uid).update({ frame: used ? '' : id });
          else {
            if (w.bal < price) return alert('Bạn chưa đủ kim cương.');
            if (!confirm(`Mua ${name} với ${price} 💎?`)) return;
            await db.runTransaction(async t => {
              const x = (await t.get(walletRef(uid))).data();
              if (x.items.includes(id)) return;
              if (x.bal < price) throw new Error('Bạn chưa đủ kim cương.');
              t.update(walletRef(uid), { bal: x.bal - price, items: [...x.items, id] });
            });
          }
          again();
        } catch (e) { fail(e); }
      }, 'ware' + (used ? ' on' : ''));
      card.append(el('span', tab === 'frames' ? 'preview f-' + id : 'preview', icon), el('b', '', name),
        el('small', '', used ? 'Đang dùng' : owned ? 'Chạm để dùng' : '💎 ' + price));
      return card;
    }));
    const earn = button(`🎬 +${DIAMOND_PER_AD} 💎`, async () => { earn.disabled = true; await earnDiamonds(uid); again(); }, 'adbtn grow');
    earn.append(el('em', '', 'AD'));
    bar.append(el('b', 'grow', '💎 ' + w.bal));
    if (AdMob) bar.append(earn);
    bar.append(button('Nạp', () => alert('Nạp kim cương sắp mở bán. Mã tài khoản của bạn: ' + uid), 'gold chip'));
  } catch (e) { grid.textContent = 'Chưa tải được cửa hàng.'; fail(e); }
}
async function sendGift(uid, to, toName, id, room) {
  const price = GIFTS.find(g => g[0] === id)[2];
  const name = (await db.doc('users/' + uid).get()).data().name;
  await wallet(uid);
  const gift = db.collection('gifts').doc();
  await db.runTransaction(async t => {
    const w = (await t.get(walletRef(uid))).data();
    if (w.bal < price) throw new Error('Bạn chưa đủ kim cương.');
    t.set(gift, { from: uid, name, to, toName, gift: id, price, room, at: now() });
    t.update(walletRef(uid), { bal: w.bal - price, spent: w.spent + price, lastGift: gift.id });
  });
}
// ===== Phòng chat có mic =====
const SEATS = 10;
function openRoom(uid, id, title) {
  show(`<div class="night"></div><div class="row"><button id="back" class="soft" aria-label="Rời phòng">←</button><div class="grow"><h2></h2><small id="count"></small></div><button id="flag" class="soft">Báo cáo</button></div>
  <div class="seats"></div><div id="giftnote" class="giftnote" hidden></div><div class="list"></div>
  <div class="row"><button id="mic" class="soft" aria-label="Tắt hoặc bật mic" hidden>🎙️</button><input id="tx" class="grow" maxlength="500" placeholder="Nói gì với cả phòng"><button id="send">Gửi</button><button id="gift" class="soft" aria-label="Tặng quà">🎁</button></div>`);
  $('h2').textContent = title;
  $('#back').onclick = () => rooms(uid);
  if (id === uid || ROOMS.some(r => r[0] === id)) $('#flag').remove();
  else $('#flag').onclick = () => report(uid, { from: id, text: 'Phòng: ' + title });
  const root = db.doc('rooms/' + id), seatsBox = $('.seats'), log = $('.list'), tx = $('#tx'), send = $('#send'), mic = $('#mic');
  let dead = false, seats = {}, peers = new Set(), mine = null, stream = null, taking = false, me_ = {}, blocked = new Set();
  const links = new Map(), offs = [], timers = [];
  const alive = (at, ms) => !at || Date.now() - at.toMillis() < ms;
  const closeLink = key => {
    const l = links.get(key);
    if (!l) return;
    links.delete(key); l.pc.close(); l.audio.remove();
  };
  const newLink = (key, k) => {
    closeLink(key);
    const pc = new RTCPeerConnection(ICE), audio = el('audio', '');
    audio.autoplay = true; document.body.append(audio);
    stream?.getTracks().forEach(t => pc.addTrack(t, stream));
    pc.ontrack = e => { audio.srcObject = e.streams[0]; audio.play().catch(() => {}); };
    const l = { pc, audio, k };
    links.set(key, l);
    return l;
  };
  // Người đang ngồi ghế là người phát tiếng; chỉ một bên gửi lời mời kết nối
  const sync = () => {
    if (dead) return;
    const speaking = new Set(Object.values(seats).map(s => s.uid));
    const want = new Map();
    peers.forEach(p => {
      if (p === uid || blocked.has(p)) return;
      const a = !!mine, b = speaking.has(p);
      if (a && (!b || uid < p)) want.set(p, b ? 'both' : 'one');
    });
    [...links.keys()].filter(k => k.startsWith('out:')).forEach(key => {
      const p = key.slice(4);
      if (want.get(p) !== links.get(key).mode) { closeLink(key); root.collection('signals').doc(uid + '_' + p).delete().catch(() => {}); }
    });
    want.forEach(async (mode, p) => {
      if (links.has('out:' + p)) return;
      const k = Math.random().toString(36).slice(2), l = newLink('out:' + p, k);
      l.mode = mode;
      try {
        await l.pc.setLocalDescription(await l.pc.createOffer());
        await gathered(l.pc);
        if (links.get('out:' + p) !== l) return;
        await root.collection('signals').doc(uid + '_' + p).set({ from: uid, to: p, k, offer: l.pc.localDescription.sdp, answer: '' });
      } catch (e) {}
    });
  };
  const leaveSeat = async () => {
    const n = mine;
    if (n === null) return;
    mine = null; mic.hidden = true;
    stream?.getTracks().forEach(t => t.stop()); stream = null;
    [...links.keys()].forEach(closeLink);
    await root.collection('seats').doc(n).delete().catch(() => {});
    sync();
  };
  const seatData = muted => ({ uid, name: me_.name, frame: me_.frame || '', muted, at: now() });
  const takeSeat = async n => {
    if (mine !== null || taking || !me_.name) return;
    taking = true;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (dead) throw new Error('left');
      await root.collection('seats').doc(n).set(seatData(false));
      if (dead) { root.collection('seats').doc(n).delete().catch(() => {}); throw new Error('left'); }
      mine = n; mic.hidden = false; mic.textContent = '🎙️';
      [...links.keys()].forEach(closeLink);
      sync(); drawSeats();
    } catch (e) {
      stream?.getTracks().forEach(t => t.stop()); stream = null;
      if (!dead) alert('Chưa lên mic được. Hãy cấp quyền micro hoặc chọn ghế khác.');
    }
    taking = false;
  };
  const drawSeats = () => seatsBox.replaceChildren(...Array.from({ length: SEATS }, (_, i) => {
    const n = String(i), s = seats[n];
    const b = button('', () => {
      if (!s) return takeSeat(n);
      if (s.uid === uid) { if (confirm('Xuống mic?')) leaveSeat(); return; }
      if (id === uid && confirm(`Mời ${s.name} xuống mic?`)) return root.collection('seats').doc(n).delete().catch(fail);
      if (confirm(`Xem trang của ${s.name}? Bạn sẽ rời phòng.`)) userPage(uid, s.uid);
    }, 'seat');
    const face = s ? avatar({ id: s.uid, name: s.name }) : el('span', 'av', '🛋️');
    if (s?.frame) face.classList.add('f-' + s.frame);
    b.append(face, el('small', '', s ? (s.muted ? '🔇 ' : '') + s.name : 'Lên mic'));
    return b;
  }));
  mic.onclick = async () => {
    const track = stream?.getAudioTracks()[0];
    if (!track) return;
    track.enabled = !track.enabled; mic.textContent = track.enabled ? '🎙️' : '🔇';
    root.collection('seats').doc(mine).set(seatData(!track.enabled)).catch(fail);
  };
  const post = () => {
    const text = tx.value.trim(); if (!text || !me_.name || repeated(root.path + '/messages', text)) return;
    tx.value = '';
    root.collection('messages').add({ from: uid, name: me_.name, text, at: now() }).catch(e => { tx.value = text; fail(e); });
  };
  send.onclick = post;
  tx.onkeydown = e => { if (e.key === 'Enter') post(); };
  $('#gift').onclick = () => {
    const people = new Map(Object.values(seats).filter(s => s.uid !== uid).map(s => [s.uid, s.name]));
    if (!people.size) return alert('Chưa có ai trên mic để tặng.');
    const { over, box } = overlay(), who = el('select', ''), grid = el('div', 'grid3');
    people.forEach((name, v) => { const o = el('option', '', name); o.value = v; who.append(o); });
    GIFTS.forEach(([g, name, price, icon]) => {
      const c = button('', async () => {
        const to = who.value;
        over.remove();
        try { await sendGift(uid, to, people.get(to), g, id); } catch (e) { fail(e); }
      }, 'ware');
      c.append(el('span', 'preview', icon), el('b', '', name), el('small', '', '💎 ' + price));
      grid.append(c);
    });
    box.append(el('b', '', 'Tặng quà cho'), who, grid, button('💎 Cửa hàng và nhận kim cương', () => { over.remove(); shop(uid, () => openRoom(uid, id, title)); }, 'gold chip'),
      button('Đóng', () => over.remove(), 'soft'));
  };
  stop = () => {
    leaveSeat();
    dead = true;
    offs.forEach(off => off()); timers.forEach(clearInterval);
    [...links.keys()].forEach(closeLink);
    root.collection('peers').doc(uid).delete().catch(() => {});
  };
  drawSeats();
  (async () => {
    try {
      const [u, b, w] = await Promise.all([db.doc('users/' + uid).get(), db.collection(`users/${uid}/blocks`).get(), wallet(uid).catch(() => ({}))]);
      if (dead) return;
      me_ = { name: u.data().name, frame: w.frame };
      blocked = new Set(b.docs.map(d => d.id));
      const ping = () => root.collection('peers').doc(uid).set({ at: now() }).catch(() => {});
      await ping();
      if (dead) return root.collection('peers').doc(uid).delete();
      offs.push(root.collection('seats').onSnapshot(s => {
        seats = {};
        s.docs.forEach(d => { if (alive(d.data().at, 90000)) seats[d.id] = d.data(); });
        if (mine !== null && seats[mine]?.uid !== uid) leaveSeat();
        drawSeats(); sync();
      }, fail));
      offs.push(root.collection('peers').onSnapshot(s => {
        peers = new Set(s.docs.filter(d => alive(d.data().at, 75000)).map(d => d.id));
        $('#count') && ($('#count').textContent = peers.size + ' người trong phòng');
        [...links.keys()].forEach(k => {
          const p = k.slice(k.indexOf(':') + 1);
          if (peers.has(p)) return;
          closeLink(k);
          if (k.startsWith('out:')) root.collection('signals').doc(uid + '_' + p).delete().catch(() => {});
        });
        sync();
      }, fail));
      // Trả lời lời mời của người đang nói
      offs.push(root.collection('signals').where('to', '==', uid).onSnapshot(s => {
        const from = new Set();
        s.docs.forEach(async d => {
          const x = d.data(), key = 'in:' + x.from;
          from.add(key);
          if (blocked.has(x.from) || links.get(key)?.k === x.k) return;
          const l = newLink(key, x.k);
          try {
            await l.pc.setRemoteDescription({ type: 'offer', sdp: x.offer });
            await l.pc.setLocalDescription(await l.pc.createAnswer());
            await gathered(l.pc);
            if (links.get(key) === l) await d.ref.update({ answer: l.pc.localDescription.sdp });
          } catch (e) {}
        });
        [...links.keys()].forEach(k => { if (k.startsWith('in:') && !from.has(k)) closeLink(k); });
      }, fail));
      offs.push(root.collection('signals').where('from', '==', uid).onSnapshot(s => s.docs.forEach(d => {
        const x = d.data(), l = links.get('out:' + x.to);
        if (l && x.answer && l.k === x.k && l.pc.signalingState === 'have-local-offer')
          l.pc.setRemoteDescription({ type: 'answer', sdp: x.answer }).catch(() => {});
      }), fail));
      offs.push(root.collection('messages').orderBy('at').limitToLast(50).onSnapshot(s => {
        log.replaceChildren(...s.docs.map(d => d.data()).filter(x => !blocked.has(x.from)).map(x => {
          const c = el('div', 'm');
          c.append(el('b', '', x.name), el('div', '', x.text));
          if (x.from !== uid) c.append(button('Báo cáo', () => report(uid, x), 'soft small'));
          return c;
        }));
        log.scrollTop = log.scrollHeight;
      }, fail));
      const opened = Date.now();
      offs.push(db.collection('gifts').where('at', '>', new Date(opened - 60000)).onSnapshot(s => {
        const last = s.docs.map(d => d.data()).filter(x => x.room === id).sort((a, b) => (b.at?.toMillis() || Date.now()) - (a.at?.toMillis() || Date.now()))[0];
        if (!last) return;
        const note = $('#giftnote');
        if (!note) return;
        const g = GIFTS.find(g => g[0] === last.gift);
        note.hidden = false; note.textContent = `${g?.[3] || '🎁'} ${last.name} tặng ${g?.[1] || 'quà'} cho ${last.toName}`;
      }, () => {}));
      timers.push(setInterval(() => {
        ping();
        if (mine !== null) root.collection('seats').doc(mine).set(seatData(!stream?.getAudioTracks()[0]?.enabled)).catch(() => {});
      }, 30000));
    } catch (e) { if (!dead) fail(e); }
  })();
}
// ===== Bảng quà =====
async function giftRank(uid, side = 'from', period = 'today') {
  show(`<div class="night"></div><div class="row"><button class="plain" id="back" aria-label="Quay lại">←</button><h2 class="grow center">🏆 Bảng quà</h2></div>
  <div class="row tabs"></div><div class="row when"></div><div class="list">Đang tải…</div>`);
  $('#back').onclick = () => match(uid);
  [['from', 'Gửi quà'], ['to', 'Nhận quà']].forEach(([v, t]) => $('.tabs').append(button(t, () => giftRank(uid, v, period), 'tab grow' + (v === side ? ' on' : ''))));
  [['today', 'Hôm nay'], ['yesterday', 'Hôm qua'], ['week', 'Tuần này']].forEach(([v, t]) => $('.when').append(button(t, () => giftRank(uid, side, v), 'tab grow' + (v === period ? ' on' : ''))));
  const box = $('.list');
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const from = new Date(today), end = new Date(today.getTime() + 864e5);
  if (period === 'yesterday') { from.setDate(from.getDate() - 1); end.setTime(today.getTime()); }
  if (period === 'week') from.setDate(from.getDate() - (from.getDay() + 6) % 7);
  try {
    const q = await db.collection('gifts').where('at', '>=', from).where('at', '<', end).limit(1000).get();
    const sum = new Map();
    q.docs.forEach(d => {
      const x = d.data(), k = x[side], p = sum.get(k) || { id: k, name: side === 'from' ? x.name : x.toName, total: 0 };
      p.total += x.price; sum.set(k, p);
    });
    const top = [...sum.values()].sort((a, b) => b.total - a.total).slice(0, 50);
    box.replaceChildren(...top.map((p, i) => {
      const b = button('', () => userPage(uid, p.id), 'person card');
      b.append(el('b', 'rank', ['🥇', '🥈', '🥉'][i] || String(i + 1)), avatar(p), el('b', 'grow', p.name), el('span', '', '💎 ' + p.total));
      return b;
    }));
    if (!top.length) box.textContent = 'Chưa có quà nào.';
  } catch (e) { box.textContent = 'Chưa tải được.'; fail(e); }
}
// ===== Sự kiện =====
async function events(uid, tab = 'hot') {
  show(`<div class="night"></div><div class="row"><button class="plain" id="back" aria-label="Quay lại">←</button><h2 class="grow center">Sự kiện</h2></div>
  <div class="row tabs"></div><div class="list">Đang tải…</div><button id="add">＋ Tổ chức sự kiện</button>`);
  $('#back').onclick = () => match(uid);
  [['mine', 'Của tôi'], ['hot', '🔥 Nóng'], ['new', 'Mới']].forEach(([v, t]) => $('.tabs').append(button(t, () => events(uid, v), 'tab grow' + (v === tab ? ' on' : ''))));
  $('#add').onclick = () => newEvent(uid);
  const box = $('.list');
  try {
    const [q, b] = await Promise.all([db.collection('events').where('when', '>', new Date()).limit(30).get(), db.collection(`users/${uid}/blocks`).get()]);
    const blocked = new Set(b.docs.map(d => d.id));
    const list = await Promise.all(q.docs.filter(d => !blocked.has(d.data().by)).map(async d => {
      const m = await d.ref.collection('members').limit(1000).get();
      return { ...d.data(), ref: d.ref, count: m.size, joined: m.docs.some(x => x.id === uid) };
    }));
    const shown = list.filter(e => tab !== 'mine' || e.by === uid || e.joined)
      .sort((x, y) => tab === 'hot' ? y.count - x.count : tab === 'new' ? (y.at?.toMillis() || 0) - (x.at?.toMillis() || 0) : x.when.toMillis() - y.when.toMillis());
    box.replaceChildren(...shown.map(e => {
      const card = el('div', 'event'), join = button(e.joined ? 'Đã đăng ký' : 'Đăng ký', async () => {
        try {
          const m = e.ref.collection('members').doc(uid);
          e.joined ? await m.delete() : await m.set({ on: true });
          events(uid, tab);
        } catch (x) { fail(x); }
      }, 'gold chip');
      card.append(el('small', '', e.name + ' · 🕒 ' + e.when.toDate().toLocaleString('vi', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })),
        el('b', '', e.title), el('div', '', e.desc), el('small', '', e.count + ' người đăng ký'), join);
      if (e.by !== uid) card.append(button('Báo cáo', () => report(uid, { from: e.by, text: 'Sự kiện: ' + e.title }), 'soft small'));
      return card;
    }));
    if (!shown.length) box.textContent = 'Chưa có sự kiện nào.';
  } catch (e) { box.textContent = 'Chưa tải được.'; fail(e); }
}
function newEvent(uid) {
  const { over, box } = overlay();
  const input = (hint, max, type = 'text') => { const i = el('input', ''); i.placeholder = hint; i.maxLength = max; i.type = type; i.setAttribute('aria-label', hint); return i; };
  const title = input('Tên sự kiện', 40), desc = input('Mô tả', 100), when = input('Thời gian', 30, 'datetime-local');
  const ok = button('Tạo sự kiện', async () => {
    const at = new Date(when.value);
    if (!title.value.trim() || !(at > new Date())) return alert('Nhập tên và chọn thời gian trong tương lai.');
    ok.disabled = true;
    try {
      const name = (await db.doc('users/' + uid).get()).data().name;
      await db.collection('events').add({ by: uid, name, title: title.value.trim(), desc: desc.value.trim(), when: at, at: now() });
      over.remove(); events(uid, 'new');
    } catch (e) { ok.disabled = false; fail(e); }
  }, '');
  box.append(el('h2', '', 'Tổ chức sự kiện'), title, desc, when, ok, button('Đóng', () => over.remove(), 'soft'));
}
// ===== Gia tộc =====
async function clans(uid, tab = 'hot') {
  show(`<div class="night"></div><div class="row"><button class="plain" id="back" aria-label="Quay lại">←</button><h2 class="grow center">🛡️ Gia tộc</h2></div>
  <div id="my" class="event">Đang tải…</div><div class="row tabs"></div><div class="list"></div>`);
  $('#back').onclick = () => match(uid);
  [['hot', 'Hot'], ['new', 'Mới']].forEach(([v, t]) => $('.tabs').append(button(t, () => clans(uid, v), 'tab grow' + (v === tab ? ' on' : ''))));
  const my = $('#my'), box = $('.list'), mine = db.doc('clanOf/' + uid);
  try {
    const [q, c] = await Promise.all([db.collection('clans').limit(30).get(), mine.get()]);
    const list = await Promise.all(q.docs.map(async d => ({ id: d.id, ...d.data(), count: (await db.collection('clanOf').where('clan', '==', d.id).limit(1000).get()).size })));
    if (!my.isConnected) return;
    const joined = c.exists ? list.find(x => x.id === c.data().clan) : null;
    const join = async id => { try { await mine.set({ clan: id }); clans(uid, tab); } catch (e) { fail(e); } };
    const create = button('Tạo một gia tộc', async () => {
      const name = (prompt('Tên gia tộc:') || '').trim().slice(0, 20);
      if (!name) return;
      const motto = (prompt('Khẩu hiệu:') || '').trim().slice(0, 80);
      try { await db.doc('clans/' + uid).set({ name, motto, at: now() }); await join(uid); } catch (e) { fail(e); }
    }, '');
    if (c.exists) my.replaceChildren(el('b', '', 'Gia tộc của bạn: ' + (joined?.name || '…')),
      button('Rời gia tộc', () => mine.delete().then(() => clans(uid, tab)).catch(fail), 'soft chip'));
    else if (list.some(x => x.id === uid)) my.replaceChildren(el('small', '', 'Bạn đã rời gia tộc của mình. Chạm "Vào" để quay lại.'));
    else my.replaceChildren(el('small', '', 'Bạn chưa có gia tộc'), create);
    list.sort((x, y) => tab === 'hot' ? y.count - x.count : (y.at?.toMillis() || 0) - (x.at?.toMillis() || 0));
    box.replaceChildren(...list.map(x => {
      const row = el('div', 'person card'), text = el('span', 'grow');
      text.append(el('b', '', x.name), el('div', 'last', x.motto), el('small', '', '👥 ' + x.count + ' thành viên'));
      row.append(el('span', 'av', '🛡️'), text);
      if (joined?.id !== x.id) row.append(button('Vào', () => join(x.id)));
      return row;
    }));
    if (!list.length) box.textContent = 'Hiện tại chưa có gia tộc.';
  } catch (e) { box.textContent = 'Chưa tải được.'; fail(e); }
}
const TAGS = ['Kết bạn', 'Cảm xúc', 'Âm nhạc', 'Giải trí'];
async function rooms(uid, tab = 'Tất cả') {
  show(`<div class="night"></div><h2>Phòng chat</h2><div class="banner"><b>Đón năm mới 2027</b><small>Vào phòng và gửi lời chúc</small></div>
  <div class="row tabs"></div><div class="list">Đang tải…</div><div class="row dock"><button id="mine">🎙️ Của tôi</button><button id="rand">🎲 Ngẫu nhiên</button></div>`);
  nav(uid, 'Phòng');
  ['Đang theo dõi', 'Tất cả', 'Mới'].forEach(t => $('.tabs').append(button(t, () => rooms(uid, t), 'tab grow' + (t === tab ? ' on' : ''))));
  const box = $('.list');
  try {
    const [q, f, b] = await Promise.all([db.collection('rooms').limit(50).get(), db.collection(`users/${uid}/follows`).get(), db.collection(`users/${uid}/blocks`).get()]);
    const follows = new Set(f.docs.map(d => d.id)), blocked = new Set(b.docs.map(d => d.id));
    let list = q.docs.filter(d => !blocked.has(d.id)).map(d => ({ id: d.id, ...d.data() }));
    list.sort((x, y) => (y.at?.toMillis() || 0) - (x.at?.toMillis() || 0));
    const fixed = ROOMS.map(([id, name, icon]) => ({ id, name, icon, tag: 'Sóng Âm' }));
    if (tab === 'Tất cả') list = [...fixed, ...list];
    if (tab === 'Đang theo dõi') list = list.filter(r => follows.has(r.id));
    box.replaceChildren(...list.map(r => {
      const card = button('', () => openRoom(uid, r.id, r.name), 'person card'), text = el('span', 'grow');
      text.append(el('b', '', r.name), el('div', 'pill', r.tag));
      card.append(el('span', 'av', r.icon || '🎧'), text);
      return card;
    }));
    if (!list.length) box.textContent = 'Chưa có phòng nào.';
    $('#rand').onclick = () => {
      const all = list.length ? list : fixed, r = all[Math.floor(Math.random() * all.length)];
      openRoom(uid, r.id, r.name);
    };
    $('#mine').onclick = () => myRoom(uid);
  } catch (e) { fail(e); }
}
async function myRoom(uid) {
  try {
    const ref = db.doc('rooms/' + uid), d = await ref.get();
    if (d.exists) return openRoom(uid, uid, d.data().name);
    const name = (prompt('Đặt tên phòng của bạn:') || '').trim().slice(0, 40);
    if (!name) return;
    const n = Number(prompt('Chủ đề: ' + TAGS.map((t, i) => `${i + 1}. ${t}`).join('  '), '1'));
    await ref.set({ name, tag: TAGS[n - 1] || TAGS[0], at: now() });
    openRoom(uid, uid, name);
  } catch (e) { fail(e); }
}
const info = p => [p.age ? ({ Nam: '♂', 'Nữ': '♀' }[p.gender] || '') + p.age : '', p.city].filter(Boolean).join(' · ');
const button = (text, fn, cls = 'soft chip') => { const b = el('button', cls, text); b.onclick = fn; return b; };
function followButton(uid, id, on) {
  const ref = db.doc(`users/${uid}/follows/${id}`);
  const b = button(on ? 'Đang theo dõi' : 'Theo dõi', async () => {
    try { const fan = db.doc(`users/${id}/fans/${uid}`), w = db.batch();
      if (on) { w.delete(ref); w.delete(fan); } else { w.set(ref, { on: true }); w.set(fan, { on: true }); }
      await w.commit(); on = !on; b.textContent = on ? 'Đang theo dõi' : 'Theo dõi'; } catch (e) { fail(e); }
  });
  return b;
}
async function postCard(uid, x, id, p, follows) {
  const card = el('div', 'item'), head = el('div', 'row'), who = el('button', 'plain grow who'), acts = el('div', 'row wrap');
  who.append(avatar(p), el('b', '', p.name));
  who.onclick = () => userPage(uid, p.id);
  head.append(who);
  if (p.id !== uid) head.append(followButton(uid, p.id, follows.has(p.id)), button('Báo cáo', () => report(uid, { ...x, post: id })));
  const hearts = db.collection(`posts/${id}/hearts`);
  const h = await hearts.get();
  let mine = h.docs.some(d => d.id === uid), n = h.size;
  const like = button('', async () => {
    try { mine ? await hearts.doc(uid).delete() : await hearts.doc(uid).set({ on: true }); n += mine ? -1 : 1; mine = !mine; paint(); } catch (e) { fail(e); }
  });
  const paint = () => like.textContent = (mine ? '❤️ ' : '🤍 ') + n;
  paint();
  if (p.id !== uid) acts.append(button('Say Hi', () => chat(uid, p.id, p.name)));
  if (p.id === uid) acts.append(button('🗑 Xóa bài', () => { if (confirm('Xóa bài này?')) db.doc('posts/' + id).delete().then(() => { card.remove(); if (x.pic) db.doc('postPhotos/' + id).delete().catch(() => {}); }).catch(fail); }));
  acts.append(like, button('💬 Bình luận', () => {
    show(`<div class="row"><button id="back" class="soft" aria-label="Quay lại">←</button><h2>Bình luận</h2></div><p id="pt"></p>${composer('Viết bình luận')}`);
    $('#pt').textContent = x.name + ': ' + x.text;
    $('#back').onclick = () => feed(uid);
    board(uid, db.collection(`posts/${id}/comments`));
  }), button('↗ Sao chép', () => navigator.clipboard.writeText(x.text).then(() => alert('Đã sao chép.')).catch(fail)));
  card.append(head, el('small', '', [info(p), moodText(p)].filter(Boolean).join(' · ')), el('div', '', x.text), acts);
  postExtras(uid, x, id, card, acts);
  return card;
}
async function loadPosts(uid) {
  const [u, f, b, q] = await Promise.all([db.collection('users').limit(50).get(), db.collection(`users/${uid}/follows`).get(),
    db.collection(`users/${uid}/blocks`).get(), db.collection('posts').orderBy('at', 'desc').limit(30).get()]);
  const users = new Map(u.docs.map(d => [d.id, { id: d.id, ...d.data() }]));
  const blocked = new Set(b.docs.map(d => d.id));
  return { users, follows: new Set(f.docs.map(d => d.id)), posts: q.docs.filter(d => !blocked.has(d.data().from)) };
}
const cards = (uid, list, d) => Promise.all(list.map(q => {
  const x = q.data();
  return postCard(uid, x, q.id, d.users.get(x.from) || { id: x.from, name: x.name }, d.follows);
}));
function compose(uid, tag) {
  const over = el('div', 'over'), box = el('div', 'box'), tx = el('textarea', ''), tags = el('div', 'row wrap'), tray = el('div', 'tray'), shot = el('img', 'photo'), file = el('input', '');
  let img = '', st = '';
  tx.rows = 4; tx.maxLength = 500; tx.placeholder = 'Bạn đang nghĩ gì?'; tx.value = tag ? tag + ' ' : '';
  file.type = 'file'; file.accept = 'image/*'; file.hidden = shot.hidden = tray.hidden = true;
  file.onchange = () => file.files[0] && shrink(file.files[0], d => { img = shot.src = d; shot.hidden = false; });
  ['#cuốinăm', '#hỏimọingười', '#mớihọc', '#kiêntrì', '#tâmsự', '#kếtbạn'].forEach(t => tags.append(button(t, () => { if (!tx.value.includes(t)) tx.value = (tx.value.trim() + ' ' + t).trim().slice(0, 500); })));
  const pick = button('🎀 Nhãn dán', () => { tray.hidden = !tray.hidden; }, 'soft');
  Object.keys(STICKERS).forEach(k => { const b = el('button', 'plain'), i = el('img', ''); i.src = stickerSrc(k); i.alt = k; b.append(i); b.onclick = () => { st = k; tray.hidden = true; pick.textContent = 'Đã chọn nhãn dán ✓'; }; tray.append(b); });
  const send = button('Đăng bài', async () => {
    const text = tx.value.trim() || (img ? '📷 Ảnh' : st ? '🎀 Nhãn dán' : '');
    if (!text) return;
    send.disabled = true;
    try {
      const name = (await db.doc('users/' + uid).get()).data().name;
      const ref = db.collection('posts').doc(), batch = db.batch();
      batch.set(ref, { from: uid, name, text, at: now(), ...(st && { st }), ...(img && { pic: true }) });
      if (img) batch.set(db.doc('postPhotos/' + ref.id), { from: uid, data: img, ok: false });
      await batch.commit();
      over.remove(); feed(uid, 'Mới nhất');
    } catch (e) { send.disabled = false; fail(e); }
  }, '');
  const row = el('div', 'row');
  row.append(button('🖼️ Ảnh', () => file.click(), 'soft'), pick);
  box.append(el('h2', 'center', 'Tạo bài viết'), tx, shot, tags, row, tray, el('small', '', 'Ảnh được duyệt trước khi người khác nhìn thấy.'), file, send, button('Hủy', () => over.remove(), 'soft'));
  over.append(box); document.body.append(over);
}
function postExtras(uid, x, id, card, acts) {
  if (STICKERS[x.st]) { const i = el('img', 'sticker'); i.src = stickerSrc(x.st); i.alt = 'Nhãn dán'; card.insertBefore(i, acts); }
  if (x.pic) db.doc('postPhotos/' + id).get().then(d => {
    const p = d.data(); if (!p || !isPhoto(p.data)) return;
    const i = el('img', 'photo'); i.src = p.data; i.alt = 'Ảnh bài viết'; card.insertBefore(i, acts);
    if (!p.ok) card.insertBefore(el('small', '', 'Ảnh đang chờ duyệt, chỉ bạn nhìn thấy.'), acts);
  }).catch(() => {});
}
const setTheme = t => { document.body.classList.remove('pink', 'mint'); if (t) document.body.classList.add(t); try { localStorage.setItem('theme', t); } catch (e) {} };
try { setTheme(localStorage.getItem('theme') || ''); } catch (e) {}
async function feed(uid, tab = 'Gợi ý', tag = '') {
  show(`<div class="row tabs"></div><div class="row tags"></div><div class="list">Đang tải…</div><button id="write" class="fab" aria-label="Viết bài">✍️</button>`);
  nav(uid, 'Bảng tin');
  ['Theo dõi', 'Gợi ý', 'Mới nhất'].forEach(t => $('.tabs').append(button(t, () => feed(uid, t), 'tab grow' + (t === tab ? ' on' : ''))));
  [['🎆', '#cuốinăm'], ['❓', '#hỏimọingười'], ['📚', '#mớihọc'], ['💪', '#kiêntrì']].forEach(([i, t]) => {
    const b = button('', () => feed(uid, tab, tag === t ? '' : t), 'plain tag grow' + (tag === t ? ' on' : ''));
    b.append(el('span', 'ico', i), el('small', '', t));
    $('.tags').append(b);
  });
  $('#write').onclick = () => compose(uid, tag);
  const box = $('.list');
  try {
    const d = await loadPosts(uid);
    const list = d.posts.filter(q => (tab !== 'Theo dõi' || d.follows.has(q.data().from)) && q.data().text.includes(tag));
    const out = await cards(uid, list, d);
    if (tab === 'Gợi ý') {
      const score = new Map(await Promise.all(list.map(async (q, i) => [out[i], (await db.collection(`posts/${q.id}/hearts`).get()).size])));
      out.sort((a, b) => score.get(b) - score.get(a));
    }
    box.replaceChildren(...out);
    if (!out.length) box.textContent = 'Chưa có bài nào.';
  } catch (e) { fail(e); }
}
async function userPage(uid, id) {
  const own = id === uid;
  show(`<div class="list page">Đang tải…</div>`);
  if (own) nav(uid, 'Tôi');
  const box = $('.list');
  try {
    if (!own) recordVisit(uid, id);
    const d = await loadPosts(uid), p = (await db.doc('users/' + id).get()).data();
    if (!p) return box.textContent = 'Không tìm thấy người này.';
    p.id = id;
    const count = async path => (await db.collection(path).get()).size;
    const stats = el('div', 'row wrap stats');
    const stat = (n, t) => { const e = el('span', ''); e.append(el('b', '', String(n)), ' ' + t); stats.append(e); };
    if (own) stat(d.follows.size, 'Đang theo dõi');
    stat(await count(`users/${id}/fans`), 'Người theo dõi');
    if (own) {
      stat(await count(`users/${id}/visits`), 'Ghé thăm ›');
      const e = stats.lastChild;
      e.setAttribute('role', 'button'); e.tabIndex = 0; e.onclick = () => visitors(uid);
    }
    const cover = el('div', 'cover'), top = el('div', 'item'), acts = el('div', 'row wrap'), tags = el('div', 'row wrap');
    cover.style.background = `linear-gradient(135deg, #7c3aed, ${p.color || '#c9e8ff'})`;
    if (own) cover.append(button('👑 VIP', () => vipPage(uid, () => me(uid)), 'gold chip'), button('👀 Ghé thăm', () => visitors(uid)), button('⚙️ Cài đặt', () => settings(uid)));
    else {
      const back = button('← Quay lại', () => match(uid));
      back.id = 'back';
      cover.append(back);
      acts.append(followButton(uid, id, d.follows.has(id)), button('Nhắn tin', () => chat(uid, id, p.name)),
        button('Chặn', () => report(uid, { from: id, text: 'Trang cá nhân' })));
    }
    if (own) acts.append(button('✏️ Sửa hồ sơ', () => editProfile(uid)), button(moodText(p) || '😊 Cảm xúc', () => chooseMood(uid, p.mood || '')),
      button('+ Trạng thái', () => feed(uid)));
    (p.tags || []).forEach(t => tags.append(el('span', 'pill', t)));
    const joined = own ? new Date(auth.currentUser.metadata.creationTime) : null;
    top.append(el('h2', '', p.name + ({ Nam: ' ♂', 'Nữ': ' ♀' }[p.gender] || '')), el('small', '', 'ID: ' + id.slice(0, 10)), el('div', '', own || !p.mood ? '' : moodText(p)), acts,
      el('div', '', p.bio || 'Chưa có lời giới thiệu.'), el('small', '', info(p)),
      el('small', '', joined ? `📅 Đã tham gia tháng ${joined.getMonth() + 1} ${joined.getFullYear()}` : ''), tags, stats);
    const q = await db.collection('posts').where('from', '==', id).limit(30).get();
    const mine = q.docs.sort((a, b) => b.data().at.toMillis() - a.data().at.toMillis());
    d.users.set(id, p);
    const big = avatar(p);
    big.classList.add('big-av');
    if (own) { big.setAttribute('role', 'button'); big.setAttribute('aria-label', 'Đổi ảnh đại diện'); big.onclick = () => editProfile(uid); }
    box.replaceChildren(cover, big, top, ...await cards(uid, mine, d));
    if (!mine.length) box.append(el('p', '', 'Chưa có bài viết.'));
  } catch (e) { fail(e); }
}
function applyMode() {
  try { document.body.classList.toggle('dark', localStorage.getItem('dark') === '1'); } catch (e) {}
}
applyMode();
function page(title, back) {
  show(`<div class="row"><button class="plain" id="back" aria-label="Quay lại">←</button><h2 class="grow center"></h2></div><div class="list menu"></div>`);
  $('h2').textContent = title;
  $('#back').onclick = back;
  return $('.list');
}
const item = (text, fn) => button(text + '  ›', fn, 'menu-item');
function deleteAccount(uid) {
  const box = page('Xóa tài khoản', () => settings(uid));
  const pw = el('input', ''); pw.type = 'password'; pw.placeholder = 'Nhập lại mật khẩu';
  const ok = button('Xóa vĩnh viễn', async () => {
    const user = auth.currentUser;
    if (!pw.value || !confirm('Không thể khôi phục. Xóa tài khoản?')) return;
    ok.disabled = true;
    try {
      await user.reauthenticateWithCredential(firebase.auth.EmailAuthProvider.credential(user.email, pw.value));
      const posts = await db.collection('posts').where('from', '==', uid).get();
      for (const d of posts.docs) { if (d.data().pic) await db.doc('postPhotos/' + d.id).delete(); await d.ref.delete(); }
      await db.doc('photos/' + uid).delete();
      const batch = db.batch();
      batch.delete(db.doc('users/' + uid));
      batch.delete(db.doc('private/' + uid));
      await batch.commit();
      await user.delete();
    } catch (e) { ok.disabled = false; fail(e); }
  }, 'soft');
  box.append(el('p', 'doc', 'Hồ sơ, ảnh đại diện, bài đăng và tài khoản sẽ bị xóa. Tin nhắn và bình luận đã gửi vẫn còn.'), pw, ok);
}
function settings(uid) {
  const box = page('Cài đặt', () => me(uid));
  const text = (title, body) => () => {
    const b = page(title, () => settings(uid));
    b.append(el('p', 'doc', body));
  };
  box.append(
    item('Chuyển đổi chế độ sáng / tối', () => {
      try { localStorage.setItem('dark', document.body.classList.contains('dark') ? '0' : '1'); } catch (e) {}
      applyMode();
    }),
    item('👑 VIP', () => vipPage(uid, () => settings(uid))),
    item('Chỉnh sửa hồ sơ', () => editProfile(uid)),
    item('Thay đổi ảnh hoặc màu đại diện', () => editProfile(uid)),
    item('Trung tâm hỗ trợ', () => support(() => settings(uid), uid)),
    item('Hướng dẫn cộng đồng', text('Hướng dẫn cộng đồng', 'Tôn trọng nhau. Không quấy rối, không gửi nội dung nhạy cảm, không lừa đảo hay xin tiền. Chỉ dành cho người từ 18 tuổi.')),
    item('Trung tâm an toàn', text('Trung tâm an toàn', 'Không chia sẻ địa chỉ, mật khẩu, mã OTP hay thông tin ngân hàng. Không chuyển tiền cho người mới quen. Nếu đang gặp nguy hiểm, gọi 113.')),
    item('Về chúng tôi', text('Về chúng tôi', 'Sóng Âm là ứng dụng trò chuyện và kết bạn.')),
    item('Danh sách chặn', () => blockList(uid)),
    item('🎨 Đổi theme cute (tím, hồng, bạc hà)', () => setTheme({ '': 'pink', pink: 'mint', mint: '' }[document.body.classList.contains('pink') ? 'pink' : document.body.classList.contains('mint') ? 'mint' : ''])),
    item('Đăng xuất', () => auth.signOut()),
    item('Xóa tài khoản', () => deleteAccount(uid)));
  // Mục duyệt ảnh chỉ hiện với quản trị viên
  db.doc('admins/' + uid).get().then(d => { if (d.exists && box.isConnected) box.prepend(item('🛡️ Duyệt ảnh', () => review(uid)), item('🚩 Báo cáo', () => reportList(uid))); }).catch(() => {});
}
async function review(uid) {
  const box = page('Duyệt ảnh', () => settings(uid));
  try {
    const q = await db.collection('photos').where('ok', '==', false).limit(20).get();
    const more = await db.collection('postPhotos').where('ok', '==', false).limit(20).get();
    if (q.empty && more.empty) box.textContent = 'Không có ảnh chờ duyệt.';
    for (const d of [...q.docs, ...more.docs]) {
      const card = el('div', 'item'), img = el('img', 'review'), acts = el('div', 'row');
      if (isPhoto(d.data().data)) img.src = d.data().data;
      const done = work => () => work().then(() => { photos.delete(d.id); card.remove(); }).catch(fail);
      acts.append(button('✅ Duyệt', done(() => d.ref.update({ ok: true })), 'soft grow'),
        button('🚫 Xóa', done(() => d.ref.delete()), 'soft grow'));
      card.append(img, el('small', '', 'ID: ' + d.id), acts);
      box.append(card);
    }
  } catch (e) { fail(e); }
}
async function blockList(uid) {
  const box = page('Danh sách chặn', () => settings(uid));
  try {
    const q = await db.collection(`users/${uid}/blocks`).get();
    if (q.empty) box.textContent = 'Bạn chưa chặn ai.';
    for (const d of q.docs) {
      const u = (await db.doc('users/' + d.id).get()).data();
      const b = item(`${u ? u.name : 'Người dùng'} (bỏ chặn)`, () => d.ref.delete().then(() => blockList(uid)).catch(fail));
      box.append(b);
    }
  } catch (e) { fail(e); }
}
// Điền email hỗ trợ của bạn vào đây (để trống thì không hiện)
const SUPPORT_EMAIL = '';
const AUTH_ERRORS = {
  'auth/invalid-email': 'Email không hợp lệ.',
  'auth/invalid-credential': 'Email hoặc mật khẩu không đúng.',
  'auth/invalid-login-credentials': 'Email hoặc mật khẩu không đúng.',
  'auth/email-already-in-use': 'Email này đã được đăng ký.',
  'auth/weak-password': 'Mật khẩu cần từ 6 ký tự.',
  'auth/operation-not-allowed': 'Cách đăng nhập này chưa được bật.',
  'auth/unauthorized-domain': 'Tên miền này chưa được cấp phép trong Firebase.',
  'auth/operation-not-supported-in-this-environment': 'Ứng dụng này chưa hỗ trợ cách đăng nhập đó. Hãy mở bằng trình duyệt.',
  'auth/account-exists-with-different-credential': 'Email này đã dùng cách đăng nhập khác.'
};
const authFail = e => { if (e.code !== 'auth/popup-closed-by-user') alert(AUTH_ERRORS[e.code] || e.message); };
function login() {
  show(`<div class="hero"><h1>Sóng Âm</h1><p>Gặp người mới qua từng tin nhắn.</p></div>
  <div class="sheet"><input id="em" type="email" placeholder="Email" autocomplete="email"><input id="pw" type="password" placeholder="Mật khẩu (từ 6 ký tự)" autocomplete="current-password">
  <button id="in">Đăng nhập</button><button id="up" class="soft">Đăng ký</button><button id="forgot" class="plain">Quên mật khẩu?</button>
  <p class="or">hoặc tiếp tục với</p><button id="google" class="soft">Google</button><button id="facebook" class="soft">Facebook</button>
  <button id="help" class="plain">🎧 Cần hỗ trợ?</button></div>`);
  $('#in').onclick = () => auth.signInWithEmailAndPassword($('#em').value, $('#pw').value).catch(authFail);
  $('#up').onclick = () => auth.createUserWithEmailAndPassword($('#em').value, $('#pw').value).catch(authFail);
  $('#forgot').onclick = () => {
    const email = $('#em').value.trim();
    if (!email) return alert('Hãy nhập email trước.');
    auth.sendPasswordResetEmail(email).then(() => alert('Nếu email đã đăng ký, bạn sẽ nhận được thư đặt lại mật khẩu.')).catch(authFail);
  };
  $('#google').onclick = () => auth.signInWithPopup(new firebase.auth.GoogleAuthProvider()).catch(authFail);
  $('#facebook').onclick = () => auth.signInWithPopup(new firebase.auth.FacebookAuthProvider()).catch(authFail);
  $('#help').onclick = () => support(login);
}
const FAQ = [
  ['🔑 Tôi quên mật khẩu', 'Ở màn đăng nhập, nhập email rồi bấm "Quên mật khẩu?". Nhớ kiểm tra cả thư rác.'],
  ['📶 Không đăng nhập được', 'Kiểm tra mạng, email, mật khẩu và dùng đúng cách bạn đã đăng ký.'],
  ['🎂 Không tạo được hồ sơ', 'Bạn cần nhập đủ biệt danh, ngày sinh và phải từ 18 tuổi trở lên.'],
  ['💬 Làm sao để ghép bạn mới?', 'Vào mục Ghép rồi bấm "Nhắn tin" để được ghép ngẫu nhiên.'],
  ['📞 Khi nào có gọi điện?', 'Tính năng gọi điện đang được phát triển.'],
  ['🎨 Sửa hồ sơ, đổi màu đại diện', 'Vào Tôi, bấm Cài đặt, chọn "Chỉnh sửa hồ sơ".'],
  ['🚫 Chặn hoặc báo cáo người xấu', 'Bấm "Chặn" trong khung chat, hoặc "Báo cáo" dưới tin nhắn. Bỏ chặn tại Cài đặt, mục Danh sách chặn.']
];
// uid chỉ có khi đã đăng nhập
function support(back, uid) {
  const box = page('Hỗ trợ', back);
  box.classList.add('help');
  const hero = el('div', 'help-hero'), find = el('input', ''), none = el('p', '', 'Không tìm thấy câu hỏi phù hợp.');
  find.type = 'search'; find.placeholder = 'Tìm câu hỏi…'; find.setAttribute('aria-label', 'Tìm câu hỏi');
  hero.append(el('b', '', '🎧 Chúng tôi giúp gì cho bạn?'), find);
  const list = FAQ.map(([q, text]) => {
    const d = el('details', 'faq');
    d.append(el('summary', '', q), el('p', '', text));
    return d;
  });
  none.hidden = true;
  find.oninput = () => {
    const k = find.value.trim().toLowerCase();
    list.forEach(d => d.hidden = !d.textContent.toLowerCase().includes(k));
    none.hidden = list.some(d => !d.hidden);
  };
  box.append(hero, el('h3', '', 'Câu hỏi thường gặp'), ...list, none, el('h3', '', 'Liên hệ'));
  if (uid) {
    const tx = el('textarea', ''), send = button('Gửi yêu cầu', async () => {
      const text = tx.value.trim();
      if (!text) return alert('Hãy mô tả vấn đề của bạn.');
      send.disabled = true;
      try { await db.collection('reports').add({ by: uid, about: 'feedback', text }); tx.value = ''; alert('Đã gửi. Cảm ơn bạn!'); } catch (e) { fail(e); }
      send.disabled = false;
    }, '');
    tx.rows = 4; tx.maxLength = 500; tx.placeholder = 'Mô tả vấn đề của bạn'; tx.setAttribute('aria-label', 'Mô tả vấn đề');
    box.append(tx, send);
  } else if (!SUPPORT_EMAIL) box.append(el('p', '', 'Đăng nhập rồi vào Tôi, Cài đặt, Trung tâm hỗ trợ để gửi yêu cầu.'));
  if (SUPPORT_EMAIL) box.append(button('✉️ Gửi email hỗ trợ', () => location.href = 'mailto:' + SUPPORT_EMAIL, 'soft'));
  box.append(el('div', 'safe', '🛡️ Không chia sẻ mật khẩu, mã OTP và không chuyển tiền cho người mới quen. Nếu đang gặp nguy hiểm, gọi 113.'));
}
function profile(uid) {
  show(`<div class="hero"><h1>Tạo hồ sơ</h1><p>Một chút về bạn để bắt đầu kết bạn.</p></div>
  <div class="sheet"><div id="pic" style="display:flex;justify-content:center"></div><p class="note"></p>
  <input id="nm" maxlength="16" placeholder="Biệt danh">
  <label>Ngày sinh (phải đủ 18 tuổi)<input id="dob" type="date"></label>
  <select id="gd" aria-label="Giới tính"><option value="">Không nói giới tính</option><option>Nam</option><option>Nữ</option><option>Khác</option></select>
  <input id="ct" maxlength="30" placeholder="Tỉnh/thành (không bắt buộc)">
  <label class="agree"><input id="ag" type="checkbox">Tôi đã đủ 18 tuổi và cam kết không đăng ảnh khiêu dâm, hở hang, bạo lực.</label>
  <button id="ok">Hoàn tất</button><button id="out" class="plain">Đăng xuất</button></div>`);
  let photo = null;
  $('#pic').append(picker(data => photo = data).wrap);
  $('.note').textContent = PHOTO_RULE;
  $('#out').onclick = () => auth.signOut();
  $('#ok').onclick = async () => {
    const name = $('#nm').value.trim(), dob = new Date($('#dob').value), gender = $('#gd').value, city = $('#ct').value.trim();
    if (!name || isNaN(dob)) return alert('Nhập đủ biệt danh và ngày sinh.');
    if (!$('#ag').checked) return alert('Bạn cần đồng ý cam kết trước khi tiếp tục.');
    const ok = $('#ok'); ok.disabled = true;
    try {
      const batch = db.batch();
      batch.set(db.doc('private/' + uid), { dob });
      batch.set(db.doc('users/' + uid), { name });
      await batch.commit();
    } catch (e) { ok.disabled = false; return alert('Không tạo được. Bạn cần đủ 18 tuổi.'); }
    try {
      await db.doc('users/' + uid).update({ gender, city, age: Math.floor((Date.now() - dob) / (365.25 * 864e5)) });
      if (photo) await savePhoto(uid, photo);
    } catch (e) { alert('Đã tạo hồ sơ, nhưng chưa lưu được hết. Hãy thử lại trong mục Tôi.'); }
    match(uid);
  };
}
// Ưa thích khi ghép (lưu trên máy)
let prefs = { g: '', min: 18, max: 60, near: false };
try { Object.assign(prefs, JSON.parse(localStorage.getItem('prefs') || '{}')); } catch (e) {}
const ageText = w => w.min + '–' + (w.max >= 60 ? '60+' : w.max);
// p có khớp mong muốn w của người "owner" không
function fits(p, w, owner) {
  if (w.g && p.gender !== w.g) return false;
  if (p.age ? p.age < w.min || (w.max < 60 && p.age > w.max) : w.min > 18 || w.max < 60) return false;
  return !w.near || (!!p.city && p.city === owner.city);
}
function preferences(done = () => {}) {
  const { over, box } = overlay(), w = { ...prefs }, genders = el('div', 'genders');
  [['Nam', '♂ Nam'], ['Nữ', '♀ Nữ'], ['', '⇄ Cả hai']].forEach(([g, text]) => {
    const b = button(text, () => { if (g && !vip) return alert('Lọc theo giới tính dành cho VIP.'); w.g = g; [...genders.children].forEach(x => x.classList.toggle('sel', x === b)); }, 'soft' + (w.g === g ? ' sel' : ''));
    genders.append(b);
  });
  const slider = (value, label) => { const i = el('input', ''); i.type = 'range'; i.min = 18; i.max = 60; i.value = value; i.setAttribute('aria-label', label); return i; };
  const lo = slider(w.min, 'Tuổi nhỏ nhất'), hi = slider(w.max, 'Tuổi lớn nhất'), shown = el('b', '', ageText(w)), row = el('div', 'range');
  row.append(el('span', '', 'Độ tuổi'), shown);
  const paint = moved => {
    if (+lo.value > +hi.value) (moved === lo ? hi : lo).value = moved.value;
    w.min = +lo.value; w.max = +hi.value; shown.textContent = ageText(w);
  };
  lo.oninput = () => paint(lo); hi.oninput = () => paint(hi);
  const near = el('label', 'check'), tick = el('input', '');
  tick.type = 'checkbox'; tick.checked = w.near; near.append(tick, 'Chỉ người cùng tỉnh/thành');
  box.append(el('h2', '', 'Ưa thích'), el('p', '', 'Tôi muốn gặp gỡ…'), genders, row, lo, hi, near,
    button('Hoàn thành', () => {
      w.near = tick.checked; prefs = w;
      try { localStorage.setItem('prefs', JSON.stringify(w)); } catch (e) {}
      over.remove(); done();
    }, ''), button('Đóng', () => over.remove(), 'soft'));
}
// Trực tuyến: mỗi phút báo một lần khi app đang mở
let beat, beatFor = '';
function goOnline(uid) {
  if (beatFor === uid) return;
  clearInterval(beat); beatFor = uid;
  const ping = () => { if (!document.hidden) db.doc('online/' + uid).set({ at: now() }).catch(() => {}); };
  ping(); beat = setInterval(ping, 60000);
}
const onlineIds = async () => new Set((await db.collection('online').where('at', '>', new Date(Date.now() - 150000)).limit(200).get()).docs.map(d => d.id));
async function meetBell(uid) {
  show(`<div class="row"><button id="back" class="soft" aria-label="Quay lại">←</button><h2 class="grow center">🔔 Chuông gặp gỡ</h2></div>
  <p id="count">Đang tìm…</p><button id="pref" class="soft">⚙️ Tùy chọn kết nối</button><div class="list"></div>`);
  $('#back').onclick = () => match(uid);
  $('#pref').onclick = () => preferences(() => meetBell(uid));
  const box = $('.list'), count = $('#count');
  try {
    const [l, on, d] = await Promise.all([others(uid), onlineIds().catch(() => new Set()), db.doc('users/' + uid).get()]);
    const found = l.filter(p => fits(p, prefs, d.data())).sort((a, b) => on.has(b.id) - on.has(a.id));
    count.textContent = `${found.length} người phù hợp, ${found.filter(p => on.has(p.id)).length} đang trực tuyến`;
    box.replaceChildren(...found.map(p => {
      const b = button('', () => userPage(uid, p.id), 'person plain'), text = el('span', 'grow');
      text.append(el('b', '', (on.has(p.id) ? '🟢 ' : '') + p.name), el('div', 'last', [info(p), moodText(p)].filter(Boolean).join(' · ')));
      b.append(avatar(p), text);
      return b;
    }));
    if (!found.length) box.textContent = 'Chưa có ai phù hợp. Hãy mở rộng tùy chọn.';
  } catch (e) { fail(e); }
}
// Ghép nhắn tin
let lastMatch = '';
function openMatched(uid, other, name) {
  lastMatch = other;
  chat(uid, other, name);
  $('.row').after(button('🎲 Ghép người khác', () => matching(uid), 'soft chip'));
}
async function matching(uid) {
  if (!await loadVip(uid) && !matchesLeft(uid)) return outOfMatches(uid);
  show(`<div class="row"><button id="back" class="soft" aria-label="Quay lại">←</button><h2 class="grow center">Ghép nhắn tin</h2></div>
  <div class="call"><div class="ring">💬</div><h2 id="who">Đang tìm người phù hợp…</h2><p id="state">0:00</p><p id="want"></p>
  <div id="more" class="call" style="flex:0;width:100%"></div><button id="end">Hủy ghép</button></div>`);
  const state = $('#state'), who = $('#who'), more = $('#more');
  $('#want').textContent = [{ Nam: 'Nam', 'Nữ': 'Nữ' }[prefs.g] || 'Cả hai', ageText(prefs) + ' tuổi', prefs.near ? 'cùng tỉnh/thành' : ''].filter(Boolean).join(' · ');
  const mine = db.doc('queue/' + uid);
  let dead = false, off, timer, clock, ref;
  const close = () => {
    if (dead) return;
    dead = true; off?.(); clearInterval(timer); clearInterval(clock);
    ref?.delete().catch(() => {});
  };
  stop = close;
  $('#back').onclick = $('#end').onclick = () => match(uid);
  const found = (other, name, room) => {
    ref = null; off?.(); clearInterval(timer); clearInterval(clock);
    who.textContent = 'Đã tìm được một người lạ!';
    if (!vip) { const q = quota(uid); q.used++; saveQuota(uid, q); }
    setTimeout(() => { if (!dead) anonChat(uid, other, name, room); }, 1200);
  };
  const started = Date.now();
  try {
    const self = (await db.doc('users/' + uid).get()).data();
    const blocked = new Set((await db.collection(`users/${uid}/blocks`).get()).docs.map(d => d.id));
    const want = { ...prefs };
    const waiting = async () => {
      const q = await db.collection('queue').where('partner', '==', '').limit(20).get();
      const out = [];
      for (const d of q.docs) {
        if (d.id === uid || blocked.has(d.id) || Date.now() - (d.data().at?.toMillis() || 0) > 20000) continue;
        const them = (await db.doc('users/' + d.id).get()).data();
        if (them && fits(them, want, self) && fits(self, d.data().want, them)) out.push(d);
      }
      return out;
    };
    const join = async d => {
      const room = db.collection('anon').doc();
      try {
        await db.runTransaction(async t => {
          const x = await t.get(d.ref);
          if (!x.exists || x.data().partner !== '') throw new Error('busy');
          t.set(room, { users: [uid, d.id], at: now() });
          t.update(d.ref, { partner: uid, partnerName: self.name, room: room.id });
        });
      } catch (e) { return false; }
      if (!dead) found(d.id, d.data().name, room.id);
      return true;
    };
    for (const d of await waiting()) if (dead || await join(d)) return;
    if (dead) return;
    ref = mine;
    await mine.set({ name: self.name, at: now(), want, partner: '', partnerName: '' });
    if (dead) return mine.delete();
    let done = false, busy = false;
    off = mine.onSnapshot(s => {
      const x = s.exists && s.data();
      if (!x || !x.partner || done) return;
      done = true;
      mine.delete().catch(() => {});
      found(x.partner, x.partnerName, x.room);
    }, fail);
    const giveUp = () => {
      close(); dead = false; stop = () => { dead = true; };
      who.textContent = 'Chưa tìm được ai đang chờ'; state.textContent = 'Thử lại hoặc đổi tùy chọn.';
      more.replaceChildren(button('🔄 Tìm lại', () => matching(uid), ''), button('⚙️ Đổi tùy chọn', () => preferences(() => matching(uid))),
        button('✉️ Nhắn cho một người phù hợp', async () => {
          const l = (await others(uid)).filter(p => p.id !== lastMatch && fits(p, want, self));
          if (!l.length) return alert('Chưa có ai phù hợp.');
          const p = l[Math.floor(Math.random() * l.length)];
          openMatched(uid, p.id, p.name);
        }));
      $('#end').textContent = 'Về trang Ghép';
    };
    clock = setInterval(() => {
      const s = Math.floor((Date.now() - started) / 1000);
      state.textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
      if (s >= 60 && !done) giveUp();
    }, 500);
    let beats = 0;
    timer = setInterval(async () => {
      if (busy || done || dead) return;
      busy = true;
      try {
        // Hai người cùng chờ: người có mã lớn hơn vào hàng của người kia
        const other = (await waiting()).find(d => d.id < uid);
        if (other && !done && !dead && await join(other)) { done = true; mine.delete().catch(() => {}); ref = null; }
        else if (!done && !dead && ++beats % 2 === 0) await mine.update({ at: now() });
      } catch (e) {}
      busy = false;
    }, 4000);
  } catch (e) { if (!dead) { who.textContent = 'Chưa ghép được. Kiểm tra Firestore rules cho queue.'; fail(e); } }
}
// Chat ẩn danh 3 phút: cả hai cùng thích thì mới hiện tên
const ANON_SECONDS = 180;
function anonChat(uid, other, name, id) {
  lastMatch = other;
  show(`<div class="row"><button id="back" class="soft" aria-label="Quay lại">←</button><h2 class="grow center">Người lạ</h2><b id="left"></b><button id="bad" class="soft">Chặn</button></div>
  <p class="note">Ẩn danh. Cả hai cùng bấm Thích thì mới thấy tên nhau.</p>
  <div class="list"></div><button id="like">💗 Thích</button>
  <div class="row"><input id="tx" class="grow" maxlength="500" placeholder="Nhắn gì đó"><button id="send">Gửi</button></div>
  <button id="next" class="soft">🎲 Ghép người khác</button>`);
  const log = $('.list'), tx = $('#tx'), send = $('#send'), like = $('#like'), left = $('#left'), title = $('h2');
  const room = db.doc('anon/' + id), messages = room.collection('messages'), likes = room.collection('likes');
  const end = Date.now() + ANON_SECONDS * 1000;
  let shown = false, last = '';
  const tick = () => {
    if (shown) return;
    const s = Math.max(0, Math.ceil((end - Date.now()) / 1000));
    left.textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
    if (!s) { tx.disabled = send.disabled = true; tx.placeholder = 'Hết giờ. Thích để kết bạn nhé'; clearInterval(clock); }
  };
  const clock = setInterval(tick, 500);
  tick();
  const offMsg = messages.orderBy('at').limitToLast(100).onSnapshot(sn => {
    log.replaceChildren(...sn.docs.map(d => el('div', 'm' + (d.data().from === uid ? ' me' : ''), d.data().text)));
    const theirs = sn.docs.filter(d => d.data().from === other);
    last = theirs.length ? theirs[theirs.length - 1].data().text : '';
    log.scrollTop = log.scrollHeight;
  }, fail);
  const offLike = likes.onSnapshot(sn => {
    if (sn.docs.some(d => d.id === uid) && !shown) { like.textContent = 'Đã thích, chờ đối phương'; like.disabled = true; }
    if (sn.size < 2 || shown) return;
    shown = true; clearInterval(clock); left.textContent = '';
    title.textContent = name;
    tx.disabled = send.disabled = true;
    db.doc(`likes/${[uid, other].sort().join('_')}/by/${uid}`).set({ on: true }).catch(() => {});
    like.textContent = '🎉 Đã là bạn bè. Trò chuyện tiếp';
    like.disabled = false;
    like.onclick = () => chat(uid, other, name);
  }, fail);
  stop = () => { clearInterval(clock); offMsg(); offLike(); };
  like.onclick = () => likes.doc(uid).set({ on: true }).catch(fail);
  send.onclick = () => {
    const text = tx.value.trim(); if (!text || tx.disabled || repeated(messages.path, text)) return;
    tx.value = '';
    messages.add({ from: uid, text, at: now() }).catch(e => { lastSent.delete(messages.path); tx.value = text; fail(e); });
  };
  tx.onkeydown = e => { if (e.key === 'Enter') send.click(); };
  $('#bad').onclick = async () => {
    await report(uid, { from: other, text: last || 'Chat ẩn danh' });
    if ((await db.doc(`users/${uid}/blocks/${other}`).get()).exists) match(uid);
  };
  $('#back').onclick = () => match(uid);
  $('#next').onclick = () => matching(uid);
}
// Ghép phòng
async function randomRoom(uid, skip = '') {
  try {
    const [q, b] = await Promise.all([db.collection('rooms').limit(50).get(), db.collection(`users/${uid}/blocks`).get()]);
    const blocked = new Set(b.docs.map(d => d.id));
    const all = [...ROOMS.map(([id, name]) => ({ id, name })), ...q.docs.map(d => ({ id: d.id, name: d.data().name }))]
      .filter(r => r.id !== skip && !blocked.has(r.id));
    const r = all[Math.floor(Math.random() * all.length)];
    openRoom(uid, r.id, r.name);
    $('.row').after(button('🎲 Đổi phòng khác', () => randomRoom(uid, r.id), 'soft chip'));
  } catch (e) { fail(e); }
}
// Gọi thoại 1-1: âm thanh đi thẳng giữa hai máy (WebRTC), Firestore chỉ để ghép đôi
const ICE = { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }] };
// Chờ gom đủ địa chỉ kết nối rồi mới gửi đi một lần
const gathered = pc => new Promise(ok => {
  if (pc.iceGatheringState === 'complete') return ok();
  pc.addEventListener('icegatheringstatechange', () => pc.iceGatheringState === 'complete' && ok());
  setTimeout(ok, 3000);
});
async function voiceCall(uid) {
  show(`<div class="row"><button id="back" class="soft" aria-label="Quay lại">←</button><h2 class="grow center">Gọi thoại</h2></div>
  <div class="call"><div class="ring">📞</div><h2 id="who">Đang tìm người…</h2><p id="state">Hãy giữ lịch sự. Người từ 18 tuổi trở lên.</p>
  <audio id="sound" autoplay></audio><button id="mute" class="soft" hidden>🎙️ Tắt mic</button><div id="more" class="call" style="flex:0;width:100%"></div><button id="end">Kết thúc</button></div>`);
  const who = $('#who'), state = $('#state'), sound = $('#sound'), mute = $('#mute'), more = $('#more'), end = $('#end');
  const mine = db.doc('calls/' + uid);
  let dead = false, stream, pc, off, timer, clock, ref;
  const close = () => {
    if (dead) return;
    dead = true; off?.(); clearInterval(timer); clearInterval(clock);
    stream?.getTracks().forEach(t => t.stop()); pc?.close();
    ref?.delete().catch(() => {});
  };
  stop = close;
  const finish = text => { close(); state.textContent = text; mute.hidden = true; end.textContent = 'Gọi người khác'; end.onclick = () => voiceCall(uid); };
  $('#back').onclick = () => match(uid);
  end.onclick = () => match(uid);
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch (e) { return finish('Không dùng được micro. Hãy cấp quyền micro cho ứng dụng.'); }
  if (dead) return stream.getTracks().forEach(t => t.stop());
  const connect = () => {
    pc?.close();
    pc = new RTCPeerConnection(ICE);
    stream.getTracks().forEach(t => pc.addTrack(t, stream));
    pc.ontrack = e => { sound.srcObject = e.streams[0]; sound.play().catch(() => {}); };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected' && !clock) {
        const from = Date.now();
        clock = setInterval(() => { const s = Math.floor((Date.now() - from) / 1000); state.textContent = 'Đang nói chuyện ' + Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }, 500);
      }
      if (pc.connectionState === 'failed') finish('Mạng của hai bên không kết nối được với nhau.');
    };
  };
  const talking = (other, name) => {
    who.textContent = name; mute.hidden = false; state.textContent = 'Đang kết nối…';
    more.replaceChildren(button('💬 Nhắn tin', () => chat(uid, other, name)),
      button('Báo cáo và chặn', () => report(uid, { from: other, text: 'Cuộc gọi' })));
  };
  mute.onclick = () => { const t = stream.getAudioTracks()[0]; t.enabled = !t.enabled; mute.textContent = t.enabled ? '🎙️ Tắt mic' : '🔇 Bật mic'; };
  try {
    const self = (await db.doc('users/' + uid).get()).data(), myName = self.name;
    const wanted = async id => { const them = (await db.doc('users/' + id).get()).data(); return !!them && fits(them, prefs, self); };
    const blocked = new Set((await db.collection(`users/${uid}/blocks`).get()).docs.map(d => d.id));
    // Người đang chờ, còn hoạt động trong 40 giây gần đây
    const waiting = async () => {
      const l = (await db.collection('calls').where('callee', '==', '').limit(20).get()).docs
        .filter(d => d.id !== uid && !blocked.has(d.id) && Date.now() - (d.data().at?.toMillis() || 0) < 40000);
      const ok = await Promise.all(l.map(d => wanted(d.id)));
      return l.filter((d, i) => ok[i]);
    };
    const join = async d => {
      const x = d.data();
      connect();
      await pc.setRemoteDescription({ type: 'offer', sdp: x.offer });
      await pc.setLocalDescription(await pc.createAnswer());
      await gathered(pc);
      if (dead) return false;
      try {
        await db.runTransaction(async t => {
          const now = await t.get(d.ref);
          if (!now.exists || now.data().callee !== '') throw new Error('busy');
          t.update(d.ref, { callee: uid, calleeName: myName, answer: pc.localDescription.sdp });
        });
      } catch (e) { if (e.message === 'busy') return false; throw e; }
      ref = d.ref;
      if (dead) { ref.delete().catch(() => {}); return true; }
      talking(d.id, x.name);
      off = ref.onSnapshot(s => { if (!s.exists) finish('Cuộc gọi đã kết thúc.'); }, fail);
      return true;
    };
    const host = async () => {
      connect();
      await pc.setLocalDescription(await pc.createOffer());
      await gathered(pc);
      if (dead) return;
      ref = mine;
      await mine.set({ name: myName, offer: pc.localDescription.sdp, at: now(), callee: '', calleeName: '', answer: '' });
      if (dead) return mine.delete();
      let answered = false;
      off = mine.onSnapshot(async s => {
        if (!s.exists) { if (answered) finish('Cuộc gọi đã kết thúc.'); return; }
        const x = s.data();
        if (!x.answer || answered) return;
        answered = true; clearInterval(timer);
        if (blocked.has(x.callee) || !await wanted(x.callee)) return finish('Người vừa vào không khớp tùy chọn. Hãy tìm lại.');
        if (dead) return;
        talking(x.callee, x.calleeName);
        pc.setRemoteDescription({ type: 'answer', sdp: x.answer }).catch(fail);
      }, fail);
      let busy = false;
      timer = setInterval(async () => {
        if (busy || answered || dead) return;
        busy = true;
        try {
          // Hai người cùng chờ: người có mã lớn hơn chuyển sang cuộc của người kia
          const other = (await waiting()).find(d => d.id < uid);
          if (other && !answered && !dead) {
            clearInterval(timer); off(); await mine.delete(); ref = null;
            if (!await join(other)) await host();
          } else if (!answered && !dead) await mine.update({ at: now() });
        } catch (e) {}
        busy = false;
      }, 6000);
    };
    for (const d of await waiting()) if (dead || await join(d)) return;
    if (!dead) await host();
  } catch (e) { if (!dead) { finish('Chưa gọi được. Kiểm tra Firestore rules cho calls.'); fail(e); } }
}
// Bot thử nghiệm: chạy ngay trên máy, không lưu gì lên Firebase
function botChat(uid) {
  show(`<div class="row"><button id="back" class="soft" aria-label="Quay lại">←</button><h2>🤖 Bot thử nghiệm</h2></div>${composer('Nhắn thử cho bot')}`);
  const log = $('.list'), tx = $('#tx');
  const add = (text, mine) => { log.append(el('div', 'm' + (mine ? ' me' : ''), text)); log.scrollTop = log.scrollHeight; };
  const replies = ['Nghe hay đó, kể thêm đi.', 'Hôm nay của bạn thế nào?', 'Bạn thích nghe nhạc gì?', 'Mình là bot, nhưng vẫn nghe bạn nhé.'];
  let i = 0;
  add('Chào bạn! Mình là bot tự động, không phải người thật.');
  $('#send').onclick = () => {
    const text = tx.value.trim(); if (!text) return;
    tx.value = ''; add(text, true);
    setTimeout(() => add(/chào|hello|hi/i.test(text) ? 'Chào bạn 👋' : replies[i++ % replies.length]), 700);
  };
  tx.onkeydown = e => { if (e.key === 'Enter') $('#send').click(); };
  $('#back').onclick = () => match(uid);
}
async function match(uid) {
  show(`<div class="top"><button id="pref" class="icon" aria-label="Ưa thích">⚙️</button><div class="brand">Sóng Âm</div><button id="bell" class="icon" aria-label="Chuông gặp gỡ">🔔</button></div><div class="cards">
  <button id="go"><i>💬</i><b>Nhắn tin</b><small>Ghép ngẫu nhiên</small></button>
  <button id="call"><i>📞</i><b>Gọi điện</b><small>Ghép giọng nói</small></button>
  <button id="room"><i>🎤</i><b>Ghép phòng</b><small>Vào ngẫu nhiên</small></button></div>
  <div class="quick"></div><button id="bot" class="soft">🤖 Thử với bot</button><div class="list">Đang tải…</div><button id="status">+ Trạng thái</button>`);
  nav(uid, 'Ghép');
  watchChats(uid);
  goOnline(uid);
  [['🛍️', 'Cửa hàng', () => shop(uid)], ['🎉', 'Sự kiện', () => events(uid)], ['🛡️', 'Gia tộc', () => clans(uid)], ['🏆', 'Bảng quà', () => giftRank(uid)]].forEach(([i, t, go]) => {
    const b = button('', go, 'soft quickbtn');
    b.append(el('span', 'ico', i), el('small', '', t));
    $('.quick').append(b);
  });
  loadVip(uid);
  $('#pref').onclick = () => preferences();
  $('#bell').onclick = () => meetBell(uid);
  const hints = [...app.querySelectorAll('.cards small')];
  onlineIds().then(on => { const n = on.size + (on.has(uid) ? 0 : 1); hints.slice(0, 2).forEach(s => { s.textContent = '🔵 ' + n + ' trực tuyến'; s.classList.add('live'); }); }).catch(() => {});
  const status = $('#status');
  let mood = '';
  status.onclick = () => chooseMood(uid, mood, () => match(uid));
  db.doc('users/' + uid).get().then(d => { mood = d.data()?.mood || ''; if (mood) status.textContent = moodText({ mood }); }).catch(() => {});
  $('#call').onclick = () => voiceCall(uid);
  $('#bot').onclick = () => botChat(uid);
  $('#room').onclick = () => randomRoom(uid);
  const box = $('.list'), go = $('#go');
  try {
    const l = await others(uid);
    go.onclick = () => matching(uid);
    box.replaceChildren(...l.map(p => {
      const b = el('button', 'person plain'), info = el('span', 'grow');
      info.append(el('b', '', p.name + (p.age ? `  ${{ Nam: '♂', 'Nữ': '♀' }[p.gender] || ''}${p.age}` : '')), el('div', 'last', moodText(p) || p.city || 'Chạm để chào bạn mới'));
      b.append(avatar(p), info);
      b.onclick = () => userPage(uid, p.id);
      return b;
    }));
    if (!l.length) box.textContent = 'Chưa có ai ở đây.';
  } catch (e) { fail(e); }
}
async function people(uid) {
  show(`<h2>Mọi người</h2><div class="list">Đang tải…</div>`);
  nav(uid, 'Chat');
  const box = $('.list');
  try {
    const l = await others(uid);
    box.replaceChildren(...l.map(p => {
      const b = el('button', 'soft person');
      b.append(avatar(p), el('span', '', p.name));
      b.onclick = () => chat(uid, p.id, p.name);
      return b;
    }));
    if (!l.length) box.textContent = 'Chưa có ai ở đây.';
  } catch (e) { fail(e); }
}
function me(uid) { userPage(uid, uid); }
async function editProfile(uid) {
  const box = page('Chỉnh sửa hồ sơ', () => me(uid));
  box.classList.add('form');
  box.textContent = 'Đang tải…';
  nav(uid, 'Tôi');
  try {
    const d = (await db.doc('users/' + uid).get()).data(), current = await photoOf(uid);
    if (!box.isConnected) return;
    const pic = picker(async data => { await savePhoto(uid, data); alert('Đã gửi ảnh, đang chờ duyệt.'); });
    pic.wrap.style.alignSelf = 'center';
    if (current) { pic.face.textContent = ''; pic.face.style.backgroundImage = `url("${current}")`; }
    const field = (label, e) => { const l = el('label', '', label); l.append(e); return l; };
    const input = (value, max, hint) => { const e = el('input', ''); e.value = value || ''; e.maxLength = max; e.placeholder = hint; return e; };
    const name = input(d.name, 16, 'Biệt danh'), bio = input(d.bio, 100, 'Giới thiệu về bạn');
    const tags = input((d.tags || []).join(', '), 100, 'Âm nhạc, phim…'), city = input(d.city, 30, 'Không bắt buộc');
    const gender = el('select', '');
    [['', 'Không nói'], ['Nam', 'Nam'], ['Nữ', 'Nữ'], ['Khác', 'Khác']].forEach(([v, t]) => { const o = el('option', '', t); o.value = v; gender.append(o); });
    gender.value = d.gender || '';
    let mood = d.mood || '';
    const colors = el('div', 'row');
    COLORS.forEach(c => {
      const b = el('button', 'av');
      b.style.background = c; b.setAttribute('aria-label', 'Chọn màu ' + c);
      b.onclick = () => db.doc('users/' + uid).update({ color: c }).then(() => alert('Đã đổi màu.')).catch(fail);
      colors.append(b);
    });
    const save = button('Lưu thay đổi', async () => {
      const newName = name.value.trim();
      if (!newName) return alert('Biệt danh không được để trống.');
      save.disabled = true;
      try {
        const dob = (await db.doc('private/' + uid).get()).data().dob.toDate();
        const data = { gender: gender.value, city: city.value.trim(), age: Math.floor((Date.now() - dob) / (365.25 * 864e5)), bio: bio.value.trim(),
          tags: tags.value.split(',').map(t => t.trim()).filter(Boolean).slice(0, 8) };
        // Chỉ gửi tên và cảm xúc khi có thay đổi
        if (newName !== d.name) data.name = newName;
        if (mood !== (d.mood || '')) data.mood = mood;
        await db.doc('users/' + uid).update(data);
        alert('Đã lưu.');
        me(uid);
      } catch (e) { save.disabled = false; fail(e); }
    }, '');
    box.replaceChildren(pic.wrap, el('p', 'note', PHOTO_RULE), field('Biệt danh', name), el('b', '', 'Cảm xúc'), moodGrid(mood, id => mood = id),
      field('Giới thiệu', bio), field('Sở thích (cách nhau bằng dấu phẩy)', tags), field('Giới tính', gender), field('Tỉnh/thành', city),
      save, el('p', '', 'Màu nền avatar'), colors);
  } catch (e) { fail(e); }
}
// Thông báo tin nhắn mới khi đang mở app
const unread = new Set();
let watching = '', unwatch = [];
function stopWatch() {
  unwatch.forEach(off => off()); unwatch = []; watching = ''; unread.clear();
  document.querySelectorAll('.toast,.over').forEach(e => e.remove());
}
function toast(text, open) {
  document.querySelectorAll('.toast').forEach(e => e.remove());
  const t = button(text, () => { t.remove(); open(); }, 'toast');
  document.body.append(t);
  setTimeout(() => t.remove(), 4000);
}
async function watchChats(uid) {
  if (watching === uid) return;
  stopWatch(); watching = uid;
  try {
    const list = await others(uid);
    if (watching !== uid) return;
    list.forEach(p => {
      let last; // lần đầu chỉ ghi nhớ tin cuối, không báo
      unwatch.push(db.collection('chats/' + [uid, p.id].sort().join('_') + '/messages').orderBy('at').limitToLast(1).onSnapshot(s => {
        const d = s.docs[s.docs.length - 1], id = d ? d.id : '', first = last === undefined;
        if (id === last) return;
        last = id;
        if (first || !d || d.data().from === uid || openWith === p.id) return;
        unread.add(p.id);
        app.querySelectorAll('nav button').forEach(b => { if (b.textContent.includes('Chat')) b.classList.add('dot'); });
        toast('💬 ' + p.name + ': ' + d.data().text, () => chat(uid, p.id, p.name));
      }, () => {}));
    });
  } catch (e) { watching = ''; }
}
// Nút Back của điện thoại
function goBack() {
  const close = document.querySelector('.over .box > button:last-child'), back = $('#back'), home = $('nav button');
  if (close) close.click();
  else if (back) back.click();
  else if (home && !home.classList.contains('on')) home.click();
  else window.Capacitor.Plugins.App.exitApp();
}
window.Capacitor?.Plugins?.App?.addListener('backButton', goBack);
// Nhãn dán tự vẽ
const EYES = '<circle cx="24" cy="34" r="4"/><circle cx="48" cy="34" r="4"/>';
const HAPPY = '<path d="M19 35q5-7 10 0M43 35q5-7 10 0" fill="none" stroke="#2b2250" stroke-width="3" stroke-linecap="round"/>';
const STICKERS = {
  hi: ['#ffd6e7', EYES + '<path d="M28 44q8 9 16 0" fill="none" stroke="#2b2250" stroke-width="3"/><text x="50" y="18" font-size="16">👋</text>'],
  love: ['#ffc2cf', HAPPY + '<path d="M30 45q6 9 12 0z"/><text x="48" y="18" font-size="18">💗</text>'],
  haha: ['#fff0a8', HAPPY + '<path d="M24 42h24q-3 16-12 16t-12-16z"/>'],
  sad: ['#cfe6ff', EYES + '<path d="M28 52q8-9 16 0" fill="none" stroke="#2b2250" stroke-width="3"/><path d="M22 41q-6 11 1 12t-1-12z" fill="#4ba3ff"/>'],
  sleep: ['#e4d8ff', '<path d="M19 34h10M43 34h10M31 48h10" stroke="#2b2250" stroke-width="3"/><text x="48" y="18" font-size="16">💤</text>'],
  shy: ['#d5f5df', EYES + '<circle cx="17" cy="45" r="6" fill="#ff9db8"/><circle cx="55" cy="45" r="6" fill="#ff9db8"/><path d="M31 47q5 4 10 0" fill="none" stroke="#2b2250" stroke-width="3"/>']
};
const stickerSrc = k => { const [c, f] = STICKERS[k]; return 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 72 72" fill="#2b2250"><path d="M8 24L14 4l14 11zM64 24L58 4 44 15z" fill="${c}"/><ellipse cx="36" cy="40" rx="32" ry="29" fill="${c}"/>${f}</svg>`); };
function bubble(uid, x) {
  const mine = x.from === uid, m = el('div', 'm' + (mine ? ' me' : ''));
  const pic = (src, cls) => { const i = el('img', cls); i.src = src; i.alt = x.text; m.textContent = ''; m.append(i); return i; };
  if (STICKERS[x.st]) { m.className += ' stk'; pic(stickerSrc(x.st), 'sticker'); }
  else if (x.img && isPhoto(x.img)) { m.className += ' pic'; const i = pic(x.img, mine ? 'photo' : 'photo veil'); i.onclick = () => i.classList.toggle('veil'); }
  else m.textContent = x.text;
  if (!mine && (x.img || x.st)) { const r = el('button', 'soft small', 'Báo cáo'); r.onclick = () => report(uid, x); m.append(r); }
  return m;
}
function shrink(file, done) {
  const i = new Image(), url = URL.createObjectURL(file);
  i.onload = () => {
    const k = Math.min(1, 700 / Math.max(i.width, i.height)), c = document.createElement('canvas');
    c.width = i.width * k; c.height = i.height * k; c.getContext('2d').drawImage(i, 0, 0, c.width, c.height);
    URL.revokeObjectURL(url);
    let data = c.toDataURL('image/jpeg', 0.7);
    if (data.length > 190000) data = c.toDataURL('image/jpeg', 0.4);
    data.length > 190000 ? alert('Ảnh quá lớn, hãy chọn ảnh khác.') : done(data);
  };
  i.onerror = () => alert('Không đọc được ảnh.');
  i.src = url;
}
function chat(uid, other, name) {
  show(`<div class="row"><button id="back" class="soft" aria-label="Quay lại">←</button><h2 class="grow"></h2><button id="ring" class="soft" aria-label="Gọi thoại">📞</button><button id="like" class="soft">Thích</button><button id="bad" class="soft">Chặn</button></div>
  <div class="list"></div><div class="row"><input id="tx" class="grow" maxlength="500" placeholder="Nhắn gì đó"><button id="wave" class="soft" aria-label="Vẫy tay">👋</button><button id="send">Gửi</button></div>`);
  $('#wave').onclick = () => { $('#tx').value = '👋'; $('#send').click(); };
  openWith = other; unread.delete(other);
  $('h2').textContent = name;
  $('h2').onclick = () => userPage(uid, other);
  const log = $('.list'), tx = $('#tx');
  const ref = db.collection('chats/' + [uid, other].sort().join('_') + '/messages');
  const likes = db.collection(`likes/${[uid, other].sort().join('_')}/by`), title = $('h2'), like = $('#like');
  const offLike = likes.onSnapshot(s => {
    if (s.size === 2) title.textContent = name + ' · Bạn bè';
    if (s.docs.some(d => d.id === uid)) { like.textContent = 'Đã thích'; like.disabled = true; }
  }, fail);
  like.onclick = () => likes.doc(uid).set({ on: true }).catch(fail);
  const offMsg = ref.orderBy('at').limitToLast(100).onSnapshot(s => {
    log.replaceChildren(...s.docs.map(d => bubble(uid, d.data())));
    log.scrollTop = log.scrollHeight;
  }, fail);
  stop = () => { offLike(); offMsg(); };
  $('#send').onclick = () => {
    const text = tx.value.trim(); if (!text || repeated(ref.path, text)) return;
    tx.value = '';
    ref.add({ from: uid, text, at: firebase.firestore.FieldValue.serverTimestamp() }).catch(e => { lastSent.delete(ref.path); tx.value = text; fail(e); });
  };
  tx.onkeydown = e => { if (e.key === 'Enter') $('#send').click(); };
  const post = extra => ref.add({ from: uid, at: now(), ...extra }).catch(fail);
  const tools = el('div', 'tools'), tray = el('div', 'tray'), file = el('input', '');
  file.type = 'file'; file.accept = 'image/*'; file.hidden = true; tray.hidden = true;
  file.onchange = async () => {
    const f = file.files[0]; file.value = ''; if (!f) return;
    if ((await likes.get()).size < 2) return alert('Hai người cần cùng bấm Thích mới gửi được ảnh.');
    shrink(f, img => post({ text: '📷 Ảnh', img }));
  };
  Object.keys(STICKERS).forEach(k => { const b = el('button', 'plain'), i = el('img', ''); i.src = stickerSrc(k); i.alt = k; b.append(i); b.onclick = () => { tray.hidden = true; post({ text: '🎀 Nhãn dán', st: k }); }; tray.append(b); });
  tools.append(button('🖼️ Ảnh', () => file.click()), button('🎀 Nhãn dán', () => { tray.hidden = !tray.hidden; }), file);
  log.after(tools, tray);
  $('#back').onclick = () => inbox(uid);
  $('#ring').onclick = async () => {
    if ((await likes.get()).size < 2) return alert('Hai người cần cùng bấm Thích mới gọi được.');
    voiceCall(uid, other, name);
  };
  $('#bad').onclick = async () => {
    if (!confirm('Báo cáo và chặn người này?')) return;
    try {
      await db.doc(`users/${uid}/blocks/${other}`).set({ on: true });
      await db.collection('reports').add({ by: uid, about: other });
      people(uid);
    } catch (e) { fail(e); }
  };
}
// ===== Gọi thoại cho bạn bè =====
let inCall = false, offRing = null;
function callScreen(title) {
  const over = el('div', 'over'), box = el('div', 'box'), status = el('p', 'center', ''), audio = el('audio', '');
  audio.autoplay = true;
  box.append(el('h2', 'center', title), status, audio); over.append(box); document.body.append(over);
  return { over, box, status, audio };
}
async function session(ui, ref, mine) {
  const s = { done: false }, pc = new RTCPeerConnection(ICE);
  let stream, off, timer;
  s.pc = pc;
  s.end = (remove = true) => {
    if (s.done) return;
    s.done = true; inCall = false; clearTimeout(timer); off && off();
    stream?.getTracks().forEach(t => t.stop()); pc.close(); ui.over.remove();
    if (remove) ref.delete().catch(() => {});
  };
  ui.box.append(button('📵 Kết thúc', () => s.end(), 'soft'));
  stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  if (s.done) { stream.getTracks().forEach(t => t.stop()); return s; }
  stream.getTracks().forEach(t => pc.addTrack(t, stream));
  pc.ontrack = e => { ui.audio.srcObject = e.streams[0]; ui.audio.play().catch(() => {}); };
  pc.onconnectionstatechange = () => {
    if (pc.connectionState === 'connected') { clearTimeout(timer); ui.status.textContent = 'Đang nói chuyện'; }
    if (pc.connectionState === 'failed') { s.end(); alert('Không kết nối được. Thử đổi mạng Wi-Fi.'); }
  };
  s.watch = fn => { off = ref.onSnapshot(d => d.exists ? fn(d.data()) : s.end(false), () => s.end(false)); };
  s.timeout = () => { timer = setTimeout(() => s.end(), 40000); };
  return s;
}
async function voiceCall(uid, other, name) {
  if (inCall) return;
  inCall = true;
  const ui = callScreen(name), ref = db.doc('friendCalls/' + other);
  ui.status.textContent = 'Đang gọi…';
  let s;
  try {
    const me_ = (await db.doc('users/' + uid).get()).data();
    s = await session(ui, { delete: () => ref.delete(), onSnapshot: (a, b) => ref.onSnapshot(a, b) });
    if (s.done) return;
    await s.pc.setLocalDescription(await s.pc.createOffer());
    await gathered(s.pc);
    if (s.done) return;
    await ref.set({ from: uid, name: me_.name, offer: s.pc.localDescription.sdp, answer: '', at: now() });
    if (s.done) return ref.delete();
    s.timeout();
    s.watch(d => {
      if (d.from !== uid) return s.end(false);
      if (d.answer && !s.pc.remoteDescription) s.pc.setRemoteDescription({ type: 'answer', sdp: d.answer }).catch(fail);
    });
  } catch (e) { s?.end(false); inCall = false; ui.over.remove(); e.code === 'permission-denied' ? alert('Không gọi được: người kia đang bận hoặc chưa phải bạn bè.') : fail(e); }
}
function incoming(uid, c) {
  inCall = true;
  const ui = callScreen(c.name), ref = db.doc('friendCalls/' + uid);
  ui.status.textContent = 'đang gọi cho bạn…';
  let handled = false;
  const off = ref.onSnapshot(d => { if (!handled && !d.exists) close(); });
  const close = () => { handled = true; off(); inCall = false; ui.over.remove(); };
  const yes = button('📞 Nghe', async () => {
    handled = true; off(); yes.remove(); no.remove();
    ui.status.textContent = 'Đang kết nối…';
    let s;
    try {
      s = await session(ui, ref);
      if (s.done) return;
      s.timeout();
      await s.pc.setRemoteDescription({ type: 'offer', sdp: c.offer });
      await s.pc.setLocalDescription(await s.pc.createAnswer());
      await gathered(s.pc);
      if (s.done) return;
      await ref.update({ answer: s.pc.localDescription.sdp });
      s.watch(() => {});
    } catch (e) { s?.end(); inCall = false; ui.over.remove(); ref.delete().catch(() => {}); fail(e); }
  }, '');
  const no = button('Từ chối', () => { close(); ref.delete().catch(() => {}); }, 'soft');
  ui.box.append(yes, no);
}
function watchCalls(uid) {
  offRing = db.doc('friendCalls/' + uid).onSnapshot(d => {
    const c = d.data();
    if (c && !c.answer && !inCall && c.at && Math.abs(Date.now() - c.at.toMillis()) < 120000) incoming(uid, c);
  }, () => {});
}
// ===== Xử lý báo cáo (quản trị viên) =====
async function reportList(uid) {
  const box = page('Báo cáo', () => settings(uid));
  try {
    const q = await db.collection('reports').limit(30).get();
    if (q.empty) box.textContent = 'Không có báo cáo.';
    q.docs.forEach(d => {
      const r = d.data(), card = el('div', 'item');
      card.append(el('b', '', r.reason || r.about), el('div', '', r.text || ''), el('small', '', 'Người bị báo cáo: ' + r.about));
      if (r.img && isPhoto(r.img)) { const i = el('img', 'review'); i.src = r.img; card.append(i); }
      if (r.post) card.append(button('🗑 Xóa bài này', async () => {
        try { await db.doc('postPhotos/' + r.post).delete(); await db.doc('posts/' + r.post).delete(); await d.ref.delete(); card.remove(); } catch (e) { fail(e); }
      }, 'soft'));
      card.append(button('✓ Đã xử lý', () => d.ref.delete().then(() => card.remove()).catch(fail), 'soft'));
      box.append(card);
    });
  } catch (e) { fail(e); }
}
auth.onAuthStateChanged(async u => {
  if (offRing) { offRing(); offRing = null; }
  if (u) watchCalls(u.uid);
  photos.clear();
  if (!u) { clearInterval(beat); beatFor = ''; stopWatch(); return login(); }
  try { (await db.doc('users/' + u.uid).get()).exists ? match(u.uid) : profile(u.uid); } catch (e) { fail(e); }
});
