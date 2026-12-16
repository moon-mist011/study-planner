import { formatSubmissionDate, getWeekStart, shiftDate } from "./date-utils.js?v=59";

export const MAX_SUBJECTS = 30;
export const MAX_SUBJECT_LENGTH = 40;
export const MAX_PERIOD_COUNT = 20;

export function getLapProgress(completed, lapSize) {
  const cumulative = Number.isFinite(Number(completed)) ? Math.max(0, Number(completed)) : 0;
  const size = Number.isSafeInteger(Number(lapSize)) && Number(lapSize) > 0 ? Number(lapSize) : 0;
  if (!size) return null;

  if (cumulative === 0) {
    return { lap: 1, lapCompleted: 0, lapSize: size, percent: 0, completed: 0 };
  }
  if (cumulative % size === 0) {
    const lap = cumulative / size;
    return { lap, lapCompleted: size, lapSize: size, percent: 100, completed: cumulative };
  }

  const lap = Math.floor(cumulative / size) + 1;
  const lapCompleted = cumulative % size;
  return {
    lap,
    lapCompleted,
    lapSize: size,
    percent: Math.round((lapCompleted / size) * 100),
    completed: cumulative,
  };
}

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
    settings: { subjects: [...DEFAULT_SUBJECTS], periodCount: DEFAULT_PERIOD_COUNT, tutorialCompleted: false },
  };
}

export function isSubmissionTask(task, { pools = [], quizzes = [], goals = [] }) {
  if (task.kind === "submission") return true;
  const pool = getLinkedTaskPool(task, pools);
  if (pool?.kind === "submission") return true;
  const quizId = task.quizId || pool?.sourceQuizId;
  if (quizzes.some((quiz) => quiz.id === quizId && quiz.kind === "submission")) return true;
  const goalId = task.sourceGoalId || pool?.sourceGoalId || pool?.goalId;
  return goals.some((goal) => goal.id === goalId && Boolean(goal.submissionDate));
}

export function isQuizTask(task, { pools = [], quizzes = [] }) {
  if (task.kind === "quiz") return true;
  const pool = getLinkedTaskPool(task, pools);
  if (pool?.kind === "quiz") return true;
  const quizId = task.quizId || pool?.sourceQuizId;
  return quizzes.some((quiz) => quiz.id === quizId && quiz.kind !== "submission");
}

function getLinkedTaskPool(task, pools) {
  return pools.find((item) => item.id === task.poolId)
    || pools.find((item) => (task.quizId && item.sourceQuizId === task.quizId)
      || (task.sourceGoalId && item.sourceGoalId === task.sourceGoalId));
}

export function getTaskScheduleDeadline(task, state) {
  const pool = getLinkedTaskPool(task, state.pools);
  const goal = state.goals.find((item) => item.id === (task.sourceGoalId || pool?.sourceGoalId || pool?.goalId));
  const quiz = state.quizzes.find((item) => item.id === (task.quizId || pool?.sourceQuizId));
  return pool?.deadline || goal?.submissionDate || quiz?.date || "";
}

export function shouldShowTaskInToday(task, state, today) {
  if (task.dailyTodo) {
    return !(task.dailyTodoCompletedDates || []).some((date) => date < today);
  }
  const deadline = getTaskScheduleDeadline(task, state);
  if (isSubmissionTask(task, state)) {
    return task.date <= today && !(task.submitted && deadline && deadline < today);
  }
  if (isQuizTask(task, state)) {
    if (deadline) return task.date <= today && deadline >= today;
    return task.date === today || (task.date < today && !task.completed && task.status !== "closed");
  }
  return task.date === today || (task.date < today && (
    !task.completed && task.status !== "closed"
  ));
}

export function isTaskCompletedOnDate(task, date) {
  if (!task.dailyTodo) return Boolean(task.completed);
  return (task.dailyTodoCompletedDates || []).includes(date)
    || (task.date === date && Boolean(task.completed));
}

function getLinkedTaskEvent(task, state) {
  const pool = getLinkedTaskPool(task, state.pools || []);
  const goalId = task.sourceGoalId || pool?.sourceGoalId || pool?.goalId;
  const goal = (state.goals || []).find((item) => item.id === goalId);
  const quizId = task.quizId || pool?.sourceQuizId;
  const quiz = (state.quizzes || []).find((item) => item.id === quizId);
  const eventId = goal?.eventId || quiz?.eventId || pool?.eventId || "";
  return (state.events || []).find((item) => item.id === eventId);
}

