import assert from "node:assert/strict";
import test from "node:test";

import {
  canReturnTaskToPool,
  classifyPastTasks,
  getPoolReturnDestination,
  hasTaskProgress,
  isExpiredPoolTask,
  isScheduleTask,
  orderPoolsForDisplay,
  selectPastPools,
  selectPastQuizSchedules,
  selectPastSubmittedSchedules,
} from "../modules/placement.js";

// 2026-12-16 は水曜日。今週は 2026-12-13(日) 始まり、前週は 2026-12-06 始まり。
const today = "2026-12-16";

test("hasTaskProgress: 完了・実績・勉強時間・ログ・計測中のいずれかで真", () => {
  assert.equal(hasTaskProgress({ id: "t1" }, null), false);
  assert.equal(hasTaskProgress({ id: "t1", completed: true }, null), true);
  assert.equal(hasTaskProgress({ id: "t1", actual: 1 }, null), true);
  assert.equal(hasTaskProgress({ id: "t1", studySeconds: 60 }, null), true);
  assert.equal(hasTaskProgress({ id: "t1", studyLogs: [{ date: today }] }, null), true);
  assert.equal(hasTaskProgress({ id: "t1" }, { taskId: "t1", hasStarted: true }), true);
  assert.equal(hasTaskProgress({ id: "t1" }, { taskId: "t1", elapsedSeconds: 5 }), true);
  // 別タスクの計測中や、未開始のタイマーは進捗に数えない
  assert.equal(hasTaskProgress({ id: "t1" }, { taskId: "t2", hasStarted: true }), false);
  assert.equal(hasTaskProgress({ id: "t1" }, { taskId: "t1" }), false);
});

test("canReturnTaskToPool: プール由来はプールが active のときだけ戻せる", () => {
  const state = {
    pools: [
      { id: "p1", status: "active" },
      { id: "p2", status: "closed" },
    ],
    quizzes: [],
    goals: [],
  };
  assert.equal(canReturnTaskToPool({ poolId: "p1" }, state), true);
  assert.equal(canReturnTaskToPool({ poolId: "p2" }, state), false);
  assert.equal(canReturnTaskToPool({ poolId: "missing" }, state), false);
  assert.equal(canReturnTaskToPool({ poolId: "p1", status: "closed" }, state), false);
});

test("canReturnTaskToPool: 予定由来は対応プールが無いか active なら戻せる", () => {
  const quiz = { id: "q1", kind: "quiz", date: "2026-12-20" };
  const base = { pools: [], quizzes: [quiz], goals: [] };
  assert.equal(canReturnTaskToPool({ quizId: "q1" }, base), true);
  assert.equal(canReturnTaskToPool({ quizId: "unknown" }, base), false);
  const withClosedPool = {
    ...base,
    pools: [{ id: "p1", sourceQuizId: "q1", status: "closed" }],
  };
  assert.equal(canReturnTaskToPool({ quizId: "q1" }, withClosedPool), false);
});

test("isExpiredPoolTask: プール終了日が今日より前なら期限切れ（当日は含まない）", () => {
  const pools = [{ id: "p1", end: "2026-12-15" }, { id: "p2", end: today }, { id: "p3" }];
  assert.equal(isExpiredPoolTask({ poolId: "p1" }, pools, today), true);
  assert.equal(isExpiredPoolTask({ poolId: "p2" }, pools, today), false);
  assert.equal(isExpiredPoolTask({ poolId: "p3" }, pools, today), false);
  assert.equal(isExpiredPoolTask({}, pools, today), false);
});

test("getPoolReturnDestination: 戻し先が存在するときだけ名前を返す", () => {
  const state = { quizzes: [{ id: "q1" }], goals: [{ id: "g1" }] };
  assert.equal(getPoolReturnDestination({ sourceQuizId: "q1" }, state), "予定");
  assert.equal(getPoolReturnDestination({ sourceQuizId: "gone" }, state), "");
  assert.equal(getPoolReturnDestination({ goalId: "g1" }, state), "長期計画");
  assert.equal(getPoolReturnDestination({ goalId: "gone" }, state), "");
  assert.equal(getPoolReturnDestination({}, state), "");
});

test("isScheduleTask と classifyPastTasks: 日々・予定・イベントへ振り分ける", () => {
  const pools = [{ id: "p1", sourceQuizId: "q1" }, { id: "p2", goalId: "g1" }];
  assert.equal(isScheduleTask({ quizId: "q1" }, pools), true);
  assert.equal(isScheduleTask({ sourceGoalId: "g1" }, pools), true);
  assert.equal(isScheduleTask({ poolId: "p1" }, pools), true);
  assert.equal(isScheduleTask({ poolId: "p2" }, pools), false);
  assert.equal(isScheduleTask({}, pools), false);

  const tasks = [
    { id: "daily", dailyTodo: true },
    { id: "daily-quiz", dailyTodo: true, quizId: "q1" },
    { id: "quiz", quizId: "q1" },
    { id: "event", poolId: "p2" },
  ];
  const { dailyTasks, scheduleTasks, eventTasks } = classifyPastTasks(tasks, pools);
  assert.deepEqual(dailyTasks.map((t) => t.id), ["daily", "daily-quiz"]);
  assert.deepEqual(scheduleTasks.map((t) => t.id), ["quiz"]);
  assert.deepEqual(eventTasks.map((t) => t.id), ["event"]);
});

