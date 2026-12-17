import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  emptyState,
  mergeGuestState,
  normalizeState,
  restoreBackup,
} from "../modules/state-model.js";
import {
  TUTORIAL_COLOR_LEGEND,
  TUTORIAL_FAQS,
  TUTORIAL_RECORD_PHASES,
  TUTORIAL_STEPS,
  chooseTutorialActionTargets,
  chooseTutorialCreatedTarget,
  chooseTutorialHighlightTarget,
  claimTutorialAdvance,
  createTutorialAdvanceGate,
  createTutorialPendingAction,
  releaseTutorialAdvance,
  isTutorialRecordWaitingPhase,
  shouldStartTutorialRecordingAtTaskSelect,
  shouldOfferTutorial,
  tutorialActionCompleted,
  tutorialDialogCloseOutcome,
  tutorialCreatedIds,
  tutorialEntityIds,
  tutorialNoTargetNote,
  tutorialRecordHighlightKind,
  tutorialRecordPhase,
  tutorialSnapshot,
  tutorialStepIndexAfterRecord,
} from "../modules/tutorial.js";

test("offers the tutorial only to new users without data", () => {
  assert.equal(shouldOfferTutorial(emptyState()), true);
  assert.equal(shouldOfferTutorial(null), false);
  assert.equal(shouldOfferTutorial({}), true);

  const completed = emptyState();
  completed.settings.tutorialCompleted = true;
  assert.equal(shouldOfferTutorial(completed), false);

  for (const key of ["events", "goals", "quizzes", "pools", "tasks"]) {
    const existing = emptyState();
    existing[key].push({ id: "existing" });
    assert.equal(shouldOfferTutorial(existing), false, key);
  }
});

test("normalizes the tutorial flag and keeps old data compatible", () => {
  const legacy = normalizeState({ settings: { subjects: ["数学"], periodCount: 5 } }, () => "id");
  assert.equal(legacy.settings.tutorialCompleted, false);

  const done = normalizeState(
    { settings: { subjects: ["数学"], periodCount: 5, tutorialCompleted: true } },
    () => "id",
  );
  assert.equal(done.settings.tutorialCompleted, true);

  const invalid = normalizeState(
    { settings: { subjects: ["数学"], periodCount: 5, tutorialCompleted: "yes" } },
    () => "id",
  );
  assert.equal(invalid.settings.tutorialCompleted, false);
});

test("guest-to-account merge keeps the tutorial flag if either side finished it", () => {
  const account = emptyState();
  const guest = emptyState();
  guest.settings.tutorialCompleted = true;
  assert.equal(
    mergeGuestState(account, guest, () => "id").settings.tutorialCompleted,
    true,
  );

  const accountDone = emptyState();
  accountDone.settings.tutorialCompleted = true;
  assert.equal(
    mergeGuestState(accountDone, emptyState(), () => "id").settings.tutorialCompleted,
    true,
  );
  assert.equal(
    mergeGuestState(emptyState(), emptyState(), () => "id").settings.tutorialCompleted,
    false,
  );
});

test("backup restore accepts the tutorial flag and rejects invalid values", () => {
  const backup = {
    format: "study-planner-backup",
    version: 1,
    exportedAt: "2026-12-16T00:00:00.000Z",
    state: {
      events: [], goals: [], quizzes: [], pools: [], tasks: [],
      studyTimer: null,
      settings: { subjects: ["数学"], periodCount: 5, tutorialCompleted: true },
    },
  };
  assert.equal(restoreBackup(backup, () => "id").settings.tutorialCompleted, true);

  const invalid = structuredClone(backup);
  invalid.state.settings.tutorialCompleted = "yes";
  assert.throws(() => restoreBackup(invalid, () => "id"));
});