export function isTaskMinimumAchieved(task, amount) {
  const recorded = Number(amount);
  const minimum = Number(task.minimum || 0);
  return !task.dailyTodo
    && Number.isFinite(recorded)
    && Number.isFinite(minimum)
    && recorded > 0
    && recorded >= minimum;
}

export function didReachMinimum(task, beforeAmount, afterAmount) {
  return !isTaskMinimumAchieved(task, beforeAmount)
    && isTaskMinimumAchieved(task, afterAmount);
}

export function shouldShowTaskInPast(task, state, today) {
  if (task.dailyTodo) {
    return (task.dailyTodoCompletedDates || []).some((date) => date < today);
  }
  const deadline = getTaskScheduleDeadline(task, state);
  if (isSubmissionTask(task, state)) {
    return Boolean(task.submitted && deadline && deadline < today);
  }
  if (isQuizTask(task, state)) {
    return deadline ? deadline < today : (task.completed || task.status === "closed") && task.date !== today;
  }
  const event = getLinkedTaskEvent(task, state);
  if (event?.end && event.end >= today) return false;
  return (task.completed || task.status === "closed")
    && task.date !== today
    && (!isSubmissionTask(task, state) || Boolean(task.submitted));
}

// 小テストの予定カードは、タスク化や実施状況に関わらず日付が過ぎたら過去へ移す。
// 提出物（kind === "submission"、長期計画由来の sourceGoalId 付き含む）は対象外で、
// 期限切れ未提出でも予定一覧に残す。
export function isPastQuizSchedule(schedule, today) {
  return Boolean(schedule)
    && !schedule.sourceGoalId
    && schedule.kind !== "submission"
    && typeof schedule.date === "string"
    && /^\d{4}-\d{2}-\d{2}$/.test(schedule.date)
    && schedule.date < today;
}

// 提出済みタスクが紐づく提出物の予定カードは、予定一覧から外して過去へ移す。
// 未提出（期限切れ含む）は予定一覧に残す。長期計画由来（sourceGoalId 付き）も同じ。
export function isSubmittedSchedule(schedule, tasks = [], pools = []) {
  if (!schedule || schedule.kind !== "submission") return false;
  const poolIds = new Set(pools
    .filter((pool) => schedule.sourceGoalId
      ? pool.sourceGoalId === schedule.sourceGoalId
      : pool.sourceQuizId === schedule.id)
    .map((pool) => pool.id));
  return tasks.some((task) => task.submitted
    && (schedule.sourceGoalId
      ? task.sourceGoalId === schedule.sourceGoalId || poolIds.has(task.poolId)
      : task.quizId === schedule.id || poolIds.has(task.poolId)));
}

const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

// 提出物の期限切れ段階。提出日を過ぎたら "submission"（通常の薄青）、
// 提出日と期限日が異なり期限日だけ過ぎている間は "deadline"（さらに薄い青）。
// 完了済みでも未提出なら対象。提出済み・期限日前は "none"。
export function getScheduleOverdueStage(schedule, tasks = [], pools = [], today) {
  if (!schedule || schedule.kind !== "submission") return "none";
  if (typeof schedule.date !== "string" || !DATE_KEY_PATTERN.test(schedule.date)) return "none";
  if (isSubmittedSchedule(schedule, tasks, pools)) return "none";
  if (schedule.date < today) return "submission";
  const deadline = schedule.deadline;
  if (typeof deadline === "string" && DATE_KEY_PATTERN.test(deadline)
    && deadline !== schedule.date && deadline < today) return "deadline";
  return "none";
}

export function isOverdueUnsubmittedSchedule(schedule, tasks = [], pools = [], today) {
  return getScheduleOverdueStage(schedule, tasks, pools, today) === "submission";
}

export function getTaskOverdueStage(task, state, today) {
  if (!isSubmissionTask(task, state) || task.submitted) return "none";
  const pool = getLinkedTaskPool(task, state.pools || []);
  const goal = (state.goals || []).find((item) => item.id === (task.sourceGoalId || pool?.sourceGoalId || pool?.goalId));
  const submissionDate = goal?.submissionDate || getTaskScheduleDeadline(task, state);
  if (typeof submissionDate !== "string" || !DATE_KEY_PATTERN.test(submissionDate)) return "none";
  if (submissionDate < today) return "submission";
  const deadline = goal?.deadline;
  if (typeof deadline === "string" && DATE_KEY_PATTERN.test(deadline)
    && deadline !== submissionDate && deadline < today) return "deadline";
  return "none";
}

