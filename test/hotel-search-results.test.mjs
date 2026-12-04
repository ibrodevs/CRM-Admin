import test from 'node:test';
import assert from 'node:assert/strict';
import { pollHotelSearch } from '../src/modules/services/hotels/search-results.js';
import { hotelProviderCriteria, hotelSearchCriteria } from '../src/modules/services/hotels/search-criteria.js';

test('selected sandbox hotel binds its exact supplier and ID, typing something else removes the binding', () => {
 const location={source:'hotelbook',hotel_id:1251542,supplier_id:'supplier',value:'Hilton Cologne'};
 assert.deepEqual(hotelProviderCriteria(location,'Hilton Cologne'),{hotelbook:{hotels:[1251542]},provider_selection:{provider_adapter:'hotelbook',supplier_id:'supplier'}});
 assert.deepEqual(hotelProviderCriteria(location,'Другой отель'),{});
 const criteria=hotelSearchCriteria({dest:location.value,destLocation:location,checkin:new Date(2026,11,10),checkout:new Date(2026,11,11),occupancyRooms:[{adults:2,childrenAges:[]}],currency:'RUB',meal:'BB'});
 assert.equal(criteria.check_in,'2026-12-10');assert.equal(criteria.check_out,'2026-12-11');assert.equal(criteria.guests,2);assert.deepEqual(criteria.hotelbook.hotels,[1251542]);
});

test('queue wait can pause and resume the same search, retaining all result pages', async () => {
 let completed=false;const ids=[],progress=[];
 const api={searchStatus:async id=>{ids.push(id);return{status:completed?'completed':'pending'};},offers:async(_id,query)=>completed?{count:2,results:[{id:query.page||1}]}:{count:0,results:[]}};
 assert.deepEqual(await pollHotelSearch('saved-id',api,{attempts:2,wait:async()=>{},onProgress:(rows,status)=>progress.push(status.status)}),{pending:true});
 assert.deepEqual(progress,['pending','pending']);
 completed=true;
 const result=await pollHotelSearch('saved-id',api);
 assert.equal(result.pending,false);assert.deepEqual(result.rows.map(row=>row.id),[1,2]);assert.deepEqual(ids,['saved-id','saved-id','saved-id']);
 assert.equal('search' in api,false,'resume has no dependency on starting a fresh supplier search');
});

test('failed sandbox criteria and expired searches have actionable terminal errors', async () => {
 const api={searchStatus:async()=>({status:'failed',provider_runs:[{error_code:'TEST_HOTEL_REQUIRED'}]}),offers:async()=>({count:0,results:[]})};
 await assert.rejects(pollHotelSearch('id',api),error=>error.terminal&&/Hilton Cologne/.test(error.message));
 api.searchStatus=async()=>({status:'expired'});
 await assert.rejects(pollHotelSearch('id',api),error=>error.terminal&&/истёк/.test(error.message));
});

test('changing criteria or unmounting aborts polling and prevents stale results', async () => {
 const controller=new AbortController();let delivered=0,offers=0;
 const api={searchStatus:async()=>{controller.abort();return{status:'completed'};},offers:async()=>{offers++;return{results:[{id:'old'}]};}};
 assert.equal(await pollHotelSearch('old',api,{signal:controller.signal,onProgress:()=>delivered++}),null);
 assert.equal(offers,0);assert.equal(delivered,0);
});
