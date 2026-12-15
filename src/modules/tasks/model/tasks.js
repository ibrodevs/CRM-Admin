export const TASK_STATUSES = [
  { value: 'open', label: 'Новая' },
  { value: 'in_progress', label: 'В работе' },
  { value: 'completed', label: 'Выполнена' },
  { value: 'cancelled', label: 'Отменена' },
];
export const TASK_PRIORITIES = [
  { value: 'low', label: 'Низкий' }, { value: 'normal', label: 'Обычный' },
  { value: 'high', label: 'Высокий' }, { value: 'critical', label: 'Срочный' },
];
export function taskOverdue(task, now = Date.now()) {
  return ['open', 'in_progress'].includes(task.status) && !!task.due_at && new Date(task.due_at).getTime() < now;
}
export function taskForm(task = {}) {
  const due = task.due_at ? new Date(task.due_at) : null;
  const pad = value => String(value).padStart(2, '0');
  return {
    version: task.version, coexecutors: task.coexecutors || [], coexecutorNames: task.coexecutor_names || [],
    title: task.title || '', description: task.description || '', order: task.order || '',
    assignee: task.assignee || '', assigneeName: task.assignee_name || '', status: task.status || 'open',
    priority: task.priority || 'normal',
    date: due ? `${due.getFullYear()}-${pad(due.getMonth() + 1)}-${pad(due.getDate())}` : '',
    time: due ? `${pad(due.getHours())}:${pad(due.getMinutes())}` : '18:00',
  };
}
export function taskPayload(form) {
  return {
    ...(form.version != null ? { version: form.version } : {}), coexecutors: form.coexecutors || [],
    title: form.title.trim(), description: form.description.trim(), order: form.order,
    assignee: form.assignee || null, status: form.status, priority: form.priority,
    due_at: form.date ? new Date(`${form.date}T${form.time || '18:00'}:00`).toISOString() : null,
  };
}
