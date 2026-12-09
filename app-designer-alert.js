/* app-designer-alert.js — 設計師登入時，若有「待接案」的設計指派，跳出提醒視窗
 *
 * 條件：登入者身份＝Designer；任務狀態＝待接案，且「設計師欄空白（還沒指定）」或「就是我」。
 *       （已指定給別的設計師的待接案任務，不會打擾你。）
 * 頻率：每次登入／開新分頁跳一次；之後只有「新出現的待接案任務」才會再跳。關掉視窗＝這些任務算看過。
 * 按「前往接案」：切到「🎨 設計指派」分頁，並把清單篩成「待接案」。
 * 只做提醒，不改任何資料。
 */
(function () {
  'use strict';
  const KEY = 'vigor_dalert', MAX_SHOW = 8;
  const $ = function (id) { return document.getElementById(id); };
  const el = function (tag, cls, txt) { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const role = function () { return (window.VigorMe && VigorMe.role) ? VigorMe.role() : ''; };

  function seen() { try { return JSON.parse(sessionStorage.getItem(KEY)) || []; } catch (e) { return []; } }
  function markSeen(ids) {
    try { sessionStorage.setItem(KEY, JSON.stringify(Array.from(new Set(seen().concat(ids))))); } catch (e) {}
  }
  function pending() {
    const list = (typeof DES_TASKS !== 'undefined' && Array.isArray(DES_TASKS)) ? DES_TASKS : [];
    return list.filter(function (t) {
      if (!t || (t.status || '待接案') !== '待接案') return false;
      const d = String(t.designer || '').trim();
      return !d || (window.VigorMe && VigorMe.isMine(d));
    });
  }

  let box = null, showing = false, timer = null, retries = 0;
  function close(ids) {
    markSeen(ids || []);
    if (box) { box.remove(); box = null; }
    showing = false;
    document.body.style.overflow = '';
  }
  function goto(ids) {
    close(ids);
    try { const b = document.querySelector('#nav button[data-t="destab"]'); if (b) b.click(); } catch (e) {}
    try {
      if (typeof activeDesStatus !== 'undefined') activeDesStatus = '待接案';
      const sel = $('desStatusFilter'); if (sel) sel.value = '待接案';
      if (typeof window.renderDesignTasks === 'function') window.renderDesignTasks();
    } catch (e) {}
  }

  function show(items) {
    const ids = items.map(function (t) { return t.id; });
    showing = true;
    const bg = el('div', 'modal-bg open'); bg.id = 'dAlertModal';
    bg.setAttribute('role', 'alertdialog'); bg.setAttribute('aria-modal', 'true'); bg.setAttribute('aria-label', '待接案的設計指派提醒');
    const m = el('div', 'modal'); m.style.cssText = 'max-width:520px;width:min(94vw,520px)';
    const h = el('b', '', '🎨 有 ' + items.length + ' 件設計指派等你接案'); h.style.fontSize = '17px';
    const p = el('div', '', '以下是還沒有人接的「待接案」任務：'); p.style.cssText = 'font-size:14px;color:var(--mute,#666);margin:6px 0 8px';
    const ul = el('div'); ul.style.cssText = 'display:flex;flex-direction:column;gap:6px;max-height:min(46vh,340px);overflow:auto';
    items.slice(0, MAX_SHOW).forEach(function (t) {
      const r = el('div'); r.style.cssText = 'border:1px solid var(--line,#eee);border-radius:10px;padding:8px 10px;background:var(--bg,#fff);overflow-wrap:anywhere';
      const top = el('div', '', (t.category ? '[' + t.category + '] ' : '') + (t.topic || '（未填主題）')); top.style.fontWeight = '600';
      const bits = [];
      if (t.assigner) bits.push('指派者：' + t.assigner);
      if (t.size) bits.push('尺寸：' + t.size);
      if (t.launchTime) bits.push('上線：' + t.launchTime);
      bits.push(String(t.designer || '').trim() ? '已指定給你' : '尚未指定設計師');
      const sub = el('div', '', bits.join('｜')); sub.style.cssText = 'font-size:12px;color:var(--mute,#666);margin-top:2px';
      r.append(top, sub); ul.appendChild(r);
    });
    m.append(h, p, ul);
    if (items.length > MAX_SHOW) { const more = el('div', '', '…還有 ' + (items.length - MAX_SHOW) + ' 件，請到「設計指派」查看'); more.style.cssText = 'font-size:13px;color:var(--mute,#666);margin-top:6px'; m.appendChild(more); }
    const ft = el('div'); ft.style.cssText = 'display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;margin-top:12px';
    const later = el('button', 'btn-c', '稍後再看'); later.type = 'button'; later.onclick = function () { close(ids); };
    const go = el('button', 'btn-p', '前往接案'); go.type = 'button'; go.id = 'dAlertGo'; go.onclick = function () { goto(ids); };
    ft.append(later, go); m.appendChild(ft); bg.appendChild(m);
    bg.addEventListener('mousedown', function (e) { if (e.target === bg) close(ids); });
    bg.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(ids); });
    document.body.appendChild(bg); document.body.style.overflow = 'hidden';
    box = bg; try { go.focus(); } catch (e) {}
  }

  function busyUi() {                                           // 登入視窗或其他面板開著時，不疊上去
    return !!document.querySelector('.modal-bg.open:not(#dAlertModal), #vgLogin, .vg-login');
  }
  function check() {
    if (showing || role() !== 'Designer') return;
    const fresh = pending().filter(function (t) { return seen().indexOf(t.id) < 0; });
    if (!fresh.length) { retries = 0; return; }
    if (busyUi() && retries < 20) { retries++; schedule(1500); return; }
    retries = 0;
    show(pending());                                            // 視窗顯示目前全部待接案；其中有新的才會跳出
  }
  function schedule(ms) { clearTimeout(timer); timer = setTimeout(check, ms == null ? 400 : ms); }

  // 資料每次更新（同步、切換）都會重畫設計任務 → 順便檢查
  const orig = window.renderDesignTasks;
  if (typeof orig === 'function') {
    window.renderDesignTasks = function () { const r = orig.apply(this, arguments); schedule(); return r; };
  }
  window.addEventListener('vigor-role', function () { schedule(200); });   // 身份確認完成後重新判斷
  schedule(1200);
  window.VigorDesignerAlert = { check: check, pending: pending };
})();
