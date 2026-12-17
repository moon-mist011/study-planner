import assert from "node:assert/strict";
import test from "node:test";

import {
  createSchedulePool,
  findSchedulePool,
  getSchedulePoolStart,
  getScheduledQuizzes,
  getSchedulesForDate,
  hasScheduleTaskToday,
  isScheduleComplete,
  moveDueSchedulesToPools,
} from "../modules/schedule-logic.js";

const TODAY = "2026-12-17"; // 木曜日

function makeState(overrides = {}) {
  return {
    events: [],
    goals: [],
    pools: [],
    quizzes: [],
    tasks: [],
    ...overrides,
  };
}

function makeQuiz(overrides = {}) {
  return {
    id: "quiz-1",
    kind: "quiz",
    title: "英単語テスト",
    subject: "英語",
    date: "2026-12-17",
    scope: "Unit 3",
    unit: "",
    period: 2,
    eventId: "",
    ...overrides,
  };
}

// app.js 側の依存を再現する: createId は連番、goalProgress は完了量のクランプ。
function makeDeps() {
  let nextId = 1;
  return {
    createId: () => `pool-${nextId++}`,
    goalProgress: (goal) => {
      const completed = Number(goal.completed);
      return Math.min(goal.total * goal.laps, Number.isFinite(completed) ? Math.max(0, completed) : 0);
    },
  };
}

test("pool period runs from the Sunday week start to six days later", () => {
  assert.equal(getSchedulePoolStart("2026-12-17"), "2026-12-13"); // 木曜 → 前の日曜
  assert.equal(getSchedulePoolStart("2026-12-19"), "2026-12-13"); // 土曜 → 同じ週
  assert.equal(getSchedulePoolStart("2026-12-20"), "2026-12-20"); // 日曜 → その日

  const state = makeState({ quizzes: [makeQuiz()] });
  assert.equal(createSchedulePool(state, state.quizzes[0], makeDeps()), true);
  assert.equal(state.pools[0].start, "2026-12-13");
  assert.equal(state.pools[0].end, "2026-12-19");
  assert.equal(state.pools[0].deadline, "2026-12-17");
});

test("creating a pool for a quiz fills the schedule fields and defaults", () => {
  const state = makeState({ quizzes: [makeQuiz()] });

  assert.equal(createSchedulePool(state, state.quizzes[0], makeDeps()), true);

  assert.deepEqual(state.pools[0], {
    id: "pool-1",
    sourceQuizId: "quiz-1",
    kind: "quiz",
    eventId: "",
    goalId: "",
    goalTitle: "小テスト・提出物予定",
    title: "英単語テスト",
    subject: "英語",
    unit: "回",
    scope: "Unit 3",
    scopeUnit: "",
    deadline: "2026-12-17",
    start: "2026-12-13",
    end: "2026-12-19",
    target: 1,
    completed: 0,
    status: "active",
    memo: "",
  });
});

test("title and unit fall back by kind when the schedule has none", () => {
  const quizState = makeState();
  createSchedulePool(quizState, makeQuiz({ title: "" }), makeDeps());
  assert.equal(quizState.pools[0].title, "小テスト");
  assert.equal(quizState.pools[0].unit, "回");

  const submissionState = makeState();
  createSchedulePool(
    submissionState,
    makeQuiz({ id: "sub-1", kind: "submission", title: "", scope: "", unit: "" }),
    makeDeps(),
  );
  assert.equal(submissionState.pools[0].title, "提出物");
  assert.equal(submissionState.pools[0].unit, "件");

  const unitState = makeState();
  createSchedulePool(
    unitState,
    makeQuiz({ id: "sub-2", kind: "submission", unit: "ページ" }),
    makeDeps(),
  );
  assert.equal(unitState.pools[0].unit, "ページ");
  assert.equal(unitState.pools[0].scopeUnit, "ページ");
});

test("an existing pool prevents duplicate creation", () => {
  const state = makeState({
    quizzes: [makeQuiz()],
    pools: [{ id: "pool-old", sourceQuizId: "quiz-1", status: "closed" }],
  });

  assert.equal(createSchedulePool(state, state.quizzes[0], makeDeps()), false);
  assert.equal(state.pools.length, 1);
  assert.equal(moveDueSchedulesToPools(state, makeDeps()), false);
  assert.equal(state.pools.length, 1);
});