test("tutorial steps cover philosophy, registration, recording, colors and past", () => {
  assert.deepEqual(
    TUTORIAL_STEPS.map((step) => step.id),
    ["philosophy", "event", "goal", "pool", "pool-task", "record", "quiz", "past"],
  );
  TUTORIAL_STEPS.forEach((step) => {
    assert.ok(step.title.length > 0);
    assert.ok(step.body.length > 20);
  });
  assert.ok(TUTORIAL_COLOR_LEGEND.length >= 3);
  assert.ok(TUTORIAL_FAQS.some((faq) => faq.question.includes("提出")));
  assert.ok(TUTORIAL_FAQS.some((faq) => faq.question.includes("繰り越し")));
  const quizStep = TUTORIAL_STEPS.find((step) => step.id === "quiz");
  assert.ok(quizStep.body.includes("Googleカレンダーに追加"));
  const eventStep = TUTORIAL_STEPS.find((step) => step.id === "event");
  assert.ok(eventStep.body.includes("Googleカレンダーに追加"));
  assert.ok(TUTORIAL_FAQS.some((faq) => faq.question.includes("イベント")
    && faq.question.includes("Googleカレンダー")
    && faq.answer.includes("保存してカレンダーに追加")));
});

test("detects completion of each hands-on tutorial action", () => {
  const before = tutorialSnapshot(emptyState());
  const afterEvent = tutorialSnapshot({ ...emptyState(), events: [{ id: "e" }] });
  assert.equal(tutorialActionCompleted("event", before, afterEvent), true);
  assert.equal(tutorialActionCompleted("goal", before, afterEvent), false);

  const recorded = tutorialSnapshot({
    ...emptyState(),
    tasks: [{ id: "t", actual: 3, completed: false }],
  });
  assert.equal(tutorialActionCompleted("record", before, recorded), true);
  assert.equal(tutorialActionCompleted("unknown", before, recorded), false);
  assert.equal(tutorialActionCompleted("event", null, afterEvent), false);
});

test("help and tour UI are wired into the menu and entry points", () => {
  const appSource = readFileSync(new URL("../app.js", import.meta.url), "utf8");
  const htmlSource = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const cssSource = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
  const swSource = readFileSync(new URL("../sw.js", import.meta.url), "utf8");

  assert.match(htmlSource, /data-menu-help/);
  assert.match(htmlSource, /id="help-dialog"/);
  assert.match(htmlSource, /id="tutorial-prompt-dialog"/);
  assert.match(htmlSource, /data-help-restart-tour/);
  assert.match(appSource, /shouldOfferTutorial\(state\)/);
  assert.match(appSource, /tutorialCompleted: true/);
  assert.ok((appSource.match(/maybeOfferTutorial\(\);/g) || []).length >= 4);
  assert.match(cssSource, /\.tutorial-card \{[^}]*position: fixed;/);
  assert.match(cssSource, /\.tutorial-highlight \{[^}]*pointer-events: none;/);
  assert.match(swSource, /study-agile-v72/);
  assert.match(swSource, /modules\/tutorial\.js/);
});

test("tutorial highlight prefers the action button over the section", () => {
  const button = { id: "button" };
  const section = { id: "section" };
  const actionStep = TUTORIAL_STEPS.find((step) => step.action);
  const explainStep = TUTORIAL_STEPS.find((step) => !step.action);

  assert.deepEqual(
    chooseTutorialHighlightTarget(actionStep, { actionButton: button, section }),
    { element: button, kind: "button" },
  );
  // ボタンが見つからない実操作ステップは、セクション全体の大きな枠を
  // 出さず、ハイライトなし（吹き出しのみ）にする。
  assert.deepEqual(
    chooseTutorialHighlightTarget(actionStep, { actionButton: null, section }),
    { element: null, kind: "none" },
  );
  // 説明のみのステップはセクションを対象にする。
  assert.deepEqual(
    chooseTutorialHighlightTarget(explainStep, { actionButton: button, section }),
    { element: section, kind: "section" },
  );
  assert.deepEqual(
    chooseTutorialHighlightTarget(actionStep, {}),
    { element: null, kind: "none" },
  );
  assert.deepEqual(
    chooseTutorialHighlightTarget(null, { section }),
    { element: section, kind: "section" },
  );
});

