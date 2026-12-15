import { apiPath, apiRequest } from '../../../shared/api/client.js';
import { list, get, create } from '../../../shared/api/operations.js';
export const accountingApi = {
  issuer: signal => get('accounting/issuer/', signal),
  saveIssuer: body => apiRequest(apiPath('accounting/issuer/'), { method: 'PUT', body }),
  documents: (params = {}, signal) => list('accounting/documents/', params, signal),
  preview: body => create('accounting/preview/', body),
  issue: body => create('accounting/documents/', body),
  file: (id, format = 'pdf') => get(`accounting/documents/${id}/file/?export=${format}`),
  void: (id, body) => create(`accounting/documents/${id}/void/`, body),
  profile: (kind, id, signal) => get(`accounting/profiles/${kind}/${id}/`, signal),
  saveProfile: (kind, id, body) => apiRequest(apiPath(`accounting/profiles/${kind}/${id}/`), { method: 'PUT', body }),
};
