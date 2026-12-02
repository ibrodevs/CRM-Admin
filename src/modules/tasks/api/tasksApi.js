import { list, create, get, patch } from '../../../shared/api/operations.js';

export const tasksApi = {
  list: (params, signal) => list('tasks/', params, signal),
  create: body => create('tasks/', body),
  get: (order, id, signal) => get(`orders/${order}/tasks/${id}/`, signal),
  update: (order, id, body) => patch(`orders/${order}/tasks/${id}/`, body),
};