test("tutorial highlight prefers entities created during the tour", () => {
  const today = "2026-12-16";
  const before = {
    ...emptyState(),
    events: [{ id: "old-event" }],
    goals: [{ id: "old-goal" }],
    pools: [{ id: "old-pool", status: "active" }],
    tasks: [{ id: "old-task", date: today, poolId: "old-pool", status: "active" }],
  };
  const baseline = tutorialEntityIds(before);
  const after = {
    ...before,
    events: [...before.events, { id: "new-event" }],
    goals: [...before.goals, { id: "new-goal" }],
    pools: [...before.pools, { id: "new-pool", status: "active" }],
    tasks: [...before.tasks, { id: "new-task", date: today, poolId: "new-pool", status: "active" }],
  };
  const created = tutorialCreatedIds(baseline, after);
  assert.deepEqual(created.events, ["new-event"]);
  assert.deepEqual(created.tasks, ["new-task"]);

  // 長期計画追加はツアーで作ったイベントのボタンを優先する。
  assert.deepEqual(
    chooseTutorialCreatedTarget("goal", created, after, today),
    { kind: "event", id: "new-event" },
  );
  // 作ったプールに今日のタスクが既にある場合は、作った長期計画へフォールバックする。
  assert.deepEqual(
    chooseTutorialCreatedTarget("pool-task", created, after, today),
    { kind: "goal", id: "new-goal" },
  );
  const poolWithoutTask = { ...after, tasks: before.tasks };
  assert.deepEqual(
    chooseTutorialCreatedTarget("pool-task", created, poolWithoutTask, today),
    { kind: "pool", id: "new-pool" },
  );
  // 実績記録はツアーで追加したタスクのボタンを優先する。
  assert.deepEqual(
    chooseTutorialCreatedTarget("record", created, after, today),
    { kind: "task", id: "new-task" },
  );
});

test("tutorial created target falls back when nothing was created", () => {
  const today = "2026-12-16";
  const state = {
    ...emptyState(),
    events: [{ id: "existing-event" }],
    pools: [{ id: "existing-pool", status: "active" }],
    tasks: [{ id: "existing-task", date: today, status: "active" }],
  };
  const created = tutorialCreatedIds(tutorialEntityIds(state), state);
  assert.equal(chooseTutorialCreatedTarget("goal", created, state, today), null);
  assert.equal(chooseTutorialCreatedTarget("pool-task", created, state, today), null);
  assert.equal(chooseTutorialCreatedTarget("record", created, state, today), null);
  assert.equal(chooseTutorialCreatedTarget("event", created, state, today), null);
  assert.equal(chooseTutorialCreatedTarget("goal", null, state, today), null);
});

test("tutorial action targets fall back to the newest existing entity", () => {
  const today = "2026-12-16";
  const state = {
    ...emptyState(),
    events: [{ id: "event-1" }, { id: "event-2" }],
    goals: [{ id: "goal-1" }, { id: "goal-2" }],
    pools: [
      { id: "pool-1", status: "active" },
      { id: "pool-2", status: "active" },
      { id: "pool-closed", status: "closed" },
    ],
    tasks: [
      { id: "task-1", date: today, status: "active" },
      { id: "task-2", date: today, status: "active" },
      { id: "task-old", date: "2026-12-15", status: "active" },
    ],
  };
  const created = tutorialCreatedIds(tutorialEntityIds(state), state);

  // 作ったものが無ければ、配列の末尾側（最も新しい）既存エンティティを案内する。
  assert.deepEqual(
    chooseTutorialActionTargets("goal", created, state, today)[0],
    { kind: "event", id: "event-2", source: "existing" },
  );
  assert.deepEqual(
    chooseTutorialActionTargets("pool-task", created, state, today)[0],
    { kind: "pool", id: "pool-2", source: "existing" },
  );
  assert.deepEqual(
    chooseTutorialActionTargets("record", created, state, today)[0],
    { kind: "task", id: "task-2", source: "existing" },
  );

  // 最も新しいプールに今日のタスクが既にあれば、次に新しいプールへ案内する。
  const poolWithTask = {
    ...state,
    tasks: [...state.tasks, { id: "task-3", date: today, poolId: "pool-2", status: "active" }],
  };
  assert.deepEqual(
    chooseTutorialActionTargets("pool-task", created, poolWithTask, today)[0],
    { kind: "pool", id: "pool-1", source: "existing" },
  );

  // 操作できるプールが無ければ、最も新しい長期計画のプール追加ボタンへ案内する。
  const noEligiblePool = {
    ...state,
    pools: [{ id: "pool-closed", status: "closed" }],
  };
  assert.deepEqual(
    chooseTutorialActionTargets("pool-task", created, noEligiblePool, today)[0],
    { kind: "goal", id: "goal-2", source: "existing" },
  );
});

