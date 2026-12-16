// チュートリアル（ガイドツアー＋ヘルプ）の判定と素材。
// 表示まわりは app.js が担当し、ここには純粋な判定と共有テキストだけを置く。

export const TUTORIAL_STEPS = [
  {
    id: "philosophy",
    title: "大きい目標を、今日やる分まで落とす",
    body: "Study Planner は「イベント → 長期計画 → 週間プール → 今日のToDo」の順に計画を細かくしていきます。試験などのイベントに対して教材ごとの長期計画を立て、今週進める分を週間プールへ切り出し、その中から今日やる分だけを今日のToDoに選びます。日ごとの予定を先に全部決めるのではなく、その日の調子に合わせて選べるのがこのアプリの考え方です。",
    target: "#events-long-term",
    action: null,
    actionLabel: "",
  },
  {
    id: "event",
    title: "まずイベントを登録する",
    body: "期末テストや模擬試験など、目標になる出来事を登録します。イベント名は自由に入力できます（例：期末テスト）。開始日と終了日は後から変更もできます。",
    target: "#events-long-term",
    action: "event",
    actionLabel: "イベントを登録する",
  },
  {
    id: "goal",
    title: "長期計画を追加する",
    body: "イベントの中に、教材や目標ごとの長期計画を追加します。教材名は自由に入力できます（例：英単語帳）。1周あたりの量と目標周回数を決めると、全体量に対する進捗が自動で集計されます。期限日と提出日が別にある課題は、両方を設定できます。",
    target: "#events-long-term",
    action: "goal",
    actionLabel: "長期計画を追加する",
  },
  {
    id: "pool-task",
    title: "週間プールから今日のToDoへ",
    body: "長期計画から「今週進める量」を週間プールへ切り出します。そのプールから今日取り組むものを選び、今日やる最低量を設定して今日のToDoへ追加します。最低量は「ここまでやれば今日はOK」という下限です。",
    target: "#weekly-pools",
    action: "pool-task",
    actionLabel: "今日のToDoへ追加する",
  },
  {
    id: "record",
    title: "実績を記録する",
    body: "勉強したら今日のToDoの「実績を記録」から、できた量と勉強時間を記録します。最低量に到達したときは、完了扱いにするかどうかを選べます。最低量を超えて続けても構いませんし、記録は後から修正もできます。進捗は週間プールと長期計画へ自動で連動します。",
    target: "#today-tasks",
    action: "record",
    actionLabel: "実績を記録してみる",
  },
  {
    id: "quiz",
    title: "小テスト・提出物と色の意味",
    body: "小テストや提出物は予定として登録すると、週間プールと今日のToDoが自動で用意されます。期限切れのカードは薄青色になり、期限日だけ過ぎた場合はさらに薄い青、提出日も過ぎると通常の薄青になります。完了したカードは灰青色です。提出物は完了しても「提出済みにする」までは今日のToDoに残ります。",
    target: "#quiz-schedule",
    action: "quiz",
    actionLabel: "小テスト・提出物を登録する",
  },
  {
    id: "past",
    title: "過去と繰り越し",
    body: "日付の過ぎた小テストや提出済みの提出物、終わったプールは自動で過去セクションへ移ります。前週の未完了プールは週間プールの一番上に薄青で残るので、「残りを繰り越す」で期間を今週へ移して続けられます。進捗や関連するToDoはそのまま引き継がれます。詳しい説明はいつでもメニューの「使い方」から見返せます。",
    target: "#past-tasks",
    action: null,
    actionLabel: "",
  },
];

export const TUTORIAL_COLOR_LEGEND = [
  {
    className: "legend-deadline-overdue",
    label: "さらに薄い青",
    description: "期限日は過ぎたが、提出日はまだの提出物・長期計画",
  },
  {
    className: "legend-submission-overdue",
    label: "薄青",
    description: "提出日を過ぎて未提出のもの、前週の未完了プール、過去日付の未完了タスク",
  },
  {
    className: "legend-done",
    label: "灰青",
    description: "完了したタスク",
  },
  {
    className: "legend-normal",
    label: "白",
    description: "通常のカード",
  },
];

