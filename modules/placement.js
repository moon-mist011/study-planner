// 表示振り分け判定。state と今日の日付を引数で受け取る純粋関数だけを置く。
// 確定仕様: 前週の未完了プールは週間プール最上部に薄青、前週の完了プールと
// 前々週以前のプールは過去セクションへ、期限切れは2段階色（判定自体は
// state-model.js の getTaskOverdueStage 等）。

import { findSchedulePool, getScheduledQuizzes } from "./schedule-logic.js?v=67";
import {
  getPoolDisplayPlacement,
  isPastQuizSchedule,
  isSubmittedSchedule,
} from "./state-model.js?v=67";

export function hasTaskProgress(task, studyTimer) {
  return task.completed || Number(task.actual || 0) > 0 || Number(task.studySeconds || 0) > 0
    || (task.studyLogs || []).length > 0
    || (studyTimer?.taskId === task.id
      && (studyTimer.hasStarted || studyTimer.startedAt || Number(studyTimer.elapsedSeconds || 0) > 0));
}

export function canReturnTaskToPool(task, state) {
  if (task.status === "closed") return false;
  if (task.poolId) {
    const pool = state.pools.find((item) => item.id === task.poolId);
    return pool?.status === "active";
  }
  const quiz = getScheduledQuizzes(state).find((item) => task.sourceGoalId
    ? item.sourceGoalId === task.sourceGoalId
    : item.id === task.quizId);
  if (!quiz) return false;
  const pool = findSchedulePool(state, quiz);
  return !pool || pool.status === "active";
}

export function isExpiredPoolTask(task, pools, today) {
  const pool = pools.find((item) => item.id === task.poolId);
  return Boolean(pool?.end && pool.end < today);
}

export function getPoolReturnDestination(pool, { quizzes = [], goals = [] } = {}) {
  if (pool.sourceQuizId) {
    return quizzes.some((quiz) => quiz.id === pool.sourceQuizId) ? "予定" : "";
  }
  return goals.some((goal) => goal.id === pool.goalId) ? "長期計画" : "";
}

export function isScheduleTask(task, pools) {
  const pool = pools.find((item) => item.id === task.poolId);
  return Boolean(task.quizId || task.sourceGoalId || pool?.sourceQuizId || pool?.sourceGoalId);
}

// 過去セクションのタスクを、日々のToDo / 小テスト・提出物 / イベント配下に分ける。
export function classifyPastTasks(pastTasks, pools) {
  return {
    dailyTasks: pastTasks.filter((task) => task.dailyTodo),
    scheduleTasks: pastTasks.filter((task) => !task.dailyTodo && isScheduleTask(task, pools)),
    eventTasks: pastTasks.filter((task) => !task.dailyTodo && !isScheduleTask(task, pools)),
  };
}

// 週間プール欄の表示順: 前週の未完了プールを最上部に置き、
// それぞれ開始日の昇順に並べる。過去行きプールは含めない。
export function orderPoolsForDisplay(pools, tasks, today) {
  const previousIncompletePools = pools
    .filter((pool) => getPoolDisplayPlacement(pool, tasks, today) === "previous-incomplete")
    .sort((a, b) => a.start.localeCompare(b.start));
  const currentPools = pools
    .filter((pool) => getPoolDisplayPlacement(pool, tasks, today) === "current")
    .sort((a, b) => a.start.localeCompare(b.start));
  return {
    previousIncompletePools,
    currentPools,
    pools: [...previousIncompletePools, ...currentPools],
  };
}

// 過去セクションの週間プール欄行き（前週の完了プールと前々週以前）。
// 終了日の降順、同日は開始日の降順。
export function selectPastPools(pools, tasks, today) {
  return pools
    .filter((pool) => getPoolDisplayPlacement(pool, tasks, today) === "past")
    .sort((a, b) => (b.end || "").localeCompare(a.end || "") || (b.start || "").localeCompare(a.start || ""));
}

// 日付の過ぎた小テストは、タスク化されていないものも予定カードとして過去に表示する。
// 既にタスクカードが過去に表示されている小テストは二重表示を避けて予定カードを出さない。
// schedules は科目フィルター適用済みの予定一覧を受け取る。
export function selectPastQuizSchedules(schedules, scheduleTasks, pools, today) {
  return schedules
    .filter((quiz) => isPastQuizSchedule(quiz, today))
    .filter((quiz) => !scheduleTasks.some((task) => task.quizId === quiz.id
      || pools.find((pool) => pool.id === task.poolId)?.sourceQuizId === quiz.id))
    .sort((a, b) => b.date.localeCompare(a.date) || (a.period || 99) - (b.period || 99));
}

// 提出済み提出物は予定一覧から外れる。タスクカードが既に過去に出ていれば
// 二重表示を避け、期限前提出などでタスクが過去に出ない場合だけ予定カードで拾う。
// schedules は科目フィルター適用済みの予定一覧を受け取る。
export function selectPastSubmittedSchedules(schedules, scheduleTasks, state) {
  return schedules
    .filter((quiz) => isSubmittedSchedule(quiz, state.tasks, state.pools))
    .filter((quiz) => !scheduleTasks.some((task) => {
      const pool = state.pools.find((item) => item.id === task.poolId);
      return quiz.sourceGoalId
        ? task.sourceGoalId === quiz.sourceGoalId || pool?.sourceGoalId === quiz.sourceGoalId
        : task.quizId === quiz.id || pool?.sourceQuizId === quiz.id;
    }))
    .sort((a, b) => b.date.localeCompare(a.date));
}
