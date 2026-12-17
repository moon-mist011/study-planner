// 繰り越し・週間プール操作の状態変更ロジック。
// state・今日の日付・ID生成等の依存は引数で受け取り、DOMには触れない。
// ダイアログ表示と保存（saveState）は app.js 側に残す。
// 確定仕様: 週間プールの繰り越しはプール期間を今週へ移す方式（state-model.js の
// carryPoolOver）、closedプールの統合削除（同 mergeClosedPool）は現行挙動のまま。

import { getPoolReturnDestination, hasTaskProgress } from "./placement.js?v=72";
import { createSchedulePool, findSchedulePool, getScheduledQuizzes } from "./schedule-logic.js?v=72";

// 繰り越しダイアログに出す、期限を過ぎた未完了タスクの選択。
export function selectCarryOverdueTasks(tasks, today, { taskIds = null, includeClosed = false } = {}) {
  return (Array.isArray(tasks) ? tasks : []).filter((task) =>
    !task.completed
    && (includeClosed || task.status !== "closed")
    && task.date < today
    && (!taskIds || taskIds.includes(task.id)));
}

// 繰り越し前に、旧形式の累計・勉強時間を日別ログへ実体化して残す。
export function archiveTaskRecord(task) {
  task.studyLogs ||= [];
  const loggedAmount = task.studyLogs.reduce((total, log) => total + Number(log.amount || 0), 0);
  const legacyAmount = Math.max(0, Number(task.actual || 0) - loggedAmount);
  if ((task.studySeconds || 0) > 0 || legacyAmount > 0) {
    task.studyLogs.push({
      date: task.date,
      seconds: task.studySeconds || 0,
      amount: legacyAmount,
    });
  }
  task.studySeconds = 0;
}

// 期限切れタスクを今日へ繰り越す。entries は
// [{ taskId, amount, memo, includeClosed }] で、量の検証は呼び出し側が行う。
// 元タスクは closed にして記録を残し、同じプール（または同じ予定）の
// 今日の未完了タスクがあればそこへ量を足し、無ければ今日のタスクを新規作成する。
export function carryOverdueTasks(state, entries, today, { createId, now = Date.now() } = {}) {
  entries.forEach((entry) => {
    const task = state.tasks.find((item) => item.id === entry.taskId);
    if (!task || task.completed || (task.status === "closed" && !entry.includeClosed) || task.date >= today) return;
    if (state.studyTimer?.taskId === task.id) {
      const timer = state.studyTimer;
      if (timer.startedAt) {
        timer.elapsedSeconds += Math.max(0, Math.floor((now - timer.startedAt) / 1000));
        timer.startedAt = null;
      }
      state.studyTimer = null;
    }
    archiveTaskRecord(task);
    const carryAmount = entry.amount;
    const memo = entry.memo || "";
    task.status = "closed";
    task.carriedToDate = today;
    const existingTodayTask = state.tasks.find((item) =>
      item.id !== task.id
      && item.date === today
      && !item.completed
      && item.status !== "closed"
      && (task.poolId ? item.poolId === task.poolId : task.quizId && item.quizId === task.quizId));

    if (existingTodayTask) {
      existingTodayTask.status = "active";
      existingTodayTask.memo = [existingTodayTask.memo, memo].filter((value, index, values) => value && values.indexOf(value) === index).join("\n");
      existingTodayTask.studyLogs ||= [];
      existingTodayTask.studyLogs.push({ date: today, seconds: 0, amount: carryAmount });
      existingTodayTask.actual = (existingTodayTask.actual || 0) + carryAmount;
      return;
    }

    state.tasks.push({
      ...task,
      id: createId(),
      date: today,
      minimum: 0,
      actual: 0,
      studySeconds: 0,
      studyLogs: [],
      completed: false,
      status: "active",
      carriedToDate: "",
      memo,
    });
  });
}

// 週間プールの残り量。繰り越し可否の判定に使う。
export function getPoolRemaining(pool) {
  return Math.max(0, pool.target - pool.completed);
}

function findTaskSchedule(state, task) {
  return getScheduledQuizzes(state).find((item) => task.sourceGoalId
    ? item.sourceGoalId === task.sourceGoalId
    : item.id === task.quizId);
}

// 「週間プールへ戻す」ダイアログを開いてよいか。
export function canOpenReturnTaskDialog(state, task) {
  if (!task || hasTaskProgress(task, state.studyTimer)) return false;
  const pool = task.poolId ? state.pools.find((item) => item.id === task.poolId) : null;
  if (task.poolId) {
    return Boolean(pool && pool.status === "active");
  }
  if (task.quizId || task.sourceGoalId) {
    const schedule = findTaskSchedule(state, task);
    if (!schedule) return false;
    const schedulePool = findSchedulePool(state, schedule);
    return !(schedulePool && schedulePool.status !== "active");
  }
  return false;
}

// 「週間プールへ戻す」実行時の戻し先解決。予定由来でプールが無ければ作成する。
// 失敗時は error コードを返し、文言は呼び出し側が付ける。
export function resolveReturnTaskPool(state, task, { createId, goalProgress } = {}) {
  if (!task || hasTaskProgress(task, state.studyTimer)) return { error: "task-progress" };
  let pool = task.poolId ? state.pools.find((item) => item.id === task.poolId) : null;
  if (pool && pool.status !== "active") return { error: "pool-not-found" };
  if (!pool && (task.quizId || task.sourceGoalId)) {
    const schedule = findTaskSchedule(state, task);
    if (!schedule) return { error: "schedule-not-found" };
    pool = findSchedulePool(state, schedule);
    if (pool && pool.status !== "active") return { error: "schedule-pool-closed" };
    if (!pool) {
      if (!createSchedulePool(state, schedule, { createId, goalProgress })) {
        return { error: "pool-create-failed" };
      }
      pool = findSchedulePool(state, schedule);
    }
  }
  if (!pool) return { error: "pool-not-found" };
  return { pool };
}

// タスクを週間プールへ戻す状態変更。メモをプールへ移し、ToDoを削除する。
export function applyReturnTaskToPool(state, task, pool, memo) {
  pool.memo = memo;
  if (state.studyTimer?.taskId === task.id) state.studyTimer = null;
  state.tasks = state.tasks.filter((item) => item.id !== task.id);
}

// 週間プールを元の場所（長期計画・予定）へ戻せるか。実績がある場合は戻せない。
export function canReturnPoolToSource(state, poolId) {
  const pool = state.pools.find((item) => item.id === poolId);
  const returnDestination = pool && getPoolReturnDestination(pool, state);
  if (!pool || pool.status !== "active" || !returnDestination) return null;
  const poolTasks = state.tasks.filter((task) => task.poolId === pool.id);
  if (Number(pool.completed || 0) > 0 || poolTasks.some((task) => hasTaskProgress(task, state.studyTimer))) return null;
  return { pool, returnDestination, poolTasks };
}

// 週間プールを戻す状態変更。関連する実績のないToDoとプール自体を削除する。
export function applyReturnPoolToSource(state, poolId) {
  const poolTasks = state.tasks.filter((task) => task.poolId === poolId);
  if (poolTasks.some((task) => task.id === state.studyTimer?.taskId)) state.studyTimer = null;
  state.tasks = state.tasks.filter((task) => task.poolId !== poolId);
  state.pools = state.pools.filter((item) => item.id !== poolId);
}
