/* app-design-image.js
 * 放在 index.html 的 app-sync.js 之後載入。
 * 功能：設計圖任務多一個「圖片網址」欄位（試算表存網址）
 *       → 新增表單可填、修改可改、任務卡片出現「🖼️ 查看圖片」，點了用燈箱顯示圖片
 * 支援一格放多張：網址之間用空格、逗號或換行分隔
 */
(function () {
  'use strict';

  // ───────── 工具 ─────────
  // 文字中的網址變成可點的連結（新視窗開啟）。只認 http/https；其餘一律當純文字，不經過 innerHTML。
  function linkify(box, text) {
    const re = /https?:\/\/[^\s<>"'`，。、；：！？）」』】》]+/gi;
    let last = 0, m;
    text = String(text);
    while ((m = re.exec(text))) {
      let url = m[0];
      const tail = url.match(/[.,;:!?)\]]+$/);                 // 句尾的標點不算網址的一部分
      if (tail) url = url.slice(0, -tail[0].length);
      if (!/^https?:\/\/[^\s\/]+/i.test(url)) continue;
      if (m.index > last) box.appendChild(document.createTextNode(text.slice(last, m.index)));
      const a = document.createElement('a');
      a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.textContent = url;
      a.style.cssText = 'color:var(--acc,#800020);text-decoration:underline;word-break:break-all';
      a.addEventListener('click', function (e) { e.stopPropagation(); });
      box.appendChild(a);
      last = m.index + url.length;
      re.lastIndex = last;
    }
    if (last < text.length) box.appendChild(document.createTextNode(text.slice(last)));
  }

  function parseUrls(s) {
    return String(s || '').split(/[\s,，、]+/).map(function (x) { return x.trim(); })
      .filter(function (x) { return /^https?:\/\//i.test(x); });   // 只接受 http(s)，避免奇怪的連結
  }

  // Google 雲端硬碟的「分享連結」不能直接當圖片顯示，自動轉成可顯示的縮圖網址
  function toImgSrc(u) {
    const m = u.match(/drive\.google\.com\/file\/d\/([\w-]+)/) ||
              u.match(/drive\.google\.com\/(?:open|uc)\?[^#]*\bid=([\w-]+)/);
    return m ? 'https://drive.google.com/thumbnail?id=' + m[1] + '&sz=w1600' : u;
  }

  // ───────── 上線倒數 ─────────
  // 上線時間是自由輸入的文字：認得「12/08 18:00」「2026/12/8」「12/8 下午6點」；認不出來就不顯示倒數
  function parseLaunch(str) {
    const t = String(str || '').normalize('NFKC');
    const m = t.match(/(?:(\d{4})\s*[\/\-.年]\s*)?(\d{1,2})\s*[\/\-.月]\s*(\d{1,2})/);
    if (!m) return null;
    const mo = +m[2], d = +m[3];
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    const now = new Date();
    let y = m[1] ? +m[1] : now.getFullYear();
    // 時間：18:00、18點、下午6點、下午 6:30
    let hh = null, mm = 0;
    const rest = t.slice(m.index + m[0].length);
    const tm = rest.match(/(上午|下午|晚上|中午|早上)?\s*(\d{1,2})\s*(?:[:：]\s*(\d{2})|點|时|時)/);
    if (tm) {
      hh = +tm[2]; mm = tm[3] ? +tm[3] : 0;
      if (/下午|晚上/.test(tm[1] || '') && hh < 12) hh += 12;
      if (/中午/.test(tm[1] || '') && hh < 11) hh += 12;
      if (hh > 23 || mm > 59) hh = null;
    }
    let target = new Date(y, mo - 1, d, hh == null ? 12 : hh, hh == null ? 0 : mm);
    if (!m[1] && (target - now) / 864e5 < -180) target = new Date(y + 1, mo - 1, d, hh == null ? 12 : hh, hh == null ? 0 : mm);   // 例如 12 月看到「1/5」＝明年
    return { ts: target.getTime(), timed: hh != null };
  }
  function countdown(info) {
    const now = new Date(), dayMs = 864e5;
    if (!info.timed) {                                         // 只寫日期：以「天」計
      const a = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12).getTime();
      const b = new Date(info.ts); const bb = new Date(b.getFullYear(), b.getMonth(), b.getDate(), 12).getTime();
      const n = Math.round((bb - a) / dayMs);
      if (n < 0) return { t: '⏳ 已逾期 ' + (-n) + ' 天', c: 'over' };
      if (n === 0) return { t: '⏳ 今天上線', c: 'soon' };
      if (n === 1) return { t: '⏳ 明天上線', c: 'soon' };
      return { t: '⏳ 還有 ' + n + ' 天', c: n <= 3 ? 'soon' : '' };
    }
    const diff = info.ts - now.getTime(), ab = Math.abs(diff);
    const days = Math.floor(ab / dayMs), hrs = Math.floor((ab % dayMs) / 36e5), mins = Math.floor((ab % 36e5) / 6e4);
    const txt = days ? days + ' 天 ' + hrs + ' 小時' : hrs ? hrs + ' 小時 ' + mins + ' 分' : Math.max(mins, 1) + ' 分鐘';
    if (diff < 0) return { t: '⏳ 已逾時 ' + txt, c: 'over' };
    return { t: '⏳ 還有 ' + txt, c: diff < dayMs ? 'soon' : '' };
  }
  function refreshCountdowns() {                               // 每分鐘更新畫面上已存在的倒數
    document.querySelectorAll('.des-cd[data-ts]').forEach(function (el) {
      const r = countdown({ ts: +el.dataset.ts, timed: el.dataset.timed === '1' });
      el.textContent = r.t; el.className = 'des-cd' + (r.c ? ' ' + r.c : '');
    });
  }
  setInterval(refreshCountdowns, 60000);

  // ───────── 燈箱 ─────────
  let LB = null;
  function ensureLightbox() {
    if (LB) return LB;
    const bg = document.createElement('div');
    bg.style.cssText = 'position:fixed;inset:0;background:rgba(58,31,63,.78);display:none;' +
      'align-items:center;justify-content:center;z-index:1000;padding:12px';

    const box = document.createElement('div');
    box.style.cssText = 'background:var(--card);border-radius:14px;padding:10px;max-width:96vw;' +
      'max-height:94vh;display:flex;flex-direction:column;gap:8px;align-items:center;overflow:auto';

    const img = document.createElement('img');
    img.alt = '設計圖';
    img.style.cssText = 'max-width:100%;max-height:74vh;object-fit:contain;border-radius:8px';

    const err = document.createElement('div');
    err.style.cssText = 'display:none;max-width:420px;font-size:13px;color:var(--mute);padding:16px;text-align:center';
    err.textContent = '圖片無法顯示。若是 Google 雲端硬碟，請確認檔案共用設定為「知道連結的任何人都能檢視」；也可以點「新分頁開啟」直接查看。';

    const bar = document.createElement('div');
    bar.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;align-items:center;justify-content:center';

    function mkBtn(text) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'btn-s'; b.textContent = text;
      return b;
    }
    const prev = mkBtn('‹ 上一張');
    const pos = document.createElement('small');
    const next = mkBtn('下一張 ›');
    const open = document.createElement('a');
    open.className = 'btn-s'; open.target = '_blank'; open.rel = 'noopener noreferrer';
    open.textContent = '↗ 新分頁開啟';
    const close = mkBtn('✕ 關閉');
    bar.append(prev, pos, next, open, close);
    box.append(img, err, bar);
    bg.appendChild(box);
    document.body.appendChild(bg);

    LB = { bg: bg, img: img, err: err, prev: prev, next: next, pos: pos, open: open, urls: [], i: 0 };

    img.onload = function () { err.style.display = 'none'; img.style.display = ''; };
    img.onerror = function () { img.style.display = 'none'; err.style.display = 'block'; };
    prev.onclick = function () { show(LB.i - 1); };
    next.onclick = function () { show(LB.i + 1); };
    close.onclick = hide;
    bg.onclick = function (e) { if (e.target === bg) hide(); };
    document.addEventListener('keydown', function (e) {
      if (bg.style.display === 'none') return;
      if (e.key === 'Escape') hide();
      else if (e.key === 'ArrowLeft') show(LB.i - 1);
      else if (e.key === 'ArrowRight') show(LB.i + 1);
    });
    return LB;
  }

  function show(i) {
    const L = LB, n = L.urls.length;
    L.i = (i + n) % n;
    const u = L.urls[L.i];
    L.err.style.display = 'none';
    L.img.style.display = '';
    L.img.src = toImgSrc(u);
    L.open.href = u;
    L.pos.textContent = n > 1 ? (L.i + 1) + ' / ' + n : '';
    L.prev.style.display = L.next.style.display = n > 1 ? '' : 'none';
  }
  function hide() { LB.bg.style.display = 'none'; LB.img.removeAttribute('src'); }
  function openLightbox(urls, i) {
    ensureLightbox();
    LB.urls = urls;
    LB.bg.style.display = 'flex';
    show(i || 0);
  }

  // ───────── 新增表單：圖片文案、圖片網址改成大的多行輸入區 ─────────
  function injectStyle() {
    if (document.getElementById('desAreaStyle')) return;
    const st = document.createElement('style');
    st.id = 'desAreaStyle';
    st.textContent =
      '.des-form textarea,.des-edit-grid textarea{font:inherit;font-size:13px;line-height:1.55;padding:8px 10px;' +
      'border:1px solid var(--lav);border-radius:10px;background:var(--bg);color:var(--ink);width:100%;' +
      'resize:vertical;min-height:84px;display:block}' +
      '.des-form textarea:focus,.des-edit-grid textarea:focus{outline:2px solid var(--acc);outline-offset:1px}' +
      '.des-form textarea.wide,.des-edit-grid textarea.wide{grid-column:1/-1}' +
      '.des-detail{white-space:pre-line}' +                       /* 文案裡的換行在卡片上也照樣顯示 */
      '.des-detail .des-meta{white-space:normal}' +
      '.des-detail .des-block{margin-top:6px}' +
      '.des-detail .des-lab{font-weight:600;color:var(--ink)}' +
      '.des-detail .des-copy{margin-top:3px;padding:8px 10px;background:var(--bg);border:1px solid var(--line);border-radius:8px;' +
      'color:var(--ink);white-space:pre-wrap;overflow-wrap:anywhere}' +
      '.des-detail .des-copy a:hover{opacity:.75}' +
      '.des-cd{display:inline-block;font-size:13px;font-weight:600;padding:2px 8px;border-radius:999px;background:var(--accbg,#EFE8F6);color:var(--acc,#800020)}' +
      '.des-cd.soon{background:#FFF3D6;color:#8a5a00}.des-cd.over{background:#FDE4E4;color:#b3261e}.des-cd.ok{background:#E6F4EA;color:#1e6b34}' +
      '.des-item{border-left:5px solid var(--lav,#B9A6D0)}' +                                /* 左側色條：逾期紅、快到期橘、已完成灰 */
      '.des-item.u-over{border-left-color:#d93025}.des-item.u-soon{border-left-color:#f29900}.des-item.u-done{border-left-color:#b8bcc2}' +
      '.des-meta3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px 14px;margin-top:8px;font-size:13px}' +   /* 指派者／設計師／尺寸：固定三欄對齊 */
      '.des-cell{display:flex;gap:6px;min-width:0;align-items:baseline}.des-cell .k{color:var(--mute);white-space:nowrap}' +
      '.des-cell .v{color:var(--ink);overflow-wrap:anywhere;min-width:0}.des-cell .v.none{color:var(--mute)}' +
      '.des-unassigned{display:inline-block;background:#FFF3D6;color:#8a5a00;border-radius:6px;padding:0 8px;font-weight:700}' +
      '.des-item.col .des-more{display:none}' +                                                /* 收合：不顯示參考風格、圖片文案、圖片 */
      '.des-more{margin-top:2px}' +
      '.des-tag.fin{background:#E6F4EA;color:#1e6b34}' +
      '.vg-lab{margin-top:8px;font-size:13px;font-weight:600;color:var(--ink)}' +
      '.des-accept{background:var(--acc,#800020);color:#fff;border-color:var(--acc,#800020);font-weight:700}.des-accept:hover{filter:brightness(1.15);background:var(--acc,#800020);color:#fff}' +
      '@media (max-width:640px){.des-form textarea,.des-edit-grid textarea{font-size:16px}.des-meta3{grid-template-columns:repeat(2,minmax(0,1fr))}.des-right .des-toggle,.des-right .des-accept{grid-column:1/-1}}';
    document.head.appendChild(st);
  }

  function mkArea(id, placeholder, rows, maxLen) {
    const ta = document.createElement('textarea');
    if (id) ta.id = id;
    ta.className = 'wide';
    ta.rows = rows;
    ta.maxLength = maxLen;
    ta.placeholder = placeholder;
    return ta;
  }

  function injectAddInput() {
    const form = document.getElementById('desAddForm');
    if (!form || document.getElementById('newDesImage')) return;
    injectStyle();

    // 圖片文案：原本的單行 input 換成大的 textarea（維持原本 id，其他程式照常讀取）
    const oldCopy = document.getElementById('newDesCopy');
    const copy = mkArea('newDesCopy', '圖片文案（主標／副標／重點文案，可換行）', 4, 1000);
    if (oldCopy) oldCopy.replaceWith(copy); else form.insertBefore(copy, form.lastElementChild);

    // 圖片網址：緊接在圖片文案下面
    const img = mkArea('newDesImage', '圖片網址（可貼雲端硬碟分享連結；多張請一行放一個網址，或用空格分隔）', 3, 2000);
    copy.insertAdjacentElement('afterend', img);

    // 完成圖：設計完成後貼上的成品圖網址（格式同圖片網址）；放在所有欄位最後、新增按鈕之前
    const fin = mkArea('newDesFinal', '✅ 完成圖網址（設計完成後貼上；多張請一行放一個網址，或用空格分隔）', 3, 2000);
    form.insertBefore(fin, form.lastElementChild);
  }

  window.handleAddDesign = function () {
    const topicEl = document.getElementById('newDesTopic');
    const topicVal = (topicEl.value || '').trim();
    if (!topicVal) { topicEl.focus(); return; }
    const val = function (id) { return (document.getElementById(id).value || '').trim(); };

    const newTask = {
      id: 'des-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
      category: val('newDesCat') || '活動檔期',
      topic: topicVal,
      copy: val('newDesCopy'),
      size: val('newDesSize'),
      style: val('newDesStyle'),
      assigner: val('newDesAssigner'),
      designer: val('newDesDesigner'),
      launchTime: val('newDesLaunch'),
      status: val('newDesStatus') || '待接案',
      imageUrl: val('newDesImage'),
      finalImage: val('newDesFinal')
    };

    DES_TASKS.push(newTask);
    store.set(CACHE_DES_KEY, { tasks: DES_TASKS, savedAt: Date.now() });
    renderDesignTasks();
    pushDesignAdd(newTask);

    topicEl.value = '';
    ['newDesCopy', 'newDesSize', 'newDesStyle', 'newDesLaunch', 'newDesImage', 'newDesFinal'].forEach(function (id) {
      document.getElementById(id).value = '';
    });
    topicEl.focus();
  };

  // 原本的按鈕綁的是舊函式，要重新綁定
  function rebindAdd() {
    document.getElementById('btnAddDesign').onclick = window.handleAddDesign;
    document.getElementById('newDesTopic').onkeydown = function (e) {
      if (e.key === 'Enter' && !e.isComposing) window.handleAddDesign();
    };
    // 多行欄位：Enter 是換行；要送出請按 Ctrl+Enter（Mac 為 ⌘+Enter）
    ['newDesCopy', 'newDesImage', 'newDesFinal'].forEach(function (id) {
      document.getElementById(id).onkeydown = function (e) {
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !e.isComposing) {
          e.preventDefault();
          window.handleAddDesign();
        }
      };
    });
  }


  // ───────── 排序：緊急程度／上線日／最新新增 ─────────
  const VD = window.VigorDes = { mode: 'urgent', order: null, sort: null };
  function urgency(item) {                                     // 0 已逾期 → 1 未到期 → 2 沒有上線時間 → 3 已完成
    if (item.status === '已完成') return { rank: 3, ts: 0 };
    const info = parseLaunch(item.launchTime);
    if (!info) return { rank: 2, ts: 0 };
    return { rank: countdown(info).c === 'over' ? 0 : 1, ts: info.ts };
  }
  VD.sort = function (items) {
    const list = items.map(function (it, i) { return { it: it, i: i, u: urgency(it), p: parseLaunch(it.launchTime) }; });
    list.sort(function (a, b) {
      if (VD.mode === 'new') return b.i - a.i;                                        // 最新新增：新→舊（新增的排在陣列後面）
      if (VD.mode === 'launch') {                                                    // 上線日：近→遠，沒有日期的最後
        const x = a.p ? a.p.ts : Infinity, y = b.p ? b.p.ts : Infinity;
        return x === y ? a.i - b.i : x < y ? -1 : 1;
      }
      return (a.u.rank - b.u.rank) || (a.u.ts - b.u.ts) || (a.i - b.i);             // 緊急程度（預設）
    });
    return list.map(function (x) { return x.it; });
  };

  // ───────── 「🙋 我來接案」確認視窗 ─────────
  const myName = function () { const s = (typeof Api !== 'undefined' && Api.session) ? Api.session() : null; return (s && s.name) || ''; };
  const canAccept = function (item, stVal) {
    return stVal === '待接案' && !(item.designer || '').trim() && !!myName() && !!(window.VigorMe && VigorMe.isRole('Designer'));
  };
  let accBox = null;
  function closeAcc() { if (accBox) { accBox.remove(); accBox = null; } document.body.style.overflow = ''; }
  function askAccept(item) {
    if (accBox) return;
    const el = function (tag, cls, txt) { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
    const bg = el('div', 'modal-bg open'); bg.id = 'desAcceptConfirm';
    bg.setAttribute('role', 'alertdialog'); bg.setAttribute('aria-modal', 'true'); bg.setAttribute('aria-label', '確認接案');
    const m = el('div', 'modal'); m.style.cssText = 'max-width:440px;width:min(94vw,440px)';
    const h = el('b', '', '🙋 確認接下這個設計任務？'); h.style.fontSize = '17px';
    const grid = el('div'); grid.style.cssText = 'display:grid;grid-template-columns:auto 1fr;gap:6px 12px;margin:12px 0;font-size:14px;overflow-wrap:anywhere';
    [['主題', item.topic || '(未填項目主題)'], ['分類', item.category || '活動檔期'], ['上線時間', item.launchTime || '（未填）'], ['接案後', '設計師：' + myName() + '，狀態改為「製作中」']].forEach(function (r) {
      const k = el('span', '', r[0]); k.style.cssText = 'color:var(--mute,#666);white-space:nowrap';
      const v = el('span', '', r[1]); v.style.cssText = 'font-weight:' + (r[0] === '主題' ? '600' : '400');
      grid.append(k, v);
    });
    const msg = el('div', '', ''); msg.style.cssText = 'color:#b3261e;font-size:14px;margin-bottom:8px;display:none';
    const ft = el('div'); ft.style.cssText = 'display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap';
    const cancel = el('button', 'btn-c', '取消'); cancel.type = 'button'; cancel.onclick = closeAcc;
    const ok = el('button', 'btn-p', '確認接案'); ok.type = 'button'; ok.id = 'desAcceptOk';
    ok.onclick = function () {
      const cur = DES_TASKS.find(function (x) { return x.id === item.id; });
      if (!cur) { closeAcc(); renderDesignTasks(); return; }
      if ((cur.designer || '').trim() || (cur.status || '待接案') !== '待接案') {        // 確認的這段時間，別人已經接走了
        msg.textContent = '這個任務剛剛已經被接走了（設計師：' + ((cur.designer || '').trim() || '—') + '）。'; msg.style.display = '';
        ok.style.display = 'none'; cancel.textContent = '關閉'; renderDesignTasks(); return;
      }
      cur.designer = myName(); cur.status = '製作中';
      store.set(CACHE_DES_KEY, { tasks: DES_TASKS, savedAt: Date.now() });
      closeAcc(); renderDesignTasks(); pushDesignEdit(cur);
    };
    ft.append(cancel, ok); m.append(h, grid, msg, ft); bg.appendChild(m);
    bg.addEventListener('mousedown', function (e) { if (e.target === bg) closeAcc(); });
    bg.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.preventDefault(); closeAcc(); } });
    document.body.appendChild(bg); document.body.style.overflow = 'hidden';
    accBox = bg; try { ok.focus(); } catch (e) {}
  }
  const OPEN = new Set();                                      // 目前展開的卡片（重畫後維持）

  // ───────── 任務清單：卡片多一排圖片按鈕、修改模式多一格 ─────────
  window.renderDesignTasks = function () {
    renderDesignStats();
    renderDesignFilters();

    const listEl = document.getElementById('desList');
    const cntEl = document.getElementById('desCnt');
    if (!listEl || !cntEl) return;

    const filtered = VD.sort(DES_TASKS.filter(function (item) {
      const okCat = (activeDesCat === '全部') || ((item.category || '活動檔期') === activeDesCat);
      const okDes = (activeDesDesigner === '全部') || ((item.designer || '').trim() === activeDesDesigner);
      const okSt = (activeDesStatus === '全部') || ((item.status || '待接案') === activeDesStatus);
      return okCat && okDes && okSt;
    }));
    VD.order = filtered.map(function (x) { return x.id; });     // 讓 app-list.js 整理畫面時用同一個順序

    const doneTotal = DES_TASKS.filter(function (x) { return x.status === '已完成'; }).length;
    cntEl.textContent = '顯示 ' + filtered.length + ' 筆｜總完成 ' + doneTotal + ' / ' + DES_TASKS.length;

    listEl.innerHTML = '';
    if (!filtered.length) {
      listEl.innerHTML = '<div class="card"><small>目前沒有符合篩選條件的設計任務，可在下方新增或點選「🔄 同步設計表」。</small></div>';
      return;
    }

    filtered.forEach(function (item) {
      const card = document.createElement('div');
      card.className = 'des-item';
      card.dataset.id = item.id;                                // 圖卡版面（app-design-cards.js）用來對應資料

      // ── 修改模式 ──
      if (editingDesId === item.id) {
        const grid = document.createElement('div');
        grid.className = 'des-edit-grid';

        const selCat = document.createElement('select');
        DES_CATEGORIES.forEach(function (c) {
          const o = document.createElement('option');
          o.value = c; o.textContent = c;
          if (item.category === c) o.selected = true;
          selCat.appendChild(o);
        });
        const mkIn = function (v, ph) {
          const i = document.createElement('input');
          i.type = 'text'; i.value = v || ''; i.placeholder = ph;
          return i;
        };
        const inTopic = mkIn(item.topic, '項目主題');
        const selSt = document.createElement('select');
        DES_STATUSES.forEach(function (s) {
          const o = document.createElement('option');
          o.value = s; o.textContent = s;
          if ((item.status || '待接案') === s) o.selected = true;
          selSt.appendChild(o);
        });
        const inCopy = mkArea(null, '圖片文案（可換行）', 4, 1000);
        inCopy.value = item.copy || '';
        const inSize = mkIn(item.size, '圖片尺寸');
        const inStyle = mkIn(item.style, '參考風格');
        const inAssigner = mkIn(item.assigner, '指派者');
        const inDesigner = mkIn(item.designer, '設計師');
        const inLaunch = mkIn(item.launchTime, '上線時間');
        const inImage = mkArea(null, '圖片網址（多張一行一個，或用空格分隔）', 3, 2000);
        inImage.value = item.imageUrl || '';
        const inFinal = mkArea(null, '✅ 完成圖網址（多張一行一個，或用空格分隔）', 3, 2000);
        inFinal.value = item.finalImage || '';

        const actRow = document.createElement('div');
        actRow.style.cssText = 'display:flex;gap:6px;align-items:center';

        const saveBtn = document.createElement('button');
        saveBtn.type = 'button'; saveBtn.className = 'btn-p'; saveBtn.textContent = '💾 儲存';
        saveBtn.onclick = function () {
          const nextTopic = (inTopic.value || '').trim();
          if (!nextTopic) { inTopic.focus(); return; }
          item.category = selCat.value;
          item.topic = nextTopic;
          item.status = selSt.value;
          item.copy = (inCopy.value || '').trim();
          item.size = (inSize.value || '').trim();
          item.style = (inStyle.value || '').trim();
          item.assigner = (inAssigner.value || '').trim();
          item.designer = (inDesigner.value || '').trim();
          item.launchTime = (inLaunch.value || '').trim();
          item.imageUrl = (inImage.value || '').trim();
          item.finalImage = (inFinal.value || '').trim();
          editingDesId = null;
          store.set(CACHE_DES_KEY, { tasks: DES_TASKS, savedAt: Date.now() });
          renderDesignTasks();
          pushDesignEdit(item);
        };

        const cancelBtn = document.createElement('button');
        cancelBtn.type = 'button'; cancelBtn.className = 'btn-c'; cancelBtn.textContent = '取消';
        cancelBtn.onclick = function () { editingDesId = null; renderDesignTasks(); };

        actRow.append(saveBtn, cancelBtn);
        grid.append(selCat, inTopic, selSt, inCopy, inImage, inSize, inStyle, inAssigner, inDesigner, inLaunch, inFinal, actRow);   // 完成圖放最後、儲存按鈕之前
        card.appendChild(grid);
        listEl.appendChild(card);
        setTimeout(function () { inTopic.focus(); }, 0);
        return;
      }

      // ── 一般顯示 ──
      const stVal = DES_STATUSES.includes(item.status) ? item.status : '待接案';
      const info = item.launchTime ? parseLaunch(item.launchTime) : null;
      const cdr = info && stVal !== '已完成' ? countdown(info) : null;
      if (stVal === '已完成') card.classList.add('u-done');
      else if (cdr && cdr.c === 'over') card.classList.add('u-over');
      else if (cdr && cdr.c === 'soon') card.classList.add('u-soon');

      const top = document.createElement('div');
      top.className = 'des-top';

      const left = document.createElement('div');
      const title = document.createElement('div');
      title.className = 'des-title';
      title.textContent = item.topic || '(未填項目主題)';

      const badges = document.createElement('div');
      badges.className = 'des-badges';
      const catTag = document.createElement('span');
      catTag.className = 'des-tag';
      catTag.textContent = item.category || '活動檔期';
      const stTag = document.createElement('span');
      stTag.className = 'st-badge st-' + stVal;
      stTag.textContent = stVal;
      badges.append(catTag, stTag);
      if (parseUrls(item.finalImage).length) {                  // 收合時也看得到「已經有完成圖」
        const fTag = document.createElement('span'); fTag.className = 'des-tag fin'; fTag.textContent = '🖼️ 有完成圖'; badges.appendChild(fTag);
      }
      if (item.launchTime) {
        const tTag = document.createElement('span');
        tTag.className = 'due-pill';
        tTag.textContent = '上線：' + item.launchTime;
        badges.appendChild(tTag);
        if (stVal === '已完成') {
          const cd = document.createElement('span'); cd.className = 'des-cd ok'; cd.textContent = '✅ 已完成';
          badges.appendChild(cd);
        } else if (info) {
          const cd = document.createElement('span');
          cd.className = 'des-cd' + (cdr.c ? ' ' + cdr.c : ''); cd.textContent = cdr.t;
          cd.dataset.ts = String(info.ts); cd.dataset.timed = info.timed ? '1' : '0';
          cd.title = '依「上線時間」計算的倒數';
          badges.appendChild(cd);
        }
      }
      left.append(title, badges);

      const right = document.createElement('div');
      right.className = 'des-right';

      if (canAccept(item, stVal)) {                              // 設計師：待接案且還沒指定設計師 → 一鍵接案（會先確認）
        const acc = document.createElement('button');
        acc.type = 'button'; acc.className = 'btn-s des-accept'; acc.textContent = '🙋 我來接案';
        acc.onclick = function () { askAccept(item); };
        right.appendChild(acc);
      }

      const quickSt = document.createElement('select');
      DES_STATUSES.forEach(function (s) {
        const o = document.createElement('option');
        o.value = s; o.textContent = s;
        if (stVal === s) o.selected = true;
        quickSt.appendChild(o);
      });
      quickSt.onchange = function () {
        item.status = quickSt.value;
        store.set(CACHE_DES_KEY, { tasks: DES_TASKS, savedAt: Date.now() });
        renderDesignTasks();
        pushDesignEdit(item);
      };

      const edBtn = document.createElement('button');
      edBtn.type = 'button'; edBtn.className = 'btn-ed'; edBtn.textContent = '✏️ 修改';
      edBtn.onclick = function () { editingDesId = item.id; renderDesignTasks(); };

      const rmBtn = document.createElement('button');
      rmBtn.type = 'button'; rmBtn.className = 'btn-rm'; rmBtn.textContent = '🗑️ 刪除';
      rmBtn.onclick = function () {
        const idx = DES_TASKS.findIndex(function (x) { return x.id === item.id; });
        if (idx !== -1) DES_TASKS.splice(idx, 1);
        if (editingDesId === item.id) editingDesId = null;
        store.set(CACHE_DES_KEY, { tasks: DES_TASKS, savedAt: Date.now() });
        renderDesignTasks();
        pushDesignDelete(item.id);
      };

      right.append(quickSt, edBtn, rmBtn);
      top.append(left, right);
      card.appendChild(top);

      // 指派者／設計師／尺寸：固定三欄，每張卡片都對齊；設計師沒填顯示「未指派」
      const meta3 = document.createElement('div'); meta3.className = 'des-meta3';
      const cell = function (label, text, node) {
        const c = document.createElement('div'); c.className = 'des-cell';
        const k = document.createElement('span'); k.className = 'k'; k.textContent = label + '：';
        const v = document.createElement('span'); v.className = 'v';
        if (node) v.appendChild(node); else if (text) v.textContent = text; else { v.textContent = '—'; v.classList.add('none'); }
        c.append(k, v); meta3.appendChild(c);
      };
      cell('指派者', (item.assigner || '').trim());
      let desNode = null;
      if (!(item.designer || '').trim() && stVal !== '已完成') { desNode = document.createElement('span'); desNode.className = 'des-unassigned'; desNode.textContent = '未指派'; }
      cell('設計師', (item.designer || '').trim(), desNode);
      cell('尺寸', (item.size || '').trim());
      card.appendChild(meta3);

      // 其餘細節放進 .des-more：參考風格、圖片文案、圖片。預設收合，按「詳細」才展開
      const more = document.createElement('div'); more.className = 'des-more';
      const detail = document.createElement('div');
      detail.className = 'des-detail';
      if (item.style) {                                         // 參考風格：放在圖片文案之前
        const l = document.createElement('div'); l.className = 'des-block des-meta';
        const lab = document.createElement('span'); lab.className = 'des-lab'; lab.textContent = '參考風格：';
        l.append(lab, document.createTextNode(item.style)); detail.appendChild(l);
      }
      if (item.copy) {                                          // 圖片文案：自己一塊，多行顯示
        const blk = document.createElement('div'); blk.className = 'des-block';
        const lab = document.createElement('div'); lab.className = 'des-lab'; lab.textContent = '圖片文案';
        const body = document.createElement('div'); body.className = 'des-copy'; linkify(body, item.copy);
        blk.append(lab, body); detail.appendChild(blk);
      }
      if (detail.childNodes.length) more.appendChild(detail);

      // 圖片按鈕列：參考圖片、完成圖各一排
      const btnRow = function (list, one, many) {
        if (!list.length) return;
        const row = document.createElement('div');
        row.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;margin-top:8px';
        list.forEach(function (u, i) {
          const b = document.createElement('button');
          b.type = 'button'; b.className = 'btn-s';
          b.textContent = list.length > 1 ? many + (i + 1) : one;
          b.onclick = function () { openLightbox(list, i); };
          row.appendChild(b);
        });
        more.appendChild(row);
      };
      btnRow(parseUrls(item.imageUrl), '🖼️ 查看圖片', '🖼️ 圖片 ');
      btnRow(parseUrls(item.finalImage), '✅ 查看完成圖', '✅ 完成圖 ');

      if (more.childNodes.length) {
        card.appendChild(more);
        const open = OPEN.has(item.id);
        card.classList.toggle('col', !open);
        const tg = document.createElement('button');
        tg.type = 'button'; tg.className = 'btn-s des-toggle';
        const label = function (o) { tg.textContent = o ? '▴ 收合' : '▾ 詳細'; tg.setAttribute('aria-expanded', String(o)); };
        label(open);
        tg.onclick = function () {
          const o = card.classList.contains('col');                 // 目前收合 → 要展開
          card.classList.toggle('col', !o);
          if (o) OPEN.add(item.id); else OPEN.delete(item.id);
          label(o);
        };
        right.insertBefore(tg, right.firstChild);
      }

      listEl.appendChild(card);
    });
  };

  window.VigorImg = { open: openLightbox, src: toImgSrc, parse: parseUrls };   // 給 app-list.js 的縮圖使用

  // ───────── 啟動 ─────────
  injectStyle();
  injectAddInput();
  rebindAdd();
  renderDesignTasks();
})();
