import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire, Module } from 'node:module';
const require = createRequire(import.meta.url);
const babel = require('next/dist/compiled/babel/core');
const react = {
  ...require('react'),
  useState: initial => [typeof initial === 'function' ? initial() : initial, () => {}],
  useRef: initial => ({ current: initial }),
  useEffect() {},
};
function load(path, resolve) {
  const module = new Module(import.meta.filename);
  module.require = name => resolve(name) || require(name);
  module._compile(babel.transformSync(readFileSync(new URL(path, import.meta.url), 'utf8'), {
    filename: path, presets: ['next/babel'], configFile: false, babelrc: false, envName: 'test',
  }).code, import.meta.filename);
  return module.exports;
}
const nodes = node => Array.isArray(node) ? node.flatMap(nodes) : node?.props ? [node, ...nodes(node.props.children)] : [];

test('creating an order from the proposal picker opens above both existing drawers and closes only its own layer', t => {
  const previousWindow = globalThis.window;
  globalThis.window = {addEventListener() {}, removeEventListener() {}};
  t.after(() => { if (previousWindow === undefined) delete globalThis.window; else globalThis.window = previousWindow; });
  const overlays = load('../src/shared/ui/Overlays.jsx', name => {
    if (name === 'react') return { ...react, useEffect: fn => { fn(); } };
    if (name.includes('icons')) return { Icon: 'Icon' };
    if (name.includes('Button')) return { Button: 'Button' };
  });
  let proposalClosed = 0, pickerClosed = 0, createClosed = 0;
  const proposal = overlays.Drawer({open: true, title: 'КП', onClose: () => proposalClosed++});
  const picker = overlays.Drawer({open: true, title: 'Выбор заказа', onClose: () => pickerClosed++});
  const { OrderCreateModal } = load('../src/modules/orders/ui/OrdersPage.jsx', name => {
    if (name.includes('runtime/')) return undefined;
    if (name === 'react') return react;
    if (name.includes('Overlays')) return overlays;
    if (name.includes('Drafts')) return {useDraftState: (_scope, _key, initial) => react.useState(initial), useDraftControls: () => ({has: () => false, clear() {}})};
    if (name.includes('Toast')) return {useToast: () => () => {}};
    if (name.includes('data/index')) return {AIRPORTS: []};
    return new Proxy({}, {get: (_target, key) => String(key)});
  });
  const form = OrderCreateModal({open: true, onClose: () => createClosed++, onCreated() {}});
  const backdrop = nodes(form).find(node => node.props.className === 'drawer-overlay order-create-overlay');
  assert.ok(backdrop);
  assert.ok(backdrop.props.style.zIndex > picker.props.style.zIndex);
  assert.ok(picker.props.style.zIndex > proposal.props.style.zIndex);
  assert.equal(overlays.OVERLAY_LAYERS.length, 3);
  overlays.OVERLAY_LAYERS.at(-1).close();
  assert.equal(createClosed, 1);
  assert.equal(pickerClosed, 0);
  assert.equal(proposalClosed, 0);
  const target = {};
  backdrop.props.onMouseDown({target: {}, currentTarget: target});
  assert.equal(createClosed, 1, 'a click inside the order form must not close it');
  backdrop.props.onMouseDown({target, currentTarget: target});
  assert.equal(createClosed, 2);
});
