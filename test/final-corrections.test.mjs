import test from 'node:test';
import assert from 'node:assert/strict';
import { a4PageSlices, receiptDocumentName } from '../src/modules/receipts/model/brand-pdf.js';
import { liveFlightLeg } from '../src/modules/services/flights/live-flight-offer.js';
import { apiRequest } from '../src/shared/api/client.js';

test('A4 export splits long documents without losing pixels or cutting a short text block', () => {
  const slices = a4PageSlices(1588, 6000, [{top:2000,bottom:2500}]);
  assert.equal(slices[0].height, 2000);
  assert.equal(slices.reduce((total, page) => total + page.height, 0), 6000);
  for (let index = 1; index < slices.length; index++) assert.equal(slices[index].top, slices[index - 1].top + slices[index - 1].height);
  assert.ok(slices.every(page => page.height > 0 && page.height <= 2330));
  assert.throws(() => a4PageSlices(0, 100));
});

test('fractional text bounds near the page start cannot stall A4 pagination', () => {
  const slices = a4PageSlices(186, 600, [{top:.25,bottom:273.1}]);
  assert.equal(slices.reduce((total, page) => total + page.height, 0), 600);
  assert.ok(slices.every(page => page.height > 0 && page.height <= 273));
  assert.throws(() => a4PageSlices(Infinity, 600));
  assert.throws(() => a4PageSlices(.1, 600));
});

test('voucher name contains surname, initials, city, travel dates and CRM number', () => {
  const name = receiptDocumentName('Гостиница', {passengers:[{name:'Новикова Наталья Владимировна'}],hotel:{city:'Санкт-Петербург'},legs:[{date:'18.12.2026',endDate:'20.12.2026'}],crmOrderNo:'ORD-000030'});
  assert.equal(name, 'Новикова Н.В. · Санкт-Петербург · 18.12.2026 - 20.12.2026 · № ORD-000030.pdf');
  assert.equal(receiptDocumentName('Документ'), 'Документ.pdf');
});

test('flight dates retain supplier-local arrival day and aircraft name', () => {
  const leg=liveFlightLeg({origin:'DME',destination:'IST',departure:'2026-12-18T23:30:00+03:00',arrival:'2026-12-19T03:30:00+03:00',aircraft:'Airbus A320'});
  assert.notEqual(leg.date, leg.arrivalDate);
  assert.equal(leg.arr, '03:30');
  assert.equal(leg.aircraft, 'Airbus A320');
  assert.equal(liveFlightLeg({}).aircraft, '');
});

test('bounded booking requests abort waiting without retrying an operation', async t => {
  const previous=globalThis.fetch;let calls=0;
  globalThis.fetch=async (path, options)=>new Promise((resolve,reject)=>{calls++;options.signal.addEventListener('abort',()=>reject(new DOMException('aborted','AbortError')));});
  t.after(()=>{globalThis.fetch=previous;});
  await assert.rejects(apiRequest('/booking', {body:{confirm:true},timeoutMs:10}), error=>error.code==='REQUEST_TIMEOUT');
  assert.equal(calls, 1);
});

test('older hotel imports use the city in a labelled address, never the hotel name as a city', () => {
  const name = receiptDocumentName('Гостиница', {passenger:'Иванов Иван Иванович',hotel:{name:'Очень длинное название гостиницы',address:'190005, Россия , Санкт - Петербург , ул. Тестовая, 1'},legs:[{to:'Очень длинное название гостиницы',date:'18.12.2026',endDate:'20.12.2026'}],crmOrderNo:'ORD-42'});
  assert.equal(name, 'Иванов И.И. · Санкт-Петербург · 18.12.2026 - 20.12.2026 · № ORD-42.pdf');
  assert.ok(!receiptDocumentName('Гостиница', {hotel:{name:'Отель'},legs:[{to:'Отель'}]}).includes('Отель'));
});

test('voucher short names prefer labelled family names and do not guess the order of two words', () => {
  assert.equal(receiptDocumentName('Гостиница', {passengers:[{name:'НАТАЛЬЯ НОВИКОВА'}]}), 'НАТАЛЬЯ НОВИКОВА.pdf');
  assert.equal(receiptDocumentName('Гостиница', {passengers:[{name:'НАТАЛЬЯ НОВИКОВА',surname:'Новикова',given_name:'Наталья'}]}), 'Новикова Н.pdf');
  assert.equal(receiptDocumentName('Гостиница', {passengers:[{name:'НАТАЛЬЯ НОВИКОВА'}],output:{documentPerson:'Новикова Н.В.'}}), 'Новикова Н.В.pdf');
});
