import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire, Module } from 'node:module';
import { proposalTravellerIssues } from '../src/modules/proposals/model/travellers.js';
const require=createRequire(import.meta.url), babel=require('next/dist/compiled/babel/core');
const nodes=n=>Array.isArray(n)?n.flatMap(nodes):n?.props?[n,...nodes(n.props.children)]:[];
function mount(file,name,props,bindings){
 const cells=[],deps=[],effects=[],cleanups=[];let cursor=0;
 const react={...require('react'),useState:initial=>{const i=cursor++;if(!(i in cells))cells[i]=typeof initial==='function'?initial():initial;return[cells[i],value=>cells[i]=typeof value==='function'?value(cells[i]):value];},useEffect:(fn,keys)=>{const i=cursor++;if(!deps[i]||keys.some((v,j)=>v!==deps[i][j])){deps[i]=keys;effects.push(()=>{cleanups[i]?.();cleanups[i]=fn();});}}};
 const source=readFileSync(new URL(file,import.meta.url),'utf8').replace(/^import .*;\n/gm,'');
 const mod=new Module(import.meta.filename);mod.require=n=>n==='react'?react:n==='bindings'?bindings:require(n);
 mod._compile(babel.transformSync(`import React,{useState,useEffect} from 'react';import {${Object.keys(bindings)}} from 'bindings';${source}`,{filename:'editor.jsx',presets:['next/babel'],configFile:false,babelrc:false,envName:'test'}).code,import.meta.filename);
 const render=()=>{cursor=0;return mod.exports[name](props);};
 const settle=async()=>{for(let i=0;i<3;i++){render();effects.splice(0).forEach(fn=>fn());await new Promise(setImmediate);}return render();};
 return{render,settle};
}

test('passenger errors open only the matching unified person card and preserve the underlying workflow on cancel',()=>{
 let updates=0;
 const h=mount('../src/modules/proposals/ui/ProposalTravellerValidation.jsx','ProposalTravellerValidation',{
   error:'Укажите дату рождения: Иван',travellers:[{person_id:'missing',name:'Иван'},{person_id:'valid',name:'Анна',birth_date:'1990-01-01'}],date:'2026-12-09',onPersonUpdated:()=>updates++
 },{proposalTravellerIssues,PersonEditDrawer:'PersonEditDrawer',Button:'Button'});
 let buttons=nodes(h.render()).filter(n=>n.type==='Button');assert.equal(buttons.length,1);
 assert.equal(buttons[0].props['aria-label'],'Исправить данные: Иван');buttons[0].props.onClick();
 let editor=nodes(h.render()).find(n=>n.type==='PersonEditDrawer');assert.equal(editor.props.personId,'missing');
 editor.props.onSaved({id:'missing',birth_date:'1990-02-15'});assert.equal(updates,1);
 editor.props.onClose();assert.equal(nodes(h.render()).some(n=>n.type==='PersonEditDrawer'),false);
});

function personEditor({loadFails=false,saveFails=false}={}){
 const calls=[];let savedBody, loads=0;
 const raw={id:'person-id',full_name:'Составная фамилия Имя Отчество',surname:'Составная фамилия',given_name:'Имя',middle_name:'Отчество',latin_surname:'SURNAME',latin_given_name:'NAME',birth_date:null,email:'person@example.invalid'};
 const api={person:async id=>{calls.push(['load',id]);if(loadFails&&loads++===0)throw new Error('Нет связи');return raw;},updatePerson:async(id,body)=>{calls.push(['patch',id]);if(saveFails)throw new Error('Сохранение отклонено');savedBody=body;Object.assign(raw,body);return{...raw,...body};}};
 const h=mount('../src/modules/clients/ui/PersonEditDrawer.jsx','PersonEditDrawer',{personId:'person-id',requireBirthDate:true,onClose:()=>calls.push('close'),onSaved:value=>calls.push(['saved',value.birth_date])},{ufDateIso:value=>value,clientsApi:api,UnifiedPersonDrawer:'UnifiedPersonDrawer',ufFromClient:value=>({...value,latLast:value.source.latin_surname,latFirst:value.source.latin_given_name}),personPayloadFromUnified:form=>({surname:form.lastName,given_name:form.firstName,birth_date:form.dob,documents:form.documents}),Drawer:'Drawer',Button:'Button',validateLoyaltyCards:()=>{},savePersonDocuments:async()=>calls.push('documents'),saveLoyaltyCards:async()=>calls.push('cards')});
 return{...h,calls,body:()=>savedBody};
}

test('the editor loads fresh person data, saves by person ID and notifies the search before closing',async()=>{
 const h=personEditor();assert.equal(h.render().type,'Drawer');
 await h.settle();const editor=h.render();assert.equal(editor.type,'UnifiedPersonDrawer');
 assert.match(editor.props.validate({dob:''}).dob,/дату рождения/);assert.deepEqual(editor.props.validate({dob:'1990-02-15'}),{});
 assert.equal(editor.props.mode,'edit');assert.equal(editor.props.showDraftNotice,false);
 assert.equal(editor.props.initial.lastName,'Составная фамилия');
 await editor.props.onSave({...editor.props.initial,dob:'1990-02-15',documents:[],loyaltyCards:[]});
 assert.equal(h.body().birth_date,'1990-02-15');assert.deepEqual(h.calls,[['load','person-id'],['patch','person-id'],'documents','cards',['load','person-id'],['saved','1990-02-15'],'close']);
});

test('failed loading is retryable and failed saving neither closes the editor nor announces updated passenger data',async()=>{
 const load=personEditor({loadFails:true});await load.settle();
 assert.equal(load.render().type,'Drawer');nodes(load.render()).find(n=>n.type==='Button').props.onClick();await load.settle();
 assert.equal(load.render().type,'UnifiedPersonDrawer');assert.ok(!load.calls.includes('close'));
 const save=personEditor({saveFails:true});await save.settle();const editor=save.render();
 await assert.rejects(editor.props.onSave({...editor.props.initial,dob:'1990-02-15',documents:[],loyaltyCards:[]}),/Сохранение отклонено/);
 assert.deepEqual(save.calls,[['load','person-id'],['patch','person-id']]);
});
