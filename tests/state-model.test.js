import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  canDeleteClosedPool,
  carryPoolOver,
  deleteClosedPool,
  listClosedPoolMergeCandidates,
  getGoalOverdueStage,
  getPoolDisplayPlacement,
  getScheduleOverdueStage,
  getTaskOverdueStage,
  isPoolIncomplete,
  isOverdueUnsubmittedSchedule,
  isOverdueUnsubmittedSubmission,
  isPastQuizSchedule,
  isSubmittedSchedule,
  isTaskCompletedOnDate,
  isTaskMinimumAchieved,
  didReachMinimum,
  mergeClosedPool,
  mergeGuestState,
  normalizeState,
  getLapProgress,
  shouldShowTaskInPast,
  shouldShowTaskInToday,
} from "../modules/state-model.js";
import { commitTaskRecord } from "../modules/record-logic.js";
import { orderPoolsForDisplay } from "../modules/placement.js";

test("merges guest planner data into an account without replacing unrelated cloud items", () => {
  const accountState = {
    events: [{ id: "cloud-event", title: "クラウドのイベント" }],
    goals: [],
    quizzes: [],
    pools: [],
    tasks: [{ id: "shared-task", title: "クラウドのタスク" }],
    studyTimer: null,
    settings: { subjects: ["クラウド科目"], periodCount: 6 },
  };
  const guestState = {
    events: [{ id: "guest-event", title: "ゲストのイベント" }],
    goals: [],
    quizzes: [],
    pools: [],
    tasks: [
      { id: "guest-task", title: "ゲストのタスク" },
      { id: "shared-task", title: "連携側の同一ID" },
    ],
    studyTimer: null,
    settings: { subjects: ["ゲスト科目"], periodCount: 4 },
  };

  const merged = mergeGuestState(accountState, guestState, () => "generated-event");

  assert.deepEqual(merged.events.map((event) => event.id), ["cloud-event", "guest-event"]);
  assert.deepEqual(merged.tasks.map((task) => task.id), ["shared-task", "guest-task"]);
  assert.equal(merged.tasks[0].title, "連携側の同一ID");
  assert.deepEqual(merged.settings, {
    subjects: ["ゲスト科目"],
    periodCount: 4,
    tutorialCompleted: false,
  });
});

test("calculates unlimited lap progress from cumulative task records", () => {
  assert.deepEqual(
    getLapProgress(11, 10),
    { lap: 2, lapCompleted: 1, lapSize: 10, percent: 10, completed: 11 },
  );
  assert.equal(getLapProgress(10, 10).lap, 1);
  assert.equal(getLapProgress(10, 10).lapCompleted, 10);
  assert.equal(getLapProgress(31, 10).lap, 4);
  assert.equal(getLapProgress(31, 10).lapCompleted, 1);
  assert.equal(getLapProgress(30, 10).lap, 3);
  assert.equal(getLapProgress(30, 10).lapCompleted, 10);
  assert.ok(getLapProgress(0, 10));
});

test("didReachMinimum only fires when crossing the minimum", () => {
  const task = { minimum: 3 };
  assert.equal(didReachMinimum(task, 2, 3), true);
  assert.equal(didReachMinimum(task, 0, 5), true);
  assert.equal(didReachMinimum(task, 3, 4), false);
  assert.equal(didReachMinimum(task, 1, 2), false);
  assert.equal(didReachMinimum({ minimum: 3, dailyTodo: true }, 2, 3), false);
});

test("task cards contain lap progress bar and always-available completion control", () => {
  const appSource = readFileSync(new URL("../app.js", import.meta.url), "utf8");
  assert.match(appSource, /task-lap-progress/);
  assert.match(appSource, /if \(!task\.dailyTodo\) return null;/);
  assert.match(appSource, /最低量を達成しました/);
  assert.match(appSource, /完了にする/);
  assert.match(appSource, /まだ続ける/);
  assert.match(appSource, /didReachMinimum\(task, beforeAmount, afterAmount\)/);
  assert.match(appSource, /class="progress-track"/);
  assert.match(appSource, /aria-valuenow="\$\{lapProgress\.percent\}"/);
  assert.match(appSource, /data-mark-task-complete/);
  assert.match(appSource, /data-past-group="daily-todos"/);
  const htmlSource = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(htmlSource, /past-expand-hint[^>]*>タップすると展開します<\/p>/);
  assert.match(appSource, /data-past-group="schedules"/);
  assert.match(appSource, /past-events-container/);
  assert.match(appSource, /past-daily-todos/);
  assert.match(appSource, /past-schedules/);
  assert.match(appSource, /dataset\.pastGroup = "past-events"/);
  assert.match(appSource, /const achieved = task\.dailyTodo/);
  assert.match(appSource, /recorded >= Number\(task\.minimum \|\| 0\)/);
  assert.match(appSource, /recordedOnTargetDate < Number\(task\.minimum \|\| 0\)/);
  assert.match(appSource, /task\.dailyTodo\s*\n?\s*\? true/);
  const cssSource = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
  assert.match(cssSource, /\.past-events-container, \.past-daily-todos, \.past-schedules, \.past-pool-group \{[^}]*margin: 12px 0 0;/);
  assert.match(cssSource, /\.past-schedule-summary \{[^}]*min-height: 44px;/);
  assert.match(cssSource, /\.task-main \{[^}]*flex: 1 1 100%;/);
  assert.match(cssSource, /\.task-lap-progress \{[^}]*width: 100%;[^}]*max-width: none;/);
  assert.match(cssSource, /\.task-lap-meta strong \{[^}]*margin-left: auto;[^}]*text-align: right;/);
  assert.match(appSource, /計画の登録から始めましょう/);
  assert.match(appSource, /長期計画を登録しましょう/);
  assert.match(appSource, /週間プールを作成しましょう/);
  assert.match(appSource, /表示中の科目の週間プールはありません/);
});

