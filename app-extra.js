/* app-extra.js
 * 放在 index.html 最後面載入（在 app-sync.js 之後）。
 * 功能：1) 頂部日期後面加上即時時間
 *       2) 顯示「今日節日」；今天沒有時顯示「下一個節日」與倒數天數
 */
(function () {
  const WD = ['週日', '週一', '週二', '週三', '週四', '週五', '週六'];

  // ───────── 節日資料（想增減、改名稱，直接改這裡就好）─────────
  // 格式：[月, 日, '名稱']
  const FIXED = [
    [1, 1, '元旦'],
    [2, 4, '世界癌症日'],
    [2, 14, '情人節'],
    [2, 28, '和平紀念日'],
    [3, 8, '國際婦女節'],
    [3, 14, '白色情人節'],
    [3, 20, '國際幸福日'],
    [3, 22, '世界水日'],
    [4, 4, '兒童節'],
    [4, 7, '世界衛生日'],
    [4, 22, '世界地球日'],
    [4, 23, '世界讀書日'],
    [5, 1, '勞動節'],
    [5, 12, '國際護師節'],
    [5, 20, '520 網路情人節'],
    [5, 31, '世界無菸日'],
    [6, 5, '世界環境日'],
    [6, 18, '618 年中購物節'],
    [7, 28, '世界肝炎日'],
    [8, 8, '父親節'],
    [9, 28, '教師節'],
    [9, 29, '世界心臟日'],
    [10, 10, '國慶日／世界心理健康日'],
    [10, 25, '光復節'],
    [10, 31, '萬聖節'],
    [11, 11, '雙 11'],
    [11, 14, '世界糖尿病日'],
    [12, 1, '世界愛滋病日'],
    [12, 5, '國際志工日'],
    [12, 10, '世界人權日'],
    [12, 12, '雙 12'],
    [12, 24, '平安夜'],
    [12, 25, '聖誕節／行憲紀念日'],
    [12, 31, '跨年夜']
  ];

  // 自己的特殊日子（院慶、固定活動日等，每年固定這一天），例如：[9, 15, '維格院慶']
  const CUSTOM = [
  ];

  // 只發生一次的特殊日期（開幕、活動等，有指定年份，不會每年重複）
  // 格式：[年, 月, 日, '名稱']
  const ONCE = [
    [2027, 2, 20, '維格翰仕（南崁）開幕活動']
  ];

  // 農曆節日：[農曆月, 農曆日, '名稱']（由瀏覽器自動換算，不用每年更新）
  const LUNAR = [
    [1, 1, '春節'],
    [1, 15, '元宵節'],
    [5, 5, '端午節'],
    [7, 7, '七夕'],
    [7, 15, '中元節'],
    [8, 15, '中秋節'],
    [9, 9, '重陽節']
  ];

  // 農曆校正：瀏覽器的農曆換算在春節落在午夜邊界的年份會差一天，這裡人工修正
  // 格式：'年-月-日': { remove:[要移除的名稱], add:[要加入的名稱] }
  // 已依官方曆法校正 2027、2030；其他年份請於年底對照政府行事曆確認
  const LUNAR_FIX = {
    '2027-2-5':  { add: ['除夕'] },
    '2027-2-6':  { remove: ['除夕'], add: ['春節'] },
    '2027-2-7':  { remove: ['春節'] },
    '2027-2-20': { add: ['元宵節'] },
    '2027-2-21': { remove: ['元宵節'] },
    '2030-2-1':  { remove: ['除夕'] },
    '2030-2-2':  { remove: ['春節'], add: ['除夕'] },
    '2030-2-3':  { add: ['春節'] },
    '2030-2-16': { remove: ['元宵節'] },
    '2030-2-17': { add: ['元宵節'] }
  };

  // 「第 N 個星期幾」類節日：[月, 星期(0=日), 第幾個, '名稱', 往後偏移幾天]
  const RULES = [
    [5, 0, 2, '母親節'],
    [11, 4, 4, '感恩節'],
    [11, 4, 4, '黑色星期五', 1]
  ];

  // ───────── 計算 ─────────
  function nthWeekday(y, month, wd, n) {
    const first = new Date(y, month - 1, 1, 12);
    const offset = (wd - first.getDay() + 7) % 7;
    return new Date(y, month - 1, 1 + offset + (n - 1) * 7, 12);
  }

  function lunarOf(d) {
    try {
      const parts = new Intl.DateTimeFormat('en-u-ca-chinese', { month: 'numeric', day: 'numeric' }).formatToParts(d);
      let m = '', day = '';
      parts.forEach(function (p) {
        if (p.type === 'month') m = p.value;   // 閏月會是 "5bis"，不會誤判成一般月份
        if (p.type === 'day') day = p.value;
      });
      return m && day ? { m: m, day: day } : null;
    } catch (e) { return null; }
  }

  function holidaysOn(d) {
    const out = [];
    const y = d.getFullYear(), m = d.getMonth() + 1, day = d.getDate();

    FIXED.concat(CUSTOM).forEach(function (h) {
      if (h[0] === m && h[1] === day) out.push(h[2]);
    });

    ONCE.forEach(function (h) {
      if (h[0] === y && h[1] === m && h[2] === day) out.push(h[3]);
    });

    RULES.forEach(function (r) {
      const t = nthWeekday(y, r[0], r[1], r[2]);
      if (r[4]) t.setDate(t.getDate() + r[4]);
      if (t.getMonth() + 1 === m && t.getDate() === day) out.push(r[3]);
    });

    let lun = [];
    const L = lunarOf(d);
    if (L) {
      LUNAR.forEach(function (h) {
        if (L.m === String(h[0]) && L.day === String(h[1])) lun.push(h[2]);
      });
      const next = new Date(y, m - 1, day + 1, 12);
      const N = lunarOf(next);
      if (N && N.m === '1' && N.day === '1') lun.push('除夕');
    }
    const fix = LUNAR_FIX[y + '-' + m + '-' + day];
    if (fix) {
      lun = lun.filter(function (n) { return !(fix.remove || []).includes(n); });
      lun = lun.concat(fix.add || []);
    }
    return out.concat(lun);
  }

  // ───────── 畫面 ─────────
  function pad(n) { return String(n).padStart(2, '0'); }

  function renderHoliday(d) {
    const todayEl = document.getElementById('today');
    if (!todayEl) return;
    let el = document.getElementById('holidayLine');
    if (!el) {
      el = document.createElement('p');
      el.id = 'holidayLine';
      el.className = 'sub';
      el.style.margin = '0 0 8px';
      todayEl.style.marginBottom = '2px';
      todayEl.insertAdjacentElement('afterend', el);
    }
    const base = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12);
    const list = holidaysOn(base);
    if (list.length) {
      el.textContent = '🎉 今日節日：' + list.join('、');
      return;
    }
    for (let i = 1; i <= 400; i++) {
      const n = new Date(base.getFullYear(), base.getMonth(), base.getDate() + i, 12);
      const h = holidaysOn(n);
      if (h.length) {
        el.textContent = '🗓️ 今天沒有特殊節日｜下一個：' + h.join('、') +
          '（' + (n.getMonth() + 1) + '/' + n.getDate() + '，還有 ' + i + ' 天）';
        return;
      }
    }
    el.textContent = '';
  }

  let lastDay = '';
  function tick() {
    const d = new Date();
    const todayEl = document.getElementById('today');
    if (todayEl) {
      todayEl.textContent = '今天是 ' + d.getFullYear() + '/' + (d.getMonth() + 1) + '/' + d.getDate() +
        ' ' + WD[d.getDay()] + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
    }
    const key = d.toDateString();
    if (key !== lastDay) { lastDay = key; renderHoliday(d); }  // 跨日自動更新節日
  }

  if (typeof document !== 'undefined' && document.getElementById) {
    tick();
    setInterval(tick, 1000);
  }

  // 提供測試用（不影響網頁）
  if (typeof globalThis !== 'undefined') globalThis.__holidaysOn = holidaysOn;
})();
