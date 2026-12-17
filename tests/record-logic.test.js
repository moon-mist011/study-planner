import assert from "node:assert/strict";
import test from "node:test";

import {
  addTaskActual,
  addTaskStudyTime,
  commitTaskRecord,
  completeAchievedPastTasks,
  distributeTotal,
  getStudyRecordGroup,
  getStudySecondsForDate,
  getStudyTaskGroupKey,
  getTaskPool,
  getTaskStudyRecordOnDate,
  getTaskStudySeconds,
  getTaskStudySecondsOnDate,
  hasRecordedAmountForDate,
  reconcileMinimumCompletions,
  syncTaskProgress,
  uncompleteIfBelowMinimum,
} from "../modules/record-logic.js";
import { didReachMinimum } from "../modules/state-model.js";

const TODAY = "2026-12-17";

function makeState(overrides = {}) {
  return {
    goals: [{ id: "goal-1", total: 10, laps: 2, completed: 0 }],
    pools: [{ id: "pool-1", goalId: "goal-1", completed: 0 }],
    tasks: [],
    ...overrides,
  };
}

function makeTask(overrides = {}) {
  return {
    id: "task-1",
    poolId: "pool-1",
    date: TODAY,
    minimum: 3,
    actual: 0,
    completed: false,
    studyLogs: [],
    ...overrides,
  };
}

test("recording below the minimum does not complete the task", () => {
  const task = makeTask();
  const state = makeState({ tasks: [task] });

  commitTaskRecord(state, task.id, 2, TODAY);

  assert.equal(task.actual, 2);
  assert.equal(task.completed, false);
  assert.deepEqual(task.studyLogs, [{ date: TODAY, seconds: 0, amount: 2 }]);
  assert.equal(state.pools[0].completed, 2);
});

test("reaching the minimum is detected once, and not again on additional records", () => {
  const task = makeTask();
  const state = makeState({ tasks: [task] });

  // 未達 → 到達: ポップアップを尋ねる条件になる
  let before = getTaskStudyRecordOnDate(task, TODAY).amount;
  commitTaskRecord(state, task.id, 3, TODAY);
  let after = getTaskStudyRecordOnDate(task, TODAY).amount;
  assert.equal(didReachMinimum(task, before, after), true);
  // 記録自体は保存され、自動完了はしない（完了はポップアップの選択次第）
  assert.equal(task.completed, false);

  // 既に達成済みで未完了のタスクへの追加記録: 尋ねる条件にならない
  before = after;
  commitTaskRecord(state, task.id, 2, TODAY);
  after = getTaskStudyRecordOnDate(task, TODAY).amount;
  assert.equal(after, 5);
  assert.equal(didReachMinimum(task, before, after), false);
  assert.equal(task.completed, false);
});

test("exceeding the minimum in one record counts as reaching it", () => {
  const task = makeTask();
  const state = makeState({ tasks: [task] });

  commitTaskRecord(state, task.id, 10, TODAY);

  assert.equal(didReachMinimum(task, 0, getTaskStudyRecordOnDate(task, TODAY).amount), true);
  assert.equal(task.completed, false);
});

test("a zero-amount record adds no log and does not complete the task", () => {
  const task = makeTask();
  const state = makeState({ tasks: [task] });

  commitTaskRecord(state, task.id, 0, TODAY);

  assert.equal(task.actual, 0);
  assert.deepEqual(task.studyLogs, []);
  assert.equal(task.completed, false);
});

test("commitTaskRecord ignores missing and closed tasks", () => {
  const closed = makeTask({ status: "closed" });
  const state = makeState({ tasks: [closed] });

  commitTaskRecord(state, "missing", 5, TODAY);
  commitTaskRecord(state, closed.id, 5, TODAY);

  assert.equal(closed.actual, 0);
  assert.deepEqual(closed.studyLogs, []);
});

