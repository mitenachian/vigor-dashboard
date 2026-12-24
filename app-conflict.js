/* app-conflict.js — 同時編輯衝突提醒
 * 當你存檔時，那筆資料剛好被別人改過（或刪除），伺服器不會覆蓋對方的內容，
 * 畫面會自動換成最新內容，並跳出這個視窗告訴你是哪一筆、誰改了什麼，請確認後再改一次。
 * 所有文字都用 textContent 顯示。
 */
(function () {
  'use strict';
  const FIELD = { category: '分類', task: '任務', owner: '負責人', due: '期限', done: '完成狀態', topic: '項目主題', copy: '圖片文案', size: '圖片尺寸', style: '參考風格', assigner: '指派者', designer: '設計師', launchTime: '上線時間', status: '狀態', imageUrl: '圖片網址', finalImage: '完成圖', date: '日期', channel: '頻道', title: '主題', writer: '文案', note: '備註', text: '內容', campaign: '檔期名稱', name: '品名', price: '價格', code: '療程編號' };
  const el = function (tag, cls, txt) { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const pending = []; let box = null, rows = null;

  function when(iso) {
    const t = Date.parse(iso); if (!t) return '';
    const m = Math.round((Date.now() - t) / 60000);
    return m < 1 ? '剛剛' : m < 60 ? m + ' 分鐘前' : m < 1440 ? Math.round(m / 60) + ' 小時前' : new Date(t).toLocaleDateString('zh-TW');
  }
  function addRow(h) {
    const row = el('div'); row.style.cssText = 'padding:8px 10px;margin:6px 0;border-radius:10px;background:var(--bg2,#f6f1f6);font-size:14px;overflow-wrap:anywhere';
    row.appendChild(Object.assign(el('div', '', '「' + (h.label || '（未命名）') + '」'), { style: 'font-weight:700' }));
    const who = (h.by ? h.by : '別人') + (h.at ? '（' + when(h.at) + '）' : '');
    const names = (h.fields || []).map(function (k) { return FIELD[k] || k; });
    row.appendChild(el('div', '', h.deleted ? who + ' 已經把這筆刪除了。' : who + ' 修改了' + (names.length ? '：' + names.join('、') : '這筆資料') + '。'));
    rows.appendChild(row);
  }
  function show() {
    if (box || !pending.length) return;
    const list = pending.splice(0, pending.length);
    const bg = el('div', 'modal-bg open'); bg.id = 'conflictModal';
    bg.setAttribute('role', 'alertdialog'); bg.setAttribute('aria-modal', 'true'); bg.setAttribute('aria-label', '資料已被別人修改');
    const m = el('div', 'modal'); m.style.cssText = 'max-width:480px;width:min(94vw,480px);max-height:80vh;overflow:auto';
    m.appendChild(Object.assign(el('b', '', '⚠️ 有資料剛剛被別人改過'), { style: 'font-size:17px' }));
    m.appendChild(Object.assign(el('div', '', '為了不蓋掉對方的內容，你這次的修改沒有儲存。畫面已更新成最新內容，請確認後再改一次。'), { style: 'margin:8px 0 10px;font-size:14px;color:var(--mute,#666)' }));
    rows = el('div'); m.appendChild(rows);
    list.forEach(addRow);
    const ft = el('div'); ft.style.cssText = 'display:flex;justify-content:flex-end;margin-top:10px';
    const ok = el('button', 'btn-p', '知道了'); ok.type = 'button'; ok.id = 'conflictOk';
    ok.onclick = function () { bg.remove(); box = null; rows = null; document.body.style.overflow = ''; show(); };
    ft.appendChild(ok); m.appendChild(ft); bg.appendChild(m);
    bg.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.preventDefault(); ok.onclick(); } });
    document.body.appendChild(bg); document.body.style.overflow = 'hidden'; box = bg; try { ok.focus(); } catch (e) {}
  }
  window.addEventListener('vigor-conflict', function (e) {
    const list = (e.detail && e.detail.list) || [];
    if (box && rows) list.forEach(addRow);                       // 視窗已經開著：直接補進同一個視窗
    else { list.forEach(function (h) { pending.push(h); }); show(); }
  });

  // 某一筆修改被伺服器拒絕（例如資料表不存在、內容異常）：提示一下，畫面會在下次同步時回到伺服器上的內容
  window.addEventListener('vigor-write-error', function (e) {
    const n = ((e.detail && e.detail.list) || []).length || 1;
    const t = el('div', '', '⚠️ 有 ' + n + ' 筆修改沒有儲存成功，畫面會重新整理成最新內容，請再確認一次。');
    t.setAttribute('role', 'alert');
    t.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);max-width:90vw;background:#3a1f3f;color:#fff;padding:10px 16px;border-radius:12px;z-index:1100;font-size:14px;box-shadow:0 4px 16px rgba(0,0,0,.25)';
    document.body.appendChild(t); setTimeout(function () { t.remove(); }, 8000);
  });

  // 頁面最下方的小字：目前載入的版本（用來確認同事有沒有拿到最新版）
  const v = document.querySelector('meta[name="app-version"]');
  if (v && v.content) { const s = el('div', '', '版本 ' + v.content); s.style.cssText = 'text-align:center;color:var(--mute,#888);font-size:12px;padding:14px 0 18px'; document.body.appendChild(s); }
})();
