import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire, Module } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const babel = require('next/dist/compiled/babel/core');
const nodes = n => Array.isArray(n) ? n.flatMap(nodes) : n?.props ? [n, ...nodes(n.props.children)] : [];

test('the routed orders registry separates active and completed orders and clears cross-view selection', () => {
  let cursor = 0;
  const state = [];
  const react = { ...require('react'), useEffect: () => {}, useState: initial => {
    const i = cursor++;
    if (!(i in state)) state[i] = typeof initial === 'function' ? initial() : initial;
    return [state[i], value => { state[i] = typeof value === 'function' ? value(state[i]) : value; }];
  } };
  const mod = new Module(import.meta.filename);
  mod.require = name => {
    if (name.includes('runtime/')) return require(name);
    if (name === 'react') return react;
    if (name.includes('Toast.jsx')) return { useToast: () => () => {} };
    if (name.includes('Table.jsx')) return { Th: 'Th', useSort: () => ({ apply: rows => rows }) };
    if (name.includes('order-search')) return { matchesOrderSearch: () => true, orderAssignedTo: () => true };
    if (name.includes('finance.jsx')) return { moneyRowsText: () => '0 ₽' };
    if (name.includes('constants/navigation')) return { ORDER_OPS_SECTIONS: [] };
    return new Proxy({}, { get: (_target, key) => String(key) });
  };
  mod._compile(babel.transformSync(readFileSync(new URL('../src/modules/orders/ui/OrdersPageEnhanced.jsx', import.meta.url), 'utf8'), {
    filename: 'orders.jsx', presets: ['next/babel'], configFile: false, babelrc: false, envName: 'test',
  }).code, import.meta.filename);
  const orders = [{ id: 'active', no: 'ORD-A', status: 'Новое' }, { id: 'done', no: 'ORD-B', status: 'Завершено' }, { id: 'cancelled', no: 'ORD-C', status: 'Отменено' }];
  let selection = new Set(['active']);
  const render = () => { cursor = 0; return mod.exports.OrdersMultiSelectList({ orders, selectedIds: selection, setSelectedIds: value => { selection = value; } }); };
  const rowKeys = tree => nodes(tree).filter(n => n.type === 'tr' && n.key).map(n => n.key);
  let tree = render();
  assert.deepEqual(rowKeys(tree), ['active']);
  const workspace = nodes(tree).find(n => n.type === 'RegistryWorkspace');
  assert.equal(workspace.props.completed, true);
  workspace.props.onViewChange('completed');
  assert.equal(selection.size, 0);
  tree = render();
  assert.deepEqual(rowKeys(tree), ['done', 'cancelled']);
  nodes(tree).find(n => n.type === 'RegistryWorkspace').props.onViewChange('work');
  assert.deepEqual(rowKeys(render()), ['active']);
});
