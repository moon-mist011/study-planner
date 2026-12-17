import { firebaseConfig } from "./firebase-config.js?v=64";
import { hasAdminRole } from "./modules/admin-access.js?v=64";
import { validateAnnouncement, validatePlanTemplate } from "./modules/admin-content.js?v=64";

const FIREBASE_VERSION = "11.10.0";
const statusElement = document.querySelector("#admin-status");
const realtimeIndicator = document.querySelector("#admin-realtime-indicator");
let authApi;
let adminAuth;
let firestoreApi;
let database;
let announcementDocuments = new Map();
let templateDocuments = new Map();
let userDirectoryDocuments = new Map();
let adminInitialized = false;
let activeDetailUser = null;

function setStatus(message, isError = false) {
  statusElement.textContent = message;
  statusElement.classList.toggle("error", isError);
}

function setRealtimeIndicator(isLive) {
  realtimeIndicator.classList.toggle("is-live", isLive);
  realtimeIndicator.querySelector("span:last-child").textContent =
    isLive ? "リアルタイム更新中" : "リアルタイム更新待機中";
}

function createButton(label, className, action, id) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = className;
  button.textContent = label;
  button.dataset[action] = id;
  return button;
}

function renderDocuments(snapshot, list, targetMap, type) {
  targetMap.clear();
  list.replaceChildren();
  for (const documentSnapshot of snapshot.docs) {
    const item = documentSnapshot.data();
    targetMap.set(documentSnapshot.id, item);
    const row = document.createElement("div");
    row.className = "admin-list-item";
    const details = document.createElement("div");
    const title = document.createElement("strong");
    title.textContent = item.title || "（タイトルなし）";
    const summary = document.createElement("span");
    summary.textContent = type === "announcement"
      ? `${item.isPublished ? "公開中" : "下書き"}・${item.category || "info"}`
      : `${item.isPublished ? "公開中" : "下書き"}・${item.durationDays}日・${Array.isArray(item.tasks) ? item.tasks.length : 0}タスク`;
    details.append(title, summary);

    const actions = document.createElement("div");
    actions.className = "admin-list-actions";
    const editAction = type === "announcement" ? "editAnnouncement" : "editTemplate";
    const deleteAction = type === "announcement" ? "deleteAnnouncement" : "deleteTemplate";
    actions.append(
      createButton("編集", "button button-secondary button-small", editAction, documentSnapshot.id),
      createButton("削除", "button button-quiet button-small", deleteAction, documentSnapshot.id),
    );
    row.append(details, actions);
    list.append(row);
  }
}

