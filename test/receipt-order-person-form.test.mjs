import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire, Module } from 'node:module';
const require = createRequire(import.meta.url), babel = require('next/dist/compiled/babel/core');
const nodes = n => Array.isArray(n) ? n.flatMap(nodes) : n?.props ? [n, ...nodes(n.props.children)] : [];

test('receipt order opens the shared person form, preserves recognized data, and submits the saved person ID', async () => {
  const source = readFileSync(new URL('../src/modules/receipts/ui/ReceiptEditorPage.jsx', import.meta.url), 'utf8');
  const ast = babel.parseSync(source, { filename: 'Receipt.jsx', presets: ['next/babel'], configFile: false, babelrc: false });
  const fn = ast.program.body.find(n => n.type === 'FunctionDeclaration' && n.id.name === 'ReceiptOrderCreateDrawer');
  const cells = []; let cursor = 0, effects = [], submitted;
  const bindings = {
    useState: initial => { const i = cursor++; if (!(i in cells)) cells[i] = initial; return [cells[i], next => { cells[i] = typeof next === 'function' ? next(cells[i]) : next; }]; },
    useEffect: callback => { const i = cursor++; if (!(i in cells)) { cells[i] = true; effects.push(callback); } },
    useToast: () => () => {}, ufBlankPerson: () => ({ kind: 'person', documents: [] }),
    receiptPersonNameParts: () => ({ surname: 'Иванов', givenName: 'Иван', middleName: '' }),
    plural: (_, words) => words[0], RECEIPT_ROUTE_KIND_LABEL: { one_way: 'В одну сторону' },
    ...Object.fromEntries(['Drawer','Button','Icon','RSub','Radio','ClientCreateModal','UnifiedBindPicker','Checkbox','Field'].map(n => [n, n])),
  };
  const module = new Module(import.meta.filename); module.require = n => n === 'bindings' ? bindings : require(n);
  module._compile(babel.transformSync(`import {${Object.keys(bindings)}} from 'bindings';${source.slice(fn.start, fn.end)};export {ReceiptOrderCreateDrawer};`, { filename: 'Receipt.jsx', presets: ['next/babel'], configFile: false, babelrc: false, envName: 'test' }).code, import.meta.filename);
  const plan = { passengers: [{ name: 'Иванов Иван', dob: '1990-01-01' }], points: [{ location_code: 'SVO' }, { location_code: 'IST' }], kind: 'one_way', plannedStart: '2026-12-01', currency: 'RUB', serviceKinds: ['Авиа'], blankCount: 1 };
  const render = () => { cursor = 0; return module.exports.ReceiptOrderCreateDrawer({ open: true, plan, onCancel() {}, onSubmit: async data => { submitted = data; return {}; } }); };
  render(); effects.forEach(fn => fn());
  let tree = render(); await nodes(tree).find(n => n.type === 'Drawer').props.footer.props.children[1].props.onClick();
  const modal = nodes(render()).find(n => n.type === 'ClientCreateModal');
  assert.equal(modal.props.open, true);
  assert.equal(modal.props.defaults.lastName, 'Иванов'); assert.equal(modal.props.defaults.dob, '1990-01-01');
  modal.props.onCreated({ id: 'saved-person', name: 'Иванов Иван' }); modal.props.onClose();
  tree = render(); await nodes(tree).find(n => n.type === 'Drawer').props.footer.props.children[1].props.onClick();
  assert.equal(submitted.clientMode, 'existing'); assert.equal(submitted.clientPersonId, 'saved-person');
  assert.equal(submitted.person, null); assert.equal(submitted.plan, plan); assert.deepEqual(submitted.passengers, plan.passengers);
});
