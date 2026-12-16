/* app-promo.js —「🛍️ 檔期方案」改讀 Google 試算表 promo_items（取代寫死在 index.html 的清單）
 * 放在 index.html 其他 app-*.js 之後載入。
 * 編輯方式：直接在試算表 promo_items 分頁新增／修改列；工作台只負責顯示（按「🔄 重新讀取」更新）。
 * 欄位：檔期名稱、起始日期、結束日期、療程編號、分類、品名、價格、檔期負責人、備註、排序、狀態、月份（舊欄位，可不填）
 *   - 同一個「檔期名稱＋起始＋結束」視為同一檔期，可跨月、可同時有多個檔期。
 *   - 結束日期留白＝一直有效；狀態「下架」＝隱藏（歷史資料保留）。
 * 所有文字都用 textContent 顯示，不會把試算表內容當成 HTML。
 */
(function () {
  const $ = function (s) { return document.querySelector(s); };
  const sec = $('#promotab'); if (!sec || typeof createTable !== 'function') return;
  const h2 = sec.querySelector('h2'), cnt = $('#pcnt'), chips = $('#chips'), list = $('#plist');
  const FAR = 99999999;

  const Promo = createTable('promo_items', { onChange: function () { redraw(); } });
  let loaded = false, failed = '', curKey = '', userPicked = false, curCat = '全部', q = '';

  // 日期 → 20261201 這種整數，方便比大小。接受 2026/12/1、2026-12-01、2026.12.1、2026年12月1日
  function ymd(s) { const m = String(s || '').match(/(\d{4})\s*[\/\-.年]\s*(\d{1,2})\s*[\/\-.月]\s*(\d{1,2})/); return m && +m[2] >= 1 && +m[2] <= 12 && +m[3] >= 1 && +m[3] <= 31 ? +m[1] * 10000 + +m[2] * 100 + +m[3] : 0; }
  function ym(s) { const m = String(s || '').match(/(\d{4})\s*[\/\-.年]\s*(\d{1,2})/); return m && +m[2] >= 1 && +m[2] <= 12 ? +m[1] * 10000 + +m[2] * 100 : 0; }
  function range(r) {                                                   // 這一列所屬檔期的起訖
    let s = ymd(r.start), e = ymd(r.end);
    if (!s && !e && ym(r.month)) { const b = ym(r.month), y = Math.floor(b / 10000), mo = Math.floor(b / 100) % 100; return { s: b + 1, e: b + new Date(y, mo, 0).getDate() }; }   // 舊的「月份」欄：整個月
    if (!s && e) s = 0;
    return { s: s, e: e || FAR };
  }
  const visible = function (r) { return !/下架/.test(String(r.status || '')); };
  const md = function (i, withY) { return (withY ? Math.floor(i / 10000) + '/' : '') + (Math.floor(i / 100) % 100) + '/' + (i % 100); };
  function rangeText(s, e) {
    if (!s && e === FAR) return '未設定日期';
    const cy = new Date().getFullYear(), y = function (i) { return Math.floor(i / 10000); }, need = (s && y(s) !== cy) || (e !== FAR && y(e) !== cy);
    if (!s) return '～' + md(e, need);
    if (e === FAR) return md(s, need) + ' 起';
    return md(s, need) + '–' + md(e, need);
  }
  function priceText(v) {
    const t = String(v == null ? '' : v).trim(); if (!t) return '';
    const n = Number(t.replace(/[$,\s]/g, ''));
    return t.replace(/[$,\s]/g, '') !== '' && isFinite(n) ? '$' + n.toLocaleString('en-US') : t;
  }
  const mk = function (tag, text, cls) { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };
  const todayInt = function () { const d = new Date(); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); };

  // 把可顯示的列分成檔期
  function groupsOf(rows) {
    const g = {};
    rows.forEach(function (r) {
      if (!visible(r)) return;
      const rg = range(r), name = String(r.campaign || '').trim(), key = name + '|' + rg.s + '|' + rg.e;
      (g[key] = g[key] || { key: key, name: name, s: rg.s, e: rg.e, rows: [] }).rows.push(r);
    });
    return Object.keys(g).map(function (k) { return g[k]; }).sort(function (a, b) { return (b.s - a.s) || (b.e - a.e); });
  }
  function status(g, t) { return g.s && g.s > t ? '未開始' : g.e < t ? '已結束' : '進行中'; }
  function defaultGroup(all) {                                        // 進行中（起始最近）→ 最近結束的 → 最快開始的；沒填日期的檔期最後才考慮
    const dated = all.filter(function (g) { return g.s || g.e !== FAR; }), gs = dated.length ? dated : all;
    const t = todayInt(), act = gs.filter(function (g) { return status(g, t) === '進行中' && g.s; });
    if (act.length) return act[0];
    const past = gs.filter(function (g) { return g.e < t; }).sort(function (a, b) { return b.e - a.e; }); if (past.length) return past[0];
    return gs.slice().sort(function (a, b) { return a.s - b.s; })[0];
  }

  // 工具列（檔期下拉、搜尋、重新讀取、說明）只建一次
  const bar = mk('div'); bar.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:6px 0 4px';
  const sty = 'border:1px solid var(--lav);border-radius:10px;padding:6px 10px;font:inherit;font-size:14px;background:var(--bg);color:var(--ink)';
  const sel = mk('select'); sel.id = 'promoSel'; sel.setAttribute('aria-label', '選擇檔期'); sel.style.cssText = sty + ';max-width:100%';
  sel.onchange = function () { curKey = sel.value; userPicked = true; curCat = '全部'; redraw(); };
  const find = mk('input'); find.id = 'promoFind'; find.type = 'search'; find.placeholder = '搜尋品名／療程編號'; find.maxLength = 40; find.style.cssText = sty + ';flex:1 1 160px;min-width:0';
  find.oninput = function () { q = find.value.trim().toLowerCase(); redraw(true); };
  const btn = mk('button', '🔄 重新讀取', 'chip'); btn.type = 'button'; btn.onclick = function () { sync(true); };
  const note = mk('small'); note.id = 'promoNote'; note.style.color = 'var(--mute)';
  bar.append(sel, find, btn, note);
  const meta = mk('p', '', 'meta'); meta.id = 'promoMeta';
  chips.parentNode.insertBefore(bar, chips); chips.parentNode.insertBefore(meta, chips);

  function redraw() {
    const gs = groupsOf(Promo.all());
    let g = gs.filter(function (x) { return x.key === curKey; })[0];
    if (!g || !userPicked) g = defaultGroup(gs);
    curKey = g ? g.key : '';
    sel.textContent = '';
    const t = todayInt();
    gs.forEach(function (x) { const o = mk('option', (x.name || '檔期方案') + '　' + rangeText(x.s, x.e) + '　' + status(x, t)); o.value = x.key; if (g && x.key === g.key) o.setAttribute('selected', ''); sel.appendChild(o); });
    if (g) sel.value = g.key;
    sel.style.display = gs.length > 1 ? '' : 'none';
    find.style.display = g ? '' : 'none';
    chips.textContent = ''; list.textContent = '';
    if (!g) {
      h2.firstChild.nodeValue = '🛍️ 檔期方案 ';
      cnt.textContent = ''; meta.textContent = '';
      list.appendChild(mk('p', failed ? '讀取失敗：' + failed + '（請按「🔄 重新讀取」）' : loaded ? '試算表 promo_items 目前沒有可顯示的檔期方案。' : '資料讀取中…（需要先登入；若一直沒有資料，請按「🔄 重新讀取」）', 'meta'));
      return;
    }
    const rows = g.rows.slice();
    const first = function (k) { for (let i = 0; i < rows.length; i++) { const v = String(rows[i][k] || '').trim(); if (v) return v; } return ''; };
    const owner = first('owner');
    h2.firstChild.nodeValue = '🛍️ 檔期方案' + (g.name ? '：' + g.name : '') + '（' + rangeText(g.s, g.e) + '） ';
    meta.textContent = (owner ? '檔期負責人：' + owner + '　｜　' : '') + status(g, t) + '　｜　依分類篩選，內容與價格由試算表維護。';

    rows.sort(function (a, b) { const x = parseFloat(a.sort), y = parseFloat(b.sort); return (isNaN(x) ? 1e9 : x) - (isNaN(y) ? 1e9 : y); });   // 同排序維持試算表順序
    const catOf = function (r) { return String(r.category || '').trim() || '其他'; };
    const hit = function (r) { return !q || [r.name, r.code, r.category, r.note].join(' ').toLowerCase().indexOf(q) >= 0; };
    const shown = rows.filter(hit);
    cnt.textContent = q ? shown.length + ' / ' + rows.length + ' 項' : rows.length + ' 項';
    const cats = ['全部'].concat(shown.reduce(function (a, r) { const c = catOf(r); if (a.indexOf(c) < 0) a.push(c); return a; }, []));
    if (cats.indexOf(curCat) < 0) curCat = '全部';
    cats.forEach(function (k) {
      const n = k === '全部' ? shown.length : shown.filter(function (r) { return catOf(r) === k; }).length;
      const b = mk('button', k + ' ' + n, 'chip' + (k === curCat ? ' on' : '')); b.type = 'button';
      b.onclick = function () { curCat = k; redraw(); }; chips.appendChild(b);
    });
    if (!shown.length) list.appendChild(mk('p', '找不到符合「' + find.value.trim() + '」的品項。', 'meta'));
    shown.filter(function (r) { return curCat === '全部' || catOf(r) === curCat; }).forEach(function (r) {
      const row = mk('div', null, 'pr'), a = mk('div');
      const code = String(r.code || '').trim();
      if (code) { const c = mk('span', code); c.style.cssText = 'display:inline-block;margin-right:6px;padding:0 8px;border:1px solid var(--lav);border-radius:8px;font-size:12.5px;font-weight:700;color:var(--acc);white-space:nowrap'; a.appendChild(c); }
      a.appendChild(document.createTextNode(String(r.name || '')));
      const o = String(r.owner || '').trim();
      const sm = mk('small', catOf(r) + (o && o !== owner ? '｜負責：' + o : '') + (r.note ? '｜' + r.note : ''));
      sm.style.color = 'var(--mute)'; a.appendChild(sm);
      row.append(a, mk('div', priceText(r.price), 'pp')); list.appendChild(row);
    });
  }

  async function sync(manual) {
    if (typeof Api === 'undefined' || !Api.session()) { redraw(); return; }
    try { failed = ''; await Promo.sync(); loaded = true; redraw(); if (manual) note.textContent = '已更新：' + new Date().toLocaleTimeString('zh-TW', { hour12: false }); }
    catch (e) { failed = e.message || '連線失敗'; loaded = true; redraw(); if (manual) note.textContent = '更新失敗：' + failed; }
  }
  redraw(); sync(false);
})();
