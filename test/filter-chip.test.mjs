import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire, Module } from 'node:module';
import { readFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const nodes = node => Array.isArray(node) ? node.flatMap(nodes) : node?.props ? [node, ...nodes(node.props.children)] : [];
function mount(props) {
  let open = false;
  const mod = new Module(import.meta.filename);
  mod.require = name => name === 'react' ? { ...require('react'), useState: () => [open, next => { open = typeof next === 'function' ? next(open) : next; }], useRef: () => ({ current: null }), useEffect() {} }
    : name.includes('FloatingPanel') ? { FloatingPanel: 'FloatingPanel' } : name.includes('icons') ? { Icon: 'Icon' } : require(name);
  mod._compile(require('next/dist/compiled/babel/core').transformSync(readFileSync(new URL('../src/shared/ui/FilterChip.jsx', import.meta.url), 'utf8'), { filename: 'FilterChip.jsx', presets: ['next/babel'], babelrc: false, configFile: false, envName: 'test' }).code, import.meta.filename);
  return () => nodes(mod.exports.FilterChip(props));
}

test('filter menus preserve object values including zero and reset only their own condition', () => {
  const filters = { status: 'active', level: 2, query: 'Иван' };
  const render = mount({ label: 'Уровень', options: [{ value: 0, label: 'Нулевой' }, { value: 2, label: 'Второй' }], value: 2, onChange: value => { filters.level = value; } });
  render().find(node => node.props['aria-haspopup'] === 'menu').props.onClick();
  const choices = render().filter(node => node.props.role === 'menuitemradio');
  assert.equal(choices.length, 3);
  assert.equal(choices.at(-1).props['aria-checked'], true);
  choices.find(node => nodes(node).some(child => child.type === 'button' && child.props.children[0] === 'Нулевой')).props.onClick();
  assert.equal(filters.level, 0);
  assert.equal(render().find(node => node.props['aria-haspopup']).props['aria-expanded'], false);
  render().find(node => node.props['aria-haspopup']).props.onClick();
  render().find(node => node.props.role === 'menuitemradio').props.onClick();
  assert.deepEqual(filters, { status: 'active', level: '', query: 'Иван' });
});

test('fixed folder filters cannot clear the value; keyboard opens the shared menu', () => {
  const render = mount({ label: 'Папка чатов', allowAll: false, options: [{ value: 'active', label: 'Активные' }, { value: 'archive', label: 'Архив' }], value: 'active', onChange() {} });
  let prevented = false;
  render().find(node => node.props['aria-haspopup']).props.onKeyDown({ key: 'ArrowDown', preventDefault() { prevented = true; } });
  assert.equal(prevented, true);
  assert.equal(render().filter(node => node.props.role === 'menuitemradio').length, 2);
});