test("keeps a completed submission in today's tasks until submitted", () => {
  const task = {
    id: "task-1",
    quizId: "submission-1",
    date: "2026-11-30",
    completed: true,
  };
  const state = {
    pools: [],
    goals: [],
    quizzes: [{ id: "submission-1", kind: "submission", date: "2026-11-29" }],
  };

  assert.equal(shouldShowTaskInToday(task, state, "2026-12-02"), true);
  assert.equal(shouldShowTaskInPast(task, state, "2026-12-02"), false);
  assert.equal(isOverdueUnsubmittedSubmission(task, state, "2026-12-02"), true);

  task.submitted = true;
  assert.equal(shouldShowTaskInToday(task, state, "2026-12-02"), false);
  assert.equal(shouldShowTaskInPast(task, state, "2026-12-02"), true);
  assert.equal(isOverdueUnsubmittedSubmission(task, state, "2026-12-02"), false);
});

test("preserves the independent daily todo marker when normalizing tasks", () => {
  const normalized = normalizeState({
    tasks: [
      {
        id: "daily-1",
        dailyTodo: true,
        dailyTodoCompletedDates: ["2026-12-01", "invalid"],
        total: 10,
      },
      { id: "pool-1", dailyTodo: "true" },
    ],
  }, () => "legacy-event");

  assert.equal(normalized.tasks[0].dailyTodo, true);
  assert.deepEqual(normalized.tasks[0].dailyTodoCompletedDates, ["2026-12-01"]);
  assert.equal(normalized.tasks[0].total, 10);
  assert.equal(normalized.tasks[1].dailyTodo, false);
});

test("completed daily todos leave today and enter the past on the next day", () => {
  const task = {
    id: "daily-1",
    dailyTodo: true,
    dailyTodoCompletedDates: ["2026-12-02"],
  };
  const state = { pools: [], goals: [], quizzes: [] };

  assert.equal(shouldShowTaskInToday(task, state, "2026-12-02"), true);
  assert.equal(shouldShowTaskInPast(task, state, "2026-12-02"), false);
  assert.equal(shouldShowTaskInToday(task, state, "2026-12-03"), false);
  assert.equal(shouldShowTaskInPast(task, state, "2026-12-03"), true);
});

test("keeps uncompleted daily todos visible every day and out of the past section", () => {
  const task = {
    id: "daily-1",
    dailyTodo: true,
    date: "2026-12-01",
    completed: true,
  };
  const state = { pools: [], goals: [], quizzes: [] };

  assert.equal(shouldShowTaskInToday(task, state, "2026-12-02"), true);
  assert.equal(shouldShowTaskInToday(task, state, "2026-12-03"), true);
  assert.equal(shouldShowTaskInPast(task, state, "2026-12-03"), false);
});

