firebase.initializeApp(firebaseConfig);
const auth = firebase.auth(), db = firebase.firestore();
const app = document.getElementById('app'), $ = s => app.querySelector(s);
let stop = () => {};
const show = h => { stop(); stop = () => {}; app.innerHTML = h; };
const fail = e => alert(e.message);
const el = (tag, cls, text) => { const e = document.createElement(tag); e.className = cls; if (text) e.textContent = text; return e; };

function nav(uid, active) {
  const n = el('nav', '');
  [['Ghép đôi', match], ['Mọi người', people], ['Tôi', me]].forEach(([t, go]) => {
    const b = el('button', t === active ? '' : 'soft', t);
    b.onclick = () => go(uid); n.append(b);
  });
  app.append(n);
}
async function others(uid) {
  const [u, b] = await Promise.all([db.collection('users').limit(50).get(), db.collection(`users/${uid}/blocks`).get()]);
  const blocked = new Set(b.docs.map(d => d.id));
  return u.docs.filter(d => d.id !== uid && !blocked.has(d.id)).map(d => ({ id: d.id, name: d.data().name }));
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
function match(uid) {
  show(`<h2>Hôm nay trò chuyện nhé</h2><button id="go" class="big">Ghép ngẫu nhiên</button>
  <p>Luôn lịch sự. Bạn có thể báo cáo và chặn bất cứ lúc nào.</p>`);
  nav(uid, 'Ghép đôi');
  $('#go').onclick = async () => {
    try {
      const l = await others(uid);
      if (!l.length) return alert('Chưa có ai để ghép.');
      const p = l[Math.floor(Math.random() * l.length)];
      chat(uid, p.id, p.name);
    } catch (e) { fail(e); }
  };
}
async function people(uid) {
  show(`<h2>Mọi người</h2><div class="list">Đang tải…</div>`);
  nav(uid, 'Mọi người');
  const box = $('.list');
  try {
    const l = await others(uid);
    box.replaceChildren(...l.map(p => {
      const b = el('button', 'soft person');
      b.append(el('span', 'av', Array.from(p.name)[0]), el('span', '', p.name));
      b.onclick = () => chat(uid, p.id, p.name);
      return b;
    }));
    if (!l.length) box.textContent = 'Chưa có ai ở đây.';
  } catch (e) { fail(e); }
}
async function me(uid) {
  show(`<h2>Tôi</h2><p id="nm"></p><p>Quy tắc: tôn trọng nhau, không gửi thông tin riêng tư, chỉ dành cho người từ 18 tuổi.</p><button id="out" class="soft">Đăng xuất</button>`);
  nav(uid, 'Tôi');
  const label = $('#nm');
  $('#out').onclick = () => auth.signOut();
  try { label.textContent = 'Biệt danh: ' + (await db.doc('users/' + uid).get()).data().name; } catch (e) { fail(e); }
}
function chat(uid, other, name) {
  show(`<div class="row"><button id="back" class="soft" aria-label="Quay lại">←</button><h2 class="grow"></h2><button id="bad" class="soft">Chặn</button></div>
  <div class="list"></div><div class="row"><input id="tx" class="grow" maxlength="500" placeholder="Nhắn gì đó"><button id="send">Gửi</button></div>`);
  $('h2').textContent = name;
  const log = $('.list'), tx = $('#tx');
  const ref = db.collection('chats/' + [uid, other].sort().join('_') + '/messages');
  stop = ref.orderBy('at').limitToLast(100).onSnapshot(s => {
    log.replaceChildren(...s.docs.map(d => el('div', 'm' + (d.data().from === uid ? ' me' : ''), d.data().text)));
    log.scrollTop = log.scrollHeight;
  }, fail);
  $('#send').onclick = () => {
    const text = tx.value.trim(); if (!text) return;
    tx.value = '';
    ref.add({ from: uid, text, at: firebase.firestore.FieldValue.serverTimestamp() }).catch(e => { tx.value = text; fail(e); });
  };
  $('#back').onclick = () => people(uid);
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
