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
  TUTORIAL_STEPS,
  chooseTutorialActionTargets,
  chooseTutorialCreatedTarget,
  chooseTutorialHighlightTarget,
  shouldOfferTutorial,
  tutorialActionCompleted,
  tutorialCreatedIds,
  tutorialEntityIds,
  tutorialSnapshot,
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
    ["philosophy", "event", "goal", "pool-task", "record", "quiz", "past"],
  );
  TUTORIAL_STEPS.forEach((step) => {
    assert.ok(step.title.length > 0);
    assert.ok(step.body.length > 20);
  });
  assert.ok(TUTORIAL_COLOR_LEGEND.length >= 3);
  assert.ok(TUTORIAL_FAQS.some((faq) => faq.question.includes("提出")));
  assert.ok(TUTORIAL_FAQS.some((faq) => faq.question.includes("繰り越し")));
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
  assert.match(swSource, /study-agile-v56/);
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
  // ボタンが見つからない実操作ステップはセクションにフォールバックする。
  assert.deepEqual(
    chooseTutorialHighlightTarget(actionStep, { actionButton: null, section }),
    { element: section, kind: "section" },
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
