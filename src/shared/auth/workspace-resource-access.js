// Match the read permissions of the backend workspace endpoints. Null means
// an authenticated user's own resource; arrays use backend require() OR semantics.
export const WORKSPACE_RESOURCE_PERMISSIONS = {
  orders: ['orders.view'], suppliers: ['suppliers.view'],
  persons: ['crm.view'], clients: ['crm.view'], companies: ['crm.view'],
  notifications: null, chats: ['communications.view_internal', 'communications.view_client'],
  proposals: ['offers.view'], documents: ['documents.view'], returns: ['orders.view'],
  orderServices: ['orders.view'], transactions: ['finance.view'],
  users: null, calendar: ['orders.view'], dashboard: ['orders.view'],
  finance: ['finance.view'], meta: null,
  integrationIncidents: ['integrations.manage'], integrationOperations: ['integrations.manage'],
  slaQueue: ['orders.view'], currentShift: null, motivationAccruals: null,
};

export function workspaceResourceAccess(user) {
  const granted = new Set(user?.permissions || []);
  return Object.fromEntries(Object.entries(WORKSPACE_RESOURCE_PERMISSIONS).map(([key, required]) => [
    key, Boolean(user && (user.is_superuser || required === null || required.some(code => granted.has(code)))),
  ]));
}
