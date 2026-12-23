/* app-links.js —「🔗 任意門」與首頁「核心入口」改讀 Google 試算表 quick_links（取代寫死在 index.html 的連結清單）
 * 放在 index.html 其他 app-*.js 之後載入。
 * 編輯方式：直接在試算表 quick_links 分頁新增／修改／刪除列；工作台只負責顯示（開啟任意門分頁時會自動更新，也可按「🔄 重新讀取」）。
 * 欄位：分類、名稱、說明、網址、圖示（可留白，會依網址自動判斷）、首頁置頂（填「是」）、排序（數字小的在前）、狀態（填「下架」＝隱藏）
 * 安全：只接受 http / https 網址；所有文字都用 textContent 顯示，不會把試算表內容當成 HTML。
 */
(function () {
  const $ = function (s) { return document.querySelector(s); };
  const allBox = $('#allLinks'), topBox = $('#topLinks'), chipsBox = $('#linkFilterChips');
  if (!allBox || typeof createTable !== 'function') return;

  const CAT_ICON = { '會議與檔期': '📅', '推播與素材': '📣', '廣告與數據': '📈', '官網與後台': '🌐', '院內文件': '📄', '院內影片': '🎬', '廠商交機': '🤝' };
  const Links = createTable('quick_links', { onChange: function () { redraw(); } });
  let loaded = false, failed = '', activeCat = '全部', syncing = false;

  const mk = function (tag, text, cls) { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };
  const safeUrl = function (u) { const t = String(u || '').trim(); return /^https?:\/\/[^\s]+$/i.test(t) ? t : ''; };
  const isOn = function (v) { return /^(是|y|yes|true|v|1|✓|✔|top|置頂)$/i.test(String(v == null ? '' : v).trim()); };
  const visible = function (r) { return !/下架/.test(String(r.status || '')) && String(r.title || '').trim() && safeUrl(r.url); };
  const catLabel = function (c) { return (CAT_ICON[c] ? CAT_ICON[c] + ' ' : '') + c; };

  function linkIcon(r) {
    const ic = String(r.icon || '').trim(); if (ic) return ic.slice(0, 4);
    const u = String(r.url || '');
    if (/docs\.google\.com\/spreadsheets/i.test(u)) return '📊';
    if (/docs\.google\.com\/document/i.test(u)) return '📄';
    if (/drive\.google\.com\/.*folders/i.test(u)) return '📁';
    return '🌐';
  }
  function card(r) {
    const a = mk('a', null, 'lcard'); a.href = safeUrl(r.url); a.target = '_blank'; a.rel = 'noopener noreferrer';
    const title = mk('div', null, 'ltitle');
    const ic = mk('span', linkIcon(r), 'licon'); ic.setAttribute('aria-hidden', 'true');
    title.append(ic, mk('span', String(r.title).trim(), 'ltxt'));
    a.append(mk('span', catLabel(String(r.cat || '').trim() || '其他'), 'lbadge'), title, mk('div', String(r.sub || ''), 'lsub'));
    return a;
  }

  // 排序：「排序」數字小的在前（沒填的排最後），同數字維持試算表原本的列順序
  function rows() {
    return Links.all().filter(visible).map(function (r, i) { const n = parseFloat(String(r.sort || '').trim()); return { r: r, i: i, n: isFinite(n) ? n : 1e9 }; })
      .sort(function (a, b) { return (a.n - b.n) || (a.i - b.i); }).map(function (x) { return x.r; });
  }

  let toolbar = null, note = null;
  function ensureToolbar() {
    if (toolbar) return;
    toolbar = mk('div', null, 'chips'); toolbar.style.marginTop = '6px';
    const btn = mk('button', '🔄 重新讀取', 'chip'); btn.type = 'button'; btn.onclick = function () { sync(true); };
    note = mk('small', ''); note.style.marginLeft = '8px'; note.setAttribute('role', 'status');
    toolbar.append(btn, note);
    allBox.parentNode.insertBefore(toolbar, allBox);
  }
  const empty = function (box, msg) { box.textContent = ''; box.appendChild(mk('p', msg, 'meta')); };

  function redraw() {
    ensureToolbar();
    const all = rows();
    const tops = all.filter(function (r) { return isOn(r.top); });
    const lc = $('#linkCnt'), nl = $('#navLinks'), bt = $('#btnToLinks');
    if (lc) lc.textContent = loaded ? '（共 ' + all.length + ' 個入口）' : '';
    if (nl) nl.textContent = '🔗 任意門' + (loaded ? ' (' + all.length + ')' : '');
    if (bt) bt.textContent = loaded ? '查看全部 ' + all.length + ' 個連結 →' : '查看全部連結 →';

    const msg = failed ? '讀取失敗：' + failed + '（請按「🔄 重新讀取」）' : loaded ? '' : '資料讀取中…';
    const none = '試算表 quick_links 目前沒有可顯示的連結。請在試算表新增（需要「名稱」和 http(s) 開頭的「網址」），或匯入 quick_links_匯入.csv。';

    if (topBox) { topBox.textContent = ''; if (tops.length) tops.forEach(function (r) { topBox.appendChild(card(r)); }); else topBox.appendChild(mk('p', msg || (loaded ? '尚未設定首頁置頂的連結（在 quick_links 的「首頁置頂」欄填「是」）。' : ''), 'meta')); }

    const cats = ['全部'].concat(all.map(function (r) { return String(r.cat || '').trim() || '其他'; }).filter(function (c, i, a) { return a.indexOf(c) === i; }));
    if (cats.indexOf(activeCat) < 0) activeCat = '全部';
    chipsBox.textContent = '';
    if (all.length) cats.forEach(function (c) {
      const b = mk('button', c === '全部' ? '全部（' + all.length + '）' : catLabel(c), 'chip' + (c === activeCat ? ' on' : '')); b.type = 'button';
      b.onclick = function () { activeCat = c; redraw(); }; chipsBox.appendChild(b);
    });
    const shown = all.filter(function (r) { return activeCat === '全部' || (String(r.cat || '').trim() || '其他') === activeCat; });
    if (!shown.length) { empty(allBox, msg || (loaded ? none : '')); return; }
    allBox.textContent = ''; shown.forEach(function (r) { allBox.appendChild(card(r)); });
  }

  async function sync(manual) {
    if (syncing) return; syncing = true; ensureToolbar();
    if (manual) note.textContent = '更新中…';
    try { failed = ''; await Links.sync(); loaded = true; redraw(); if (manual) note.textContent = '已更新：' + new Date().toLocaleTimeString('zh-TW', { hour12: false }); }
    catch (e) { failed = e.message || '連線失敗'; loaded = true; redraw(); if (manual) note.textContent = '更新失敗：' + failed; }
    finally { syncing = false; }
  }
  const nav = $('#navLinks'); if (nav) nav.addEventListener('click', function () { sync(false); });   // 每次打開任意門分頁就順便更新
  redraw(); sync(false);
})();
