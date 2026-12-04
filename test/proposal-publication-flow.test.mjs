import { appendSearchOption } from '../src/modules/proposals/model/flight-groups.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire, Module } from 'node:module';
import { refreshProposalPerson, sameTravellerRoster } from '../src/modules/proposals/model/travellers.js';
import * as model from '../src/modules/proposals/model/interactive.js';
import { publicationErrors, publishedProposalPath } from '../src/modules/proposals/model/publication.js';
const require=createRequire(import.meta.url), babel=require('next/dist/compiled/babel/core');
const clone=value=>JSON.parse(JSON.stringify(value));
const draft={travellers:[{person_id:'traveller',name:'Иван',source:{type:'person'}}],title:'Поездка',currency:'RUB',mode:'flexible',groups:[{id:'air',kind:'avia',title:'Авиа',options:[]}],packages:[]};
const token='a'.repeat(43);
const nodes=node=>Array.isArray(node)?node.flatMap(nodes):node?.props?[node,...nodes(node.props.children)]:[];
const text=node=>Array.isArray(node)?node.map(text).join(''):node?.props?text(node.props.children):typeof node==='string'?node:'';
function harness(payload=draft, publishError) {
 payload=clone(payload);
 for(const group of payload.groups)for(const option of group.options){option.requires??=[];option.excludes??=[];}
 const workspace={number:'KP-TEST',version:1,revision:0,stage:'draft',stage_label:'Черновик',draft:clone(payload),events:[],publications:[],selection:{option_ids:[]}};
 const cells=[workspace,clone(payload)],calls=[];let cursor=0;
 const useState=initial=>{const i=cursor++;if(!(i in cells))cells[i]=typeof initial==='function'?initial():initial;return[cells[i],value=>{cells[i]=typeof value==='function'?value(cells[i]):value;}];};
 const bindings={appendSearchOption,refreshProposalPerson,sameTravellerRoster,...model,publicationErrors,publishedProposalPath,useState,useRef:initial=>({current:initial}),useEffect(){},useDraftState:()=>[null,()=>{}],useDraftControls:()=>({clear(){}}),proposalContext:()=>({}),readableServiceTitle:value=>value,plural:()=>'',ufDateIso:value=>value,PICKER_KIND:{avia:'Авиа',hotel:'Гостиница'},servicesApi:{},resultsOf:value=>value,
  interactiveApi:{save:async(_id,_version,value)=>{calls.push('save');return{...workspace,version:2,draft:clone(value)};},publish:async()=>{calls.push('publish');if(publishError)throw new Error(publishError);return{...workspace,draft:clone(cells[1]),version:3,revision:1,public_token:token};}},
  publicQuote:async()=>{calls.push('public');return{number:'KP-TEST',payload:clone(cells[1])};},
  ...Object.fromEntries(['ProposalPeopleSection','ProposalAutoSearch','DraftCloseDialog','TripDateRangeField','ProposalPreview','Button','Drawer','ConfirmDialog','Field','Input','Select','UFDateField','ProposalRouteFields','ProposalChoices','UnifiedBindPicker'].map(name=>[name,name]))};
 const source=readFileSync(new URL('../src/modules/proposals/ui/InteractiveProposal.jsx',import.meta.url),'utf8').replace(/^import .*;\n/gm,'');
 const mod=new Module(import.meta.filename);mod.require=name=>name==='bindings'?bindings:require(name);
 mod._compile(babel.transformSync(`import React from 'react';import {${Object.keys(bindings)}} from 'bindings';${source}`,{filename:'proposal.jsx',presets:['next/babel'],configFile:false,babelrc:false,envName:'test'}).code,import.meta.filename);
 const render=()=>{cursor=0;return mod.exports.InteractiveProposal({proposalId:'p',onClose(){},ServicePicker:'ServicePicker',OrderPicker:'OrderPicker'});};
 const footer=()=>nodes(render().props.footer);
 return{render,footer,calls,button:label=>footer().find(n=>n.type==='Button'&&text(n)===label)};
}

