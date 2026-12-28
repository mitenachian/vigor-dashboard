/* app-list.js — 讓「任務看板」與「設計圖任務」在資料變多時依然好用
 * 放在 index.html 所有 app-*.js 最後面載入。
 *
 * 做法：不改原本的畫面程式。每次 renderTodos／renderDesignTasks 畫完後，再「整理」畫面：
 *   1) 預設只顯示未完成；已完成收進「✅ 已完成（N）」摺疊區
 *   2) 「我的／全部」切換（比對規則同個人化提醒：欄位包含我的名字、all＝每個人）
 *   3) 搜尋框（即時）；待辦另有「顯示」選單；設計任務沿用原本的狀態篩選
 *   4) 清單分批顯示（待辦 30 筆、設計 20 筆），按「載入更多」再多看
 *   5) 設計任務卡片顯示圖片縮圖（延遲載入），點縮圖開燈箱
 *   6) 設計任務上方的狀態卡片（待接案／製作中／待審核／已完成）可點選，切換下方清單
 *   7) 「➕ 新增設計圖任務指派」改成一顆按鈕，按下去跳出輸入面板（新增成功自動關閉）
 * 任何一步出錯都只會放棄整理、不影響原本清單。
 */
(function () {
  'use strict';

  const PAGE = { todo: 30, des: 20 };
  const LS = { todo: 'vigor_list_todo', des: 'vigor_list_des' };

  const $ = function (id) { return document.getElementById(id); };
  const norm = function (s) { return String(s == null ? '' : s).normalize('NFKC').toLowerCase(); };
  const hasMe = function () { return !!(window.VigorMe && window.VigorMe.has()); };
  const isMine = function (f) { return hasMe() && window.VigorMe.isMine(f); };

  // ───────── 狀態（搜尋字、我的/全部、顯示模式、已顯示幾筆、摺疊區是否展開）─────────
  function loadPref(kind) {
    try { const v = JSON.parse(localStorage.getItem(LS[kind])); if (v) return v; } catch (e) {}
    return {};
  }
  // 排序偏好：沒有 sortV 標記的是舊版自動存下的預設值（緊急程度），不算使用者的選擇 → 改成預設「最新新增」；之後使用者自己選的才會記住
  const S = {};
  ['todo', 'des'].forEach(function (k) {
    const p = loadPref(k);
    S[k] = { q: '', mine: p.mine || '', mode: p.mode || 'open', sort: (p.sortV === 2 && p.sort) ? p.sort : 'new', nA: PAGE[k], nD: PAGE[k], doneOpen: false, bar: null };
  });
  function savePref(kind) {
    try { localStorage.setItem(LS[kind], JSON.stringify({ mine: S[kind].mine, mode: S[kind].mode, sort: S[kind].sort, sortV: 2 })); } catch (e) {}
  }
  if (window.VigorDes && S.des.sort) window.VigorDes.mode = S.des.sort;        // 設計任務的排序偏好
  // 沒選過：有登入身分 → 預設「我的」；否則「全部」
  const mineOn = function (kind) { return hasMe() && (S[kind].mine ? S[kind].mine === 'mine' : true); };

  // ───────── 樣式 ─────────
  if (!$('vgListStyle')) {
    const st = document.createElement('style'); st.id = 'vgListStyle';
    st.textContent =
      '.lsbar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:8px 0}' +
      '.lsbar input[type=search]{flex:1 1 180px;min-width:0;padding:9px 10px;font-size:15px;border:1px solid var(--lav,#ccc);border-radius:10px;background:var(--card,#fff);color:var(--ink,#333)}' +
      '.lsbar select{padding:9px;font-size:14px;border:1px solid var(--lav,#ccc);border-radius:10px;background:var(--card,#fff);color:var(--ink,#333)}' +
      '.lsbar .lsinfo{flex:1 1 100%;color:var(--mute,#666)}' +
      '.lsmore{display:block;width:100%;margin:8px 0;padding:10px;border:1px dashed var(--lav,#bbb);border-radius:10px;background:none;color:var(--acc,#800020);cursor:pointer;font-size:14px}' +
      'details.lsdone{margin:10px 0;border:1px solid var(--line,#eee);border-radius:12px;padding:6px 10px}' +
      'details.lsdone>summary{cursor:pointer;font-weight:600;color:var(--mute,#666);padding:4px 0}' +
      '.lsempty{padding:12px;color:var(--mute,#666);font-size:14px}' +
      '.des-kpi.vgk{cursor:pointer;user-select:none;transition:border-color .15s,background .15s}' +
      '.des-kpi.vgk:hover{border-color:var(--lav,#B9A6D0)}' +
      '.des-kpi.vgk:focus-visible{outline:2px solid var(--acc,#800020);outline-offset:2px}' +
      '.des-kpi.vgadd{background:var(--acc,#800020);border-color:var(--acc,#800020);color:#fff;display:flex;align-items:center;justify-content:center;text-align:center;font-weight:700;font-size:15px}' +
      '.des-kpi.vgk.vgadd:hover{background:var(--acc,#800020);border-color:var(--acc,#800020);filter:brightness(1.18)}' +
      '.des-kpi.vgk.on{border-color:var(--acc,#800020);background:var(--accbg,#EFE8F6)}' +
      '.vg-thumbs{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}' +
      '.vg-thumbs img{width:76px;height:76px;object-fit:cover;border-radius:8px;border:1px solid var(--line,#ddd);cursor:zoom-in;background:var(--accbg,#f3eef7)}';
    document.head.appendChild(st);
  }

  // ───────── 工具列（只建一次，放在清單上方；輸入搜尋時不會被重畫打斷）─────────
  function opt(sel, v, t) { const o = document.createElement('option'); o.value = v; o.textContent = t; sel.appendChild(o); }
  function ensureBar(kind, listEl) {
    const st = S[kind];
    if (st.bar && st.bar.isConnected) return st.bar;
    const bar = document.createElement('div'); bar.className = 'lsbar';
    const q = document.createElement('input'); q.type = 'search'; q.placeholder = kind === 'todo' ? '🔍 搜尋待辦（內容、分類、負責人）' : '🔍 搜尋設計任務（主題、文案、設計師…）';
    q.setAttribute('aria-label', '搜尋'); q.value = st.q;
    let t = 0;
    q.oninput = function () { clearTimeout(t); t = setTimeout(function () { st.q = q.value; reset(kind); rerender(kind); }, 150); };
    const mine = document.createElement('select'); mine.setAttribute('aria-label', '我的或全部');
    opt(mine, 'mine', '👤 只看我的'); opt(mine, 'all', '👥 全部');
    mine.onchange = function () { st.mine = mine.value; savePref(kind); reset(kind); rerender(kind); };
    bar.append(q, mine);
    if (kind === 'des') {                                        // 排序：緊急程度（預設）／上線日／最新新增
      const so = document.createElement('select'); so.setAttribute('aria-label', '排序'); so.id = 'desSortSel';
      opt(so, 'urgent', '↕ 排序：緊急程度'); opt(so, 'launch', '↕ 排序：上線日（近→遠）'); opt(so, 'new', '↕ 排序：最新新增');
      so.value = st.sort;
      so.onchange = function () { st.sort = so.value; if (window.VigorDes) window.VigorDes.mode = st.sort; savePref(kind); reset(kind); rerender(kind); };
      bar.appendChild(so);
    }
    let mode = null;
    if (kind === 'todo') {
      mode = document.createElement('select'); mode.setAttribute('aria-label', '顯示範圍');
      opt(mode, 'open', '未完成（已完成收合）'); opt(mode, 'done', '只看已完成'); opt(mode, 'all', '全部（不收合）');
      mode.value = st.mode;
      mode.onchange = function () { st.mode = mode.value; savePref(kind); reset(kind); rerender(kind); };
      bar.appendChild(mode);
    }
    const info = document.createElement('small'); info.className = 'lsinfo'; bar.appendChild(info);
    listEl.parentNode.insertBefore(bar, listEl);
    st.bar = bar; st.q_ = q; st.mine_ = mine; st.info_ = info;
    return bar;
  }
  function reset(kind) { S[kind].nA = PAGE[kind]; S[kind].nD = PAGE[kind]; }
  function rerender(kind) {
    if (kind === 'todo') window.renderTodos(); else window.renderDesignTasks();
  }

  // ───────── 共用：依條件分組、隱藏、分批 ─────────
  // rows[i] 對應 items[i]；cfg: {kind, listEl, rows, items, isDone, mineOf, textOf, keep(item), fold}
  function organize(c) {
    const st = S[c.kind], bar = ensureBar(c.kind, c.listEl);
    st.mine_.style.display = hasMe() ? '' : 'none';
    st.mine_.value = mineOn(c.kind) ? 'mine' : 'all';
    const onlyMine = mineOn(c.kind), q = norm(st.q).trim();

    const act = [], done = [];
    let matched = 0;
    c.rows.forEach(function (row, i) {
      const it = c.items[i], editing = c.keep(it);
      const ok = editing || ((!onlyMine || c.mineOf(it)) && (!q || norm(c.textOf(it)).indexOf(q) >= 0));
      if (!ok) { row.style.display = 'none'; return; }
      matched++;
      const d = c.isDone(it);
      if (c.mode === 'done' && !d && !editing) { row.style.display = 'none'; return; }
      if (c.fold && d && !editing) done.push(row); else act.push(row);
    });

    // 未完成（或不收合時的全部）：只顯示前 nA 筆
    act.forEach(function (row, i) { row.style.display = i < st.nA ? '' : 'none'; if (i < st.nA && c.onShow) c.onShow(row, c.items[c.rows.indexOf(row)]); });
    if (act.length > st.nA) c.listEl.appendChild(moreBtn(act.length - st.nA, function () { st.nA += PAGE[c.kind]; rerender(c.kind); }));
    if (!act.length) {
      const e = document.createElement('div'); e.className = 'lsempty';
      e.textContent = !matched ? '沒有符合條件的項目。'
        : (done.length ? '🎉 目前沒有未完成的項目，已完成的在下方可展開查看。' : '沒有符合條件的項目。');
      c.listEl.appendChild(e);
    }
    // 已完成：收進摺疊區
    if (done.length) {
      const d = document.createElement('details'); d.className = 'lsdone'; d.open = st.doneOpen;
      const sm = document.createElement('summary'); sm.textContent = '✅ 已完成（' + done.length + '）';
      d.appendChild(sm);
      d.addEventListener('toggle', function () { st.doneOpen = d.open; });
      done.forEach(function (row, i) {
        d.appendChild(row); row.style.display = i < st.nD ? '' : 'none';
        if (i < st.nD && c.onShow) c.onShow(row, c.items[c.rows.indexOf(row)]);
      });
      if (done.length > st.nD) d.appendChild(moreBtn(done.length - st.nD, function () { st.nD += PAGE[c.kind]; st.doneOpen = true; rerender(c.kind); }));
      c.listEl.appendChild(d);
    }
    const total = c.items.length;
    st.info_.textContent = '符合 ' + matched + ' 筆（共 ' + total + ' 筆）' +
      (onlyMine ? '｜目前只看我的' : '') + (done.length ? '｜已完成 ' + done.length + ' 筆已收合' : '');
  }
  function moreBtn(n, fn) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'lsmore';
    b.textContent = '載入更多（還有 ' + n + ' 筆）'; b.onclick = fn; return b;
  }

  // ───────── 待辦 ─────────
  function postTodo() {
    const listEl = $('todoList');
    if (!listEl || typeof TODOS === 'undefined' || !Array.isArray(TODOS)) return;
    const cat = typeof activeCat !== 'undefined' ? activeCat : '全部';
    const items = TODOS.filter(function (x) { return cat === '全部' || (x.category || '一般待辦') === cat; });
    const rows = Array.prototype.filter.call(listEl.children, function (el) { return el.classList.contains('todo-row'); });
    if (!TODOS.length) return;
    if (rows.length !== items.length) return;                       // 對不上就不整理，保持原樣
    const st = S.todo, editId = window.__editingTodoId || null;
    organize({
      kind: 'todo', listEl: listEl, rows: rows, items: items, mode: st.mode,
      fold: st.mode === 'open',
      isDone: function (x) { return !!x.done; },
      mineOf: function (x) { return isMine(x.owner); },
      textOf: function (x) { return [x.task, x.category, x.owner, x.due].join(' '); },
      keep: function (x) { return editId && x.id === editId; }
    });
  }

  // ───────── 設計任務 ─────────
  function thumbs(row, item) {
    if (!window.VigorImg || row.querySelector('.vg-thumbs')) return;
    const box = row.querySelector('.des-more') || row;               // 縮圖放在「詳細」裡（收合時不顯示、也不載入）
    const sets = [
      { urls: window.VigorImg.parse(item.imageUrl), label: '參考圖片', btn: '🖼️ 圖片 ', alt: '設計圖縮圖 ' },
      { urls: window.VigorImg.parse(item.finalImage), label: '✅ 完成圖', btn: '✅ 完成圖 ', alt: '完成圖縮圖 ' }
    ].filter(function (s) { return s.urls.length; });
    if (!sets.length) return;
    // 縮圖取代原本的「查看圖片」按鈕列
    Array.prototype.slice.call(box.children).forEach(function (ch) {
      if (ch.querySelector && ch.querySelector('button.btn-s') && !ch.classList.contains('des-top') && !ch.classList.contains('des-detail')) ch.remove();
    });
    sets.forEach(function (set) {
      const urls = set.urls;
      if (sets.length > 1 || set.label !== '參考圖片') { const lab = document.createElement('div'); lab.className = 'vg-lab'; lab.textContent = set.label; box.appendChild(lab); }
      const strip = document.createElement('div'); strip.className = 'vg-thumbs';
      urls.slice(0, 8).forEach(function (u, i) {
        const img = document.createElement('img');
        img.loading = 'lazy'; img.decoding = 'async'; img.alt = set.alt + (i + 1);
        img.referrerPolicy = 'no-referrer';
        img.src = window.VigorImg.src(u).replace('sz=w1600', 'sz=w240');
        img.onclick = function () { window.VigorImg.open(urls, i); };
        img.onerror = function () {                                 // 縮圖載不出來：換成文字按鈕（點了開燈箱，有說明與新分頁開啟）
          const b = document.createElement('button'); b.type = 'button'; b.className = 'btn-s';
          b.textContent = set.btn + (i + 1); b.onclick = function () { window.VigorImg.open(urls, i); };
          img.replaceWith(b);
        };
        strip.appendChild(img);
      });
      if (urls.length > 8) { const m = document.createElement('small'); m.textContent = '… 共 ' + urls.length + ' 張'; strip.appendChild(m); }
      box.appendChild(strip);
    });
  }
  function postDes() {
    const listEl = $('desList');
    if (!listEl || typeof DES_TASKS === 'undefined' || !Array.isArray(DES_TASKS)) return;
    const aCat = typeof activeDesCat !== 'undefined' ? activeDesCat : '全部';
    const aDes = typeof activeDesDesigner !== 'undefined' ? activeDesDesigner : '全部';
    const aSt = typeof activeDesStatus !== 'undefined' ? activeDesStatus : '全部';
    let items = DES_TASKS.filter(function (x) {
      return (aCat === '全部' || (x.category || '活動檔期') === aCat) &&
             (aDes === '全部' || (x.designer || '').trim() === aDes) &&
             (aSt === '全部' || (x.status || '待接案') === aSt);
    });
    const od = window.VigorDes && window.VigorDes.order;                 // 畫面用的排序（依緊急程度等）：這裡用同一個順序對應每張卡片
    if (od && od.length === items.length) {
      const byId = {}; items.forEach(function (x) { byId[x.id] = x; });
      const re = od.map(function (id) { return byId[id]; });
      if (re.every(Boolean)) items = re;
    }
    const rows = Array.prototype.filter.call(listEl.children, function (el) { return el.classList.contains('des-item'); });
    if (!DES_TASKS.length) return;
    if (rows.length !== items.length) return;
    const editId = typeof editingDesId !== 'undefined' ? editingDesId : null;
    organize({
      kind: 'des', listEl: listEl, rows: rows, items: items, mode: 'open',
      fold: aSt === '全部',                                       // 狀態篩選選了某個狀態時，不再另外收合
      isDone: function (x) { return x.status === '已完成'; },
      mineOf: function (x) { return isMine(x.designer) || isMine(x.assigner); },
      textOf: function (x) { return [x.topic, x.copy, x.category, x.designer, x.assigner, x.status, x.style, x.size, x.launchTime].join(' '); },
      keep: function (x) { return editId && x.id === editId; },
      onShow: function (row, item) { if (item && !(typeof editingDesId !== 'undefined' && editingDesId === item.id)) thumbs(row, item); }
    });
  }

  // ───────── 設計任務上方的狀態卡片：點了切換下方清單，再點一次回到全部 ─────────
  function decorateStats() {
    const box = $('desStats');
    if (!box) return;
    const cur = typeof activeDesStatus !== 'undefined' ? activeDesStatus : '全部';
    Array.prototype.forEach.call(box.querySelectorAll('.des-kpi:not(.vgadd)'), function (card) {
      const label = (card.querySelector('span') || {}).textContent || '';
      const target = label === '全部任務' ? '全部' : label;
      const on = target === cur;
      card.classList.add('vgk'); card.classList.toggle('on', on);
      card.setAttribute('role', 'button'); card.setAttribute('tabindex', '0');
      card.setAttribute('aria-pressed', String(on));
      card.title = target === '全部' ? '顯示全部任務' : (on ? '再點一次回到全部' : '只顯示「' + target + '」');
      const go = function () {
        const next = (target !== '全部' && on) ? '全部' : target;       // 再點一次＝取消
        activeDesStatus = next;
        const sel = $('desStatusFilter'); if (sel) sel.value = next;     // 與下方「進度狀態」選單同步
        reset('des');
        window.renderDesignTasks();
      };
      card.onclick = go;
      card.onkeydown = function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } };
    });
    if (addBtn) box.appendChild(addBtn);                       // 「新增」卡片固定排在最後一張
  }

  // ───────── 「➕ 新增設計圖任務指派」：改成一顆按鈕，按下去跳出輸入面板 ─────────
  // 表單本身（所有欄位與 id）原封不動，只是搬進面板，所以原本的新增邏輯完全沿用。
  let addBtn = null;                                           // 「新增」卡片（狀態卡片重畫時會被清掉，要重新放回去）
  function setupAddModal() {
    const form = $('desAddForm');
    if (!form || $('desAddModal')) return;
    const card = form.parentNode, title = card && card.querySelector('b');
    if (!card || !title) return;

    // 長得跟上方狀態卡片一樣（同一個容器、同樣的樣式與響應式排版），當作第六張卡片
    const btn = document.createElement('div');
    btn.id = 'btnOpenDesAdd'; btn.className = 'des-kpi vgk vgadd';
    btn.setAttribute('role', 'button'); btn.setAttribute('tabindex', '0'); btn.title = '新增設計圖任務指派';
    btn.textContent = '＋ 新增指派';
    addBtn = btn;

    const bg = document.createElement('div'); bg.className = 'modal-bg'; bg.id = 'desAddModal';
    bg.setAttribute('role', 'dialog'); bg.setAttribute('aria-modal', 'true'); bg.setAttribute('aria-label', '新增設計圖任務指派');
    const box = document.createElement('div'); box.className = 'modal'; box.style.maxWidth = '640px';
    const hdr = document.createElement('div'); hdr.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px';
    const x = document.createElement('button'); x.type = 'button'; x.className = 'btn-c'; x.textContent = '✕ 關閉'; x.setAttribute('aria-label', '關閉');
    hdr.append(title, x);
    box.append(hdr, form); bg.appendChild(box);
    const stats = $('desStats');
    if (stats) stats.appendChild(btn);
    else { btn.style.marginTop = '12px'; card.parentNode.insertBefore(btn, card); }
    card.remove();                                             // 原本的空卡片
    document.body.appendChild(bg);

    const open = function () {
      bg.classList.add('open'); document.body.style.overflow = 'hidden';
      setTimeout(function () { const t = $('newDesTopic'); if (t) t.focus(); }, 0);
    };
    const close = function () { bg.classList.remove('open'); document.body.style.overflow = ''; try { btn.focus(); } catch (e) {} };
    btn.onclick = open; x.onclick = close;
    btn.onkeydown = function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } };
    bg.addEventListener('mousedown', function (e) { if (e.target === bg) close(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && bg.classList.contains('open')) close(); });

    // 新增成功 → 關閉面板並提示（沿用原本的新增函式，只在成功時多做這件事）
    const orig = window.handleAddDesign;
    if (typeof orig === 'function') {
      window.handleAddDesign = function () {
        const topic = (($('newDesTopic') || {}).value || '').trim();
        const r = orig.apply(this, arguments);
        // 原本的新增函式成功時會清空「項目主題」；主題空白被擋下時不會 → 以此判斷是否新增成功
        if (topic && !(($('newDesTopic') || {}).value || '').trim()) {
          close();
          toast('✅ 已新增「' + topic + '」。若清單沒看到，請檢查篩選條件（例如「只看我的」或狀態篩選）。');
        }
        return r;
      };
      const add = $('btnAddDesign'); if (add) add.onclick = window.handleAddDesign;   // 按鈕原本綁的是舊函式，重新綁定
    }
  }
  function toast(msg) {
    let t = $('vgToast');
    if (!t) {
      t = document.createElement('div'); t.id = 'vgToast'; t.setAttribute('role', 'status');
      t.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);max-width:92vw;background:var(--plum,#3A1F3F);color:#fff;' +
        'padding:10px 16px;border-radius:12px;font-size:14px;z-index:1001;box-shadow:0 8px 24px rgba(0,0,0,.25)';
      document.body.appendChild(t);
    }
    t.textContent = msg; t.style.display = '';
    clearTimeout(t._h); t._h = setTimeout(function () { t.style.display = 'none'; }, 5000);
  }
  try { setupAddModal(); } catch (e) { if (window.console) console.warn('[app-list] 新增面板：', e); }

  // ───────── 包住原本的畫面函式 ─────────
  function wrap(name, post) {
    const orig = window[name];
    if (typeof orig !== 'function') return;
    window[name] = function () {
      const r = orig.apply(this, arguments);
      try { post(); } catch (e) { if (window.console) console.warn('[app-list] 整理失敗，已保留原清單：', e); }
      return r;
    };
  }
  wrap('renderTodos', postTodo);
  wrap('renderDesignTasks', function () { try { decorateStats(); } catch (e) { if (window.console) console.warn('[app-list] 狀態卡片：', e); } postDes(); });

  try { window.renderTodos(); } catch (e) {}
  try { window.renderDesignTasks(); } catch (e) {}
})();
