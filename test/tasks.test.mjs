import test from 'node:test';
import assert from 'node:assert/strict';
import { taskOverdue, taskForm, taskPayload } from '../src/modules/tasks/model/tasks.js';

test('task deadline retains local date and time after editing and clearing', () => {
  const due = new Date(2026, 11, 3, 16, 35).toISOString();
  const form = taskForm({ title: ' Документы ', due_at: due, order: 'order-id', assignee: 'person-id' });
  assert.equal(taskPayload(form).due_at, due);
  assert.equal(taskPayload(form).title, 'Документы');
  assert.equal(taskPayload({ ...form, date: '' }).due_at, null);
  assert.equal(taskPayload({ ...form, assignee: '' }).assignee, null);
});

test('completed, cancelled and undated tasks are never shown as overdue', () => {
  const now = Date.parse('2026-12-01T10:00:00Z');
  const due_at = '2026-12-01T09:59:00Z';
  for (const status of ['open', 'in_progress']) assert.equal(taskOverdue({ status, due_at }, now), true);
  for (const status of ['completed', 'cancelled']) assert.equal(taskOverdue({ status, due_at }, now), false);
  assert.equal(taskOverdue({ status: 'open', due_at: null }, now), false);
  assert.equal(taskOverdue({ status: 'open', due_at: 'invalid' }, now), false);
});
