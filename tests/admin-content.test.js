import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createTasksFromTemplate,
  validateAnnouncement,
  validatePlanTemplate,
} from "../modules/admin-content.js";

test("validates announcement fields and category", () => {
  const announcement = {
    title: "Update",
    body: "A new feature is available.",
    category: "update",
    isPublished: true,
  };
  assert.equal(validateAnnouncement(announcement), "");
  assert.notEqual(validateAnnouncement({ ...announcement, category: "secret" }), "");
  assert.notEqual(validateAnnouncement({ ...announcement, title: " " }), "");
});

test("validates template duration and bounded task offsets", () => {
  const template = {
    title: "Starter plan",
    description: "For new learners.",
    durationDays: 3,
    tasks: [{ title: "Read chapter 1", dayOffset: 0 }, { title: "Review", dayOffset: 2 }],
    isPublished: false,
  };
  assert.equal(validatePlanTemplate(template), "");
  assert.notEqual(validatePlanTemplate({ ...template, tasks: [{ title: "Invalid day", dayOffset: 3 }] }), "");
  assert.notEqual(validatePlanTemplate({ ...template, durationDays: 0 }), "");
});

test("converts a template into independent dated tasks without mutating its source", () => {
  const template = {
    id: "starter",
    title: "Starter plan",
    description: "",
    durationDays: 3,
    tasks: [{ title: "Read chapter 1", dayOffset: 0 }, { title: "Review", dayOffset: 2 }],
    isPublished: true,
  };
  let id = 0;
  const created = createTasksFromTemplate(
    template,
    "2026-12-04",
    () => `task-${++id}`,
    (date, offset) => `day-${date}+${offset}`,
  );
  assert.deepEqual(created.map(({ title, date, sourceTemplateId }) => ({ title, date, sourceTemplateId })), [
    { title: "Read chapter 1", date: "day-2026-12-04+0", sourceTemplateId: "starter" },
    { title: "Review", date: "day-2026-12-04+2", sourceTemplateId: "starter" },
  ]);
  assert.equal(created.every((task) => !task.completed && task.status === "active"), true);
  assert.equal(template.tasks.length, 2);
});

import {
  buildAdminNotificationCardHtml,
  buildAnnouncementCardHtml,
  countUnreadItems,
  formatAnnouncementDate,
  getAdminNotificationLoadErrorMessage,
  getAdminNotificationsStatus,
  getAnnouncementCategoryLabel,
  getAnnouncementLoadErrorMessage,
  getAnnouncementsStatus,
  getAnnouncementUnreadSummary,
  getReadAdminNotificationIds,
  sortAdminNotifications,
  sortAnnouncements,
} from "../modules/admin-content.js";
import { escapeHtml } from "../modules/format.js";

test("announcement category label falls back to info", () => {
  assert.equal(getAnnouncementCategoryLabel("info"), "お知らせ");
  assert.equal(getAnnouncementCategoryLabel("update"), "アップデート");
  assert.equal(getAnnouncementCategoryLabel("maintenance"), "メンテナンス");
  assert.equal(getAnnouncementCategoryLabel("unknown"), "お知らせ");
  assert.equal(getAnnouncementCategoryLabel(undefined), "お知らせ");
});

test("formatAnnouncementDate formats timestamps and tolerates missing values", () => {
  const timestamp = { toDate: () => new Date(2026, 11, 17) };
  assert.equal(formatAnnouncementDate(timestamp), "2026年12月17日");
  assert.equal(formatAnnouncementDate(null), "");
  assert.equal(formatAnnouncementDate({}), "");
});

test("unread counting and summary", () => {
  const announcements = [{ id: "a1" }, { id: "a2" }];
  const adminNotifications = [{ id: "n1" }];
  assert.equal(countUnreadItems(announcements, new Set(["a1"])), 1);
  const summary = getAnnouncementUnreadSummary({
    announcements,
    readAnnouncementIds: new Set(["a1"]),
    adminNotifications,
    readAdminNotificationIds: new Set(),
    hasUser: { uid: "u" },
  });
  assert.deepEqual(summary, {
    announcementUnreadCount: 1,
    personalUnreadCount: 1,
    unreadCount: 2,
    hasUnread: true,
    ariaLabel: "お知らせ、未読2件",
  });
  const guestSummary = getAnnouncementUnreadSummary({
    announcements,
    readAnnouncementIds: new Set(),
    adminNotifications,
    readAdminNotificationIds: new Set(),
    hasUser: null,
  });
  assert.equal(guestSummary.hasUnread, false);
  assert.equal(guestSummary.ariaLabel, "お知らせ");
});

