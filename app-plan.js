/* app-plan.js —「🎨 2027 檔期」頁面與首頁「本月檔期」橫幅，改讀 Google 試算表 plan_2027
 * 放在 index.html 其他 app-*.js 之後載入（取代原本寫死在 index.html 的 2027 卡片清單與橫幅程式）。
 * 編輯方式：直接在試算表 plan_2027 分頁新增／修改／刪除列。
 * 欄位：檔期名稱、日程備註、起始日期、結束日期、曝光跑期、綁定優惠券、醫美大主題、醫美導客、PM、SPA、美妝主題、設計、價格審核者、CRM編碼、小抄核對、
 *       大檔（填「是」＝醒目）、創意主題、創意說明、排序、狀態（填「下架」＝隱藏）
 * 「起始／結束日期」用來判斷「本月」標籤與首頁橫幅的「本月檔期／下一檔」（結束日期留白＝沒有結束日）。
 * 安全：所有文字用 textContent 顯示，不會把試算表內容當成 HTML。
 */
(function () {
  const $ = function (s) { return document.querySelector(s); };
  const box = $('#camps'), banner = $('#campnow');
  if (!box || typeof createTable !== 'function') return;

  const Plan = createTable('plan_2027', { onChange: function () { redraw(); } });
  let loaded = false, failed = '', syncing = false;
  let bar = null, note = null;

  const mk = function (tag, text, cls) { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };
  const str = function (v) { return String(v == null ? '' : v).trim(); };
  const isOn = function (v) { return /^(是|y|yes|true|v|1|✓|✔|大檔)$/i.test(str(v)); };
  function pd(v) {                                                   // 日期字串 → 當天 0 點的 Date（容許 2027/1/1、2027-01-01、含時間的 ISO）
    const m = str(v).match(/(\d{4})[\/\-.年](\d{1,2})[\/\-.月](\d{1,2})/);
    return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
  }
  const today = function () { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); };
  function range(r) {                                                // 顯示用的日期區間：同一年省略年份
    const s = pd(r.start), e = pd(r.end), y = new Date().getFullYear();
    const f = function (d) { return (d.getFullYear() === y ? '' : d.getFullYear() + '/') + (d.getMonth() + 1) + '/' + d.getDate(); };
    if (s && e) return f(s) + '–' + f(e);
    if (s) return f(s) + ' 起';
    return str(r.period);
  }

  function rows() {
    return Plan.all().filter(function (r) { return str(r.name) && !/下架/.test(str(r.status)); })
      .map(function (r, i) { const n = parseFloat(str(r.sort)); const s = pd(r.start); return { r: r, i: i, n: isFinite(n) ? n : 1e9, s: s ? s.getTime() : 1e15 }; })
      .sort(function (a, b) { return (a.n - b.n) || (a.s - b.s) || (a.i - b.i); }).map(function (x) { return x.r; });
  }
  const state = function (r) {                                       // now / past / future / ''（沒填日期）
    const s = pd(r.start), e = pd(r.end), t = today();
    if (!s && !e) return '';
    if (e && e < t) return 'past';
    if (s && s > t) return 'future';
    return 'now';
  };

  // ───────── 樣式 ─────────
  if (!document.getElementById('vgPlanStyle')) {
    const st = document.createElement('style'); st.id = 'vgPlanStyle';
    st.textContent =
      '#camps{grid-template-columns:repeat(auto-fill,minmax(310px,1fr))}' +
      '#camps .camp{display:flex;flex-direction:column;gap:2px}' +
      '#camps .camp.past{opacity:.62}' +
      '#camps .camp.big{border-top:4px solid #c0392b}' +
      '#camps .camp .tag.big{background:#c0392b;color:#fff}' +
      '#camps .camp .nm{font-size:17px}' +
      '.camp .cre{font-weight:600;margin-top:4px}' +
      '.camp .kv{display:grid;grid-template-columns:5.6em 1fr;gap:3px 8px;font-size:13px;margin:8px 0 0}' +
      '.camp .kv dt{color:var(--mute,#666);margin:0}.camp .kv dd{margin:0;white-space:pre-line;overflow-wrap:anywhere}' +
      '.camp .ppl{display:flex;flex-wrap:wrap;gap:4px;margin-top:auto;padding-top:10px}' +
      '.camp .pp{font-size:12px;padding:2px 9px;border-radius:999px;background:var(--accbg,#EFE8F6);white-space:nowrap}' +
      '.camp .pp b{color:var(--mute,#666);font-weight:600;margin-right:3px}';
    document.head.appendChild(st);
  }

  // ───────── 卡片 ─────────
  const KV = [['曝光跑期', 'period'], ['醫美大主題', 'theme'], ['醫美導客', 'guide'], ['SPA', 'spa'], ['美妝主題', 'beauty'], ['綁定優惠券', 'coupon']];
  const PPL = [['PM', 'pm'], ['設計', 'designer'], ['價格審核', 'price'], ['CRM', 'crm'], ['小抄核對', 'proof']];

  function card(r) {
    const stt = state(r), big = isOn(r.big);
    const d = mk('div', null, 'card camp' + (stt === 'now' ? ' now' : '') + (stt === 'past' ? ' past' : '') + (big ? ' big' : ''));
    const m = mk('div', range(r) + ' ', 'm');
    if (stt === 'now') m.appendChild(mk('span', '本月', 'tag'));
    if (big) { m.append(' ', mk('span', '大檔', 'tag big')); }
    if (stt === 'past') m.append(' ', mk('span', '已結束', 'tag'));
    d.appendChild(m);
    const nm = mk('div', null, 'nm'); nm.appendChild(mk('b', str(r.name))); d.appendChild(nm);
    if (str(r.note)) d.appendChild(mk('p', str(r.note), 'meta'));
    if (str(r.creative)) {
      d.appendChild(mk('div', '創意主題「' + str(r.creative) + '」', 'cre'));
      if (str(r.desc)) d.appendChild(mk('p', str(r.desc), 'meta'));
    }
    const kv = mk('dl', null, 'kv');
    KV.forEach(function (p) { const v = str(r[p[1]]); if (v) { kv.append(mk('dt', p[0]), mk('dd', v)); } });
    if (kv.children.length) d.appendChild(kv);
    const ppl = mk('div', null, 'ppl');
    PPL.forEach(function (p) { const v = str(r[p[1]]); if (v) { const s = mk('span', null, 'pp'); s.append(mk('b', p[0]), document.createTextNode(v)); ppl.appendChild(s); } });
    if (ppl.children.length) d.appendChild(ppl);
    return d;
  }

  // ───────── 首頁「本月檔期」橫幅 ─────────
  const XMAS26 = {
    l: '2026 年 12 月檔期', n: '✦維格聖誕市集✦',
    d: '\\ 維格聖誕市集 開張啦！/\n🎄🎄🎄\n今年聖誕節，不只交換禮物，\n別忘了為自己準備一份美麗儀式感🎁'
  };
  function drawBanner(list) {
    if (!banner) return;
    const t = today(), tt = t.getTime();
    let cur = null, nxt = null;
    const withDates = list.filter(function (r) { return pd(r.start); });
    const act = withDates.filter(function (r) { return state(r) === 'now'; }).sort(function (a, b) { return pd(b.start) - pd(a.start); });
    if (act.length) cur = { l: range(act[0]), n: str(act[0].name) + (str(act[0].creative) ? '「' + str(act[0].creative) + '」' : '') };
    else if (t.getFullYear() === 2026 && t.getMonth() === 11) cur = XMAS26;      // 2026 年 12 月的聖誕市集（表格沒有 2026 的列）
    const fut = withDates.filter(function (r) { return pd(r.start).getTime() > tt; }).sort(function (a, b) { return pd(a.start) - pd(b.start); });
    if (fut.length) nxt = fut[0];
    banner.textContent = '';
    const head = mk('div'); head.appendChild(mk('span', '本月檔期', 'tag')); head.append(' ');
    head.appendChild(mk('small', cur ? cur.l : (loaded ? '目前沒有登錄檔期' : '資料讀取中…')));
    banner.appendChild(head);
    if (cur) {
      banner.appendChild(mk('div', cur.n, 'nm'));
      if (cur.d) { const p = mk('p', cur.d, 'meta'); p.style.cssText = 'white-space:pre-line;margin:4px 0 8px'; banner.appendChild(p); }
    }
    if (nxt) banner.appendChild(mk('small', '下一檔：' + range(nxt) + ' ' + str(nxt.name) + (str(nxt.creative) ? '「' + str(nxt.creative) + '」' : '')));
  }

  function ensureBar() {
    if (bar) return;
    bar = mk('div', null, 'chips'); bar.style.cssText = 'margin:0 0 8px;grid-column:1/-1';
    const b = mk('button', '🔄 重新讀取', 'chip'); b.type = 'button'; b.onclick = function () { sync(true); };
    note = mk('small', ''); note.style.marginLeft = '8px'; note.setAttribute('role', 'status');
    bar.append(b, note);
    box.parentNode.insertBefore(bar, box);
  }

  function redraw() {
    ensureBar();
    const list = rows();
    drawBanner(list);
    box.textContent = '';
    if (!list.length) {
      box.appendChild(mk('p', failed ? '讀取失敗：' + failed + '（請按「🔄 重新讀取」）' : loaded
        ? '試算表 plan_2027 目前沒有檔期。請在試算表新增，或匯入 plan_2027_匯入.csv。' : '資料讀取中…', 'meta'));
      return;
    }
    list.forEach(function (r) { box.appendChild(card(r)); });
  }

  async function sync(manual) {
    if (syncing) return; syncing = true; ensureBar();
    if (manual) note.textContent = '更新中…';
    try { failed = ''; await Plan.sync(); loaded = true; redraw(); if (manual) note.textContent = '已更新：' + new Date().toLocaleTimeString('zh-TW', { hour12: false }); }
    catch (e) { failed = e.message || '連線失敗'; loaded = true; redraw(); if (manual) note.textContent = '更新失敗：' + failed; }
    finally { syncing = false; }
  }
  const tab = document.querySelector('button[data-t="plan"]'); if (tab) tab.addEventListener('click', function () { sync(false); });
  redraw(); sync(false);
})();
