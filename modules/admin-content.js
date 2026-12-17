const ANNOUNCEMENT_CATEGORIES = new Set(["info", "update", "maintenance"]);
const MAX_TEMPLATE_DURATION_DAYS = 3650;
const MAX_TEMPLATE_TASKS = 100;

export function validateAnnouncement(announcement) {
  if (!announcement || typeof announcement.title !== "string"
    || !announcement.title.trim() || announcement.title.trim().length > 100) {
    return "タイトルは1〜100文字で入力してください。";
  }
  if (typeof announcement.body !== "string"
    || !announcement.body.trim() || announcement.body.length > 10000) {
    return "本文は1〜10,000文字で入力してください。";
  }
  if (!ANNOUNCEMENT_CATEGORIES.has(announcement.category)) {
    return "種別を選択してください。";
  }
  if (typeof announcement.isPublished !== "boolean") {
    return "公開状態を選択してください。";
  }
  return "";
}

export function validatePlanTemplate(template) {
  if (!template || typeof template.title !== "string"
    || !template.title.trim() || template.title.trim().length > 100) {
    return "タイトルは1〜100文字で入力してください。";
  }
  if (typeof template.description !== "string" || template.description.length > 2000) {
    return "概要は2,000文字以内で入力してください。";
  }
  if (!Number.isSafeInteger(template.durationDays)
    || template.durationDays < 1 || template.durationDays > MAX_TEMPLATE_DURATION_DAYS) {
    return `期間は1〜${MAX_TEMPLATE_DURATION_DAYS}日の整数で入力してください。`;
  }
  if (!Array.isArray(template.tasks) || template.tasks.length < 1 || template.tasks.length > MAX_TEMPLATE_TASKS) {
    return `タスクは1〜${MAX_TEMPLATE_TASKS}件で指定してください。`;
  }
  for (const [index, task] of template.tasks.entries()) {
    if (!task || typeof task.title !== "string" || !task.title.trim() || task.title.trim().length > 120) {
      return `タスク${index + 1}のタイトルは1〜120文字で入力してください。`;
    }
    if (!Number.isSafeInteger(task.dayOffset)
      || task.dayOffset < 0 || task.dayOffset >= template.durationDays) {
      return `タスク${index + 1}の日数は0〜期間内の日数で入力してください。`;
    }
  }
  if (typeof template.isPublished !== "boolean") {
    return "公開状態を選択してください。";
  }
  return "";
}

export function createTasksFromTemplate(template, startDate, createId, shiftDate) {
  const validationError = validatePlanTemplate(template);
  if (validationError) throw new Error(validationError);
  return template.tasks.map((templateTask) => ({
    id: createId(),
    sourceTemplateId: template.id,
    title: templateTask.title.trim(),
    subject: "",
    unit: "",
    memo: "",
    minimum: 0,
    actual: 0,
    studySeconds: 0,
    studyLogs: [],
    date: shiftDate(startDate, templateTask.dayOffset),
    completed: false,
    status: "active",
  }));
}

// お知らせ・管理者通知の整形と既読判定（購読は app.js に残す）。

const ANNOUNCEMENT_CATEGORY_LABELS = {
  info: "お知らせ",
  update: "アップデート",
  maintenance: "メンテナンス",
};

export function getAnnouncementCategoryLabel(category) {
  return ANNOUNCEMENT_CATEGORY_LABELS[category] || ANNOUNCEMENT_CATEGORY_LABELS.info;
}

export function formatAnnouncementDate(timestamp) {
  return timestamp?.toDate
    ? new Intl.DateTimeFormat("ja-JP", { year: "numeric", month: "long", day: "numeric" })
      .format(timestamp.toDate())
    : "";
}

export function countUnreadItems(items, readIds) {
  return items.filter((item) => !readIds.has(item.id)).length;
}

export function getAnnouncementUnreadSummary({
  announcements,
  readAnnouncementIds,
  adminNotifications,
  readAdminNotificationIds,
  hasUser,
}) {
  const announcementUnreadCount = countUnreadItems(announcements, readAnnouncementIds);
  const personalUnreadCount = countUnreadItems(adminNotifications, readAdminNotificationIds);
  const unreadCount = announcementUnreadCount + personalUnreadCount;
  const hasUnread = Boolean(hasUser) && unreadCount > 0;
  return {
    announcementUnreadCount,
    personalUnreadCount,
    unreadCount,
    hasUnread,
    ariaLabel: hasUnread ? `お知らせ、未読${unreadCount}件` : "お知らせ",
  };
}

