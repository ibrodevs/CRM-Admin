import test from 'node:test';
import assert from 'node:assert/strict';
import { proposalTravellers, travellerPeople, proposalPassengerCounts, proposalTravellerIssues, refreshProposalPerson } from '../src/modules/proposals/model/travellers.js';
import { peopleOption } from '../src/modules/clients/model/people-selection.js';
import { proposalSearchPlan } from '../src/modules/proposals/model/auto-search.js';
import { publicationErrors } from '../src/modules/proposals/model/publication.js';

test('round-trip through the shared picker preserves person IDs and original source; duplicates collapse',()=>{
 const rows=[{personId:'p',name:'Иван',birthDate:'1990-01-01',selectionSource:{type:'organization',id:'company',department_id:'dep'}},{personId:'p',name:'Иван',selectionSource:{type:'order',id:'order'}}];
 const selected=proposalTravellers(rows);assert.equal(selected.length,1);
 const restored=travellerPeople(selected).map(row=>peopleOption(row));
 assert.equal(restored[0].personId,'p');assert.equal(restored[0].selectionSource.type,'organization');
 assert.deepEqual(proposalTravellers(restored),selected);
});

test('passenger categories follow age on the trip date; unknown DOB never becomes one adult',()=>{
 const roster=[{name:'Взрослый',birth_date:'1990-01-01'},{name:'Ребёнок',birth_date:'2020-01-01'},{name:'Младенец',birth_date:'2026-01-01'}];
 assert.deepEqual(proposalPassengerCounts(roster,'2026-12-10'),{adt:1,chd:1,infNoSeat:1,infSeat:0,special:{},subsidized:{}});
 assert.throws(()=>proposalPassengerCounts([{name:'Без даты'}],'2026-12-10'),/дату рождения/);
 assert.throws(()=>proposalPassengerCounts([{birth_date:'2026-02-30'}],'2026-12-10'),/Проверьте/);
});

test('search and publication use the roster, never recipient or a stale count',()=>{
 const trip={title:'КП',route:'Москва → Стамбул',travel_start:'2026-12-10',travel_end:'2026-12-12',currency:'RUB',groups:[{kind:'avia',options:[]},{kind:'hotel',options:[]}],travellers:[{name:'Один',birth_date:'1990-01-01'},{name:'Два',birth_date:'1991-01-01'}]};
 const plan=proposalSearchPlan(trip,{adults:1});assert.equal(plan[0].criteria.adults,2);assert.equal(plan[1].criteria.guests,2);
 assert.throws(()=>proposalSearchPlan({...trip,travellers:[]}),/командируемых/);
 assert.match(publicationErrors({...trip,travellers:[]}).join(' '),/командируемого/);
 assert.throws(()=>proposalSearchPlan({...trip,travellers:[...trip.travellers,{name:'Ребёнок',birth_date:'2020-01-01'}]}),/ручной подбор/);
});

test('hotel rooms start with selected guests instead of an unrelated pair and retain child ages', async()=>{
 const {hotelRoomsForPeople}=await import('../src/modules/services/hotels/guests.js');
 assert.deepEqual(hotelRoomsForPeople([{dob:'1990-01-01'}],'2026-12-10'),[{adults:1,childrenAges:[]}]);
 assert.deepEqual(hotelRoomsForPeople([{dob:'1990-01-01'},{dob:'1991-01-01'},{dob:'2020-01-01'}],'2026-12-10'),[{adults:2,childrenAges:[6]}]);
 assert.deepEqual(hotelRoomsForPeople([{},{},{}],'2026-12-10'),[{adults:2,childrenAges:[]},{adults:1,childrenAges:[]}]);
});


test('validation identifies every affected person, without confusing missing travel dates with passenger errors',()=>{
 const people=[{person_id:'a',name:'Без даты'},{person_id:'b',name:'Неверная дата',birth_date:'2026-02-30'},{person_id:'c',name:'Готовый',birth_date:'1990-01-01'}];
 assert.deepEqual(proposalTravellerIssues(people,'2026-12-09').map(row=>row.person.person_id),['a','b']);
 assert.deepEqual(proposalTravellerIssues(people,''),[]);
 assert.deepEqual(proposalTravellerIssues(people,'2026-02-30'),[]);
 assert.throws(()=>proposalPassengerCounts(people,''),/дату поездки/);
});

test('refreshing person data keeps source, independent roles and services and never adds a second traveller',()=>{
 const source={type:'organization',id:'company',department_id:'dept'};
 const draft={title:'КП',travellers:[{person_id:'person',name:'Старое имя',birth_date:'',source}],contact_ref:{type:'person',id:'contact'},groups:[{id:'air',options:[{id:'offer',price:'100',checked_at:'old',mark_checked:true}]}]};
 const updated=refreshProposalPerson(draft,{id:'person',full_name:'Новое имя',birth_date:'1990-02-15'});
 assert.equal(updated.travellers.length,1);assert.equal(updated.travellers[0].source,source);
 assert.equal(updated.contact_ref,draft.contact_ref);
 assert.equal(updated.groups[0].options[0].price,'100');assert.equal(updated.groups[0].options[0].clear_check,true);
 assert.equal(draft.travellers[0].birth_date,'');
});
