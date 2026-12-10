import { apiPath, apiRequest, queryString } from '../../../shared/api/client.js';
import { list, get, create, patch, remove } from '../../../shared/api/operations.js';

export const bookingApi = {
  create: (body) => create('booking-workflows/', body, { timeoutMs: 120000 }),
  preflight: (id) => create(`booking-workflows/${id}/preflight/`, {}, { timeoutMs: 120000 }),
  start: (id, confirm = false) => create(`booking-workflows/${id}/start/`, { confirm }, { timeoutMs: 120000 }),
  status: (id, signal) => apiRequest(apiPath(`booking-workflows/${id}/status/`), { signal, timeoutMs: 120000 }),
  issue: (id, body = {}) => create(`booking-workflows/${id}/issue/`, body),
  transferCancellation: (id, item, confirmation) => create(`booking-workflows/${id}/cancel-transfer/`, { item, ...(confirmation ? { confirmation } : {}) }),
  void: (id, item) => create(`booking-workflows/${id}/void/`, { item, confirm: true }),
  resume: (id, item) => create(`booking-workflows/${id}/resume/`, { item }),
  inquiry: (id, item) => create(`booking-workflows/${id}/status-inquiry/`, { item }),
  cancel: (id, reason) => create(`booking-workflows/${id}/cancel/`, { reason }),
};
