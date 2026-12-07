/* api.js｜前端資料層＋個人登入：所有跟 Apps Script 的溝通都只經過這個檔案
 * 之後若改用 Supabase 等資料庫，只要改這裡，其他畫面程式不用動。
 */
const API_CONFIG = {
  url: 'https://script.google.com/macros/s/AKfycbyG6L_RPM0U2FK5K6FduUtkuPlwz1e_UmdtsIEjfZsPt-z3m7Fid45fSjjnRfBifX40/exec'   // 不再需要 token，改由每人登入取得通行證
};
window.VIGOR_AUTH = true;                                  // 告訴其他檔案：目前是「個人登入」模式
const LOGIN_NAMES = ['雅', '魚', '櫻', '熙', 'A', '幼', '曾', '海', '君', '瓅', '曼'];
const SK = 'vigor_session';
const EYE = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/></svg>';
const EYE_OFF = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.94 17.94A10.94 10.94 0 0 1 12 19c-7 0-11-7-11-7a19.8 19.8 0 0 1 5.06-5.94"/><path d="M9.9 4.24A10.9 10.9 0 0 1 12 5c7 0 11 7 11 7a19.7 19.7 0 0 1-3.17 4.19"/><path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>';
const LOGIN_MSG = {
  invalid: '姓名或密碼不正確', locked: '登入錯誤次數過多，請 10 分鐘後再試',
  too_short: '新密碼至少 12 個字元', same: '新密碼不能和舊密碼相同'
};