test("reconcile only uncompletes tasks below the minimum (one-way)", () => {
  const belowCompleted = makeTask({
    id: "below", completed: true,
    studyLogs: [{ date: TODAY, seconds: 0, amount: 2 }],
  });
  const achievedUncompleted = makeTask({
    id: "achieved", completed: false,
    studyLogs: [{ date: TODAY, seconds: 0, amount: 5 }],
  });
  const achievedCompleted = makeTask({
    id: "done", completed: true,
    studyLogs: [{ date: TODAY, seconds: 0, amount: 3 }],
  });
  const dailyCompleted = makeTask({
    id: "daily", dailyTodo: true, completed: true, minimum: 0, studyLogs: [],
  });
  const state = makeState({
    tasks: [belowCompleted, achievedUncompleted, achievedCompleted, dailyCompleted],
  });

  const changed = reconcileMinimumCompletions(state, TODAY);

  assert.equal(changed, true);
  // 最低量未満なのに完了 → 未完了に戻る
  assert.equal(belowCompleted.completed, false);
  // 達成済みでも未完了のまま（勝手に完了にしない）
  assert.equal(achievedUncompleted.completed, false);
  // 達成済みの完了は維持
  assert.equal(achievedCompleted.completed, true);
  // 日々のToDoは対象外
  assert.equal(dailyCompleted.completed, true);
});

test("reconcile reports no change when completions are consistent", () => {
  const task = makeTask({
    completed: true,
    studyLogs: [{ date: TODAY, seconds: 0, amount: 3 }],
  });
  const state = makeState({ tasks: [task] });
  state.pools[0].completed = 0;
  task.actual = 3;

  // プール集計は同期されるが、完了状態の変更はない
  assert.equal(reconcileMinimumCompletions(state, TODAY), false);
  assert.equal(task.completed, true);
  assert.equal(state.pools[0].completed, 3);
});

test("uncompleteIfBelowMinimum only acts on completed non-daily tasks", () => {
  const below = makeTask({
    completed: true,
    studyLogs: [{ date: TODAY, seconds: 0, amount: 1 }],
  });
  uncompleteIfBelowMinimum(below, TODAY);
  assert.equal(below.completed, false);

  const daily = makeTask({ dailyTodo: true, completed: true, minimum: 0 });
  uncompleteIfBelowMinimum(daily, TODAY);
  assert.equal(daily.completed, true);

  const achieved = makeTask({
    completed: true,
    studyLogs: [{ date: TODAY, seconds: 0, amount: 3 }],
  });
  uncompleteIfBelowMinimum(achieved, TODAY);
  assert.equal(achieved.completed, true);
});

test("pool and goal progress follow the sum of task actuals, capped at the goal total", () => {
  const state = makeState({
    pools: [
      { id: "pool-1", goalId: "goal-1", completed: 0 },
      { id: "pool-2", goalId: "goal-1", completed: 0 },
    ],
    tasks: [
      makeTask({ id: "t1", poolId: "pool-1", actual: 8 }),
      makeTask({ id: "t2", poolId: "pool-2", actual: 9 }),
      makeTask({ id: "t3", poolId: "other", actual: 100 }),
    ],
  });

  assert.equal(syncTaskProgress(state, "pool-1"), true);
  assert.equal(state.pools[0].completed, 8);
  assert.equal(state.pools[1].completed, 9);
  // 長期計画は関連プール合計（17）を上限 total*laps=20 でキャップ
  assert.equal(state.goals[0].completed, 17);

  state.tasks[1].actual = 20;
  syncTaskProgress(state, "pool-2");
  assert.equal(state.goals[0].completed, 20);

  // 変化がなければ false
  assert.equal(syncTaskProgress(state, "pool-1"), false);
  // 存在しないプールは false
  assert.equal(syncTaskProgress(state, "missing"), false);
});

test("syncTaskProgress includes tasks linked by quiz or goal when poolId is missing", () => {
  const state = makeState({
    pools: [{ id: "pool-1", goalId: "goal-1", sourceQuizId: "quiz-1", completed: 0 }],
    tasks: [
      makeTask({ id: "t1", poolId: "", quizId: "quiz-1", actual: 4 }),
      makeTask({ id: "t2", poolId: "", quizId: "quiz-2", actual: 7 }),
    ],
  });

  syncTaskProgress(state, "pool-1");
  assert.equal(state.pools[0].completed, 4);
});

test("addTaskActual accumulates and syncs the linked pool", () => {
  const task = makeTask({ actual: 1 });
  const state = makeState({ tasks: [task] });

  addTaskActual(state, task, 2);
  addTaskActual(state, task, -1);

  assert.equal(task.actual, 2);
  assert.equal(state.pools[0].completed, 2);
  assert.equal(state.goals[0].completed, 2);
});

