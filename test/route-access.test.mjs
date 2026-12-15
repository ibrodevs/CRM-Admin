import test from 'node:test';
import assert from 'node:assert/strict';
import { canAccessRoute } from '../src/shared/auth/route-access.js';

test('custom and combined roles use effective permission codes for routes', () => {
  const operator = { roles: ['operator', 'accountant'], permissions: ['orders.view', 'orders.change', 'crm.view'] };
  assert.equal(canAccessRoute(operator, 'trips/abc'), true);
  assert.equal(canAccessRoute(operator, 'clients'), true);
  assert.equal(canAccessRoute(operator, 'accounting'), false);
  assert.equal(canAccessRoute({ ...operator, permissions: [...operator.permissions, 'finance.view'] }, 'accounting'), true);
  assert.equal(canAccessRoute({ roles: ['admin'], permissions: [] }, 'settings'), false);
});
test('unknown routes and missing users fail closed, while personal routes remain available', () => {
  assert.equal(canAccessRoute(null, 'orders'), false);
  assert.equal(canAccessRoute({ permissions: [] }, 'unknown'), false);
  assert.equal(canAccessRoute({ permissions: [] }, 'account'), true);
  assert.equal(canAccessRoute({ is_superuser: true }, 'accounting'), true);
});