export function isOverdueUnsubmittedSubmission(task, state, today) {
  return getTaskOverdueStage(task, state, today) === "submission";
}

// 長期計画カード自体の期限切れ段階。予定カード・タスクと同じ2段階判定を使う。
// 提出日が無く期限日だけある場合は、その期限日を単独の日付として扱う。
export function getGoalOverdueStage(goal, tasks = [], pools = [], today) {
  if (!goal) return "none";
  if (goal.submissionDate) {
    return getScheduleOverdueStage({
      sourceGoalId: goal.id,
      kind: "submission",
      date: goal.submissionDate,
      deadline: goal.deadline || "",
    }, tasks, pools, today);
  }
  if (typeof goal.deadline === "string" && DATE_KEY_PATTERN.test(goal.deadline)
    && goal.deadline < today
    && !isSubmittedSchedule({ sourceGoalId: goal.id, kind: "submission" }, tasks, pools)) {
    return "submission";
  }
  return "none";
}

// プールが未完了で残っているか。目標量に未達、または未完了タスクが残っていれば未完了。
export function isPoolIncomplete(pool, tasks = []) {
  if (!pool) return false;
  const target = Number(pool.target || 0);
  const completed = Number(pool.completed || 0);
  if (target > completed) return true;
  return tasks.some((task) => task.poolId === pool.id
    && !task.completed && task.status !== "closed");
}

// プールの表示先。今週・来週以降（および今週中に終了したもの）は週間プール、
// 前週の未完了プールは週間プール最上部（青）、それ以外（前週の完了プールと
// 前々週以前）は過去セクションへ。週は日曜始まり（getWeekStart）。
export function getPoolDisplayPlacement(pool, tasks = [], today) {
  if (!pool?.end || typeof pool.end !== "string" || !DATE_KEY_PATTERN.test(pool.end)) return "current";
  const thisWeekStart = getWeekStart(today);
  if (pool.end >= thisWeekStart) return "current";
  const previousWeekStart = shiftDate(thisWeekStart, -7);
  if (pool.end >= previousWeekStart && isPoolIncomplete(pool, tasks)) return "previous-incomplete";
  return "past";
}

// 週間プールの繰り越し。新しいプールを作って旧プールを終了扱いで残すのではなく、
// プール自体の期間を今週へ移す。id・目標量・完了量・メモ以外のフィールドはそのまま
// なので、紐づくタスク（poolId）と進捗、長期計画への集計がそのまま引き継がれ、
// 終了扱いの旧プールが過去セクションに残らない。
// 進捗表示は「完了量 / 元の目標量」のまま（残り量を新しい目標量にはしない）。
// 既に今週のプールなら期間は変えず、メモの更新だけを行う。
// 繰り越せない場合（終了扱い・残り量ゼロ）は何も変えずに false を返す。
export function carryPoolOver(pool, today, memo) {
  if (!pool || pool.status !== "active") return false;
  const remaining = Math.max(0, Number(pool.target || 0) - Number(pool.completed || 0));
  if (!remaining) return false;
  const nextStart = getWeekStart(today);
  pool.start = nextStart;
  pool.end = shiftDate(nextStart, 6);
  pool.status = "active";
  if (typeof memo === "string") pool.memo = memo;
  return true;
}

// 旧方式の繰り越しで残った終了扱い（closed）プールの手動統合。
// 旧→新のリンクが保存されていないため統合先は推測せず、ユーザーが候補から選ぶ。
// 候補は同じ長期計画（goalId）に属する他のプール。goalId が無いプール
// （予定由来など）は sourceGoalId / sourceQuizId の一致で候補を出す。
// 並びは終了扱いでないものを先に、その中では期間が新しい順。
function poolsShareMergeSource(pool, other) {
  if (pool.goalId && other.goalId) return pool.goalId === other.goalId;
  if (pool.sourceGoalId && other.sourceGoalId) return pool.sourceGoalId === other.sourceGoalId;
  if (pool.sourceQuizId && other.sourceQuizId) return pool.sourceQuizId === other.sourceQuizId;
  return false;
}

export function listClosedPoolMergeCandidates(pools, closedPool) {
  if (!closedPool || closedPool.status !== "closed") return [];
  return (Array.isArray(pools) ? pools : [])
    .filter((pool) => pool.id !== closedPool.id && poolsShareMergeSource(closedPool, pool))
    .sort((a, b) => {
      const closedOrder = Number(a.status === "closed") - Number(b.status === "closed");
      if (closedOrder) return closedOrder;
      return (b.end || "").localeCompare(a.end || "")
        || (b.start || "").localeCompare(a.start || "");
    });
}