test("tutorial action targets prefer created entities over newer existing ones", () => {
  const today = "2026-12-16";
  const before = {
    ...emptyState(),
    events: [{ id: "existing-event" }],
    pools: [{ id: "existing-pool", status: "active" }],
    tasks: [{ id: "existing-task", date: today, status: "active" }],
  };
  const baseline = tutorialEntityIds(before);
  // ツアー中に作ったものが配列の途中にある場合でも、既存より優先する。
  const after = {
    ...before,
    events: [{ id: "created-event" }, ...before.events],
    pools: [{ id: "created-pool", status: "active" }, ...before.pools],
    tasks: [{ id: "created-task", date: today, status: "active" }, ...before.tasks],
  };
  const created = tutorialCreatedIds(baseline, after);

  assert.deepEqual(
    chooseTutorialActionTargets("goal", created, after, today)[0],
    { kind: "event", id: "created-event", source: "created" },
  );
  assert.deepEqual(
    chooseTutorialActionTargets("pool-task", created, after, today)[0],
    { kind: "pool", id: "created-pool", source: "created" },
  );
  assert.deepEqual(
    chooseTutorialActionTargets("record", created, after, today)[0],
    { kind: "task", id: "created-task", source: "created" },
  );
});

test("tutorial action targets are empty when there is nothing to guide to", () => {
  const today = "2026-12-16";
  assert.deepEqual(chooseTutorialActionTargets("goal", null, emptyState(), today), []);
  assert.deepEqual(chooseTutorialActionTargets("pool-task", null, emptyState(), today), []);
  assert.deepEqual(chooseTutorialActionTargets("record", null, emptyState(), today), []);
  assert.deepEqual(chooseTutorialActionTargets("event", null, emptyState(), today), []);
  assert.deepEqual(chooseTutorialActionTargets("goal", null, null, today), []);
});

test("record step guides through the record menu by default", () => {
  const step = TUTORIAL_STEPS.find((item) => item.id === "record");
  assert.match(step.title, /「記録」/);
  assert.match(step.body, /メニューの「記録」からするのが基本/);
  assert.match(step.body, /記録開始/);
  assert.match(step.body, /計測中はツアーを隠す/);
  assert.match(step.body, /今は勉強しない/);
  // 今日のToDoカードからの後付け記録は補助として触れる。
  assert.match(step.body, /後付けで記録することもできます/);
  assert.equal(step.actionLabel, "「記録」を開く");
  assert.ok(TUTORIAL_FAQS.some((faq) => faq.question.includes("勉強の記録")
    && faq.answer.includes("メニューの「記録」からするのが基本")
    && faq.answer.includes("今は勉強しない")));
  for (const phase of ["select", "session"]) {
    assert.ok(TUTORIAL_RECORD_PHASES[phase].body.length > 10, phase);
    assert.equal(TUTORIAL_RECORD_PHASES[phase].waiting, false, phase);
  }
  // 計測中・一時停止中は案内文もハイライトも出さずに待機する。
  for (const phase of ["measuring", "paused"]) {
    assert.equal(TUTORIAL_RECORD_PHASES[phase].body, null, phase);
    assert.equal(TUTORIAL_RECORD_PHASES[phase].waiting, true, phase);
    assert.equal(isTutorialRecordWaitingPhase(phase), true, phase);
    assert.equal(tutorialRecordHighlightKind(phase), null, phase);
  }
  assert.equal(isTutorialRecordWaitingPhase("session"), false);
  assert.equal(tutorialRecordHighlightKind("menu"), "menu");
  assert.equal(tutorialRecordHighlightKind("select"), "task");
  assert.equal(tutorialRecordHighlightKind("session"), "start");
});