test("getTaskPool resolves by poolId, then quiz, then goal", () => {
  const state = makeState({
    pools: [
      { id: "pool-1", sourceQuizId: "quiz-1" },
      { id: "pool-2", sourceGoalId: "goal-1" },
    ],
  });
  assert.equal(getTaskPool(state, { poolId: "pool-2" }).id, "pool-2");
  assert.equal(getTaskPool(state, { quizId: "quiz-1" }).id, "pool-1");
  assert.equal(getTaskPool(state, { sourceGoalId: "goal-1" }).id, "pool-2");
  assert.equal(getTaskPool(state, {}), undefined);
});

test("daily study seconds split legacy seconds, logs, and the running timer by date", () => {
  const task = makeTask({
    studySeconds: 600,
    studyLogs: [
      { date: TODAY, seconds: 300, amount: 2 },
      { date: "2026-12-16", seconds: 120, amount: 1 },
    ],
  });
  const timer = { taskId: task.id, startedAt: 1_000_000 };
  const now = 1_000_000 + 90_500;

  // 累計: レガシー600 + ログ420 + 計測中90
  assert.equal(getTaskStudySeconds(task, timer, now), 1110);
  // 当日: レガシー600（タスク日付=当日）+ ログ300 + 計測中90
  assert.equal(getTaskStudySecondsOnDate(task, TODAY, timer, now), 990);
  // 前日: ログ120のみ（計測中は当日分として数えない）
  assert.equal(getTaskStudySecondsOnDate(task, "2026-12-16", timer, now), 120);
  // タイマーなし
  assert.equal(getTaskStudySeconds(task), 1020);
  assert.equal(getTaskStudySecondsOnDate(task, TODAY), 900);
});

test("a daily todo counts the running timer on any date", () => {
  const task = makeTask({ dailyTodo: true, date: "2026-12-01", studySeconds: 0 });
  const timer = { taskId: task.id, startedAt: 1_000 };

  assert.equal(getTaskStudySecondsOnDate(task, TODAY, timer, 61_000), 60);
});

test("getTaskStudyRecordOnDate returns seconds and amount for the date only", () => {
  const task = makeTask({
    studyLogs: [
      { date: TODAY, seconds: 300, amount: 2 },
      { date: TODAY, seconds: 60, amount: 1 },
      { date: "2026-12-16", seconds: 999, amount: 9 },
    ],
  });

  assert.deepEqual(getTaskStudyRecordOnDate(task, TODAY), { seconds: 360, amount: 3 });
  assert.deepEqual(getTaskStudyRecordOnDate(task, "2026-12-15"), { seconds: 0, amount: 0 });
});

test("getStudySecondsForDate sums across tasks", () => {
  const state = makeState({
    tasks: [
      makeTask({ id: "t1", studyLogs: [{ date: TODAY, seconds: 300, amount: 1 }] }),
      makeTask({ id: "t2", studyLogs: [{ date: TODAY, seconds: 120, amount: 1 }] }),
      makeTask({ id: "t3", studyLogs: [{ date: "2026-12-16", seconds: 999, amount: 1 }] }),
    ],
  });

  assert.equal(getStudySecondsForDate(state, TODAY), 420);
});

test("hasRecordedAmountForDate requires a non-daily task meeting its minimum", () => {
  const state = makeState({
    tasks: [
      makeTask({ id: "t1", studyLogs: [{ date: TODAY, seconds: 0, amount: 2 }] }),
      makeTask({ id: "t2", dailyTodo: true, minimum: 0, studyLogs: [{ date: TODAY, seconds: 0, amount: 9 }] }),
    ],
  });
  assert.equal(hasRecordedAmountForDate(state, TODAY), false);

  state.tasks[0].studyLogs[0].amount = 3;
  assert.equal(hasRecordedAmountForDate(state, TODAY), true);
  assert.equal(hasRecordedAmountForDate(state, "2026-12-16"), false);
});

test("addTaskStudyTime logs on the task date, or today for daily todos", () => {
  const task = makeTask({ date: "2026-12-20" });
  addTaskStudyTime(task, 600, TODAY);
  assert.deepEqual(task.studyLogs, [{ date: "2026-12-20", seconds: 600, amount: 0 }]);

  const daily = makeTask({ dailyTodo: true, date: "2026-12-01" });
  addTaskStudyTime(daily, 300, TODAY);
  assert.deepEqual(daily.studyLogs, [{ date: TODAY, seconds: 300, amount: 0 }]);
});

