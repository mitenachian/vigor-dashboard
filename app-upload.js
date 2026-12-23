/* app-upload.js — 設計圖片：拖曳／貼上／選檔上傳，欄位只存網址
 * 放在 index.html 的 app-design-cards.js 之後載入。需要 Apps Script 有 Upload.gs（action: upload_image）。
 *
 * 作用的欄位：「圖片網址」「完成圖網址」（新增視窗與修改視窗都有）
 *   - 把圖片檔拖進欄位、在欄位按 Ctrl+V 貼上截圖、或按欄位下方的「📎 選擇圖片」
 *   - 瀏覽器先把圖縮成長邊最多 800px 的 JPEG，再傳給 Apps Script 存進雲端硬碟「維格設計圖」資料夾
 *   - 成功後，回傳的網址自動加進欄位（一行一個）；之後照常按「儲存」
 * 上傳中，同一個表單的「儲存」會暫時停用，避免網址還沒填進來就存檔。
 * 所有訊息都用 textContent 寫入。
 */
(function () {
  'use strict';

  const MAXSIDE = 800, QUALITY = 0.85, MAXFILES = 10, MAXRAW = 25 * 1024 * 1024;
  const OKTYPE = /^image\/(jpeg|png|webp|gif|bmp)$/i;
  const isTarget = function (el) {
    return !!el && el.tagName === 'TEXTAREA' && (el.id === 'newDesImage' || el.id === 'newDesFinal' || /^(✅\s*)?(圖片網址|完成圖網址)/.test(el.placeholder || ''));
  };

  // ───────── 樣式 ─────────
  if (!document.getElementById('vgUpStyle')) {
    const st = document.createElement('style'); st.id = 'vgUpStyle';
    st.textContent =
      '.vgup-bar{grid-column:1/-1;display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:-2px 0 4px;font-size:12px;color:var(--mute,#666)}' +
      '.vgup-bar .btn-s{font-size:12px}' +
      '.vgup-msg{flex:1 1 100%;font-size:13px}.vgup-msg.err{color:#b3261e}.vgup-msg.ok{color:#1e6b34}' +
      'textarea.vgup-over{outline:2px dashed var(--acc,#800020)!important;outline-offset:1px;background:var(--accbg,#EFE8F6)!important}';
    document.head.appendChild(st);
  }

  // ───────── 縮圖 ─────────
  function loadBitmap(file) {
    if (window.createImageBitmap) return createImageBitmap(file).catch(function () { return viaImg(file); });
    return viaImg(file);
  }
  function viaImg(file) {
    return new Promise(function (res, rej) {
      const url = URL.createObjectURL(file), im = new Image();
      im.onload = function () { URL.revokeObjectURL(url); res(im); };
      im.onerror = function () { URL.revokeObjectURL(url); rej(new Error('decode')); };
      im.src = url;
    });
  }
  // 回傳 {base64, mime, w, h}。可在測試時被取代（VigorUpload.resize）。
  async function resize(file) {
    const bm = await loadBitmap(file);
    const w0 = bm.width || bm.naturalWidth, h0 = bm.height || bm.naturalHeight;
    if (!w0 || !h0) throw new Error('decode');
    const k = Math.min(1, MAXSIDE / Math.max(w0, h0));
    const w = Math.max(1, Math.round(w0 * k)), h = Math.max(1, Math.round(h0 * k));
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const cx = cv.getContext('2d');
    cx.fillStyle = '#fff'; cx.fillRect(0, 0, w, h);             // 透明背景的 PNG 轉 JPEG 會變黑，先鋪白底
    cx.drawImage(bm, 0, 0, w, h);
    if (bm.close) try { bm.close(); } catch (e) {}
    const blob = await new Promise(function (r) { cv.toBlob(r, 'image/jpeg', QUALITY); });
    if (!blob) throw new Error('encode');
    const b64 = await new Promise(function (res, rej) {
      const fr = new FileReader();
      fr.onload = function () { res(String(fr.result).split(',')[1] || ''); };
      fr.onerror = function () { rej(new Error('read')); };
      fr.readAsDataURL(blob);
    });
    return { base64: b64, mime: 'image/jpeg', w: w, h: h };
  }

  // ───────── 上傳（逐張）─────────
  const busy = new WeakMap();                                    // 表單容器 → 進行中的張數
  function formOf(ta) { return ta.closest('.des-edit-grid') || ta.closest('#desAddForm') || ta.parentNode; }
  function setBusy(ta, d) {
    const f = formOf(ta), n = Math.max(0, (busy.get(f) || 0) + d); busy.set(f, n);
    Array.prototype.forEach.call(f.querySelectorAll('.btn-p'), function (b) { b.disabled = n > 0; b.title = n > 0 ? '圖片上傳中，完成後才能儲存' : ''; });
  }
  function say(ta, text, cls) {
    const m = ta._vgMsg; if (!m) return;
    m.textContent = text || ''; m.className = 'vgup-msg' + (cls ? ' ' + cls : ''); m.style.display = text ? '' : 'none';
  }
  const baseName = function (f) { return (f && f.name ? String(f.name) : 'image').replace(/\.[^.]+$/, '').slice(0, 40) || 'image'; };

  async function handleFiles(ta, list) {
    const all = Array.prototype.slice.call(list || []);
    const files = all.filter(function (f) { return OKTYPE.test(f.type || ''); });
    if (!files.length) { say(ta, all.length ? '這不是圖片檔（可用 jpg、png、webp）。' : '', 'err'); return; }
    if (files.length > MAXFILES) { say(ta, '一次最多 ' + MAXFILES + ' 張，請分批上傳。', 'err'); return; }
    setBusy(ta, 1);
    const urls = [], fails = [];
    try {
      for (let i = 0; i < files.length; i++) {
        const f = files[i];
        say(ta, '⏳ 上傳中 ' + (i + 1) + ' / ' + files.length + '…（先縮小再傳，請稍候）');
        try {
          if (f.size > MAXRAW) throw new Error('原檔太大（上限 25 MB）');
          const r = await VU.resize(f);
          const j = await Api.post({ action: 'upload_image', name: baseName(f), mime: r.mime, data: r.base64 });
          urls.push(j.url);
          if (j.shared === false) fails.push('已上傳，但雲端硬碟拒絕設為「知道連結的人可檢視」，縮圖可能顯示不出來（請管理者檢查共用設定）');
        } catch (e) {
          const msg = e && e.message === 'decode' ? '「' + (f.name || '圖片') + '」無法讀取（iPhone 的 HEIC 請改用 jpg，或從手機相簿選取）'
            : '「' + (f.name || '圖片') + '」上傳失敗：' + (e && e.message ? e.message : '未知錯誤');
          fails.push(msg);
        }
      }
    } finally { setBusy(ta, -1); }
    if (urls.length) {
      const cur = (ta.value || '').trim();
      ta.value = (cur ? cur + '\n' : '') + urls.join('\n');
      ta.dispatchEvent(new Event('input', { bubbles: true }));
    }
    if (fails.length) say(ta, (urls.length ? '✅ 已加入 ' + urls.length + ' 張；' : '') + fails.join('；'), 'err');
    else say(ta, '✅ 已加入 ' + urls.length + ' 張圖片網址，記得按「儲存」。', 'ok');
  }

  // ───────── 欄位裝飾（新增視窗、修改視窗都是動態產生，所以用觀察器補上）─────────
  function decorate(ta) {
    if (ta._vgUp) return; ta._vgUp = true;
    const bar = document.createElement('div'); bar.className = 'vgup-bar';
    const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'btn-s'; btn.textContent = '📎 選擇圖片';
    const file = document.createElement('input'); file.type = 'file'; file.multiple = true; file.accept = 'image/jpeg,image/png,image/webp'; file.style.display = 'none';
    btn.onclick = function () { file.click(); };
    file.onchange = function () { const l = file.files; handleFiles(ta, l).then(function () { file.value = ''; }); };
    const hint = document.createElement('span'); hint.textContent = '或把圖片拖進上面的欄位、在欄位內按 Ctrl+V 貼上截圖（自動縮成長邊 ' + MAXSIDE + 'px）';
    const msg = document.createElement('div'); msg.className = 'vgup-msg'; msg.style.display = 'none'; msg.setAttribute('role', 'status'); msg.setAttribute('aria-live', 'polite');
    bar.append(btn, hint, file, msg);
    ta.insertAdjacentElement('afterend', bar);
    ta._vgMsg = msg;
  }
  function scan(root) {
    Array.prototype.forEach.call((root || document).querySelectorAll('textarea'), function (ta) { if (isTarget(ta)) decorate(ta); });
  }
  let t = 0;
  new MutationObserver(function () { clearTimeout(t); t = setTimeout(function () { scan(document); }, 30); }).observe(document.body, { childList: true, subtree: true });
  scan(document);

  // ───────── 拖曳／貼上（用事件委派，欄位重畫也不受影響）─────────
  const hasFiles = function (dt) { return !!dt && Array.prototype.indexOf.call(dt.types || [], 'Files') >= 0; };
  document.addEventListener('dragover', function (e) { if (isTarget(e.target) && hasFiles(e.dataTransfer)) { e.preventDefault(); e.target.classList.add('vgup-over'); } });
  document.addEventListener('dragleave', function (e) { if (isTarget(e.target)) e.target.classList.remove('vgup-over'); });
  document.addEventListener('drop', function (e) {
    if (!isTarget(e.target) || !hasFiles(e.dataTransfer)) return;
    e.preventDefault(); e.target.classList.remove('vgup-over');
    decorate(e.target); handleFiles(e.target, e.dataTransfer.files);
  });
  document.addEventListener('paste', function (e) {
    if (!isTarget(e.target) || !e.clipboardData) return;
    const imgs = Array.prototype.filter.call(e.clipboardData.files || [], function (f) { return OKTYPE.test(f.type || ''); });
    if (!imgs.length) return;                                    // 貼的是文字：照常貼上
    e.preventDefault(); decorate(e.target); handleFiles(e.target, imgs);
  });

  const VU = window.VigorUpload = { resize: resize, handle: handleFiles };
})();
