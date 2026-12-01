import assert from "node:assert/strict";
import test from "node:test";
import {
  getStudyRecordDocuments,
  hydrateStudyRecords,
  stripStudyRecords,
} from "../modules/study-records.js";

test("groups timer and log data into one record per task and date", () => {
  const state = {
    tasks: [{
      id: "task-1",
      date: "2026-12-01",
      studySeconds: 120,
      studyLogs: [
        { date: "2026-12-01", seconds: 60, amount: 3 },
        { date: "2026-11-30", seconds: 30, amount: 2 },
      ],
    }],
  };

  assert.deepEqual([...getStudyRecordDocuments(state)], [
    ["task-1_2026-12-01", { taskId: "task-1", date: "2026-12-01", seconds: 180, amount: 3 }],
    ["task-1_2026-11-30", { taskId: "task-1", date: "2026-11-30", seconds: 30, amount: 2 }],
  ]);
});

test("hydrates only valid records for tasks present in the state", () => {
  const state = { tasks: [{ id: "task-1" }] };
  hydrateStudyRecords(state, [
    { taskId: "task-1", date: "2026-12-01", seconds: 60, amount: 4 },
    { taskId: "deleted-task", date: "2026-12-01", seconds: 30, amount: 2 },
    { taskId: "task-1", date: "invalid", seconds: 30, amount: 2 },
  ]);

  assert.deepEqual(state.tasks[0].studyLogs, [
    { date: "2026-12-01", seconds: 60, amount: 4 },
  ]);
  assert.equal(state.tasks[0].studySeconds, 0);
});

test("removes study records from the cloud state without mutating local state", () => {
  const state = {
    tasks: [{ id: "task-1", title: "Math", studySeconds: 12, studyLogs: [{ date: "2026-12-01", seconds: 12, amount: 1 }] }],
  };

  assert.deepEqual(stripStudyRecords(state), { tasks: [{ id: "task-1", title: "Math" }] });
  assert.equal(state.tasks[0].studyLogs.length, 1);
});
