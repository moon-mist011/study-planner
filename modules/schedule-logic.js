// 小テスト・提出物（予定）の判定と週間プール自動生成。
// state・今日の日付・科目フィルター等の依存は引数で受け取り、DOMには触れない。
// プール生成の副作用（state.pools への追加、task.poolId の付け替え、
// syncTaskProgress による進捗同期）と、生成をいつ呼ぶか（呼び出しタイミング）は
// 従来通りで、呼び出し側は app.js に残す。
// createId・goalProgress・matchesSubjectFilter・getEventSubjects は app.js 側の
// 関数を依存として受け取る（科目フィルターの状態は app.js が保持する）。

import {
  formatSubmissionDate,
  getWeekStart,
  shiftDate,
} from "./date-utils.js?v=66";
import { syncTaskProgress } from "./record-logic.js?v=66";

export function getSchedulePoolStart(dueDate) {
  return getWeekStart(dueDate);
}

export function findSchedulePool(state, schedule) {
  const pools = state.pools.filter((pool) => schedule.sourceGoalId
    ? pool.sourceGoalId === schedule.sourceGoalId
    : pool.sourceQuizId === schedule.id);
  return pools.find((pool) => pool.status === "active") || pools[0];
}

export function isScheduleComplete(state, schedule) {
  const pool = findSchedulePool(state, schedule);
  return state.tasks.some((task) => task.completed
    && (schedule.sourceGoalId
      ? task.sourceGoalId === schedule.sourceGoalId || (pool && task.poolId === pool.id)
      : task.quizId === schedule.id || (pool && task.poolId === pool.id)));
}

export function hasScheduleTaskToday(state, schedule, today) {
  const pool = findSchedulePool(state, schedule);
  return state.tasks.some((task) => task.date === today
    && (schedule.sourceGoalId
      ? task.sourceGoalId === schedule.sourceGoalId || (pool && task.poolId === pool.id)
      : task.quizId === schedule.id || (pool && task.poolId === pool.id)));
}

export function createSchedulePool(state, schedule, { createId, goalProgress }) {
  if (findSchedulePool(state, schedule)) return false;
  const goal = schedule.sourceGoalId
    ? state.goals.find((item) => item.id === schedule.sourceGoalId)
    : null;
  const start = getSchedulePoolStart(schedule.date);
  const title = schedule.title || (schedule.kind === "submission" ? "提出物" : "小テスト");
  const pool = {
    id: createId(),
    ...(schedule.sourceGoalId ? { sourceGoalId: schedule.sourceGoalId } : { sourceQuizId: schedule.id }),
    kind: schedule.kind,
    eventId: schedule.eventId || goal?.eventId || "",
    goalId: goal?.id || "",
    goalTitle: goal?.title || "小テスト・提出物予定",
    title,
    subject: schedule.subject || goal?.subject || "",
    unit: goal?.unit || (schedule.kind === "submission" ? (schedule.unit || "件") : "回"),
    scope: schedule.scope || "",
    scopeUnit: schedule.unit || "",
    deadline: schedule.date,
    start,
    end: shiftDate(start, 6),
    target: goal ? Math.max(1, goal.total * goal.laps - goalProgress(goal)) : 1,
    completed: 0,
    status: "active",
    memo: "",
  };
  state.pools.push(pool);
  state.tasks.filter((task) => !task.poolId && (schedule.sourceGoalId
    ? task.sourceGoalId === schedule.sourceGoalId
    : task.quizId === schedule.id)).forEach((task) => {
    task.poolId = pool.id;
  });
  syncTaskProgress(state, pool.id);
  return true;
}

export function moveDueSchedulesToPools(state, { createId, goalProgress }) {
  let changed = false;
  getScheduledQuizzes(state).forEach((schedule) => {
    if (findSchedulePool(state, schedule)) return;
    if (isScheduleComplete(state, schedule)) return;
    changed = createSchedulePool(state, schedule, { createId, goalProgress }) || changed;
  });
  return changed;
}

export function getScheduledQuizzes(state) {
  const goalSubmissions = state.goals
    .filter((goal) => goal.submissionDate)
    .map((goal) => ({
      sourceGoalId: goal.id,
      kind: "submission",
      title: goal.title,
      subject: goal.subject,
      date: goal.submissionDate,
      deadline: goal.deadline || "",
      scope: formatSubmissionDate(goal.submissionDate),
      period: null,
      eventId: goal.eventId,
    }));
  return [...state.quizzes, ...goalSubmissions]
    .sort((a, b) => a.date.localeCompare(b.date) || (a.period || 99) - (b.period || 99));
}

export function getSchedulesForDate(state, date, subjectSection = "calendar", {
  subjectFilters,
  matchesSubjectFilter,
  getEventSubjects,
}) {
  const events = state.events
    .filter((event) => event.start && event.end && event.start <= date && event.end >= date)
    .filter((event) => {
      const subjects = getEventSubjects(event);
      return !subjectFilters.get(subjectSection)?.size
        || [...subjects].some((subject) => matchesSubjectFilter(subjectSection, subject));
    })
    .map((event) => ({ kind: "event", event }));
  const quizzes = getScheduledQuizzes(state)
    .filter((quiz) => quiz.date === date)
    .filter((quiz) => matchesSubjectFilter(subjectSection, quiz.subject))
    .map((quiz) => ({ kind: "quiz", quiz }));
  return [...events, ...quizzes];
}
