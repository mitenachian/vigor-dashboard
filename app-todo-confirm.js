/* app-todo-confirm.js — 任務看板「＋ 新增 Todo」：先跳出確認視窗，按「確認新增」才真的新增；取消就什麼都不會發生
 * 不改原本的新增程式（handleAddTodo），只是在它前面多一道確認。取消後，輸入欄的文字都還在，可以繼續修改。
 */
(function () {
  'use strict';
  const $ = function (id) { return document.getElementById(id); };
  const el = function (tag, cls, txt) { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const btn = $('btnAddTodo'), taskEl = $('newTodoTask');
  if (!btn || !taskEl || typeof handleAddTodo !== 'function') return;

  let box = null, busy = false;
  function close() { if (box) { box.remove(); box = null; } document.body.style.overflow = ''; }

  function ask() {
    if (box) return;
    const task = (taskEl.value || '').trim();
    if (!task) { taskEl.focus(); return; }                           // 沒填任務：和原本一樣只把游標移回去
    const v = function (id, def) { const e = $(id); return ((e && e.value) || '').trim() || def; };
    const rows = [['分類', v('newTodoCat', '一般待辦')], ['任務', task], ['負責人', v('newTodoOwner', '（未填）')], ['期限', v('newTodoDue', '（未填）')]];

    const bg = el('div', 'modal-bg open'); bg.id = 'todoConfirm';
    bg.setAttribute('role', 'alertdialog'); bg.setAttribute('aria-modal', 'true'); bg.setAttribute('aria-label', '確認新增待辦');
    const m = el('div', 'modal'); m.style.cssText = 'max-width:440px;width:min(94vw,440px)';
    const h = el('b', '', '➕ 確認新增這則待辦？'); h.style.fontSize = '17px';
    const grid = el('div'); grid.style.cssText = 'display:grid;grid-template-columns:auto 1fr;gap:6px 12px;margin:12px 0;font-size:14px;overflow-wrap:anywhere';
    rows.forEach(function (r) {
      const k = el('span', '', r[0]); k.style.cssText = 'color:var(--mute,#666);white-space:nowrap';
      const val = el('span', '', r[1]); val.style.cssText = 'font-weight:' + (r[0] === '任務' ? '600' : '400') + ';white-space:pre-wrap';
      grid.append(k, val);
    });
    const ft = el('div'); ft.style.cssText = 'display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap';
    const cancel = el('button', 'btn-c', '取消'); cancel.type = 'button'; cancel.onclick = close;
    const ok = el('button', 'btn-p', '確認新增'); ok.type = 'button'; ok.id = 'todoConfirmOk';
    ok.onclick = function () {
      if (busy) return; busy = true;
      close();
      try { handleAddTodo(); } finally { busy = false; }              // 交回原本的新增流程（寫入、清空欄位、游標回任務欄）
    };
    ft.append(cancel, ok); m.append(h, grid, ft); bg.appendChild(m);
    bg.addEventListener('mousedown', function (e) { if (e.target === bg) close(); });
    bg.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.preventDefault(); close(); taskEl.focus(); } });
    document.body.appendChild(bg); document.body.style.overflow = 'hidden';
    box = bg; try { ok.focus(); } catch (e) {}
  }

  btn.onclick = ask;
  ['newTodoTask', 'newTodoCat', 'newTodoOwner', 'newTodoDue'].forEach(function (id) {
    const e = $(id);
    if (e) e.onkeydown = function (ev) { if (ev.key === 'Enter' && !ev.isComposing) ask(); };   // Enter 也先確認
  });
  window.VigorTodoConfirm = { ask: ask };
})();
