// チュートリアル（ガイドツアー＋ヘルプ）の判定と素材。
// 表示まわりは app.js が担当し、ここには純粋な判定と共有テキストだけを置く。

export const TUTORIAL_STEPS = [
  {
    id: "philosophy",
    title: "大きい目標を、今日やる分まで落とす",
    body: "Study Planner は「イベント → 長期計画 → 週間プール → 今日のToDo」の順に計画を細かくしていきます。試験などのイベントに対して教材ごとの長期計画を立て、その全体量から今週進める分を週間プールへ切り出し、さらにその中から今日やる分だけを今日のToDoに選びます。長期計画から直接今日の分を決めるのではなく、週間プールを挟むことで「今週の目標」と「今日の分」を分けて考えられます。日ごとの予定を先に全部決めるのではなく、その日の調子に合わせて選べるのがこのアプリの考え方です。",
    target: "#events-long-term",
    action: null,
    actionLabel: "",
  },
  {
    id: "event",
    title: "まずイベントを登録する",
    body: "期末テストや模擬試験など、目標になる出来事を登録します。イベント名は自由に入力できます（例：期末テスト）。開始日と終了日は後から変更もできます。イベントは、カードの「Googleカレンダーに追加」や保存時の「保存してカレンダーに追加」からGoogleカレンダーにも登録できます（登録するかどうかは自由です）。",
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
    id: "pool",
    title: "週間プールを作成する",
    body: "長期計画の全体量から、「今週進める量」を週間プールへ切り出します。長期計画カードのプール作成ボタンから、今週の目標量を決めてください。週間プールを作ることで、長期計画が「今週の分」として具体化されます。週が変わったら、新しい週間プールを作り直します。",
    target: "#events-long-term",
    action: "pool",
    actionLabel: "週間プールを作成する",
  },
  {
    id: "pool-task",
    title: "週間プールから今日のToDoへ",
    body: "作成した週間プールから、今日取り組むものを選びます。今日やる最低量を設定して今日のToDoへ追加してください。最低量は「ここまでやれば今日はOK」という下限です。今日の分は、その日の調子に合わせて毎日選び直せます。",
    target: "#weekly-pools",
    action: "pool-task",
    actionLabel: "今日のToDoへ追加する",
  },
  {
    id: "record",
    title: "「記録」から勉強を記録する",
    body: "勉強の記録は、メニューの「記録」からするのが基本です。「記録」を開いて今日取り組むタスクを選び、「記録開始」で勉強時間を計測します。計測中はツアーを隠すので、そのまま勉強に集中してください。終わったら「終了」を押して、できた量と計測時間を保存すると、ツアーは次の小テスト・提出物の説明から再開します。今は勉強しない場合は「今は勉強しない」を押してください。最低量に到達したときは、完了扱いにするかどうかを選べます。進捗は週間プールと長期計画へ自動で連動します。なお、今日のToDoカードの「実績を記録」から後付けで記録することもできます。",
    target: ".bottom-nav",
    action: "record",
    actionLabel: "「記録」を開く",
  },
  {
    id: "quiz",
    title: "小テスト・提出物と色の意味",
    body: "小テストや提出物は予定として登録すると、週間プールと今日のToDoが自動で用意されます。期限切れのカードは薄青色になり、期限日だけ過ぎた場合はさらに薄い青、提出日も過ぎると通常の薄青になります。完了したカードは灰青色です。提出物は完了しても「提出済みにする」までは今日のToDoに残ります。登録した小テスト・提出物は、予定カードの「Googleカレンダーに追加」や保存時の「保存してカレンダーに追加」からGoogleカレンダーにも登録できます（登録するかどうかは自由です）。",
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

// 記録ステップの段階ごとの案内文。ホームでは「記録」ボタン、
// 記録ビューではタスク選択→計測開始まで誘導する。計測開始後は
// 勉強の邪魔にならないよう、吹き出しもハイライトも出さずに待機する。
export const TUTORIAL_RECORD_PHASES = {
  menu: {
    body: null, // ステップ本文（TUTORIAL_STEPS の record.body）をそのまま使う。
    actionLabel: "「記録」を開く",
    waiting: false,
  },
  select: {
    body: "今日取り組むタスクを選んでください。光っているタスクがおすすめです。選ぶと記録画面に移ります。今は勉強しない場合は「今は勉強しない」を押すと、小テスト・提出物の説明からツアーを再開します。",
    actionLabel: "",
    waiting: false,
  },
  session: {
    body: "「記録開始」を押すと勉強時間の計測が始まり、ツアーは一旦隠れます。勉強が終わったら「終了」を押して、できた量と計測時間を保存してください。保存すると小テスト・提出物の説明からツアーを再開します。今は勉強しない場合は「今は勉強しない」を押してください。",
    actionLabel: "",
    waiting: false,
  },
  measuring: {
    body: null,
    actionLabel: "",
    waiting: true,
  },
  paused: {
    body: null,
    actionLabel: "",
    waiting: true,
  },
};

// 記録ステップの現在段階を、表示状態から判定する。
// 計測中は記録ビューを離れていても待機状態を保つ。
export function tutorialRecordPhase({
  inRecordingView = false,
  showingTaskSelect = false,
  timerStarted = false,
  timerHasStarted = false,
} = {}) {
  if (timerStarted) return "measuring";
  if (!inRecordingView) return "menu";
  if (showingTaskSelect) return "select";
  if (timerHasStarted) return "paused";
  return "session";
}

// 計測中・一時停止中はツアーを非表示にして待機する。
export function isTutorialRecordWaitingPhase(phase) {
  return Boolean(TUTORIAL_RECORD_PHASES[phase]?.waiting);
}

// 記録ステップでハイライトする対象の種別。待機中は対象なし（null）。
export function tutorialRecordHighlightKind(phase) {
  switch (phase) {
    case "menu":
      return "menu";
    case "select":
      return "task";
    case "session":
      return "start";
    default:
      return null;
  }
}

// 記録ステップの結果に応じて、ツアーを再開するステップ位置を返す。
// 保存できた場合と「今は勉強しない」でスキップした場合は
// 小テスト・提出物ステップから再開し、破棄・未保存の場合は
// 記録ステップに留まって再試行やスキップを選べるようにする。
export function tutorialStepIndexAfterRecord(steps, currentIndex, outcome) {
  if (outcome !== "completed" && outcome !== "skipped") return currentIndex;
  const quizIndex = (Array.isArray(steps) ? steps : [])
    .findIndex((step) => step?.id === "quiz");
  return quizIndex >= 0 ? quizIndex : currentIndex + 1;
}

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
    question: "勉強の記録はどうすればいいですか？",
    answer: "メニューの「記録」からするのが基本です。「記録」を開いて今日取り組むタスクを選び、「記録開始」で勉強時間を計測し、終わったら「終了」を押してできた量と計測時間を保存します。ツアー中は計測が始まると案内が隠れ、保存後に次の説明から再開します。今は勉強しない場合は、記録ステップで「今は勉強しない」を押してください。今日のToDoカードの「実績を記録」から、後付けで量と時間を記録することもできます。",
  },
  {
    question: "長期計画と週間プールは何が違いますか？",
    answer: "長期計画は、イベントまでに進める教材全体の計画です。週間プールは、その全体量から「今週進める量」を切り出したものです。長期計画カードのプール作成ボタンから週間プールを作り、そのプールから今日のToDoを選びます。週が変わったら新しい週間プールを作り直してください。",
  },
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
    answer: "記録した量はそのまま残り、タスクは未完了のまま翌日も表示されます。最低量は完了の条件であって、届かなかった記録が消えることはありません。逆に、最低量を達成したまま完了扱いにしなかったタスクは、翌日になると自動で完了扱いになります。",
  },
  {
    question: "イベント・小テスト・提出物をGoogleカレンダーに登録できますか？",
    answer: "できます。イベントカードや予定カードの「Googleカレンダーに追加」を押すか、登録・編集時に「保存してカレンダーに追加」を選ぶと、入力済みのGoogleカレンダー作成画面が開きます。イベントは期間の終日予定になります。開いた先で保存しなければ登録されません。登録するかどうかは自由です。",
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
    // 「記録」ビュー経由では実施量0でも計測時間だけ保存されることがあるため、
    // 保存済みの勉強時間も進展判定に使う（計測中・タスク選択だけでは増えない）。
    recordedSeconds: tasks.reduce((total, task) => total
      + (Array.isArray(task.studyLogs) ? task.studyLogs : [])
        .reduce((sum, log) => sum + Number(log?.seconds || 0), 0), 0),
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
        || Number(after.recordedSeconds || 0) > Number(before.recordedSeconds || 0)
        || after.completedTasks > before.completedTasks;
    case "quiz":
      return after.quizzes > before.quizzes;
    default:
      return false;
  }
}

