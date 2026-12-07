/* app-design-image.js
 * 放在 index.html 的 app-sync.js 之後載入。
 * 功能：設計圖任務多一個「圖片網址」欄位（試算表存網址）
 *       → 新增表單可填、修改可改、任務卡片出現「🖼️ 查看圖片」，點了用燈箱顯示圖片
 * 支援一格放多張：網址之間用空格、逗號或換行分隔
 */
(function () {
  'use strict';

  // ───────── 工具 ─────────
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
      '@media (max-width:640px){.des-form textarea,.des-edit-grid textarea{font-size:16px}}';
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
      imageUrl: val('newDesImage')
    };

    DES_TASKS.push(newTask);
    store.set(CACHE_DES_KEY, { tasks: DES_TASKS, savedAt: Date.now() });
    renderDesignTasks();
    pushDesignAdd(newTask);

    topicEl.value = '';
    ['newDesCopy', 'newDesSize', 'newDesStyle', 'newDesLaunch', 'newDesImage'].forEach(function (id) {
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
    ['newDesCopy', 'newDesImage'].forEach(function (id) {
      document.getElementById(id).onkeydown = function (e) {
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !e.isComposing) {
          e.preventDefault();
          window.handleAddDesign();
        }
      };
    });
  }

  // ───────── 任務清單：卡片多一排圖片按鈕、修改模式多一格 ─────────
  window.renderDesignTasks = function () {
    renderDesignStats();
    renderDesignFilters();

    const listEl = document.getElementById('desList');
    const cntEl = document.getElementById('desCnt');
    if (!listEl || !cntEl) return;

    const filtered = DES_TASKS.filter(function (item) {
      const okCat = (activeDesCat === '全部') || ((item.category || '活動檔期') === activeDesCat);
      const okDes = (activeDesDesigner === '全部') || ((item.designer || '').trim() === activeDesDesigner);
      const okSt = (activeDesStatus === '全部') || ((item.status || '待接案') === activeDesStatus);
      return okCat && okDes && okSt;
    });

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
          editingDesId = null;
          store.set(CACHE_DES_KEY, { tasks: DES_TASKS, savedAt: Date.now() });
          renderDesignTasks();
          pushDesignEdit(item);
        };

        const cancelBtn = document.createElement('button');
        cancelBtn.type = 'button'; cancelBtn.className = 'btn-c'; cancelBtn.textContent = '取消';
        cancelBtn.onclick = function () { editingDesId = null; renderDesignTasks(); };

        actRow.append(saveBtn, cancelBtn);
        grid.append(selCat, inTopic, selSt, inCopy, inImage, inSize, inStyle, inAssigner, inDesigner, inLaunch, actRow);
        card.appendChild(grid);
        listEl.appendChild(card);
        setTimeout(function () { inTopic.focus(); }, 0);
        return;
      }

      // ── 一般顯示 ──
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
      const stVal = DES_STATUSES.includes(item.status) ? item.status : '待接案';
      stTag.className = 'st-badge st-' + stVal;
      stTag.textContent = stVal;
      badges.append(catTag, stTag);
      if (item.launchTime) {
        const tTag = document.createElement('span');
        tTag.className = 'due-pill';
        tTag.textContent = '上線：' + item.launchTime;
        badges.appendChild(tTag);
      }
      left.append(title, badges);

      const right = document.createElement('div');
      right.className = 'des-right';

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

      const detail = document.createElement('div');
      detail.className = 'des-detail';
      const parts = [];
      if (item.assigner) parts.push('指派者：' + item.assigner);
      if (item.designer) parts.push('設計師：' + item.designer);
      if (item.size) parts.push('尺寸：' + item.size);
      if (item.copy) parts.push('圖片文案：' + item.copy);
      if (item.style) parts.push('參考風格：' + item.style);
      detail.textContent = parts.length ? parts.join('　｜　') : '尚無補充規格或文案';

      card.append(top, detail);

      // 圖片按鈕列
      const urls = parseUrls(item.imageUrl);
      if (urls.length) {
        const row = document.createElement('div');
        row.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;margin-top:8px';
        urls.forEach(function (u, i) {
          const b = document.createElement('button');
          b.type = 'button'; b.className = 'btn-s';
          b.textContent = urls.length > 1 ? '🖼️ 圖片 ' + (i + 1) : '🖼️ 查看圖片';
          b.onclick = function () { openLightbox(urls, i); };
          row.appendChild(b);
        });
        card.appendChild(row);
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
