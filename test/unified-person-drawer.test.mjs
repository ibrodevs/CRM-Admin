import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire, Module } from 'node:module';
import { readFileSync } from 'node:fs';
const require=createRequire(import.meta.url),babel=require('next/dist/compiled/babel/core');
const source=readFileSync(new URL('../src/modules/clients/ui/UnifiedForms.jsx',import.meta.url),'utf8');
const between=(start,end)=>source.slice(source.indexOf(start),source.indexOf(end,source.indexOf(start)));
const nodes=n=>Array.isArray(n)?n.flatMap(nodes):n?.props?[n,...nodes(n.props.children)]:[];

function mount(restored) {
  let cursor=0;const cells=[],deps=[],effects=[],saved=[],alerts=[];
  const state=initial=>{const i=cursor++;if(!(i in cells))cells[i]=typeof initial==='function'?initial():initial;return[cells[i],value=>cells[i]=typeof value==='function'?value(cells[i]):value];};
  const react={...require('react'),useState:state,useRef:value=>state({current:value})[0],useEffect:(fn,keys)=>{const i=cursor++;if(!deps[i]||keys.some((value,j)=>value!==deps[i][j])){deps[i]=keys;effects.push(fn);}}};
  const bindings={
    useDraftState:(_,field,initial)=>state(field==='p'?structuredClone(restored):initial),useDraftControls:()=>({has:()=>true,clear:()=>{}}),useToast:()=>message=>alerts.push(message),
    clientsApi:{personDocuments:async()=>[{id:'doc-1',type:'foreign_passport',number_masked:'***123',expires_at:'2030-01-01'}],personLoyaltyCards:async()=>[{id:'card-1',provider:'Old program',number:'1'}]},
    ufBlankPerson:()=>({}),ufFromClient:value=>value,ufValidatePerson:()=>({}),ufToClient:value=>value,UF_INTAKE_DOC_LABELS:{foreign_passport:'Загранпаспорт'},
    Drawer:'Drawer',ConfirmDialog:'ConfirmDialog',UnifiedPersonFields:'UnifiedPersonFields',UnifiedPersonIntake:'UnifiedPersonIntake',Button:'Button',Field:'Field',Select:'Select',Input:'Input',UFDateField:'UFDateField'
  };
  const mod=new Module(import.meta.filename);mod.require=n=>n==='react'?react:n==='bindings'?bindings:require(n);
  const code=`import React,{useState,useEffect,useRef} from 'react';import {${Object.keys(bindings)}} from 'bindings';${between('function ufMergePersonRecords(', 'function ufDateFromRecognized(')}\n${between('function UnifiedPersonDrawer(', 'function ufBlankDoc(')}\nexport {UnifiedPersonDrawer};`;
  mod._compile(babel.transformSync(code,{filename:'person.jsx',presets:['next/babel'],configFile:false,babelrc:false,envName:'test'}).code,import.meta.filename);
  const render=()=>{cursor=0;return mod.exports.UnifiedPersonDrawer({open:true,mode:'edit',initial:{id:'person-1'},onClose:()=>{},onSave:form=>saved.push(form)});};
  const settle=async()=>{render();effects.splice(0).forEach(fn=>fn());await new Promise(setImmediate);return render();};
  return{render,settle,saved,alerts};
}

test('nested person card opens and loading stored records preserves unsaved document and loyalty edits',async()=>{
  const edited={id:'doc-1',docNo:'NEW123',docType:'Загранпаспорт',_changed:true,_numberChanged:true};
  const archived={id:'card-1',provider:'New program',status:'archived',_changed:true};
  const fresh={docNo:'NEW456',docType:'Загранпаспорт'};
  const h=mount({firstName:'Иван',lastName:'Иванов',documents:[edited,fresh],loyaltyCards:[archived]});
  assert.ok(nodes(h.render()).some(n=>n.type==='Drawer'));
  const tree=await h.settle(),fields=nodes(tree).find(n=>n.type==='UnifiedPersonFields');
  assert.deepEqual(fields.props.value.documents,[edited,fresh]);
  assert.deepEqual(fields.props.value.loyaltyCards,[archived]);
  const drawer=nodes(tree).find(n=>n.type==='Drawer');
  await nodes(drawer.props.footer).find(n=>n.type==='Button'&&n.props.icon==='check').props.onClick();
  assert.equal(h.saved.length,1);assert.deepEqual(h.saved[0].documents,[edited,fresh]);assert.deepEqual(h.alerts,[]);
});

test('stored document summaries load into an unchanged person card',async()=>{
  const h=mount({firstName:'Иван',lastName:'Иванов',documents:[],loyaltyCards:[]});
  const fields=nodes(await h.settle()).find(n=>n.type==='UnifiedPersonFields');
  assert.equal(fields.props.value.documents[0].docNo,'***123');
  assert.equal(fields.props.value.loyaltyCards[0].provider,'Old program');
});