function formatActivityDate(timestamp) {
  if (!timestamp || typeof timestamp.toDate !== "function") return "—";
  return new Intl.DateTimeFormat("ja-JP", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(timestamp.toDate());
}

function formatStudyDuration(seconds) {
  const totalMinutes = Math.floor((Number(seconds) || 0) / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return hours > 0 ? `${hours}時間${minutes}分` : `${minutes}分`;
}

function renderUsers(snapshot) {
  const list = document.querySelector("#admin-user-list");
  const summary = document.querySelector("#admin-user-summary");
  const showUid = document.querySelector("#admin-user-uid-toggle").checked;
  userDirectoryDocuments = new Map();
  const users = snapshot.docs
    .map((userDocument) => {
      const user = { ...userDocument.data(), uid: userDocument.id };
      userDirectoryDocuments.set(user.uid, user);
      return user;
    })
    .sort((a, b) => {
      const aTime = a.lastSeenAt?.toMillis?.() || 0;
      const bTime = b.lastSeenAt?.toMillis?.() || 0;
      return bTime - aTime;
    });

  summary.replaceChildren();
  const count = document.createElement("strong");
  count.textContent = `${users.length}人`;
  const caption = document.createElement("span");
  caption.textContent = "利用登録のあるGoogleアカウント";
  summary.append(count, caption);

  list.replaceChildren();
  if (users.length === 0) {
    const row = list.insertRow();
    const cell = row.insertCell();
    cell.colSpan = 9;
    cell.textContent = "利用状況はまだありません。";
    return;
  }

  for (const user of users) {
    const row = list.insertRow();
    const identityValues = [
      user.displayName || "（名前未設定）",
      user.email || "—",
    ];
    for (const value of identityValues) {
      const cell = row.insertCell();
      cell.textContent = String(value);
    }
    row.cells[1].className = "admin-user-email";
    const uidCell = row.insertCell();
    uidCell.className = "admin-user-uid-column";
    uidCell.hidden = !showUid;
    uidCell.textContent = user.uid;
    const values = [
      formatActivityDate(user.lastSeenAt),
      formatActivityDate(user.lastActivityAt),
      Number.isFinite(user.taskCount) ? user.taskCount : "—",
      Number.isFinite(user.completedTaskCount) ? user.completedTaskCount : "—",
      Number.isFinite(user.studySeconds) ? formatStudyDuration(user.studySeconds) : "—",
    ];
    for (const value of values) {
      const cell = row.insertCell();
      cell.textContent = String(value);
    }
    const detailCell = row.insertCell();
    detailCell.className = "admin-user-detail-column";
    detailCell.append(createButton(
      "詳細",
      "button button-secondary button-small",
      "showUserDetails",
      user.uid,
    ));
  }
}

function addDetailMetric(container, label, value) {
  const metric = document.createElement("div");
  metric.className = "admin-user-detail-metric";
  const valueElement = document.createElement("strong");
  valueElement.textContent = String(value);
  const labelElement = document.createElement("span");
  labelElement.textContent = label;
  metric.append(valueElement, labelElement);
  container.append(metric);
}

function appendEmptyTableRow(tableBody, columnCount, message) {
  const row = tableBody.insertRow();
  const cell = row.insertCell();
  cell.colSpan = columnCount;
  cell.textContent = message;
}

function getUserStudyRecords(stateData, storedState, studySnapshot) {
  const records = studySnapshot.docs.map((recordDocument) => recordDocument.data());
  if (stateData.studyRecordsVersion === 1 || records.length > 0) return records;

  for (const task of storedState.tasks || []) {
    if (task.date && Number(task.studySeconds) > 0) {
      records.push({
        taskId: task.id,
        date: task.date,
        seconds: Number(task.studySeconds),
        amount: 0,
      });
    }
    if (Array.isArray(task.studyLogs)) {
      records.push(...task.studyLogs.map((record) => ({ ...record, taskId: task.id })));
    }
  }
  return records;
}

function renderUserDetails(user, stateData, studySnapshot) {
  const content = document.querySelector("#admin-user-detail-content");
  const summary = document.querySelector("#admin-user-detail-summary");
  const studyList = document.querySelector("#admin-user-study-records");
  const taskList = document.querySelector("#admin-user-detail-tasks");
  const storedState = stateData.state && typeof stateData.state === "object" ? stateData.state : {};
  const tasks = Array.isArray(storedState.tasks) ? storedState.tasks : [];
  const countItems = (key) => Array.isArray(storedState[key]) ? storedState[key].length : 0;
  const records = getUserStudyRecords(stateData, storedState, studySnapshot)
    .filter((record) => record && typeof record.taskId === "string"
      && typeof record.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(record.date)
      && Number.isSafeInteger(record.seconds) && record.seconds >= 0
      && Number.isSafeInteger(record.amount) && record.amount >= 0)
    .sort((a, b) => b.date.localeCompare(a.date));
  const tasksById = new Map(tasks.map((task) => [task.id, task]));
  const totalSeconds = records.reduce((total, record) => total + record.seconds, 0);
  const totalAmount = records.reduce((total, record) => total + record.amount, 0);
  const completedTasks = tasks.filter((task) => task.completed === true).length;
  const dates = new Set(records.map((record) => record.date));

  document.querySelector("#admin-user-detail-heading").textContent =
    `${user.displayName || user.email || user.uid} の利用状況`;
  summary.replaceChildren();
  [
    ["アカウント名", user.displayName || "—"],
    ["メールアドレス", user.email || "—"],
    ["UID", user.uid],
    ["最終ログイン", formatActivityDate(user.lastSeenAt)],
    ["最終利用", formatActivityDate(user.lastActivityAt)],
    ["予定タスク", tasks.length],
    ["完了タスク", `${completedTasks} / ${tasks.length}`],
    ["イベント・長期計画", `${countItems("events")} / ${countItems("goals")}`],
    ["小テスト・提出物", countItems("quizzes")],
    ["週間プール", countItems("pools")],
    ["学習記録", `${records.length}件・${dates.size}日`],
    ["記録上の学習時間", formatStudyDuration(totalSeconds)],
    ["記録上の実施量", totalAmount],
  ].forEach(([label, value]) => addDetailMetric(summary, label, value));

  studyList.replaceChildren();
  for (const record of records) {
    const task = tasksById.get(record.taskId);
    const row = studyList.insertRow();
    [
      record.date,
      task?.title || "（タスク情報なし）",
      task?.subject || "—",
      record.amount > 0 ? `${record.amount}${task?.unit ? ` ${task.unit}` : ""}` : "—",
      formatStudyDuration(record.seconds),
    ].forEach((value) => {
      row.insertCell().textContent = String(value);
    });
  }
  if (records.length === 0) appendEmptyTableRow(studyList, 5, "学習記録はありません。");

  taskList.replaceChildren();
  const sortedTasks = [...tasks].sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
  for (const task of sortedTasks) {
    const row = taskList.insertRow();
    const progress = Number.isFinite(task.actual) && Number.isFinite(task.minimum)
      ? `${task.actual} / ${task.minimum}`
      : "—";
    const taskStatus = task.completed === true
      ? "完了"
      : task.status === "archived" ? "アーカイブ" : "未完了";
    [
      task.title || "（タイトルなし）",
      task.subject || "—",
      task.date || "—",
      progress,
      taskStatus,
    ].forEach((value) => {
      row.insertCell().textContent = String(value);
    });
  }
  if (tasks.length === 0) appendEmptyTableRow(taskList, 5, "タスクはありません。");
  content.hidden = false;
}

let userDetailRequest = 0;

async function showUserDetails(uid) {
  const requestId = ++userDetailRequest;
  const dialog = document.querySelector("#admin-user-detail-dialog");
  const status = document.querySelector("#admin-user-detail-status");
  const content = document.querySelector("#admin-user-detail-content");
  const user = userDirectoryDocuments.get(uid);
  if (!user) {
    setStatus("利用者情報が見つかりません。", true);
    return;
  }
  activeDetailUser = user;
  document.querySelector("#admin-user-detail-heading").textContent =
    `${user.displayName || user.email || uid} の利用状況`;
  document.querySelector("#admin-user-email-open").disabled = !user.email;
  status.textContent = "詳細な利用状況を読み込んでいます。";
  content.hidden = true;
  if (!dialog.open) dialog.showModal();
  try {
    const stateReference = firestoreApi.doc(database, "users", uid, "planner", "state");
    const [stateSnapshot, studySnapshot] = await Promise.all([
      firestoreApi.getDoc(stateReference),
      firestoreApi.getDocs(firestoreApi.collection(stateReference, "studyLogs")),
    ]);
    if (requestId !== userDetailRequest) return;
    if (!stateSnapshot.exists()) {
      status.textContent = "保存された学習計画はありません。";
      return;
    }
    renderUserDetails(user, stateSnapshot.data(), studySnapshot);
    status.textContent = "個人情報を含む利用状況です。運営・保守に必要な範囲で取り扱ってください。";
  } catch (error) {
    console.error("利用者の詳細な利用状況を読み込めませんでした。", error);
    status.textContent = `詳細を読み込めませんでした: ${error.code || "unknown"}`;
  }
}

function watchAdminData() {
  firestoreApi.onSnapshot(
    firestoreApi.collection(database, "userDirectory"),
    (snapshot) => {
      renderUsers(snapshot);
      setRealtimeIndicator(true);
    },
    (error) => {
      document.querySelector("#admin-user-summary").textContent = "利用者の利用状況を読み込めませんでした。";
      setStatus(`利用状況を読み込めませんでした: ${error.code || "unknown"}`, true);
    },
  );
  firestoreApi.onSnapshot(
    firestoreApi.doc(database, "system", "config"),
    (snapshot) => {
      const config = snapshot.exists() ? snapshot.data() : {};
      document.querySelector("#admin-maintenance-mode").checked = config.maintenanceMode === true;
      document.querySelector("#admin-maintenance-message").value =
        typeof config.maintenanceMessage === "string" ? config.maintenanceMessage : "";
      setRealtimeIndicator(true);
    },
    (error) => setStatus(`システム設定を読み込めませんでした: ${error.code || "unknown"}`, true),
  );
  firestoreApi.onSnapshot(
    firestoreApi.collection(database, "announcements"),
    (snapshot) => {
      renderDocuments(snapshot, document.querySelector("#admin-announcement-list"), announcementDocuments, "announcement");
      setRealtimeIndicator(true);
    },
    (error) => setStatus(`お知らせを読み込めませんでした: ${error.code || "unknown"}`, true),
  );
  firestoreApi.onSnapshot(
    firestoreApi.collection(database, "planTemplates"),
    (snapshot) => {
      renderDocuments(snapshot, document.querySelector("#admin-template-list"), templateDocuments, "template");
      setRealtimeIndicator(true);
    },
    (error) => setStatus(`テンプレートを読み込めませんでした: ${error.code || "unknown"}`, true),
  );
}

async function initializeAdmin() {
  try {
    const [appApi, authModule, firestoreModule] = await Promise.all([
      import(`https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/firebase-app.js`),
      import(`https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/firebase-auth.js`),
      import(`https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/firebase-firestore.js`),
    ]);
    const app = appApi.initializeApp(firebaseConfig);
    authApi = authModule;
    firestoreApi = firestoreModule;
    database = firestoreApi.initializeFirestore(app, { experimentalAutoDetectLongPolling: true });

    adminAuth = authApi.getAuth(app);
    authApi.onAuthStateChanged(adminAuth, async (user) => {
      if (!user) {
        document.querySelector("#admin-console").hidden = true;
        setStatus("管理者ページを利用するにはGoogleアカウントでログインしてください。");
        return;
      }
      try {
        const token = await user.getIdTokenResult();
        if (adminAuth.currentUser?.uid !== user.uid) return;
        if (!hasAdminRole(token)) {
          document.querySelector("#admin-console").hidden = true;
          setStatus("このアカウントには管理者権限がありません。");
          return;
        }
        setStatus(`管理者としてログイン中: ${user.email || user.uid}`);
        document.querySelector("#admin-console").hidden = false;
        if (!adminInitialized) {
          adminInitialized = true;
          watchAdminData();
          initializeAdminForms();
        }
      } catch (error) {
        console.error("管理者ロールを確認できませんでした。", error);
        setStatus(`アカウント権限を確認できませんでした: ${error.code || "unknown"}`, true);
      }
    });
  } catch (error) {
    console.error("管理者ページを初期化できませんでした。", error);
    setStatus(`管理者ページを初期化できませんでした: ${error.code || error.message}`, true);
  }
}

function initializeAdminForms() {
  const detailDialog = document.querySelector("#admin-user-detail-dialog");
  document.querySelector("#admin-user-uid-toggle").addEventListener("change", (event) => {
    document.querySelectorAll(".admin-user-uid-column").forEach((cell) => {
      cell.hidden = !event.currentTarget.checked;
    });
  });
  detailDialog.addEventListener("click", (event) => {
    if (event.target === detailDialog || event.target.closest("[data-close-user-details]")) {
      detailDialog.close();
    }
  });
  document.querySelectorAll("#admin-notification-compose-dialog, #admin-email-compose-dialog").forEach((dialog) => {
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog || event.target.closest("[data-close-compose]")) dialog.close();
    });
  });

  document.querySelector("#admin-notification-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const user = activeDetailUser;
    if (!user) return;
    const status = document.querySelector("#admin-notification-status");
    const submitButton = form.querySelector('[type="submit"]');
    const title = document.querySelector("#admin-notification-title").value.trim();
    const body = document.querySelector("#admin-notification-body").value.trim();
    if (!title || !body) {
      status.textContent = "タイトルと本文を入力してください。";
      return;
    }
    submitButton.disabled = true;
    try {
      await firestoreApi.addDoc(
        firestoreApi.collection(database, "users", user.uid, "planner", "state", "adminNotifications"),
        {
          title,
          body,
          createdAt: firestoreApi.serverTimestamp(),
          readAt: null,
          createdBy: adminAuth.currentUser?.uid || "",
        },
      );
      document.querySelector("#admin-notification-compose-dialog").close();
      form.reset();
      document.querySelector("#admin-user-detail-status").textContent = "アプリ内通知を送信しました。";
    } catch (error) {
      console.error("利用者へのアプリ内通知を送信できませんでした。", error);
      status.textContent = `通知を送信できませんでした: ${error.code || "unknown"}`;
    } finally {
      submitButton.disabled = false;
    }
  });

  document.querySelector("#admin-email-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const user = activeDetailUser;
    if (!user?.email) return;
    const status = document.querySelector("#admin-email-status");
    const submitButton = form.querySelector('[type="submit"]');
    const subject = document.querySelector("#admin-email-subject").value.trim();
    const text = document.querySelector("#admin-email-body").value.trim();
    if (!subject || !text) {
      status.textContent = "件名と本文を入力してください。";
      return;
    }
    submitButton.disabled = true;
    try {
      await firestoreApi.addDoc(firestoreApi.collection(database, "mail"), {
        recipientUid: user.uid,
        to: user.email,
        message: { subject, text },
        createdAt: firestoreApi.serverTimestamp(),
      });
      document.querySelector("#admin-email-compose-dialog").close();
      form.reset();
      document.querySelector("#admin-user-detail-status").textContent =
        "メール送信リクエストを登録しました。配信状況はFirebaseのメール拡張機能で確認してください。";
    } catch (error) {
      console.error("利用者へのメール送信リクエストを登録できませんでした。", error);
      status.textContent = `メール送信リクエストを登録できませんでした: ${error.code || "unknown"}`;
    } finally {
      submitButton.disabled = false;
    }
  });

  document.querySelector("#admin-system-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    try {
      await firestoreApi.setDoc(firestoreApi.doc(database, "system", "config"), {
        maintenanceMode: document.querySelector("#admin-maintenance-mode").checked,
        maintenanceMessage: document.querySelector("#admin-maintenance-message").value.trim(),
        updatedAt: firestoreApi.serverTimestamp(),
      }, { merge: true });
      setStatus("システム設定を保存しました。");
    } catch (error) {
      setStatus(`システム設定を保存できませんでした: ${error.code || "unknown"}`, true);
    }
  });

  document.querySelector("#admin-announcement-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const announcement = {
      title: document.querySelector("#admin-announcement-title").value,
      body: document.querySelector("#admin-announcement-body").value,
      category: document.querySelector("#admin-announcement-category").value,
      isPublished: document.querySelector("#admin-announcement-published").checked,
    };
    const validationError = validateAnnouncement(announcement);
    if (validationError) return setStatus(validationError, true);

    try {
      const id = form.dataset.editId;
      const existing = id ? announcementDocuments.get(id) : null;
      const data = {
        ...announcement,
        title: announcement.title.trim(),
        body: announcement.body.trim(),
        publishedAt: announcement.isPublished
          ? (existing?.isPublished ? existing.publishedAt || firestoreApi.serverTimestamp() : firestoreApi.serverTimestamp())
          : null,
        updatedAt: firestoreApi.serverTimestamp(),
      };
      if (id) {
        await firestoreApi.setDoc(firestoreApi.doc(database, "announcements", id), data, { merge: true });
      } else {
        await firestoreApi.addDoc(firestoreApi.collection(database, "announcements"), data);
      }
      delete form.dataset.editId;
      form.reset();
      setStatus("お知らせを保存しました。");
    } catch (error) {
      setStatus(`お知らせを保存できませんでした: ${error.code || "unknown"}`, true);
    }
  });

  document.querySelector("#admin-template-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const tasks = document.querySelector("#admin-template-tasks").value
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const separator = line.indexOf(",");
        if (separator < 0) return null;
        return {
          dayOffset: Number(line.slice(0, separator).trim()),
          title: line.slice(separator + 1).trim(),
        };
      });
    const template = {
      title: document.querySelector("#admin-template-title").value,
      description: document.querySelector("#admin-template-description").value,
      durationDays: Number(document.querySelector("#admin-template-duration").value),
      tasks,
      isPublished: document.querySelector("#admin-template-published").checked,
    };
    const validationError = validatePlanTemplate(template);
    if (validationError) return setStatus(validationError, true);

    try {
      const id = form.dataset.editId;
      const data = { ...template, title: template.title.trim(), updatedAt: firestoreApi.serverTimestamp() };
      if (id) {
        await firestoreApi.setDoc(firestoreApi.doc(database, "planTemplates", id), data, { merge: true });
      } else {
        await firestoreApi.addDoc(firestoreApi.collection(database, "planTemplates"), data);
      }
      delete form.dataset.editId;
      form.reset();
      setStatus("テンプレートを保存しました。");
    } catch (error) {
      setStatus(`テンプレートを保存できませんでした: ${error.code || "unknown"}`, true);
    }
  });

  document.addEventListener("click", async (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    if (target.closest("#admin-user-notify-open")) {
      if (!activeDetailUser) return;
      document.querySelector("#admin-notification-recipient").textContent =
        `宛先: ${activeDetailUser.displayName || "利用者"}${activeDetailUser.email ? ` (${activeDetailUser.email})` : ""}`;
      document.querySelector("#admin-notification-compose-dialog").showModal();
      return;
    }
    if (target.closest("#admin-user-email-open")) {
      if (!activeDetailUser?.email) return;
      document.querySelector("#admin-email-recipient").textContent =
        `宛先: ${activeDetailUser.displayName || "利用者"} (${activeDetailUser.email})`;
      document.querySelector("#admin-email-compose-dialog").showModal();
      return;
    }
    const userDetailsButton = target.closest("[data-show-user-details]");
    if (userDetailsButton) {
      await showUserDetails(userDetailsButton.dataset.showUserDetails);
      return;
    }
    const editAnnouncement = target.closest("[data-edit-announcement]");
    const deleteAnnouncement = target.closest("[data-delete-announcement]");
    const editTemplate = target.closest("[data-edit-template]");
    const deleteTemplate = target.closest("[data-delete-template]");
    const action = editAnnouncement || deleteAnnouncement || editTemplate || deleteTemplate;
    if (!action) return;
    const isAnnouncement = Boolean(editAnnouncement || deleteAnnouncement);
    const isEdit = Boolean(editAnnouncement || editTemplate);
    const documentId = action.dataset.editAnnouncement || action.dataset.deleteAnnouncement
      || action.dataset.editTemplate || action.dataset.deleteTemplate;
    const collectionName = isAnnouncement ? "announcements" : "planTemplates";
    const documents = isAnnouncement ? announcementDocuments : templateDocuments;
    const form = document.querySelector(isAnnouncement ? "#admin-announcement-form" : "#admin-template-form");

    if (!isEdit) {
      if (!window.confirm(`この${isAnnouncement ? "お知らせ" : "テンプレート"}を削除しますか？`)) return;
      try {
        await firestoreApi.deleteDoc(firestoreApi.doc(database, collectionName, documentId));
        setStatus(`${isAnnouncement ? "お知らせ" : "テンプレート"}を削除しました。`);
      } catch (error) {
        setStatus(`${isAnnouncement ? "お知らせ" : "テンプレート"}を削除できませんでした: ${error.code || "unknown"}`, true);
      }
      return;
    }

    const item = documents.get(documentId);
    if (!item) return;
    form.dataset.editId = documentId;
    if (isAnnouncement) {
      document.querySelector("#admin-announcement-title").value = item.title || "";
      document.querySelector("#admin-announcement-body").value = item.body || "";
      document.querySelector("#admin-announcement-category").value = item.category || "info";
      document.querySelector("#admin-announcement-published").checked = item.isPublished === true;
    } else {
      document.querySelector("#admin-template-title").value = item.title || "";
      document.querySelector("#admin-template-description").value = item.description || "";
      document.querySelector("#admin-template-duration").value = item.durationDays || 30;
      document.querySelector("#admin-template-tasks").value =
        Array.isArray(item.tasks) ? item.tasks.map((task) => `${task.dayOffset}, ${task.title}`).join("\n") : "";
      document.querySelector("#admin-template-published").checked = item.isPublished === true;
    }
    form.scrollIntoView({ behavior: "smooth", block: "start" });
  });
}

initializeAdmin();