test('empty sections are drafts, not publishable offers; zero prices remain valid',()=>{
 assert.match(publicationErrors(draft).join(' '),/Добавьте варианты/);
 const complete={...draft,groups:[{...draft.groups[0],options:[{id:'a',title:'Перелёт',price:0}]}]};
 assert.deepEqual(publicationErrors(complete),[]);
 assert.match(publicationErrors({...complete,groups:[...complete.groups,{id:'h',title:'Отели',options:[]}]}).join(' '),/«Отели»/);
 for(const price of ['',null,undefined,-1,'bad'])assert.ok(publicationErrors({...complete,groups:[{options:[{title:'Перелёт',price}]}]}).length);
 assert.ok(publicationErrors({...complete,title:''}).length);
 assert.ok(publicationErrors({...complete,mode:'packages'}).length);
});
test('only a real published revision can expose a customer link',()=>{
 for(const value of [null,{revision:0,public_token:token},{revision:1},{revision:1,public_token:'undefined'}])assert.equal(publishedProposalPath(value),'');
 assert.equal(publishedProposalPath({revision:1,public_token:token}),`/offer/${token}`);
});
test('an empty constructor leads directly into service selection instead of publishing an empty link',()=>{
 const h=harness();assert.equal(h.button('Создать ссылку для клиента'),undefined);
 h.button('Подобрать услуги').props.onClick();
 let picker=nodes(h.render()).find(n=>n.type==='ServicePicker');assert.ok(picker);assert.equal(picker.props.initialKind,'Авиа');
 assert.equal(picker.props.onAdd({kind:'avia',title:'Москва → Стамбул',currency:'RUB',cost:100,fee:0,offer:'offer'}),true);
 assert.ok(h.button('Создать ссылку для клиента'));assert.deepEqual(h.calls,[]);
});
test('invalid variant prices block publication and expose the error beside footer actions',()=>{
 const h=harness({...draft,groups:[{...draft.groups[0],options:[{id:'a',title:'Перелёт',price:''}]}]});
 h.button('Создать ссылку для клиента').props.onClick();
 assert.deepEqual(h.calls,[]);assert.match(text(h.render().props.footer),/стоимость каждой услуги/);
 assert.ok(!nodes(h.render()).some(n=>n.type==='ConfirmDialog'&&n.props.open));
});
test('publishing saves entered services, then verifies the public payload before announcing a usable link',async()=>{
 const previous=globalThis.window;globalThis.window={location:{origin:'https://example.test'}};
 try{
  const h=harness();h.button('Подобрать услуги').props.onClick();
  nodes(h.render()).find(n=>n.type==='ServicePicker').props.onAdd({kind:'avia',title:'Перелёт',currency:'RUB',cost:100,fee:0});
  h.button('Создать ссылку для клиента').props.onClick();
  const dialog=nodes(h.render()).find(n=>n.type==='ConfirmDialog'&&n.props.open);assert.ok(dialog);
  await dialog.props.onConfirm();assert.deepEqual(h.calls,['save','publish','public']);
  assert.match(text(h.render()),/Клиентская страница проверена/);
  assert.ok(nodes(h.render()).some(n=>n.type==='a'&&n.props.href===`https://example.test/offer/${token}`));
 }finally{if(previous===undefined)delete globalThis.window;else globalThis.window=previous;}
});
test('a rejected publication retains the constructor and reports failure instead of a fake link',async()=>{
 const h=harness({...draft,groups:[{...draft.groups[0],options:[{id:'a',title:'Перелёт',price:100}]}]},'Не удалось опубликовать');
 h.button('Создать ссылку для клиента').props.onClick();await nodes(h.render()).find(n=>n.type==='ConfirmDialog'&&n.props.open).props.onConfirm();
 assert.deepEqual(h.calls,['publish']);assert.match(text(h.render().props.footer),/Не удалось опубликовать/);
 assert.ok(!nodes(h.render()).some(n=>n.type==='a'&&n.props.href?.includes('/offer/')));
});


test('saving a corrected person keeps the constructor, search and existing services, while invalidating old price checks',()=>{
 const existing={...draft,route:'Москва → Стамбул',travel_start:'2026-12-09',travel_end:'2026-12-16',groups:[{id:'air',kind:'avia',title:'Авиа',options:[{id:'flight',title:'Рейс',price:100,offer:'offer',checked_at:'2026-12-01'}]}]};
 const h=harness(existing);
 nodes(h.render()).find(n=>n.type==='Button'&&text(n)==='Подобрать услуги').props.onClick();
 let picker=nodes(h.render()).find(n=>n.type==='ServicePicker');
 picker.props.onPersonUpdated({id:'traveller',full_name:'Иван',birth_date:'1990-02-15'});
 picker=nodes(h.render()).find(n=>n.type==='ServicePicker');
 assert.ok(picker);assert.equal(picker.props.tripContext.travellers[0].birth_date,'1990-02-15');
 assert.equal(picker.props.tripContext.route,existing.route);
 assert.equal(picker.props.items[0].id,'flight');assert.equal(picker.props.items[0].offer,'offer');
 assert.equal(picker.props.items[0].clear_check,true);assert.equal(picker.props.items[0].checked_at,null);
 assert.deepEqual(h.calls,[]);
});
