import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire, Module } from 'node:module';
import { readFileSync } from 'node:fs';
import * as context from '../src/modules/clients/model/people-picker-context.js';
import * as model from '../src/modules/clients/model/people-selection.js';
const require=createRequire(import.meta.url),babel=require('next/dist/compiled/babel/core');
const nodes=n=>Array.isArray(n)?n.flatMap(nodes):n?.props?[n,...nodes(n.props.children)]:[];

test('people identity is shared across company employees, CRM cards and order participants',()=>{
  const person={id:'person-1',full_name:'Иванов Пётр',birth_date:'1990-01-01'};
  const employee=model.peopleOption({id:'employee-1',person:'person-1',person_detail:person,department:'department-1'});
  const participant=model.peopleOption({id:'participant-1',person:'person-1',person_name:person.full_name},{participant:true});
  assert.equal(employee.id,person.id);assert.equal(participant.id,person.id);
  assert.equal(participant.participantId,'participant-1');
  assert.equal(model.uniquePeople([employee,participant,model.peopleOption(person)]).length,1);
  const anonymous=model.peopleOption({id:'participant-2',guest_snapshot:{name:'Без карточки'}},{participant:true});
  assert.equal(anonymous.personId,null);assert.equal(anonymous.id,'participant:participant-2');
  assert.equal(anonymous.name,'Без карточки');
  assert.equal(model.filterPeople([employee], 'петр', 'department-1').length,1);
  assert.equal(model.filterPeople([employee], '', 'other-department').length,0);
  assert.deepEqual(model.selectPeople([], [employee,participant], {max:1}).map(p=>p.id),['person-1']);
});

function text(tree) { if (tree == null || tree === false) return ''; if (Array.isArray(tree)) return tree.map(text).join(''); if (typeof tree !== 'object') return String(tree); return text(tree.props?.children); }

function harness(extra={}) {
  const values=[],deps=[],cleanups=[],effects=[];let cursor=0;const applied=[],calls=[];
  const persons=Array.from({length:35},(_,i)=>({id:`person-${i}`,full_name:`Иванов Пётр ${i}`,birth_date:'1990-01-01'}));
  const props={open:true,onClose:()=>{props.open=false;},onApply:rows=>applied.push(rows),...extra};
  const useState=initial=>{const i=cursor++;if(!(i in values))values[i]=typeof initial==='function'?initial():initial;return[values[i],value=>values[i]=typeof value==='function'?value(values[i]):value];};
  const useRef=initial=>useState({current:initial})[0];
  const react={...require('react'),useState,useRef,useEffect:(fn,conditions)=>{const i=cursor++;if(!deps[i]||conditions.some((v,j)=>v!==deps[i][j])){deps[i]=conditions;effects.push(()=>{cleanups[i]?.();cleanups[i]=fn();});}}};
  const mod=new Module(import.meta.filename);mod.require=n=>n==='react'?react:n==='../api.js'?{clientsApi:{persons:async()=>{calls.push('persons');return persons;}}}:n.includes('companies/api')?{travelPolicyApi:{list:async()=>[]},companiesApi:{companies:async()=>[{id:'company-1',legal_name:'Компания'}],createCompanyEmployee:async(id,body)=>{calls.push(['attach',id,body]);return{id:'new-employee',department:body.department};},companyDepartments:async()=>[{id:'dep-1',name:'Руководство'},{id:'dep-2',name:'Финансы'}],companyEmployees:async()=>persons.slice(0,4).map((person,i)=>({id:`employee-${i}`,person:person.id,person_detail:person,department:i<2?'dep-1':'dep-2'}))}}:n.includes('orders/api')?{ordersApi:{all:async()=>[{id:'order-1',number:'ORD-000001'}],participants:async()=>[{id:'participant-0',person:'person-0',person_name:persons[0].full_name},{id:'anonymous',guest_snapshot:{name:'Без карточки'}}]}}:n.includes('people-selection')?model:n.includes('people-picker-context')?context:n.includes('client.js')?{resultsOf:data=>data.results||data}:n.includes('EntityCreationContext')?{useEntityCreation:()=>extra.createEntity || null}:n.includes('Overlays')?{Drawer:'Drawer',ConfirmDialog:'ConfirmDialog'}:n.includes('icons')?{Icon:'Icon'}:['Button','Field','Select','Combobox','SearchBox'].some(k=>n.endsWith(`/${k}.jsx`))?{[n.split('/').at(-1).slice(0,-4)]:n.split('/').at(-1).slice(0,-4)}:require(n);
  mod._compile(babel.transformSync(readFileSync(new URL('../src/modules/clients/ui/PeoplePickerDrawer.jsx',import.meta.url),'utf8'),{filename:'PeoplePickerDrawer.jsx',presets:['next/babel'],configFile:false,babelrc:false,envName:'test'}).code,import.meta.filename);
  const render=()=>{cursor=0;return mod.exports.PeoplePickerDrawer(props);};
  const settle=async()=>{for(let i=0;i<4;i++){render();effects.splice(0).forEach(fn=>fn());await new Promise(setImmediate);}return render();};
  const elements=()=>nodes(render());
  return{render,elements,settle,props,applied,calls,persons,mode:label=>elements().find(n=>n.props.role==='tab'&&n.props.children===label).props.onClick(),rows:()=>elements().filter(n=>n.props.className?.startsWith('people-picker-row'))};
}

