import assert from "node:assert/strict";
import test from "node:test";

import {
  applyReturnPoolToSource,
  applyReturnTaskToPool,
  archiveTaskRecord,
  canOpenReturnTaskDialog,
  canReturnPoolToSource,
  carryOverdueTasks,
  getPoolRemaining,
  resolveReturnTaskPool,
  selectCarryOverdueTasks,
} from "../modules/pool-operations.js";

const today = "2026-12-16";
let idCounter = 0;
const createId = () => `new-${++idCounter}`;
const goalProgress = (goal) => goal.completed || 0;

function baseState() {
  return {
    pools: [],
    tasks: [],
    quizzes: [],
    goals: [],
    studyTimer: null,
  };
}

test("selectCarryOverdueTasks: 過去日付の未完了だけを選び、closedは指定時のみ含める", () => {
  const tasks = [
    { id: "a", date: "2026-12-15", completed: false, status: "active" },
    { id: "b", date: "2026-12-15", completed: true, status: "active" },
    { id: "c", date: "2026-12-15", completed: false, status: "closed" },
    { id: "d", date: today, completed: false, status: "active" },
    { id: "e", date: "2026-12-17", completed: false, status: "active" },
  ];
  assert.deepEqual(selectCarryOverdueTasks(tasks, today).map((t) => t.id), ["a"]);
  assert.deepEqual(
    selectCarryOverdueTasks(tasks, today, { includeClosed: true }).map((t) => t.id),
    ["a", "c"],
  );
  assert.deepEqual(
    selectCarryOverdueTasks(tasks, today, { taskIds: ["c", "d"], includeClosed: true }).map((t) => t.id),
    ["c"],
  );
  assert.deepEqual(selectCarryOverdueTasks(null, today), []);
});

test("archiveTaskRecord: 旧形式の累計と勉強時間を日別ログへ実体化する", () => {
  const task = {
    date: "2026-12-15",
    actual: 5,
    studySeconds: 600,
    studyLogs: [{ date: "2026-12-14", seconds: 300, amount: 2 }],
  };
  archiveTaskRecord(task);
  assert.deepEqual(task.studyLogs, [
    { date: "2026-12-14", seconds: 300, amount: 2 },
    { date: "2026-12-15", seconds: 600, amount: 3 },
  ]);
  assert.equal(task.studySeconds, 0);

  // ログで説明できる分だけなら追加しない
  const logged = { date: "2026-12-15", actual: 2, studySeconds: 0, studyLogs: [{ date: "2026-12-15", seconds: 0, amount: 2 }] };
  archiveTaskRecord(logged);
  assert.equal(logged.studyLogs.length, 1);

  // actual がログ合計より小さい場合は legacyAmount を0で下限にする
  const over = { date: "2026-12-15", actual: 1, studySeconds: 60, studyLogs: [{ date: "2026-12-15", seconds: 0, amount: 3 }] };
  archiveTaskRecord(over);
  assert.deepEqual(over.studyLogs.at(-1), { date: "2026-12-15", seconds: 60, amount: 0 });
});

test("carryOverdueTasks: 今日のタスクが無ければ新規作成し、元タスクはclosedで記録を残す", () => {
  idCounter = 0;
  const state = baseState();
  state.tasks = [{
    id: "old",
    poolId: "p1",
    title: "教材",
    date: "2026-12-15",
    minimum: 3,
    actual: 2,
    studySeconds: 300,
    studyLogs: [],
    completed: false,
    status: "active",
    memo: "旧メモ",
  }];
  carryOverdueTasks(state, [{ taskId: "old", amount: 4, memo: "続き", includeClosed: false }], today, { createId });

  const old = state.tasks.find((t) => t.id === "old");
  assert.equal(old.status, "closed");
  assert.equal(old.carriedToDate, today);
  assert.deepEqual(old.studyLogs, [{ date: "2026-12-15", seconds: 300, amount: 2 }]);
  assert.equal(old.studySeconds, 0);

  const created = state.tasks.find((t) => t.id === "new-1");
  assert.equal(created.date, today);
  assert.equal(created.poolId, "p1");
  assert.equal(created.minimum, 0);
  assert.equal(created.actual, 0);
  assert.deepEqual(created.studyLogs, []);
  assert.equal(created.completed, false);
  assert.equal(created.status, "active");
  assert.equal(created.carriedToDate, "");
  assert.equal(created.memo, "続き");
});

