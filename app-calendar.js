/* app-calendar.js — 推播月曆改讀 Google 試算表（push_calendar 分頁）
 * 放在 index.html 所有 app-*.js 之後載入（app-list.js 之後即可）。
 *
 * 資料：一列＝一則推播。欄位：日期（2026-12-01）、頻道（LINE／FB商家）、主題、文案、設計、狀態、備註
 * 功能：可切換月份、今天標記、點日期看詳細；只在開頁面時讀一次，之後按「🔄 重新讀取」才更新；
 *       資料全部來自試算表（內建的 12 月資料已移除）。
 * 可直接在網頁新增、修改、刪除（會寫回試算表）；也可以直接在試算表編輯，再按「🔄 重新讀取」。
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
  let byKey = {}, loaded = false;

  function parseDate(s) {                                                         // 寬鬆解析：2026-12-01、2026/12/1、2026.12.1
    const m = String(s || '').match(/(\d{4})\s*[\/\-.年]\s*(\d{1,2})\s*[\/\-.月]\s*(\d{1,2})/);
    return m ? { y: +m[1], m: +m[2], d: +m[3] } : null;
  }
  function rebuild() {
    const rows = Pushes.all();
    byKey = {};
    rows.forEach(function (r) {
      const dt = parseDate(r.date); if (!dt) return;
      (byKey[keyOf(dt.y, dt.m, dt.d)] = byKey[keyOf(dt.y, dt.m, dt.d)] || []).push(r);
    });
    Object.keys(byKey).forEach(function (k) { byKey[k].sort(function (a, b) { return String(a.channel).localeCompare(String(b.channel)); }); });
  }
  const isDone = function (r) { return /已發布|完成/.test(String(r.status || '')); };
  const isLine = function (r) { return /line/i.test(String(r.channel || '')); };

  // 給 app-me.js 的「今明兩天輪到我」使用
  window.PushCal = {
    forKey: function (key) { return (byKey[key] || []).slice(); }
  };
  function notifyMe() { try { if (typeof window.renderTodos === 'function') window.renderTodos(); } catch (e) {} }   // 重畫會順便更新「我的提醒」

  // ───────── 畫面 ─────────
  const now = new Date();
  let vy = now.getFullYear(), vm = now.getMonth() + 1, selKey = null;
  const h2 = sec.querySelector('h2');
  const meta = sec.querySelector('p.meta');
  const META_TXT = 'LINE 週二、四新客、週三舊客；商家只貼體驗價方案或案例。✅ 已發布　⏳ 待處理。點日期看完整內容。';
  const nav = document.createElement('div');
  nav.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:8px 0';
  const mk = function (t, fn) { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn-s'; b.textContent = t; b.onclick = fn; return b; };
  const SRC_URL = 'https://docs.google.com/spreadsheets/d/1zYwCYhB9Tf0ECw4fX-mefK3pbdirjApRGoLcMYwdePA/edit?gid=724955509#gid=724955509';
  const src = document.createElement('a');                                     // 開啟資料來源（試算表）
  src.className = 'btn-s'; src.href = SRC_URL; src.target = '_blank'; src.rel = 'noopener noreferrer';
  src.textContent = '📄 開啟資料來源'; src.style.textDecoration = 'none';
  const lab = document.createElement('b'); lab.style.cssText = 'min-width:6.5em;text-align:center';
  const note = document.createElement('small'); note.style.cssText = 'color:var(--mute,#666);flex:1 1 100%';
  const shift = function (n) { vm += n; while (vm < 1) { vm += 12; vy--; } while (vm > 12) { vm -= 12; vy++; } selKey = null; redraw(); };
  nav.append(mk('‹ 上個月', function () { shift(-1); }), lab, mk('下個月 ›', function () { shift(1); }),
    mk('今天', function () { vy = now.getFullYear(); vm = now.getMonth() + 1; selKey = null; redraw(); }),
    mk('🔄 重新讀取', function () { sync(true); }), src, note);
  const addTop = mk('＋ 新增計劃', function () { openForm(null); }); addTop.className = 'btn-p'; addTop.style.cssText = 'padding:6px 12px;font-size:13px';
  nav.insertBefore(addTop, note);
  const calw = sec.querySelector('.calw') || grid;
  calw.parentNode.insertBefore(nav, calw);

  const iso = function (d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  const mkBtn = function (cls, t, fn) { const b = document.createElement('button'); b.type = 'button'; b.className = cls; b.textContent = t; b.onclick = fn; return b; };

  function detail(key, d) {
    full.textContent = '';
    const t = document.createElement('b'); t.textContent = (d.getMonth() + 1) + '/' + d.getDate() + '（' + WN[d.getDay()] + '）'; full.appendChild(t);
    const list = byKey[key] || [];
    if (!list.length) { const s = document.createElement('div'); const sm = document.createElement('small'); sm.textContent = '這天沒有排程'; s.appendChild(sm); full.appendChild(s); }
    list.forEach(function (r) {
      const row = document.createElement('div'); row.style.cssText = 'margin:6px 0;display:flex;flex-wrap:wrap;gap:6px;align-items:flex-start;justify-content:space-between';
      const done = isDone(r);
      let txt;
      if (isLine(r)) txt = '💚 LINE 推播（' + (d.getDay() === 3 ? '舊客' : '新客') + '）：' + r.title + '｜文案：' + (r.writer || '未填') + '｜設計：' + (r.designer || '未填');
      else txt = '🟦 ' + (String(r.channel || '').replace('FB商家', 'FB／商家') || '其他') + '：' + r.title + (r.writer ? '（' + r.writer + '）' : '') + (r.designer ? '｜設計：' + r.designer : '');
      const tx = document.createElement('span'); tx.style.cssText = 'flex:1 1 220px;min-width:0'; tx.textContent = txt + ' ';
      const bd = document.createElement('span'); bd.textContent = done ? '✅ 已發布' : '⏳ 待處理';
      bd.style.cssText = 'display:inline-block;margin-left:4px;padding:1px 8px;border-radius:999px;font-size:13px;white-space:nowrap;' + (done ? 'background:#e6f4ea;color:#1b5e20' : 'background:#fff3e0;color:#8a5200');
      tx.appendChild(bd);
      const acts = document.createElement('span'); acts.style.cssText = 'display:flex;gap:6px;flex:none';
      acts.append(mkBtn('btn-ed', '✏️ 修改', function () { openForm(r); }), mkBtn('btn-rm', '🗑️ 刪除', function () { removeRec(r); }));
      row.append(tx, acts);
      full.appendChild(row);
      if (r.note) { const n = document.createElement('div'); n.style.cssText = 'margin:0 0 6px 1.4em;color:var(--mute,#666);font-size:13px;white-space:pre-wrap'; n.textContent = '備註：' + r.note; full.appendChild(n); }
    });
    const add = mkBtn('btn-p', '＋ 在 ' + (d.getMonth() + 1) + '/' + d.getDate() + ' 新增計劃', function () { openForm(null, iso(d)); });
    add.style.cssText = 'margin-top:8px;padding:8px 14px;font-size:14px';
    full.appendChild(add);
  }

  // ───────── 新增／修改／刪除（寫回試算表 push_calendar；離線時先排隊，連線後自動補送）─────────
  const NAMES = (typeof LOGIN_NAMES !== 'undefined' && Array.isArray(LOGIN_NAMES)) ? LOGIN_NAMES : [];
  let modal = null, editing = null;
  function buildModal() {
    const bg = document.createElement('div'); bg.className = 'modal-bg'; bg.id = 'pcModal';
    bg.setAttribute('role', 'dialog'); bg.setAttribute('aria-modal', 'true');
    const box = document.createElement('div'); box.className = 'modal'; box.style.maxWidth = '520px';
    const hdr = document.createElement('div'); hdr.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px';
    const h = document.createElement('b'); h.id = 'pcTitle'; h.style.fontSize = '16px';
    hdr.append(h, mkBtn('btn-c', '✕ 關閉', function () { closeForm(); }));
    const form = document.createElement('div'); form.style.cssText = 'display:grid;gap:8px;grid-template-columns:minmax(0,1fr) minmax(0,1fr);align-items:start';
    const fld = function (id, label, el, span) {
      const w = document.createElement('label'); w.style.cssText = 'display:flex;flex-direction:column;gap:3px;font-size:13px;color:var(--mute,#666)' + (span ? ';grid-column:1/-1' : '');
      el.id = id; el.style.cssText = 'font:inherit;font-size:15px;padding:8px 10px;border:1px solid var(--lav,#ccc);border-radius:10px;background:var(--bg,#fff);color:var(--ink,#333);width:100%;box-sizing:border-box;margin:0;line-height:1.3' + (el.tagName === 'TEXTAREA' ? '' : ';height:44px;min-height:44px');
      if (el.type === 'date') { el.style.webkitAppearance = 'none'; el.style.appearance = 'none'; el.style.minWidth = '0'; }
      w.append(document.createTextNode(label), el); form.appendChild(w); return el;
    };
    const inp = function (type, ph, max) { const i = document.createElement('input'); i.type = type; if (ph) i.placeholder = ph; if (max) i.maxLength = max; return i; };
    const mkList = function (id, vals) { const dl = document.createElement('datalist'); dl.id = id; vals.forEach(function (v) { const o = document.createElement('option'); o.value = v; dl.appendChild(o); }); return dl; };
    fld('pcDate', '日期（必填）', inp('date'));
    const ch = document.createElement('select');
    [['FB商家', 'FB／商家'], ['LINE', 'LINE']].forEach(function (v) { const o = document.createElement('option'); o.value = v[0]; o.textContent = v[1]; ch.appendChild(o); });
    fld('pcChannel', '頻道', ch);
    fld('pcTitleIn', '主題／內容（必填）', inp('text', '例如：韓肉（12U）1288', 200), true);
    fld('pcWriter', '文案', inp('text', '負責人', 30)).setAttribute('list', 'pcNames');
    fld('pcDesigner', '設計', inp('text', '負責人', 30)).setAttribute('list', 'pcNames');
    const st = document.createElement('select');
    [['', '待處理'], ['已發布', '已發布']].forEach(function (v) { const o = document.createElement('option'); o.value = v[0]; o.textContent = v[1]; st.appendChild(o); });
    fld('pcStatus', '狀態', st, true);
    const nt = document.createElement('textarea'); nt.rows = 3; nt.maxLength = 500; nt.placeholder = '備註（可換行）';
    fld('pcNote', '備註', nt, true);
    form.append(mkList('pcNames', NAMES));
    const err = document.createElement('div'); err.id = 'pcErr'; err.setAttribute('role', 'alert'); err.style.cssText = 'color:#c62828;font-size:13px;min-height:16px;margin-top:6px';
    const ft = document.createElement('div'); ft.style.cssText = 'display:flex;gap:8px;justify-content:flex-end;margin-top:6px';
    ft.append(mkBtn('btn-c', '取消', function () { closeForm(); }), mkBtn('btn-p', '💾 儲存', function () { saveForm(); }));
    box.append(hdr, form, err, ft); bg.appendChild(box); document.body.appendChild(bg);
    bg.addEventListener('mousedown', function (e) { if (e.target === bg) closeForm(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && bg.classList.contains('open')) closeForm(); });
    box.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.isComposing && e.target.tagName === 'INPUT') { e.preventDefault(); saveForm(); } });
    return bg;
  }
  const $m = function (id) { return modal.querySelector('#' + id); };
  function openForm(rec, dateStr) {
    if (!modal) modal = buildModal();
    editing = rec || null;
    $m('pcTitle').textContent = rec ? '✏️ 修改計劃' : '＋ 新增計劃';
    const dt = rec ? parseDate(rec.date) : null;
    const sel = selKey ? selKey.replace(/^(\d+)-(\d+)\/(\d+)$/, function (_, y, m, d) { return y + '-' + pad(m) + '-' + pad(d); }) : '';
    $m('pcDate').value = rec ? (dt ? dt.y + '-' + pad(dt.m) + '-' + pad(dt.d) : '') : (dateStr || sel);
    const chSel = $m('pcChannel'), chv = rec ? String(rec.channel || '').trim() : 'LINE';
    Array.prototype.slice.call(chSel.options).forEach(function (o) { if (o.dataset.tmp) chSel.removeChild(o); });
    if (chv && !Array.prototype.some.call(chSel.options, function (o) { return o.value === chv; })) {   // 舊資料若是其他頻道（如 IG）仍保留，避免被改掉
      const o = document.createElement('option'); o.value = chv; o.textContent = chv; o.dataset.tmp = '1'; chSel.appendChild(o);
    }
    chSel.value = chv || 'FB商家';
    $m('pcTitleIn').value = rec ? (rec.title || '') : '';
    $m('pcWriter').value = rec ? (rec.writer || '') : '';
    $m('pcDesigner').value = rec ? (rec.designer || '') : '';
    $m('pcStatus').value = rec && /已發布|完成/.test(String(rec.status || '')) ? '已發布' : '';
    $m('pcNote').value = rec ? (rec.note || '') : '';
    $m('pcErr').textContent = '';
    modal.classList.add('open'); document.body.style.overflow = 'hidden';
    setTimeout(function () { $m('pcTitleIn').focus(); }, 0);
  }
  function closeForm() { if (modal) { modal.classList.remove('open'); document.body.style.overflow = ''; } editing = null; }
  function saveForm() {
    const date = $m('pcDate').value, title = $m('pcTitleIn').value.trim(), err = $m('pcErr');
    if (!date) { err.textContent = '請選擇日期'; $m('pcDate').focus(); return; }
    if (!title) { err.textContent = '請填寫主題／內容'; $m('pcTitleIn').focus(); return; }
    const rec = {
      date: date, channel: $m('pcChannel').value || 'LINE', title: title,
      writer: $m('pcWriter').value.trim(), designer: $m('pcDesigner').value.trim(),
      status: $m('pcStatus').value, note: $m('pcNote').value.trim()
    };
    if (editing) rec.id = editing.id;
    const dt = parseDate(date);
    if (dt) { vy = dt.y; vm = dt.m; selKey = keyOf(dt.y, dt.m, dt.d); }        // 跳到剛儲存的那一天
    Pushes.upsert(rec);                                                          // 先更新畫面，背景寫回試算表
    closeForm();
    note.textContent = '✅ 已儲存「' + title + '」（寫回試算表中）';
  }
  function removeRec(r) {
    if (!confirm('確定要刪除這則推播嗎？\n' + (r.date || '') + '　' + (r.title || ''))) return;
    Pushes.remove(r.id);
    note.textContent = '🗑️ 已刪除「' + (r.title || '') + '」（寫回試算表中）';
  }

  function redraw() {
    lab.textContent = vy + ' / ' + pad(vm);
    if (h2) { h2.textContent = '📅 ' + vm + ' 月 FB／商家＋LINE 推播月曆 '; const sm = document.createElement('small'); sm.textContent = vy + '/' + pad(vm); h2.appendChild(sm); }
    if (meta) meta.textContent = META_TXT;
    note.textContent = Pushes.all().length ? '' : (loaded ? '試算表的 push_calendar 目前沒有資料，請確認是否已匯入。' : '資料讀取中…（若一直沒有資料，請確認已登入，再按「🔄 重新讀取」）');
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
        const dn = isDone(r);
        x.textContent = (isLine(r) ? '💚 ' : '🟦 ') + r.title + (dn ? ' ✅' : ' ⏳');
        x.title = (dn ? '已發布' : '待處理') + '：' + r.title; if (dn) x.style.opacity = '.6'; c.appendChild(x);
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
    try { await Pushes.sync(); loaded = true; redraw(); if (manual) note.textContent = '已更新：' + new Date().toLocaleTimeString('zh-TW', { hour12: false }); }
    catch (e) { if (manual) note.textContent = '更新失敗：' + e.message; }
  }
  rebuild(); redraw();
  sync(false);                                   // 只在開啟頁面時讀一次；之後需要時按「🔄 重新讀取」
})();
