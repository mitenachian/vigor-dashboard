/* app-meeting.js — 行銷會議分頁：自動讀 Google 文件「最新」會議記錄分頁（需登入）
 * 失敗或未登入時，保留網頁內建的靜態內容。 */
(function () {
  'use strict';
  if (!window.VIGOR_AUTH || typeof Api === 'undefined') return;
  const sec = document.getElementById('mtgtab');
  if (!sec) return;
  const h2 = sec.querySelector('h2'), meta = sec.querySelector('p.meta'), stat = document.getElementById('mlist');
  const KEY = 'vigor_meeting', REFRESH_MS = 5 * 60 * 1000;

  if (!document.getElementById('mtgStyle')) {
    const st = document.createElement('style'); st.id = 'mtgStyle';
    st.textContent =
      '#mtgLive .mbar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:6px 0 10px}' +
      '#mtgLive select{max-width:100%;padding:8px;font-size:15px;border:1px solid var(--lav,#ccc);border-radius:10px;background:var(--card,#fff);color:var(--ink,#333)}' +
      '#mtgLive .mdoc{background:var(--card,#fff);border:1px solid var(--line,#eee);border-radius:14px;padding:12px 14px;overflow-wrap:anywhere;line-height:1.7}' +
      '#mtgLive .mdoc p{margin:4px 0;white-space:pre-wrap}#mtgLive .mdoc h4{margin:12px 0 4px;color:var(--acc,#800020)}' +
      '#mtgLive .mli{display:flex;gap:6px;margin:2px 0}#mtgLive .mli>span:first-child{flex:none;min-width:1.6em;text-align:right;color:var(--mute,#666)}' +
      '#mtgLive .mli>span:last-child{white-space:pre-wrap;min-width:0}' +
      '#mtgLive .mtbw{overflow-x:auto;margin:8px 0}#mtgLive table{border-collapse:collapse;width:100%;min-width:320px}' +
      '.mtgSpin{display:inline-block;width:13px;height:13px;border:2px solid rgba(128,0,32,.25);border-top-color:var(--acc,#800020);border-radius:50%;animation:mtgspin .7s linear infinite;vertical-align:-2px;margin-right:6px}' +
      '@keyframes mtgspin{to{transform:rotate(360deg)}}' +
      '#mtgLive .mdoc{transition:opacity .15s}#mtgLive .mdoc.loading{opacity:.45;pointer-events:none}' +
      '#mtgLive select:disabled,#mtgLive button:disabled{opacity:.6;cursor:not-allowed}' +
      '#mtgLive td{border:1px solid var(--line,#ddd);padding:6px 8px;vertical-align:top}' +
      '#mtgLive .mkv{margin:6px 0 10px;border:1px solid var(--line,#ddd);border-radius:10px;overflow:hidden}' +
      '#mtgLive .mkvr{padding:6px 10px;border-bottom:1px solid var(--line,#eee)}#mtgLive .mkvr>b{color:var(--acc,#800020)}' +
      '#mtgLive .mkvc{padding:6px 10px}#mtgLive .mkvh{text-align:center;font-weight:700}#mtgLive .mkvh p{margin:0}';
    document.head.appendChild(st);
  }
  const host = document.createElement('div'); host.id = 'mtgLive';
  host.innerHTML = '<div class="mbar"><select id="mtgSel" aria-label="選擇會議記錄分頁"></select>' +
    '<button type="button" class="btn-s" id="mtgRef">🔄 重新讀取</button>' +
    '<a id="mtgOpen" target="_blank" rel="noopener" style="font-size:13px">在 Google 文件開啟</a>' +
    '<small id="mtgInfo" style="color:var(--mute,#666)"></small></div><div class="mdoc" id="mtgDoc"></div>';
  (meta || h2).insertAdjacentElement('afterend', host);
  host.style.display = 'none';
  const $ = function (id) { return host.querySelector(id); };

  function runs(parent, xs) {
    (xs || []).forEach(function (r) {
      let n = document.createElement(r.u ? 'a' : 'span');
      n.textContent = r.s;
      if (r.u) { n.href = r.u; n.target = '_blank'; n.rel = 'noopener'; }
      if (r.b) n.style.fontWeight = '700';
      if (r.c && /^#[0-9a-fA-F]{6}$/.test(r.c)) n.style.color = r.c;
      parent.appendChild(n);
    });
  }
  function blocks(parent, bs) {
    (bs || []).forEach(function (b) {
      if (b.t === 'p') {
        const e = document.createElement(b.h ? 'h4' : 'p'); runs(e, b.x); parent.appendChild(e);
      } else if (b.t === 'li') {
        const e = document.createElement('div'); e.className = 'mli'; e.style.marginLeft = (b.lv || 0) * 18 + 'px';
        const l = document.createElement('span'); l.textContent = b.n || '•';
        const t = document.createElement('span'); runs(t, b.x);
        e.appendChild(l); e.appendChild(t); parent.appendChild(e);
      } else if (b.t === 'tb') {
        const box = document.createElement('div'); box.className = 'mkv';
        let tbl = null;                                   // 真正的多欄資料列才用表格
        (b.rows || []).forEach(function (r) {
          const cells = r.filter(function (c) { return c.b && c.b.length; });   // 略過合併儲存格留下的空格
          const plain = function (c) { return (c.b || []).map(function (x) { return (x.x || []).map(function (y) { return y.s; }).join(''); }).join(''); };
          if (cells.length === 2 && plain(cells[0]).replace(/\s+/g, '').length <= 6) {
            // 「出席人員｜…」「名　稱｜…」這類表頭：標籤與內容併成同一欄
            const row = document.createElement('div'); row.className = 'mkvr';
            const k = document.createElement('b'); k.textContent = plain(cells[0]).replace(/\s+/g, '') + '：';
            const v = document.createElement('span'); blocks(v, cells[1].b);
            row.appendChild(k); row.appendChild(v); box.appendChild(row); tbl = null;
          } else if (cells.length === 1) {
            const row = document.createElement('div'); row.className = 'mkvc';
            if (cells[0].bg && /^#[0-9a-fA-F]{6}$/.test(cells[0].bg)) { row.style.background = cells[0].bg; row.classList.add('mkvh'); }
            blocks(row, cells[0].b); box.appendChild(row); tbl = null;
          } else if (cells.length > 1) {
            if (!tbl) { const w = document.createElement('div'); w.className = 'mtbw'; tbl = document.createElement('table'); w.appendChild(tbl); box.appendChild(w); }
            const tr = document.createElement('tr');
            cells.forEach(function (c) {
              const td = document.createElement('td');
              if (c.bg && /^#[0-9a-fA-F]{6}$/.test(c.bg)) td.style.background = c.bg;
              blocks(td, c.b); tr.appendChild(td);
            });
            tbl.appendChild(tr);
          }
        });
        parent.appendChild(box);
      }
    });
  }
  function show(d, fromCache) {
    host.style.display = '';
    if (meta) meta.style.display = 'none';
    if (stat) stat.style.display = 'none';
    const st2 = document.getElementById('mtgStatic'); if (st2) st2.style.display = 'none';   // 寫死的客服數據卡：改看會議記錄全文
    if (h2 && h2.firstChild && h2.firstChild.nodeType === 3) h2.firstChild.nodeValue = '📝 行銷會議記錄：' + d.cur.title + ' ';
    const sel = $('#mtgSel'); sel.textContent = '';
    d.tabs.forEach(function (t, i) {
      const o = document.createElement('option'); o.value = t.id; o.textContent = t.title + (i === 0 ? '（最新）' : '');
      sel.appendChild(o);
    });
    sel.value = d.cur.id;
    $('#mtgOpen').href = d.url;
    $('#mtgInfo').textContent = (fromCache ? '（先顯示上次內容，更新中…）' : '更新於 ' + new Date(d.at).toLocaleString('zh-TW', { hour12: false }));
    const doc = $('#mtgDoc'); doc.textContent = ''; blocks(doc, d.blocks);
  }
  let busy = false, shownId = '';
  const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  // 讀取狀態：按鈕顯示「讀取中」、選單鎖住、內容變淡、旁邊顯示旋轉圖示與文字，避免使用者以為沒反應或當機
  function setBusy(on, label) {
    const btn = $('#mtgRef'), info = $('#mtgInfo'), doc = $('#mtgDoc');
    btn.disabled = on; $('#mtgSel').disabled = on;
    btn.textContent = on ? '⏳ 讀取中…' : '🔄 重新讀取';
    doc.classList.toggle('loading', on); doc.setAttribute('aria-busy', String(on));
    if (on) { info.textContent = ''; const sp = document.createElement('span'); sp.className = 'mtgSpin'; info.append(sp, document.createTextNode(label || '讀取中，請稍候…')); }
  }
  // manual＝使用者按了「重新讀取」或切換分頁：一定要讓他看到有在讀取（至少停留 0.4 秒），也要明確告訴他結果
  async function load(tabId, fresh, manual) {
    if (busy || Api.loginOpen()) return; busy = true;
    const t0 = Date.now();
    setBusy(true, manual ? (tabId && tabId !== shownId ? '正在讀取所選的會議記錄…' : '正在重新讀取最新內容…') : '更新中…');
    let err = null;
    try {
      const d = await Api.post({ action: 'meeting_latest', tabId: tabId || '', fresh: fresh ? 1 : 0 });
      if (manual) await sleep(Math.max(0, 400 - (Date.now() - t0)));
      show(d, false); shownId = d.cur.id;
      if (!tabId) try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) {}
    } catch (e) {
      if (e.code === 'unauthorized' || e.code === 'no_session') { busy = false; setBusy(false); return; }
      err = e;
    }
    busy = false; setBusy(false);
    const info = $('#mtgInfo');
    if (err) {
      if (shownId) $('#mtgSel').value = shownId;                     // 讀取失敗：選單退回目前實際顯示的那一份
      info.textContent = '❌ 無法更新：' + err.message + (manual ? '（目前顯示的是上一次的內容）' : '');
      info.style.color = '#c62828';
      if (host.style.display === 'none') {                            // 完全沒讀到：顯示內建內容並說明
        host.style.display = ''; $('#mtgDoc').textContent = '無法讀取最新會議記錄（' + err.message + '），下方為內建的 115/12/2 內容。';
        $('#mtgSel').style.display = 'none'; $('#mtgOpen').style.display = 'none';
      }
    } else {
      info.style.color = '';
      if (manual) info.textContent = '✅ 已更新：' + new Date().toLocaleTimeString('zh-TW', { hour12: false });
    }
  }
  $('#mtgSel').onchange = function () { load(this.value, false, true); };
  $('#mtgRef').onclick = function () { load($('#mtgSel').value, true, true); };

  try { const c = JSON.parse(localStorage.getItem(KEY)); if (c && c.cur && c.blocks) { show(c, true); shownId = c.cur.id; } } catch (e) {}
  load('', false, false);
  setInterval(function () {
    if (document.visibilityState === 'visible' && sec.classList.contains('on')) load($('#mtgSel').value || '', false, false);
  }, REFRESH_MS);
})();
