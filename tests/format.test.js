import assert from "node:assert/strict";
import test from "node:test";

import {
  compareGoalsByDeadlineAndSubject,
  compareTasksByDeadlineAndSubject,
  escapeHtml,
  formatCalendarDuration,
  formatDetailDate,
  formatDetailDateRange,
  formatDetailDuration,
  formatDuration,
  getEventTypeLabel,
  getSubjectOrder,
  studyHeatLevel,
} from "../modules/format.js";

test("escapeHtml escapes special characters and stringifies values", () => {
  assert.equal(escapeHtml(`<a href="x">&'</a>`), "&lt;a href=&quot;x&quot;&gt;&amp;&#39;&lt;/a&gt;");
  assert.equal(escapeHtml(""), "");
  assert.equal(escapeHtml(123), "123");
  assert.equal(escapeHtml(null), "null");
  assert.equal(escapeHtml(undefined), "undefined");
});

test("formatDuration formats hours, minutes and seconds with zero padding", () => {
  assert.equal(formatDuration(0), "00:00:00");
  assert.equal(formatDuration(59), "00:00:59");
  assert.equal(formatDuration(60), "00:01:00");
  assert.equal(formatDuration(3599), "00:59:59");
  assert.equal(formatDuration(3600), "01:00:00");
  assert.equal(formatDuration(3661), "01:01:01");
  assert.equal(formatDuration(36000), "10:00:00");
  assert.equal(formatDuration(360000), "100:00:00");
});

test("formatDuration floors fractions and clamps invalid input to zero", () => {
  assert.equal(formatDuration(61.9), "00:01:01");
  assert.equal(formatDuration(-5), "00:00:00");
  assert.equal(formatDuration(Number.NaN), "00:00:00");
  assert.equal(formatDuration(Number.POSITIVE_INFINITY), "00:00:00");
  assert.equal(formatDuration("90"), "00:01:30");
  assert.equal(formatDuration(undefined), "00:00:00");
  assert.equal(formatDuration(null), "00:00:00");
});

test("formatCalendarDuration truncates seconds below one minute", () => {
  assert.equal(formatCalendarDuration(0), "00:00:00");
  assert.equal(formatCalendarDuration(59), "00:00:00");
  assert.equal(formatCalendarDuration(60), "00:01:00");
  assert.equal(formatCalendarDuration(119), "00:01:00");
  assert.equal(formatCalendarDuration(3661), "01:01:00");
});

test("studyHeatLevel maps minutes to heat levels at boundaries", () => {
  assert.equal(studyHeatLevel(0), 0);
  assert.equal(studyHeatLevel(59), 0);
  assert.equal(studyHeatLevel(60), 1);
  assert.equal(studyHeatLevel(29 * 60), 1);
  assert.equal(studyHeatLevel(30 * 60), 2);
  assert.equal(studyHeatLevel(59 * 60), 2);
  assert.equal(studyHeatLevel(60 * 60), 3);
  assert.equal(studyHeatLevel(119 * 60), 3);
  assert.equal(studyHeatLevel(120 * 60), 4);
  assert.equal(studyHeatLevel(179 * 60), 4);
  assert.equal(studyHeatLevel(180 * 60), 5);
  assert.equal(studyHeatLevel(600 * 60), 5);
});

test("getSubjectOrder returns the index, or the end for unknown subjects", () => {
  const subjects = ["国語", "数学", "英語"];
  assert.equal(getSubjectOrder("国語", subjects), 0);
  assert.equal(getSubjectOrder("英語", subjects), 2);
  assert.equal(getSubjectOrder("理科", subjects), 3);
  assert.equal(getSubjectOrder(undefined, subjects), 3);
  assert.equal(getSubjectOrder("数学", []), 0);
});

test("compareTasksByDeadlineAndSubject sorts by date descending, then subject order", () => {
  const orderOf = (task) => ({ 数学: 0, 英語: 1 })[task.subject] ?? 2;
  const tasks = [
    { date: "2026-12-16", subject: "英語" },
    { date: "2026-12-17", subject: "英語" },
    { date: "2026-12-16", subject: "数学" },
  ];
  assert.deepEqual(
    [...tasks].sort((a, b) => compareTasksByDeadlineAndSubject(a, b, orderOf)),
    [
      { date: "2026-12-17", subject: "英語" },
      { date: "2026-12-16", subject: "数学" },
      { date: "2026-12-16", subject: "英語" },
    ],
  );
  assert.equal(compareTasksByDeadlineAndSubject(tasks[0], tasks[0], orderOf), 0);
});

test("compareGoalsByDeadlineAndSubject sorts by deadline, then subject order", () => {
  const subjects = ["数学", "英語"];
  const goals = [
    { deadline: "2026-12-20", subject: "英語" },
    { submissionDate: "2026-12-19", subject: "英語" },
    { deadline: "2026-12-20", subject: "数学" },
    { subject: "数学" },
  ];
  assert.deepEqual(
    [...goals].sort((a, b) => compareGoalsByDeadlineAndSubject(a, b, subjects)),
    [
      { submissionDate: "2026-12-19", subject: "英語" },
      { deadline: "2026-12-20", subject: "数学" },
      { deadline: "2026-12-20", subject: "英語" },
      { subject: "数学" },
    ],
  );
  // deadline が submissionDate より優先される
  assert.ok(compareGoalsByDeadlineAndSubject(
    { deadline: "2026-12-18", submissionDate: "2026-12-25", subject: "英語" },
    { deadline: "2026-12-20", subject: "数学" },
    subjects,
  ) < 0);
});

test("getEventTypeLabel maps known types and falls back to その他", () => {
  assert.equal(getEventTypeLabel("holiday"), "長期休暇");
  assert.equal(getEventTypeLabel("regular_exam"), "定期試験");
  assert.equal(getEventTypeLabel("mock_exam"), "模擬試験");
  assert.equal(getEventTypeLabel("other"), "その他");
  assert.equal(getEventTypeLabel("unknown"), "その他");
  assert.equal(getEventTypeLabel(undefined), "その他");
  assert.equal(getEventTypeLabel(""), "その他");
});

test("formatDetailDate formats a date and returns empty for missing values", () => {
  assert.equal(formatDetailDate("2026-12-17"), "2026年12月17日");
  assert.equal(formatDetailDate(""), "");
  assert.equal(formatDetailDate(null), "");
  assert.equal(formatDetailDate(undefined), "");
});

test("formatDetailDateRange joins both dates or returns whichever exists", () => {
  assert.equal(formatDetailDateRange("2026-12-17", "2026-12-20"), "2026年12月17日 〜 2026年12月20日");
  assert.equal(formatDetailDateRange("2026-12-17", ""), "2026年12月17日");
  assert.equal(formatDetailDateRange("", "2026-12-20"), "2026年12月20日");
  assert.equal(formatDetailDateRange("", ""), "");
});

test("formatDetailDuration delegates to formatDuration", () => {
  assert.equal(formatDetailDuration(0), "00:00:00");
  assert.equal(formatDetailDuration(3661), "01:01:01");
  assert.equal(formatDetailDuration(Number.NaN), "00:00:00");
});
