import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { after, before, test } from "node:test";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from "@firebase/rules-unit-testing";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from "firebase/firestore";

let testEnvironment;

before(async () => {
  testEnvironment = await initializeTestEnvironment({
    projectId: "study-planner-rules-test",
    firestore: {
      rules: await readFile(new URL("../firestore.rules", import.meta.url), "utf8"),
    },
  });
});

after(async () => {
  await testEnvironment?.cleanup();
});

test("authenticated users can access their planner state and study records", async () => {
  const firestore = testEnvironment.authenticatedContext("user-1").firestore();
  const stateRef = doc(firestore, "users/user-1/planner/state");
  const recordRef = doc(firestore, "users/user-1/planner/state/studyLogs/task-1_2026-12-01");
  const directoryRef = doc(firestore, "userDirectory/user-1");
  const readRef = doc(firestore, "users/user-1/planner/state/announcementReads/announcement-1");

  await assertSucceeds(setDoc(stateRef, { state: { tasks: [] } }));
  await assertSucceeds(getDoc(stateRef));
  await assertSucceeds(setDoc(directoryRef, { registered: true }));
  await assertSucceeds(getDoc(directoryRef));
  await assertSucceeds(setDoc(readRef, { readAt: "now" }));
  await assertSucceeds(getDoc(readRef));
  await assertSucceeds(setDoc(recordRef, {
    taskId: "task-1",
    date: "2026-12-01",
    seconds: 60,
    amount: 1,
  }));
  await assertSucceeds(getDoc(recordRef));
});

test("authenticated users cannot access another user's planner data", async () => {
  const firestore = testEnvironment.authenticatedContext("user-1").firestore();
  const otherStateRef = doc(firestore, "users/user-2/planner/state");
  const otherRecordRef = doc(firestore, "users/user-2/planner/state/studyLogs/task-1_2026-12-01");
  const otherDirectoryRef = doc(firestore, "userDirectory/user-2");

  await assertFails(getDoc(otherStateRef));
  await assertFails(setDoc(otherStateRef, { state: { tasks: [] } }));
  await assertFails(getDoc(otherRecordRef));
  await assertFails(setDoc(otherRecordRef, { taskId: "task-1" }));
  await assertFails(getDoc(otherDirectoryRef));
});

test("admin claim can read user data but cannot change it", async () => {
  const firestore = testEnvironment.authenticatedContext("admin-user", { role: "admin" }).firestore();
  const ownStateRef = doc(firestore, "users/admin-user/planner/state");
  const otherStateRef = doc(firestore, "users/user-2/planner/state");
  const otherRecordRef = doc(firestore, "users/user-2/planner/state/studyLogs/task-1_2026-12-01");
  const otherRecordsRef = collection(firestore, "users/user-2/planner/state/studyLogs");
  const userDirectoryRef = doc(firestore, "userDirectory/user-2");

  await assertSucceeds(setDoc(ownStateRef, { state: { tasks: [] } }));
  await testEnvironment.withSecurityRulesDisabled(async (context) => {
    const disabledFirestore = context.firestore();
    await Promise.all([
      setDoc(doc(disabledFirestore, "userDirectory/user-2"), {
        registered: true,
        studySeconds: 120,
      }),
      setDoc(doc(disabledFirestore, "users/user-2/planner/state"), { state: { tasks: [] } }),
      setDoc(doc(disabledFirestore, "users/user-2/planner/state/studyLogs/task-1_2026-12-01"), {
        taskId: "task-1",
        date: "2026-12-01",
        seconds: 60,
        amount: 1,
      }),
    ]);
  });
  await assertSucceeds(getDoc(userDirectoryRef));
  await assertSucceeds(getDocs(collection(firestore, "userDirectory")));
  await assertFails(setDoc(userDirectoryRef, { registered: false }));
  await assertSucceeds(getDoc(otherStateRef));
  await assertSucceeds(getDocs(otherRecordsRef));
  await assertSucceeds(getDoc(otherRecordRef));
  await assertFails(setDoc(otherStateRef, { state: { tasks: [] } }));
  await assertFails(setDoc(otherRecordRef, { taskId: "task-1" }));
});