export const TUTORIAL_FAQS = [
  {
    question: "提出物が完了しても今日のToDoから消えないのはなぜですか？",
    answer: "完了は「課題が終わった」こと、提出済みは「実際に提出した」ことを表すため、別々に管理しています。期限切れ未提出の提出物は、完了済みでも薄青で今日のToDoと予定一覧に残ります。提出したら「提出済みにする」を押してください。過去セクションへ移ります。",
  },
  {
    question: "週間プールの繰り越しでは何が起きますか？",
    answer: "プールの期間が今週へ移るだけで、目標量・完了量・関連するToDoはそのまま引き継がれます。古いプールが別に残ることはありません。前週の未完了プールは週間プールの一番上に薄青で表示されるので、そこから繰り越せます。",
  },
  {
    question: "過去セクションには何が入りますか？",
    answer: "日付の過ぎた小テスト、提出済みの提出物、完了した日々のToDo、終わったイベント、前週の完了プールと前々週以前のプールが自動で移ります。ホームを今の計画だけに保つための場所です。",
  },
  {
    question: "最低量に届かなかった日はどうなりますか？",
    answer: "記録した量はそのまま残り、タスクは未完了のまま翌日も表示されます。最低量は完了の条件であって、届かなかった記録が消えることはありません。",
  },
  {
    question: "ツアーをもう一度見たいです。",
    answer: "このヘルプの下にある「ツアーをもう一度見る」ボタンからいつでも再実行できます。再実行しても既存のデータが消えることはありません。",
  },
];

// ツアーを誘うべきか。ツアー済み、または既にデータがある既存ユーザーには出さない。
export function shouldOfferTutorial(state) {
  if (!state || typeof state !== "object") return false;
  if (state.settings?.tutorialCompleted === true) return false;
  const collections = ["events", "goals", "quizzes", "pools", "tasks"];
  return collections.every((key) => !Array.isArray(state[key]) || state[key].length === 0);
}

// 実操作ステップの完了判定に使うスナップショット。
export function tutorialSnapshot(state) {
  const tasks = Array.isArray(state?.tasks) ? state.tasks : [];
  return {
    events: state?.events?.length || 0,
    goals: state?.goals?.length || 0,
    quizzes: state?.quizzes?.length || 0,
    pools: state?.pools?.length || 0,
    tasks: tasks.length,
    recordedAmount: tasks.reduce((total, task) => total + Number(task.actual || 0), 0),
    completedTasks: tasks.filter((task) => task.completed).length,
  };
}

// アクション種別ごとに、操作前スナップショットから進展があったかを見る。
export function tutorialActionCompleted(action, before, after) {
  if (!before || !after) return false;
  switch (action) {
    case "event":
      return after.events > before.events;
    case "goal":
      return after.goals > before.goals;
    case "pool":
      return after.pools > before.pools;
    case "pool-task":
      return after.tasks > before.tasks;
    case "record":
      return after.recordedAmount > before.recordedAmount
        || after.completedTasks > before.completedTasks;
    case "quiz":
      return after.quizzes > before.quizzes;
    default:
      return false;
  }
}

// ハイライト対象の選択。実操作ステップでは操作すべきボタン自体を優先し、
// ボタンが見つからない場合はセクション表示にフォールバックする。
// 説明のみのステップはセクションを対象にする。
export function chooseTutorialHighlightTarget(step, { actionButton = null, section = null } = {}) {
  if (step?.action && actionButton) return { element: actionButton, kind: "button" };
  if (section) return { element: section, kind: "section" };
  return { element: null, kind: "none" };
}

// ツアー中に作ったものを特定するためのID一覧。
// ツアー開始時点のIDを控えておき、差分で「ツアー中に作ったもの」を知る。
const TUTORIAL_ENTITY_COLLECTIONS = ["events", "goals", "quizzes", "pools", "tasks"];

