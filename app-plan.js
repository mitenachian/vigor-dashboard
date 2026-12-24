/* app-plan.js —「🎨 2027 檔期」頁面與首頁「本月檔期」橫幅，改讀 Google 試算表 plan_2027
 * 放在 index.html 其他 app-*.js 之後載入（取代原本寫死在 index.html 的 2027 卡片清單與橫幅程式）。
 * 編輯方式：直接在試算表 plan_2027 分頁新增／修改／刪除列。
 * 欄位：檔期名稱、日程備註、起始日期、結束日期、曝光跑期、綁定優惠券、醫美大主題、醫美導客、PM、SPA、美妝主題、設計、價格審核者、CRM編碼、小抄核對、
 *       大檔（填「是」＝醒目）、創意主題、創意說明、排序、狀態（填「下架」＝隱藏）
 * 「起始／結束日期」用來判斷「本月」標籤與首頁橫幅的「本月檔期／下一檔」（結束日期留白＝沒有結束日）。
 * 另有選填欄位「圖示」（一個 emoji）與「主題色」（#開頭色碼）；沒填會依檔期名稱自動配色。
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

  // ───────── 每個檔期的視覺（圖示＋主題色）─────────
  // 試算表「圖示」「主題色」有填就用填的；沒填就依檔期名稱自動配一組
  const THEMES = [
    [/年終慶/, '🧧', '#c0392b'], [/女王/, '👑', '#b03a7a'], [/母親/, '💐', '#d6486b'], [/體雕/, '🏖️', '#d9722b'],
    [/6\s*月|洗衣/, '🫧', '#1f8a9e'], [/週年|周年/, '🎂', '#7b4fb3'], [/十月|10\s*月/, '🎀', '#e0508c'],
    [/雙\s*11|雙十一/, '🛍️', '#2f5fd0'], [/聖誕/, '🎄', '#2e7d4f']
  ];
  function theme(r) {
    const nm = str(r.name) + ' ' + str(r.creative);
    let ic = '🎨', col = '#6B1F2F';
    for (let i = 0; i < THEMES.length; i++) if (THEMES[i][0].test(nm)) { ic = THEMES[i][1]; col = THEMES[i][2]; break; }
    if (str(r.icon)) ic = str(r.icon).slice(0, 4);
    if (/^#[0-9a-f]{3,8}$/i.test(str(r.color))) col = str(r.color);
    return { icon: ic, color: col };
  }

  // ───────── 樣式 ─────────
  if (!document.getElementById('vgPlanStyle')) {
    const st = document.createElement('style'); st.id = 'vgPlanStyle';
    st.textContent =
      '#camps{grid-template-columns:repeat(auto-fill,minmax(320px,1fr));align-items:start;gap:14px}' +
      '#camps .camp{--c:#6B1F2F;display:flex;flex-direction:column;padding:0;overflow:hidden;border-left:0!important;border-top:5px solid var(--c);' +
      'transition:transform .2s ease,box-shadow .2s ease}' +
      '#camps .camp:hover{transform:translateY(-3px);box-shadow:0 8px 20px rgba(58,31,63,.16)}' +
      '#camps .camp.past{opacity:.66}#camps .camp.past:hover{opacity:1}' +
      '#camps .camp.now{box-shadow:0 0 0 2px var(--c)}' +
      '.camp .chd{display:flex;gap:12px;align-items:center;padding:12px 14px;cursor:pointer;' +
      'background:linear-gradient(120deg,color-mix(in srgb,var(--c) 16%,var(--card,#fff)),color-mix(in srgb,var(--c) 3%,var(--card,#fff)))}' +
      '.camp .em{font-size:40px;line-height:1;flex:none;display:inline-block;transition:transform .35s ease}' +
      '.camp:hover .em{transform:rotate(-12deg) scale(1.18)}' +
      '.camp .hm{min-width:0;flex:1}' +
      '.camp .m{font-size:13px;color:var(--mute,#666);display:flex;flex-wrap:wrap;gap:4px 6px;align-items:center}' +
      '.camp .nm{font-size:19px;margin-top:2px;overflow-wrap:anywhere}.camp .nm b{color:var(--c)}' +
      '.camp .tag.big{background:#c0392b;color:#fff}.camp .tag.cdn{background:var(--c);color:#fff}' +
      '.camp .prog{height:5px;border-radius:99px;background:rgba(0,0,0,.09);margin-top:7px;overflow:hidden}' +
      '.camp .prog i{display:block;height:100%;background:var(--c);border-radius:99px}' +
      '.camp .body{padding:10px 14px 14px;display:flex;flex-direction:column;gap:6px}' +
      '.camp .ppl1{display:flex;flex-wrap:wrap;gap:8px}' +
      '.camp .who{font:inherit;font-size:16px;font-weight:700;padding:5px 15px;border-radius:999px;border:2px solid var(--c);background:color-mix(in srgb,var(--c) 10%,var(--card,#fff));' +
      'color:var(--ink,#222);cursor:pointer;transition:transform .15s,background .15s,color .15s}' +
      '.camp .who:hover{transform:scale(1.06);background:var(--c);color:#fff}' +
      '.camp .who.on{background:var(--c);color:#fff}' +
      '.camp .who small{font-size:12px;font-weight:600;opacity:.75;margin-right:6px}' +
      '.camp .cre{font-weight:700;margin-top:2px;color:var(--c)}' +
      '.camp .one{font-size:13px;color:var(--mute,#666);overflow-wrap:anywhere}' +
      '.camp .more{align-self:flex-start;font:inherit;font-size:13px;font-weight:600;color:var(--c);background:none;border:0;padding:4px 0;cursor:pointer}' +
      '.camp .det{display:grid;grid-template-rows:0fr;transition:grid-template-rows .25s ease}.camp.open .det{grid-template-rows:1fr}' +
      '.camp .det>div{overflow:hidden;min-height:0}' +
      '.camp .kv{display:grid;grid-template-columns:5.6em 1fr;gap:3px 8px;font-size:13px;margin:6px 0 0}' +
      '.camp .kv dt{color:var(--mute,#666);margin:0}.camp .kv dd{margin:0;white-space:pre-line;overflow-wrap:anywhere}' +
      '.camp .ppl{display:flex;flex-wrap:wrap;gap:4px;padding-top:10px}' +
      '.camp .pp{font-size:12px;padding:2px 9px;border-radius:999px;background:var(--accbg,#EFE8F6);white-space:nowrap}' +
      '.camp .pp b{color:var(--mute,#666);font-weight:600;margin-right:3px}' +
      '#planBar .chip.on{background:var(--acc,#800020);color:#fff}' +
      '@media (prefers-reduced-motion:reduce){#camps .camp,.camp .em,.camp .det,.camp .who{transition:none!important}#camps .camp:hover{transform:none}.camp:hover .em{transform:none}}';
    document.head.appendChild(st);
  }

  // ───────── 卡片 ─────────
  const KV = [['曝光跑期', 'period'], ['醫美大主題', 'theme'], ['醫美導客', 'guide'], ['SPA', 'spa'], ['美妝主題', 'beauty'], ['綁定優惠券', 'coupon']];
  const PPL = [['價格審核', 'price'], ['CRM', 'crm'], ['小抄核對', 'proof']];
  const OPEN = new Set(), SEEN = new Set();               // 使用者展開過的卡片（重畫時保留）、已經套用過預設的卡片
  let fState = 'all', fWho = '';                          // 篩選：狀態、人員
  const tokens = function (v) { return str(v).split(/[\/、,，\s]+/).filter(Boolean); };
  const key = function (r) { return r.id || r.name; };

  function card(r, redrawFn) {
    const stt = state(r), big = isOn(r.big), th = theme(r), k = key(r);
    if (!SEEN.has(k)) { SEEN.add(k); if (stt === 'now') OPEN.add(k); }   // 預設只展開「本月」的檔期
    const d = mk('div', null, 'card camp' + (stt === 'now' ? ' now' : '') + (stt === 'past' ? ' past' : '') + (big ? ' big' : '') + (OPEN.has(k) ? ' open' : ''));
    d.style.setProperty('--c', th.color);

    const hd = mk('div', null, 'chd'); hd.setAttribute('role', 'button'); hd.tabIndex = 0; hd.setAttribute('aria-expanded', OPEN.has(k) ? 'true' : 'false');
    const em = mk('span', th.icon, 'em'); em.setAttribute('aria-hidden', 'true');
    const hm = mk('div', null, 'hm');
    const m = mk('div', null, 'm'); m.appendChild(mk('span', range(r)));
    if (stt === 'now') m.appendChild(mk('span', '本月', 'tag'));
    if (big) m.appendChild(mk('span', '大檔', 'tag big'));
    if (stt === 'past') m.appendChild(mk('span', '已結束', 'tag'));
    const s = pd(r.start), e = pd(r.end), t = today();
    if (stt === 'future' && s) { const n = Math.round((s - t) / 86400000); m.appendChild(mk('span', n <= 1 ? (n === 1 ? '明天開始' : '今天開始') : '還有 ' + n + ' 天', 'tag cdn')); }
    if (stt === 'now' && e) { const n = Math.round((e - t) / 86400000); m.appendChild(mk('span', n === 0 ? '今天結束' : '剩 ' + n + ' 天', 'tag cdn')); }
    hm.appendChild(m);
    const nm = mk('div', null, 'nm'); nm.appendChild(mk('b', str(r.name))); hm.appendChild(nm);
    if (str(r.note)) hm.appendChild(mk('div', str(r.note), 'm'));
    if (stt === 'now' && s && e && e > s) {
      const pct = Math.max(0, Math.min(100, Math.round((t - s) / (e - s) * 100)));
      const pr = mk('div', null, 'prog'); pr.setAttribute('role', 'progressbar'); pr.setAttribute('aria-valuenow', String(pct)); pr.setAttribute('aria-label', '檔期進度');
      const bar = mk('i'); bar.style.width = pct + '%'; pr.appendChild(bar); hm.appendChild(pr);
    }
    hd.append(em, hm); d.appendChild(hd);

    const body = mk('div', null, 'body');
    const p1 = mk('div', null, 'ppl1');                                  // PM、設計：放在上方、字大一點，點一下＝只看這個人的檔期
    [['PM', r.pm], ['設計', r.designer]].forEach(function (p) {
      if (!str(p[1])) return;
      const b = mk('button', null, 'who' + (fWho && tokens(p[1]).indexOf(fWho) >= 0 ? ' on' : '')); b.type = 'button';
      b.append(mk('small', p[0]), document.createTextNode(str(p[1])));
      b.title = '點一下：只看「' + tokens(p[1]).join('、') + '」相關的檔期';
      b.onclick = function () { const tk = tokens(p[1]); fWho = (tk.indexOf(fWho) >= 0 && fWho) ? '' : tk[0]; redrawFn(); };
      p1.appendChild(b);
    });
    if (p1.children.length) body.appendChild(p1);
    if (str(r.creative)) body.appendChild(mk('div', '創意主題「' + str(r.creative) + '」', 'cre'));
    const one = str(r.theme).split('\n')[0]; if (one) body.appendChild(mk('div', '🏷 ' + one, 'one'));

    const more = mk('button', null, 'more'); more.type = 'button';
    const det = mk('div', null, 'det'), inner = mk('div');
    if (str(r.creative) && str(r.desc)) inner.appendChild(mk('p', str(r.desc), 'meta'));
    const kv = mk('dl', null, 'kv');
    KV.forEach(function (p) { const v = str(r[p[1]]); if (v) kv.append(mk('dt', p[0]), mk('dd', v)); });
    if (kv.children.length) inner.appendChild(kv);
    const ppl = mk('div', null, 'ppl');
    PPL.forEach(function (p) { const v = str(r[p[1]]); if (v) { const sp = mk('span', null, 'pp'); sp.append(mk('b', p[0]), document.createTextNode(v)); ppl.appendChild(sp); } });
    if (ppl.children.length) inner.appendChild(ppl);
    det.appendChild(inner);
    const hasDet = inner.children.length > 0;
    const sync = function () { const o = d.classList.contains('open'); more.textContent = o ? '▴ 收合企劃細節' : '▾ 看企劃細節'; hd.setAttribute('aria-expanded', o ? 'true' : 'false'); det.style.visibility = o ? '' : 'hidden'; };
    const toggle = function () { if (!hasDet) return; d.classList.toggle('open'); if (d.classList.contains('open')) OPEN.add(k); else OPEN.delete(k); sync(); };
    more.onclick = toggle; hd.onclick = toggle;
    hd.onkeydown = function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); toggle(); } };
    sync();
    if (hasDet) { body.append(more, det); } else { body.appendChild(det); }
    d.appendChild(body);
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

  let chipsBox = null;
  function ensureBar() {
    if (bar) return;
    bar = mk('div', null, 'chips'); bar.id = 'planBar'; bar.style.cssText = 'margin:0 0 10px;align-items:center';
    chipsBox = mk('span'); chipsBox.style.cssText = 'display:contents';
    const open = mk('button', '展開全部', 'chip'); open.type = 'button'; open.onclick = function () { rows().forEach(function (r) { OPEN.add(key(r)); SEEN.add(key(r)); }); redraw(); };
    const shut = mk('button', '收合全部', 'chip'); shut.type = 'button'; shut.onclick = function () { OPEN.clear(); rows().forEach(function (r) { SEEN.add(key(r)); }); redraw(); };
    const b = mk('button', '🔄 重新讀取', 'chip'); b.type = 'button'; b.onclick = function () { sync(true); };
    note = mk('small', ''); note.style.marginLeft = '8px'; note.setAttribute('role', 'status');
    bar.append(chipsBox, open, shut, b, note);
    box.parentNode.insertBefore(bar, box);
  }
  const FILTERS = [['all', '全部'], ['now', '🎯 進行中'], ['future', '⏳ 未開始'], ['past', '✅ 已結束'], ['big', '🔥 大檔']];
  const passes = function (r) {
    if (fWho && tokens(r.pm).concat(tokens(r.designer)).indexOf(fWho) < 0) return false;
    if (fState === 'all') return true;
    if (fState === 'big') return isOn(r.big);
    return state(r) === fState;
  };

  function redraw() {
    ensureBar();
    const list = rows();
    drawBanner(list);
    const cnt = function (f) { return list.filter(function (r) { return f === 'all' ? true : f === 'big' ? isOn(r.big) : state(r) === f; }).length; };
    chipsBox.textContent = '';
    if (list.length) {
      FILTERS.forEach(function (f) {
        const c = mk('button', f[1] + '（' + cnt(f[0]) + '）', 'chip' + (fState === f[0] ? ' on' : '')); c.type = 'button';
        c.onclick = function () { fState = f[0]; redraw(); }; chipsBox.appendChild(c);
      });
      if (fWho) { const c = mk('button', '👤 ' + fWho + ' ✕', 'chip on'); c.type = 'button'; c.title = '取消人員篩選'; c.onclick = function () { fWho = ''; redraw(); }; chipsBox.appendChild(c); }
    }
    box.textContent = '';
    if (!list.length) {
      box.appendChild(mk('p', failed ? '讀取失敗：' + failed + '（請按「🔄 重新讀取」）' : loaded
        ? '試算表 plan_2027 目前沒有檔期。請在試算表新增，或匯入 plan_2027_匯入.csv。' : '資料讀取中…', 'meta'));
      return;
    }
    const shown = list.filter(passes);
    if (!shown.length) { box.appendChild(mk('p', '沒有符合條件的檔期，請換一個篩選。', 'meta')); return; }
    shown.forEach(function (r) { box.appendChild(card(r, redraw)); });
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
