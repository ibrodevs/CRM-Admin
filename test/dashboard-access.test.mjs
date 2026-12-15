import assert from 'node:assert/strict';
import test from 'node:test';
import { dashboardAccess } from '../src/modules/dashboard/model/workspace-access.js';

test('dashboard defaults to personal work without privileged data', () => {
  assert.deepEqual(dashboardAccess(), { finance: false, team: false, integrations: false });
  assert.deepEqual(dashboardAccess({ roles: ['admin'], permissions: ['orders.view'] }), { finance: false, team: false, integrations: false });
});
test('dashboard uses effective permissions across combined and customized roles', () => {
  assert.deepEqual(dashboardAccess({ roles: ['operator', 'accountant'], permissions: ['orders.view', 'finance.view'] }), { finance: true, team: false, integrations: false });
  assert.deepEqual(dashboardAccess({ permissions: ['orders.reassign'] }), { finance: false, team: true, integrations: false });
  assert.deepEqual(dashboardAccess({ permissions: ['integrations.manage'] }), { finance: false, team: false, integrations: true });
});
test('superuser can access every dashboard area', () => {
  assert.deepEqual(dashboardAccess({ is_superuser: true }), { finance: true, team: true, integrations: true });
});