export function tutorialEntityIds(state) {
  const ids = {};
  TUTORIAL_ENTITY_COLLECTIONS.forEach((key) => {
    ids[key] = (Array.isArray(state?.[key]) ? state[key] : [])
      .map((item) => item?.id)
      .filter((id) => typeof id === "string" && id);
  });
  return ids;
}

export function tutorialCreatedIds(baselineIds, state) {
  const current = tutorialEntityIds(state);
  const created = {};
  TUTORIAL_ENTITY_COLLECTIONS.forEach((key) => {
    const before = new Set(baselineIds?.[key] || []);
    created[key] = current[key].filter((id) => !before.has(id));
  });
  return created;
}

// 実操作ステップのボタン対象候補を優先順に返す。
// 優先順位は「ツアー中に作ったもの（最後に作ったもの優先）」→
// 「既存のもののうち最も新しいもの」。候補が無ければ空配列を返し、
// 呼び出し側でセクション表示にフォールバックする。
// エンティティには作成日時が無くIDもランダムなため、「新しいもの」は
// 作成時に末尾へ追加される配列の並び順（末尾側ほど新しい）で判定する。
export function chooseTutorialActionTargets(action, createdIds, state, today) {
  if (!state) return [];
  const created = createdIds || {};
  const pools = Array.isArray(state.pools) ? state.pools : [];
  const tasks = Array.isArray(state.tasks) ? state.tasks : [];
  // 末尾側（新しい順）に、ツアー中に作ったものを先に並べる。
  const prioritized = (key, items, eligible = () => true) => {
    const createdSet = new Set(created[key] || []);
    const reversed = [...(Array.isArray(items) ? items : [])].reverse()
      .filter((item) => item?.id && eligible(item));
    return [
      ...reversed.filter((item) => createdSet.has(item.id))
        .map((item) => ({ id: item.id, source: "created" })),
      ...reversed.filter((item) => !createdSet.has(item.id))
        .map((item) => ({ id: item.id, source: "existing" })),
    ];
  };
  const withKind = (kind, candidates) => candidates.map((item) => ({ kind, ...item }));
  switch (action) {
    case "goal":
      return withKind("event", prioritized("events", state.events));
    case "pool-task": {
      const eligiblePools = prioritized("pools", pools, (pool) => pool.status === "active"
        && !tasks.some((task) => task.date === today
          && (task.poolId === pool.id
            || (pool.sourceQuizId && task.quizId === pool.sourceQuizId))));
      // 週間プールに追加できる長期計画は、アクティブなプールが無いものだけ。
      const eligibleGoals = prioritized("goals", state.goals, (goal) => !pools.some(
        (pool) => pool.goalId === goal.id && pool.status === "active",
      ));
      // ツアー中に作ったものを既存より優先し、その中ではプールを長期計画より先に案内する。
      return [
        ...withKind("pool", eligiblePools.filter((item) => item.source === "created")),
        ...withKind("goal", eligibleGoals.filter((item) => item.source === "created")),
        ...withKind("pool", eligiblePools.filter((item) => item.source === "existing")),
        ...withKind("goal", eligibleGoals.filter((item) => item.source === "existing")),
      ];
    }
    case "record":
      return withKind("task", prioritized("tasks", tasks, (task) => !task.dailyTodo
        && task.date === today && task.status !== "closed"));
    default:
      return [];
  }
}

// 実操作ステップで優先すべき「ツアー中に作ったもの」のボタン対象を選ぶ。
// 戻り値は { kind: "event" | "goal" | "pool" | "task", id } か、
// 特定できなければ null。
export function chooseTutorialCreatedTarget(action, createdIds, state, today) {
  if (!createdIds) return null;
  const target = chooseTutorialActionTargets(action, createdIds, state, today)
    .find((item) => item.source === "created");
  return target ? { kind: target.kind, id: target.id } : null;
}