test("daily todo completion choice is only triggered by the card completion button", () => {
  const appSource = readFileSync(new URL("../app.js", import.meta.url), "utf8");
  const htmlSource = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const recordSubmit = appSource.match(/document\.querySelector\("#complete-form"\)\.addEventListener\("submit", \(event\) => \{[\s\S]*?\n\}\);/)?.[0];

  assert.match(htmlSource, /id="daily-complete-dialog"/);
  assert.match(htmlSource, /明日からはこのToDoは「今日」に表示されません/);
  assert.match(htmlSource, /data-daily-complete-choice="keep">残す/);
  assert.match(htmlSource, /data-daily-complete-choice="complete">完了/);
  assert.match(appSource, /dailyTodoCompletedDates\.includes\(today\)/);
  assert.ok(recordSubmit);
  assert.match(recordSubmit, /commitTaskRecord\(state, task\.id, actual, today\)/);
  assert.doesNotMatch(recordSubmit, /dailyCompleteDialog|task-outcome|pendingTaskRecord/);
  assert.doesNotMatch(htmlSource, /data-task-outcome/);
  assert.match(appSource, /if \(task\.dailyTodo\) \{\s*openDialog\(elements\.dailyCompleteDialog\)/);
});

test("keeps completed event tasks out of the past until the event period ends", () => {
  const state = {
    events: [{ id: "event-1", title: "夏期講習", start: "2026-12-01", end: "2026-12-10" }],
    goals: [{ id: "goal-1", eventId: "event-1", submissionDate: "" }],
    pools: [{ id: "pool-1", sourceGoalId: "goal-1" }],
    quizzes: [],
  };
  const task = {
    id: "task-1",
    poolId: "pool-1",
    sourceGoalId: "goal-1",
    date: "2026-12-02",
    completed: true,
  };

  assert.equal(shouldShowTaskInPast(task, state, "2026-12-02"), false);
  assert.equal(shouldShowTaskInPast(task, state, "2026-12-10"), false);
  assert.equal(shouldShowTaskInPast(task, state, "2026-12-11"), true);
});

test("tracks a daily todo's completion separately for each date", () => {
  const task = {
    dailyTodo: true,
    date: "2026-12-01",
    completed: true,
    dailyTodoCompletedDates: ["2026-12-02"],
  };

  assert.equal(isTaskCompletedOnDate(task, "2026-12-01"), true);
  assert.equal(isTaskCompletedOnDate(task, "2026-12-02"), true);
  assert.equal(isTaskCompletedOnDate(task, "2026-12-03"), false);
});

test("calendar amount markers require a non-daily task to meet its minimum", () => {
  assert.equal(isTaskMinimumAchieved({ minimum: 5 }, 4), false);
  assert.equal(isTaskMinimumAchieved({ minimum: 5 }, 5), true);
  assert.equal(isTaskMinimumAchieved({ minimum: 5 }, 0), false);
  assert.equal(isTaskMinimumAchieved({ dailyTodo: true, minimum: 0 }, 5), false);
});

test("recording a daily todo does not update its completion dates", () => {
  const task = {
    id: "daily-1",
    dailyTodo: true,
    date: "2026-12-01",
    minimum: 0,
    actual: 0,
    completed: false,
    dailyTodoCompletedDates: ["2026-12-02"],
    studyLogs: [],
  };
  const state = { goals: [], pools: [], tasks: [task] };

  commitTaskRecord(state, task.id, 3, "2026-12-17");

  assert.equal(task.actual, 3);
  assert.deepEqual(task.dailyTodoCompletedDates, ["2026-12-02"]);
  assert.deepEqual(task.studyLogs, [{ date: "2026-12-01", seconds: 0, amount: 3 }]);
});

test("recognizes submission tasks created from either a linked pool or a long-term goal", () => {
  const state = {
    quizzes: [],
    goals: [{ id: "goal-1", submissionDate: "2026-12-01" }],
    pools: [
      { id: "pool-1", sourceGoalId: "goal-1", deadline: "2026-12-01" },
    ],
    tasks: [
      { id: "pool-task", poolId: "pool-1", date: "2026-12-02", completed: true },
      { id: "goal-task", sourceGoalId: "goal-1", date: "2026-12-02", completed: true },
    ],
  };
  const normalized = normalizeState(state, () => "legacy-event");

  normalized.tasks.forEach((task) => {
    assert.equal(task.kind, "submission");
    assert.equal(task.submitted, false);
    assert.equal(shouldShowTaskInPast(task, normalized, "2026-12-03"), false);
    assert.equal(isOverdueUnsubmittedSubmission(task, normalized, "2026-12-03"), true);
  });
});

test("does not mark a submission overdue until the day after its deadline", () => {
  const task = { id: "task-1", kind: "submission", date: "2026-12-01" };
  const state = { pools: [], goals: [], quizzes: [] };

  assert.equal(isOverdueUnsubmittedSubmission(task, state, "2026-12-01"), false);
});

test("moves a quiz to the past after its date even when it is still incomplete", () => {
  const task = {
    id: "task-1",
    quizId: "quiz-1",
    date: "2026-11-30",
    completed: false,
    status: "active",
  };
  const state = {
    pools: [],
    goals: [],
    quizzes: [{ id: "quiz-1", kind: "quiz", date: "2026-12-03" }],
  };

  assert.equal(shouldShowTaskInToday(task, state, "2026-12-02"), true);
  assert.equal(shouldShowTaskInPast(task, state, "2026-12-02"), false);
  assert.equal(shouldShowTaskInToday(task, state, "2026-12-04"), false);
  assert.equal(shouldShowTaskInPast(task, state, "2026-12-04"), true);
});

test("moves quizzes past their deadline regardless of task status or event period", () => {
  const state = {
    events: [{ id: "event-1", end: "2026-12-10" }],
    pools: [],
    goals: [],
    quizzes: [{ id: "quiz-1", kind: "quiz", date: "2026-12-03", eventId: "event-1" }],
  };
  const tasks = [
    { id: "active", quizId: "quiz-1", date: "2026-12-03", status: "active", completed: false },
    { id: "closed", quizId: "quiz-1", date: "2026-12-03", status: "closed", completed: false },
    { id: "completed", quizId: "quiz-1", date: "2026-12-03", status: "active", completed: true },
  ];

  for (const task of tasks) {
    assert.equal(shouldShowTaskInPast(task, state, "2026-12-04"), true);
    assert.equal(shouldShowTaskInToday(task, state, "2026-12-04"), false);
  }
});

test("keeps a submitted assignment in today's section until its deadline passes", () => {
  const task = {
    id: "task-1",
    kind: "submission",
    date: "2026-12-01",
    completed: true,
    submitted: true,
  };
  const state = {
    pools: [],
    goals: [],
    quizzes: [{ id: "submission-1", kind: "submission", date: "2026-12-03" }],
  };
  task.quizId = "submission-1";

  assert.equal(shouldShowTaskInToday(task, state, "2026-12-02"), true);
  assert.equal(shouldShowTaskInPast(task, state, "2026-12-02"), false);
  assert.equal(shouldShowTaskInToday(task, state, "2026-12-04"), false);
  assert.equal(shouldShowTaskInPast(task, state, "2026-12-04"), true);
});

test("past quiz schedules move to the past regardless of task creation or completion", () => {
  const today = "2026-12-16";
  // 日付の過ぎた小テストは過去へ（kind未設定の旧データ含む）
  assert.equal(isPastQuizSchedule({ id: "q1", kind: "quiz", date: "2026-12-15" }, today), true);
  assert.equal(isPastQuizSchedule({ id: "q2", date: "2026-12-15" }, today), true);
  // 当日・未来の小テストは予定一覧に残る
  assert.equal(isPastQuizSchedule({ id: "q3", kind: "quiz", date: "2026-12-16" }, today), false);
  assert.equal(isPastQuizSchedule({ id: "q4", kind: "quiz", date: "2026-12-17" }, today), false);
  // 提出物は期限切れでも予定一覧に残す（長期計画由来含む）
  assert.equal(isPastQuizSchedule({ id: "s1", kind: "submission", date: "2026-12-15" }, today), false);
  assert.equal(isPastQuizSchedule({ sourceGoalId: "g1", kind: "submission", date: "2026-12-15" }, today), false);
  // 不正な日付は過去扱いにしない
  assert.equal(isPastQuizSchedule({ id: "q5", kind: "quiz", date: "" }, today), false);
  assert.equal(isPastQuizSchedule(null, today), false);
});

test("bfcache restore resets the normal Google sign-in state, not only guest linking", () => {
  const appSource = readFileSync(new URL("../app.js", import.meta.url), "utf8");
  const pageshow = appSource.match(/window\.addEventListener\("pageshow", \(event\) => \{[\s\S]*?\n\}\);/)?.[0];
  assert.ok(pageshow, "pageshow handler should exist");
  // 通常ログイン／新規登録側の詰まり防止
  assert.match(pageshow, /authSignInInProgress = false;/);
  assert.match(pageshow, /googleAuthAttemptInProgress = false;/);
  assert.match(pageshow, /deferredGoogleAuthUser = null;/);
  assert.match(pageshow, /updateAuthConsentControls\(\);/);
  // ゲスト連携側の既存リセットも維持
  assert.match(pageshow, /elements\.connectGoogleButton\.disabled = false;/);
  assert.match(pageshow, /elements\.guestWarningSignInButton\.disabled = false;/);
  // 再読み込み時のキャンセル通知が二重に出ないよう保留状態を消す
  assert.match(pageshow, /sessionStorage\.removeItem\(AUTH_REDIRECT_PENDING_KEY\);/);
  assert.match(pageshow, /sessionStorage\.removeItem\(AUTH_REDIRECT_INTENT_KEY\);/);
});

test("submitted submission schedules leave the schedule list, unsubmitted stay", () => {
  const pools = [
    { id: "pool-1", sourceQuizId: "s1" },
    { id: "pool-2", sourceGoalId: "g1" },
  ];
  const schedule = { id: "s1", kind: "submission", date: "2026-12-15" };
  const goalSchedule = { sourceGoalId: "g1", kind: "submission", date: "2026-12-15" };

  // 未提出・完了のみでは予定一覧に残る
  assert.equal(isSubmittedSchedule(schedule, [], pools), false);
  assert.equal(isSubmittedSchedule(schedule, [{ quizId: "s1", completed: true }], pools), false);
  // 提出済みタスクが直接／プール経由で紐づけば過去へ
  assert.equal(isSubmittedSchedule(schedule, [{ quizId: "s1", submitted: true }], pools), true);
  assert.equal(isSubmittedSchedule(schedule, [{ poolId: "pool-1", submitted: true }], pools), true);
  // 長期計画由来の提出予定も同様
  assert.equal(isSubmittedSchedule(goalSchedule, [{ sourceGoalId: "g1", submitted: true }], pools), true);
  assert.equal(isSubmittedSchedule(goalSchedule, [{ poolId: "pool-2", submitted: true }], pools), true);
  assert.equal(isSubmittedSchedule(goalSchedule, [{ sourceGoalId: "g1", completed: true }], pools), false);
  // 小テストや無関係な提出済みタスクでは外れない
  assert.equal(isSubmittedSchedule({ id: "q1", kind: "quiz" }, [{ quizId: "q1", submitted: true }], pools), false);
  assert.equal(isSubmittedSchedule(schedule, [{ quizId: "other", submitted: true }], pools), false);
  assert.equal(isSubmittedSchedule(null, [], pools), false);
});

test("overdue unsubmitted submission schedules are visibly blue in the schedule list", () => {
  const today = "2026-12-16";
  const pools = [{ id: "pool-1", sourceQuizId: "s1" }, { id: "pool-2", sourceGoalId: "g1" }];
  const schedule = { id: "s1", kind: "submission", date: "2026-12-15" };
  const goalSchedule = { sourceGoalId: "g1", kind: "submission", date: "2026-12-15" };

  assert.equal(isOverdueUnsubmittedSchedule(schedule, [], pools, today), true);
  // 完了済みでも未提出なら対象
  assert.equal(isOverdueUnsubmittedSchedule(schedule, [{ quizId: "s1", completed: true }], pools, today), true);
  assert.equal(isOverdueUnsubmittedSchedule(goalSchedule, [], pools, today), true);
  // 提出済み・期限当日・未来・小テストは対象外
  assert.equal(isOverdueUnsubmittedSchedule(schedule, [{ quizId: "s1", submitted: true }], pools, today), false);
  assert.equal(isOverdueUnsubmittedSchedule(goalSchedule, [{ poolId: "pool-2", submitted: true }], pools, today), false);
  assert.equal(isOverdueUnsubmittedSchedule({ ...schedule, date: today }, [], pools, today), false);
  assert.equal(isOverdueUnsubmittedSchedule({ ...schedule, date: "2026-12-17" }, [], pools, today), false);
  assert.equal(isOverdueUnsubmittedSchedule({ id: "q1", kind: "quiz", date: "2026-12-15" }, [], pools, today), false);
  assert.equal(isOverdueUnsubmittedSchedule(null, [], pools, today), false);

  const cssSource = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
  // 予定カードも今日のToDoと同じ薄青で、完了時も薄青が優先される
  assert.match(cssSource, /\.quiz-card\.submission-overdue, \.quiz-card\.completed\.submission-overdue \{[^}]*background: #f1f7ff;/);
  // 今日のToDoカードは薄青のまま
  assert.match(cssSource, /\.task-card\.submission-overdue, \.task-card\.done\.submission-overdue \{[^}]*background: #f1f7ff;/);
});

test("goal submissions turn pale blue after the deadline and blue after the submission date", () => {
  const pools = [{ id: "pool-2", sourceGoalId: "g1", deadline: "2026-12-20" }];
  const schedule = { sourceGoalId: "g1", kind: "submission", date: "2026-12-20", deadline: "2026-12-15" };

  // 期限日前は色なし、期限日を過ぎて提出日まではさらに薄い青、提出日を過ぎたら通常の薄青
  assert.equal(getScheduleOverdueStage(schedule, [], pools, "2026-12-15"), "none");
  assert.equal(getScheduleOverdueStage(schedule, [], pools, "2026-12-16"), "deadline");
  assert.equal(getScheduleOverdueStage(schedule, [], pools, "2026-12-20"), "deadline");
  assert.equal(getScheduleOverdueStage(schedule, [], pools, "2026-12-21"), "submission");
  // 完了済みでも未提出なら対象、提出済みは対象外
  assert.equal(getScheduleOverdueStage(schedule, [{ sourceGoalId: "g1", completed: true }], pools, "2026-12-16"), "deadline");
  assert.equal(getScheduleOverdueStage(schedule, [{ sourceGoalId: "g1", submitted: true }], pools, "2026-12-16"), "none");
  // 期限日と提出日が同じ、または期限日未設定なら中間段階なし
  assert.equal(getScheduleOverdueStage({ ...schedule, deadline: "2026-12-20" }, [], pools, "2026-12-20"), "none");
  assert.equal(getScheduleOverdueStage({ ...schedule, deadline: "" }, [], pools, "2026-12-16"), "none");

  const state = {
    pools,
    quizzes: [],
    goals: [{ id: "g1", deadline: "2026-12-15", submissionDate: "2026-12-20" }],
  };
  const task = { id: "task-1", poolId: "pool-2", sourceGoalId: "g1", date: "2026-12-16" };
  assert.equal(getTaskOverdueStage(task, state, "2026-12-15"), "none");
  assert.equal(getTaskOverdueStage(task, state, "2026-12-16"), "deadline");
  assert.equal(getTaskOverdueStage(task, state, "2026-12-21"), "submission");
  assert.equal(getTaskOverdueStage({ ...task, submitted: true }, state, "2026-12-21"), "none");
  assert.equal(isOverdueUnsubmittedSubmission(task, state, "2026-12-16"), false);
  assert.equal(isOverdueUnsubmittedSubmission(task, state, "2026-12-21"), true);

  const cssSource = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
  // 中間段階は通常の薄青よりさらに薄く、完了時も優先される
  assert.match(cssSource, /\.quiz-card\.submission-deadline-overdue, \.quiz-card\.completed\.submission-deadline-overdue \{[^}]*background: #f7faff;/);
  assert.match(cssSource, /\.task-card\.submission-deadline-overdue, \.task-card\.done\.submission-deadline-overdue \{[^}]*background: #f7faff;/);
});

test("previous week incomplete pools stay on top and older pools move to the past", () => {
  // 2026-12-16（水）。今週は12/13(日)始まり、前週は12/6〜12/12
  const today = "2026-12-16";
  const current = { id: "cur", start: "2026-12-13", end: "2026-12-19", target: 10, completed: 0 };
  const future = { id: "fut", start: "2026-12-20", end: "2026-12-26", target: 10, completed: 0 };
  const thisWeekEnded = { id: "twe", start: "2026-12-13", end: "2026-12-15", target: 10, completed: 0 };
  const prevIncomplete = { id: "prev", start: "2026-12-06", end: "2026-12-12", target: 10, completed: 4 };
  const prevComplete = { id: "prev-done", start: "2026-12-06", end: "2026-12-12", target: 10, completed: 10 };
  const prevTaskLeft = { id: "prev-task", start: "2026-12-06", end: "2026-12-12", target: 10, completed: 10 };
  const older = { id: "old", start: "2026-11-29", end: "2026-12-05", target: 10, completed: 0 };
  const tasks = [{ poolId: "prev-task", completed: false, status: "active" }];

  assert.equal(getPoolDisplayPlacement(current, tasks, today), "current");
  assert.equal(getPoolDisplayPlacement(future, tasks, today), "current");
  assert.equal(getPoolDisplayPlacement(thisWeekEnded, tasks, today), "current");
  assert.equal(getPoolDisplayPlacement(prevIncomplete, tasks, today), "previous-incomplete");
  assert.equal(getPoolDisplayPlacement(prevComplete, tasks, today), "past");
  // 目標量に達していても未完了タスクが残っていれば未完了扱い
  assert.equal(isPoolIncomplete(prevTaskLeft, tasks), true);
  assert.equal(getPoolDisplayPlacement(prevTaskLeft, tasks, today), "previous-incomplete");
  assert.equal(isPoolIncomplete(prevComplete, tasks), false);
  // 前々週以前は未完了でも過去へ
  assert.equal(getPoolDisplayPlacement(older, tasks, today), "past");
  assert.equal(getPoolDisplayPlacement({ id: "no-end" }, tasks, today), "current");

  const htmlSource = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const cssSource = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
  // 過去のプール欄は無く、前週未完了プールが週間プールの先頭に青く出る
  assert.doesNotMatch(htmlSource, /past-pool-list|過去のプール/);
  assert.deepEqual(
    orderPoolsForDisplay([current, prevIncomplete, prevComplete, older], tasks, today).pools.map((pool) => pool.id),
    ["prev", "cur"],
  );
  assert.match(cssSource, /\.pool-card\.previous-incomplete \{[^}]*background: #f1f7ff;/);
});

test("goal cards turn pale blue after the deadline and blue after the submission date", () => {
  const goal = { id: "g1", deadline: "2026-12-15", submissionDate: "2026-12-20" };
  assert.equal(getGoalOverdueStage(goal, [], [], "2026-12-15"), "none");
  assert.equal(getGoalOverdueStage(goal, [], [], "2026-12-16"), "deadline");
  assert.equal(getGoalOverdueStage(goal, [], [], "2026-12-20"), "deadline");
  assert.equal(getGoalOverdueStage(goal, [], [], "2026-12-21"), "submission");
  // 提出済みは対象外
  assert.equal(getGoalOverdueStage(goal, [{ sourceGoalId: "g1", submitted: true }], [], "2026-12-21"), "none");
  // 期限日と提出日が同じ／期限日未設定なら中間段階なし
  assert.equal(getGoalOverdueStage({ ...goal, deadline: "2026-12-20" }, [], [], "2026-12-20"), "none");
  assert.equal(getGoalOverdueStage({ ...goal, deadline: "" }, [], [], "2026-12-21"), "submission");
  // 提出日が無く期限日だけなら、期限日を過ぎたら通常の薄青
  assert.equal(getGoalOverdueStage({ id: "g2", deadline: "2026-12-15", submissionDate: "" }, [], [], "2026-12-15"), "none");
  assert.equal(getGoalOverdueStage({ id: "g2", deadline: "2026-12-15", submissionDate: "" }, [], [], "2026-12-16"), "submission");
  assert.equal(getGoalOverdueStage({ id: "g3" }, [], [], "2026-12-16"), "none");
  assert.equal(getGoalOverdueStage(null, [], [], "2026-12-16"), "none");

  const cssSource = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
  assert.match(cssSource, /\.goal-card\.submission-deadline-overdue \{[^}]*background: #f7faff;/);
  assert.match(cssSource, /\.goal-card\.submission-overdue \{[^}]*background: #f1f7ff;/);
});

test("carrying a pool over moves its period and keeps progress and tasks", () => {
  // 2026-12-16（水）。今週は12/13(日)始まり
  const today = "2026-12-16";
  const pool = {
    id: "pool-1", goalId: "goal-1", title: "教材", subject: "数学", unit: "ページ",
    start: "2026-12-06", end: "2026-12-12", target: 10, completed: 4,
    status: "active", memo: "旧メモ",
  };
  const pools = [pool];
  const tasks = [
    { id: "task-1", poolId: "pool-1", actual: 4, completed: true },
    { id: "task-2", poolId: "pool-1", actual: 0, completed: false },
  ];

  assert.equal(carryPoolOver(pool, today, "新メモ"), true);
  // プールは増えず、同じidのまま今週へ移る（終了扱いの旧プールは残らない）
  assert.equal(pools.length, 1);
  assert.equal(pool.id, "pool-1");
  assert.equal(pool.start, "2026-12-13");
  assert.equal(pool.end, "2026-12-19");
  assert.equal(pool.status, "active");
  // 進捗は「完了量 / 元の目標量」のまま引き継がれる
  assert.equal(pool.target, 10);
  assert.equal(pool.completed, 4);
  assert.equal(pool.memo, "新メモ");
  // タスクの紐付けは変わらない
  assert.ok(tasks.every((task) => task.poolId === pool.id));
  assert.equal(getPoolDisplayPlacement(pool, tasks, today), "current");
});

test("carrying over a pool already in the current week only updates the memo", () => {
  const pool = {
    id: "pool-1", start: "2026-12-13", end: "2026-12-19",
    target: 10, completed: 4, status: "active", memo: "旧メモ",
  };
  assert.equal(carryPoolOver(pool, "2026-12-16", "新メモ"), true);
  assert.equal(pool.start, "2026-12-13");
  assert.equal(pool.end, "2026-12-19");
  assert.equal(pool.target, 10);
  assert.equal(pool.completed, 4);
  assert.equal(pool.memo, "新メモ");
});

test("a pool with no remaining amount or a closed pool cannot be carried over", () => {
  const done = {
    id: "pool-1", start: "2026-12-06", end: "2026-12-12",
    target: 10, completed: 10, status: "active", memo: "メモ",
  };
  assert.equal(carryPoolOver(done, "2026-12-16", "新メモ"), false);
  assert.equal(done.start, "2026-12-06");
  assert.equal(done.memo, "メモ");

  const closed = { ...done, completed: 4, status: "closed" };
  assert.equal(carryPoolOver(closed, "2026-12-16", "新メモ"), false);
  assert.equal(closed.start, "2026-12-06");
  assert.equal(closed.status, "closed");
  assert.equal(carryPoolOver(null, "2026-12-16", ""), false);
});

// 旧方式の繰り越しで残った終了扱いプールと、その繰り越し先プールのペア。
// 旧: 目標10・完了4・残り6、新: 目標6（残り量）・完了2。
function closedPoolPairState() {
  return {
    goals: [{ id: "goal-1", title: "教材", total: 10, laps: 1, completed: 6 }],
    pools: [
      {
        id: "pool-old", goalId: "goal-1", title: "教材", subject: "数学", unit: "ページ",
        start: "2026-12-06", end: "2026-12-12", target: 10, completed: 4, status: "closed",
      },
      {
        id: "pool-new", goalId: "goal-1", title: "教材", subject: "数学", unit: "ページ",
        start: "2026-12-13", end: "2026-12-19", target: 6, completed: 2, status: "active",
      },
    ],
    tasks: [
      {
        id: "task-1", poolId: "pool-old", actual: 3, completed: true,
        studyLogs: [{ date: "2026-12-08", seconds: 600, amount: 3 }],
      },
      { id: "task-2", poolId: "pool-old", actual: 1, completed: true, studyLogs: [{ date: "2026-12-10", seconds: 0, amount: 1 }] },
      { id: "task-3", poolId: "pool-new", actual: 2, completed: false, studyLogs: [{ date: "2026-12-14", seconds: 0, amount: 2 }] },
    ],
  };
}

// syncTaskProgress（record-logic.js）と同じ集計: プール完了量はタスク actual 合計、
// 長期計画完了量は関連プールの完了量合計（上限あり）。
function goalCompletedFromTasks(state) {
  return Math.min(
    state.goals[0].total * state.goals[0].laps,
    state.pools
      .filter((pool) => pool.goalId === "goal-1")
      .reduce((total, pool) => total + state.tasks
        .filter((task) => task.poolId === pool.id)
        .reduce((sum, task) => sum + Number(task.actual || 0), 0), 0),
  );
}

test("merging a closed pool moves tasks, adds its completed amount to the target, and removes it", () => {
  const state = closedPoolPairState();
  const goalCompletedBefore = goalCompletedFromTasks(state);
  assert.equal(goalCompletedBefore, 6);

  assert.equal(mergeClosedPool(state, "pool-old", "pool-new"), true);

  // 旧プールは消えて1件だけ残る
  assert.deepEqual(state.pools.map((pool) => pool.id), ["pool-new"]);
  const target = state.pools[0];
  // 目標量は元の目標量に戻る（新6 + 旧の完了量4 = 10）、完了量は合算（2 + 4 = 6）
  assert.equal(target.target, 10);
  assert.equal(target.completed, 6);
  // タスクは全て統合先へ付け替えられ、実績・日別ログは消えない
  assert.ok(state.tasks.every((task) => task.poolId === "pool-new"));
  assert.deepEqual(state.tasks.map((task) => task.actual), [3, 1, 2]);
  assert.deepEqual(state.tasks[0].studyLogs, [{ date: "2026-12-08", seconds: 600, amount: 3 }]);
  // syncTaskProgress の再計算（タスク actual 合計）と完了量フィールドが一致し、
  // 長期計画の完了量は統合前後で変わらない
  const recomputed = state.tasks
    .filter((task) => task.poolId === target.id)
    .reduce((sum, task) => sum + task.actual, 0);
  assert.equal(recomputed, target.completed);
  assert.equal(goalCompletedFromTasks(state), goalCompletedBefore);
});

test("merge candidates are same-goal pools, non-closed first, newest period first", () => {
  const closed = {
    id: "pool-old", goalId: "goal-1", start: "2026-11-29", end: "2026-12-05",
    target: 10, completed: 4, status: "closed",
  };
  const pools = [
    closed,
    { id: "pool-active-old", goalId: "goal-1", start: "2026-12-06", end: "2026-12-12", target: 6, completed: 0, status: "active" },
    { id: "pool-active-new", goalId: "goal-1", start: "2026-12-13", end: "2026-12-19", target: 6, completed: 2, status: "active" },
    { id: "pool-closed-newer", goalId: "goal-1", start: "2026-12-13", end: "2026-12-19", target: 6, completed: 1, status: "closed" },
    { id: "pool-other-goal", goalId: "goal-2", start: "2026-12-13", end: "2026-12-19", target: 6, completed: 0, status: "active" },
  ];
  assert.deepEqual(
    listClosedPoolMergeCandidates(pools, closed).map((pool) => pool.id),
    ["pool-active-new", "pool-active-old", "pool-closed-newer"],
  );
  // 終了扱いでないプールには候補を出さない（ボタン自体も出さない前提）
  assert.deepEqual(listClosedPoolMergeCandidates(pools, pools[1]), []);
  assert.deepEqual(listClosedPoolMergeCandidates(pools, null), []);
});

test("merging without a valid target changes nothing", () => {
  const attempts = [
    ["pool-old", ""], // 統合先未選択
    ["pool-old", null],
    ["pool-old", "pool-old"], // 自分自身
    ["pool-old", "pool-missing"], // 存在しない統合先
    ["pool-new", "pool-old"], // 終了扱いでないプールが統合元
    ["pool-missing", "pool-new"],
  ];
  attempts.forEach(([closedId, targetId]) => {
    const state = closedPoolPairState();
    const before = structuredClone(state);
    assert.equal(mergeClosedPool(state, closedId, targetId), false);
    assert.deepEqual(state, before);
  });

  // 別の長期計画のプールへは統合できない
  const state = closedPoolPairState();
  state.pools.push({
    id: "pool-other", goalId: "goal-2", start: "2026-12-13", end: "2026-12-19",
    target: 5, completed: 0, status: "active",
  });
  const before = structuredClone(state);
  assert.equal(mergeClosedPool(state, "pool-old", "pool-other"), false);
  assert.deepEqual(state, before);
});

test("merging twice is a no-op the second time", () => {
  const state = closedPoolPairState();
  assert.equal(mergeClosedPool(state, "pool-old", "pool-new"), true);
  const afterFirst = structuredClone(state);
  assert.equal(mergeClosedPool(state, "pool-old", "pool-new"), false);
  assert.deepEqual(state, afterFirst);
});

test("a closed pool can be merged into another closed pool and then onwards", () => {
  const state = closedPoolPairState();
  state.pools[1].status = "closed";
  state.pools.push({
    id: "pool-current", goalId: "goal-1", start: "2026-12-20", end: "2026-12-26",
    target: 4, completed: 0, status: "active",
  });
  assert.equal(mergeClosedPool(state, "pool-old", "pool-new"), true);
  assert.equal(state.pools.find((pool) => pool.id === "pool-new").target, 10);
  assert.equal(mergeClosedPool(state, "pool-new", "pool-current"), true);
  assert.deepEqual(state.pools.map((pool) => pool.id), ["pool-current"]);
  // 目標量: 4 + 統合時点の完了量6 = 10、完了量は6のまま引き継がれる
  assert.equal(state.pools[0].target, 10);
  assert.equal(state.pools[0].completed, 6);
  assert.ok(state.tasks.every((task) => task.poolId === "pool-current"));
});

test("only an empty closed pool can be deleted without merging", () => {
  const state = closedPoolPairState();
  state.pools.push({
    id: "pool-empty", goalId: "goal-1", start: "2026-11-29", end: "2026-12-05",
    target: 10, completed: 0, status: "closed",
  });
  assert.equal(canDeleteClosedPool(state, "pool-empty"), true);
  assert.equal(deleteClosedPool(state, "pool-empty"), true);
  assert.ok(!state.pools.some((pool) => pool.id === "pool-empty"));

  // タスクや完了量がある終了扱いプールは統合なしでは消せない
  const before = structuredClone(state);
  assert.equal(canDeleteClosedPool(state, "pool-old"), false);
  assert.equal(deleteClosedPool(state, "pool-old"), false);
  assert.deepEqual(state, before);

  // 完了量0でもタスクが紐づいていれば消せない。進行中プールも消せない
  const withTask = closedPoolPairState();
  withTask.pools[0].completed = 0;
  assert.equal(canDeleteClosedPool(withTask, "pool-old"), false);
  assert.equal(canDeleteClosedPool(withTask, "pool-new"), false);
  assert.equal(deleteClosedPool(withTask, "pool-new"), false);
});

test("merging keeps pool-less tasks counted through the closed pool's source goal", () => {
  const state = closedPoolPairState();
  state.pools[0].sourceGoalId = "goal-1";
  state.tasks.push({ id: "task-loose", poolId: "", sourceGoalId: "goal-1", actual: 1, completed: true });
  state.pools[0].completed = 5; // 紐づくタスク4 + poolId無しタスク1
  assert.equal(mergeClosedPool(state, "pool-old", "pool-new"), true);
  // 統合先は sourceGoalId を持たないため、poolId を付けて実績を保持する
  assert.equal(state.tasks.find((task) => task.id === "task-loose").poolId, "pool-new");
  assert.equal(state.pools[0].completed, 7);
  assert.equal(state.pools[0].target, 11);
});

test("closed pool cards expose the merge-and-delete action", () => {
  const appSource = readFileSync(new URL("../app.js", import.meta.url), "utf8");
  assert.match(appSource, /data-merge-closed-pool=/);
  assert.match(appSource, /統合して削除/);
  assert.match(appSource, /openMergeClosedPoolDialog/);
});
