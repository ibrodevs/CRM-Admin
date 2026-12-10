import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire, Module } from 'node:module';
import { readFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const babel = require('next/dist/compiled/babel/core');
const nodes = node => Array.isArray(node) ? node.flatMap(nodes) : node?.props ? [node, ...nodes(node.props.children)] : [];

test('inline filters and draft tabs share a toolbar without unmounting entered work', () => {
  let view = 'work';
  const mod = new Module(import.meta.filename);
  mod.require = name => name === 'react' ? { ...require('react'), useState: () => [view, value => { view = value; }], useRef: () => ({current:null}) }
    : name === './Drafts.jsx' ? { DraftWorkspaceList: 'DraftWorkspaceList' }
    : name === '../ui/RegistryToolbar.jsx' ? { RegistryToolbar: 'RegistryToolbar' } : name === '../ui/SavedFilters.jsx' ? { SavedFilters: 'SavedFilters' } : name === '../ui/TableColumns.jsx' ? { TableColumns: 'TableColumns' } : require(name);
  mod._compile(babel.transformSync(readFileSync(new URL('../src/shared/drafts/RegistryWorkspace.jsx', import.meta.url), 'utf8'), {
    filename: 'workspace.jsx', presets: ['next/babel'], configFile: false, babelrc: false, envName: 'test',
  }).code, import.meta.filename);
  const work = { type: 'form', props: { children: 'unsaved data' } };
  const filters = { type: 'search', props: { value: 'Иван' } };
  const render = route => mod.exports.RegistryWorkspace({ route, toolbarItems: filters, stats: 'reference totals', children: work });
  let tree = render('clients');
  const toolbar = nodes(tree).find(node => node.type === 'RegistryToolbar');
  assert.ok(nodes(toolbar).includes(filters));
  assert.equal(toolbar.props.stats, 'reference totals');
  nodes(toolbar.props.tabs).find(node => node.props.children === 'Черновики').props.onClick();
  tree = render('clients');
  const draftToolbar = nodes(tree).find(node => node.type === 'RegistryToolbar');
  assert.ok(draftToolbar, 'draft view keeps tabs in the same toolbar instead of changing their layout context');
  assert.equal(draftToolbar.props.tabsOnly, true);
  assert.equal(toolbar.props.tabsOnly, false);
  assert.equal(nodes(tree).find(node => node.type === 'DraftWorkspaceList').props.route, 'clients');
  assert.equal(nodes(tree).find(node => node.props.children === work).props.hidden, true);
  nodes(draftToolbar.props.tabs).find(node => node.props.children === 'Рабочий список').props.onClick();
  assert.ok(nodes(render('clients')).includes(filters));
  assert.equal(nodes(render('clients')).find(node => node.type === 'form'), work);
  assert.equal(nodes(render(null)).some(node => node.type === 'DraftWorkspaceList' || node.props.role === 'tablist'), false);
});