// 終了扱いプールを統合先へ統合して削除する。
// - 紐づくタスクの poolId を統合先へ付け替える（タスク・実績・日別ログは消さない）。
// - 統合先の目標量に旧プールの完了量を加算する。旧方式では新プールの目標量が
//   旧プールの残り量だったため、統合後の目標量は元の目標量に戻る
//   （旧: 目標10・完了4・残り6、新: 目標6 → 統合後: 目標10）。
// - 統合先の完了量フィールドにも旧プールの完了量を加算して整合させる。
//   完了量は syncTaskProgress がタスクの actual 合計から再計算する前提で、
//   付け替え後はその再計算結果と一致する。
// - poolId の無いタスクで旧プールへ集計されていたもの（sourceGoalId /
//   sourceQuizId 一致）は、統合先が同じ集計キーを持たない場合に限り
//   poolId を付けて付け替え、実績が長期計画の完了量から消えないようにする。
// 統合先が未選択・存在しない・自分自身・別の長期計画の場合は何も変えず false。
// 統合先が終了扱いでも統合できる（候補では後ろに並ぶ）。その場合は統合先を
// さらに別のプールへ統合して片付けられる。二重実行は旧プールが既に無いため false。
export function mergeClosedPool(state, closedPoolId, targetPoolId) {
  const pools = Array.isArray(state?.pools) ? state.pools : [];
  const tasks = Array.isArray(state?.tasks) ? state.tasks : [];
  const closedPool = pools.find((pool) => pool.id === closedPoolId);
  const targetPool = pools.find((pool) => pool.id === targetPoolId);
  if (!closedPool || closedPool.status !== "closed") return false;
  if (!targetPool || targetPool.id === closedPool.id) return false;
  if (!poolsShareMergeSource(closedPool, targetPool)) return false;

  const closedCompleted = Math.max(0, Number(closedPool.completed || 0));
  tasks.forEach((task) => {
    if (task.poolId === closedPool.id) {
      task.poolId = targetPool.id;
    } else if (!task.poolId && (
      (closedPool.sourceGoalId && task.sourceGoalId === closedPool.sourceGoalId
        && targetPool.sourceGoalId !== closedPool.sourceGoalId)
      || (closedPool.sourceQuizId && task.quizId === closedPool.sourceQuizId
        && targetPool.sourceQuizId !== closedPool.sourceQuizId)
    )) {
      task.poolId = targetPool.id;
    }
  });
  targetPool.target = Math.max(0, Number(targetPool.target || 0)) + closedCompleted;
  targetPool.completed = Math.max(0, Number(targetPool.completed || 0)) + closedCompleted;
  state.pools = pools.filter((pool) => pool.id !== closedPool.id);
  return true;
}

// 統合せずに削除してよいのは、紐づくタスクが無く完了量も0の終了扱いプールだけ。
// タスクや完了量があるプールを単に消すと、実績が長期計画の完了量から消えるため
// 統合先の選択を必須にする（mergeClosedPool を使う）。
export function canDeleteClosedPool(state, closedPoolId) {
  const pools = Array.isArray(state?.pools) ? state.pools : [];
  const tasks = Array.isArray(state?.tasks) ? state.tasks : [];
  const closedPool = pools.find((pool) => pool.id === closedPoolId);
  if (!closedPool || closedPool.status !== "closed") return false;
  if (Number(closedPool.completed || 0) !== 0) return false;
  return !tasks.some((task) => task.poolId === closedPool.id);
}

