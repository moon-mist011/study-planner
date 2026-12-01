export function getStudyRecordDocuments(state) {
  const records = new Map();
  const add = (taskId, date, seconds, amount) => {
    if (typeof taskId !== "string" || !taskId || typeof date !== "string"
      || !/^\d{4}-\d{2}-\d{2}$/.test(date) || (!seconds && !amount)) return;
    const id = `${taskId}_${date}`;
    const record = records.get(id) || { taskId, date, seconds: 0, amount: 0 };
    record.seconds += seconds;
    record.amount += amount;
    records.set(id, record);
  };
  state.tasks.forEach((task) => {
    if (task.date && Number(task.studySeconds) > 0) {
      add(task.id, task.date, Number(task.studySeconds), 0);
    }
    (task.studyLogs || []).forEach((log) => {
      add(task.id, log.date, Number(log.seconds), Number(log.amount));
    });
  });
  return records;
}

export function hydrateStudyRecords(state, records) {
  const tasksById = new Map(state.tasks.map((task) => [task.id, task]));
  state.tasks.forEach((task) => {
    task.studySeconds = 0;
    task.studyLogs = [];
  });
  for (const record of records) {
    const task = tasksById.get(record.taskId);
    if (!task || typeof record.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(record.date)
      || !Number.isSafeInteger(record.seconds) || record.seconds < 0
      || !Number.isSafeInteger(record.amount) || record.amount < 0
      || (record.seconds === 0 && record.amount === 0)) continue;
    task.studyLogs.push({ date: record.date, seconds: record.seconds, amount: record.amount });
  }
}

export function stripStudyRecords(state) {
  return {
    ...state,
    tasks: state.tasks.map((task) => {
      const { studySeconds, studyLogs, ...persistedTask } = task;
      return persistedTask;
    }),
  };
}