// 実操作ステップの待機情報。吹き出しのボタンから始めた場合だけでなく、
// ハイライトされた実ボタンを直接押した場合も、ステップ表示時点の
// スナップショットを基準に完了を検知できるよう、ここで組み立てる。
// 今日のToDoステップでアクティブなプールが無い場合は、まずプール作成を
// 待って同じステップに留まる。プールがある状態で今日のToDoを追加したら進む。
export function createTutorialPendingAction(step, before, { hasActivePool = false } = {}) {
  if (!step?.action || !before) return null;
  const kind = step.action === "pool-task" && !hasActivePool ? "pool" : step.action;
  return {
    kind,
    before,
    advanceOnComplete: !(step.action === "pool-task" && kind === "pool"),
  };
}

// ダイアログが閉じた時点で、実操作が完了して次へ進むべきか判定する。
// pending が無い（実ボタンを直接押した）場合でも、ステップ基準の
// スナップショットから待機情報を組み立てて判定する。
export function tutorialDialogCloseOutcome(step, pending, baseline, after, options = {}) {
  const effectivePending = pending
    || createTutorialPendingAction(step, baseline, options);
  if (!effectivePending) return { pending: null, completed: false, advance: false };
  const completed = tutorialActionCompleted(
    effectivePending.kind,
    effectivePending.before,
    after,
  );
  return {
    pending: effectivePending,
    completed,
    advance: completed && effectivePending.advanceOnComplete !== false,
  };
}

