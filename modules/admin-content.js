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