test("carryOverdueTasks: 同じプールの今日のタスクがあれば量を足し、メモを重複なく結合する", () => {
  const state = baseState();
  state.tasks = [
    { id: "old", poolId: "p1", date: "2026-12-14", actual: 0, studyLogs: [], completed: false, status: "active" },
    {
      id: "today-task", poolId: "p1", date: today, actual: 1, minimum: 3,
      studyLogs: [{ date: today, seconds: 0, amount: 1 }], completed: false, status: "active", memo: "既存",
    },
  ];
  carryOverdueTasks(state, [{ taskId: "old", amount: 5, memo: "既存", includeClosed: false }], today, { createId });
  assert.equal(state.tasks.length, 2);
  const todayTask = state.tasks.find((t) => t.id === "today-task");
  assert.equal(todayTask.status, "active");
  assert.equal(todayTask.actual, 6);
  assert.equal(todayTask.minimum, 3);
  assert.equal(todayTask.memo, "既存");
  assert.deepEqual(todayTask.studyLogs.at(-1), { date: today, seconds: 0, amount: 5 });
});

test("carryOverdueTasks: 完了・今日以降・closed(未指定)は対象外、計測中タイマーは止めて繰り越す", () => {
  const state = baseState();
  state.tasks = [
    { id: "done", poolId: "p1", date: "2026-12-15", actual: 1, studyLogs: [], completed: true, status: "active" },
    { id: "future", poolId: "p1", date: today, actual: 0, studyLogs: [], completed: false, status: "active" },
    { id: "closed", poolId: "p1", date: "2026-12-15", actual: 0, studyLogs: [], completed: false, status: "closed" },
    { id: "timed", poolId: "p2", date: "2026-12-15", actual: 0, studySeconds: 0, studyLogs: [], completed: false, status: "active" },
  ];
  state.studyTimer = { taskId: "timed", startedAt: 1000, elapsedSeconds: 10 };
  carryOverdueTasks(state, [
    { taskId: "done", amount: 1, memo: "", includeClosed: false },
    { taskId: "future", amount: 1, memo: "", includeClosed: false },
    { taskId: "closed", amount: 1, memo: "", includeClosed: false },
    { taskId: "timed", amount: 2, memo: "", includeClosed: false },
  ], today, { createId, now: 61000 });
  assert.equal(state.tasks.find((t) => t.id === "done").status, "active");
  assert.equal(state.tasks.find((t) => t.id === "closed").carriedToDate, undefined);
  assert.equal(state.tasks.find((t) => t.id === "timed").status, "closed");
  assert.equal(state.studyTimer, null);
  // closedでも includeClosed 指定なら繰り越せる
  carryOverdueTasks(state, [{ taskId: "closed", amount: 1, memo: "", includeClosed: true }], today, { createId });
  assert.equal(state.tasks.find((t) => t.id === "closed").carriedToDate, today);
});

test("getPoolRemaining: 残り量は0で下限にする", () => {
  assert.equal(getPoolRemaining({ target: 10, completed: 4 }), 6);
  assert.equal(getPoolRemaining({ target: 10, completed: 10 }), 0);
  assert.equal(getPoolRemaining({ target: 10, completed: 12 }), 0);
});

test("canOpenReturnTaskDialog: プール由来・予定由来・実績ありの判定", () => {
  const state = baseState();
  state.pools = [
    { id: "p1", status: "active" },
    { id: "p2", status: "closed" },
    { id: "p3", status: "closed", sourceQuizId: "q2" },
  ];
  state.quizzes = [
    { id: "q1", kind: "quiz", date: "2026-12-20" },
    { id: "q2", kind: "quiz", date: "2026-12-20" },
  ];
  assert.equal(canOpenReturnTaskDialog(state, { id: "t1", poolId: "p1" }), true);
  assert.equal(canOpenReturnTaskDialog(state, { id: "t2", poolId: "p2" }), false);
  assert.equal(canOpenReturnTaskDialog(state, { id: "t3", poolId: "missing" }), false);
  assert.equal(canOpenReturnTaskDialog(state, { id: "t4", poolId: "p1", actual: 1 }), false);
  // 予定由来でプールがまだ無い場合は開ける（実行時に作成される）
  assert.equal(canOpenReturnTaskDialog(state, { id: "t5", quizId: "q1" }), true);
  // 予定のプールが終了扱いなら開けない
  assert.equal(canOpenReturnTaskDialog(state, { id: "t6", quizId: "q2" }), false);
  assert.equal(canOpenReturnTaskDialog(state, { id: "t7", quizId: "missing" }), false);
  assert.equal(canOpenReturnTaskDialog(state, { id: "t8" }), false);
  assert.equal(canOpenReturnTaskDialog(state, null), false);
});