test("orderPoolsForDisplay: 前週未完了が最上部、前週完了と前々週は含めない", () => {
  const pools = [
    { id: "current", start: "2026-12-13", end: "2026-12-19", target: 10, completed: 0 },
    { id: "prev-incomplete-late", start: "2026-12-08", end: "2026-12-12", target: 10, completed: 3 },
    { id: "prev-incomplete-early", start: "2026-12-06", end: "2026-12-12", target: 10, completed: 0 },
    { id: "prev-complete", start: "2026-12-06", end: "2026-12-12", target: 10, completed: 10 },
    { id: "older-incomplete", start: "2026-11-29", end: "2026-12-05", target: 10, completed: 0 },
    { id: "future", start: "2026-12-20", end: "2026-12-26", target: 10, completed: 0 },
  ];
  const { previousIncompletePools, currentPools, pools: ordered } = orderPoolsForDisplay(pools, [], today);
  assert.deepEqual(previousIncompletePools.map((p) => p.id), ["prev-incomplete-early", "prev-incomplete-late"]);
  assert.deepEqual(currentPools.map((p) => p.id), ["current", "future"]);
  assert.deepEqual(ordered.map((p) => p.id), [
    "prev-incomplete-early", "prev-incomplete-late", "current", "future",
  ]);
});

test("orderPoolsForDisplay: 週境界（前週最終日・今週初日）", () => {
  // 前週は 2026-12-06〜12-12、今週は 2026-12-13〜12-19
  const pools = [
    { id: "prev-last-day", start: "2026-12-06", end: "2026-12-12", target: 10, completed: 0 },
    { id: "this-first-day", start: "2026-12-13", end: "2026-12-13", target: 10, completed: 0 },
    { id: "before-prev", start: "2026-11-29", end: "2026-12-05", target: 10, completed: 0 },
  ];
  const { pools: ordered } = orderPoolsForDisplay(pools, [], today);
  assert.deepEqual(ordered.map((p) => p.id), ["prev-last-day", "this-first-day"]);
  // 週が替わると前週未完了も過去行きになる
  const nextWeek = orderPoolsForDisplay(pools, [], "2026-12-20");
  assert.deepEqual(nextWeek.pools.map((p) => p.id), ["this-first-day"]);
});

test("selectPastPools: 前週完了と前々週以前を終了日の降順で返す", () => {
  const pools = [
    { id: "current", start: "2026-12-13", end: "2026-12-19", target: 10, completed: 0 },
    { id: "prev-incomplete", start: "2026-12-06", end: "2026-12-12", target: 10, completed: 3 },
    { id: "prev-complete", start: "2026-12-06", end: "2026-12-12", target: 10, completed: 10 },
    { id: "older", start: "2026-11-29", end: "2026-12-05", target: 10, completed: 0 },
  ];
  assert.deepEqual(selectPastPools(pools, [], today).map((p) => p.id), ["prev-complete", "older"]);
});

test("selectPastQuizSchedules: 過ぎた小テストだけ、タスク化済みは二重表示しない", () => {
  const schedules = [
    { id: "past-quiz", kind: "quiz", date: "2026-12-15", period: 2 },
    { id: "past-quiz-early", kind: "quiz", date: "2026-12-15", period: 1 },
    { id: "today-quiz", kind: "quiz", date: today },
    { id: "past-submission", kind: "submission", date: "2026-12-14" },
    { id: "tasked-quiz", kind: "quiz", date: "2026-12-14" },
    { id: "pool-quiz", kind: "quiz", date: "2026-12-13" },
  ];
  const scheduleTasks = [{ id: "t1", quizId: "tasked-quiz" }, { id: "t2", poolId: "p1" }];
  const pools = [{ id: "p1", sourceQuizId: "pool-quiz" }];
  assert.deepEqual(
    selectPastQuizSchedules(schedules, scheduleTasks, pools, today).map((q) => q.id),
    ["past-quiz-early", "past-quiz"],
  );
});

test("selectPastSubmittedSchedules: 提出済みだけ拾い、タスク表示済みは除く", () => {
  const schedules = [
    { id: "submitted", kind: "submission", date: "2026-12-20" },
    { id: "unsubmitted", kind: "submission", date: "2026-12-10" },
    { id: "submitted-shown", kind: "submission", date: "2026-12-18" },
    { id: "goal-submitted", kind: "submission", date: "2026-12-22", sourceGoalId: "g1" },
  ];
  const state = {
    tasks: [
      { id: "t1", quizId: "submitted", submitted: true },
      { id: "t2", quizId: "submitted-shown", submitted: true },
      { id: "t3", sourceGoalId: "g1", submitted: true },
    ],
    pools: [],
  };
  const scheduleTasks = [{ id: "t2", quizId: "submitted-shown" }];
  assert.deepEqual(
    selectPastSubmittedSchedules(schedules, scheduleTasks, state).map((q) => q.id),
    ["goal-submitted", "submitted"],
  );
});