export function getAnnouncementsStatus({ isGuest, loadError, loading, totalCount, unreadCount }) {
  if (isGuest) {
    return { text: "Googleアカウントでログインするとお知らせを確認できます。", isError: false };
  }
  if (loadError) return { text: loadError, isError: true };
  if (loading) return { text: "お知らせを読み込んでいます。", isError: false };
  if (totalCount === 0) return { text: "", isError: false };
  return {
    text: unreadCount ? `未読のお知らせ ${unreadCount} 件` : "すべて既読です",
    isError: false,
  };
}

export function getAdminNotificationsStatus({ isGuest, loadError, loading, unreadCount }) {
  if (isGuest) {
    return { text: "Googleアカウントでログインすると個別通知を確認できます。", isError: false };
  }
  if (loadError) return { text: loadError, isError: true };
  if (loading) return { text: "個別通知を読み込んでいます。", isError: false };
  return {
    text: unreadCount > 0 ? `未読の個別通知 ${unreadCount} 件` : "新しい個別通知はありません。",
    isError: false,
  };
}

export function sortAnnouncements(announcements) {
  return [...announcements].sort((left, right) => {
    const leftTime = left.publishedAt?.toMillis?.() || 0;
    const rightTime = right.publishedAt?.toMillis?.() || 0;
    return rightTime - leftTime || String(left.title || "").localeCompare(String(right.title || ""), "ja");
  });
}

export function sortAdminNotifications(notifications) {
  return [...notifications].sort((left, right) => {
    const leftTime = left.createdAt?.toMillis?.() || 0;
    const rightTime = right.createdAt?.toMillis?.() || 0;
    return rightTime - leftTime;
  });
}

export function getReadAdminNotificationIds(notifications) {
  return new Set(
    notifications.filter((notification) => notification.readAt).map((notification) => notification.id),
  );
}

export function getAnnouncementLoadErrorMessage(error) {
  return error?.code === "permission-denied"
    ? "お知らせの読み取りが拒否されました。Firestoreルールをデプロイしてください。"
    : "お知らせを読み込めませんでした。通信状態を確認してください。";
}

export function getAdminNotificationLoadErrorMessage(error) {
  return error?.code === "permission-denied"
    ? "個別通知の読み取りが拒否されました。Firestoreルールをデプロイしてください。"
    : "個別通知を読み込めませんでした。通信状態を確認してください。";
}

export function buildAnnouncementCardHtml(announcement, { isRead, isExpanded, escapeHtml }) {
  const titleId = `announcement-title-${escapeHtml(announcement.id)}`;
  const bodyId = `announcement-body-${escapeHtml(announcement.id)}`;
  const category = getAnnouncementCategoryLabel(announcement.category);
  const publishedDate = formatAnnouncementDate(announcement.publishedAt);
  return `<article class="announcement-card${isRead ? " is-read" : ""}">
      <button class="announcement-toggle" type="button" data-toggle-announcement="${escapeHtml(announcement.id)}"
        aria-expanded="${isExpanded}" aria-controls="${bodyId}" aria-labelledby="${titleId}">
        <span class="announcement-unread-dot" aria-hidden="true"></span>
        <span class="announcement-heading">
          <strong id="${titleId}">${escapeHtml(announcement.title || "（タイトルなし）")}</strong>
          <span class="announcement-meta"><span class="announcement-category">${category}</span>${publishedDate ? `<time>${escapeHtml(publishedDate)}</time>` : ""}</span>
        </span>
        <span class="announcement-chevron" aria-hidden="true">⌄</span>
      </button>
      <div class="announcement-body" id="${bodyId}"${isExpanded ? "" : " hidden"}>${escapeHtml(announcement.body || "")}</div>
    </article>`;
}

export function buildAdminNotificationCardHtml(notification, { isRead, isExpanded, escapeHtml }) {
  const titleId = `personal-notification-title-${escapeHtml(notification.id)}`;
  const bodyId = `personal-notification-body-${escapeHtml(notification.id)}`;
  const createdDate = formatAnnouncementDate(notification.createdAt);
  return `<article class="announcement-card${isRead ? " is-read" : ""}">
      <button class="announcement-toggle" type="button" data-toggle-admin-notification="${escapeHtml(notification.id)}"
        aria-expanded="${isExpanded}" aria-controls="${bodyId}" aria-labelledby="${titleId}">
        <span class="announcement-unread-dot" aria-hidden="true"></span>
        <span class="announcement-heading">
          <strong id="${titleId}">${escapeHtml(notification.title || "（タイトルなし）")}</strong>
          <span class="announcement-meta"><span class="announcement-category">個別通知</span>${createdDate ? `<time>${escapeHtml(createdDate)}</time>` : ""}</span>
        </span>
        <span class="announcement-chevron" aria-hidden="true">⌄</span>
      </button>
      <div class="announcement-body" id="${bodyId}"${isExpanded ? "" : " hidden"}>${escapeHtml(notification.body || "")}</div>
    </article>`;
}
