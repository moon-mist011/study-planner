import { firebaseConfig } from "./firebase-config.js";
import { hasAdminRole } from "./modules/admin-access.js";
import { validateAnnouncement, validatePlanTemplate } from "./modules/admin-content.js";

const FIREBASE_VERSION = "11.10.0";
const statusElement = document.querySelector("#admin-status");
const realtimeIndicator = document.querySelector("#admin-realtime-indicator");
let authApi;
let firestoreApi;
let database;
let announcementDocuments = new Map();
let templateDocuments = new Map();
let adminInitialized = false;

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

function watchAdminData() {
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

    const auth = authApi.getAuth(app);
    authApi.onAuthStateChanged(auth, async (user) => {
      if (!user) {
        document.querySelector("#admin-console").hidden = true;
        setStatus("管理者ページを利用するにはGoogleアカウントでログインしてください。");
        return;
      }
      try {
        const token = await user.getIdTokenResult();
        if (auth.currentUser?.uid !== user.uid) return;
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
