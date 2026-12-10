import test from 'node:test';
import assert from 'node:assert/strict';
import { startBookingWorkflow } from '../src/modules/orders/model/start-booking.js';

function fixture(status = 'draft') {
  const calls = [], states = [];
  let workflow = { id: 'workflow', status, items: [{ service: 'service' }] };
  const api = {
    async create(body) { calls.push(['create', body]); return workflow; },
    async status(id) { calls.push(['status', id]); return workflow; },
    async preflight(id) { calls.push(['preflight', id]); return { ok: true }; },
    async start(id, confirm) { calls.push(['start', id, confirm]); workflow = { ...workflow, status: 'running' }; return { workflow }; },
  };
  const options = { api, workflowId: null, orderId: 'order', serviceIds: ['service'], onWorkflow: state => states.push(state), confirmChanges: async () => true };
  return { calls, states, api, options, setStatus: status => { workflow = { ...workflow, status }; } };
}

test('workflow is persisted before preflight and the start command uses that same ID', async () => {
  const f = fixture();
  f.api.preflight = async id => { assert.equal(f.states[0].id, id); f.calls.push(['preflight', id]); return { ok: true }; };
  const result = await startBookingWorkflow(f.options);
  assert.deepEqual(f.calls.map(call => call[0]), ['create', 'preflight', 'start']);
  assert.equal(result.workflow.status, 'running');
});

test('lost start response recovers status without another create or supplier command', async () => {
  const f = fixture();
  f.api.start = async () => { f.setStatus('running'); throw new Error('Время ожидания истекло'); };
  await assert.rejects(startBookingWorkflow(f.options));
  f.calls.length = 0;
  const result = await startBookingWorkflow({ ...f.options, workflowId: f.states[0].id });
  assert.deepEqual(f.calls, [['status', 'workflow']]);
  assert.equal(result.recovered, true);
  assert.equal(result.workflow.status, 'running');
});

test('restored preflight is refreshed and changed conditions need explicit confirmation', async () => {
  const f = fixture('preflight_ok');
  f.api.preflight = async () => ({ ok: true, warnings: [{ message: 'Изменились условия' }] });
  let confirmations = 0;
  const result = await startBookingWorkflow({ ...f.options, workflowId: 'workflow', confirmChanges: async () => { confirmations++; return false; } });
  assert.equal(result.cancelled, true);
  assert.equal(confirmations, 1);
  assert.deepEqual(f.calls.map(call => call[0]), ['status']);
  assert.equal(f.states.at(-1).preflight_result.warnings.length, 1);
});

test('blocked checks and changed composition never start a reservation', async () => {
  const f = fixture();
  f.api.preflight = async () => ({ ok: false, blocking_errors: [{ message: 'Паспорт просрочен' }] });
  await assert.rejects(startBookingWorkflow(f.options), /Паспорт просрочен/);
  await assert.rejects(startBookingWorkflow({ ...f.options, workflowId: 'workflow', serviceIds: ['other'] }), /Состав услуг изменился/);
  assert.equal(f.calls.some(call => call[0] === 'start'), false);
});
