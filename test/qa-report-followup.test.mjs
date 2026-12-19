import test from 'node:test';import assert from 'node:assert/strict';
import {groupOffers,flightIdentity,hotelIdentity} from '../src/modules/services/search/offer-groups.js';
import {updatedHotelTerms} from '../src/modules/services/hotels/terms-change.js';
import {searchFailure} from '../src/modules/services/search/search-failure.js';
import {auditActionLabel} from '../src/shared/lib/audit-labels.js';
test('flight groups preserve supplier, segment dates and different connections while keeping every fare',()=>{
 const a={id:'a',provider_adapter:'ttbooking',supplier:'s1',itinerary:{segments:[{origin:'SVO',destination:'LED',departure:'2027-01-20T10:00',arrival:'2027-01-20T11:30',airline:'SU',flight_number:'100'}]}};
 const b={...a,id:'b'}, c={...a,id:'c',supplier:'s2'},d={...a,id:'d',itinerary:{segments:[...a.itinerary.segments,{origin:'LED',destination:'KZN'}]}};
 const groups=groupOffers([a,b,c,d],flightIdentity);assert.equal(groups.length,3);assert.deepEqual(groups[0].variants.map(x=>x.id),['a','b']);
 assert.equal(groupOffers([{id:'a'},{id:'b'}],flightIdentity).length,2);
});
test('hotel grouping never infers identity from equal price or hotel name',()=>{
 const a={id:'a',supplierId:'s',provider_adapter:'hotelbook',itinerary:{hotel_id:123}};
 assert.equal(groupOffers([a,{...a,id:'b'}],hotelIdentity).length,1);
 assert.equal(groupOffers([{id:'a',name:'Hilton'},{id:'b',name:'Hilton'}],hotelIdentity).length,2);
 assert.equal(groupOffers([a,{...a,id:'b',supplierId:'other'}],hotelIdentity).length,2);
});
test('same price but shifted cancellation deadline requires a new terms confirmation',()=>{
 const previous={base:100,currency:'RUB',freeCancel:'2027-01-11T00:00:00Z'};
 const current={...previous,freeCancel:'2027-01-11T15:00:00Z'};
 const checked=updatedHotelTerms(previous,current,'2026-12-18T10:00:00Z');assert.equal(checked.terms_change.before.cancellation,previous.freeCancel);assert.equal(checked.terms_change.after.cancellation,current.freeCancel);assert.equal(checked.terms_checked_at,'2026-12-18T10:00:00Z');
 assert.equal(updatedHotelTerms(previous,previous).terms_change,null);
});
test('unconfigured service and transport failure are distinct, not blamed on filters',()=>{assert.match(searchFailure({provider_runs:[{error_code:'PROVIDER_NOT_CONFIGURED'}]}),/не подключён/);assert.match(searchFailure({provider_runs:[{error_code:'TIMEOUT'}]}),/вовремя/);});
test('creating a physical person is not labelled as a client account and order events are readable',()=>{assert.equal(auditActionLabel('crm.person_created'),'Создано физическое лицо');assert.equal(auditActionLabel('services.created'),'Добавлена услуга');assert.equal(auditActionLabel('offers.proposal_created'),'Создано КП');});

test('cancellation deadline changes are detected even if supplier summary text stays the same',()=>{
 const old={base:100,currency:'RUB',cancellation:'Бесплатная отмена',freeCancel:'2027-01-11T00:00:00Z'};
 assert.ok(updatedHotelTerms(old,{...old,freeCancel:'2027-01-11T15:00:00Z'}).terms_change);
});

import {isoDayKey,isoDayRange,dailySeries} from '../src/modules/dashboard/model/dashboard-metrics.js';
import {salesRangeSeries,salesDayStatistics} from '../src/modules/dashboard/model/sales-chart.js';
test('dashboard KPI, series and sales day details agree at profile midnight and DST boundaries',()=>{
 const instant='2026-12-18T20:00:00Z',timeZone='Asia/Bishkek';
 assert.equal(isoDayKey(instant,timeZone),'2026-12-19');
 const rows=[{created_at:instant,value:7}];const range={start:'2026-12-19',end:'2026-12-19'};
 assert.equal(dailySeries(rows,{days:1,now:new Date(instant),timeZone,value:r=>r.value})[0].value,7);
 assert.equal(salesRangeSeries(rows,range,r=>r.value,timeZone)[0].value,7);
 assert.equal(salesDayStatistics(rows,'2026-12-19',r=>r.value,timeZone).count,1);
 assert.equal(new Set(isoDayRange(4,new Date('2027-03-29T00:30:00Z'),'Europe/Berlin')).size,4);
});
