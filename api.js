/* api.js｜前端資料層：所有跟 Apps Script 的溝通都只經過這個檔案
 * 之後若改用 Supabase 等資料庫，只要改這裡，其他畫面程式不用動。
 */
const API_CONFIG = {
  url: 'https://script.google.com/macros/s/AKfycbyG6L_RPM0U2FK5K6FduUtkuPlwz1e_UmdtsIEjfZsPt-z3m7Fid45fSjjnRfBifX40/exec',
  token: 'vg-8f3k29xQ7mZp41aLw00'
};

const Api = {
  user() {
    try {
      let u = localStorage.getItem('vigor_user');
      if (!u) {
        u = (prompt('請輸入你的名字（用來記錄是誰修改的）') || '').trim() || '匿名';
        localStorage.setItem('vigor_user', u);
      }
      return u;
    } catch (e) { return '匿名'; }
  },

  async list(table, since) {
    const u = new URL(API_CONFIG.url);
    u.searchParams.set('table', table);
    u.searchParams.set('token', API_CONFIG.token);
    if (since) u.searchParams.set('since', since);
    const res = await fetch(u.toString(), { cache: 'no-store' });
    const j = await res.json();
    if (!j.ok) throw new Error(j.error || 'API error');
    return j;
  },

  // 用 text/plain 可避免 CORS 預檢；且不用 no-cors，所以讀得到成功/失敗結果
  async write(ops) {
    const res = await fetch(API_CONFIG.url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ token: API_CONFIG.token, user: Api.user(), ops })
    });
    const j = await res.json();
    if (!j.ok) throw new Error(j.error || 'API error');
    return j;
  }
};

/**
 * 建立一張資料表的本機倉庫
 *   const Todos = createTable('todos', { onChange: list => {...重畫畫面...} });
 *   Todos.upsert({id, done:true})   // 立即更新畫面（樂觀更新），背景送出
 *   Todos.remove(id)
 *   Todos.sync()                    // 第一次＝全量；之後＝只抓有變動的
 *   Todos.all()  Todos.get(id)  Todos.pending()
 * 離線或送出失敗時，修改會留在佇列，下次 sync 自動補送。
 */
function createTable(name, opts) {
  opts = opts || {};
  const LS = 'vigor_tbl_' + name, QS = 'vigor_q_' + name;
  const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };

  let items = new Map(load(LS, []).map(r => [r.id, r]));
  let queue = load(QS, []);
  let since = '';            // 只存記憶體：每次開頁面先做一次全量，確保和試算表一致
  let flushing = false;

  const all = () => Array.from(items.values());
  const persist = () => { save(LS, all()); save(QS, queue); };
  const emit = () => { if (opts.onChange) opts.onChange(all()); };
  const newId = () => name + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

  async function flush() {
    if (flushing) return;
    flushing = true;
    try {
      while (queue.length) {
        const batch = queue.slice();
        await Api.write(batch);
        queue = queue.slice(batch.length);
        persist();
      }
    } finally { flushing = false; }
  }

  async function sync() {
    try { await flush(); } catch (e) { /* 離線：留在佇列，繼續讀取 */ }
    const pending = new Set(queue.map(o => (o.data ? o.data.id : o.id)));
    const j = await Api.list(name, since);

    if (!since) {                                   // 全量
      const next = new Map();
      j.data.forEach(r => next.set(r.id, r));
      items.forEach((v, id) => { if (pending.has(id)) next.set(id, v); }); // 保留尚未送出的本機修改
      items = next;
    } else {                                        // 增量
      j.data.forEach(r => {
        if (r.deleted_at) items.delete(r.id);
        else if (!pending.has(r.id)) items.set(r.id, r);
      });
    }
    since = new Date(Date.parse(j.serverTime) - 5000).toISOString(); // 保留 5 秒重疊，避免漏資料
    persist(); emit();
    return j;
  }

  function upsert(rec) {
    rec = Object.assign({}, rec);
    rec.id = rec.id || newId();
    items.set(rec.id, Object.assign({}, items.get(rec.id), rec));
    queue.push({ table: name, action: 'upsert', data: rec });
    persist(); emit();
    flush().catch(() => {});
    return rec.id;
  }

  function remove(id) {
    items.delete(id);
    queue.push({ table: name, action: 'delete', id: id });
    persist(); emit();
    flush().catch(() => {});
  }

  return { all, get: id => items.get(id), upsert, remove, sync, pending: () => queue.length };
}

// 分頁可見時才輪詢（預設 60 秒），回到分頁時立即同步一次
function startPolling(tables, ms) {
  const run = () => { if (document.visibilityState === 'visible') tables.forEach(t => t.sync().catch(() => {})); };
  setInterval(run, ms || 60000);
  document.addEventListener('visibilitychange', run);
}
