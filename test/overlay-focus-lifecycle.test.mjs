import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire, Module } from 'node:module';
const require = createRequire(import.meta.url);
const babel = require('next/dist/compiled/babel/core');

function fixture(t) {
  const saved = { window: globalThis.window, document: globalThis.document };
  const frames = new Map(), listeners = new Map();
  let nextFrame = 0, cursor = 0, effects = [], refs = [], pending = [];
  globalThis.document = { activeElement: null, querySelector() { return null; } };
  globalThis.window = {
    requestAnimationFrame(fn) { frames.set(++nextFrame, fn); return nextFrame; },
    cancelAnimationFrame(id) { frames.delete(id); },
    addEventListener(type, fn) { if (!listeners.has(type)) listeners.set(type, new Set()); listeners.get(type).add(fn); },
    removeEventListener(type, fn) { listeners.get(type)?.delete(fn); },
    dispatchEvent() {},
  };
  const react = { ...require('react'),
    useRef(initial) { const index = cursor++; return refs[index] ||= { current: initial }; },
    useEffect(fn, deps) {
      const index = cursor++, old = effects[index];
      if (!old || deps.some((value, i) => !Object.is(value, old.deps[i]))) {
        pending.push(() => { old?.cleanup?.(); effects[index] = { deps, cleanup: fn() }; });
      }
    },
  };
  const module = new Module(import.meta.filename);
  module.require = name => name === 'react' ? react : name === 'react-dom' ? { createPortal: node => node }
    : name.includes('icons') ? { Icon: 'Icon' } : name.includes('Button') ? { Button: 'Button' } : require(name);
  module._compile(babel.transformSync(readFileSync(new URL('../src/shared/ui/Overlays.jsx', import.meta.url), 'utf8'), {
    filename: 'Overlays.jsx', presets: ['next/babel'], configFile: false, babelrc: false, envName: 'test',
  }).code, import.meta.filename);
  t.after(() => {
    effects.forEach(effect => effect?.cleanup?.());
    for (const [key, value] of Object.entries(saved)) { if (value === undefined) delete globalThis[key]; else globalThis[key] = value; }
  });
  const control = () => ({ focus() { document.activeElement = this; } });
  return {
    overlays: module.exports, control,
    render(component, props, panel) {
      cursor = 0;
      const tree = component(props);
      if (tree) tree.props.children.ref.current = panel;
      pending.splice(0).forEach(fn => fn());
      return tree;
    },
    flush() { const callbacks = [...frames.values()]; frames.clear(); callbacks.forEach(fn => fn()); },
    key(event) { [...listeners.get('keydown') || []].forEach(fn => fn(event)); },
  };
}

test('editing a modal does not move focus when its close callback changes', t => {
  const f = fixture(t), opener = f.control(), input = f.control();
  const panel = { ...f.control(), contains: node => node === input, querySelectorAll: () => [input] };
  opener.focus();
  f.render(f.overlays.Modal, { open: true, onClose() {} }, panel);
  f.flush(); input.focus();
  f.render(f.overlays.Modal, { open: true, onClose() {} }, panel);
  f.flush();
  assert.equal(document.activeElement, input, 'a re-render must preserve the field and cursor');
  f.render(f.overlays.Modal, { open: false, onClose() {} }, panel);
  assert.equal(document.activeElement, opener, 'closing restores the trigger');
});

test('a lower modal does not intercept Tab while a nested selection is open', t => {
  const f = fixture(t), first = f.control(), last = f.control();
  const panel = { ...f.control(), contains: node => node === first || node === last, querySelectorAll: () => [first, last] };
  f.render(f.overlays.Modal, { open: true, onClose() {} }, panel); f.flush();
  f.overlays.OVERLAY_LAYERS.push({ close() {} });
  last.focus();
  let prevented = false;
  f.key({ key: 'Tab', preventDefault() { prevented = true; } });
  assert.equal(prevented, false, 'only the active overlay owns keyboard focus');
  assert.equal(document.activeElement, last);
  f.overlays.OVERLAY_LAYERS.pop();
});

