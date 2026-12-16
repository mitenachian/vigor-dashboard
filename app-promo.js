/* app-promo.js —「🛍️ 檔期方案」改讀 Google 試算表 promo_items（取代寫死在 index.html 的 12 月清單）
 * 放在 index.html 其他 app-*.js 之後載入。
 * 編輯方式：直接在試算表 promo_items 分頁新增／修改列；工作台只負責顯示（按「🔄 重新讀取」更新）。
 * 欄位：月份、檔期名稱、分類、品名、價格、檔期負責人、備註、排序、狀態（留白／上架＝顯示，「下架」＝隱藏）
 * 所有文字都用 textContent 顯示，不會把試算表內容當成 HTML。
 */
(function () {
  const $ = function (s) { return document.querySelector(s); };
  const sec = $('#promotab'); if (!sec || typeof createTable !== 'function') return;
  const h2 = sec.querySelector('h2'), cnt = $('#pcnt'), chips = $('#chips'), list = $('#plist');

  const Promo = createTable('promo_items', { onChange: function () { redraw(); } });
  let loaded = false, failed = '', curMonth = '', curCat = '全部', manualMonth = false;

  // 月份：接受 2026年12月、2026-12、2026/12、2026/12/1（試算表自動轉成日期時的樣子）
  function parseMonth(s) { const m = String(s || '').match(/(\d{4})\s*[\/\-.年]\s*(\d{1,2})/); return m && +m[2] >= 1 && +m[2] <= 12 ? +m[1] * 100 + +m[2] : 0; }
  const ym = function (k) { return Math.floor(k / 100) + '年' + (k % 100) + '月'; };
  const visible = function (r) { return !/下架/.test(String(r.status || '')); };
  function priceText(v) {
    const t = String(v == null ? '' : v).trim(); if (!t) return '';
    const n = Number(t.replace(/[$,\s]/g, ''));
    return t.replace(/[$,\s]/g, '') !== '' && isFinite(n) ? '$' + n.toLocaleString('en-US') : t;
  }

  function monthsOf(rows) { const set = {}; rows.forEach(function (r) { const k = parseMonth(r.month); if (k && visible(r)) set[k] = 1; }); return Object.keys(set).map(Number).sort(function (a, b) { return b - a; }); }
  function defaultMonth(ms) {
    const d = new Date(), now = d.getFullYear() * 100 + d.getMonth() + 1;
    return ms.indexOf(now) >= 0 ? now : (ms.filter(function (k) { return k <= now; })[0] || ms[0] || 0);   // 本月 → 最近一個過去的月份 → 最新
  }
  const mk = function (tag, text, cls) { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };

  // 標題下方的工具列（月份下拉＋重新讀取＋說明）只建一次
  const bar = mk('div'); bar.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:6px 0 4px';
  const sel = mk('select'); sel.id = 'promoMonth'; sel.setAttribute('aria-label', '選擇月份');
  sel.style.cssText = 'border:1px solid var(--lav);border-radius:10px;padding:6px 10px;font:inherit;font-size:14px;background:var(--bg);color:var(--ink)';
  sel.onchange = function () { curMonth = +sel.value; manualMonth = true; curCat = '全部'; redraw(); };
  const btn = mk('button', '🔄 重新讀取', 'chip'); btn.type = 'button'; btn.onclick = function () { sync(true); };
  const note = mk('small'); note.id = 'promoNote'; note.style.color = 'var(--mute)';
  bar.append(sel, btn, note);
  const meta = mk('p', '', 'meta'); meta.id = 'promoMeta';
  chips.parentNode.insertBefore(bar, chips); chips.parentNode.insertBefore(meta, chips);

  function redraw() {
    const all = Promo.all(), ms = monthsOf(all);
    if (!curMonth || !manualMonth || ms.indexOf(curMonth) < 0) curMonth = defaultMonth(ms);
    sel.textContent = '';
    ms.forEach(function (k) { const o = mk('option', ym(k)); o.value = k; if (k === curMonth) o.selected = true; sel.appendChild(o); });
    sel.style.display = ms.length > 1 ? '' : 'none';
    chips.textContent = ''; list.textContent = '';
    if (!ms.length) {
      h2.firstChild.nodeValue = '🛍️ 檔期方案 ';
      cnt.textContent = ''; meta.textContent = '';
      list.appendChild(mk('p', failed ? '讀取失敗：' + failed + '（請按「🔄 重新讀取」）' : loaded ? '試算表 promo_items 目前沒有可顯示的檔期方案。' : '資料讀取中…（需要先登入；若一直沒有資料，請按「🔄 重新讀取」）', 'meta'));
      return;
    }
    const rows = all.filter(function (r) { return visible(r) && parseMonth(r.month) === curMonth; });
    const first = function (k) { for (let i = 0; i < rows.length; i++) { const v = String(rows[i][k] || '').trim(); if (v) return v; } return ''; };
    const camp = first('campaign'), owner = first('owner');
    h2.firstChild.nodeValue = '🛍️ ' + ym(curMonth) + '檔期方案' + (camp ? '（' + camp + '）' : '') + ' ';
    cnt.textContent = rows.length + ' 項';
    meta.textContent = (owner ? '檔期負責人：' + owner + '　｜　' : '') + '依分類篩選，內容與價格由試算表維護。';

    rows.sort(function (a, b) { const x = parseFloat(a.sort), y = parseFloat(b.sort); return (isNaN(x) ? 1e9 : x) - (isNaN(y) ? 1e9 : y); });   // 同排序維持試算表順序
    const cats = ['全部'].concat(rows.reduce(function (a, r) { const c = String(r.category || '').trim() || '其他'; if (a.indexOf(c) < 0) a.push(c); return a; }, []));
    if (cats.indexOf(curCat) < 0) curCat = '全部';
    const catOf = function (r) { return String(r.category || '').trim() || '其他'; };
    cats.forEach(function (k) {
      const n = k === '全部' ? rows.length : rows.filter(function (r) { return catOf(r) === k; }).length;
      const b = mk('button', k + ' ' + n, 'chip' + (k === curCat ? ' on' : '')); b.type = 'button';
      b.onclick = function () { curCat = k; redraw(); }; chips.appendChild(b);
    });
    rows.filter(function (r) { return curCat === '全部' || catOf(r) === curCat; }).forEach(function (r) {
      const row = mk('div', null, 'pr'), a = mk('div', String(r.name || ''));
      const sm = mk('small', catOf(r) + (r.owner && String(r.owner).trim() && String(r.owner).trim() !== owner ? '｜負責：' + String(r.owner).trim() : '') + (r.note ? '｜' + r.note : ''));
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
