import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire, Module } from 'node:module';
import * as entityModel from '../src/modules/clients/model/entity-choice.js';
import { toUiCompany } from '../src/modules/companies/model/companies.mapper.js';
const require = createRequire(import.meta.url), babel = require('next/dist/compiled/babel/core');
const nodes = n => Array.isArray(n) ? n.flatMap(nodes) : n?.props ? [n, ...nodes(n.props.children)] : [];
function harness(path, exportName, props, mocks = {}) {
  const values = [], deps = [], effects = [], cleanups = []; let cursor = 0;
  const useState = initial => { const i = cursor++; if (!(i in values)) values[i] = typeof initial === 'function' ? initial() : initial; return [values[i], value => { values[i] = typeof value === 'function' ? value(values[i]) : value; }]; };
  const react = { ...require('react'), useState, useRef: initial => useState({ current: initial })[0], useEffect: (fn, conditions) => { const i = cursor++; if (!deps[i] || conditions.some((v, j) => v !== deps[i][j])) { deps[i] = conditions; effects.push(() => { cleanups[i]?.(); cleanups[i] = fn(); }); } } };
  const mod = new Module(import.meta.filename);
  mod.require = name => {
    if (name === 'react') return react;
    if (Object.hasOwn(mocks, name)) return mocks[name];
    if (name.includes('entity-choice')) return entityModel;
    if (name.includes('companies/model')) return { toUiCompany };
    if (name.includes('Toast')) return { useToast: () => () => {} };
    if (name.includes('icons')) return { Icon: 'Icon' };
    if (name.includes('money')) return { getDefaultCurrency: () => 'RUB' };
    if (name.endsWith('.jsx') || name.endsWith('index.js')) return new Proxy({}, { get: (_, key) => String(key) });
    return require(name);
  };
  mod._compile(babel.transformSync(readFileSync(new URL(path, import.meta.url), 'utf8'), { filename: path, presets: ['next/babel'], configFile: false, babelrc: false, envName: 'test' }).code, import.meta.filename);
  const render = () => { cursor = 0; return mod.exports[exportName](props); };
  const settle = async () => { for (let i = 0; i < 3; i++) { render(); effects.splice(0).forEach(fn => fn()); await new Promise(setImmediate); } return render(); };
  return { render, settle, elements: () => nodes(render()), props };
}

test('typed creation keeps order and company forms mounted; duplicate close never closes parent', async () => {
  const selected = [], saved = [];
  const h = harness('../src/application/EntityCreationProvider.jsx', 'EntityCreationProvider', { children: 'CRM' }, {
    '../shared/ui/EntityCreationContext.jsx': { EntityCreationContext: { Provider: 'Provider' } },
    '../shared/workspace/context.jsx': { useWorkspace: () => ({ createCompany: async data => { saved.push(data); return { ...data, id: 'company-1' }; } }) },
    '../modules/clients/index.js': { ClientCreateModal: 'Person' },
    '../modules/orders/index.js': { NewOrgDrawer: 'Company', OrderCreateModal: 'Order' },
  });
  const create = (...args) => h.render().props.value(...args);
  assert.throws(() => create('unknown'), /Неизвестный/);
  create('order', value => selected.push(value));
  const order = h.elements().find(n => n.type === 'Order');
  create('company', value => selected.push(value));
  const company = h.elements().find(n => n.type === 'Company');
  assert.equal(h.elements().find(n => n.type === 'Order').key, order.key);
  create('person', () => {});
  const person = h.elements().find(n => n.type === 'Person');
  person.props.onClose(); person.props.onClose();
  assert.deepEqual(h.elements().filter(n => ['Order', 'Company', 'Person'].includes(n.type)).map(n => n.type), ['Order', 'Company']);
  const result = await company.props.onCreated({ name: 'ООО Тест', inn: '7707083893' });
  assert.equal(selected.length, 0, 'company must not be selected before logo/save completion');
  await company.props.onSaved(result); company.props.onClose();
  assert.equal(selected[0].id, 'company-1'); assert.equal(saved.length, 1);
  assert.ok(h.elements().some(n => n.type === 'Order'));
  await order.props.onCreated({ id: 'order-1' }); order.props.onClose();
  assert.equal(selected[1].id, 'order-1');
  assert.equal(h.elements().filter(n => ['Order', 'Company', 'Person'].includes(n.type)).length, 0);
});

