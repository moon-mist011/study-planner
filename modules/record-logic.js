// 勉強記録の集計と完了判定。
// state・今日の日付・計測中タイマーは引数で受け取り、DOMには触れない。
// ダイアログ表示（最低量達成時の確認）は app.js 側に残す。

import { isTaskMinimumAchieved } from "./state-model.js?v=72";

function activeTimerSeconds(studyTimer, task, now) {
  return studyTimer?.taskId === task.id && studyTimer.startedAt
    ? Math.max(0, Math.floor(((now ?? Date.now()) - studyTimer.startedAt) / 1000))
    : 0;
}

export function getTaskStudySeconds(task, studyTimer = null, now) {
  const loggedSeconds = (task.studyLogs || []).reduce((total, log) => total + log.seconds, 0);
  return (task.studySeconds || 0) + loggedSeconds + activeTimerSeconds(studyTimer, task, now);
}

export function getTaskStudySecondsOnDate(task, date, studyTimer = null, now) {
  const taskDateSeconds = task.date === date ? (task.studySeconds || 0) : 0;
  const activeSeconds = (task.dailyTodo || task.date === date)
    ? activeTimerSeconds(studyTimer, task, now)
    : 0;
  const loggedSeconds = (task.studyLogs || [])
    .filter((log) => log.date === date)
    .reduce((total, log) => total + log.seconds, 0);
  return taskDateSeconds + activeSeconds + loggedSeconds;
}

export function getTaskStudyRecordOnDate(task, date, studyTimer = null, now) {
  const logs = task.studyLogs || [];
  const amountOnDate = logs
    .filter((log) => log.date === date)
    .reduce((total, log) => total + log.amount, 0);
  return {
    seconds: getTaskStudySecondsOnDate(task, date, studyTimer, now),
    amount: amountOnDate,
  };
}

export function getStudyTaskGroupKey(task) {
  return task.poolId || task.quizId || task.sourceGoalId || task.id;
}

export function getStudySecondsForDate(state, date, studyTimer = null, now) {
  return state.tasks
    .reduce((total, task) => total + getTaskStudySecondsOnDate(task, date, studyTimer, now), 0);
}

export function hasRecordedAmountForDate(state, date) {
  return state.tasks.some((task) => isTaskMinimumAchieved(task, getTaskStudyRecordOnDate(task, date).amount));
}

export function getTaskPool(state, task) {
  if (task.poolId) return state.pools.find((item) => item.id === task.poolId);
  return state.pools.find((pool) => (task.quizId && pool.sourceQuizId === task.quizId)
    || (task.sourceGoalId && pool.sourceGoalId === task.sourceGoalId));
}

export function syncTaskProgress(state, poolId) {
  const pool = state.pools.find((item) => item.id === poolId);
  if (!pool) return false;
  const goal = state.goals.find((item) => item.id === pool.goalId);
  const relatedPools = goal
    ? state.pools.filter((item) => item.goalId === goal.id)
    : [pool];
  let changed = false;
  relatedPools.forEach((item) => {
    const completed = state.tasks
      .filter((task) => task.poolId === item.id || (!task.poolId && (
        (item.sourceQuizId && task.quizId === item.sourceQuizId)
        || (item.sourceGoalId && task.sourceGoalId === item.sourceGoalId)
      )))
      .reduce((total, task) => total + Number(task.actual || 0), 0);
    if (item.completed !== completed) changed = true;
    item.completed = completed;
  });
  if (goal) {
    const goalCompleted = relatedPools
      .reduce((total, item) => total + Number(item.completed || 0), 0);
    const cappedGoalCompleted = Math.min(goal.total * goal.laps, goalCompleted);
    if (goal.completed !== cappedGoalCompleted) changed = true;
    goal.completed = cappedGoalCompleted;
  }
  return changed;
}

export function addTaskActual(state, task, amount) {
  task.actual = (task.actual || 0) + amount;
  const pool = getTaskPool(state, task);
  if (pool) syncTaskProgress(state, pool.id);
}

// 最低量未満に戻った場合のみ未完了へ戻す。最低量達成で自動完了にはしない。
export function uncompleteIfBelowMinimum(task, today) {
  if (task.dailyTodo || !task.completed) return;
  const targetAmount = getTaskStudyRecordOnDate(task, task.date || today).amount;
  if (!isTaskMinimumAchieved(task, targetAmount)) task.completed = false;
}

export function reconcileMinimumCompletions(state, today) {
  let changed = false;
  state.tasks.forEach((task) => {
    if (task.dailyTodo) return;
    if (!task.completed) return;
    const targetDate = task.date || today;
    const todayAmount = getTaskStudyRecordOnDate(task, targetDate).amount;
    if (!isTaskMinimumAchieved(task, todayAmount)) {
      task.completed = false;
      changed = true;
    }
  });
  state.pools.forEach((pool) => syncTaskProgress(state, pool.id));
  return changed;
}

export function commitTaskRecord(state, taskId, amount, today) {
  const task = state.tasks.find((item) => item.id === taskId);
  if (!task || task.status === "closed") return;
  addTaskActual(state, task, amount);
  if (amount > 0) {
    task.studyLogs ||= [];
    task.studyLogs.push({ date: task.date || today, seconds: 0, amount });
  }
  uncompleteIfBelowMinimum(task, today);
}

export function addTaskStudyTime(task, seconds, today) {
  task.studyLogs ||= [];
  task.studyLogs.push({
    date: task.dailyTodo ? today : task.date,
    seconds,
    amount: 0,
  });
}

// 日付が過ぎたタスクは、最低量を達成していれば完了扱いにする。
// 当日のタスクは対象外（最低量到達時に完了扱いにするか選べる仕様を維持）。
// 最低量が設定されていないタスク（日々のToDo・予定由来タスク等）も対象外。
export function completeAchievedPastTasks(state, today) {
  if (!state || !Array.isArray(state.tasks) || !today) return false;
  let changed = false;
  state.tasks.forEach((task) => {
    if (task.dailyTodo || task.completed || task.status === "closed") return;
    if (!task.date || task.date >= today) return;
    if (!(Number(task.minimum || 0) > 0)) return;
    const amount = getTaskStudyRecordOnDate(task, task.date).amount;
    if (isTaskMinimumAchieved(task, amount)) {
      task.completed = true;
      changed = true;
    }
  });
  return changed;
}

export function getStudyRecordGroup(state, taskId, date, studyTimer = null, now) {
  const selected = state.tasks.find((task) => task.id === taskId);
  if (!selected) return [];
  const key = getStudyTaskGroupKey(selected);
  return state.tasks
    .filter((task) => getStudyTaskGroupKey(task) === key)
    .map((task) => ({ task, ...getTaskStudyRecordOnDate(task, date, studyTimer, now) }))
    .filter((item) => item.seconds > 0 || item.amount > 0);
}

// 増えた分は最初の記録に足し、減った分は順に差し引く
export function distributeTotal(values, newTotal) {
  let difference = newTotal - values.reduce((total, value) => total + value, 0);
  return values.map((value, index) => {
    if (difference > 0 && index === 0) return value + difference;
    if (difference >= 0) return value;
    const reduction = Math.min(value, -difference);
    difference += reduction;
    return value - reduction;
  });
}