test("moveDueSchedulesToPools creates pools once and reports the change", () => {
  const state = makeState({
    quizzes: [
      makeQuiz(),
      makeQuiz({ id: "quiz-2", title: "数学テスト", subject: "数学", date: "2026-12-20" }),
    ],
  });
  const deps = makeDeps();

  assert.equal(moveDueSchedulesToPools(state, deps), true);
  assert.equal(state.pools.length, 2);
  assert.deepEqual(state.pools.map((pool) => pool.sourceQuizId), ["quiz-1", "quiz-2"]);

  // 2回目は既存プールがあるため何も作らない
  assert.equal(moveDueSchedulesToPools(state, deps), false);
  assert.equal(state.pools.length, 2);
});

test("a completed schedule does not get a pool from moveDueSchedulesToPools", () => {
  const state = makeState({
    quizzes: [makeQuiz()],
    tasks: [{ id: "task-1", quizId: "quiz-1", poolId: "", date: "2026-12-16", completed: true, actual: 1 }],
  });

  assert.equal(moveDueSchedulesToPools(state, makeDeps()), false);
  assert.equal(state.pools.length, 0);
});

test("pool target is the remaining goal amount, at least one", () => {
  const goal = {
    id: "goal-1",
    title: "ワーク提出",
    subject: "数学",
    total: 10,
    laps: 2,
    completed: 7,
    unit: "ページ",
    eventId: "event-1",
    deadline: "2026-12-18",
    submissionDate: "2026-12-20",
  };
  const state = makeState({ goals: [goal] });
  const [schedule] = getScheduledQuizzes(state);

  assert.equal(createSchedulePool(state, schedule, makeDeps()), true);
  const pool = state.pools[0];
  assert.equal(pool.sourceGoalId, "goal-1");
  assert.equal(pool.goalId, "goal-1");
  assert.equal(pool.goalTitle, "ワーク提出");
  assert.equal(pool.eventId, "event-1");
  assert.equal(pool.unit, "ページ");
  assert.equal(pool.target, 13); // 10 * 2 - 7
  assert.equal(pool.start, "2026-12-20");
  assert.equal(pool.end, "2026-12-26");

  // 進捗が目標以上でも target は1未満にならない
  const doneState = makeState({ goals: [{ ...goal, completed: 25 }] });
  createSchedulePool(doneState, getScheduledQuizzes(doneState)[0], makeDeps());
  assert.equal(doneState.pools[0].target, 1);
});

test("findSchedulePool prefers the active pool and matches by source", () => {
  const closed = { id: "pool-closed", sourceQuizId: "quiz-1", status: "closed" };
  const active = { id: "pool-active", sourceQuizId: "quiz-1", status: "active" };
  const other = { id: "pool-other", sourceGoalId: "goal-1", status: "active" };
  const state = makeState({ pools: [closed, other, active] });

  assert.equal(findSchedulePool(state, makeQuiz()), active);
  assert.equal(findSchedulePool(state, { sourceGoalId: "goal-1" }), other);
  assert.equal(findSchedulePool(state, makeQuiz({ id: "quiz-none" })), undefined);

  // active が無ければ先頭（終了済み）を返す
  const closedOnly = makeState({ pools: [closed] });
  assert.equal(findSchedulePool(closedOnly, makeQuiz()), closed);
});

