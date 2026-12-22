/* app-design-cards.js — 設計圖任務：圖卡版面（固定寬高格線）
 * 放在 index.html 的 app-list.js 之後載入。
 *
 * 做法：不改原本的清單程式。每次 renderDesignTasks 畫完後，把「已經整理好的卡片」重新排成瀑布：
 *   1) 每張卡片最上面加大圖封面：有「完成圖」用完成圖，沒有才用「參考圖片」；兩種都有可切換；多張可左右翻
 *   2) 封面固定 4:3，圖片裁切填滿；點開用燈箱看完整原圖
 *   3) 固定格線：卡片依序由左到右、由上到下排，同一列等高，按鈕對齊卡片底部
 *   4) 欄數依寬度自動決定：手機 1、平板 2、桌機 3、大螢幕 4（字體放大時欄數會自動變少）
 *   5) 正在修改的卡片獨立一整列；「已完成」收合區裡也用圖卡
 *   6) 工具列多一個「版面」選單：🖼️ 圖卡（預設）／☰ 列表（舊版面），記在這台瀏覽器
 * 所有文字都用 textContent 寫入；任何一步出錯都只會放棄圖卡、保留原本清單。
 */
(function () {
  'use strict';

  const LSK = 'vigor_des_view';
  const MAXH = 440;                                   // 封面最高高度（px），再長的圖只露出上半部
  const $ = function (id) { return document.getElementById(id); };
  const getView = function () { try { return localStorage.getItem(LSK) === 'list' ? 'list' : 'cards'; } catch (e) { return 'cards'; } };
  const setView = function (v) { try { localStorage.setItem(LSK, v); } catch (e) {} };

  // ───────── 樣式 ─────────
  if (!$('vgCardStyle')) {
    const st = document.createElement('style'); st.id = 'vgCardStyle';
    st.textContent =
      '.des-masonry{display:grid;gap:12px;align-items:stretch;margin-bottom:10px}' +                  /* 固定格線：同一列的卡片等高 */
      '.des-masonry .des-item{margin:0;padding:0 14px 12px;border-left:1px solid var(--line,#eee);border-top:5px solid var(--lav,#B9A6D0);' +
      'display:flex;flex-direction:column;overflow:hidden;box-shadow:0 1px 3px rgba(58,31,63,.06)}' +
      '.des-masonry .des-item.u-over{border-top-color:#d93025;border-left-color:var(--line,#eee)}' +
      '.des-masonry .des-item.u-soon{border-top-color:#f29900;border-left-color:var(--line,#eee)}' +
      '.des-masonry .des-item.u-done{border-top-color:#b8bcc2;border-left-color:var(--line,#eee)}' +
      '.des-masonry .des-top{display:contents}' +                                       /* 標題區與按鈕區變成卡片的直接子層，用 order 排上下 */
      '.des-masonry .des-top>div:first-child{order:1;width:auto}' +
      '.des-masonry .des-meta3{order:2;grid-template-columns:repeat(2,minmax(0,1fr))}' +
      '.des-masonry .des-meta3 .des-cell:nth-child(3){grid-column:1/-1}' +
      '.des-masonry .des-more{order:3}' +
      '.des-masonry .des-right{order:4;display:flex;flex-wrap:wrap;gap:6px;align-items:center;width:auto;margin-top:auto;padding-top:10px}' +
      '.des-masonry .des-right select{flex:1 1 90px;min-width:0}' +
      '.des-masonry .des-right .des-accept{flex:1 1 100%}' +
      '.des-masonry .des-title{overflow-wrap:anywhere;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;min-height:2.8em}' +   /* 標題最多兩行，卡片高度一致 */
      /* 封面 */
      '.des-cover{order:0;position:relative;margin:0 -14px 10px;background:var(--accbg,#EFE8F6)}' +
      '.des-cover-hit{display:block;position:relative;width:100%;padding:0;border:0;margin:0;background:none;cursor:zoom-in;' +
      'aspect-ratio:4/3;overflow:hidden;font:inherit}' +                                  /* 封面固定 4:3，圖片裁切填滿（點開看完整原圖） */
      '.des-cover-hit img{display:block;width:100%;height:100%;object-fit:cover}' +
      '.des-cover-hit.err{color:var(--mute,#666);font-size:13px;display:flex;align-items:center;justify-content:center;padding:12px;text-align:center}' +
      '.des-cover.empty{aspect-ratio:4/3;display:flex;align-items:center;justify-content:center;color:var(--mute,#777);font-size:13px;' +
      'background:repeating-linear-gradient(135deg,var(--accbg,#EFE8F6),var(--accbg,#EFE8F6) 10px,rgba(255,255,255,.35) 10px,rgba(255,255,255,.35) 20px)}' +
      '.des-cv-tabs{position:absolute;left:8px;top:8px;display:flex;gap:4px;z-index:2}' +
      '.des-cv-tab{font:inherit;font-size:12px;font-weight:700;padding:2px 9px;border-radius:999px;border:0;background:rgba(255,255,255,.92);color:var(--ink,#333);box-shadow:0 1px 3px rgba(0,0,0,.25)}' +
      'button.des-cv-tab{cursor:pointer}' +
      '.des-cv-tab.on{background:var(--acc,#800020);color:#fff}' +
      '.des-cv-n{position:absolute;right:8px;top:8px;z-index:2;font-size:12px;font-weight:700;padding:2px 9px;border-radius:999px;background:rgba(0,0,0,.6);color:#fff}' +
      '.des-cv-nav{position:absolute;top:50%;transform:translateY(-50%);z-index:2;width:30px;height:30px;border-radius:50%;border:0;' +
      'background:rgba(255,255,255,.92);color:var(--ink,#333);font-size:18px;line-height:1;cursor:pointer;box-shadow:0 1px 4px rgba(0,0,0,.3);padding:0}' +
      '.des-cv-nav.p{left:8px}.des-cv-nav.n{right:8px}' +
      '@media (max-width:640px){.des-masonry .des-right{display:flex;width:auto}.des-masonry .des-right button{min-height:38px}}';
    document.head.appendChild(st);
  }

  // ───────── 封面圖 ─────────
  let relayoutTimer = 0;
  function relayoutSoon() { clearTimeout(relayoutTimer); relayoutTimer = setTimeout(function () { SEGS.forEach(function (s) { if (s.el.isConnected) layout(s, true); }); }, 120); }

  const srcOf = function (u) { return window.VigorImg.src(u).replace('sz=w1600', 'sz=w800'); };

  function makeCover(item) {
    const sets = [
      { label: '✅ 完成圖', urls: window.VigorImg.parse(item.finalImage) },
      { label: '參考圖', urls: window.VigorImg.parse(item.imageUrl) }
    ].filter(function (s) { return s.urls.length; });

    const cover = document.createElement('div'); cover.className = 'des-cover';
    if (!sets.length) { cover.classList.add('empty'); cover.textContent = '🖼️ 尚無圖片'; return cover; }

    let si = 0, ii = 0, firstDone = false;
    const hit = document.createElement('button'); hit.type = 'button'; hit.className = 'des-cover-hit'; hit.setAttribute('aria-label', '放大查看圖片');
    const img = document.createElement('img');
    img.loading = 'lazy'; img.decoding = 'async'; img.referrerPolicy = 'no-referrer';
    hit.appendChild(img);

    const tabs = document.createElement('div'); tabs.className = 'des-cv-tabs';
    const tabEls = sets.map(function (s, k) {
      const t = document.createElement(sets.length > 1 ? 'button' : 'span');
      if (sets.length > 1) t.type = 'button';
      t.className = 'des-cv-tab'; t.textContent = s.label;
      if (sets.length > 1) t.onclick = function (e) { e.stopPropagation(); si = k; ii = 0; paint(); };
      tabs.appendChild(t); return t;
    });
    const cnt = document.createElement('span'); cnt.className = 'des-cv-n';
    const mkNav = function (cls, txt, label, d) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'des-cv-nav ' + cls; b.textContent = txt; b.setAttribute('aria-label', label);
      b.onclick = function (e) { e.stopPropagation(); const n = sets[si].urls.length; ii = (ii + d + n) % n; paint(); };
      return b;
    };
    const prev = mkNav('p', '‹', '上一張', -1), next = mkNav('n', '›', '下一張', 1);

    function paint() {
      const set = sets[si], n = set.urls.length;
      hit.classList.remove('err');
      if (!img.isConnected) { hit.textContent = ''; hit.appendChild(img); }
      img.alt = (item.topic || '設計圖') + '（' + set.label.replace('✅ ', '') + ' ' + (ii + 1) + '）';
      img.src = srcOf(set.urls[ii]);
      tabEls.forEach(function (t, k) { t.classList.toggle('on', k === si); });
      cnt.textContent = (ii + 1) + ' / ' + n; cnt.style.display = n > 1 ? '' : 'none';
      prev.style.display = next.style.display = n > 1 ? '' : 'none';
    }
    img.onload = function () {
      if (!firstDone) { firstDone = true; relayoutSoon(); }
    };
    img.onerror = function () {                                  // 載不出來：換成可點的說明（點了開燈箱，裡面有設定提示與新分頁開啟）
      img.remove(); hit.classList.add('err'); hit.textContent = '圖片無法預覽，點這裡查看';
      if (!firstDone) { firstDone = true; relayoutSoon(); }
    };
    hit.onclick = function () { window.VigorImg.open(sets[si].urls, ii); };
    paint();
    cover.append(hit, tabs, cnt, prev, next);
    return cover;
  }

  function enhance(row) {
    if (row.classList.contains('des-card')) return;
    row.classList.add('des-card');
    const item = (typeof DES_TASKS !== 'undefined' ? DES_TASKS : []).find(function (x) { return x.id === row.dataset.id; });
    Array.prototype.forEach.call(row.querySelectorAll('.vg-thumbs,.vg-lab'), function (n) { n.remove(); });   // 封面已經是大圖，不再重複小縮圖
    if (!item) return;
    row.insertBefore(makeCover(item), row.firstChild);
  }

  // ───────── 瀑布排版 ─────────
  let SEGS = [];
  const colCount = function (w) { return w < 560 ? 1 : Math.max(1, Math.min(4, Math.floor(w / 270))); };

  function layout(seg, force) {
    const el = seg.el;
    const w = el.clientWidth || Math.max(0, (($('desList') || {}).clientWidth || 0) - 26);
    const n = colCount(w);
    if (!force && seg.n === n) return;
    seg.n = n;
    el.style.gridTemplateColumns = 'repeat(' + n + ',minmax(0,1fr))';
    if (!seg.placed) { seg.cards.forEach(function (c) { el.appendChild(c); }); seg.placed = true; }
  }

  function build(container) {
    let cur = null;
    Array.prototype.slice.call(container.children).forEach(function (el) {
      if (!el.classList || !el.classList.contains('des-item')) return;
      if (el.style.display === 'none') return;                   // 超過顯示筆數的卡片維持隱藏
      if (el.querySelector('.des-edit-grid')) { cur = null; return; }   // 修改中的卡片：獨立一整列，把前後隔開
      if (!cur) {
        const wrap = document.createElement('div'); wrap.className = 'des-masonry';
        container.insertBefore(wrap, el);
        cur = { el: wrap, cards: [], n: 0, placed: false }; SEGS.push(cur);
      }
      enhance(el);
      cur.cards.push(el);
    });
  }

  function ensureSwitch() {
    if ($('desViewSel')) { $('desViewSel').value = getView(); return; }
    const sort = $('desSortSel'); if (!sort || !sort.parentNode) return;
    const bar = sort.parentNode;
    const sel = document.createElement('select'); sel.id = 'desViewSel'; sel.setAttribute('aria-label', '版面');
    [['cards', '🖼️ 版面：圖卡'], ['list', '☰ 版面：列表']].forEach(function (o) {
      const op = document.createElement('option'); op.value = o[0]; op.textContent = o[1]; sel.appendChild(op);
    });
    sel.value = getView();
    sel.onchange = function () { setView(sel.value); window.renderDesignTasks(); };
    bar.insertBefore(sel, bar.querySelector('.lsinfo') || null);
  }

  // ───────── 修改：改成彈出視窗 ─────────
  // 原本的修改表單（欄位、儲存、取消）原封不動，只是從清單裡搬進視窗；圖卡與列表兩種版面都適用。
  function cancelEdit() {
    const m = $('desEditModal'); const c = m && m.querySelector('.des-edit-grid .btn-c');
    if (c) c.click();
  }
  function editModal(listEl) {
    const card = Array.prototype.filter.call(listEl.querySelectorAll('.des-item'), function (c) { return c.querySelector('.des-edit-grid'); })[0];
    const old = $('desEditModal');
    if (!card) { if (old) { old.remove(); document.body.style.overflow = ''; } return; }
    if (old && old.dataset.id === card.dataset.id) { card.remove(); return; }   // 同一筆還在修改中又被重畫（例如背景同步）：保留視窗，不洗掉正在輸入的內容
    if (old) old.remove();
    const bg = document.createElement('div'); bg.className = 'modal-bg open'; bg.id = 'desEditModal'; bg.dataset.id = card.dataset.id || '';
    bg.setAttribute('role', 'dialog'); bg.setAttribute('aria-modal', 'true'); bg.setAttribute('aria-label', '修改設計任務');
    const box = document.createElement('div'); box.className = 'modal'; box.style.cssText = 'max-width:760px;width:min(96vw,760px);max-height:92vh;overflow:auto';
    const hdr = document.createElement('div'); hdr.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px';
    const h = document.createElement('b'); h.textContent = '✏️ 修改設計任務'; h.style.fontSize = '17px';
    const x = document.createElement('button'); x.type = 'button'; x.className = 'btn-c'; x.textContent = '✕ 關閉'; x.setAttribute('aria-label', '關閉（不儲存）');
    x.onclick = cancelEdit;
    hdr.append(h, x);
    card.style.cssText = 'border:0;padding:0;margin:0;background:none;box-shadow:none';
    box.append(hdr, card); bg.appendChild(box);
    document.body.appendChild(bg); document.body.style.overflow = 'hidden';
  }
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && $('desEditModal')) cancelEdit(); });

  function decorate() {
    const listEl = $('desList');
    if (!listEl || !window.VigorImg) return;
    editModal(listEl);
    ensureSwitch();
    SEGS = [];
    if (getView() !== 'cards') return;
    build(listEl);
    Array.prototype.forEach.call(listEl.querySelectorAll(':scope > details.lsdone'), function (d) {
      build(d);
      d.addEventListener('toggle', function () { if (d.open) SEGS.forEach(function (s) { if (d.contains(s.el)) layout(s, true); }); });
    });
    SEGS.forEach(function (s) { layout(s, true); });
  }

  let rz = 0;
  window.addEventListener('resize', function () {
    clearTimeout(rz);
    rz = setTimeout(function () { SEGS.forEach(function (s) { if (s.el.isConnected) layout(s, false); }); }, 150);
  });

  const orig = window.renderDesignTasks;
  if (typeof orig !== 'function') return;
  window.renderDesignTasks = function () {
    const r = orig.apply(this, arguments);
    try { decorate(); } catch (e) { if (window.console) console.warn('[app-design-cards] 圖卡排版失敗，已保留原清單：', e); }
    return r;
  };
  try { window.renderDesignTasks(); } catch (e) {}
})();
