const ROUTE_PERMISSIONS = {
  dashboard: ['orders.view'], orders: ['orders.view'], itinerary: ['orders.view'], trips: ['orders.view'],
  tasks: ['orders.view'], calendar: ['orders.view'], clients: ['crm.view'], companies: ['crm.view'], employees: ['crm.view'],
  suppliers: ['suppliers.view'], offers: ['offers.view'], finance: ['finance.view'], accounting: ['finance.view'],
  documents: ['documents.view'], receipts: ['documents.view'], fulfillment: ['orders.view'], returns: ['orders.view'],
  services: ['services.search'], flights: ['services.search'], rail: ['services.search'], hotels: ['services.search'],
  transfers: ['services.search'], buses: ['services.search'], tours: ['services.search'],
  chats: ['communications.view_internal', 'communications.view_client'],
  settings: ['users.manage', 'roles.manage', 'settings.manage', 'integrations.manage'], audit: ['audit.view'],
};

export function canAccessRoute(user, route) {
  if (!user) return false;
  if (user.is_superuser) return true;
  const key = String(route || '').split('/')[0];
  if (['profile', 'account', 'notifications'].includes(key)) return true;
  const required = ROUTE_PERMISSIONS[key];
  return Boolean(required && required.some(code => user.permissions?.includes(code)));
}