const Api = {
  session() {
    try { const s = JSON.parse(localStorage.getItem(SK)); return s && s.token && s.exp > Date.now() ? s : null; }
    catch (e) { return null; }
  },
  save(token, name) {
    try {
      localStorage.setItem(SK, JSON.stringify({ token: token, name: name, exp: Date.now() + 7 * 864e5 - 36e5 }));
      localStorage.setItem('vigor_user', name);            // 讓「我的提醒」等功能知道是誰
    } catch (e) {}
  },
  afterLogin() { location.reload(); },
  logout() {
    if (!confirm('要登出嗎？尚未送出的修改會被清除。')) return;
    try {
      Object.keys(localStorage).filter(function (k) { return /^vigor_(tbl|q)_|^vigor_(session|user)$/.test(k); })
        .forEach(function (k) { localStorage.removeItem(k); });
    } catch (e) {}
    location.reload();
  },

  async post(body, noAuth) {
    const s = Api.session();
    if (!noAuth && !s) { Api.showLogin(); throw new Error('請先登入'); }
    // 用 text/plain 可避免 CORS 預檢；不用 no-cors，才讀得到成功／失敗結果
    const res = await fetch(API_CONFIG.url, {
      method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(Object.assign({ token: s && s.token }, body))
    });
    const j = await res.json();
    if (!j.ok) {
      if (j.error === 'unauthorized') { try { localStorage.removeItem(SK); } catch (e) {} Api.showLogin(false, true); }
      else if (j.error === 'must_change') Api.showLogin(true);
      const e = new Error(j.error || 'API error'); e.code = j.error; throw e;
    }
    return j;
  },
  list(table, since) { return Api.post({ action: 'list', table: table, since: since || '' }); },
  write(ops) { return Api.post({ action: 'ops', ops: ops }); },

  // ───── 登入／改密碼視窗 ─────
  pendingChange: false,                  // 已用臨時密碼登入、但還沒改密碼
  loginOpen() { const b = document.getElementById('vgLogin'); return !!b && b.style.display === 'flex'; },

  showLogin(changeMode, force) {
    if (changeMode) Api.pendingChange = true;
    else if (force || !Api.session()) Api.pendingChange = false;
    const mode = Api.pendingChange ? 'change' : 'login';
    const bg = document.getElementById('vgLogin') || Api.buildLogin();
    // 視窗已開、模式沒變：背景同步重複呼叫時，不要清掉使用者正在輸入的內容
    if (bg.style.display === 'flex' && bg.dataset.mode === mode) return;
    bg.dataset.mode = mode;
    bg.style.display = 'flex';
    Api.applyMode(bg);
  },

  applyMode(bg) {
    const q = function (id) { return bg.querySelector(id); }, ch = bg.dataset.mode === 'change';
    q('#vgT').textContent = ch ? '請先設定你自己的密碼' : '維格行銷工作台｜登入';
    q('#vgM').textContent = ch ? '第一次登入需更換臨時密碼，新密碼至少 12 個字元，請勿與其他網站相同。' : '請選擇你的名字並輸入個人密碼。';
    q('#vgN').style.display = ch ? 'none' : '';
    q('#vgP').placeholder = ch ? '目前的臨時密碼' : '密碼';
    q('#vgP').autocomplete = ch ? 'off' : 'current-password';
    q('#vgP2').parentNode.style.display = ch ? '' : 'none';
    ['#vgP', '#vgP2'].forEach(function (id) {            // 回到「隱藏密碼」
      q(id).value = ''; q(id).type = 'password';
      const eye = q(id).parentNode.querySelector('.vgeye');
      eye.innerHTML = EYE; eye.setAttribute('aria-label', '顯示密碼'); eye.setAttribute('aria-pressed', 'false');
    });
    q('#vgE').textContent = ''; q('#vgS').textContent = '';
    bg.dataset.busy = '0';
    ['#vgN', '#vgP', '#vgP2', '#vgB'].forEach(function (id) { q(id).disabled = false; });
    q('#vgB').textContent = ch ? '設定新密碼並進入' : '登入';
  },

  buildLogin() {
    if (!document.getElementById('vgStyle')) {
      const st = document.createElement('style');
      st.id = 'vgStyle';
      st.textContent =
        '#vgLogin select,#vgLogin input{width:100%;padding:10px;font-size:16px;border:1px solid var(--lav,#ccc);border-radius:10px;' +
        'background:var(--bg,#fff);color:var(--ink,#333);margin:4px 0}' +
        '#vgLogin .vgw{position:relative}#vgLogin .vgw input{padding-right:46px}' +
        '#vgLogin .vgeye{position:absolute;right:6px;top:50%;transform:translateY(-50%);border:0;background:none;' +
        'color:var(--mute,#666);cursor:pointer;padding:8px;line-height:0;border-radius:8px}' +
        '#vgLogin .vgeye:hover{background:var(--accbg,#eee)}' +
        '#vgLogin button:disabled,#vgLogin input:disabled,#vgLogin select:disabled{opacity:.65;cursor:not-allowed}' +
        '.vgSpin{display:inline-block;width:14px;height:14px;border:2px solid rgba(255,255,255,.45);border-top-color:#fff;' +
        'border-radius:50%;animation:vgspin .7s linear infinite;vertical-align:-2px;margin-right:6px}' +
        '@keyframes vgspin{to{transform:rotate(360deg)}}';
      document.head.appendChild(st);
    }
    const bg = document.createElement('div');
    bg.id = 'vgLogin';
    bg.style.cssText = 'position:fixed;inset:0;background:rgba(58,31,63,.72);display:none;align-items:center;' +
      'justify-content:center;z-index:1002;padding:16px';
    bg.innerHTML = '<div style="background:var(--card,#fff);color:var(--ink,#333);border-radius:16px;padding:18px;max-width:380px;width:100%" role="dialog" aria-modal="true">' +
      '<h3 id="vgT" style="margin:0 0 6px;color:var(--acc,#800020);font-size:18px"></h3>' +
      '<div id="vgM" style="font-size:13px;color:var(--mute,#666);margin-bottom:8px"></div>' +
      '<select id="vgN"></select>' +
      '<div class="vgw"><input id="vgP" type="password"><button type="button" class="vgeye"></button></div>' +
      '<div class="vgw"><input id="vgP2" type="password" autocomplete="new-password" placeholder="新密碼（至少 12 個字元）"><button type="button" class="vgeye"></button></div>' +
      '<div id="vgE" role="alert" style="color:#c62828;font-size:13px;min-height:18px;margin:4px 0"></div>' +
      '<div id="vgS" role="status" style="color:var(--mute,#666);font-size:13px;min-height:18px;margin:0 0 6px"></div>' +
      '<button id="vgB" type="button" class="btn-p" style="width:100%;padding:11px;font-size:15px"></button></div>';
    document.body.appendChild(bg);

    const q = function (id) { return bg.querySelector(id); };
    LOGIN_NAMES.forEach(function (n) { const o = document.createElement('option'); o.value = o.textContent = n; q('#vgN').appendChild(o); });
    try { const last = localStorage.getItem('vigor_user'); if (last && LOGIN_NAMES.indexOf(last) >= 0) q('#vgN').value = last; } catch (e) {}

    // 眼睛圖示：切換顯示／隱藏字元（不影響已輸入的內容）
    bg.querySelectorAll('.vgeye').forEach(function (btn) {
      btn.onmousedown = function (e) { e.preventDefault(); };            // 不搶走輸入框的游標
      btn.onclick = function () {
        const inp = btn.parentNode.querySelector('input'), show = inp.type === 'password';
        inp.type = show ? 'text' : 'password';
        btn.innerHTML = show ? EYE_OFF : EYE;
        btn.setAttribute('aria-label', show ? '隱藏密碼' : '顯示密碼');
        btn.setAttribute('aria-pressed', String(show));
        inp.focus();
      };
    });

    const setBusy = function (on) {
      bg.dataset.busy = on ? '1' : '0';
      const ch = bg.dataset.mode === 'change';
      ['#vgN', '#vgP', '#vgP2', '#vgB'].forEach(function (id) { q(id).disabled = on; });
      q('#vgS').textContent = on ? (ch ? '設定新密碼中，請稍候…' : '登入中，請稍候…') : '';
      q('#vgB').innerHTML = on ? '<span class="vgSpin"></span>' + (ch ? '設定中…' : '登入中…') : (ch ? '設定新密碼並進入' : '登入');
    };
    const submit = async function () {
      if (bg.dataset.busy === '1') return;                               // 防止連點重複送出
      const mode = bg.dataset.mode;
      q('#vgE').textContent = '';
      setBusy(true);
      let keepBusy = false;
      try {
        if (mode === 'change') {
          const r = await Api.post({ action: 'change_password', oldPassword: q('#vgP').value, newPassword: q('#vgP2').value });
          Api.pendingChange = false; Api.save(r.token, r.name);
          keepBusy = true; q('#vgS').textContent = '設定完成，載入中…'; Api.afterLogin();
        } else {
          const name = q('#vgN').value, pw = q('#vgP').value;
          const r = await Api.post({ action: 'login', name: name, password: pw }, true);
          Api.save(r.token, r.name);
          if (r.mustChange) { setBusy(false); Api.showLogin(true); q('#vgP').value = pw; q('#vgP2').focus(); }
          else { keepBusy = true; q('#vgS').textContent = '登入成功，載入中…'; Api.afterLogin(); }
        }
      } catch (e) {
        q('#vgE').textContent = LOGIN_MSG[e.code] || ('失敗：' + e.message);
      }
      if (!keepBusy) setBusy(false);
    };
    q('#vgB').onclick = submit;
    bg.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.isComposing) submit(); });
    return bg;
  }
};

