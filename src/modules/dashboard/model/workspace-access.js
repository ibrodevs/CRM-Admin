export function dashboardAccess(user) {
  const permissions = new Set(user?.permissions || []);
  const has = code => Boolean(user?.is_superuser || permissions.has(code));
  return {
    finance: has('finance.view'),
    team: has('orders.reassign') || has('users.manage'),
    integrations: has('integrations.manage'),
  };
}