test("resolveReturnTaskPool: プール由来はそのプールを返し、実績あり・終了はエラー", () => {
  const state = baseState();
  state.pools = [
    { id: "p1", status: "active" },
    { id: "p2", status: "closed" },
  ];
  assert.equal(resolveReturnTaskPool(state, { id: "t1", poolId: "p1" }, { createId, goalProgress }).pool.id, "p1");
  assert.equal(resolveReturnTaskPool(state, { id: "t2", poolId: "p1", actual: 1 }, { createId, goalProgress }).error, "task-progress");
  assert.equal(resolveReturnTaskPool(state, { id: "t3", poolId: "p2" }, { createId, goalProgress }).error, "pool-not-found");
  assert.equal(resolveReturnTaskPool(state, { id: "t4" }, { createId, goalProgress }).error, "pool-not-found");
  assert.equal(resolveReturnTaskPool(state, null, { createId, goalProgress }).error, "task-progress");
});

test("resolveReturnTaskPool: 予定由来でプールが無ければ作成し、タスクを付け替える", () => {
  idCounter = 0;
  const state = baseState();
  state.quizzes = [{ id: "q1", kind: "quiz", title: "英単語", subject: "英語", date: "2026-12-20" }];
  const task = { id: "t1", quizId: "q1", date: today, actual: 0, studyLogs: [] };
  state.tasks = [task];
  const { pool, error } = resolveReturnTaskPool(state, task, { createId, goalProgress });
  assert.equal(error, undefined);
  assert.equal(pool.sourceQuizId, "q1");
  assert.equal(pool.status, "active");
  assert.equal(task.poolId, pool.id);
});

test("resolveReturnTaskPool: 予定が無い・予定プール終了はエラー", () => {
  const state = baseState();
  state.quizzes = [{ id: "q2", kind: "quiz", date: "2026-12-20" }];
  state.pools = [{ id: "p3", status: "closed", sourceQuizId: "q2" }];
  assert.equal(
    resolveReturnTaskPool(state, { id: "t1", quizId: "missing" }, { createId, goalProgress }).error,
    "schedule-not-found",
  );
  assert.equal(
    resolveReturnTaskPool(state, { id: "t2", quizId: "q2" }, { createId, goalProgress }).error,
    "schedule-pool-closed",
  );
});

test("applyReturnTaskToPool: メモをプールへ移し、ToDoを削除し、タイマーを止める", () => {
  const state = baseState();
  const pool = { id: "p1", status: "active", memo: "旧" };
  const task = { id: "t1", poolId: "p1" };
  state.pools = [pool];
  state.tasks = [task, { id: "t2", poolId: "p1" }];
  state.studyTimer = { taskId: "t1", startedAt: 1000, elapsedSeconds: 0 };
  applyReturnTaskToPool(state, task, pool, "新しいメモ");
  assert.equal(pool.memo, "新しいメモ");
  assert.deepEqual(state.tasks.map((t) => t.id), ["t2"]);
  assert.equal(state.studyTimer, null);
});

test("canReturnPoolToSource / applyReturnPoolToSource: 実績なしのプールだけ戻せて、関連ToDoごと消える", () => {
  const state = baseState();
  state.goals = [{ id: "g1", title: "教材" }];
  state.pools = [
    { id: "p1", goalId: "g1", status: "active", completed: 0, title: "今週分" },
    { id: "p2", goalId: "g1", status: "active", completed: 3, title: "進捗あり" },
    { id: "p3", goalId: "missing", status: "active", completed: 0, title: "戻し先なし" },
    { id: "p4", goalId: "g1", status: "closed", completed: 0, title: "終了" },
  ];
  state.tasks = [
    { id: "t1", poolId: "p1", actual: 0, studyLogs: [] },
    { id: "t2", poolId: "p2", actual: 0, studyLogs: [] },
    { id: "t3", poolId: "p1", actual: 1, studyLogs: [] },
  ];
  // p1 は実績のある t3 があるため戻せない
  assert.equal(canReturnPoolToSource(state, "p1"), null);
  state.tasks = state.tasks.filter((t) => t.id !== "t3");
  const result = canReturnPoolToSource(state, "p1");
  assert.equal(result.returnDestination, "長期計画");
  assert.deepEqual(result.poolTasks.map((t) => t.id), ["t1"]);
  assert.equal(canReturnPoolToSource(state, "p2"), null);
  assert.equal(canReturnPoolToSource(state, "p3"), null);
  assert.equal(canReturnPoolToSource(state, "p4"), null);
  assert.equal(canReturnPoolToSource(state, "missing"), null);

  state.studyTimer = { taskId: "t1", startedAt: 1000, elapsedSeconds: 0 };
  applyReturnPoolToSource(state, "p1");
  assert.deepEqual(state.pools.map((p) => p.id), ["p2", "p3", "p4"]);
  assert.deepEqual(state.tasks.map((t) => t.id), ["t2"]);
  assert.equal(state.studyTimer, null);
});
