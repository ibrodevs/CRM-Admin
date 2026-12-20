import test from 'node:test';import assert from 'node:assert/strict';
import {formatRosterDate,parseRosterDate} from '../src/modules/clients/model/roster-dates.js';
import {individualPassengerIssues} from '../src/modules/services/flights/person-validation.js';
import {updatedHotelTerms} from '../src/modules/services/hotels/terms-change.js';
import {flightIdentity,hotelIdentity,groupOffers} from '../src/modules/services/search/offer-groups.js';
test('API dates format correctly in every roster template, preserving known centuries',()=>{
 assert.equal(formatRosterDate('1942-03-14','AVIA'),'14MAR42');assert.equal(formatRosterDate('1942-03-14','RU'),'14.03.1942');assert.equal(formatRosterDate('2031-03-14','EN_MON'),'14 MAR 2031');
 assert.equal(parseRosterDate('14MAR42',{today:new Date(2026,11,19),kind:'dob',original:'1942-03-14'}).getUTCFullYear(),1942);
 assert.equal(parseRosterDate('14MAR42',{today:new Date(2026,11,19),kind:'docExpiry',original:'1942-03-14'}).getUTCFullYear(),1942);
 assert.equal(parseRosterDate('31.02.2031'),null);assert.equal(parseRosterDate('29.02.2028').toISOString().slice(0,10),'2028-02-29');
});
test('individual adult fares require DOB and correct age on every flight date',()=>{
 const params={trip:'rt',depDate:'2027-01-10',retDate:'2027-01-15'};
 assert.match(individualPassengerIssues({},params)[0],/дату рождения/);
 assert.deepEqual(individualPassengerIssues({birth_date:'1942-03-14'},params),[]);
 assert.match(individualPassengerIssues({birth_date:'2015-01-12'},params)[0],/младше 12/);
 assert.deepEqual(individualPassengerIssues({dob:'01.01.1990'},params),[]);
 assert.match(individualPassengerIssues({birth_date:'1990-02-31'},params)[0],/Проверьте/);
});
test('repeating hotel revalidation does not discard unaccepted changes',()=>{
 const initial={base:100,currency:'RUB',freeCancel:'2027-01-11T00:00:00Z'},fresh={...initial,base:120};
 const pending=updatedHotelTerms(initial,fresh);assert.ok(pending.terms_change);
 assert.deepEqual(updatedHotelTerms(pending,fresh).terms_change,pending.terms_change);
 assert.equal(updatedHotelTerms(pending,initial).terms_change,null);
 assert.equal(updatedHotelTerms(initial,{...initial,freeCancel:'2027-01-11T03:00:00+03:00'}).terms_change,null);
 assert.ok(updatedHotelTerms(initial,{...initial,fare:{cancel:[{from:'2027-01-12',price:{amount:'20',currency:'RUB'}}]}}).terms_change);
});
test('flight currencies and hotel supplier UUIDs stay separate',()=>{
 const flight={id:'f',supplier:'s',price:{currency:'RUB'},itinerary:{segments:[{origin:'SVO',destination:'LED',departure:'2027-01-12'}]}};
 assert.equal(groupOffers([flight,{...flight,id:'usd',price:{currency:'USD'}}],flightIdentity).length,2);
 const hotel={id:'h',supplier:'s1',itinerary:{hotel_id:123}};assert.equal(groupOffers([hotel,{...hotel,id:'h2',supplier:'s2'}],hotelIdentity).length,2);
});

import {companyExportRoster} from '../src/modules/companies/model/export-roster.js';
test('company export loads real documents and retains person identity, gender and citizenship',async()=>{
 const employee={id:'employee',personId:'person',name:'Тест Пассажир',doc:'—',personSource:{birth_date:'1942-03-14',gender:'female',citizenship:'RU'}};
 const docs=[{id:'domestic',type:'national_passport',number:'123456'},{id:'international',type:'foreign_passport',number:'987654'}];
 const result=await companyExportRoster([employee],{personDocuments:async id=>{assert.equal(id,'person');return docs;}});
 assert.equal(result[0].id,'person');assert.equal(result[0].gender,'female');assert.equal(result[0].documents.length,2);assert.equal(result[0].docNo,undefined);
 await assert.rejects(companyExportRoster([employee],{personDocuments:async()=>{throw new Error('Доступ запрещён');}}),/Доступ запрещён/);
});

import {proposalPassengerCounts,proposalTravellerIssues} from '../src/modules/proposals/model/travellers.js';
test('proposal ages use calendar dates consistently in UTC+14 and UTC-12',()=>{
 const previous=process.env.TZ;
 try {
  for(const zone of ['Pacific/Kiritimati','Etc/GMT+12','Asia/Bishkek']){
   process.env.TZ=zone;
   assert.equal(proposalPassengerCounts([{birth_date:'2015-01-12'}],'2027-01-12').adt,1);
   assert.equal(proposalPassengerCounts([{birth_date:'2025-01-13'}],'2027-01-12').infNoSeat,1);
   assert.equal(proposalTravellerIssues([{person_id:'p',birth_date:'1990-02-31'}],'2027-01-12').length,1);
  }
 } finally { if(previous===undefined)delete process.env.TZ;else process.env.TZ=previous; }
});
