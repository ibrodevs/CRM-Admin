import test from 'node:test';
import assert from 'node:assert/strict';
import { savedFilterEntries, restoreSavedFilters } from '../src/shared/ui/saved-filters.js';

test('saved filters discard malformed entries and restore independent snapshots', () => {
  const source = { items: [{ name: 'Мои', filters: { q: 'Иван', filters: { status: 'Новая' } } }, { name: 'Мои', filters: {} }, null, { name: '', filters: {} }, { name: 'bad', filters: [] }] };
  const items = savedFilterEntries(source);
  assert.equal(items.length, 1);
  items[0].filters.filters.status = 'В работе';
  assert.equal(source.items[0].filters.filters.status, 'Новая');
  assert.deepEqual(savedFilterEntries({ items: 'broken' }), []);
});

test('restoring a filter preserves false and zero, ignores extra keys and invalid field types', () => {
  const current = { q: '', mine: true, price: 10, kinds: [], filters: { status: '' }, sort: null };
  const restored = restoreSavedFilters({ q: 17, mine: false, price: 0, kinds: ['avia'], filters: null, sort: { col: 'date', dir: 'desc' }, selectedOrder: 'must-not-open' }, current);
  assert.deepEqual(restored, { q: '', mine: false, price: 0, kinds: ['avia'], filters: { status: '' }, sort: { col: 'date', dir: 'desc' } });
  assert.deepEqual(current.kinds, []);
  assert.ok(!('selectedOrder' in restored));
});