test("isScheduleComplete detects completion via quiz, goal and pool links", () => {
  const quiz = makeQuiz();
  assert.equal(isScheduleComplete(makeState(), quiz), false);
  assert.equal(isScheduleComplete(makeState({
    tasks: [{ id: "t1", quizId: "quiz-1", completed: false }],
  }), quiz), false);
  assert.equal(isScheduleComplete(makeState({
    tasks: [{ id: "t1", quizId: "quiz-1", completed: true }],
  }), quiz), true);
  // プール経由（quizId が無く poolId だけのタスク）でも完了扱い
  assert.equal(isScheduleComplete(makeState({
    pools: [{ id: "pool-1", sourceQuizId: "quiz-1", status: "active" }],
    tasks: [{ id: "t1", poolId: "pool-1", completed: true }],
  }), quiz), true);
  // 無関係な完了タスクでは完了扱いにしない
  assert.equal(isScheduleComplete(makeState({
    tasks: [{ id: "t1", quizId: "quiz-2", completed: true }],
  }), quiz), false);

  const goalSchedule = { sourceGoalId: "goal-1", kind: "submission", date: "2026-12-20" };
  assert.equal(isScheduleComplete(makeState({
    tasks: [{ id: "t1", sourceGoalId: "goal-1", completed: true }],
  }), goalSchedule), true);
  assert.equal(isScheduleComplete(makeState({
    pools: [{ id: "pool-1", sourceGoalId: "goal-1", status: "active" }],
    tasks: [{ id: "t1", poolId: "pool-1", completed: true }],
  }), goalSchedule), true);
});

test("hasScheduleTaskToday only counts tasks dated today", () => {
  const quiz = makeQuiz();
  assert.equal(hasScheduleTaskToday(makeState({
    tasks: [{ id: "t1", quizId: "quiz-1", date: TODAY }],
  }), quiz, TODAY), true);
  assert.equal(hasScheduleTaskToday(makeState({
    tasks: [{ id: "t1", quizId: "quiz-1", date: "2026-12-16" }],
  }), quiz, TODAY), false);
  assert.equal(hasScheduleTaskToday(makeState({
    pools: [{ id: "pool-1", sourceQuizId: "quiz-1", status: "active" }],
    tasks: [{ id: "t1", poolId: "pool-1", date: TODAY }],
  }), quiz, TODAY), true);

  const goalSchedule = { sourceGoalId: "goal-1", kind: "submission", date: "2026-12-20" };
  assert.equal(hasScheduleTaskToday(makeState({
    tasks: [{ id: "t1", sourceGoalId: "goal-1", date: TODAY }],
  }), goalSchedule, TODAY), true);
  assert.equal(hasScheduleTaskToday(makeState({
    tasks: [{ id: "t1", sourceGoalId: "goal-2", date: TODAY }],
  }), goalSchedule, TODAY), false);
});

test("creating a pool reassigns unpooled matching tasks and syncs progress", () => {
  const state = makeState({
    quizzes: [makeQuiz()],
    tasks: [
      { id: "t1", quizId: "quiz-1", poolId: "", date: TODAY, actual: 2, completed: false },
      { id: "t2", quizId: "quiz-1", poolId: "pool-other", date: TODAY, actual: 5, completed: false },
      { id: "t3", quizId: "quiz-2", poolId: "", date: TODAY, actual: 3, completed: false },
      { id: "t4", sourceGoalId: "goal-1", poolId: "", date: TODAY, actual: 4, completed: false },
    ],
  });

  assert.equal(createSchedulePool(state, state.quizzes[0], makeDeps()), true);

  const pool = state.pools[0];
  assert.equal(state.tasks[0].poolId, pool.id);
  assert.equal(state.tasks[1].poolId, "pool-other"); // 既にプール付きは付け替えない
  assert.equal(state.tasks[2].poolId, ""); // 無関係なタスクはそのまま
  assert.equal(state.tasks[3].poolId, "");
  // syncTaskProgress により、付け替えたタスクの実績がプール完了量に入る
  assert.equal(pool.completed, 2);
});

test("creating a goal pool reassigns goal tasks and syncs goal progress", () => {
  const goal = {
    id: "goal-1",
    title: "ワーク提出",
    subject: "数学",
    total: 10,
    laps: 1,
    completed: 0,
    unit: "ページ",
    eventId: "",
    deadline: "",
    submissionDate: "2026-12-20",
  };
  const state = makeState({
    goals: [goal],
    tasks: [
      { id: "t1", sourceGoalId: "goal-1", poolId: "", date: TODAY, actual: 3, completed: false },
      { id: "t2", quizId: "quiz-1", poolId: "", date: TODAY, actual: 1, completed: false },
    ],
  });

  assert.equal(createSchedulePool(state, getScheduledQuizzes(state)[0], makeDeps()), true);

  assert.equal(state.tasks[0].poolId, state.pools[0].id);
  assert.equal(state.tasks[1].poolId, "");
  assert.equal(state.pools[0].completed, 3);
  assert.equal(goal.completed, 3);
});

