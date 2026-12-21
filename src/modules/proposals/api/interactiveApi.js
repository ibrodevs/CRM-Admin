import { apiPath, apiRequest } from '../../../shared/api/client.js';
async function requestAndRefresh(path, options) {
  const result = await apiRequest(apiPath(path), options);
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('proposals-changed'));
  return result;
}

export const interactiveApi = {
  internalApproval: (id,body) => requestAndRefresh(`proposals/${id}/internal-approval/`,{method:'POST',body}),
  restoreDraft: (id, draftVersion, version) => requestAndRefresh(`proposals/${id}/draft-revisions/${draftVersion}/restore/`, { method: 'POST', body: { version } }),
  get: (id, signal) => apiRequest(apiPath(`proposals/${id}/workspace/`), { signal }),
  refresh: (id, signal) => requestAndRefresh(`proposals/${id}/workspace/`, { signal }),
  save: (id, version, draft, order) => requestAndRefresh(`proposals/${id}/workspace/`, { method: 'PUT', body: { version, draft, order } }),
  prepareServices: (id, version) => requestAndRefresh(`proposals/${id}/prepare-services/`, { method: 'POST', body: { version } }),
  publish: (id, version, final = false) => requestAndRefresh(`proposals/${id}/publish/`, { method: 'POST', body: { version, final } }),
};
export async function publicQuote(token, action = '', body, signal) {
  const response = await fetch(`/api/quotes/${encodeURIComponent(token)}${action ? `/${action}` : ''}`, {
    method: body ? 'POST' : 'GET', cache: 'no-store', signal,
    headers: { Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error?.message || data.detail || 'Не удалось загрузить предложение');
  return data;
}
