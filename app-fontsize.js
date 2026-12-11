/* app-fontsize.js — 字體大小：標準／大／特大（只影響桌機版，手機維持原樣）
 * 設定記在各自的瀏覽器（localStorage），預設「大」。用 CSS zoom 整體縮放，之後新增的功能也會自動跟著放大。
 */
(function () {
  'use strict';
  const KEY = 'vigor_fs', LEVELS = [['標準', 1], ['大', 1.12], ['特大', 1.25]], DEF = 1;
  const get = function () { try { const v = parseInt(localStorage.getItem(KEY), 10); if (v >= 0 && v < LEVELS.length) return v; } catch (e) {} return DEF; };
  let cur = get();

  const st = document.createElement('style');
  st.textContent = '@media (min-width:901px){body{zoom:var(--vg-zoom,1)}}' +
    '#vgFs{display:none;align-items:center;gap:4px;margin-right:6px}' +
    '@media (min-width:901px){#vgFs{display:inline-flex}}' +
    '#vgFs button.on{background:var(--acc,#800020);color:var(--bg,#fff);border-color:var(--acc,#800020);font-weight:600}';
  document.head.appendChild(st);

  function apply() {
    document.documentElement.style.setProperty('--vg-zoom', String(LEVELS[cur][1]));
    try { localStorage.setItem(KEY, String(cur)); } catch (e) {}
    Array.prototype.forEach.call(document.querySelectorAll('#vgFs button'), function (b, i) { b.classList.toggle('on', i === cur); b.setAttribute('aria-pressed', i === cur ? 'true' : 'false'); });
  }
  function build() {
    const host = document.querySelector('.sync-r'); if (!host || document.getElementById('vgFs')) return;
    const box = document.createElement('span'); box.id = 'vgFs'; box.setAttribute('role', 'group'); box.setAttribute('aria-label', '字體大小');
    const lab = document.createElement('small'); lab.textContent = '字體'; lab.style.color = 'var(--mute,#666)'; box.appendChild(lab);
    LEVELS.forEach(function (lv, i) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'btn-s'; b.textContent = lv[0];
      b.title = '字體大小：' + lv[0]; b.onclick = function () { cur = i; apply(); };
      box.appendChild(b);
    });
    host.insertBefore(box, host.firstChild);
  }
  build(); apply();
})();
