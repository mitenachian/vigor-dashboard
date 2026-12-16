/* app-todo-done-confirm.js — 本週任務看板：勾選「完成」前先跳出確認視窗
 * 按「確認完成」才會真的打勾並寫回；取消（或按視窗外／Esc）就什麼都不會發生，勾選框維持原狀。
 * 不改原本的打勾程式：在勾選框被點到時先攔下，確認後再交給它原本的 change 流程（存檔、同步、慶祝動畫都照舊）。
 * 只針對「由未完成 → 完成」；取消完成（把勾拿掉）維持立即生效。
 */
(function () {
  'use strict';
  const list = document.getElementById('todoList');
  if (!list) return;
  const el = function (tag, cls, txt) { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  let box = null;
  function close() { if (box) { box.remove(); box = null; } document.body.style.overflow = ''; }

  function ask(input) {
    const label = input.closest('label'), sp = label && label.querySelector('span');
    const text = ((sp && sp.textContent) || '').trim() || '（這則待辦）';
    const bg = el('div', 'modal-bg open'); bg.id = 'todoDoneConfirm';
    bg.setAttribute('role', 'alertdialog'); bg.setAttribute('aria-modal', 'true'); bg.setAttribute('aria-label', '確認完成待辦');
    const m = el('div', 'modal'); m.style.cssText = 'max-width:440px;width:min(94vw,440px)';
    const h = el('b', '', '✅ 確認這則待辦已經完成？'); h.style.fontSize = '17px';
    const body = el('div', '', text); body.style.cssText = 'margin:12px 0;padding:10px 12px;border-radius:10px;background:var(--bg2,#f6f1f6);font-size:15px;font-weight:600;overflow-wrap:anywhere;white-space:pre-wrap';
    const ft = el('div'); ft.style.cssText = 'display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap';
    const cancel = el('button', 'btn-c', '取消'); cancel.type = 'button'; cancel.onclick = function () { close(); try { input.focus(); } catch (e) {} };
    const ok = el('button', 'btn-p', '確認完成'); ok.type = 'button'; ok.id = 'todoDoneOk';
    ok.onclick = function () {
      close();
      if (!input.isConnected) return;                                  // 畫面剛好重畫過：不動作，請再勾一次
      input.checked = true;
      input.dispatchEvent(new Event('change', { bubbles: true }));    // 交回原本的完成流程（存檔、回寫、動畫）
    };
    ft.append(cancel, ok); m.append(h, body, ft); bg.appendChild(m);
    bg.addEventListener('mousedown', function (e) { if (e.target === bg) cancel.onclick(); });
    bg.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.preventDefault(); cancel.onclick(); } });
    document.body.appendChild(bg); document.body.style.overflow = 'hidden';
    box = bg; try { ok.focus(); } catch (e) {}
  }

  // 捕獲階段：比原本的處理更早。點文字、點勾選框、鍵盤空白鍵，最後都會變成 input 的 click
  list.addEventListener('click', function (e) {
    const t = e.target;
    if (!t || t.tagName !== 'INPUT' || t.type !== 'checkbox' || !t.checked) return;   // 只處理「正要打勾」
    e.preventDefault(); e.stopPropagation();                                          // 勾選框會自動回到沒勾
    if (!box) ask(t);
  }, true);
  window.VigorDoneConfirm = { ask: ask };
})();
