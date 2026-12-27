firebase.initializeApp(firebaseConfig);
const auth = firebase.auth(), db = firebase.firestore();
const app = document.getElementById('app'), $ = s => app.querySelector(s);
let stop = () => {};
const show = h => { stop(); stop = () => {}; app.innerHTML = h; };
const fail = e => alert(e.message);
const el = (tag, cls, text) => { const e = document.createElement(tag); e.className = cls; if (text) e.textContent = text; return e; };

function nav(uid, active) {
  const n = el('nav', '');
  [['Ghép', match, '💞'], ['Phòng', rooms, '🎙️'], ['Bảng tin', feed, '📰'], ['Chat', inbox, '💬'], ['Tôi', me, '👤']].forEach(([t, go, icon]) => {
    const b = el('button', t === active ? 'on' : '');
    b.append(el('span', 'ico', icon), el('span', '', t));
    b.onclick = () => go(uid); n.append(b);
  });
  app.append(n);
}
async function others(uid) {
  const [u, b] = await Promise.all([db.collection('users').limit(50).get(), db.collection(`users/${uid}/blocks`).get()]);
  const blocked = new Set(b.docs.map(d => d.id));
  return u.docs.filter(d => d.id !== uid && !blocked.has(d.id)).map(d => ({ id: d.id, name: d.data().name, color: d.data().color, gender: d.data().gender, age: d.data().age, city: d.data().city }));
}
async function inbox(uid) {
  show(`<h2>Tin nhắn</h2><button id="all" class="soft">Tìm người mới</button><div class="list">Đang tải…</div>`);
  nav(uid, 'Chat');
  $('#all').onclick = () => people(uid);
  const box = $('.list');
  try {
    const rows = await Promise.all((await others(uid)).map(async p => {
      const q = await db.collection('chats/' + [uid, p.id].sort().join('_') + '/messages').orderBy('at').limitToLast(1).get();
      return q.empty ? null : { ...p, m: q.docs[0].data() };
    }));
    const l = rows.filter(Boolean).sort((a, b) => (b.m.at?.toMillis() || 0) - (a.m.at?.toMillis() || 0));
    box.replaceChildren(...l.map(p => {
      const b = el('button', 'soft person'), info = el('span', 'grow');
      info.append(el('div', '', p.name), el('div', 'last', (p.m.from === uid ? 'Bạn: ' : '') + p.m.text));
      b.append(avatar(p), info, el('small', '', p.m.at ? p.m.at.toDate().toLocaleTimeString('vi', { hour: '2-digit', minute: '2-digit' }) : ''));
      b.onclick = () => chat(uid, p.id, p.name);
      return b;
    }));
    if (!l.length) box.textContent = 'Chưa có tin nhắn. Hãy ghép đôi để bắt đầu.';
  } catch (e) { fail(e); }
}
const ANIMALS = ['🐱', '🐼', '🐰', '🐸', '🐬', '🦊', '🐨', '🐯'];
const COLORS = ['#dcd9ff', '#ffd9c2', '#c9e8ff', '#d9f2d0', '#ffc9da'];
function avatar(p) {
  const a = el('span', 'av', ANIMALS[[...(p.id || p.name)].reduce((n, c) => n + c.charCodeAt(0), 0) % ANIMALS.length]);
  if (p.color) a.style.background = p.color;
  return a;
}
const now = () => firebase.firestore.FieldValue.serverTimestamp();
async function report(uid, x) {
  const reason = prompt('Lý do báo cáo và chặn (ví dụ: dưới 18 tuổi, quấy rối):');
  if (!reason) return;
  try {
    await db.collection('reports').add({ by: uid, about: x.from, text: x.text, reason });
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
      const text = tx.value.trim(); if (!text) return;
      tx.value = '';
      ref.add({ from: uid, name, text, at: now() }).catch(e => { tx.value = text; fail(e); });
    };
  } catch (e) { fail(e); }
}
const composer = hint => `<div class="list"></div><div class="row"><input id="tx" class="grow" maxlength="500" placeholder="${hint}"><button id="send">Gửi</button></div>`;
const ROOMS = [['chill', 'Trò chuyện vui', '🎉'], ['music', 'Âm nhạc', '🎵'], ['talk', 'Tâm sự tối nay', '🌙']];
function openRoom(uid, id, title) {
  show(`<div class="row"><button id="back" class="soft" aria-label="Quay lại">←</button><h2>${title}</h2></div>${composer('Nói gì với cả phòng')}`);
  $('#back').onclick = () => rooms(uid);
  board(uid, db.collection(`rooms/${id}/messages`));
}
function rooms(uid) {
  show(`<h2>Phòng chat</h2>`);
  ROOMS.forEach(([id, title, icon]) => {
    const b = el('button', 'room', icon + ' ' + title);
    b.onclick = () => openRoom(uid, id, title);
    app.append(b);
  });
  nav(uid, 'Phòng');
}
function feed(uid) {
  show(`<h2>Bảng tin</h2>${composer('Hôm nay bạn thế nào?')}`);
  nav(uid, 'Bảng tin');
  board(uid, db.collection('posts'), true);
}
function login() {
  show(`<h1>Sóng Âm</h1><p>Gặp người mới qua từng tin nhắn.</p>
  <input id="em" type="email" placeholder="Email"><input id="pw" type="password" placeholder="Mật khẩu (từ 6 ký tự)">
  <button id="in">Đăng nhập</button><button id="up" class="soft">Đăng ký</button><a href="demo.html">Xem bản mô phỏng</a>`);
  $('#in').onclick = () => auth.signInWithEmailAndPassword($('#em').value, $('#pw').value).catch(fail);
  $('#up').onclick = () => auth.createUserWithEmailAndPassword($('#em').value, $('#pw').value).catch(fail);
}
function profile(uid) {
  show(`<h2>Tạo hồ sơ</h2><input id="nm" maxlength="16" placeholder="Biệt danh">
  <label>Ngày sinh (phải đủ 18 tuổi)<input id="dob" type="date"></label><button id="ok">Lưu</button>`);
  $('#ok').onclick = () => {
    const name = $('#nm').value.trim(), dob = new Date($('#dob').value);
    if (!name || isNaN(dob)) return alert('Nhập đủ biệt danh và ngày sinh.');
    const batch = db.batch();
    batch.set(db.doc('private/' + uid), { dob });
    batch.set(db.doc('users/' + uid), { name });
    batch.commit().then(() => match(uid)).catch(() => alert('Không tạo được. Bạn cần đủ 18 tuổi.'));
  };
}
async function match(uid) {
  show(`<div class="brand">Sóng Âm</div><div class="cards">
  <button id="go"><i>💬</i><b>Nhắn tin</b><small>Ghép ngẫu nhiên</small></button>
  <button disabled><i>📞</i><b>Gọi điện</b><small>Sắp có</small></button>
  <button id="room"><i>🎤</i><b>Ghép phòng</b><small>Vào ngẫu nhiên</small></button></div>
  <div class="list">Đang tải…</div><button id="status">+ Trạng thái</button>`);
  nav(uid, 'Ghép');
  $('#status').onclick = () => feed(uid);
  $('#room').onclick = () => openRoom(uid, ...ROOMS[Math.floor(Math.random() * ROOMS.length)]);
  const box = $('.list'), go = $('#go');
  try {
    const l = await others(uid);
    go.onclick = () => {
      if (!l.length) return alert('Chưa có ai để ghép.');
      const p = l[Math.floor(Math.random() * l.length)];
      chat(uid, p.id, p.name);
    };
    box.replaceChildren(...l.map(p => {
      const b = el('button', 'person plain'), info = el('span', 'grow');
      info.append(el('b', '', p.name + (p.age ? `  ${{ Nam: '♂', 'Nữ': '♀' }[p.gender] || ''}${p.age}` : '')), el('div', 'last', p.city || 'Chạm để chào bạn mới'));
      b.append(avatar(p), info);
      b.onclick = () => chat(uid, p.id, p.name);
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
async function me(uid) {
  show(`<h2>Tôi</h2><p id="nm"></p><p>Quy tắc: tôn trọng nhau, không gửi thông tin riêng tư, chỉ dành cho người từ 18 tuổi.</p><select id="gd" aria-label="Giới tính"><option value="">Không nói giới tính</option><option>Nam</option><option>Nữ</option><option>Khác</option></select><input id="ct" maxlength="30" placeholder="Tỉnh/thành (không bắt buộc)"><button id="save">Lưu hồ sơ (hiện cả tuổi)</button><p>Màu avatar</p><div class="row" id="colors"></div><button id="out" class="soft">Đăng xuất</button>`);
  nav(uid, 'Tôi');
  const label = $('#nm');
  $('#save').onclick = async () => {
    const gender = $('#gd').value, city = $('#ct').value.trim();
    try {
      const dob = (await db.doc('private/' + uid).get()).data().dob.toDate();
      const age = Math.floor((Date.now() - dob) / (365.25 * 864e5));
      await db.doc('users/' + uid).update({ gender, city, age });
      alert('Đã lưu.');
    } catch (e) { fail(e); }
  };
  db.doc('users/' + uid).get().then(d => {
    const g = $('#gd'), c = $('#ct');
    if (g) { g.value = d.data().gender || ''; c.value = d.data().city || ''; }
  }).catch(fail);
  COLORS.forEach(c => {
    const b = el('button', 'av');
    b.style.background = c; b.setAttribute('aria-label', 'Chọn màu ' + c);
    b.onclick = () => db.doc('users/' + uid).update({ color: c }).then(() => alert('Đã đổi màu.')).catch(fail);
    $('#colors').append(b);
  });
  $('#out').onclick = () => auth.signOut();
  try { label.textContent = 'Biệt danh: ' + (await db.doc('users/' + uid).get()).data().name; } catch (e) { fail(e); }
}
function chat(uid, other, name) {
  show(`<div class="row"><button id="back" class="soft" aria-label="Quay lại">←</button><h2 class="grow"></h2><button id="like" class="soft">Thích</button><button id="bad" class="soft">Chặn</button></div>
  <div class="list"></div><div class="row"><input id="tx" class="grow" maxlength="500" placeholder="Nhắn gì đó"><button id="send">Gửi</button></div>`);
  $('h2').textContent = name;
  const log = $('.list'), tx = $('#tx');
  const ref = db.collection('chats/' + [uid, other].sort().join('_') + '/messages');
  const likes = db.collection(`likes/${[uid, other].sort().join('_')}/by`), title = $('h2'), like = $('#like');
  const offLike = likes.onSnapshot(s => {
    if (s.size === 2) title.textContent = name + ' · Bạn bè';
    if (s.docs.some(d => d.id === uid)) { like.textContent = 'Đã thích'; like.disabled = true; }
  }, fail);
  like.onclick = () => likes.doc(uid).set({ on: true }).catch(fail);
  const offMsg = ref.orderBy('at').limitToLast(100).onSnapshot(s => {
    log.replaceChildren(...s.docs.map(d => el('div', 'm' + (d.data().from === uid ? ' me' : ''), d.data().text)));
    log.scrollTop = log.scrollHeight;
  }, fail);
  stop = () => { offLike(); offMsg(); };
  $('#send').onclick = () => {
    const text = tx.value.trim(); if (!text) return;
    tx.value = '';
    ref.add({ from: uid, text, at: firebase.firestore.FieldValue.serverTimestamp() }).catch(e => { tx.value = text; fail(e); });
  };
  tx.onkeydown = e => { if (e.key === 'Enter') $('#send').click(); };
  $('#back').onclick = () => inbox(uid);
  $('#bad').onclick = async () => {
    if (!confirm('Báo cáo và chặn người này?')) return;
    try {
      await db.doc(`users/${uid}/blocks/${other}`).set({ on: true });
      await db.collection('reports').add({ by: uid, about: other });
      people(uid);
    } catch (e) { fail(e); }
  };
}
auth.onAuthStateChanged(async u => {
  if (!u) return login();
  try { (await db.doc('users/' + u.uid).get()).exists ? match(u.uid) : profile(u.uid); } catch (e) { fail(e); }
});
