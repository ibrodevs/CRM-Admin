import { get, list } from '../../shared/api/operations.js';

export const employeesApi = {
  list: (params, signal) => list('employees/', params, signal),
  detail: (id, signal) => get(`employees/${id}/`, signal),
  orders: (id, params, signal) => list(`employees/${id}/orders/`, params, signal),
};
