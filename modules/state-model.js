import { formatSubmissionDate } from "./date-utils.js";

export const MAX_SUBJECTS = 30;
export const MAX_SUBJECT_LENGTH = 40;
export const MAX_PERIOD_COUNT = 20;

const DEFAULT_SUBJECTS = ["古漢", "現代文", "数学", "英語", "物理", "化学", "歴史", "地理", "公共"];
const DEFAULT_PERIOD_COUNT = 5;

export function emptyState() {
  return {
    events: [],
    goals: [],
    quizzes: [],
    pools: [],
    tasks: [],
    studyTimer: null,
    settings: { subjects: [...DEFAULT_SUBJECTS], periodCount: DEFAULT_PERIOD_COUNT },
  };
}

export function reconcileInPeriodStatuses(pools, tasks, today) {
  let changed = false;

  pools.forEach((pool) => {
    if (!pool.start || !pool.end || today < pool.start || today > pool.end) return;
    if (pool.status !== "active") {
      pool.status = "active";
      changed = true;
    }
  });

  tasks.forEach((task) => {
    if (task.carriedToDate) return;
    const pool = task.poolId
      ? pools.find((item) => item.id === task.poolId)
      : pools.find((item) => (task.quizId && item.sourceQuizId === task.quizId)
        || (task.sourceGoalId && item.sourceGoalId === task.sourceGoalId));
    if (!pool?.start || !pool.end || today < pool.start || today > pool.end) return;
    if (task.completed) {
      if (task.status === "closed") {
        task.status = "active";
        changed = true;
      }
    } else if (task.status === "closed") {
      task.status = "active";
      changed = true;
    }
  });

  return changed;
}

export function normalizeState(stored, createId) {
  stored = stored && typeof stored === "object" ? stored : {};
  const events = Array.isArray(stored.events) ? stored.events : [];
  const goals = Array.isArray(stored.goals) ? stored.goals : [];
  events.forEach((event) => {
    event.memo = typeof event.memo === "string" ? event.memo.slice(0, 2000) : "";
    event.alwaysShow = Boolean(event.alwaysShow);
    const pinnedAt = Number(event.pinnedAt);
    event.pinnedAt = Number.isSafeInteger(pinnedAt) && pinnedAt > 0 ? pinnedAt : 0;
  });
  goals.forEach((goal) => {
    goal.memo = typeof goal.memo === "string" ? goal.memo.slice(0, 2000) : "";
  });
  const ungroupedGoals = goals.filter((goal) => !events.some((event) => event.id === goal.eventId));
  if (ungroupedGoals.length) {
    const legacyEvent = {
      id: createId(),
      title: "イベント未設定の長期計画",
      type: "other",
      start: "",
      end: "",
      memo: "",
    };
    events.push(legacyEvent);
    ungroupedGoals.forEach((goal) => { goal.eventId = legacyEvent.id; });
  }
  const storedSubjects = Array.isArray(stored.settings?.subjects)
    ? stored.settings.subjects
      .filter((subject) => typeof subject === "string")
      .map((subject) => subject.trim().slice(0, MAX_SUBJECT_LENGTH))
      .filter((subject, index, subjects) => subject && subjects.indexOf(subject) === index)
      .slice(0, MAX_SUBJECTS)
    : [];
  const storedPeriodCount = Number(stored.settings?.periodCount);
  const tasks = Array.isArray(stored.tasks) ? stored.tasks : [];
  const pools = Array.isArray(stored.pools) ? stored.pools : [];
  pools.forEach((pool) => {
    pool.memo = typeof pool.memo === "string" ? pool.memo.slice(0, 2000) : "";
  });
  tasks.forEach((task) => {
    task.memo = typeof task.memo === "string" ? task.memo.slice(0, 2000) : "";
    task.carriedToDate = typeof task.carriedToDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(task.carriedToDate)
      ? task.carriedToDate
      : "";
  });
  pools.forEach((pool) => {
    if (pool.scope === "長期計画の提出日" && pool.deadline) {
      pool.scope = formatSubmissionDate(pool.deadline);
    }
  });
  tasks.forEach((task) => {
    if (task.scope !== "長期計画の提出日") return;
    const pool = pools.find((item) => item.id === task.poolId);
    if (pool?.deadline) task.scope = formatSubmissionDate(pool.deadline);
  });
  tasks.forEach((task) => {
    const seconds = Number(task.studySeconds);
    task.studySeconds = Number.isSafeInteger(seconds) && seconds > 0 ? seconds : 0;
    task.studyLogs = (Array.isArray(task.studyLogs) ? task.studyLogs : [])
      .filter((log) => log && typeof log.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(log.date)
        && Number.isSafeInteger(Number(log.seconds)) && Number(log.seconds) >= 0
        && Number.isSafeInteger(Number(log.amount)) && Number(log.amount) >= 0
        && (Number(log.seconds) > 0 || Number(log.amount) > 0))
      .map((log) => ({ date: log.date, seconds: Number(log.seconds), amount: Number(log.amount) }));
  });
  const storedTimer = stored.studyTimer;
  const studyTimer = storedTimer && typeof storedTimer.taskId === "string"
    && tasks.some((task) => task.id === storedTimer.taskId)
    ? {
      taskId: storedTimer.taskId,
      elapsedSeconds: Number.isSafeInteger(Number(storedTimer.elapsedSeconds)) && Number(storedTimer.elapsedSeconds) > 0
        ? Number(storedTimer.elapsedSeconds)
        : 0,
      startedAt: Number.isFinite(Number(storedTimer.startedAt)) && Number(storedTimer.startedAt) > 0
        ? Number(storedTimer.startedAt)
        : null,
      hasStarted: Boolean(storedTimer.hasStarted || storedTimer.startedAt || Number(storedTimer.elapsedSeconds) > 0),
    }
    : null;
  return {
    events,
    goals,
    quizzes: Array.isArray(stored.quizzes) ? stored.quizzes : [],
    pools,
    tasks,
    studyTimer,
    settings: {
      subjects: storedSubjects.length ? storedSubjects : [...DEFAULT_SUBJECTS],
      periodCount: Number.isSafeInteger(storedPeriodCount) && storedPeriodCount >= 1 && storedPeriodCount <= MAX_PERIOD_COUNT
        ? storedPeriodCount
        : DEFAULT_PERIOD_COUNT,
    },
  };
}
