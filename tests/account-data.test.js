import assert from "node:assert/strict";
import test from "node:test";
import {
  ACCOUNT_DELETE_BATCH_SIZE,
  deleteFirestoreAccountData,
} from "../modules/account-data.js";

test("deletes all account subcollection documents in bounded batches before the state document", async () => {
  const operations = [];
  const recordDocs = Array.from({ length: 451 }, (_, index) => ({
    ref: `record-${index}`,
  }));
  const announcementReadDocs = [{ ref: "announcement-read-1" }];
  const adminNotificationDocs = [{ ref: "admin-notification-1" }, { ref: "admin-notification-2" }];
  const requestedCollections = [];
  const firestoreApi = {
    doc: (_db, ...path) => path.join("/"),
    collection: (stateRef, name) => `${stateRef}/${name}`,
    getDocs: async (collectionRef) => {
      requestedCollections.push(collectionRef);
      if (collectionRef.endsWith("/studyLogs")) return { docs: recordDocs };
      if (collectionRef.endsWith("/announcementReads")) return { docs: announcementReadDocs };
      if (collectionRef.endsWith("/adminNotifications")) return { docs: adminNotificationDocs };
      assert.fail(`Unexpected collection: ${collectionRef}`);
    },
    writeBatch: () => {
      const batchOperations = [];
      return {
        delete(ref) {
          batchOperations.push(ref);
        },
        async commit() {
          operations.push({ type: "batch", refs: batchOperations });
        },
      };
    },
    deleteDoc: async (ref) => operations.push({ type: "state", ref }),
  };

  await deleteFirestoreAccountData(firestoreApi, {}, "user-1");

  assert.deepEqual(requestedCollections.sort(), [
    "users/user-1/planner/state/adminNotifications",
    "users/user-1/planner/state/announcementReads",
    "users/user-1/planner/state/studyLogs",
  ]);
  assert.deepEqual(operations.map((operation) => operation.refs?.length || 0), [
    ACCOUNT_DELETE_BATCH_SIZE,
    4,
    0,
    0,
  ]);
  assert.deepEqual(operations[1].refs, [
    "record-450",
    "announcement-read-1",
    "admin-notification-1",
    "admin-notification-2",
  ]);
  assert.equal(operations.at(-1).type, "state");
  assert.equal(operations.at(-2).ref, "users/user-1/planner/state");
  assert.equal(operations.at(-1).ref, "userDirectory/user-1");
});

test("does not delete the state document when deleting study record batches fails", async () => {
  let stateDeleted = false;
  const firestoreApi = {
    doc: (_db, ...path) => path.join("/"),
    collection: (stateRef, name) => `${stateRef}/${name}`,
    getDocs: async (collectionRef) => ({
      docs: collectionRef.endsWith("/studyLogs") ? [{ ref: "record-1" }] : [],
    }),
    writeBatch: () => ({
      delete() {},
      async commit() {
        throw new Error("Firestore write failed");
      },
    }),
    deleteDoc: async () => {
      stateDeleted = true;
    },
  };

  await assert.rejects(
    deleteFirestoreAccountData(firestoreApi, {}, "user-1"),
    /Firestore write failed/,
  );
  assert.equal(stateDeleted, false);
});