test("unauthenticated users cannot access planner data", async () => {
  const firestore = testEnvironment.unauthenticatedContext().firestore();
  const stateRef = doc(firestore, "users/user-1/planner/state");
  const recordRef = doc(firestore, "users/user-1/planner/state/studyLogs/task-1_2026-12-01");

  await assertFails(getDoc(stateRef));
  await assertFails(setDoc(stateRef, { state: { tasks: [] } }));
  await assertFails(getDoc(recordRef));
  await assertFails(setDoc(recordRef, { taskId: "task-1" }));
});

test("authenticated users can create their own inquiries", async () => {
  const userFirestore = testEnvironment.authenticatedContext("user-1").firestore();
  const ownInquiry = doc(userFirestore, "inquiries/inquiry-1");
  await assertSucceeds(setDoc(ownInquiry, {
    uid: "user-1",
    category: "bug",
    message: "お問い合わせ本文です。",
    createdAt: Timestamp.now(),
  }));
  await assertFails(getDoc(ownInquiry));
  await assertFails(setDoc(doc(userFirestore, "inquiries/inquiry-2"), {
    uid: "user-2",
    category: "other",
    message: "本文",
    createdAt: Timestamp.now(),
  }));
  await assertFails(setDoc(doc(testEnvironment.unauthenticatedContext().firestore(), "inquiries/inquiry-3"), {
    uid: "guest",
    category: "bug",
    message: "本文",
    createdAt: Timestamp.now(),
  }));

  const adminFirestore = testEnvironment.authenticatedContext("admin-user", { role: "admin" }).firestore();
  await assertSucceeds(getDoc(doc(adminFirestore, "inquiries/inquiry-1")));
});

test("admins can send private notifications and recipient-bound emails", async () => {
  const adminFirestore = testEnvironment.authenticatedContext("admin-user", { role: "admin" }).firestore();
  const targetUid = "user-2";
  await testEnvironment.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), `userDirectory/${targetUid}`), {
      email: "student@example.com",
    });
  });

  const notificationRef = doc(
    adminFirestore,
    `users/${targetUid}/planner/state/adminNotifications/notice-1`,
  );
  await assertSucceeds(setDoc(notificationRef, {
    title: "ご連絡",
    body: "アプリ内の個別通知です。",
    createdAt: Timestamp.now(),
    readAt: null,
    createdBy: "admin-user",
  }));
  await assertFails(getDoc(notificationRef));

  const targetFirestore = testEnvironment.authenticatedContext(targetUid).firestore();
  const targetNotificationRef = doc(
    targetFirestore,
    `users/${targetUid}/planner/state/adminNotifications/notice-1`,
  );
  await assertSucceeds(getDoc(targetNotificationRef));
  await assertSucceeds(updateDoc(targetNotificationRef, { readAt: Timestamp.now() }));
  await assertFails(updateDoc(targetNotificationRef, { body: "内容を書き換える" }));
  await assertSucceeds(deleteDoc(targetNotificationRef));

  const emailRef = doc(adminFirestore, "mail", "message-1");
  await assertSucceeds(setDoc(emailRef, {
    recipientUid: targetUid,
    to: "student@example.com",
    message: { subject: "ご連絡", text: "メール本文です。" },
    createdAt: Timestamp.now(),
  }));
  await assertFails(setDoc(doc(adminFirestore, "mail", "wrong-recipient"), {
    recipientUid: targetUid,
    to: "other@example.com",
    message: { subject: "ご連絡", text: "メール本文です。" },
    createdAt: Timestamp.now(),
  }));
  const userFirestore = testEnvironment.authenticatedContext("user-1").firestore();
  await assertFails(setDoc(doc(userFirestore, "mail", "user-message"), {
    recipientUid: targetUid,
    to: "student@example.com",
    message: { subject: "ご連絡", text: "メール本文です。" },
    createdAt: Timestamp.now(),
  }));
  await assertFails(getDoc(emailRef));
});