test('organization and department filtering preserve temporary choices across sources; cancel applies nothing',async()=>{
  const h=harness({companyId:'company-1',maxSelected:2});await h.settle();
  assert.equal(h.rows().length,4);
  h.elements().find(n=>n.type==='Combobox'&&n.props['aria-label']==='Подразделение / отдел').props.onChange('dep-2');
  assert.equal(h.rows().length,2);
  h.elements().find(n=>n.type==='input'&&n.props.type==='checkbox').props.onChange();
  assert.equal(nodes(h.render().props.footer).find(n=>n.props.className==='people-picker-total').props.children.join(''),'Выбрано: 2 из 2');
  h.mode('Физ. лицо');await h.settle();assert.equal(h.rows().length,30);
  h.elements().find(n=>n.type==='SearchBox').props.onChange('петр 2');
  assert.ok(h.rows().every(row=>nodes(row).some(n=>n.type==='strong'&&text(n).includes('2'))));
  nodes(h.render().props.footer).find(n=>n.type==='Button'&&n.props.children==='Отмена').props.onClick();
  assert.equal(h.applied.length,0);
});

test('mass selection respects limits, excludes existing people and applies exact CRM IDs',async()=>{
  const h=harness({maxSelected:3,excludeIds:['person-0']});await h.settle();
  h.elements().find(n=>n.type==='input'&&n.props.type==='checkbox').props.onChange();
  await nodes(h.render().props.footer).filter(n=>n.type==='Button').at(-1).props.onClick();
  assert.deepEqual(h.applied[0].map(row=>row.personId),['person-1','person-2','person-3']);
  assert.equal(h.props.open,false);
});

test('order source retains participant identity, disables anonymous entries and cannot change parent without Apply',async()=>{
  const h=harness({orderId:'order-1',multiple:false});await h.settle();
  assert.equal(h.rows().length,2);
  const anonymous=nodes(h.rows()[1]).find(n=>n.type==='input');assert.equal(anonymous.props.disabled,true);
  nodes(h.rows()[0]).find(n=>n.type==='input').props.onChange();
  assert.equal(h.applied.length,0);
  await nodes(h.render().props.footer).filter(n=>n.type==='Button').at(-1).props.onClick();
  assert.equal(h.applied[0][0].personId,'person-0');
  assert.equal(h.applied[0][0].participantId,'participant-0');
});

test('failed apply keeps selected people and the drawer open for a safe retry',async()=>{
  const h=harness({onApply:async()=>{throw new Error('Не удалось сохранить участника');}});await h.settle();
  nodes(h.rows()[0]).find(n=>n.type==='input').props.onChange();
  await nodes(h.render().props.footer).filter(n=>n.type==='Button').at(-1).props.onClick();
  assert.equal(h.props.open,true);
  assert.ok(h.elements().some(n=>n.type==='p'&&n.props.children==='Не удалось сохранить участника'));
  assert.equal(nodes(h.rows()[0]).find(n=>n.type==='input').props.checked,true);
});