/**
 * 建立一張資料表的本機倉庫
 *   const Todos = createTable('todos', { onChange: list => {...重畫畫面...} });
 *   Todos.upsert({id, done:true})   // 立即更新畫面（樂觀更新），背景送出
 *   Todos.remove(id)
 *   Todos.sync()                    // 第一次＝全量；之後＝只抓有變動的
 *   Todos.all()  Todos.get(id)  Todos.pending()
 * 離線或送出失敗時，修改會留在佇列，下次 sync 自動補送。
 */
function createTable(name, opts) {
  opts = opts || {};
  const LS = 'vigor_tbl_' + name, QS = 'vigor_q_' + name;
  const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };

  let items = new Map(load(LS, []).map(r => [r.id, r]));
  let queue = load(QS, []);
  let since = '';            // 只存記憶體：每次開頁面先做一次全量，確保和試算表一致
  let flushing = false;

  const all = () => Array.from(items.values());
  const persist = () => { save(LS, all()); save(QS, queue); };
  const emit = () => { if (opts.onChange) opts.onChange(all()); };
  const newId = () => name + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

  async function flush() {
    if (flushing) return;
    flushing = true;
    try {
      while (queue.length) {
        const batch = queue.slice();
        await Api.write(batch);
        queue = queue.slice(batch.length);
        persist();
      }
    } finally { flushing = false; }
  }

  async function sync() {
    try { await flush(); } catch (e) { /* 離線：留在佇列，繼續讀取 */ }
    const pending = new Set(queue.map(o => (o.data ? o.data.id : o.id)));
    const j = await Api.list(name, since);

    if (!since) {                                   // 全量
      const next = new Map();
      j.data.forEach(r => next.set(r.id, r));
      items.forEach((v, id) => { if (pending.has(id)) next.set(id, v); }); // 保留尚未送出的本機修改
      items = next;
    } else {                                        // 增量
      j.data.forEach(r => {
        if (r.deleted_at) items.delete(r.id);
        else if (!pending.has(r.id)) items.set(r.id, r);
      });
    }
    since = new Date(Date.parse(j.serverTime) - 5000).toISOString(); // 保留 5 秒重疊，避免漏資料
    persist(); emit();
    return j;
  }

  function upsert(rec) {
    rec = Object.assign({}, rec);
    rec.id = rec.id || newId();
    items.set(rec.id, Object.assign({}, items.get(rec.id), rec));
    queue.push({ table: name, action: 'upsert', data: rec });
    persist(); emit();
    flush().catch(() => {});
    return rec.id;
  }

  function remove(id) {
    items.delete(id);
    queue.push({ table: name, action: 'delete', id: id });
    persist(); emit();
    flush().catch(() => {});
  }

  return { all, get: id => items.get(id), upsert, remove, sync, pending: () => queue.length };
}

// 分頁可見時才輪詢（預設 60 秒），回到分頁時立即同步一次
function startPolling(tables, ms) {
  const run = () => { if (document.visibilityState === 'visible' && !Api.loginOpen()) tables.forEach(t => t.sync().catch(() => {})); };
  setInterval(run, ms || 60000);
  document.addEventListener('visibilitychange', run);
}
