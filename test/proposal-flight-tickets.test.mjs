import test from 'node:test';
import assert from 'node:assert/strict';
import { selectFlightTicketMode, saveSplitFlightLeg, selectSplitFlightLeg } from '../src/modules/services/flights/flight-trip-mode.js';
import { freeFlightCriteria, freeFlightDraft } from '../src/modules/services/flights/free-flight-search.js';
import { proposalSearchPlan } from '../src/modules/proposals/model/auto-search.js';
import { appendSearchOption } from '../src/modules/proposals/model/flight-groups.js';
import { chooseOption, selectionErrors, chosenTotal } from '../src/modules/proposals/model/interactive.js';

const params = { trip:'ow', from:'city:MOW', to:'city:IST', depDate:'2026-12-10', retDate:'2026-12-18', currency:'RUB', cabin:'Эконом', pax:{adt:1,chd:0,infNoSeat:0,infSeat:0} };
const trip = { route:'Москва → Стамбул', travel_start:'2026-12-10', travel_end:'2026-12-18', currency:'RUB',groups:[{id:'air',kind:'avia',title:'Авиаперелёты',options:[]},{id:'hotel',kind:'hotel',title:'Отели',options:[]}] };

test('separate tickets retain independent dates and airports and send only one-way supplier requests', () => {
 let p=selectFlightTicketMode(params,'split');
 assert.equal(p.flightDirection,'outbound');
 p=saveSplitFlightLeg(p,{depDate:'2026-12-11',from:'DME'});
 const there=freeFlightCriteria(p);
 assert.equal(there.origin,'DME');assert.equal(there.date,'2026-12-11');assert.equal(there.trip,'ow');assert.equal('return_date' in there,false);
 p=selectSplitFlightLeg(p,'inbound');
 assert.equal(p.from,'city:IST');assert.equal(p.to,'city:MOW');assert.equal(p.depDate,'2026-12-18');
 p=saveSplitFlightLeg(p,{depDate:'2026-12-19',to:'VKO'});
 assert.equal(freeFlightCriteria(p).destination,'VKO');assert.equal('return_date' in freeFlightCriteria(p),false);
 p=selectSplitFlightLeg(p,'outbound');assert.equal(p.from,'DME');assert.equal(p.depDate,'2026-12-11');
 p=selectSplitFlightLeg(p,'inbound');assert.equal(p.to,'VKO');assert.equal(p.depDate,'2026-12-19');
 const draft=freeFlightDraft({id:'return',fare:5000,currency:'RUB',itinerary:{segments:[]}},p);
 assert.equal(draft.flightDirection,'inbound');assert.equal(draft.searchCriteria.date,'2026-12-19');
 const combined=selectFlightTicketMode(p,'rt');assert.equal(combined.from,'DME');assert.equal(combined.retDate,'2026-12-19');
 assert.equal(freeFlightCriteria(combined).return_date,'2026-12-19');
 const oneWay=selectFlightTicketMode(combined,'ow');assert.equal('return_date' in freeFlightCriteria(oneWay),false);
 assert.equal(trip.travel_start,'2026-12-10');assert.equal(trip.travel_end,'2026-12-18');
});

test('automatic planning separates flight dates from the hotel stay and supports all ticket modes', () => {
 const one=proposalSearchPlan(trip);
 assert.equal('return_date' in one[0].criteria,false,'a business-trip end date never forces a return ticket');
 const round=proposalSearchPlan(trip,{flightTrip:'rt',flightDeparture:'2026-12-11',flightReturn:'2026-12-19'});
 assert.equal(round[0].criteria.date,'2026-12-11');assert.equal(round[0].criteria.return_date,'2026-12-19');
 const split=proposalSearchPlan(trip,{flightTrip:'split',flightDeparture:'2026-12-11',flightReturn:'2026-12-19'});
 assert.equal(split.length,3);
 assert.deepEqual(split.slice(0,2).map(part=>[part.flight_direction,part.criteria.origin,part.criteria.destination,part.criteria.date]),[['outbound','MOW','IST','2026-12-11'],['inbound','IST','MOW','2026-12-19']]);
 assert.ok(split.slice(0,2).every(part=>part.criteria.trip==='ow'&&!('return_date' in part.criteria)));
 assert.equal(split[2].criteria.check_in,'2026-12-10');assert.equal(split[2].criteria.check_out,'2026-12-18');
 assert.throws(()=>proposalSearchPlan(trip,{flightTrip:'split',flightDeparture:'2026-12-20',flightReturn:'2026-12-19'}),/даты перелётов/);
});

test('client can select both separate tickets while alternatives within each direction stay exclusive', () => {
 let index=0,payload=structuredClone(trip);const uid=prefix=>prefix+ ++index;
 const add=(direction,id,price)=>{payload=appendSearchOption(payload,{kind:'avia',flight_direction:direction},{id,title:id,price,kind:'avia',availability:'available'},uid);};
 add('outbound','there-a',1000);add('inbound','back-a',2000);add('outbound','there-b',1500);
 const there=payload.groups.find(group=>group.title==='Перелёт туда'),back=payload.groups.find(group=>group.title==='Перелёт обратно');
 assert.equal(payload.groups.length,3,'the unused default aviation block is replaced');assert.equal(there.options.length,2);assert.equal(back.options.length,1);
 let ids=chooseOption(payload,[],there.id,'there-a');ids=chooseOption(payload,ids,back.id,'back-a');
 assert.deepEqual(selectionErrors(payload,ids),[]);assert.equal(chosenTotal(payload,ids),3000);
 ids=chooseOption(payload,ids,there.id,'there-b');assert.deepEqual(ids,['back-a','there-b']);assert.equal(chosenTotal(payload,ids),3500);
 const restored=JSON.parse(JSON.stringify(payload));
 payload=appendSearchOption(restored,{kind:'avia',flight_direction:'inbound'},{id:'back-b',price:2500,kind:'avia'},uid);
 assert.equal(payload.groups.find(group=>group.id===back.id).options.length,2,'adding after a saved draft reuses its return block');
 payload=appendSearchOption(payload,{kind:'avia'},{id:'round',price:4000,kind:'avia'},uid);
 assert.equal(payload.groups.find(group=>group.title==='Авиаперелёты').options[0].id,'round','a combined ticket is never inserted into a separate-ticket direction');
});