test('a single selection can be replaced without clearing the existing person first',async()=>{
  const h=harness({multiple:false,value:[{id:'person-0',full_name:'Иванов Пётр 0'}]});await h.settle();
  const replacement=nodes(h.rows()[1]).find(n=>n.type==='input');
  assert.equal(replacement.props.disabled,false);
  replacement.props.onChange();
  await nodes(h.render().props.footer).filter(n=>n.type==='Button').at(-1).props.onClick();
  assert.deepEqual(h.applied[0].map(row=>row.personId),['person-1']);
});

test('room composition can explicitly apply an empty selection',async()=>{
  const h=harness({minSelected:0,maxSelected:2,value:[{id:'person-0',full_name:'Иванов Пётр 0'}]});await h.settle();
  nodes(h.rows()[0]).find(n=>n.type==='input').props.onChange();
  const apply=nodes(h.render().props.footer).filter(n=>n.type==='Button').at(-1);
  assert.equal(apply.props.disabled,false);await apply.props.onClick();
  assert.deepEqual(h.applied,[[]]);
});

test('opening a custom person editor keeps pending room choices until Apply',async()=>{
  let created=0;
  const h=harness({onCreate:()=>created++});await h.settle();
  nodes(h.rows()[0]).find(n=>n.type==='input').props.onChange();
  h.elements().find(n=>n.type==='Button'&&n.props['aria-label']==='Добавить человека').props.onClick();
  assert.equal(created,1);assert.equal(h.props.open,true);assert.equal(h.applied.length,0);
  assert.equal(nodes(h.rows()[0]).find(n=>n.type==='input').props.checked,true);
});


test('KP keeps selections between departments but locks another organization/order until cleared',async()=>{
  const h=harness({companyId:'company-1',allowMixedSources:false});await h.settle();
  nodes(h.rows()[0]).find(n=>n.type==='input').props.onChange();
  assert.equal(h.elements().find(n=>n.props.role==='tab'&&n.props.children==='Заказ').props.disabled,true);
  assert.equal(h.elements().find(n=>n.type==='Combobox'&&n.props['aria-label']==='Организация').props.disabled,true);
  const dept=h.elements().find(n=>n.type==='Combobox'&&n.props['aria-label']==='Подразделение / отдел');
  assert.equal(dept.props.disabled,false);dept.props.onChange('dep-2');
  nodes(h.rows()[0]).find(n=>n.type==='input').props.onChange();
  await nodes(h.render().props.footer).filter(n=>n.type==='Button').at(-1).props.onClick();
  assert.deepEqual(h.applied[0].map(row=>row.personId),['person-0','person-2']);
  assert.ok(h.applied[0].every(row=>row.selectionSource.id==='company-1'));
});

test('new physical person is selected in-place and Apply preserves their real ID',async()=>{
  let callback;
  const h=harness({createEntity:(mode,done)=>{assert.equal(mode,'person');callback=done;},allowMixedSources:false});await h.settle();
  nodes(h.rows()[0]).find(n=>n.type==='input').props.onChange();
  h.elements().find(n=>n.type==='Button'&&n.props['aria-label']==='Добавить человека').props.onClick();
  await callback({id:'new-person',full_name:'Новый Человек'});
  assert.equal(h.props.open,true);
  await nodes(h.render().props.footer).filter(n=>n.type==='Button').at(-1).props.onClick();
  assert.deepEqual(h.applied[0].map(row=>row.personId),['person-0','new-person']);
  assert.equal(h.applied[0][1].selectionSource.type,'person');
});

test('fixed company prevents choosing other sources before selection and after clearing all employees',async()=>{
  const h=harness({fixedCompanyId:'company-1',allowMixedSources:false,minSelected:0});await h.settle();
  assert.equal(h.elements().filter(n=>n.props.role==='tab').length,0);
  assert.equal(h.calls.includes('persons'),false);
  assert.equal(h.elements().find(n=>n.type==='Combobox'&&n.props['aria-label']==='Организация').props.disabled,true);
  nodes(h.rows()[0]).find(n=>n.type==='input').props.onChange();
  h.elements().find(n=>n.type==='Button'&&text(n)==='Снять весь выбор').props.onClick();
  assert.equal(h.elements().find(n=>n.type==='Combobox'&&n.props['aria-label']==='Организация').props.disabled,true);
  assert.equal(h.elements().filter(n=>n.props.role==='tab').length,0);
});

