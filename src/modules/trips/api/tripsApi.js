import { apiPath, apiRequest } from '../../../shared/api/client.js';
import { list, get, create, patch } from '../../../shared/api/operations.js';
export const tripsApi = {
  list: (params, signal) => list('travel-trips/', params, signal),
  detail: (id, signal) => get(`travel-trips/${id}/`, signal),
  history: (id, signal) => get(`travel-trips/${id}/history/`, signal),
  create: body => create('travel-trips/', body),
  update: (id, body) => patch(`travel-trips/${id}/`, body),
  archive: (id, version) => apiRequest(apiPath(`travel-trips/${id}/`), { method: 'DELETE', body: { version } }),
  restore: (id, version) => create(`travel-trips/${id}/restore/`, { version }),
};
