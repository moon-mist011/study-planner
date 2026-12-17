// 表示整形・集計フォーマッタ。app.js から切り出した純粋関数群。
// 挙動は切り出し前と同一に保つ。state や DOM への直接参照は持たず、
// 必要な依存（科目一覧・科目順序の取得関数）は引数で受け取る。

import { formatDate } from "./date-utils.js?v=67";

export function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);
}

export function formatDuration(seconds) {
  const numericSeconds = Number(seconds);
  const total = Number.isFinite(numericSeconds) ? Math.max(0, Math.floor(numericSeconds)) : 0;
  const hours = String(Math.floor(total / 3600)).padStart(2, "0");
  const minutes = String(Math.floor((total % 3600) / 60)).padStart(2, "0");
  const remainingSeconds = String(total % 60).padStart(2, "0");
  return `${hours}:${minutes}:${remainingSeconds}`;
}

export function studyHeatLevel(seconds) {
  const minutes = Math.floor(seconds / 60);
  if (minutes === 0) return 0;
  if (minutes < 30) return 1;
  if (minutes < 60) return 2;
  if (minutes < 120) return 3;
  if (minutes < 180) return 4;
  return 5;
}

export function formatCalendarDuration(seconds) {
  return formatDuration(Math.floor(seconds / 60) * 60);
}

// subjects は科目名の配列（表示順）。未登録の科目は末尾扱い。
export function getSubjectOrder(subject, subjects) {
  const index = subjects.indexOf(subject);
  return index < 0 ? subjects.length : index;
}

// subjectOrderOf はタスクを受け取り科目順序を返す関数（プール経由の科目解決は呼び出し側）。
export function compareTasksByDeadlineAndSubject(a, b, subjectOrderOf) {
  return b.date.localeCompare(a.date) || subjectOrderOf(a) - subjectOrderOf(b);
}

export function compareGoalsByDeadlineAndSubject(a, b, subjects) {
  const dateA = a.deadline || a.submissionDate || "9999-12-31";
  const dateB = b.deadline || b.submissionDate || "9999-12-31";
  return dateA.localeCompare(dateB) || getSubjectOrder(a.subject, subjects) - getSubjectOrder(b.subject, subjects);
}

export function getEventTypeLabel(type) {
  return {
    holiday: "長期休暇",
    regular_exam: "定期試験",
    mock_exam: "模擬試験",
    other: "その他",
  }[type] || "その他";
}

export function formatDetailDate(value) {
  return value ? formatDate(value, { year: "numeric", month: "long", day: "numeric" }) : "";
}

export function formatDetailDateRange(start, end) {
  const formattedStart = formatDetailDate(start);
  const formattedEnd = formatDetailDate(end);
  if (formattedStart && formattedEnd) return `${formattedStart} 〜 ${formattedEnd}`;
  return formattedStart || formattedEnd;
}

export function formatDetailDuration(seconds) {
  return formatDuration(seconds);
}