test("record phase follows the recording view state", () => {
  assert.equal(tutorialRecordPhase(), "menu");
  assert.equal(tutorialRecordPhase({ inRecordingView: false, showingTaskSelect: true }), "menu");
  assert.equal(tutorialRecordPhase({ inRecordingView: true, showingTaskSelect: true }), "select");
  assert.equal(tutorialRecordPhase({ inRecordingView: true }), "session");
  assert.equal(
    tutorialRecordPhase({ inRecordingView: true, timerStarted: true, timerHasStarted: true }),
    "measuring",
  );
  assert.equal(
    tutorialRecordPhase({ inRecordingView: true, timerHasStarted: true }),
    "paused",
  );
  // 計測中に記録ビューを離れても待機状態を保つ。
  assert.equal(
    tutorialRecordPhase({ inRecordingView: false, timerStarted: true, timerHasStarted: true }),
    "measuring",
  );
});

test("record step resumes at quiz after save or skip, stays on discard", () => {
  const recordIndex = TUTORIAL_STEPS.findIndex((step) => step.id === "record");
  const quizIndex = TUTORIAL_STEPS.findIndex((step) => step.id === "quiz");
  assert.equal(
    tutorialStepIndexAfterRecord(TUTORIAL_STEPS, recordIndex, "completed"),
    quizIndex,
  );
  assert.equal(
    tutorialStepIndexAfterRecord(TUTORIAL_STEPS, recordIndex, "skipped"),
    quizIndex,
  );
  assert.equal(
    tutorialStepIndexAfterRecord(TUTORIAL_STEPS, recordIndex, "discarded"),
    recordIndex,
  );
});

test("record completion detects saved time even without amount", () => {
  const before = tutorialSnapshot({
    ...emptyState(),
    tasks: [{ id: "t", actual: 0, completed: false, studyLogs: [] }],
  });
  // タスク選択や計測中（未保存）では進展しない。
  const selecting = tutorialSnapshot({
    ...emptyState(),
    tasks: [{ id: "t", actual: 0, completed: false, studyLogs: [] }],
    studyTimer: { taskId: "t", elapsedSeconds: 30, startedAt: 1, hasStarted: true },
  });
  assert.equal(tutorialActionCompleted("record", before, selecting), false);
  // 「記録」ビュー経由で計測時間だけ保存された場合も進展として検知する。
  const savedTime = tutorialSnapshot({
    ...emptyState(),
    tasks: [{
      id: "t", actual: 0, completed: false,
      studyLogs: [{ date: "2026-12-16", seconds: 60, amount: 0 }],
    }],
  });
  assert.equal(tutorialActionCompleted("record", before, savedTime), true);
});

test("pool step is separate from choosing today's task", () => {
  const poolStep = TUTORIAL_STEPS.find((item) => item.id === "pool");
  const poolTaskStep = TUTORIAL_STEPS.find((item) => item.id === "pool-task");
  assert.equal(poolStep.action, "pool");
  assert.match(poolStep.body, /今週進める量.*週間プールへ切り出/);
  assert.match(poolTaskStep.body, /作成した週間プールから/);
  const philosophy = TUTORIAL_STEPS.find((item) => item.id === "philosophy");
  assert.match(philosophy.body, /週間プールを挟む/);
  assert.ok(TUTORIAL_FAQS.some((faq) => faq.question.includes("長期計画と週間プール")));

  const today = "2026-12-16";
  const before = {
    ...emptyState(),
    goals: [{ id: "old-goal" }, { id: "goal-with-pool" }],
    pools: [{ id: "existing-pool", goalId: "goal-with-pool", status: "active" }],
  };
  const baseline = tutorialEntityIds(before);
  const after = { ...before, goals: [...before.goals, { id: "new-goal" }] };
  const created = tutorialCreatedIds(baseline, after);
  // ツアー中に作った長期計画のプール作成ボタンを優先する。
  assert.deepEqual(
    chooseTutorialActionTargets("pool", created, after, today)[0],
    { kind: "goal", id: "new-goal", source: "created" },
  );
  // 作っていなければ、プール未作成の最も新しい既存長期計画へ案内する。
  const noneCreated = tutorialCreatedIds(tutorialEntityIds(before), before);
  assert.deepEqual(
    chooseTutorialActionTargets("pool", noneCreated, before, today)[0],
    { kind: "goal", id: "old-goal", source: "existing" },
  );
  // プール作成の完了判定。
  assert.equal(
    tutorialActionCompleted("pool", tutorialSnapshot(before), tutorialSnapshot({
      ...before,
      pools: [...before.pools, { id: "new-pool", goalId: "new-goal", status: "active" }],
    })),
    true,
  );
});

