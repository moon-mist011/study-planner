import assert from "node:assert/strict";
import test from "node:test";
import { buildEventGoogleCalendarUrl, buildGoogleCalendarUrl} from "../modules/google-calendar.js";

function parse(url) {
const parsed = new URL(url);
return {
origin: parsed.origin,
pathname: parsed.pathname,
action: parsed.searchParams.get("action"),
text: parsed.searchParams.get("text"),
dates: parsed.searchParams.get("dates"),
details: parsed.searchParams.get("details"),
};
}

test("builds an all-day template URL for a quiz with its period in details", () => {
const result = parse(buildGoogleCalendarUrl({
kind: "quiz",
title: "数学",
subject: "数学",
date: "2026-12-20",
period: 3,
scope: "教科書 p.40〜55",
eventTitle: "期末テスト",
}));
assert.equal(result.origin, "https://calendar.google.com");
assert.equal(result.pathname, "/calendar/render");
assert.equal(result.action, "TEMPLATE");
assert.equal(result.text, "【数学】【小テスト】");
// 終日予定の終了日は翌日（排他的）。
assert.equal(result.dates, "20261220/20261221");
assert.match(result.details, /科目: 数学/);
assert.match(result.details, /イベント: 期末テスト/);
assert.match(result.details, /校時: 3校時/);
assert.match(result.details, /範囲: 教科書 p\.40〜55/);
assert.match(result.details, /Study Planner: https:\/\/moon-mist011\.github\.io\/study-planner\//);
});

test("builds an all-day template URL for a submission on its submission date", () => {
const result = parse(buildGoogleCalendarUrl({
kind: "submission",
title: "英語レポート",
subject: "英語",
date: "2026-12-31",
}));
assert.equal(result.text, "【英語】英語レポート【提出物】");
// 年をまたいでも終了日は翌日になる。
assert.equal(result.dates, "20261231/20270101");
assert.match(result.details, /提出日: 2026年12月31日/);
assert.doesNotMatch(result.details, /期限日:/);
});

test("notes the deadline in details when it differs from the submission date", () => {
const result = parse(buildGoogleCalendarUrl({
kind: "submission",
title: "英語レポート",
subject: "英語",
date: "2026-12-20",
deadline: "2026-12-18",
memo: "A4で2枚",
}));
assert.equal(result.dates, "20261220/20261221");
assert.match(result.details, /提出日: 2026年12月20日/);
assert.match(result.details, /期限日: 2026年12月18日/);
assert.match(result.details, /メモ: A4で2枚/);
});

test("does not repeat the deadline when it matches the submission date", () => {
const result = parse(buildGoogleCalendarUrl({
kind: "submission",
title: "英語レポート",
date: "2026-12-20",
deadline: "2026-12-20",
}));
assert.doesNotMatch(result.details, /期限日:/);
});

test("URL-encodes titles and details with special characters", () => {
const url = buildGoogleCalendarUrl({
kind: "quiz",
title: "数学 & 理科 #1",
subject: "数学",
date: "2026-12-20",
scope: "範囲: 50% + 応用?",
});
assert.ok(!url.includes("数学 & 理科"));
const result = parse(url);
assert.equal(result.text, "【数学】数学 & 理科 #1【小テスト】");
assert.match(result.details, /範囲: 範囲: 50% \+ 応用\?/);
});

test("falls back gracefully when the subject or title is missing", () => {
// タイトルが無ければ【科目名】【種別】のみ。
assert.equal(
parse(buildGoogleCalendarUrl({ kind: "quiz", title: "", subject: "国語", date: "2026-12-20"})).text,
"【国語】【小テスト】",
);
// 科目名が無ければ【科目名】を省く。
assert.equal(
parse(buildGoogleCalendarUrl({ kind: "quiz", title: "英単語", date: "2026-12-20"})).text,
"英単語【小テスト】",
);
// どちらも無ければ【種別】のみ。
assert.equal(
parse(buildGoogleCalendarUrl({ kind: "submission", date: "2026-12-20"})).text,
"【提出物】",
);
assert.equal(
parse(buildGoogleCalendarUrl({ kind: "quiz", title: "  ", subject: " ", date: "2026-12-20"})).text,
"【小テスト】",
);
});

test("returns null when the date is missing or malformed", () => {
assert.equal(buildGoogleCalendarUrl({ kind: "quiz", title: "数学"}), null);
assert.equal(buildGoogleCalendarUrl({ kind: "quiz", title: "数学", date: "2026/12/20"}), null);
assert.equal(buildGoogleCalendarUrl(null), null);
});

test("formats the title as 【subject】title【kind】 for quizzes and submissions", () => {
assert.equal(
parse(buildGoogleCalendarUrl({ kind: "quiz", title: "カレンダー確認用小テスト", subject: "英語", date: "2026-12-20"})).text,
"【英語】カレンダー確認用小テスト【小テスト】",
);
assert.equal(
parse(buildGoogleCalendarUrl({ kind: "submission", title: "カレンダー確認用提出物", subject: "英語", date: "2026-12-20"})).text,
"【英語】カレンダー確認用提出物【提出物】",
);
// タイトルが科目名と同一ならタイトル部分を省いて重複を避ける。
assert.equal(
parse(buildGoogleCalendarUrl({ kind: "quiz", title: "数学", subject: "数学", date: "2026-12-20"})).text,
"【数学】【小テスト】",
);
});

test("builds an all-day template URL for a multi-day event", () => {
const result = parse(buildEventGoogleCalendarUrl({
title: "2学期期末試験",
typeLabel: "定期試験",
start: "2026-12-20",
end: "2026-12-23",
memo: "範囲は教科書全範囲",
}));
assert.equal(result.origin, "https://calendar.google.com");
assert.equal(result.pathname, "/calendar/render");
assert.equal(result.action, "TEMPLATE");
// タイトルはイベント名そのまま。
assert.equal(result.text, "2学期期末試験");
// 終日予定の終了日は排他的なので、終了日の翌日を指定する。
assert.equal(result.dates, "20261220/20261224");
assert.match(result.details, /種類: 定期試験/);
assert.match(result.details, /期間: 2026年12月20日〜2026年12月23日/);
assert.match(result.details, /メモ: 範囲は教科書全範囲/);
assert.match(result.details, /Study Planner: https:\/\/moon-mist011\.github\.io\/study-planner\//);
});

test("builds a single-day event URL with the next day as the exclusive end", () => {
const result = parse(buildEventGoogleCalendarUrl({
title: "模擬試験",
typeLabel: "模擬試験",
start: "2026-12-31",
end: "2026-12-31",
}));
assert.equal(result.text, "模擬試験");
// 年をまたいでも終了日は翌日になる。
assert.equal(result.dates, "20261231/20270101");
assert.match(result.details, /日付: 2026年12月31日/);
assert.doesNotMatch(result.details, /期間:/);
});

test("treats a missing event end date as a single-day event", () => {
const result = parse(buildEventGoogleCalendarUrl({
title: "冬休み",
typeLabel: "長期休暇",
start: "2026-12-25",
}));
assert.equal(result.dates, "20261225/20261226");
assert.match(result.details, /日付: 2026年12月25日/);
});

test("falls back to a generic title and omits empty event details", () => {
const result = parse(buildEventGoogleCalendarUrl({
title: "  ",
start: "2026-12-20",
end: "2026-12-20",
}));
assert.equal(result.text, "イベント");
assert.doesNotMatch(result.details, /種類:/);
assert.doesNotMatch(result.details, /メモ:/);
});

test("returns null when the event dates are missing, malformed or reversed", () => {
assert.equal(buildEventGoogleCalendarUrl({ title: "期末試験" }), null);
assert.equal(buildEventGoogleCalendarUrl({ title: "期末試験", start: "2026/12/20", end: "2026-12-23" }), null);
assert.equal(buildEventGoogleCalendarUrl({ title: "期末試験", start: "2026-12-23", end: "2026-12-20" }), null);
assert.equal(buildEventGoogleCalendarUrl(null), null);
});