test('nested drawers remain above their parent when React commits child effects first', t => {
  const effects = [], callbacks = [];
  const react = { ...require('react'), useRef: value => ({ current: value }), useEffect: fn => effects.push(fn) };
  const mod = new Module(import.meta.filename);
  mod.require = name => name === 'react' ? react : name.includes('icons') ? { Icon: 'Icon' }
    : name.includes('Button') ? { Button: 'Button' } : require(name);
  mod._compile(babel.transformSync(readFileSync(new URL('../src/shared/ui/Overlays.jsx', import.meta.url), 'utf8'), {
    filename: 'Overlays.jsx', presets: ['next/babel'], configFile: false, babelrc: false, envName: 'test',
  }).code, import.meta.filename);
  mod.exports.Drawer({ open: true, title: 'Родитель', onClose: () => callbacks.push('parent') });
  const boundary = effects.length;
  mod.exports.Drawer({ open: true, title: 'Пассажиры', onClose: () => callbacks.push('child') });
  const cleanups = [...effects.slice(boundary), ...effects.slice(0, boundary)].map(fn => fn());
  t.after(() => cleanups.reverse().forEach(fn => fn?.()));
  mod.exports.OVERLAY_LAYERS.at(-1).close();
  assert.deepEqual(callbacks, ['child'], 'Escape must close the nested selection, preserving the parent');
});

test('drawer preserves an autofocus field and restores its trigger after DOM removal', t => {
  const f = fixture(t), opener = f.control(), input = f.control();
  const panel = { ...f.control(), contains: node => node === input, querySelectorAll: () => [input] };
  document.body = {};
  opener.focus();
  const tree = f.render(f.overlays.Drawer, { open: true, title: 'Гости', onClose() {} }, panel);
  input.focus(); f.flush();
  assert.equal(document.activeElement, input);
  assert.equal(tree.props.children.props.role, 'dialog');
  document.activeElement = document.body;
  f.render(f.overlays.Drawer, { open: false, title: 'Гости', onClose() {} }, panel);
  assert.equal(document.activeElement, opener);
});

test('Tab ignores controls in hidden service tabs', t => {
  const f = fixture(t), hidden = { ...f.control(), closest: () => ({ hidden: true }) }, first = f.control(), last = f.control();
  const panel = { ...f.control(), contains: node => [hidden, first, last].includes(node), querySelectorAll: () => [hidden, first, last] };
  f.render(f.overlays.Modal, { open: true, onClose() {} }, panel); f.flush(); last.focus();
  let prevented = false;
  f.key({ key: 'Tab', preventDefault() { prevented = true; } });
  assert.equal(prevented, true);
  assert.equal(document.activeElement, first);
});

test('service panels keep one canvas and a bounded reveal across nested drawers and viewport changes', t => {
  const f = fixture(t);
  let sidebarRight = 300;
  const panel = () => {
    const classes = new Set(), properties = new Map();
    return { classes, properties, dataset: {},
      classList: { toggle(name, on) { if (on) classes.add(name); else classes.delete(name); } },
      style: { setProperty(name, value) { properties.set(name, value); }, removeProperty(name) { properties.delete(name); } },
    };
  };
  document.documentElement = { clientWidth: 1440 };
  document.querySelector = () => ({ getBoundingClientRect: () => ({ right: sidebarRight }) });
  const layers = Array.from({ length: 9 }, (_, i) => ({ panelRef: { current: panel() }, workspace: i === 0 }));
  f.overlays.OVERLAY_LAYERS.push(...layers);
  t.after(() => f.overlays.OVERLAY_LAYERS.splice(0));
  const left = layer => Number.parseInt(layer.panelRef.current.properties.get('--workspace-left'));
  f.overlays.syncOverlayWorkspace();
  assert.equal(left(layers[0]), 300, 'search reaches the navigation edge');
  assert.equal(left(layers[1]) - left(layers[0]), 12, 'a child reveals a small, consistent parent strip');
  assert.ok(1440 - left(layers.at(-1)) >= 1000, 'deep nesting must not progressively squeeze the active form');
  f.overlays.OVERLAY_LAYERS.pop(); f.overlays.syncOverlayWorkspace();
  assert.equal(left(layers[0]), 300, 'opening and closing children never resize their parent');
  sidebarRight = 78; f.overlays.syncOverlayWorkspace();
  assert.equal(left(layers[0]), 78, 'collapsed navigation updates the canvas');
  document.documentElement.clientWidth = 390; f.overlays.syncOverlayWorkspace();
  assert.ok(layers.slice(0, -1).every(layer => left(layer) === 0), 'phone panels use the whole viewport');
  f.overlays.OVERLAY_LAYERS.forEach(layer => { layer.compact = true; });
  f.overlays.syncOverlayWorkspace();
  assert.ok(layers.slice(0, -1).every(layer => !layer.panelRef.current.classes.has('service-overlay-panel')), 'focused selectors keep their compact layout');
});