// ツアーの記録ステップから「記録」を開いたとき、タスク選択から始めるべきか。
// 計測中・一時停止中は勉強を邪魔しないよう待機状態を保ち、
// 前回選択しただけ（未計測）のタスクのタイマー画面へは直接行かない。
export function shouldStartTutorialRecordingAtTaskSelect({
  timerStarted = false,
  timerHasStarted = false,
} = {}) {
  return !timerStarted && !timerHasStarted;
}

// 実操作の完了による自動遷移は、常に1ステップだけにするためのゲート。
// 保存時は「描画時の進展検知」と「ダイアログを閉じたときの判定」の
// 両方が同じ完了を検知しうるため、先に遷移を予約した経路だけが進め、
// もう一方は予約に失敗して何もしない。これが無いと、遷移先ステップの
// 基準スナップショットを取り直す前に2回目の遷移が走り、
// 既存データがあるステップを飛ばしてしまう。
export function createTutorialAdvanceGate() {
  return { scheduledFromIndex: -1 };
}

// fromIndex からの自動遷移を予約できたら true。既に同じステップから
// 遷移が予約されている場合は false を返し、二重遷移を防ぐ。
export function claimTutorialAdvance(gate, fromIndex) {
  if (!gate || !Number.isInteger(fromIndex) || fromIndex < 0) return false;
  if (gate.scheduledFromIndex === fromIndex) return false;
  gate.scheduledFromIndex = fromIndex;
  return true;
}

// 遷移を実行した（または取りやめた）ら予約を解き、
// 次のステップからの自動遷移を受け付けられるようにする。
export function releaseTutorialAdvance(gate, fromIndex) {
  if (gate && gate.scheduledFromIndex === fromIndex) {
    gate.scheduledFromIndex = -1;
  }
}

// ハイライト対象の選択。実操作ステップでは操作すべきボタン自体だけを対象にし、
// ボタンが見つからない場合はセクション全体の大きな枠を出さず、
// 吹き出しのみ表示する。説明のみのステップはセクションを対象にする。
export function chooseTutorialHighlightTarget(step, { actionButton = null, section = null } = {}) {
  if (step?.action) {
    return actionButton
      ? { element: actionButton, kind: "button" }
      : { element: null, kind: "none" };
  }
  if (section) return { element: section, kind: "section" };
  return { element: null, kind: "none" };
}

// 実操作ステップで案内できるボタンが無いとき、吹き出しに添える一文。
// 既に作成済みで実操作が不要な場合も、スキップで進めることを伝える。
export function tutorialNoTargetNote(step) {
  if (!step?.action) return "";
  if (step.action === "record") {
    return "※案内できるタスクが見つかりませんでした。今は勉強しない場合は「今は勉強しない」で進んでください。";
  }
  return "※案内できるボタンが見つかりませんでした。既に作成済みの場合は「このステップを飛ばす」で進んでください。";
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
// 呼び出し側ではハイライトを出さず吹き出しのみ表示する。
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
    case "pool":
      // 週間プールを作成できるのは、アクティブなプールが無い長期計画だけ。
      return withKind("goal", prioritized("goals", state.goals, (goal) => !pools.some(
        (pool) => pool.goalId === goal.id && pool.status === "active",
      )));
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
