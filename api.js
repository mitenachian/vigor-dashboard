/* api.js｜前端資料層＋個人登入：所有跟 Apps Script 的溝通都只經過這個檔案
 * 之後若改用 Supabase 等資料庫，只要改這裡，其他畫面程式不用動。
 */
const API_CONFIG = {
  url: 'https://script.google.com/macros/s/AKfycbyG6L_RPM0U2FK5K6FduUtkuPlwz1e_UmdtsIEjfZsPt-z3m7Fid45fSjjnRfBifX40/exec'   // 不再需要 token，改由每人登入取得通行證
};
window.VIGOR_AUTH = true;                                  // 告訴其他檔案：目前是「個人登入」模式
const LOGIN_NAMES = ['雅', '魚', '櫻', '熙', 'A', '幼', '曾', '海', '君', '瓅', '曼', '玖'];
const SK = 'vigor_session';
const EYE = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/></svg>';
const EYE_OFF = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.94 17.94A10.94 10.94 0 0 1 12 19c-7 0-11-7-11-7a19.8 19.8 0 0 1 5.06-5.94"/><path d="M9.9 4.24A10.9 10.9 0 0 1 12 5c7 0 11 7 11 7a19.7 19.7 0 0 1-3.17 4.19"/><path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>';
const LOGIN_MSG = {
  invalid: '姓名或密碼不正確', locked: '錯誤次數過多，已暫時鎖定，請 10 分鐘後再試',
  too_short: '新密碼至少 12 個字元', same: '新密碼不能和舊密碼相同',
  wait: '申請太頻繁，請 2 分鐘後再試', code_invalid: '驗證碼錯誤或已過期，請重新取得驗證碼',
  unauthorized: '登入已失效，請重新登入', must_change: '請先設定新密碼', no_session: '請先登入',
  network: '連線失敗：連不到伺服器。請確認網路，以及 api.js 裡的 Apps Script 網址是否正確、部署權限是否為「任何人」',
  bad_url: '網站設定檔 api.js 的網址還是預設的假網址，請換成你自己的 Apps Script「網頁應用程式」網址（結尾是 /exec）',
  bad_response: '伺服器回應異常，請稍後再試（若剛更新過 Apps Script，請確認已部署成新版本）',
  timeout: '伺服器回應太慢。如果你剛送出的是改密碼／重設密碼，可能已經成功，請先回到登入畫面用新密碼試試'
};
// 視窗的四種模式：login 登入／change 改密碼（含第一次換臨時密碼）／forgot1 寄驗證碼／forgot2 輸入驗證碼
const MODES = {
  login:   { title: '維格行銷工作台｜登入', msg: '請選擇你的名字並輸入個人密碼。', pw: '密碼', auto: 'current-password', pw2: false, code: false,
             btn: '登入', busy: '登入中', links: [['忘記密碼？', 'forgot1'], ['修改密碼', 'change']] },
  change:  { title: '修改密碼', msg: '請輸入目前的密碼與新密碼。新密碼至少 12 個字元，請勿與其他網站相同。', pw: '目前的密碼', auto: 'current-password', pw2: true, code: false,
             btn: '設定新密碼並進入', busy: '設定中', links: [['← 回到登入', 'login'], ['忘記密碼？', 'forgot1']] },
  forgot1: { title: '忘記密碼', msg: '請選擇你的名字，系統會寄一組 6 位數驗證碼到你登記的信箱；如果管理者還沒登記你的信箱，會改為通知管理者協助重設。', pw: '', auto: '', pw2: false, code: false,
             btn: '寄送驗證碼', busy: '寄送中', links: [['← 回到登入', 'login'], ['我已經有驗證碼', 'forgot2']] },
  forgot2: { title: '輸入驗證碼', msg: '請到信箱收驗證碼（15 分鐘內有效，也請看看垃圾郵件匣），再設定新密碼。', pw: '', auto: '', pw2: true, code: true,
             btn: '重設密碼並進入', busy: '重設中', links: [['← 回到登入', 'login'], ['重新寄送驗證碼', 'forgot1']] }
};

