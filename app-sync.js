/* app-sync.js
 * 放在 index.html 主程式「之後」載入。
 * 作用：把舊的 syncTodos / pushTodoXxx / syncDesignTasks / pushDesignXxx
 *       換成走新 API（api.js），主程式其他部分完全不用動。
 */

// 本週任務看板：最新新增的排在最上面（試算表是新增的列在最下面，所以這裡倒過來；不動到原陣列）
function newestFirst(list) { return Array.isArray(list) ? list.slice().reverse() : list; }

// 1) 建立兩張資料表；資料一有變動就重畫畫面
const Todos = createTable('todos', {
  onChange: function (list) { TODOS = newestFirst(list); renderTodos(); }
});
const Designs = createTable('design_tasks', {
  onChange: function (list) { DES_TASKS = list; renderDesignTasks(); }
});

// 2) 同步（待辦＋設計任務一起）
window.syncTodos = async function (isManual) {
  setSyncStatus('busy', isManual ? '正在同步…' : '開啟中，自動同步…', '');
  try {
    await Promise.all([Todos.sync(), Designs.sync()]);
    const t = new Date();
    setSyncStatus('ok', '已同步（待辦＋設計任務）',
      '上次同步：' + t.toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
  } catch (err) {
    setSyncStatus('err', '同步失敗：' + err.message + '（先顯示本機快取）', '');
  }
};
window.syncDesignTasks = function (isManual) { return window.syncTodos(isManual); };

// 3) 寫入：原本呼叫 pushXxx 的地方，現在改成寫進新資料表
window.pushTodoToggle = function (id, checked) { Todos.upsert({ id: id, done: checked }); };
window.pushTodoAdd = function (item) { Todos.upsert(item); };
window.pushTodoEdit = function (item) { Todos.upsert(item); };
window.pushTodoDelete = function (id) { Todos.remove(id); };
window.pushDesignAdd = function (task) { Designs.upsert(task); };
window.pushDesignEdit = function (task) { Designs.upsert(task); };
window.pushDesignDelete = function (id) { Designs.remove(id); };

// 4)「⚙️ 同步設定」按鈕：不再貼網址，改成設定你的名字（用來記錄是誰改的）
document.getElementById('btnOpenSyncCfg').onclick = function () {
  const cur = localStorage.getItem('vigor_user') || '';
  const n = prompt('你的名字（用來記錄是誰修改的）', cur);
  if (n !== null && n.trim()) localStorage.setItem('vigor_user', n.trim());
};

// 5) 啟動：先顯示本機快取，再同步，之後每 60 秒背景更新
try { localStorage.removeItem('vigor_todo_only_gs_url'); } catch (e) {}
TODOS = newestFirst(Todos.all());      renderTodos();
DES_TASKS = Designs.all(); renderDesignTasks();
window.syncTodos(false);
startPolling([Todos, Designs], 120000);
