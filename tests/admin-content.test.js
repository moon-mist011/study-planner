import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createTasksFromTemplate,
  validateAnnouncement,
  validatePlanTemplate,
} from "../modules/admin-content.js";

test("validates announcement fields and category", () => {
  const announcement = {
    title: "Update",
    body: "A new feature is available.",
    category: "update",
    isPublished: true,
  };
  assert.equal(validateAnnouncement(announcement), "");
  assert.notEqual(validateAnnouncement({ ...announcement, category: "secret" }), "");
  assert.notEqual(validateAnnouncement({ ...announcement, title: " " }), "");
});

test("validates template duration and bounded task offsets", () => {
  const template = {
    title: "Starter plan",
    description: "For new learners.",
    durationDays: 3,
    tasks: [{ title: "Read chapter 1", dayOffset: 0 }, { title: "Review", dayOffset: 2 }],
    isPublished: false,
  };
  assert.equal(validatePlanTemplate(template), "");
  assert.notEqual(validatePlanTemplate({ ...template, tasks: [{ title: "Invalid day", dayOffset: 3 }] }), "");
  assert.notEqual(validatePlanTemplate({ ...template, durationDays: 0 }), "");
});

test("converts a template into independent dated tasks without mutating its source", () => {
  const template = {
    id: "starter",
    title: "Starter plan",
    description: "",
    durationDays: 3,
    tasks: [{ title: "Read chapter 1", dayOffset: 0 }, { title: "Review", dayOffset: 2 }],
    isPublished: true,
  };
  let id = 0;
  const created = createTasksFromTemplate(
    template,
    "2026-12-04",
    () => `task-${++id}`,
    (date, offset) => `day-${date}+${offset}`,
  );
  assert.deepEqual(created.map(({ title, date, sourceTemplateId }) => ({ title, date, sourceTemplateId })), [
    { title: "Read chapter 1", date: "day-2026-12-04+0", sourceTemplateId: "starter" },
    { title: "Review", date: "day-2026-12-04+2", sourceTemplateId: "starter" },
  ]);
  assert.equal(created.every((task) => !task.completed && task.status === "active"), true);
  assert.equal(template.tasks.length, 2);
});