const Api = {
  session() {
    try { const s = JSON.parse(localStorage.getItem(SK)); return s && s.token && s.exp > Date.now() ? s : null; }
    catch (e) { return null; }
  },
  save(token, name, role) {
    try {
      localStorage.setItem(SK, JSON.stringify({ token: token, name: name, role: role || '', exp: Date.now() + 7 * 864e5 - 36e5 }));
      localStorage.setItem('vigor_user', name);            // 讓「我的提醒」等功能知道是誰
      try { sessionStorage.removeItem('vigor_dalert'); } catch (e) {}   // 重新登入 → 待接案提醒可再跳一次
    } catch (e) {}
  },
  role() { const s = Api.session(); return (s && s.role) || ''; },          // 身份別：主管／企劃／設計／客服（沒設定＝空字串）
  async refreshMe() {                                                     // 向伺服器重新確認身份（管理者改了之後，不用重新登入）
    const s = Api.session(); if (!s) return '';
    const r = await Api.post({ action: 'me' });
    const cur = Api.session();
    if (cur && cur.token === s.token) { try { localStorage.setItem(SK, JSON.stringify(Object.assign({}, cur, { role: r.role || '' }))); } catch (e) {} }
    try { window.dispatchEvent(new Event('vigor-role')); } catch (e) {}   // 身份確認完成，讓依身份顯示的功能（例如設計師的待接案提醒）重新判斷
    return r.role || '';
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

  fail(code, reason) { const e = new Error(LOGIN_MSG[code] || code); e.code = code; if (reason) e.reason = reason; return e; },

  async post(body, noAuth) {
    const s = Api.session();
    if (!noAuth && !s) { Api.ensureLogin('login'); throw Api.fail('no_session'); }
    if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec/.test(String(API_CONFIG.url || ''))) throw Api.fail('bad_url');   // 網址格式不對（例如還是預設假網址）就直接說明，不用等連線失敗
    const used = s && s.token;
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctl ? setTimeout(function () { ctl.abort(); }, 90000) : 0;
    let j;
    try {
      // 用 text/plain 可避免 CORS 預檢；不用 no-cors，才讀得到成功／失敗結果
      const res = await fetch(API_CONFIG.url, {
        method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(Object.assign({}, noAuth ? {} : { token: used }, body)),
        signal: ctl ? ctl.signal : undefined
      });
      j = await res.json();
    } catch (err) {
      throw Api.fail(err && err.name === 'AbortError' ? 'timeout' : err instanceof SyntaxError ? 'bad_response' : 'network');
    } finally { clearTimeout(timer); }
    if (!j.ok) {
      if (j.error === 'unauthorized') {
        try { const cur = Api.session(); if (cur && cur.token === used) localStorage.removeItem(SK); } catch (e) {}  // 只清掉「這次失敗的那張」，不誤刪剛登入取得的新通行證
        Api.ensureLogin('login');
      } else if (j.error === 'must_change') {
        Api.ensureLogin('change', { forced: true, name: s && s.name });
      }
      throw Api.fail(j.error || 'API error', j.reason);
    }
    return j;
  },
  // 同一時間（50 毫秒內）的多張表讀取，合併成一個請求（省 Apps Script 執行時間）；只有一張時照舊
  list(table, since) {
    return new Promise(function (resolve, reject) {
      (Api._lq = Api._lq || []).push({ table: table, since: since || '', resolve: resolve, reject: reject });
      if (Api._lt) return;
      Api._lt = setTimeout(function () {
        const q = Api._lq; Api._lq = []; Api._lt = 0;
        if (q.length === 1) {
          Api.post({ action: 'list', table: q[0].table, since: q[0].since }).then(q[0].resolve, q[0].reject);
          return;
        }
        Api.post({ action: 'list_multi', reqs: q.map(function (x) { return { table: x.table, since: x.since }; }) }).then(function (j) {
          q.forEach(function (x, i) {
            const r = (j.results || [])[i];
            if (r && r.data) x.resolve({ ok: true, data: r.data, serverTime: j.serverTime });
            else x.reject(Api.fail((r && r.error) || 'API error'));
          });
        }, function (err) { q.forEach(function (x) { x.reject(err); }); });
      }, 50);
    });
  },
  write(ops) { return Api.post({ action: 'ops', ops: ops }); },

  // ───── 登入視窗 ─────
  loginOpen() { const b = document.getElementById('vgLogin'); return !!b && b.style.display === 'flex'; },

  // 使用者主動開啟／切換（會重設欄位）。相容舊呼叫 showLogin()。
  showLogin(mode, force, opts) {
    if (typeof mode !== 'string' || !MODES[mode]) mode = 'login';
    const bg = document.getElementById('vgLogin') || Api.buildLogin();
    if (bg.style.display === 'flex' && bg.dataset.mode === mode && !force) return;
    Api.setMode(mode, opts, bg);
  },
  // 背景請求（同步、輪詢）要求登入：視窗已經開著就完全不動，絕不能清掉使用者正在輸入的內容或切換畫面
  ensureLogin(mode, opts) { if (Api.loginOpen()) return; Api.setMode(mode || 'login', opts); },
  setMode(mode, opts, bg) {
    bg = bg || document.getElementById('vgLogin') || Api.buildLogin();
    bg.dataset.mode = mode; bg.style.display = 'flex';
    Api.applyMode(bg, opts || {});
  },

  applyMode(bg, opts) {
    const q = function (id) { return bg.querySelector(id); }, mode = bg.dataset.mode, cfg = MODES[mode];
    let title = cfg.title, msg = cfg.msg, pwPh = cfg.pw;
    if (mode === 'change' && opts.forced) {
      title = '請先設定你自己的密碼';
      msg = '第一次登入需要先換掉臨時密碼。新密碼至少 12 個字元，請勿與其他網站相同。';
      pwPh = '目前的臨時密碼';
    }
    q('#vgT').textContent = title; q('#vgM').textContent = msg;
    if (opts.name && LOGIN_NAMES.indexOf(opts.name) >= 0) q('#vgN').value = opts.name;
    q('#vgC').style.display = cfg.code ? '' : 'none'; q('#vgC').value = '';
    q('#vgP').parentNode.style.display = cfg.pw ? '' : 'none';
    q('#vgP').placeholder = pwPh; q('#vgP').autocomplete = cfg.auto || 'off';
    q('#vgP2').parentNode.style.display = cfg.pw2 ? '' : 'none';
    ['#vgP', '#vgP2'].forEach(function (id) {            // 回到「隱藏密碼」
      q(id).value = ''; q(id).type = 'password';
      const eye = q(id).parentNode.querySelector('.vgeye');
      eye.innerHTML = EYE; eye.setAttribute('aria-label', '顯示密碼'); eye.setAttribute('aria-pressed', 'false');
    });
    if (opts.oldPw) q('#vgP').value = opts.oldPw;
    const links = q('#vgL'); links.textContent = '';
    cfg.links.forEach(function (l) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'vgl'; b.textContent = l[0]; b.dataset.go = l[1];
      links.appendChild(b);
    });
    q('#vgE').textContent = opts.error || ''; q('#vgS').textContent = opts.notice || '';
    bg.dataset.busy = '0';
    ['#vgN', '#vgC', '#vgP', '#vgP2', '#vgB'].forEach(function (id) { q(id).disabled = false; });
    q('#vgB').textContent = cfg.btn;
    const target = cfg.code ? '#vgC' : (cfg.pw2 && opts.oldPw) ? '#vgP2' : cfg.pw ? '#vgP' : null;
    if (target) setTimeout(function () { try { q(target).focus(); } catch (e) {} }, 0);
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
        '#vgLogin #vgL{display:flex;justify-content:space-between;gap:8px;margin-top:10px}' +
        '#vgLogin .vgl{border:0;background:none;color:var(--acc,#800020);cursor:pointer;font-size:13px;padding:6px 2px;text-decoration:underline}' +
        '#vgLogin button:disabled,#vgLogin input:disabled,#vgLogin select:disabled{opacity:.65;cursor:not-allowed}' +
        '.vgSpin{display:inline-block;width:14px;height:14px;border:2px solid rgba(255,255,255,.45);border-top-color:#fff;' +
        'border-radius:50%;animation:vgspin .7s linear infinite;vertical-align:-2px;margin-right:6px}' +
        '@keyframes vgspin{to{transform:rotate(360deg)}}';
      document.head.appendChild(st);
    }
    const bg = document.createElement('div');
    bg.id = 'vgLogin';
    bg.style.cssText = 'position:fixed;inset:0;background:rgba(58,31,63,.72);display:none;align-items:center;' +
      'justify-content:center;z-index:1002;padding:16px;overflow:auto';
    bg.innerHTML = '<div style="background:var(--card,#fff);color:var(--ink,#333);border-radius:16px;padding:18px;max-width:380px;width:100%" role="dialog" aria-modal="true">' +
      '<h3 id="vgT" style="margin:0 0 6px;color:var(--acc,#800020);font-size:18px"></h3>' +
      '<div id="vgM" style="font-size:13px;color:var(--mute,#666);margin-bottom:8px"></div>' +
      '<select id="vgN" aria-label="姓名"></select>' +
      '<input id="vgC" type="text" inputmode="numeric" maxlength="6" autocomplete="one-time-code" placeholder="6 位數驗證碼">' +
      '<div class="vgw"><input id="vgP" type="password"><button type="button" class="vgeye"></button></div>' +
      '<div class="vgw"><input id="vgP2" type="password" autocomplete="new-password" placeholder="新密碼（至少 12 個字元）"><button type="button" class="vgeye"></button></div>' +
      '<div id="vgE" role="alert" style="color:#c62828;font-size:13px;min-height:18px;margin:4px 0"></div>' +
      '<div id="vgS" role="status" style="color:var(--mute,#666);font-size:13px;min-height:18px;margin:0 0 6px"></div>' +
      '<button id="vgB" type="button" class="btn-p" style="width:100%;padding:11px;font-size:15px"></button>' +
      '<div id="vgL"></div></div>';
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
    // 下方的切換連結（忘記密碼、修改密碼、回到登入…）：保留已選的姓名
    q('#vgL').addEventListener('click', function (e) {
      const go = e.target && e.target.dataset && e.target.dataset.go;
      if (go && bg.dataset.busy !== '1') Api.setMode(go, { name: q('#vgN').value }, bg);
    });

    const setBusy = function (on) {
      bg.dataset.busy = on ? '1' : '0';
      const cfg = MODES[bg.dataset.mode];
      ['#vgN', '#vgC', '#vgP', '#vgP2', '#vgB'].forEach(function (id) { q(id).disabled = on; });
      q('#vgS').textContent = on ? cfg.busy + '，請稍候…' : '';
      q('#vgB').innerHTML = on ? '<span class="vgSpin"></span>' + cfg.busy + '…' : cfg.btn;
    };
    const err = function (t) { q('#vgE').textContent = t; };
    const submit = async function () {
      if (bg.dataset.busy === '1') return;                               // 防止連點重複送出
      const mode = bg.dataset.mode, name = q('#vgN').value;
      const pw = q('#vgP').value, pw2 = q('#vgP2').value, code = q('#vgC').value.trim();
      err('');
      // 先在前端擋掉明顯的輸入錯誤，省下一次很慢的伺服器往返
      if ((mode === 'login' || mode === 'change') && !pw) return err('請輸入密碼');
      if (mode === 'forgot2' && !/^\d{6}$/.test(code)) return err('請輸入信裡的 6 位數驗證碼');
      if ((mode === 'change' || mode === 'forgot2') && pw2.length < 12) return err(LOGIN_MSG.too_short);
      if (mode === 'change' && pw === pw2) return err(LOGIN_MSG.same);
      setBusy(true);
      let keepBusy = false;
      try {
        if (mode === 'login') {
          const r = await Api.post({ action: 'login', name: name, password: pw }, true);
          if (r.mustChange) { setBusy(false); Api.setMode('change', { forced: true, name: name, oldPw: pw }, bg); return; }
          Api.save(r.token, r.name, r.role);
          keepBusy = true; q('#vgS').textContent = '登入成功，載入中…'; Api.afterLogin();
        } else if (mode === 'change') {
          const r = await Api.post({ action: 'change_password', name: name, oldPassword: pw, newPassword: pw2 }, true);
          Api.save(r.token, r.name, r.role);
          keepBusy = true; q('#vgS').textContent = '設定完成，載入中…'; Api.afterLogin();
        } else if (mode === 'forgot1') {
          await Api.post({ action: 'forgot_request', name: name }, true);
          setBusy(false);
          Api.setMode('forgot2', { name: name, notice: '已送出申請。若你的信箱已登記，驗證碼會在 1～2 分鐘內寄到；若沒有登記信箱，已通知管理者協助重設。' }, bg);
          return;
        } else {
          const r = await Api.post({ action: 'forgot_confirm', name: name, code: code, newPassword: pw2 }, true);
          Api.save(r.token, r.name, r.role);
          keepBusy = true; q('#vgS').textContent = '重設完成，載入中…'; Api.afterLogin();
        }
      } catch (e) {
        let t = LOGIN_MSG[e.code] || ('失敗：' + e.message);
        if (e.code === 'invalid' && mode === 'change') t = '目前的密碼不正確。如果你已經設定過新密碼，請回到登入畫面改用新密碼登入。';
        // 這四個動作不需要通行證；若伺服器仍回 unauthorized，代表 Apps Script 還是舊版
        if (e.code === 'unauthorized') t = '伺服器版本與網站不一致（Apps Script 可能還是舊版），請管理者重新部署新版本' + (e.reason ? '（代碼：' + e.reason + '）' : '');
        err(t);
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
const LABEL_OF = function (r) { r = r || {}; return String(r.topic || r.task || r.title || r.name || r.campaign || r.text || r.id || '').slice(0, 60); };
const META_KEYS = { updated_at: 1, updated_by: 1, deleted_at: 1 };
function createTable(name, opts) {
  opts = opts || {};
  const LS = 'vigor_tbl_' + name, QS = 'vigor_q_' + name;
  const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };

  let items = new Map(load(LS, []).map(r => [r.id, r]));
  const base = new Map();    // 伺服器上「最後確認的樣子」（只存記憶體）。畫面上的資料可能被程式直接改過，所以比對舊值要用這份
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
        const batch = queue.slice(0, 200);                     // 伺服器一次最多收 200 筆
        const j = await Api.write(batch);
        queue = queue.slice(batch.length);
        // 伺服器逐筆回報：某一筆被拒絕（{error}）就丟掉那一筆並通知使用者，不讓它卡住後面的修改
        const bad = [];
        batch.forEach(function (op, i) { const r = ((j && j.results) || [])[i]; if (r && r.error) bad.push({ id: op.data ? op.data.id : op.id, error: String(r.error) }); });
        if (bad.length) { since = ''; persist(); try { window.dispatchEvent(new CustomEvent('vigor-write-error', { detail: { table: name, list: bad } })); } catch (e) {} }
        batch.forEach(function (op, i) {                       // 寫入成功的，更新「伺服器最後確認的樣子」
          const r = (((j && j.results) || [])[i]); if (!op.data || (r && r.conflict)) return;
          if (op.action === 'upsert') base.set(op.data.id, Object.assign({}, base.get(op.data.id), op.data));
        });
        // 伺服器回報「這筆在你編輯的同時被別人改過」→ 你的修改不寫入，改用伺服器上的最新內容，並通知使用者
        const res = (j && j.results) || [], hits = [];
        batch.forEach(function (op, i) {
          const r = res[i];
          if (!r || !r.conflict || !op.data) return;
          const id = op.data.id, mine = items.get(id) || {};
          if (r.deleted || (r.current && r.current.deleted_at)) { items.delete(id); base.delete(id); } else if (r.current) { items.set(id, r.current); base.set(id, Object.assign({}, r.current)); }
          hits.push({ id: id, deleted: !!r.deleted, fields: r.fields || [], by: r.by || '', at: r.at || '', label: LABEL_OF(r.current || mine) });
        });
        persist();
        if (hits.length) {
          emit();
          try { window.dispatchEvent(new CustomEvent('vigor-conflict', { detail: { table: name, list: hits } })); } catch (e) {}
        }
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
      j.data.forEach(r => { if (!pending.has(r.id)) base.set(r.id, Object.assign({}, r)); });
      items.forEach((v, id) => { if (pending.has(id)) next.set(id, v); }); // 保留尚未送出的本機修改
      items = next;
    } else {                                        // 增量
      j.data.forEach(r => {
        if (r.deleted_at) { items.delete(r.id); base.delete(r.id); }
        else if (!pending.has(r.id)) { items.set(r.id, r); base.set(r.id, Object.assign({}, r)); }
      });
    }
    since = new Date(Date.parse(j.serverTime) - 5000).toISOString(); // 保留 5 秒重疊，避免漏資料
    persist(); emit();
    return j;
  }

  function upsert(rec) {
    rec = Object.assign({}, rec);
    rec.id = rec.id || newId();
    const old = base.get(rec.id);                                  // 伺服器最後確認的樣子（不是畫面上的物件：畫面上的可能已被呼叫端直接改過）
    items.set(rec.id, Object.assign({}, items.get(rec.id), rec));
    // 修改既有資料：只送「真的有改的欄位」和「改之前的舊值」，讓伺服器偵測是否有人同時改過；沒有任何欄位變動就不送
    let data = rec, was;
    if (old) {
      data = { id: rec.id }; was = {};
      const str = function (v) { return String(v == null ? '' : v); };
      Object.keys(rec).forEach(function (k) {
        if (k === 'id' || META_KEYS[k] || str(old[k]) === str(rec[k])) return;
        data[k] = rec[k]; was[k] = old[k] === undefined ? '' : old[k];
      });
      if (Object.keys(was).length === 0) { persist(); emit(); return rec.id; }
    }
    queue.push(was ? { table: name, action: 'upsert', data: data, was: was } : { table: name, action: 'upsert', data: data });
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
