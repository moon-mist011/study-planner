// Googleカレンダーの予定作成画面を、入力済みの状態で開くURLを作る。
// API連携はせず、登録するかどうかは開いた先でユーザーが決める。

import { shiftDate} from "./date-utils.js?v=72";

export const STUDY_PLANNER_URL = "https://moon-mist011.github.io/study-planner/";

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function compactDate(dateString) {
return dateString.replaceAll("-", "");
}

function formatJapaneseDate(dateString) {
const [year, month, day] = dateString.split("-").map(Number);
return `${year}年${month}月${day}日`;
}

// schedule: { kind: "quiz" | "submission", title, subject, date, deadline,
// scope, period, memo, eventTitle}
// date は小テストなら実施日、提出物なら提出日。どちらも終日予定にする
// （校時の開始時刻はデータに無いため、校時は説明欄に書く）。
export function buildGoogleCalendarUrl(schedule, { appUrl = STUDY_PLANNER_URL} = {}) {
if (!schedule ||!DATE_PATTERN.test(schedule.date || "")) return null;
const isSubmission = schedule.kind === "submission";
const kindLabel = isSubmission? "提出物": "小テスト";
const subject = String(schedule.subject || "").trim();
const title = String(schedule.title || "").trim();
// タイトルは「【科目名】タイトル【小テスト/提出物】」形式。
// 科目名が無ければ【科目名】を省き、タイトルが無い・科目名と同一なら
// タイトル部分を省く（【数学】数学【小テスト】のような重複を避ける）。
// どちらも無ければ【小テスト】/【提出物】のみにする。
const calendarTitle = [
subject? `【${subject}】`: "",
title && title!== subject? title: "",
`【${kindLabel}】`,
].join("");

const details = [];
if (schedule.subject) details.push(`科目: ${schedule.subject}`);
if (schedule.eventTitle) details.push(`イベント: ${schedule.eventTitle}`);
if (isSubmission) {
details.push(`提出日: ${formatJapaneseDate(schedule.date)}`);
if (schedule.deadline && DATE_PATTERN.test(schedule.deadline) && schedule.deadline!== schedule.date) {
details.push(`期限日: ${formatJapaneseDate(schedule.deadline)}`);
}
} else if (schedule.period) {
details.push(`校時: ${schedule.period}校時`);
}
if (schedule.scope) details.push(`範囲: ${schedule.scope}`);
if (schedule.memo) details.push(`メモ: ${schedule.memo}`);
details.push("", `Study Planner: ${appUrl}`);

const params = new URLSearchParams({
action: "TEMPLATE",
text: calendarTitle,
// 終日予定は終了日が排他的なので翌日を指定する。
dates: `${compactDate(schedule.date)}/${compactDate(shiftDate(schedule.date, 1))}`,
details: details.join("\n"),
});
return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

// event: { title, typeLabel, start, end, memo }
// イベント期間を終日予定にする。タイトルはイベント名そのまま。
// 終日予定の終了日は排他的なので、終了日の翌日を指定する
// （単日イベントでも同様）。終了日が無ければ開始日と同日として扱う。
export function buildEventGoogleCalendarUrl(event, { appUrl = STUDY_PLANNER_URL } = {}) {
  if (!event || !DATE_PATTERN.test(event.start || "")) return null;
  const end = DATE_PATTERN.test(event.end || "") ? event.end : event.start;
  if (end < event.start) return null;
  const title = String(event.title || "").trim() || "イベント";

  const details = [];
  if (event.typeLabel) details.push(`種類: ${event.typeLabel}`);
  details.push(end === event.start
    ? `日付: ${formatJapaneseDate(event.start)}`
    : `期間: ${formatJapaneseDate(event.start)}〜${formatJapaneseDate(end)}`);
  if (event.memo) details.push(`メモ: ${event.memo}`);
  details.push("", `Study Planner: ${appUrl}`);

  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: title,
    dates: `${compactDate(event.start)}/${compactDate(shiftDate(end, 1))}`,
    details: details.join("\n"),
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}
