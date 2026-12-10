import test from 'node:test';import assert from 'node:assert/strict';import {createRequire,Module} from 'node:module';import {readFileSync} from 'node:fs';
const require=createRequire(import.meta.url),babel=require('next/dist/compiled/babel/core');
const nodes=n=>Array.isArray(n)?n.flatMap(nodes):n?.props?[n,...nodes(n.props.children),...nodes(n.props.tabs),...nodes(n.props.actions)]:[];
test('switching to drafts preserves the mounted work form and passes server drafts to the same list',()=>{
 let view='work';const changes=[],mod=new Module(import.meta.filename);mod.require=n=>n==='react'?{...require('react'),useState:()=>[view,value=>view=value],useRef:()=>({current:null})}:n==='./Drafts.jsx'?{DraftWorkspaceList:'DraftWorkspaceList'}:n==='../ui/RegistryToolbar.jsx'?{RegistryToolbar:'RegistryToolbar'}:n==='../ui/SavedFilters.jsx'?{SavedFilters:'SavedFilters'}:n==='../ui/TableColumns.jsx'?{TableColumns:'TableColumns'}:require(n);
 mod._compile(babel.transformSync(readFileSync(new URL('../src/shared/drafts/RegistryWorkspace.jsx',import.meta.url),'utf8'),{filename:'registry.jsx',presets:['next/babel'],configFile:false,babelrc:false,envName:'test'}).code,import.meta.filename);
 const child={type:'form',props:{children:'entered data'}};const render=()=>mod.exports.RegistryWorkspace({route:'orders',extraEntries:[{id:'server'}],children:child,completed:true,onViewChange:v=>changes.push(v)});
 let tree=render();nodes(tree).find(n=>n.props.role==='tab'&&n.props.children==='Черновики').props.onClick();tree=render();
 assert.equal(nodes(tree).find(n=>n.type==='form'),child);
 assert.equal(nodes(tree).find(n=>n.props.children===child).props.hidden,true);
 const draft=nodes(tree).find(n=>n.type==='DraftWorkspaceList');assert.equal(draft.props.route,'orders');assert.equal(draft.props.embedded,true);assert.equal(draft.props.extraEntries[0].id,'server');
 nodes(tree).find(n=>n.props.role==='tab'&&n.props.children==='Завершённые').props.onClick();assert.deepEqual(changes,['drafts','completed']);
 assert.equal(nodes(render()).find(n=>n.props.children===child).props.hidden,false);
 let restored;const savedTree=mod.exports.RegistryWorkspace({route:'orders',completed:true,filterState:{search:'old'},onApplyFilters:value=>restored=value});
 const preset=nodes(savedTree).find(n=>n.type==='SavedFilters');
 preset.props.onApply({registryView:'work',search:'saved'});
 assert.equal(view,'work');assert.deepEqual(restored,{search:'saved'});
});
