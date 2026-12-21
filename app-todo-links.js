/* app-todo-links.js — 任務看板：待辦內容裡的網址變成可點的連結（另開新分頁）
 * 不改原本的畫面程式：每次 renderTodos 畫完後，把每則待辦文字裡的網址換成連結。
 * 只認 http://、https://，以及 www. 開頭的網址；其餘文字都用 textContent，不會當成 HTML。
 * 連結用 target="_blank" + rel="noopener noreferrer"。
 */
(function () {
  'use strict';
  const RE = /(?:https?:\/\/|www\.)[^\s<>"'`，。、；：！？）」』】》]+/gi;

  function fill(sp, tn, text) {                                         // 只換掉「待辦文字」那一段，後面的期限標籤（due-pill）原樣保留
    const frag = document.createDocumentFragment();
    let last = 0, m, found = false;
    RE.lastIndex = 0;
    while ((m = RE.exec(text))) {
      let url = m[0];
      const tail = url.match(/[.,;:!?)\]]+$/);                       // 句尾的標點不算網址的一部分
      if (tail) url = url.slice(0, -tail[0].length);
      const href = /^www\./i.test(url) ? 'https://' + url : url;
      if (!/^https?:\/\/[^\s\/.]+\.[^\s\/]+/i.test(href) && !/^https?:\/\/localhost/i.test(href)) continue;   // 至少要像個網址（有網域）
      if (m.index > last) frag.appendChild(document.createTextNode(text.slice(last, m.index)));
      const a = document.createElement('a');
      a.href = href; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.textContent = url;
      a.title = '另開新分頁：' + href;
      a.style.cssText = 'color:var(--acc,#800020);text-decoration:underline;word-break:break-all';
      a.addEventListener('click', function (e) { e.stopPropagation(); });    // 點連結不要順便勾選待辦
      frag.appendChild(a);
      last = m.index + url.length; RE.lastIndex = last; found = true;
    }
    if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));
    if (found) tn.replaceWith(frag);
    return found;
  }

  function decorate() {
    const list = document.getElementById('todoList'); if (!list) return;
    list.querySelectorAll('label.t > span').forEach(function (sp) {
      if (sp.querySelector('a')) return;
      const tn = sp.firstChild;                                         // 原本程式用 textContent 寫入，所以第一個子節點就是待辦文字
      if (!tn || tn.nodeType !== 3 || !/(https?:\/\/|www\.)/i.test(tn.nodeValue)) return;
      fill(sp, tn, tn.nodeValue);
    });
  }

  const orig = window.renderTodos;
  if (typeof orig !== 'function') return;
  window.renderTodos = function () { const r = orig.apply(this, arguments); try { decorate(); } catch (e) {} return r; };
  try { decorate(); } catch (e) {}
})();
