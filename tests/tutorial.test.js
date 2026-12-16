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
  shouldOfferTutorial,
  tutorialActionCompleted,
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
  assert.match(swSource, /study-agile-v54/);
  assert.match(swSource, /modules\/tutorial\.js/);
});