test("getStudyTaskGroupKey prefers pool, quiz, goal, then task id", () => {
  assert.equal(getStudyTaskGroupKey({ id: "t", poolId: "p", quizId: "q" }), "p");
  assert.equal(getStudyTaskGroupKey({ id: "t", quizId: "q", sourceGoalId: "g" }), "q");
  assert.equal(getStudyTaskGroupKey({ id: "t", sourceGoalId: "g" }), "g");
  assert.equal(getStudyTaskGroupKey({ id: "t" }), "t");
});

test("getStudyRecordGroup collects same-group records for the date", () => {
  const state = makeState({
    tasks: [
      makeTask({ id: "t1", studyLogs: [{ date: TODAY, seconds: 300, amount: 2 }] }),
      makeTask({ id: "t2", studyLogs: [{ date: TODAY, seconds: 0, amount: 1 }] }),
      makeTask({ id: "t3", poolId: "pool-2", studyLogs: [{ date: TODAY, seconds: 999, amount: 9 }] }),
      makeTask({ id: "t4", studyLogs: [{ date: "2026-12-16", seconds: 60, amount: 1 }] }),
    ],
  });

  const group = getStudyRecordGroup(state, "t1", TODAY);
  assert.deepEqual(group.map((item) => item.task.id), ["t1", "t2"]);
  assert.deepEqual(group.map((item) => item.amount), [2, 1]);
  assert.deepEqual(getStudyRecordGroup(state, "missing", TODAY), []);
});

test("distributeTotal adds increases to the first entry and subtracts in order", () => {
  assert.deepEqual(distributeTotal([100, 50], 200), [150, 50]);
  assert.deepEqual(distributeTotal([100, 50], 150), [100, 50]);
  assert.deepEqual(distributeTotal([100, 50], 120), [70, 50]);
  assert.deepEqual(distributeTotal([100, 50], 30), [0, 30]);
  assert.deepEqual(distributeTotal([100, 50], 0), [0, 0]);
  assert.deepEqual(distributeTotal([], 10), []);
});

test("past tasks that reached the minimum are completed automatically", () => {
  const yesterday = "2026-12-16";
  const achievedPast = makeTask({
    id: "achieved-past", date: yesterday,
    studyLogs: [{ date: yesterday, seconds: 0, amount: 5 }],
  });
  const exactlyPast = makeTask({
    id: "exactly-past", date: yesterday,
    studyLogs: [{ date: yesterday, seconds: 0, amount: 3 }],
  });
  const belowPast = makeTask({
    id: "below-past", date: yesterday,
    studyLogs: [{ date: yesterday, seconds: 0, amount: 2 }],
  });
  const achievedToday = makeTask({
    id: "achieved-today",
    studyLogs: [{ date: TODAY, seconds: 0, amount: 5 }],
  });
  const noMinimumPast = makeTask({
    id: "no-minimum-past", date: yesterday, minimum: 0,
    studyLogs: [{ date: yesterday, seconds: 0, amount: 5 }],
  });
  const dailyPast = makeTask({
    id: "daily-past", date: yesterday, dailyTodo: true, minimum: 0,
    studyLogs: [{ date: yesterday, seconds: 0, amount: 5 }],
  });
  const state = makeState({
    tasks: [achievedPast, exactlyPast, belowPast, achievedToday, noMinimumPast, dailyPast],
  });

  assert.equal(completeAchievedPastTasks(state, TODAY), true);
  // 昨日・最低量超過／ちょうど達成 → 完了扱い
  assert.equal(achievedPast.completed, true);
  assert.equal(exactlyPast.completed, true);
  // 最低量未達の過去タスクは未完了のまま
  assert.equal(belowPast.completed, false);
  // 当日は対象外（完了選択ポップアップの仕様を維持）
  assert.equal(achievedToday.completed, false);
  // 最低量なし・日々のToDoは対象外
  assert.equal(noMinimumPast.completed, false);
  assert.equal(dailyPast.completed, false);
  // 2回目は変更なし
  assert.equal(completeAchievedPastTasks(state, TODAY), false);
});
