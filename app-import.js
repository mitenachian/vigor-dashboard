/* app-import.js — 工作任務：匯入 CSV
 * 放在 index.html 其他 app-*.js 之後載入。
 *
 * 流程：📥 匯入 → 選 CSV → 「預覽」（此時完全沒有寫入）→ 確認匯入 N 筆 → 完成（5 分鐘內可「復原匯入」）
 *
 * 防呆：只收 .csv、1 MB 內、最多 200 筆；用標題列對欄位（分類／任務／負責人／期限），標題不對就停下；
 *       任務必填；負責人必須是成員（空白＝all）；期限看得懂才收；重複的預設略過；範例列自動略過；
 *       UTF-8 與 Excel 的 Big5 都能讀；所有內容只當純文字；後端再驗一次並「全部成功或全部失敗」，
 *       同一次匯入重送不會重複寫入。
 * 只做一件事：寫進 workspace_todos（後端 bulk_insert）。其他功能一律不動。
 */
(function () {
  'use strict';

  const MAX_BYTES = 1024 * 1024, MAX_ROWS = 200, UNDO_MS = 5 * 60 * 1000;
  const CAP = { category: 20, task: 120, owner: 20, due: 20 };
  const LAST_KEY = 'vigor_imp_last';
  const NAMES = (typeof LOGIN_NAMES !== 'undefined' && Array.isArray(LOGIN_NAMES)) ? LOGIN_NAMES.slice() : ['雅', '魚', '櫻', '熙', 'A', '幼', '曾', '海', '君', '瓅', '曼', '玖'];
  const EVERYONE = ['all', '全員', '全部', '所有人', '全體', '大家'];
  const HEAD = {
    category: ['分類', '類別', 'category'],
    task: ['任務', '待辦', '事項', '任務內容', 'task'],
    owner: ['負責人', '負責', 'owner'],
    due: ['期限', '截止', '截止日', '到期日', 'due']
  };

  const $ = function (id) { return document.getElementById(id); };
  const el = function (tag, cls, txt) { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const nk = function (s) { return String(s == null ? '' : s).normalize('NFKC'); };
  const clean = function (s) { return nk(s).replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim(); };

  // ───────── CSV 解析（支援引號、引號內逗號與換行、BOM、逗號／分號／Tab）─────────
  function parseCsv(text) {
    if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);
    const first = text.split(/\r?\n/, 1)[0];
    const cnt = function (c) { return first.split(c).length; };
    const delim = cnt('\t') > cnt(',') ? '\t' : (cnt(';') > cnt(',') ? ';' : ',');
    const rows = []; let row = [], cell = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) {
        if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
        else cell += c;
      } else if (c === '"' && cell === '') q = true;
      else if (c === delim) { row.push(cell); cell = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(cell); cell = ''; rows.push(row); row = [];
        if (rows.length > 5000) throw new Error('檔案列數過多');
      } else cell += c;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }

  // 貼上的文字：去掉 ``` 外框；Markdown 表格（| 分類 | 任務 |）轉成列；其餘（CSV、Tab、分號）交給 parseCsv
  function parseText(text) {
    text = String(text).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim();
    text = text.replace(/^```[^\n]*\n/, '').replace(/\n```\s*$/, '').trim();
    const lines = text.split('\n').filter(function (l) { return l.trim() !== ''; });
    if (lines.length && /^\s*\|/.test(lines[0])) {
      return lines.filter(function (l) { return !/^\s*\|?[\s:|\-]+\|?\s*$/.test(l) || /[^\s:|\-]/.test(l); })
        .map(function (l) { return l.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(function (c) { return c.trim(); }); });
    }
    return parseCsv(text);
  }

  function decode(buf) {
    const TD = window.TextDecoder || (typeof TextDecoder !== 'undefined' ? TextDecoder : null);
    if (!TD) throw new Error('這個瀏覽器無法讀取檔案，請換用較新的瀏覽器');
    try { return new TD('utf-8', { fatal: true }).decode(buf); }
    catch (e) { /* 不是 UTF-8 → 多半是 Excel 另存的 Big5 */ }
    try { return new TD('big5').decode(buf); } catch (e) { throw new Error('無法判讀檔案文字編碼，請另存成「CSV UTF-8」再試'); }
  }

  // ───────── 欄位檢查 ─────────
  function normDue(s) {                              // 回傳 {ok, text}；空白＝ok 且空字串
    const t = clean(s);
    if (!t) return { ok: true, text: '' };
    const m = t.match(/^(?:(\d{4})\s*[\/\-.年]\s*)?(\d{1,2})\s*[\/\-.月]\s*(\d{1,2})\s*日?$/);
    if (!m) return { ok: false, text: t };
    const mo = +m[2], d = +m[3], y = m[1] ? +m[1] : null;
    const chk = new Date(y || 2024, mo - 1, d);      // 沒寫年份用閏年檢查，2/29 不會被誤判
    if (chk.getMonth() !== mo - 1 || chk.getDate() !== d) return { ok: false, text: t };
    return { ok: true, text: (!y || y === new Date().getFullYear()) ? mo + '/' + d : y + '/' + mo + '/' + d };
  }
  function normOwner(s) {                            // 回傳 {ok, text, bad}
    const t = clean(s);
    if (!t) return { ok: true, text: 'all', filled: true };
    const toks = t.split(/[、,，\/\s]+/).filter(Boolean), out = [];
    for (let i = 0; i < toks.length; i++) {
      const low = toks[i].toLowerCase();
      if (EVERYONE.indexOf(low) >= 0) { out.push('all'); continue; }
      const chars = Array.from(toks[i]).map(function (c) { return c.toUpperCase(); });
      for (let j = 0; j < chars.length; j++) if (NAMES.indexOf(chars[j]) < 0) return { ok: false, text: t, bad: chars[j] };
      out.push(chars.join(''));
    }
    return { ok: true, text: out.join('、') };
  }
  const dupKey = function (task, owner, due) { return [clean(task).toLowerCase(), clean(owner).toLowerCase(), normDue(due).text.toLowerCase()].join('|'); };

  function analyze(parsed) {
    if (!parsed.length) return { fatal: '檔案是空的' };
    const head = parsed[0].map(function (h) { return nk(h).replace(/\s+/g, '').toLowerCase(); });
    const idx = {};
    Object.keys(HEAD).forEach(function (k) { idx[k] = head.findIndex(function (h) { return HEAD[k].indexOf(h) >= 0; }); });
    if (idx.task < 0) return { fatal: '找不到「任務」欄。第一列必須是標題：分類、任務、負責人、期限（可）。目前讀到的標題：' + (parsed[0].map(clean).filter(Boolean).join('、') || '（空白）') };
    const data = parsed.slice(1).map(function (r, i) { return { r: r, line: i + 2 }; })
      .filter(function (o) { return o.r.some(function (c) { return clean(c) !== ''; }); });
    if (!data.length) return { fatal: '檔案只有標題列，沒有任何任務' };
    if (data.length > MAX_ROWS) return { fatal: '一次最多匯入 ' + MAX_ROWS + ' 筆，這個檔案有 ' + data.length + ' 筆，請分成幾個檔案。' };

    const existing = new Set((typeof TODOS !== 'undefined' && Array.isArray(TODOS) ? TODOS : []).map(function (x) { return dupKey(x.task, x.owner, x.due); }));
    const seen = new Set();
    const items = data.map(function (o) {
      const get = function (k) { return idx[k] >= 0 ? o.r[idx[k]] : ''; };
      const it = { line: o.line, status: 'ok', notes: [], category: '', task: '', owner: '', due: '' };
      const rawTask = clean(get('task'));
      it.task = rawTask;
      if (!rawTask) { it.status = 'err'; it.notes.push('缺少任務內容'); }
      else if (/^範例[：:]/.test(rawTask)) { it.status = 'skip'; it.notes.push('範例列，已略過'); }
      if (rawTask.length > CAP.task) { it.task = rawTask.slice(0, CAP.task); it.notes.push('任務超過 ' + CAP.task + ' 字，已截斷'); }
      const cat = clean(get('category'));
      it.category = cat ? cat.slice(0, CAP.category) : '一般待辦';
      if (cat.length > CAP.category) it.notes.push('分類超過 ' + CAP.category + ' 字，已截斷');
      if (!cat) it.notes.push('分類空白，已填「一般待辦」');
      const ow = normOwner(get('owner'));
      if (!ow.ok) { it.status = it.status === 'ok' ? 'err' : it.status; it.owner = ow.text; it.notes.push('負責人「' + ow.bad + '」不在成員名單（成員：' + NAMES.join('、') + '，或寫 all）'); }
      else { it.owner = ow.text.slice(0, CAP.owner); if (ow.filled) it.notes.push('負責人空白，已填 all'); }
      const du = normDue(get('due'));
      if (!du.ok) { it.status = it.status === 'ok' ? 'err' : it.status; it.due = du.text; it.notes.push('期限「' + du.text + '」看不懂（請寫 12/15 或 2026-12-15）'); }
      else it.due = du.text;
      if (it.status === 'ok') {
        const key = dupKey(it.task, it.owner, it.due);
        if (existing.has(key)) { it.status = 'dup'; it.notes.push('清單中已有相同任務'); }
        else if (seen.has(key)) { it.status = 'dup'; it.notes.push('與檔案中前面的列重複'); }
        seen.add(key);
      }
      return it;
    });
    const extra = parsed[0].filter(function (h, i) { return clean(h) && [idx.category, idx.task, idx.owner, idx.due].indexOf(i) < 0; }).map(clean);
    return { items: items, extra: extra };
  }

  const newImportId = function () { return 'imp-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); };   // 同一批資料重送用同一個編號，後端不會重複寫入

  // ───────── 面板 ─────────
  let modal = null, body = null, busy = false, state = null;
  const STY = 'font:inherit;border:1px solid var(--lav,#ccc);border-radius:10px;background:var(--bg,#fff);color:var(--ink,#333)';

  function buildModal() {
    const bg = el('div', 'modal-bg'); bg.id = 'tdImpModal';
    bg.setAttribute('role', 'dialog'); bg.setAttribute('aria-modal', 'true'); bg.setAttribute('aria-label', '匯入工作任務');
    const box = el('div', 'modal'); box.style.maxWidth = '860px'; box.style.width = 'min(96vw,860px)';
    const hdr = el('div'); hdr.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px';
    const h = el('b', '', '📥 匯入工作任務'); h.style.fontSize = '16px';
    const x = el('button', 'btn-c', '✕ 關閉'); x.type = 'button'; x.onclick = close;
    hdr.append(h, x);
    body = el('div'); box.append(hdr, body); bg.appendChild(box); document.body.appendChild(bg);
    bg.addEventListener('mousedown', function (e) { if (e.target === bg && !busy) close(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && bg.classList.contains('open') && !busy) close(); });
    return bg;
  }
  function open() {
    if (!modal) modal = buildModal();
    state = null; lastText = ''; stepPick();
    modal.classList.add('open'); document.body.style.overflow = 'hidden';
  }
  function close() { if (modal) modal.classList.remove('open'); document.body.style.overflow = ''; }
  const mkBtn = function (cls, t, fn) { const b = el('button', cls, t); b.type = 'button'; b.onclick = fn; return b; };

  // 步驟一：選檔
  function stepPick(err) {
    body.textContent = '';
    const p = el('div'); p.style.cssText = 'font-size:14px;line-height:1.7';
    p.append(el('div', '', '1. 將會議記錄貼到 GPT 整理行銷會議記錄的工具對話中。'));
    p.append(el('div', '', '2. 複製 GPT 整理好的內容，貼到下方的框裡（也可以選擇下載好的 CSV 檔案）。'));
    p.append(el('div', '', '3. 按「預覽」，確認沒問題才會寫入。'));
    const tip = el('div', '', '欄位：分類、任務（必填）、負責人（空白＝all）、期限（如 12/15）。第一列要有標題。一次最多 ' + MAX_ROWS + ' 筆。');
    tip.style.cssText = 'color:var(--mute,#666);font-size:13px;margin-top:4px';
    const ta = el('textarea'); ta.id = 'tdImpText'; ta.rows = 7; ta.spellcheck = false;
    ta.placeholder = '分類,任務,負責人,期限\n醫美,更新 12 月素材,魚,12/20\n（把 GPT 整理好的內容貼在這裡；也可以直接貼從 Excel／Google 試算表複製的表格）';
    ta.style.cssText = STY + ';width:100%;box-sizing:border-box;padding:8px 10px;margin-top:10px;resize:vertical;font-family:inherit;font-size:14px;line-height:1.5';
    const row = el('div'); row.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:10px 0';
    const go = mkBtn('btn-p', '🔍 預覽', function () { onText(ta.value); }); go.id = 'tdImpPreview';
    const or = el('span', '', '或'); or.style.cssText = 'color:var(--mute,#666);font-size:13px';
    const file = el('input'); file.type = 'file'; file.accept = '.csv,text/csv'; file.id = 'tdImpFile';
    file.style.cssText = STY + ';padding:6px;flex:1 1 200px;min-width:0';
    file.onchange = function () { if (file.files && file.files[0]) onFile(file.files[0]); };
    row.append(go, or, file);
    const e = el('div', '', err || ''); e.id = 'tdImpErr'; e.setAttribute('role', 'alert'); e.style.cssText = 'color:#c62828;font-size:14px;white-space:pre-wrap;min-height:18px';
    body.append(p, tip, ta, row, e);
    ta.value = lastText;                                          // 回上一步或出錯時，貼過的內容還在，不用重貼
  }

  let lastText = '';
  function onText(t) {
    t = String(t || '');
    lastText = t;
    if (!t.trim()) return stepPick('請先把內容貼在上方的框裡。');
    if (t.length > MAX_BYTES) return stepPick('內容太長（超過 1 MB），請分成幾次貼上。');
    let res;
    try { res = analyze(parseText(t)); } catch (e) { return stepPick(e.message || '無法解析貼上的內容'); }
    if (res.fatal) return stepPick(res.fatal);
    state = { items: res.items, extra: res.extra, name: '貼上的內容', dup: false, importId: newImportId() };
    stepPreview();
  }

  function onFile(f) {
    const name = String(f.name || '');
    if (/\.xlsx?$/i.test(name)) return stepPick('這是 Excel 檔，請先另存成 CSV（Excel：另存新檔 → CSV UTF-8）再選擇。');
    if (!/\.csv$/i.test(name) && f.type !== 'text/csv') return stepPick('只能匯入 CSV 檔（副檔名 .csv）。');
    if (f.size > MAX_BYTES) return stepPick('檔案太大（' + Math.ceil(f.size / 1024) + ' KB），上限 1 MB。');
    if (!f.size) return stepPick('檔案是空的。');
    const rd = new FileReader();
    rd.onerror = function () { stepPick('讀取檔案失敗，請重新選擇。'); };
    rd.onload = function () {
      let res;
      try { res = analyze(parseCsv(decode(rd.result))); } catch (e) { return stepPick(e.message || '無法解析這個檔案'); }
      if (res.fatal) return stepPick(res.fatal);
      state = { items: res.items, extra: res.extra, name: name, dup: false, importId: newImportId() };
      stepPreview();
    };
    rd.readAsArrayBuffer(f);
  }

  // 步驟二：預覽
  const LABEL = { ok: ['可匯入', '#1b5e20', '#e6f4ea'], dup: ['重複', '#8a5200', '#fff3e0'], err: ['有問題', '#b71c1c', '#fdecea'], skip: ['略過', '#555', '#eee'] };
  function countOf(st) { return state.items.filter(function (i) { return i.status === st; }).length; }
  function importable() { return state.items.filter(function (i) { return i.status === 'ok' || (state.dup && i.status === 'dup'); }); }

  function stepPreview() {
    body.textContent = '';
    const nOk = countOf('ok'), nDup = countOf('dup'), nErr = countOf('err'), nSkip = countOf('skip');
    const sum = el('div'); sum.style.cssText = 'font-size:14px;margin-bottom:6px';
    sum.textContent = (state.name === '貼上的內容' ? '貼上的內容' : '檔案「' + state.name + '」') + ' 共 ' + state.items.length + ' 筆：可匯入 ' + nOk + '、重複 ' + nDup + '、有問題 ' + nErr + (nSkip ? '、略過 ' + nSkip : '') + '。這是預覽，還沒有寫入任何資料。';
    body.appendChild(sum);
    if (state.extra.length) { const w = el('div', '', 'ℹ️ 這些欄位不在匯入範圍，已忽略：' + state.extra.join('、')); w.style.cssText = 'font-size:13px;color:var(--mute,#666);margin-bottom:6px'; body.appendChild(w); }
    if (nErr) { const w = el('div', '', '⚠️ 「有問題」的列不會被匯入。你可以先匯入其他列，之後修正檔案再匯入這幾列。'); w.style.cssText = 'font-size:13px;color:#b71c1c;margin-bottom:6px'; body.appendChild(w); }

    const wrap = el('div'); wrap.style.cssText = 'max-height:min(48vh,420px);overflow:auto;border:1px solid var(--line,#eee);border-radius:10px';
    const tb = el('table'); tb.style.cssText = 'width:100%;border-collapse:collapse;font-size:13px;min-width:640px';
    const th = el('tr');
    ['列', '狀態', '分類', '任務', '負責人', '期限', '說明'].forEach(function (t) {
      const c = el('th', '', t); c.style.cssText = 'text-align:left;padding:6px 8px;position:sticky;top:0;background:var(--accbg,#EFE8F6);white-space:nowrap'; th.appendChild(c);
    });
    tb.appendChild(th);
    state.items.forEach(function (it) {
      const tr = el('tr'); const L = LABEL[it.status];
      tr.style.cssText = 'border-top:1px solid var(--line,#eee);' + (it.status === 'err' ? 'background:#fff5f4' : (it.status === 'dup' || it.status === 'skip') ? 'opacity:.7' : '');
      const cells = [String(it.line), null, it.category, it.task, it.owner, it.due, it.notes.join('；')];
      cells.forEach(function (t, i) {
        const c = el('td'); c.style.cssText = 'padding:6px 8px;vertical-align:top;' + (i === 3 ? 'min-width:180px;overflow-wrap:anywhere' : i === 6 ? 'min-width:160px;overflow-wrap:anywhere;color:var(--mute,#666)' : 'white-space:nowrap');
        if (i === 1) { const b = el('span', '', L[0]); b.style.cssText = 'display:inline-block;padding:1px 8px;border-radius:999px;font-size:13px;white-space:nowrap;color:' + L[1] + ';background:' + L[2]; c.appendChild(b); }
        else c.textContent = t;
        tr.appendChild(c);
      });
      tb.appendChild(tr);
    });
    wrap.appendChild(tb); body.appendChild(wrap);

    if (nDup) {
      const lab = el('label'); lab.style.cssText = 'display:flex;gap:8px;align-items:center;justify-content:flex-start;font-size:14px;margin-top:8px;cursor:pointer';
      const cb = el('input'); cb.type = 'checkbox'; cb.checked = state.dup;
      cb.style.cssText = 'width:18px;height:18px;min-width:18px;flex:none;margin:0;padding:0';
      lab.append(cb, document.createTextNode('也匯入「重複」的 ' + nDup + ' 筆'));
      body.appendChild(lab);
      cb.onchange = function () { state.dup = cb.checked; state.importId = newImportId(); ok.textContent = okText(); ok.disabled = !importable().length; };
    }
    const err = el('div'); err.id = 'tdImpErr'; err.setAttribute('role', 'alert'); err.style.cssText = 'color:#c62828;font-size:14px;min-height:18px;margin-top:6px;white-space:pre-wrap';
    const ft = el('div'); ft.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end;margin-top:6px';
    const okText = function () { const n = importable().length; return '✅ 確認匯入 ' + n + ' 筆'; };
    const ok = mkBtn('btn-p', okText(), function () { commit(ok, err); });
    ok.disabled = !importable().length; ok.id = 'tdImpOk';
    ft.append(mkBtn('btn-c', '重新選擇檔案', function () { if (!busy) stepPick(); }), mkBtn('btn-c', '取消', function () { if (!busy) close(); }), ok);
    body.append(err, ft);
  }

  // 步驟三：寫入
  async function commit(btn, err) {
    if (busy) return;
    const list = importable();
    if (!list.length) return;
    if (typeof Api === 'undefined' || !Api.session || !Api.session()) { err.textContent = '請先登入再匯入。'; return; }
    busy = true; btn.disabled = true; btn.textContent = '寫入中，請稍候…'; err.textContent = '';
    try {
      const importId = state.importId;
      const rows = list.map(function (i) { return { category: i.category, task: i.task, owner: i.owner, due: i.due }; });
      const j = await Api.post({ action: 'bulk_insert', table: 'todos', importId: importId, rows: rows });
      const last = { ids: j.ids || [], at: Date.now(), n: (j.ids || []).length };
      try { localStorage.setItem(LAST_KEY, JSON.stringify(last)); } catch (e) {}
      refreshUndo();
      try { if (typeof Todos !== 'undefined') await Todos.sync(); } catch (e) { /* 稍後輪詢也會補上 */ }
      stepDone(last.n, state.items.length - last.n);
    } catch (e) {
      const m = String(e && e.message || e);
      err.textContent = /未知的 action/.test(m) ? '後端還沒更新：請先把新的 Code.gs 貼進 Apps Script 並重新部署（部署 → 管理部署作業 → 新版本）。'
        : '匯入失敗，資料沒有寫入：' + m + '\n（若是連線問題，可以直接再按一次「確認匯入」，同一批資料不會重複寫入）';
      btn.disabled = false; btn.textContent = '✅ 確認匯入 ' + list.length + ' 筆';
    } finally { busy = false; }
  }

  function stepDone(n, skipped) {
    body.textContent = '';
    const t = el('div', '', '✅ 已匯入 ' + n + ' 筆任務' + (skipped > 0 ? '（略過 ' + skipped + ' 筆）' : '') + '。'); t.style.cssText = 'font-size:16px;font-weight:600;margin:8px 0';
    const d = el('div', '', '工作任務清單預設可能只顯示「我的」，若沒看到剛匯入的項目，請切換到「全部」。如果匯入錯了，5 分鐘內可以按「↩ 復原匯入」整批移除。');
    d.style.cssText = 'font-size:14px;color:var(--mute,#666);line-height:1.7';
    const ft = el('div'); ft.style.cssText = 'display:flex;gap:8px;justify-content:flex-end;margin-top:12px';
    ft.append(mkBtn('btn-c', '↩ 復原這次匯入', function () { undo(); }), mkBtn('btn-p', '完成', close));
    body.append(t, d, ft);
  }

  // ───────── 復原（5 分鐘內）─────────
  function lastImport() {
    try { const v = JSON.parse(localStorage.getItem(LAST_KEY)); if (v && v.ids && v.ids.length && Date.now() - v.at < UNDO_MS) return v; } catch (e) {}
    return null;
  }
  async function undo() {
    const v = lastImport(); if (!v || busy) return;
    if (!confirm('確定要復原剛剛匯入的 ' + v.n + ' 筆任務嗎？這些任務會被移除（在試算表中標記為已刪除）。')) return;
    busy = true;
    try {
      await Api.post({ action: 'bulk_delete', table: 'todos', ids: v.ids });
      try { localStorage.removeItem(LAST_KEY); } catch (e) {}
      try { if (typeof Todos !== 'undefined') await Todos.sync(); } catch (e) {}
      refreshUndo(); close();
      alert('已復原，移除 ' + v.n + ' 筆任務。');
    } catch (e) { alert('復原失敗：' + (e && e.message || e)); }
    finally { busy = false; }
  }
  let undoBtn = null;
  function refreshUndo() {
    if (!undoBtn) return;
    const v = lastImport();
    undoBtn.style.display = v ? '' : 'none';
    if (v) undoBtn.textContent = '↩ 復原匯入（' + v.n + ' 筆，剩 ' + Math.max(1, Math.ceil((UNDO_MS - (Date.now() - v.at)) / 60000)) + ' 分鐘）';
  }

  // ───────── 放按鈕 ─────────
  function setup() {
    const form = $('todoAddForm'); if (!form || $('btnImportTodo')) return;
    const b = mkBtn('btn-s', '📥 匯入', open); b.id = 'btnImportTodo'; b.title = '匯入 CSV（多筆任務）';
    undoBtn = mkBtn('btn-s', '', undo); undoBtn.id = 'btnImportUndo'; undoBtn.style.display = 'none';
    form.append(b, undoBtn);
    refreshUndo(); setInterval(refreshUndo, 20000);
  }
  try { setup(); } catch (e) { if (window.console) console.warn('[app-import]', e); }

  window.VigorImport = { parseCsv: parseCsv, parseText: parseText, analyze: analyze, normDue: normDue, normOwner: normOwner, open: open };
})();