export function deleteClosedPool(state, closedPoolId) {
  if (!canDeleteClosedPool(state, closedPoolId)) return false;
  state.pools = state.pools.filter((pool) => pool.id !== closedPoolId);
  return true;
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

// 旧方式（actualのみ）で記録された量を日別ログへ実体化し、actualをログ合計に揃える。
// クラウド読み込みでは normalizeState の後に hydrateStudyRecords が studyLogs を
// 上書きするため、hydrate後にもう一度呼ぶ必要がある（呼ばないと差分が消える）。
export function materializeLegacyStudyAmounts(tasks) {
  let changed = false;
  (Array.isArray(tasks) ? tasks : []).forEach((task) => {
    if (!task || task.dailyTodo) return;
    if (!Array.isArray(task.studyLogs)) task.studyLogs = [];
    const loggedAmount = task.studyLogs.reduce((total, log) => total + Number(log.amount || 0), 0);
    const storedActual = Number(task.actual);
    const legacyAmount = Number.isSafeInteger(storedActual) && storedActual >= loggedAmount
      ? storedActual - loggedAmount
      : 0;
    if (legacyAmount > 0) {
      task.studyLogs.push({ date: task.date, seconds: 0, amount: legacyAmount });
      changed = true;
    }
    const recalculatedActual = task.studyLogs.reduce((total, log) => total + Number(log.amount || 0), 0);
    if (task.actual !== recalculatedActual) {
      task.actual = recalculatedActual;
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
    event.start = typeof event.start === "string" && /^\d{4}-\d{2}-\d{2}$/.test(event.start) ? event.start : "";
    event.end = typeof event.end === "string" && /^\d{4}-\d{2}-\d{2}$/.test(event.end) ? event.end : event.start;
  });
  goals.forEach((goal) => {
    goal.memo = typeof goal.memo === "string" ? goal.memo.slice(0, 2000) : "";
    const total = Number(goal.total);
    const laps = Number(goal.laps);
    const completed = Number(goal.completed);
    goal.total = Number.isSafeInteger(total) && total > 0 ? total : 0;
    goal.laps = Number.isSafeInteger(laps) && laps > 0 ? laps : 1;
    goal.completed = Number.isSafeInteger(completed) && completed >= 0 ? completed : 0;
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
  const quizzes = Array.isArray(stored.quizzes) ? stored.quizzes : [];
  pools.forEach((pool) => {
    pool.memo = typeof pool.memo === "string" ? pool.memo.slice(0, 2000) : "";
    const target = Number(pool.target);
    const completed = Number(pool.completed);
    pool.target = Number.isSafeInteger(target) && target > 0 ? target : 0;
    pool.completed = Number.isSafeInteger(completed) && completed >= 0 ? completed : 0;
    pool.start = typeof pool.start === "string" && /^\d{4}-\d{2}-\d{2}$/.test(pool.start) ? pool.start : "";
    pool.end = typeof pool.end === "string" && /^\d{4}-\d{2}-\d{2}$/.test(pool.end) ? pool.end : pool.start;
    pool.status = pool.status === "closed" ? "closed" : "active";
  });
  quizzes.forEach((quiz) => {
    quiz.date = typeof quiz.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(quiz.date) ? quiz.date : "";
    const period = Number(quiz.period);
    quiz.period = Number.isSafeInteger(period) && period >= 1 ? period : null;
  });
  pools.forEach((pool) => {
    const goal = goals.find((item) => item.id === (pool.sourceGoalId || pool.goalId));
    const quiz = quizzes.find((item) => item.id === pool.sourceQuizId);
    if (pool.kind !== "submission") {
      if (quiz?.kind === "submission" || goal?.submissionDate) pool.kind = "submission";
      else if (quiz) pool.kind = "quiz";
    }
  });
  tasks.forEach((task) => {
    task.memo = typeof task.memo === "string" ? task.memo.slice(0, 2000) : "";
    const total = Number(task.total);
    task.total = Number.isSafeInteger(total) && total > 0 ? total : 0;
    const minimum = Number(task.minimum);
    task.minimum = Number.isSafeInteger(minimum) && minimum >= 1 ? minimum : 0;
    const actual = Number(task.actual);
    task.actual = Number.isSafeInteger(actual) && actual >= 0 ? actual : 0;
    task.dailyTodo = task.dailyTodo === true;
    task.dailyTodoCompletedDates = Array.isArray(task.dailyTodoCompletedDates)
      ? task.dailyTodoCompletedDates.filter((date) => typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date))
      : [];
    task.carriedToDate = typeof task.carriedToDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(task.carriedToDate)
      ? task.carriedToDate
      : "";
    task.submitted = Boolean(task.submitted);
    if (isSubmissionTask(task, { pools, quizzes, goals })) task.kind = "submission";
    else if (isQuizTask(task, { pools, quizzes })) task.kind = "quiz";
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
    if (task.dailyTodo && (!Number.isSafeInteger(Number(task.actual)) || Number(task.actual) < 0)) {
      task.actual = task.studyLogs.reduce((total, log) => total + Number(log.amount || 0), 0);
    }
  });
  materializeLegacyStudyAmounts(tasks);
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
    quizzes,
    pools,
    tasks,
    studyTimer,
    settings: {
      subjects: storedSubjects.length ? storedSubjects : [...DEFAULT_SUBJECTS],
      periodCount: Number.isSafeInteger(storedPeriodCount) && storedPeriodCount >= 1 && storedPeriodCount <= MAX_PERIOD_COUNT
        ? storedPeriodCount
        : DEFAULT_PERIOD_COUNT,
      // チュートリアルを見たかどうか。複数端末で共有するため状態データに保存する。
      tutorialCompleted: stored.settings?.tutorialCompleted === true,
    },
  };
}

export function restoreBackup(backup, createId) {
  const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
  const isDateKey = (value) => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
  const invalidBackup = () => new Error("対応していない形式のバックアップです。");
  const requiredCollections = ["events", "goals", "quizzes", "pools", "tasks"];
  const state = backup?.state;
  if (!isRecord(backup) || backup.format !== "study-planner-backup" || backup.version !== 1
    || typeof backup.exportedAt !== "string"
    || !Number.isFinite(Date.parse(backup.exportedAt))
    || !isRecord(state)
    || !requiredCollections.every((key) => Array.isArray(state[key])
      && state[key].every((item) => isRecord(item)
        && typeof item.id === "string" && item.id.trim()
        && typeof item.title === "string" && item.title.trim()
        && (item.memo === undefined || typeof item.memo === "string")))
    || !requiredCollections.every((key) => new Set(state[key].map((item) => item.id)).size === state[key].length)
    || !isRecord(state.settings)
    || !Array.isArray(state.settings.subjects)
    || state.settings.subjects.length < 1
    || state.settings.subjects.length > MAX_SUBJECTS
    || state.settings.subjects.some((subject) => typeof subject !== "string"
      || !subject.trim() || subject.length > MAX_SUBJECT_LENGTH)
    || new Set(state.settings.subjects).size !== state.settings.subjects.length
    || !Number.isSafeInteger(state.settings.periodCount)
    || state.settings.periodCount < 1
    || state.settings.periodCount > MAX_PERIOD_COUNT
    || (state.settings.tutorialCompleted !== undefined
      && typeof state.settings.tutorialCompleted !== "boolean")
    || (state.studyTimer !== null && (!isRecord(state.studyTimer)
      || typeof state.studyTimer.taskId !== "string"
      || !state.tasks.some((task) => task.id === state.studyTimer.taskId)
      || !Number.isSafeInteger(state.studyTimer.elapsedSeconds)
      || state.studyTimer.elapsedSeconds < 0
      || (state.studyTimer.startedAt !== null
        && (!Number.isFinite(state.studyTimer.startedAt) || state.studyTimer.startedAt <= 0))
      || typeof state.studyTimer.hasStarted !== "boolean"))
    || state.tasks.some((task) => (task.studyLogs !== undefined
      && (!Array.isArray(task.studyLogs) || task.studyLogs.some((log) => !isRecord(log)
        || !isDateKey(log.date)
        || !Number.isSafeInteger(log.seconds) || log.seconds < 0
        || !Number.isSafeInteger(log.amount) || log.amount < 0
        || (log.seconds === 0 && log.amount === 0))))
      || (task.studySeconds !== undefined
        && (!Number.isSafeInteger(task.studySeconds) || task.studySeconds < 0))
      || (task.dailyTodoCompletedDates !== undefined
        && (!Array.isArray(task.dailyTodoCompletedDates)
          || task.dailyTodoCompletedDates.some((date) => !isDateKey(date))))
      || (task.dailyTodo !== undefined && typeof task.dailyTodo !== "boolean")
      || (task.submitted !== undefined && typeof task.submitted !== "boolean"))) {
    throw invalidBackup();
  }
  return normalizeState(state, createId);
}

export function mergeGuestState(accountState, guestState, createId) {
  const mergeById = (accountItems, guestItems) => {
    const items = new Map(accountItems.map((item) => [item.id, item]));
    guestItems.forEach((item) => items.set(item.id, item));
    return [...items.values()];
  };
  return normalizeState({
    ...accountState,
    events: mergeById(accountState.events, guestState.events),
    goals: mergeById(accountState.goals, guestState.goals),
    quizzes: mergeById(accountState.quizzes, guestState.quizzes),
    pools: mergeById(accountState.pools, guestState.pools),
    tasks: mergeById(accountState.tasks, guestState.tasks),
    studyTimer: guestState.studyTimer || accountState.studyTimer,
    settings: {
      ...guestState.settings,
      tutorialCompleted: Boolean(
        guestState.settings?.tutorialCompleted || accountState.settings?.tutorialCompleted,
      ),
    },
  }, createId);
}
