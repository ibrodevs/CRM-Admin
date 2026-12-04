import test from 'node:test';
import assert from 'node:assert/strict';
import { createFlightFareLoader } from '../src/modules/services/flights/flight-fare-loader.js';
const tick = () => new Promise(resolve => setImmediate(resolve));
const tier = id => ({ id, offer: { backendOffer: { id, price: { amount: '1000', currency: 'RUB' }, fare: {} } } });

test('visible fare requests are bounded, deduplicated and cached by exact offer with refreshed prices', async () => {
  const calls = [], waiting = [], updates = []; let state;
  const loader = createFlightFareLoader({ fareRules(id, signal) { calls.push(id); return new Promise(resolve => waiting.push({ id, signal, resolve })); } }, value => state = value, offer => updates.push(offer));
  const first = loader.load(tier('a'));
  assert.equal(loader.load(tier('a')), first);
  const second = loader.load(tier('b')), third = loader.load(tier('c'));
  assert.deepEqual(calls, ['a', 'b']);
  waiting[0].resolve({ offer: { ...tier('a').offer.backendOffer, price: { amount: '1100', currency: 'RUB' } }, fare_rules: { refund: 'Штраф 500 RUB' } });
  const record = await first;
  assert.equal(record.offer.price.amount, '1100');
  assert.equal(record.offer.fare_rules.refund, 'Штраф 500 RUB');
  assert.deepEqual(calls, ['a', 'b', 'c']);
  waiting[1].resolve({ fare_rules: { exchange: 'По условиям' } }); waiting[2].resolve({ fare_rules: null });
  await Promise.all([second, third]);
  assert.equal((await loader.load(tier('a'))).offer, record.offer);
  assert.equal(calls.length, 3);
  assert.equal(state.b.offer.id, 'b'); assert.equal(state.c.rules, null);
  assert.equal(updates.length, 1); loader.dispose();
});

test('failed conditions can be explicitly retried without losing a changed quote', async () => {
  let count = 0, state, updated;
  const fresh = { ...tier('a').offer.backendOffer, price: { amount: '1200', currency: 'RUB' } };
  const loader = createFlightFareLoader({ async fareRules() { if (++count === 1) throw Object.assign(new Error('Timeout'), { offer: fresh }); return { offer: fresh, fare_rules: { refund: 'Штраф' } }; } }, value => state = value, offer => updated = offer);
  await assert.rejects(loader.load(tier('a')), /Timeout/);
  assert.equal(state.a.offer.price.amount, '1200'); assert.equal(updated, fresh);
  await assert.rejects(loader.load(tier('a')), /Timeout/); assert.equal(count, 1);
  assert.equal((await loader.load(tier('a'), { retry: true })).status, 'loaded'); assert.equal(count, 2);
  loader.dispose();
});

test('unmount aborts active work, rejects queued work and ignores late supplier responses', async () => {
  const calls = [], updates = []; let publishes = 0;
  const loader = createFlightFareLoader({ fareRules(id, signal) { return new Promise(resolve => calls.push({ id, signal, resolve })); } }, () => publishes++, offer => updates.push(offer));
  const jobs = ['a', 'b', 'c'].map(id => loader.load(tier(id)).catch(error => error));
  loader.dispose(); const before = publishes;
  assert.ok(calls.every(call => call.signal.aborted));
  calls.forEach(call => call.resolve({ fare_rules: { refund: 'Late' } }));
  const result = await Promise.all(jobs); await tick();
  assert.equal(result[2].name, 'AbortError'); assert.equal(calls.length, 2);
  assert.equal(publishes, before); assert.deepEqual(updates, []);
});