test("hands-on steps auto-advance even when the real button was pressed directly", () => {
  // pending が無い（吹き出しではなく実ボタンを直接押した）場合でも、
  // ステップ表示時点の基準スナップショットから完了を検知して進む。
  const cases = [
    ["event", { events: [{ id: "e" }] }],
    ["goal", { goals: [{ id: "g" }] }],
    ["pool", { pools: [{ id: "p", status: "active" }] }],
    ["pool-task", { pools: [{ id: "p", status: "active" }], tasks: [{ id: "t" }] }],
    ["quiz", { quizzes: [{ id: "q" }] }],
  ];
  for (const [stepId, additions] of cases) {
    const step = TUTORIAL_STEPS.find((item) => item.id === stepId);
    const baseline = tutorialSnapshot(emptyState());
    const after = tutorialSnapshot({ ...emptyState(), ...additions });
    const outcome = tutorialDialogCloseOutcome(step, null, baseline, after, {
      hasActivePool: Boolean(additions.pools?.length),
    });
    assert.equal(outcome.completed, true, stepId);
    assert.equal(outcome.advance, true, stepId);
    // キャンセル（進展なし）では進まない。
    const cancelled = tutorialDialogCloseOutcome(step, null, baseline, baseline, {
      hasActivePool: Boolean(additions.pools?.length),
    });
    assert.equal(cancelled.advance, false, stepId);
  }
});

test("today's task step stays for pool creation, then advances on task creation", () => {
  const step = TUTORIAL_STEPS.find((item) => item.id === "pool-task");
  const baseline = tutorialSnapshot(emptyState());
  // アクティブなプールが無い間は、まずプール作成を待って同じステップに留まる。
  const waitingForPool = createTutorialPendingAction(step, baseline, {
    hasActivePool: false,
  });
  assert.equal(waitingForPool.kind, "pool");
  assert.equal(waitingForPool.advanceOnComplete, false);
  const poolCreated = tutorialSnapshot({
    ...emptyState(),
    pools: [{ id: "p", status: "active" }],
  });
  assert.equal(
    tutorialDialogCloseOutcome(step, waitingForPool, baseline, poolCreated, {
      hasActivePool: true,
    }).advance,
    false,
  );
  // プールがある状態で今日のToDoを追加したら記録ステップへ進む。
  const taskCreated = tutorialSnapshot({
    ...emptyState(),
    pools: [{ id: "p", status: "active" }],
    tasks: [{ id: "t" }],
  });
  assert.equal(
    tutorialDialogCloseOutcome(step, null, baseline, taskCreated, {
      hasActivePool: true,
    }).advance,
    true,
  );
  // 最初からプールがある場合も、タスク追加で進む。
  const ready = createTutorialPendingAction(step, baseline, { hasActivePool: true });
  assert.equal(ready.kind, "pool-task");
  assert.equal(ready.advanceOnComplete, true);
});

test("tour recording starts at task select unless measuring or paused", () => {
  assert.equal(shouldStartTutorialRecordingAtTaskSelect({}), true);
  assert.equal(
    shouldStartTutorialRecordingAtTaskSelect({
      timerStarted: false, timerHasStarted: false,
    }),
    true,
  );
  assert.equal(
    shouldStartTutorialRecordingAtTaskSelect({
      timerStarted: true, timerHasStarted: true,
    }),
    false,
  );
  assert.equal(
    shouldStartTutorialRecordingAtTaskSelect({
      timerStarted: false, timerHasStarted: true,
    }),
    false,
  );
});