test('entity picker creates the selected entity type and binds the returned company identity', async () => {
  let request; const selected = [];
  const h = harness('../src/modules/clients/ui/EntityPicker.jsx', 'EntityPicker', { open: true, initialMode: 'company', companyOptions: [], clientOptions: [], orderOptions: [], onPick: value => selected.push(value) }, {
    '../../../shared/ui/EntityCreationContext.jsx': { useEntityCreation: () => (mode, done) => { request = { mode, done }; } },
    '../../../shared/api/operations.js': { listAll: async () => [] },
  });
  await h.settle();
  const add = nodes(h.render().props.footer).find(n => n.props.icon === 'plus');
  assert.equal(add.props.type, 'button'); add.props.onClick();
  assert.equal(request.mode, 'company');
  h.elements().find(n => n.props.role === 'tab' && n.props.children === 'Заказ').props.onClick();
  request.done({ id: 'company-1', legal_name: 'ООО Тест', tax_id: '7707083893' });
  assert.equal(selected[0].mode, 'company'); assert.equal(selected[0].company.id, 'company-1');
  h.elements().find(n => n.props.role === 'tab' && n.props.children === 'Юрлицо').props.onClick();
  assert.ok(h.elements().some(n => n.type === 'strong' && n.props.children === 'ООО Тест'));
});

function companyHarness(lookupCompany, extra = {}) {
  globalThis.window ||= {};
  const saved = [], selected = [];
  const h = harness('../src/modules/orders/ui/OrderExtras.jsx', 'NewOrgDrawer', { open: true, onClose() {}, onCreated: async data => { saved.push(data); return { ...data, id: 'company-new' }; }, onSelectExisting: company => selected.push(company), ...extra }, {
    '../../companies/api.js': { companiesApi: { lookupCompany } },
    '../../documents/api.js': { documentsApi: { upload: async () => ({ id: 'logo' }) } },
  });
  const field = label => h.elements().find(n => n.type === 'Field' && n.props.label === label);
  const input = label => nodes(field(label)).find(n => n.type === 'Input');
  const set = (label, value) => input(label).props.onChange({ target: { value } });
  const lookup = () => h.elements().find(n => n.type === 'Button' && n.props.children === 'Заполнить по ИНН').props.onClick();
  return { ...h, field, input, set, lookup, saved, selected };
}

test('INN lookup fills only company requisites and never saves before operator confirmation', async () => {
  const h = companyHarness(async tax_id => ({ source: 'registry', company: { tax_id, legal_name: 'ООО Реестр', short_name: 'Реестр', legal_address: 'Москва', director: 'Иванов' } }));
  await h.settle(); h.set('ИНН организации', '7707083893');
  await h.lookup();
  assert.equal(h.input('Полное название').props.value, 'ООО Реестр');
  assert.equal(h.input('Юридический адрес').props.value, 'Москва');
  assert.equal(h.saved.length, 0);
  h.field('Тип организации').props.children.props.onChange('Корпоративный клиент');
  h.set('Номер счёта', '12345'); h.set('Банк', 'Банк');
  await nodes(h.render().props.footer).find(n => n.props.icon === 'check').props.onClick();
  assert.equal(h.saved[0].inn, '7707083893'); assert.equal(h.saved[0].bank, 'Банк'); assert.equal(h.saved[0].account, '12345');
});

test('existing INN offers selection rather than creating a duplicate', async () => {
  const h = companyHarness(async tax_id => ({ source: 'crm', company: { id: 'existing', legal_name: 'ООО Есть', tax_id } }));
  await h.settle(); h.set('ИНН организации', '7707083893'); await h.lookup();
  assert.equal(nodes(h.render().props.footer).find(n => n.props.icon === 'check').props.disabled, true);
  h.elements().find(n => n.type === 'Button' && n.props.children === 'Выбрать организацию').props.onClick();
  assert.equal(h.selected[0].id, 'existing'); assert.equal(h.saved.length, 0);
});

test('editing INN cancels stale lookup; missing registry keeps manual entry usable', async () => {
  let resolve;
  const h = companyHarness(() => new Promise(done => { resolve = done; }));
  await h.settle(); h.set('ИНН организации', '7707083893'); const pending = h.lookup();
  h.set('ИНН организации', '12345678901234');
  resolve({ source: 'registry', company: { legal_name: 'STALE' } }); await pending;
  assert.equal(h.input('Полное название').props.value, '');
  const offline = companyHarness(async () => { throw new Error('Внешний реестр не подключён'); });
  await offline.settle(); offline.set('ИНН организации', '12345678901234'); await offline.lookup();
  assert.ok(offline.elements().some(n => n.props.role === 'status' && n.props.children === 'Внешний реестр не подключён'));
  offline.set('Полное название', 'Компания вручную');
  assert.equal(offline.input('Полное название').props.value, 'Компания вручную');
});