test("announcements status text follows guest/error/loading/empty/unread order", () => {
  assert.match(getAnnouncementsStatus({ isGuest: true, loadError: "x", loading: true, totalCount: 1, unreadCount: 1 }).text, /ログインするとお知らせ/);
  assert.deepEqual(
    getAnnouncementsStatus({ isGuest: false, loadError: "err", loading: true, totalCount: 1, unreadCount: 1 }),
    { text: "err", isError: true },
  );
  assert.match(getAnnouncementsStatus({ isGuest: false, loadError: "", loading: true, totalCount: 0, unreadCount: 0 }).text, /読み込んでいます/);
  assert.equal(getAnnouncementsStatus({ isGuest: false, loadError: "", loading: false, totalCount: 0, unreadCount: 0 }).text, "");
  assert.equal(getAnnouncementsStatus({ isGuest: false, loadError: "", loading: false, totalCount: 2, unreadCount: 1 }).text, "未読のお知らせ 1 件");
  assert.equal(getAnnouncementsStatus({ isGuest: false, loadError: "", loading: false, totalCount: 2, unreadCount: 0 }).text, "すべて既読です");
});

test("admin notifications status text", () => {
  assert.match(getAdminNotificationsStatus({ isGuest: true, loadError: "", loading: false, unreadCount: 0 }).text, /ログインすると個別通知/);
  assert.deepEqual(
    getAdminNotificationsStatus({ isGuest: false, loadError: "err", loading: false, unreadCount: 0 }),
    { text: "err", isError: true },
  );
  assert.match(getAdminNotificationsStatus({ isGuest: false, loadError: "", loading: true, unreadCount: 0 }).text, /読み込んでいます/);
  assert.equal(getAdminNotificationsStatus({ isGuest: false, loadError: "", loading: false, unreadCount: 2 }).text, "未読の個別通知 2 件");
  assert.equal(getAdminNotificationsStatus({ isGuest: false, loadError: "", loading: false, unreadCount: 0 }).text, "新しい個別通知はありません。");
});

test("sorting announcements and admin notifications by newest first", () => {
  const ts = (millis) => ({ toMillis: () => millis });
  const announcements = [
    { id: "old", title: "あ", publishedAt: ts(100) },
    { id: "new", title: "い", publishedAt: ts(200) },
    { id: "none", title: "う" },
  ];
  assert.deepEqual(sortAnnouncements(announcements).map((item) => item.id), ["new", "old", "none"]);
  assert.deepEqual(announcements.map((item) => item.id), ["old", "new", "none"]);
  const notifications = [
    { id: "n1", createdAt: ts(100), readAt: ts(150) },
    { id: "n2", createdAt: ts(300) },
  ];
  assert.deepEqual(sortAdminNotifications(notifications).map((item) => item.id), ["n2", "n1"]);
  assert.deepEqual([...getReadAdminNotificationIds(notifications)], ["n1"]);
});

test("load error messages distinguish permission-denied", () => {
  assert.match(getAnnouncementLoadErrorMessage({ code: "permission-denied" }), /読み取りが拒否されました/);
  assert.match(getAnnouncementLoadErrorMessage({ code: "unavailable" }), /読み込めませんでした/);
  assert.match(getAnnouncementLoadErrorMessage(null), /読み込めませんでした/);
  assert.match(getAdminNotificationLoadErrorMessage({ code: "permission-denied" }), /個別通知の読み取りが拒否されました/);
  assert.match(getAdminNotificationLoadErrorMessage(undefined), /個別通知を読み込めませんでした/);
});

test("card html escapes content and reflects read/expanded state", () => {
  const html = buildAnnouncementCardHtml(
    { id: "a<1", title: "<b>題</b>", body: "本文&", category: "update" },
    { isRead: true, isExpanded: false, escapeHtml },
  );
  assert.match(html, /announcement-card is-read/);
  assert.match(html, /&lt;b&gt;題&lt;\/b&gt;/);
  assert.match(html, /本文&amp;/);
  assert.match(html, /アップデート/);
  assert.match(html, /aria-expanded="false"/);
  assert.match(html, /hidden>/);
  const notificationHtml = buildAdminNotificationCardHtml(
    { id: "n1", title: "", body: "連絡" },
    { isRead: false, isExpanded: true, escapeHtml },
  );
  assert.match(notificationHtml, /（タイトルなし）/);
  assert.match(notificationHtml, /個別通知/);
  assert.match(notificationHtml, /aria-expanded="true"/);
});
