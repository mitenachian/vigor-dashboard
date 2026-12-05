/* app-me.js — 個人化提醒
 * 放在 index.html 其他自訂 script（app-sync.js、app-design-image.js）之後載入。
 *
 * 功能
 *  1) 第一次打開：選擇自己是誰（11 位成員），之後記住；右上「👤 名字」可切換
 *  2) 首頁最上方出現「我的提醒」：我的待辦（逾期/今天/3 天內）、我的設計任務、
 *     今天／明天輪到我的 LINE 推播與 FB／商家 PO 文
 *  3) 本週任務看板：我的待辦會有底色，並多一顆「👤 只看我的」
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
  if (NAMES.indexOf(ME) < 0 && ME !== '訪客') ME = '';   // 舊的自由輸入名字 → 重新選
  let onlyMine = false;
  try { onlyMine = localStorage.getItem(KEY_ONLY) === '1'; } catch (e) {}

  const hasMe = function () { return !!ME && ME !== '訪客'; };
  const isMine = function (field) { return hasMe() && norm(field).includes(norm(ME)); };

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
    let shown = 0;

    const head = document.createElement('b');
    head.textContent = '👤 ' + ME + ' 的提醒';
    card.appendChild(head);

    // 1) 我的待辦
    const todos = (typeof TODOS !== 'undefined' && Array.isArray(TODOS) ? TODOS : [])
      .filter(function (x) { return !x.done && isMine(x.owner); })
      .map(function (x) { const dt = parseDue(x.due, base); return { x: x, diff: dt ? diffDays(dt, base) : null }; });
    if (todos.length) {
      const near = todos.filter(function (o) { return o.diff !== null && o.diff <= 3; })
        .sort(function (a, b) { return a.diff - b.diff; });
      section(card, '✅ 我的待辦（未完成 ' + todos.length + ' 項）');
      near.slice(0, 8).forEach(function (o) {
        line(card, o.diff < 0 ? '🔴' : o.diff === 0 ? '🟠' : '🟡',
          (o.x.category ? '[' + o.x.category + '] ' : '') + o.x.task, badgeOf(o.diff), o.diff <= 0);
        shown++;
      });
      if (near.length > 8) note(card, '…還有 ' + (near.length - 8) + ' 項近期到期');
      const rest = todos.length - near.length;
      if (rest > 0) note(card, '另有 ' + rest + ' 項沒有近期期限或尚未填期限');
      if (!near.length) shown++;
    }

    // 2) 我的設計任務
    const des = (typeof DES_TASKS !== 'undefined' && Array.isArray(DES_TASKS) ? DES_TASKS : []);
    const making = des.filter(function (t) {
      return isMine(t.designer) && (t.status === '待接案' || t.status === '製作中');
    });
    const review = des.filter(function (t) { return isMine(t.assigner) && t.status === '待審核'; });
    if (making.length || review.length) {
      section(card, '🎨 設計任務');
      making.slice(0, 8).forEach(function (t) {
        const dt = parseDue(t.launchTime, base), diff = dt ? diffDays(dt, base) : null;
        line(card, '🎨', (t.topic || '(未填主題)') + '（' + t.status + '）',
          diff !== null ? '上線 ' + badgeOf(diff) : (t.launchTime ? '上線 ' + t.launchTime : ''), diff !== null && diff <= 1);
        shown++;
      });
      review.slice(0, 8).forEach(function (t) {
        line(card, '👀', '待你審核：' + (t.topic || '(未填主題)') + (t.designer ? '（設計師：' + t.designer + '）' : ''), '', false);
        shown++;
      });
    }

    // 3) 今天／明天輪到我的推播與 PO 文
    if (typeof LP !== 'undefined' && typeof PO !== 'undefined') {
      const cal = [];
      [0, 1].forEach(function (off) {
        const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + off, 12);
        const key = d.getFullYear() + '-' + (d.getMonth() + 1) + '/' + d.getDate();
        const when = off === 0 ? '今天' : '明天';
        const lp = LP[key];
        if (lp && isMine(lp.w)) cal.push([when, '📲', 'LINE 推播文案：' + lp.t]);
        if (lp && isMine(lp.d)) cal.push([when, '📲', 'LINE 推播設計：' + lp.t]);
        (PO[key] || []).forEach(function (p) {
          if (isMine(p[1])) cal.push([when, '📣', 'FB／商家 PO 文：' + p[0]]);
        });
      });
      if (cal.length) {
        section(card, '📅 今明兩天輪到我');
        cal.forEach(function (c) { line(card, c[1], c[2], c[0], c[0] === '今天'); shown++; });
      }
    }

    if (!shown) note(card, '🎉 目前沒有你的待處理事項');
  }

  // ───────── 本週任務看板：我的底色、只看我的 ─────────
  function decorateBoard() {
    const chips = document.getElementById('todoChips');
    const list = document.getElementById('todoList');
    if (!list || !hasMe()) return;
    if (chips && typeof TODOS !== 'undefined' && TODOS.length) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip' + (onlyMine ? ' on' : '');
      b.textContent = '👤 只看我的';
      b.onclick = function () {
        onlyMine = !onlyMine;
        try { localStorage.setItem(KEY_ONLY, onlyMine ? '1' : '0'); } catch (e) {}
        window.renderTodos();
      };
      chips.appendChild(b);
    }
    list.querySelectorAll('.todo-row').forEach(function (row) {
      const sp = row.querySelector('label.t span');
      if (!sp) return;
      const m = sp.textContent.match(/^(?:\[[^\]]*\]\s*)?\(([^)]*)\)/);   // 顯示格式：[分類] (負責人) 內容
      const mine = !!(m && isMine(m[1]));
      if (mine) { row.style.background = 'var(--accbg)'; row.style.borderRadius = '8px'; row.style.paddingLeft = '6px'; }
      if (onlyMine && !mine) row.style.display = 'none';
    });
  }

  // 主程式每次重畫待辦／設計任務後，順便更新個人化內容
  const origTodos = window.renderTodos;
  window.renderTodos = function () { origTodos.apply(this, arguments); decorateBoard(); refresh(); };
  const origDes = window.renderDesignTasks;
  window.renderDesignTasks = function () { origDes.apply(this, arguments); refresh(); };

  // ───────── 選擇身分 ─────────
  function updateBtn() {
    const btn = document.getElementById('btnOpenSyncCfg');
    if (!btn) return;
    btn.textContent = hasMe() ? '👤 ' + ME + '（切換）' : '👤 選擇身分';
    btn.onclick = openPicker;
  }

  function choose(n) {
    ME = n;
    try { localStorage.setItem(KEY, n); } catch (e) {}
    const bg = document.getElementById('mePicker');
    if (bg) bg.style.display = 'none';
    updateBtn();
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
  if (!ME) openPicker();
  window.renderTodos();
  refresh();
})();
