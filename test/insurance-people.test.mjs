import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire, Module } from 'node:module';
import { readFileSync } from 'node:fs';
import { insurancePerson, addInsurancePerson } from '../src/modules/services/insurance/insurance-search.js';
import { resolveHotelParticipants } from '../src/modules/services/hotels/guests.js';
const require = createRequire(import.meta.url), babel = require('next/dist/compiled/babel/core');
const nodes = (node) => Array.isArray(node) ? node.flatMap(nodes) : node?.props ? [node, ...nodes(node.props.children)] : [];
const content = (node) => Array.isArray(node) ? node.map(content).join(' ') : node?.props ? content(node.props.children) : typeof node === 'string' || typeof node === 'number' ? String(node) : '';

test('insured people reuse CRM identities, fill empty slots and never duplicate or mutate a card', () => {
  const card = { id: 'person-a', surname: 'Иванов', given_name: 'Пётр', middle_name: 'Сергеевич', birth_date: '1990-03-15' };
  const person = insurancePerson(card);
  assert.deepEqual(person, { person_id: 'person-a', name: 'Иванов Пётр Сергеевич', birth_date: '1990-03-15' });
  const initial = [{ birth_date: null }];
  const selected = addInsurancePerson(initial, card);
  assert.equal(selected.length, 1);
  assert.equal(selected[0].person_id, card.id);
  assert.equal(initial[0].birth_date, null);
  assert.equal(addInsurancePerson(selected, card), selected);
  const other = { id: 'person-b', full_name: 'Петрова Анна', birth_date: null };
  assert.equal(addInsurancePerson(selected, other).length, 2);
  const replaced = addInsurancePerson(selected, other, 0);
  assert.equal(replaced[0].person_id, 'person-b');
  assert.equal(replaced[0].birth_date, null, 'replacement must not retain the previous person birth date');
  assert.equal(card.birth_date, '1990-03-15');
  assert.equal(insurancePerson({ id: 'participant', person: 'crm-person', name: 'Гость', dob: '1991-01-01' }, true).person_id, 'crm-person');
  assert.equal(insurancePerson({ id: 'participant', name: 'Гость' }, true).person_id, null, 'an order participant id is not a CRM person id');
});

test('insured CRM people attach to an order using existing participants and create only missing links', async () => {
  const added = [];
  const ids = await resolveHotelParticipants('order', { insuredPersonIds: ['known', 'new', 'known'] }, { participants: async () => [{ id: 'participant-known', person: 'known' }], addParticipant: async (order, body) => { added.push({ order, ...body }); return { id: 'participant-new', ...body }; } });
  assert.deepEqual(ids, ['participant-known', 'participant-new']);
  assert.deepEqual(added, [{ order: 'order', person: 'new', role: 'passenger' }]);
});

function harness() {
  const values=[];let cursor=0;
  const props={open:true,travellers:[{birth_date:null}],onClose(){},onChange:rows=>{props.travellers=rows;}};
  const mod=new Module(import.meta.filename);
  mod.require=name=>name==='react'?{...require('react'),useState:initial=>{const i=cursor++;if(!(i in values))values[i]=initial;return[values[i],next=>values[i]=typeof next==='function'?next(values[i]):next];}}
    :name.includes('clients/index')?{PeoplePickerDrawer:'PeoplePickerDrawer'}:name.includes('insurance-search.js')?{addInsurancePerson}
    :name.includes('Overlays')?{Drawer:'Drawer'}:name.includes('DateFields')?{DateField:'DateField'}:name.includes('icons')?{Icon:'Icon'}
    :Object.fromEntries(['Button','Input','Field'].map(key=>[key,key]))[name.split('/').at(-1).replace('.jsx','')]?{[name.split('/').at(-1).replace('.jsx','')]:name.split('/').at(-1).replace('.jsx','')}:require(name);
  mod._compile(babel.transformSync(readFileSync(new URL('../src/modules/services/insurance/InsuranceTravellersDrawer.jsx',import.meta.url),'utf8'),{filename:'InsuranceTravellersDrawer.jsx',presets:['next/babel'],configFile:false,babelrc:false,envName:'test'}).code,import.meta.filename);
  return{props,render:()=>{cursor=0;return nodes(mod.exports.InsuranceTravellersDrawer(props));}};
}

test('insurance uses the shared multi-picker, preserves DOB/CRM IDs and keeps manual entry',()=>{
  const h=harness();let tree=h.render();
  tree.find(n=>n.type==='Button'&&n.props.children==='Из картотеки').props.onClick();
  const picker=h.render().find(n=>n.type==='PeoplePickerDrawer');
  assert.equal(picker.props.multiple,true);
  picker.props.onApply([{personId:'p1',name:'Иванов Пётр',person:{birth_date:'1990-03-15'}},{personId:'p2',name:'Иванова Анна',person:{birth_date:null}}]);picker.props.onClose();
  assert.equal(h.props.travellers.length,2);assert.equal(h.props.travellers[0].person_id,'p1');
  assert.equal(h.props.travellers[0].birth_date,'1990-03-15');
  tree=h.render();tree.find(n=>n.type==='DateField').props.onChange('1991-04-16');
  assert.equal(h.props.travellers[0].person_id,'p1');
  tree=h.render();assert.match(content(tree),/Укажите дату рождения для расчёта/);
  tree.find(n=>n.type==='Button'&&n.props.children==='Ввести вручную').props.onClick();
  assert.equal(h.props.travellers.length,3);
  assert.ok(h.render().some(n=>n.type==='Input'&&n.props.placeholder==='Фамилия Имя Отчество'));
});

test('replacement uses a single shared picker and cancellation leaves the insured roster unchanged',()=>{
  const h=harness();h.props.travellers=[{person_id:'p1',name:'Первый',birth_date:'1990-01-01'},{person_id:'p2',name:'Второй',birth_date:'1991-01-01'}];
  let tree=h.render();tree.find(n=>n.props.className==='flight-fare-rules-link').props.onClick();
  let picker=h.render().find(n=>n.type==='PeoplePickerDrawer');assert.equal(picker.props.multiple,false);assert.deepEqual(picker.props.excludeIds,['p2']);
  const initial=h.props.travellers;picker.props.onClose();assert.equal(h.props.travellers,initial);
  h.render().find(n=>n.props.className==='flight-fare-rules-link').props.onClick();picker=h.render().find(n=>n.type==='PeoplePickerDrawer');
  picker.props.onApply([{personId:'p3',name:'Третий',person:{birth_date:null}}]);
  assert.equal(h.props.travellers[0].person_id,'p3');assert.equal(h.props.travellers[0].birth_date,null);assert.equal(h.props.travellers[1].person_id,'p2');
});