test("auto-advance moves only one step even when both paths detect completion", () => {
  // 既存データがある状態でツアーを再実行するケース。
  const existing = {
    ...emptyState(),
    events: [{ id: "old-event" }],
    goals: [{ id: "old-goal" }],
    pools: [{ id: "old-pool", status: "active" }],
    tasks: [{ id: "old-task" }],
  };
  const eventStepIndex = TUTORIAL_STEPS.findIndex((step) => step.id === "event");
  const goalStep = TUTORIAL_STEPS[eventStepIndex + 1];
  assert.equal(goalStep.id, "goal");

  // イベントを保存すると、描画時検知とダイアログ終了時判定の両方が
  // 同じ完了を検知するが、遷移を予約できるのは先の経路だけ。
  const gate = createTutorialAdvanceGate();
  assert.equal(claimTutorialAdvance(gate, eventStepIndex), true);
  assert.equal(claimTutorialAdvance(gate, eventStepIndex), false);

  // 遷移先（長期計画ステップ）では、表示時点の状態を基準に取り直すため、
  // 既存の長期計画があっても完了扱いにはならない。
  const afterEvent = { ...existing, events: [...existing.events, { id: "new-event" }] };
  const goalBaseline = tutorialSnapshot(afterEvent);
  assert.equal(
    tutorialActionCompleted("goal", goalBaseline, tutorialSnapshot(afterEvent)),
    false,
  );
  assert.equal(
    tutorialDialogCloseOutcome(goalStep, null, goalBaseline, tutorialSnapshot(afterEvent), {})
      .advance,
    false,
  );

  // 遷移を実行して予約を解けば、次のステップからの遷移は受け付ける。
  releaseTutorialAdvance(gate, eventStepIndex);
  assert.equal(claimTutorialAdvance(gate, eventStepIndex + 1), true);
  // 別のステップの予約は、前のステップの解放では消えない。
  releaseTutorialAdvance(gate, eventStepIndex);
  assert.equal(claimTutorialAdvance(gate, eventStepIndex + 1), false);
});

test("pool creation advances to today's task step without skipping it", () => {
  const existing = {
    ...emptyState(),
    goals: [{ id: "old-goal" }],
    tasks: [{ id: "old-task" }],
  };
  const poolStepIndex = TUTORIAL_STEPS.findIndex((step) => step.id === "pool");
  const taskStep = TUTORIAL_STEPS[poolStepIndex + 1];
  assert.equal(taskStep.id, "pool-task");

  const gate = createTutorialAdvanceGate();
  assert.equal(claimTutorialAdvance(gate, poolStepIndex), true);
  assert.equal(claimTutorialAdvance(gate, poolStepIndex), false);

  // 遷移先ではプール作成後の状態が基準になるため、既存タスクがあっても
  // 今日のToDoステップは完了扱いにならない。
  const afterPool = {
    ...existing,
    pools: [{ id: "new-pool", goalId: "old-goal", status: "active" }],
  };
  const taskBaseline = tutorialSnapshot(afterPool);
  assert.equal(
    tutorialDialogCloseOutcome(taskStep, null, taskBaseline, tutorialSnapshot(afterPool), {
      hasActivePool: true,
    }).advance,
    false,
  );
});

test("no-target note explains skipping when no button can be guided", () => {
  const poolStep = TUTORIAL_STEPS.find((step) => step.id === "pool");
  assert.match(tutorialNoTargetNote(poolStep), /このステップを飛ばす/);
  const recordStep = TUTORIAL_STEPS.find((step) => step.id === "record");
  assert.match(tutorialNoTargetNote(recordStep), /今は勉強しない/);
  const explainStep = TUTORIAL_STEPS.find((step) => !step.action);
  assert.equal(tutorialNoTargetNote(explainStep), "");
});
