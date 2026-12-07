/* app-calendar.js — 推播月曆改讀 Google 試算表（push_calendar 分頁）
 * 放在 index.html 所有 app-*.js 之後載入（app-list.js 之後即可）。
 *
 * 資料：一列＝一則推播。欄位：日期（2026-12-01）、頻道（LINE／FB商家）、主題、文案、設計、狀態、備註
 * 功能：可切換月份、今天標記、點日期看詳細；只在開頁面時讀一次，之後按「🔄 重新讀取」才更新；
 *       PM 讀自試算表「PM」欄；
 *       試算表還沒有資料時，暫時顯示網頁內建的 12 月資料（LP／PO），不會變成空白。
 * 第一版為唯讀：要新增或修改，請直接在試算表編輯。
 */
(function () {
  'use strict';
  const grid = document.getElementById('calgrid');
  const full = document.getElementById('calfull');
  const sec = document.getElementById('caltab');
  if (!grid || !full || !sec || typeof createTable !== 'function') return;

  const WN = ['日', '一', '二', '三', '四', '五', '六'];
  const pad = function (n) { return String(n).padStart(2, '0'); };
  const keyOf = function (y, m, d) { return y + '-' + m + '/' + d; };            // 與舊資料同格式：2026-12/1

  // ───────── 資料表 ─────────
  const Pushes = createTable('push_calendar', { onChange: function () { rebuild(); redraw(); notifyMe(); } });
  let byKey = {}, usingStatic = false;

  function parseDate(s) {                                                         // 寬鬆解析：2026-12-01、2026/12/1、2026.12.1
    const m = String(s || '').match(/(\d{4})\s*[\/\-.年]\s*(\d{1,2})\s*[\/\-.月]\s*(\d{1,2})/);
    return m ? { y: +m[1], m: +m[2], d: +m[3] } : null;
  }
  function staticRows() {                                                         // 內建的 LP／PO → 同一種格式
    const out = [];
    const split = function (k) { const m = k.match(/^(\d{4})-(\d+)\/(\d+)$/); return m ? m[1] + '-' + pad(m[2]) + '-' + pad(m[3]) : ''; };
    try { if (typeof LP !== 'undefined') Object.keys(LP).forEach(function (k) { out.push({ date: split(k), channel: 'LINE', title: LP[k].t, writer: LP[k].w || '', designer: LP[k].d || '' }); }); } catch (e) {}
    try { if (typeof PO !== 'undefined') Object.keys(PO).forEach(function (k) { PO[k].forEach(function (p) { out.push({ date: split(k), channel: 'FB商家', title: p[0], writer: p[1] || '', designer: '', pm: '魚' }); }); }); } catch (e) {}
    return out;
  }
  function rebuild() {
    let rows = Pushes.all();
    usingStatic = false;
    if (!rows.length) { const s = staticRows(); if (s.length) { rows = s; usingStatic = true; } }
    byKey = {};
    rows.forEach(function (r) {
      const dt = parseDate(r.date); if (!dt) return;
      (byKey[keyOf(dt.y, dt.m, dt.d)] = byKey[keyOf(dt.y, dt.m, dt.d)] || []).push(r);
    });
    Object.keys(byKey).forEach(function (k) { byKey[k].sort(function (a, b) { return String(a.channel).localeCompare(String(b.channel)); }); });
  }
  const isLine = function (r) { return /line/i.test(String(r.channel || '')); };

  // 給 app-me.js 的「今明兩天輪到我」使用
  window.PushCal = {
    forKey: function (key) { return (byKey[key] || []).slice(); },
    isStatic: function () { return usingStatic; }
  };
  function notifyMe() { try { if (typeof window.renderTodos === 'function') window.renderTodos(); } catch (e) {} }   // 重畫會順便更新「我的提醒」

  // ───────── 畫面 ─────────
  const now = new Date();
  let vy = now.getFullYear(), vm = now.getMonth() + 1, selKey = null;
  const h2 = sec.querySelector('h2');
  const meta = sec.querySelector('p.meta');
  function pmText() {                                                           // 本月各頻道的 PM（取自試算表「PM」欄）
    const pre = vy + '-' + vm + '/', pm = { line: {}, po: {} };
    Object.keys(byKey).forEach(function (k) {
      if (k.indexOf(pre) !== 0) return;
      byKey[k].forEach(function (r) { String(r.pm || '').split(/[、,，\/\s]+/).filter(Boolean).forEach(function (n) { pm[isLine(r) ? 'line' : 'po'][n] = 1; }); });
    });
    const f = function (o) { const a = Object.keys(o); return a.length ? a.join('、') : '未填'; };
    return '📣 FB／商家 PM：' + f(pm.po) + '　📲 LINE PM：' + f(pm.line) + '（在試算表「PM」欄設定）。LINE 週二、四新客、週三舊客；商家只貼體驗價方案或案例。點日期看完整內容。';
  }
  const nav = document.createElement('div');
  nav.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:8px 0';
  const mk = function (t, fn) { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn-s'; b.textContent = t; b.onclick = fn; return b; };
  const lab = document.createElement('b'); lab.style.cssText = 'min-width:6.5em;text-align:center';
  const note = document.createElement('small'); note.style.cssText = 'color:var(--mute,#666);flex:1 1 100%';
  const shift = function (n) { vm += n; while (vm < 1) { vm += 12; vy--; } while (vm > 12) { vm -= 12; vy++; } selKey = null; redraw(); };
  nav.append(mk('‹ 上個月', function () { shift(-1); }), lab, mk('下個月 ›', function () { shift(1); }),
    mk('今天', function () { vy = now.getFullYear(); vm = now.getMonth() + 1; selKey = null; redraw(); }),
    mk('🔄 重新讀取', function () { sync(true); }), note);
  const calw = sec.querySelector('.calw') || grid;
  calw.parentNode.insertBefore(nav, calw);

  function detail(key, d) {
    full.textContent = '';
    const t = document.createElement('b'); t.textContent = (d.getMonth() + 1) + '/' + d.getDate() + '（' + WN[d.getDay()] + '）'; full.appendChild(t);
    const list = byKey[key] || [];
    if (!list.length) { const s = document.createElement('div'); const sm = document.createElement('small'); sm.textContent = '這天沒有排程'; s.appendChild(sm); full.appendChild(s); return; }
    list.forEach(function (r) {
      const row = document.createElement('div'); row.style.margin = '6px 0';
      const done = /已發布|完成/.test(String(r.status || ''));
      let txt;
      if (isLine(r)) txt = '📲 LINE 推播（' + (d.getDay() === 3 ? '舊客' : '新客') + '）：' + r.title + '｜文案：' + (r.writer || '未填') + '｜設計：' + (r.designer || '未填');
      else txt = '📣 ' + (String(r.channel || '').replace('FB商家', 'FB／商家') || '其他') + '：' + r.title + (r.writer ? '（' + r.writer + '）' : '') + (r.designer ? '｜設計：' + r.designer : '');
      row.textContent = (done ? '✅ ' : '') + txt + (r.pm ? '｜PM：' + r.pm : '');
      full.appendChild(row);
      if (r.note) { const n = document.createElement('div'); n.style.cssText = 'margin:0 0 6px 1.4em;color:var(--mute,#666);font-size:13px;white-space:pre-wrap'; n.textContent = '備註：' + r.note; full.appendChild(n); }
    });
  }

  function redraw() {
    lab.textContent = vy + ' / ' + pad(vm);
    if (h2) { h2.textContent = '📅 ' + vm + ' 月 FB／商家＋LINE 推播月曆 '; const sm = document.createElement('small'); sm.textContent = vy + '/' + pad(vm); h2.appendChild(sm); }
    if (meta) meta.textContent = pmText();
    note.textContent = usingStatic ? '⚠️ 試算表的 push_calendar 還沒有資料（或尚未同步），目前顯示網頁內建的 12 月資料。' : '';
    grid.textContent = '';
    ['一', '二', '三', '四', '五', '六', '日'].forEach(function (h) { const x = document.createElement('div'); x.className = 'ch'; x.textContent = '週' + h; grid.appendChild(x); });
    const first = new Date(vy, vm - 1, 1), last = new Date(vy, vm, 0);
    const start = new Date(first); start.setDate(1 - ((first.getDay() + 6) % 7));             // 週一開頭
    const end = new Date(last); end.setDate(last.getDate() + ((7 - last.getDay()) % 7));      // 補到週日
    let selCell = null, todayCell = null, firstCell = null;
    for (const d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      const dd = new Date(d), key = keyOf(dd.getFullYear(), dd.getMonth() + 1, dd.getDate());
      const out = dd.getMonth() !== vm - 1, isToday = dd.toDateString() === now.toDateString();
      const c = document.createElement('div'); c.className = 'cd' + (out ? ' out' : '') + (isToday ? ' today' : '');
      const n = document.createElement('div'); n.className = 'n'; const sp = document.createElement('span');
      sp.textContent = out ? (dd.getMonth() + 1) + '/' + dd.getDate() : dd.getDate(); n.appendChild(sp);
      if (isToday) { const tg = document.createElement('span'); tg.className = 'tag'; tg.textContent = '今天'; n.appendChild(tg); }
      c.appendChild(n);
      (byKey[key] || []).forEach(function (r) {
        const x = document.createElement('span'); x.className = 'pill ' + (isLine(r) ? 'lp' : 'po');
        x.textContent = (isLine(r) ? '📲 ' : '📣 ') + r.title; c.appendChild(x);
      });
      c.onclick = function () { if (selCell) selCell.classList.remove('sel'); selCell = c; selKey = key; c.classList.add('sel'); detail(key, dd); };
      grid.appendChild(c);
      if (isToday) todayCell = c;
      if (!out && dd.getDate() === 1) firstCell = c;
      if (key === selKey) selCell = c;
    }
    const pick = selCell || todayCell || firstCell;
    if (pick) pick.click();
  }

  // ───────── 同步 ─────────
  async function sync(manual) {
    if (typeof Api === 'undefined' || !Api.session()) return;
    try { await Pushes.sync(); if (manual) note.textContent = '已更新：' + new Date().toLocaleTimeString('zh-TW', { hour12: false }); }
    catch (e) { if (manual) note.textContent = '更新失敗：' + e.message; }
  }
  rebuild(); redraw();
  sync(false);                                   // 只在開啟頁面時讀一次；之後需要時按「🔄 重新讀取」
})();