test('fixed company restores only actual employees and makes exclusions explicit before Apply',async()=>{
  const h=harness({fixedCompanyId:'company-1',allowMixedSources:false,value:[{id:'person-0',personId:'person-0',source:{type:'person'}},{id:'person-34',personId:'person-34',source:{type:'person'}}]});
  await h.settle();
  assert.match(text(h.render()),/В прежнем составе есть люди вне выбранной компании: 1/);
  await nodes(h.render().props.footer).filter(n=>n.type==='Button').at(-1).props.onClick();
  assert.deepEqual(h.applied[0].map(row=>row.personId),['person-0']);
  assert.equal(h.applied[0][0].selectionSource.id,'company-1');
});


test('a newly created person is attached to the fixed company and selected department',async()=>{
  let callback;
  const h=harness({fixedCompanyId:'company-1',allowMixedSources:false,createEntity:(kind,done)=>{assert.equal(kind,'person');callback=done;}});
  await h.settle();
  h.elements().find(n=>n.type==='Combobox'&&n.props['aria-label']==='Подразделение / отдел').props.onChange('dep-2');
  h.elements().find(n=>n.type==='Button'&&n.props['aria-label']==='Добавить человека').props.onClick();
  await callback({id:'new-person',full_name:'Новый Сотрудник'});
  assert.deepEqual(h.calls.find(row=>row[0]==='attach'),['attach','company-1',{person:'new-person',department:'dep-2',status:'active'}]);
  await nodes(h.render().props.footer).filter(n=>n.type==='Button').at(-1).props.onClick();
  assert.equal(h.applied[0][0].selectionSource.id,'company-1');
  assert.equal(h.applied[0][0].departmentId,'dep-2');
});

test('Only selected ignores department and query, and unselected card editing never selects it',async()=>{
 let callback,editOptions;
 const h=harness({companyId:'company-1',createEntity:(_kind,done,options)=>{callback=done;editOptions=options;}});await h.settle();
 nodes(h.rows()[0]).find(n=>n.type==='input').props.onChange();
 h.elements().find(n=>n.type==='Combobox'&&n.props['aria-label']==='Подразделение / отдел').props.onChange('dep-2');
 h.elements().find(n=>n.type==='SearchBox').props.onChange('нет совпадений');
 assert.equal(h.rows().length,0);
 h.elements().find(n=>n.props.className==='people-picker-view').props.onClick();
 assert.equal(h.rows().length,1);
 h.elements().find(n=>n.props.className==='people-picker-view active').props.onClick();
 h.elements().find(n=>n.type==='SearchBox').props.onChange('');
 const unselected=h.rows()[0];nodes(unselected).find(n=>n.type==='Button'&&n.props.icon==='edit').props.onClick();
 assert.equal(editOptions.personId,'person-2');
 await callback({id:'person-2',full_name:'Исправленные данные',birth_date:'1980-01-01'});
 assert.equal(nodes(h.rows()[0]).find(n=>n.type==='input').props.checked,false);
 assert.match(text(h.rows()[0]),/Исправленные данные/);
 await nodes(h.render().props.footer).filter(n=>n.type==='Button').at(-1).props.onClick();
 assert.deepEqual(h.applied[0].map(row=>row.personId),['person-0']);
});

test('creating a company carries the typed INN and keeps the passenger picker open',async()=>{
 let options,callback;
 const h=harness({companyId:'company-1',createEntity:(kind,done,settings)=>{assert.equal(kind,'company');callback=done;options=settings;}});await h.settle();
 h.elements().find(n=>n.type==='Combobox'&&n.props['aria-label']==='Организация').props.onQueryChange('7701234567');
 h.elements().find(n=>n.type==='Button'&&n.props['aria-label']==='Добавить организацию').props.onClick();
 assert.deepEqual(options.defaults,{inn:'7701234567'});
 await callback({id:'company-new',legal_name:'Новая компания',tax_id:'7701234567'});
 assert.equal(h.props.open,true);
 assert.equal(h.elements().find(n=>n.type==='Combobox'&&n.props['aria-label']==='Организация').props.value,'company-new');
});
