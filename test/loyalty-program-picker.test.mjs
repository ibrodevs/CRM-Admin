import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire,Module} from 'node:module';
import {readFileSync} from 'node:fs';
import {LOYALTY_PROGRAMS, LOYALTY_PROGRAM_TYPES, loyaltyProgramType, searchLoyaltyPrograms, customLoyaltyProgram} from '../src/shared/lib/loyalty-programs.js';
import {saveLoyaltyCards} from '../src/shared/lib/loyalty.js';
const require=createRequire(import.meta.url),babel=require('next/dist/compiled/babel/core');
const nodes=node=>Array.isArray(node)?node.flatMap(nodes):node?.props?[node,...nodes(node.props.children)]:[];
const text=node=>Array.isArray(node)?node.map(text).join(''):node?.props?text(node.props.children):typeof node==='string'?node:'';
function picker(props={}) {
 const cells=[],changes=[];let cursor=0;
 const react={...require('react'),useRef:()=>({current:null}),useState:initial=>{const i=cursor++;if(!(i in cells))cells[i]=initial;return[cells[i],value=>{cells[i]=typeof value==='function'?value(cells[i]):value;}];}};
 const mod=new Module(import.meta.filename);
 mod.require=name=>name.includes('runtime/')?require(name):name==='react'?react:name.endsWith('loyalty-programs.js')?{LOYALTY_PROGRAMS,LOYALTY_PROGRAM_TYPES,searchLoyaltyPrograms,customLoyaltyProgram,loyaltyProgramType}:Object.fromEntries(['Drawer','Button','SearchBox','Select','Input','Field','Icon'].map(name=>[name,name]));
 mod._compile(babel.transformSync(readFileSync(new URL('../src/shared/ui/LoyaltyProgramField.jsx',import.meta.url),'utf8'),{filename:'picker.jsx',presets:['next/babel'],configFile:false,babelrc:false,envName:'test'}).code,import.meta.filename);
 const render=()=>{cursor=0;return mod.exports.LoyaltyProgramField({...props,onChange:value=>changes.push(value)});};
 const all=()=>nodes(render());
 const open=()=>all().find(node=>node.type==='button'&&node.props['aria-haspopup']==='dialog').props.onClick();
 return{render,all,open,changes};
}
test('program search combines type and name and preserves an existing custom program',()=>{
 assert.deepEqual(searchLoyaltyPrograms('S7','hotel'),[]);
 assert.equal(searchLoyaltyPrograms('bonvoy','hotel')[0].program_type,'hotel');
 assert.equal(searchLoyaltyPrograms('ржд','rail')[0].name,'РЖД Бонус');
 assert.equal(searchLoyaltyPrograms('legacy','other',{name:'Legacy program',program_type:'other'}).length,1);
 assert.equal(customLoyaltyProgram('   ','other'),null);
 assert.equal(customLoyaltyProgram('X','invalid'),null);
 assert.deepEqual(customLoyaltyProgram(' Моя программа ','hotel'),{name:'Моя программа',program_type:'hotel',type:'Отель'});
});
test('the drawer filters hotel programs and returns the chosen name and type together',()=>{
 const h=picker();h.open();
 assert.equal(h.all().find(n=>n.type==='Drawer').props.open,true);
 h.all().find(n=>n.type==='button'&&text(n)==='Отели').props.onClick();
 assert.ok(!h.all().some(n=>n.type==='button'&&text(n).includes('S7 Priority')));
 h.all().find(n=>n.type==='SearchBox').props.onChange('bonvoy');
 h.all().find(n=>n.type==='button'&&text(n).includes('Marriott Bonvoy')).props.onClick();
 assert.equal(h.changes[0].program_type,'hotel');assert.equal(h.changes[0].name,'Marriott Bonvoy');
 assert.equal(h.all().find(n=>n.type==='Drawer').props.open,false);
});
test('closing a program search never changes the card and manual programs require an explicit choice',()=>{
 const h=picker({value:'РЖД Бонус',programType:'rail'});h.open();
 h.all().find(n=>n.type==='SearchBox').props.onChange('Несуществующая');
 h.all().find(n=>n.type==='Drawer').props.onClose();assert.deepEqual(h.changes,[]);
 h.open();h.all().find(n=>n.type==='Button'&&text(n)==='Программы нет в списке').props.onClick();
 assert.equal(h.all().find(n=>n.type==='Button'&&text(n)==='Выбрать программу').props.disabled,true);
 h.all().find(n=>n.type==='Input').props.onChange({target:{value:'Клуб путешественников'}});
 h.all().find(n=>n.type==='Select').props.onChange({target:{value:'other'}});
 h.all().find(n=>n.type==='Button'&&text(n)==='Выбрать программу').props.onClick();
 assert.deepEqual(h.changes,[{name:'Клуб путешественников',program_type:'other',type:'Другая программа'}]);
});
test('the selected program type and an existing card number reach the save API unchanged',async()=>{
 const program=searchLoyaltyPrograms('РЖД','rail')[0],calls=[];
 const card={provider:program.name,program_type:program.program_type,number:'ABC123'};
 await saveLoyaltyCards({personLoyaltyCards:async()=>[],addPersonLoyaltyCard:async(id,body)=>{calls.push([id,body]);return{id:'saved'};}},'person',[card]);
 assert.equal(calls[0][1].provider,'РЖД Бонус');assert.equal(calls[0][1].program_type,'rail');assert.equal(calls[0][1].number,'ABC123');
});