test("authenticated users can only read published announcements and cannot write", async () => {
  const adminFirestore = testEnvironment.authenticatedContext("admin-user", { role: "admin" }).firestore();
  const announcementRef = doc(adminFirestore, "announcements", "published");
  const draftRef = doc(adminFirestore, "announcements", "draft");
  await setDoc(announcementRef, { title: "News", isPublished: true });
  await setDoc(draftRef, { title: "Draft", isPublished: false });

  const userFirestore = testEnvironment.authenticatedContext("user-1").firestore();
  await assertSucceeds(getDoc(doc(userFirestore, "announcements/published")));
  await assertFails(getDoc(doc(userFirestore, "announcements/draft")));
  await assertFails(setDoc(doc(userFirestore, "announcements/new"), { isPublished: true }));
  await assertSucceeds(getDocs(query(
    collection(userFirestore, "announcements"),
    where("isPublished", "==", true),
  )));
  await assertFails(getDocs(collection(userFirestore, "announcements")));
  await assertSucceeds(getDoc(doc(adminFirestore, "announcements/draft")));
  await assertSucceeds(setDoc(draftRef, { title: "Updated", isPublished: false }));

  const unauthenticated = testEnvironment.unauthenticatedContext().firestore();
  await assertFails(getDoc(doc(unauthenticated, "announcements/published")));
});

test("authenticated users can read system config but only admins can change it", async () => {
  const adminFirestore = testEnvironment.authenticatedContext("admin-user", { role: "admin" }).firestore();
  const configRef = doc(adminFirestore, "system/config");
  await setDoc(configRef, { maintenanceMode: false });

  const userFirestore = testEnvironment.authenticatedContext("user-1").firestore();
  await assertSucceeds(getDoc(doc(userFirestore, "system/config")));
  await assertFails(setDoc(doc(userFirestore, "system/config"), { maintenanceMode: true }));
  await assertSucceeds(setDoc(configRef, { maintenanceMode: true }));

  const unauthenticated = testEnvironment.unauthenticatedContext().firestore();
  await assertFails(getDoc(doc(unauthenticated, "system/config")));
});

test("authenticated users can only read published templates and cannot write", async () => {
  const adminFirestore = testEnvironment.authenticatedContext("admin-user", { role: "admin" }).firestore();
  const publishedRef = doc(adminFirestore, "planTemplates", "published");
  const draftRef = doc(adminFirestore, "planTemplates", "draft");
  await setDoc(publishedRef, { title: "Plan", isPublished: true });
  await setDoc(draftRef, { title: "Draft", isPublished: false });

  const userFirestore = testEnvironment.authenticatedContext("user-1").firestore();
  await assertSucceeds(getDoc(doc(userFirestore, "planTemplates/published")));
  await assertFails(getDoc(doc(userFirestore, "planTemplates/draft")));
  await assertFails(setDoc(doc(userFirestore, "planTemplates/new"), { isPublished: true }));
  await assertSucceeds(getDocs(query(
    collection(userFirestore, "planTemplates"),
    where("isPublished", "==", true),
  )));
  await assertFails(getDocs(collection(userFirestore, "planTemplates")));
  await assertSucceeds(getDoc(draftRef));
  await assertSucceeds(setDoc(draftRef, { title: "Updated", isPublished: false }));

  const unauthenticated = testEnvironment.unauthenticatedContext().firestore();
  await assertFails(getDoc(doc(unauthenticated, "planTemplates/published")));
});

test("userDirectory accepts the exact payload writeCloudState sends", async () => {
  const firestore = testEnvironment
    .authenticatedContext("user-1", { email: "user1@example.com" })
    .firestore();
  const directoryRef = doc(firestore, "userDirectory/user-1");
  const payload = {
    registered: true,
    email: "user1@example.com",
    displayName: "User One",
    lastActivityAt: Timestamp.now(),
    updatedAt: Timestamp.now(),
    clientUpdatedAt: 1765800000000,
    taskCount: 3,
    completedTaskCount: 1,
    studySeconds: 600,
  };
  await assertSucceeds(setDoc(directoryRef, payload, { merge: true }));
  // 2回目（mergeで既存キーが残るケース）も通ること
  await assertSucceeds(setDoc(directoryRef, payload, { merge: true }));

  // emailが空文字（currentUser.emailが無い場合）も通ること
  const noEmailFirestore = testEnvironment.authenticatedContext("user-3").firestore();
  await assertSucceeds(setDoc(
    doc(noEmailFirestore, "userDirectory/user-3"),
    { ...payload, email: "", displayName: "" },
    { merge: true },
  ));

  // 他人のemailを名乗る書き込みは拒否されること
  await assertFails(setDoc(
    directoryRef,
    { ...payload, email: "someone-else@example.com" },
    { merge: true },
  ));
});
