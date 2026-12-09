/* app-me.js — 個人化提醒
 * 放在 index.html 其他自訂 script（app-sync.js、app-design-image.js）之後載入。
 *
 * 功能
 *  1) 第一次打開：選擇自己是誰（11 位成員），之後記住；右上「👤 名字」可切換
 *  2) 首頁最上方出現「我的提醒」：我的未完成待辦（有沒有期限都提醒；負責人寫 all＝每個人）、
 *     我的未完成設計任務（任何非「已完成」狀態都提醒）、今天／明天輪到我的推播與 PO 文
 *  3) 本週任務看板：我的待辦會有底色，並多一顆「👤 只看我的」
 *  4) 新增設計圖任務的「指派者」預設為目前身分
 *
 * 比對方式：欄位文字「包含」我的名字就算我的。
 *   例：負責人填「小魚」「魚、幼」都算魚的；「怡君」算君的；「A里」算 A 的。
 * 注意：這只是方便使用的個人化，不是登入驗證，任何人都可以選別人的名字。
 */
(function () {
  'use strict';

  // ───────── 設定：成員名單（想增減直接改這裡）─────────
  const NAMES = ['雅', '魚', '櫻', '熙', 'A', '幼', '曾', '海', '君', '瓅', '曼', '玖'];
  const KEY = 'vigor_user';           // 與 api.js 記錄「修改者」共用同一個名字
  const KEY_ONLY = 'vigor_only_mine';

  // ───────── 身分 ─────────
  const norm = function (s) { return String(s == null ? '' : s).normalize('NFKC').toLowerCase(); };
  let ME = '';
  try { ME = localStorage.getItem(KEY) || ''; } catch (e) {}
  if (!window.VIGOR_AUTH && NAMES.indexOf(ME) < 0 && ME !== '訪客') ME = '';   // 舊的自由輸入名字 → 重新選
  let onlyMine = false;
  try { onlyMine = localStorage.getItem(KEY_ONLY) === '1'; } catch (e) {}

  const hasMe = function () { return !!ME && ME !== '訪客'; };

  // 負責人欄位寫這些字，代表「每個人都要處理」
  const EVERYONE = ['all', '全員', '全部', '所有人', '全體'];
  function isEveryone(field) {
    return norm(field).split(/[、,，\/\s]+/).some(function (t) { return EVERYONE.indexOf(t) >= 0; });
  }
  function nameMatch(field) {
    const f = norm(field), n = norm(ME);
    if (/^[a-z0-9]+$/.test(n)) {                       // 英文名字（如 A）：前後不能緊接英文字母，避免誤判 all、Allen
      return new RegExp('(^|[^a-z0-9])' + n + '([^a-z0-9]|$)').test(f);
    }
    return f.includes(n);
  }
  const isMine = function (field) { return hasMe() && (isEveryone(field) || nameMatch(field)); };
  // ───────── 只有特定人看得到的區塊：本月待辦、本月臨時任務、不定期事項、重設本月勾選 ─────────
  const MONTH_VIEWERS = ['君'];                     // 想增加可看的人，寫在這裡，例如 ['君', '雅']
  function applyOwnerOnly() {
    const start = (document.getElementById('mrange') || {}).parentNode;   // 「本月待辦」標題
    const end = document.getElementById('rstHome');                        // 「重設本月勾選」按鈕
    if (!start || !end) return;
    const show = MONTH_VIEWERS.indexOf(ME) >= 0;
    window.__hideMonth = !show;                                            // 給主程式的進度計算使用
    for (let el = start; el; el = el.nextElementSibling) {
      el.style.display = show ? '' : 'none';
      if (el === end) break;
    }
    try { if (typeof mood === 'function') mood(false, true); } catch (e) {}   // 隱藏後重算「花苞→盛開」進度
  }
  window.VigorMe = { has: hasMe, isMine: function (f) { return isMine(f); },
    role: function () { return (typeof Api !== 'undefined' && Api.role) ? Api.role() : ''; },
    isRole: function () { const r = window.VigorMe.role(); return Array.prototype.slice.call(arguments).indexOf(r) >= 0; } };   // 身份別（目前只顯示，尚未限制功能）   // 給 app-list.js 的「我的／全部」使用

  // ───────── 日期工具（期限是自由文字，如 12/10、12/10 18:00、2026/12/10、12月10日）─────────
  function today() {
    const n = new Date();
    return new Date(n.getFullYear(), n.getMonth(), n.getDate(), 12);
  }
  function parseDue(s, base) {
    const m = norm(s).match(/(?:(\d{4})[\/\-.年])?\s*(\d{1,2})[\/\-.月]\s*(\d{1,2})/);
    if (!m) return null;
    const mo = +m[2], d = +m[3];
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    let y = m[1] ? +m[1] : base.getFullYear();
    let dt = new Date(y, mo - 1, d, 12);
    if (!m[1] && (dt - base) / 864e5 < -180) dt = new Date(y + 1, mo - 1, d, 12);  // 例如 12 月看到「1/5」＝明年
    return dt;
  }
  const diffDays = function (dt, base) { return Math.round((dt - base) / 864e5); };
  function badgeOf(diff) {
    return diff < 0 ? '逾期 ' + (-diff) + ' 天' : diff === 0 ? '今天' : diff === 1 ? '明天' : diff + ' 天後';
  }

  // ───────── 畫面小元件 ─────────
  function section(parent, title) {
    const t = document.createElement('div');
    t.style.cssText = 'font-weight:600;font-size:13px;margin:10px 0 2px;color:var(--acc)';
    t.textContent = title;
    parent.appendChild(t);
  }
  function line(parent, icon, text, badge, urgent) {
    const r = document.createElement('div');
    r.style.cssText = 'padding:3px 0;font-size:14px;overflow-wrap:anywhere';
    r.textContent = icon + ' ' + text;
    if (badge) {
      const b = document.createElement('span');
      b.className = 'due-pill';
      b.textContent = badge;
      if (urgent) b.style.cssText = 'background:#fdecea;color:#c62828';
      r.appendChild(b);
    }
    parent.appendChild(r);
  }
  function note(parent, text) {
    const s = document.createElement('small');
    s.style.cssText = 'display:block;padding:2px 0';
    s.textContent = text;
    parent.appendChild(s);
  }

  // ───────── 我的提醒卡片 ─────────
  function refresh() {
    const home = document.getElementById('home');
    if (!home) return;
    let card = document.getElementById('meCard');
    if (!hasMe()) { if (card) card.remove(); return; }
    if (!card) {
      card = document.createElement('div');
      card.id = 'meCard';
      card.className = 'card';
      card.style.cssText = 'border-left:6px solid var(--acc)';
      home.insertBefore(card, home.firstChild);
    }
    card.textContent = '';
    const base = today();

    const head = document.createElement('b');
    card.appendChild(head);
    const body = document.createElement('div');           // 項目多時在卡片內捲動，不會把頁面撐很長
    body.style.cssText = 'max-height:min(60vh,560px);overflow-y:auto;padding-right:4px';
    card.appendChild(body);
    let total = 0;

    const byDue = function (a, b) {                       // 有日期的由近到遠，沒日期的排最後
      if (a.diff === null && b.diff === null) return 0;
      if (a.diff === null) return 1;
      if (b.diff === null) return -1;
      return a.diff - b.diff;
    };

    // 1) 我的待辦：所有「未完成」都提醒，有沒有期限都算；負責人寫 all ＝ 每個人都提醒
    const todos = (typeof TODOS !== 'undefined' && Array.isArray(TODOS) ? TODOS : [])
      .filter(function (x) { return !x.done && isMine(x.owner); })
      .map(function (x) { const dt = parseDue(x.due, base); return { x: x, diff: dt ? diffDays(dt, base) : null }; })
      .sort(byDue);
    if (todos.length) {
      section(body, '✅ 我的待辦（未完成 ' + todos.length + ' 項）');
      todos.forEach(function (o) {
        const icon = o.diff === null ? '⚪' : o.diff < 0 ? '🔴' : o.diff === 0 ? '🟠' : o.diff <= 3 ? '🟡' : '🔵';
        const badge = o.diff !== null ? badgeOf(o.diff) : (o.x.due ? o.x.due : '未設期限');
        line(body, icon,
          (o.x.category ? '[' + o.x.category + '] ' : '') + o.x.task + (isEveryone(o.x.owner) ? '（全員）' : ''),
          badge, o.diff !== null && o.diff <= 0);
      });
      total += todos.length;
    }

    // 2) 我的設計任務：只要「不是已完成」就提醒（不管狀態、不管有沒有上線時間）
    //    我是設計師或指派者都算
    const des = (typeof DES_TASKS !== 'undefined' && Array.isArray(DES_TASKS) ? DES_TASKS : [])
      .filter(function (t) { return t.status !== '已完成' && (isMine(t.designer) || isMine(t.assigner)); })
      .map(function (t) { const dt = parseDue(t.launchTime, base); return { t: t, diff: dt ? diffDays(dt, base) : null }; })
      .sort(byDue);
    if (des.length) {
      section(body, '🎨 設計任務（未完成 ' + des.length + ' 項）');
      des.forEach(function (o) {
        const t = o.t, topic = t.topic || '(未填主題)', st = t.status || '待接案';
        let icon, text;
        if (isMine(t.assigner) && st === '待審核') {
          icon = '👀'; text = '待你審核：' + topic + (t.designer ? '（設計師：' + t.designer + '）' : '');
        } else if (isMine(t.designer)) {
          icon = '🎨'; text = topic + '（' + st + '）';
        } else {
          icon = '📝'; text = '我指派的：' + topic + '（' + st + '）' + (t.designer ? '（設計師：' + t.designer + '）' : '（尚未指派設計師）');
        }
        const badge = o.diff !== null ? '上線 ' + badgeOf(o.diff) : (t.launchTime ? '上線 ' + t.launchTime : '');
        line(body, icon, text, badge, o.diff !== null && o.diff <= 1);
      });
      total += des.length;
    }

    // 3) 今天／明天輪到我的推播與 PO 文
    {
      const cal = [];
      [0, 1].forEach(function (off) {
        const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + off, 12);
        const key = d.getFullYear() + '-' + (d.getMonth() + 1) + '/' + d.getDate();
        const when = off === 0 ? '今天' : '明天';
        if (!window.PushCal) return;                       // 讀 Google 試算表 push_calendar（app-calendar.js）
        window.PushCal.forKey(key).forEach(function (r) {
          if (/已發布|完成/.test(String(r.status || ''))) return;     // 發完的不用再提醒
          if (/line/i.test(String(r.channel || ''))) {
            if (isMine(r.writer)) cal.push([when, '💚', 'LINE 推播文案：' + r.title]);
            if (isMine(r.designer)) cal.push([when, '💚', 'LINE 推播設計：' + r.title]);
          } else {
            if (isMine(r.writer)) cal.push([when, '🟦', (r.channel || 'PO 文') + '：' + r.title]);
            if (isMine(r.designer)) cal.push([when, '🎨', (r.channel || 'PO 文') + ' 設計：' + r.title]);
          }
        });
      });
      if (cal.length) {
        section(body, '📅 今明兩天輪到我');
        cal.forEach(function (c) { line(body, c[1], c[2], c[0], c[0] === '今天'); });
        total += cal.length;
      }
    }

    head.textContent = '👤 ' + ME + ' 的提醒' + (total ? '（共 ' + total + ' 項待處理）' : '');
    if (!total) note(body, '🎉 目前沒有你的待處理事項');
  }

  // ───────── 本週任務看板：我的底色、只看我的 ─────────
  function decorateBoard() {
    const chips = document.getElementById('todoChips');
    const list = document.getElementById('todoList');
    if (!list || !hasMe()) return;
    list.querySelectorAll('.todo-row').forEach(function (row) {
      const sp = row.querySelector('label.t span');
      if (!sp) return;
      const m = sp.textContent.match(/^(?:\[[^\]]*\]\s*)?\(([^)]*)\)/);   // 顯示格式：[分類] (負責人) 內容
      const mine = !!(m && isMine(m[1]));
      if (mine) { row.style.background = 'var(--accbg)'; row.style.borderRadius = '8px'; row.style.paddingLeft = '6px'; }
    });
  }

  // 主程式每次重畫待辦／設計任務後，順便更新個人化內容
  const origTodos = window.renderTodos;
  window.renderTodos = function () { origTodos.apply(this, arguments); decorateBoard(); refresh(); };
  const origDes = window.renderDesignTasks;
  window.renderDesignTasks = function () { origDes.apply(this, arguments); refresh(); };

  // ───────── 選擇身分 ─────────
  // 新增設計任務的「指派者」預設填入目前身分
  // 只在欄位是空的、或還是上一個身分時才自動換，不會蓋掉你手動改的內容
  function fillAssigner(prev) {
    const el = document.getElementById('newDesAssigner');
    if (!el) return;
    const cur = (el.value || '').trim();
    if (hasMe()) { if (!cur || cur === prev) el.value = ME; }
    else if (cur && cur === prev) el.value = '';
  }

  function updateBtn() {
    const btn = document.getElementById('btnOpenSyncCfg');
    if (!btn) return;
    if (window.VIGOR_AUTH) {                     // 個人登入模式：身分就是登入的人
      const rl = (typeof Api !== 'undefined' && Api.role) ? Api.role() : '';
      btn.textContent = hasMe() ? '👤 ' + ME + (rl ? '｜' + rl : '') + '（登出）' : '👤 未登入';
      btn.onclick = function () { if (hasMe()) Api.logout(); else Api.showLogin(); };
      return;
    }
    btn.textContent = hasMe() ? '👤 ' + ME + '（切換）' : '👤 選擇身分';
    btn.onclick = openPicker;
  }

  function choose(n) {
    const prev = ME;
    ME = n;
    try { localStorage.setItem(KEY, n); } catch (e) {}
    const bg = document.getElementById('mePicker');
    if (bg) bg.style.display = 'none';
    updateBtn();
    applyOwnerOnly();
    fillAssigner(prev);
    window.renderTodos();
    refresh();
  }

  function openPicker() {
    let bg = document.getElementById('mePicker');
    if (bg) { bg.style.display = 'flex'; return; }
    bg = document.createElement('div');
    bg.id = 'mePicker';
    bg.style.cssText = 'position:fixed;inset:0;background:rgba(58,31,63,.6);display:flex;' +
      'align-items:center;justify-content:center;z-index:1001;padding:16px';
    const box = document.createElement('div');
    box.style.cssText = 'background:var(--card);border-radius:16px;padding:18px;max-width:420px;width:100%;' +
      'max-height:92vh;overflow:auto';
    const h = document.createElement('h3');
    h.style.cssText = 'margin:0 0 4px;color:var(--acc);font-size:17px';
    h.textContent = '你是誰？';
    const p = document.createElement('p');
    p.className = 'meta';
    p.textContent = '選擇你的名字，就會顯示屬於你的提醒與待辦。之後可從右上角切換。';
    const grid = document.createElement('div');
    grid.style.cssText = 'display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin-top:8px';
    NAMES.forEach(function (n) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn-s';
      b.style.cssText = 'justify-content:center;min-height:44px;font-size:16px';
      b.textContent = n;
      b.onclick = function () { choose(n); };
      grid.appendChild(b);
    });
    const guest = document.createElement('button');
    guest.type = 'button';
    guest.className = 'btn-c';
    guest.style.cssText = 'margin-top:12px;width:100%';
    guest.textContent = '我不是以上成員（訪客，不顯示個人提醒）';
    guest.onclick = function () { choose('訪客'); };
    box.append(h, p, grid, guest);
    bg.appendChild(box);
    bg.onclick = function (e) { if (e.target === bg) bg.style.display = 'none'; };
    document.body.appendChild(bg);
  }

  // ───────── 啟動 ─────────
  updateBtn();
  if (window.VIGOR_AUTH && typeof Api !== 'undefined' && Api.session && Api.session()) {          // 在背景確認最新身份；失敗（離線等）就沿用上次的
    try { Api.refreshMe().then(updateBtn, function () {}); } catch (e) {}
  }
  applyOwnerOnly();
  fillAssigner('');
  if (!ME && !window.VIGOR_AUTH) openPicker();
  window.renderTodos();
  refresh();
})();