test("getScheduledQuizzes merges quizzes and goal submissions in date and period order", () => {
  const state = makeState({
    quizzes: [
      makeQuiz({ id: "quiz-late", date: "2026-12-20", period: 1 }),
      makeQuiz({ id: "quiz-period-3", date: "2026-12-17", period: 3 }),
      makeQuiz({ id: "quiz-no-period", date: "2026-12-17", period: null }),
      makeQuiz({ id: "quiz-period-1", date: "2026-12-17", period: 1 }),
    ],
    goals: [
      {
        id: "goal-1",
        title: "ワーク提出",
        subject: "数学",
        eventId: "event-1",
        deadline: "2026-12-18",
        submissionDate: "2026-12-20",
      },
      { id: "goal-no-date", title: "提出日なし", subject: "国語", submissionDate: "" },
    ],
  });

  const schedules = getScheduledQuizzes(state);

  assert.deepEqual(schedules.map((schedule) => schedule.id || schedule.sourceGoalId), [
    "quiz-period-1",
    "quiz-period-3",
    "quiz-no-period",
    "quiz-late",
    "goal-1",
  ]);
  // 長期計画の提出物は予定カード用の形に変換される
  assert.deepEqual(schedules.at(-1), {
    sourceGoalId: "goal-1",
    kind: "submission",
    title: "ワーク提出",
    subject: "数学",
    date: "2026-12-20",
    deadline: "2026-12-18",
    scope: "提出日 2026年12月20日",
    period: null,
    eventId: "event-1",
  });
});

test("getSchedulesForDate returns overlapping events and that day's quizzes", () => {
  const state = makeState({
    events: [
      { id: "event-1", title: "期末考査", start: "2026-12-16", end: "2026-12-18" },
      { id: "event-2", title: "範囲外", start: "2026-12-20", end: "2026-12-21" },
      { id: "event-3", title: "日程未設定", start: "", end: "" },
    ],
    quizzes: [
      makeQuiz(),
      makeQuiz({ id: "quiz-2", date: "2026-12-18" }),
    ],
    goals: [{
      id: "goal-1",
      title: "ワーク提出",
      subject: "数学",
      eventId: "event-1",
      deadline: "",
      submissionDate: "2026-12-17",
    }],
  });
  const deps = {
    subjectFilters: new Map([["calendar", new Set()]]),
    matchesSubjectFilter: () => true,
    getEventSubjects: () => new Set(),
  };

  const schedules = getSchedulesForDate(state, "2026-12-17", "calendar", deps);

  assert.deepEqual(schedules.map((schedule) => schedule.kind), ["event", "quiz", "quiz"]);
  assert.equal(schedules[0].event.id, "event-1");
  assert.equal(schedules[1].quiz.id, "quiz-1");
  assert.equal(schedules[2].quiz.sourceGoalId, "goal-1");
});

test("getSchedulesForDate applies the subject filter to events and quizzes", () => {
  const state = makeState({
    events: [
      { id: "event-math", title: "数学イベント", start: "2026-12-17", end: "2026-12-17" },
      { id: "event-none", title: "科目なしイベント", start: "2026-12-17", end: "2026-12-17" },
    ],
    quizzes: [
      makeQuiz(),
      makeQuiz({ id: "quiz-math", subject: "数学" }),
    ],
  });
  const subjectFilters = new Map([["calendar", new Set(["数学"])]]);
  const deps = {
    subjectFilters,
    // app.js の matchesSubjectFilter と同じ判定
    matchesSubjectFilter: (section, subject) => {
      const selected = subjectFilters.get(section);
      return !selected?.size || (subject ? selected.has(subject) : false);
    },
    getEventSubjects: (event) => new Set(event.id === "event-math" ? ["数学"] : []),
  };

  const schedules = getSchedulesForDate(state, "2026-12-17", "calendar", deps);

  assert.deepEqual(
    schedules.map((schedule) => schedule.event?.id || schedule.quiz.id),
    ["event-math", "quiz-math"],
  );
});
