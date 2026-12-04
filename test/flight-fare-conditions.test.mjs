import test from 'node:test';
import assert from 'node:assert/strict';
import { freeFlightFareDetails } from '../src/modules/services/flights/free-flight-search.js';

const condition = (details, label) => details.rules.find(rule => rule.k === label);

test('TTBooking segment baggage appears even when the fare contains only booking metadata', () => {
  const details = freeFlightFareDetails({ backendOffer: { fare: { booking_class: 'Y' }, itinerary: { segments: [{ baggage: '1PC', hand_baggage: '8KG' }] } } });
  assert.equal(condition(details, 'Багаж').v, '1 место');
  assert.equal(condition(details, 'Ручная кладь').v, '8 кг');
  assert.equal(condition(details, 'Возврат').tone, 'unknown');
});

test('explicit false and string false remain prohibited, never treated as truthy', () => {
  const details = freeFlightFareDetails({ fare: { baggage: '0PC', cabin_baggage: false, refundable: 'false', exchangeable: true } });
  assert.equal(condition(details, 'Багаж').v, 'Не включён');
  assert.equal(condition(details, 'Ручная кладь').v, 'Не включена');
  assert.equal(condition(details, 'Возврат').v, 'Невозвратный');
  assert.equal(condition(details, 'Обмен').v, 'Разрешён');
});

test('different segment allowances are retained with route labels instead of the first segment only', () => {
  const details = freeFlightFareDetails({ backendOffer: { fare: { baggage: '2PC', refundable: true }, itinerary: { segments: [
    { origin: 'FRU', destination: 'IST', baggage: '0PC' },
    { origin: 'IST', destination: 'SVO', baggage: { pieces: 1, weight: 23 } },
  ] } } });
  const baggage = condition(details, 'Багаж');
  assert.equal(baggage.tone, 'mixed');
  assert.deepEqual(baggage.segments.map(({ v, route }) => [v, route]), [['Не включён', 'FRU → IST'], ['1 место · 23 кг', 'IST → SVO']]);
  assert.equal(condition(details, 'Возврат').v, 'Разрешён');
});

test('derived flattened flags never turn missing supplier conditions into restrictions', () => {
  const details = freeFlightFareDetails({ fare: 1000, refundable: false, baggage: '—', backendOffer: { fare: {} } });
  assert.equal(details.rules.length, 4);
  assert.ok(details.rules.every(rule => rule.tone === 'unknown'));
});

test('zero structured allowances are excluded and provider placeholders remain unknown', () => {
  const details = freeFlightFareDetails({ fare: { baggage: { pieces: 0 }, hand_baggage: '—' } });
  assert.equal(condition(details, 'Багаж').v, 'Не включён');
  assert.equal(condition(details, 'Багаж').tone, 'red');
  assert.equal(condition(details, 'Ручная кладь').v, 'Не указано');
  assert.equal(condition(details, 'Ручная кладь').tone, 'unknown');
});


test('missing segment markers do not hide known fare conditions while explicit exclusions still win', () => {
  const details = freeFlightFareDetails({ fare: { baggage:'1PC', hand_baggage:'8KG', refundable:true }, itinerary:{ segments:[{baggage:'—', hand_baggage:'N/A', refundable:'unknown'}] } });
  assert.equal(condition(details, 'Багаж').v, '1 место');
  assert.equal(condition(details, 'Ручная кладь').v, '8 кг');
  assert.equal(condition(details, 'Возврат').v, 'Разрешён');
  const excluded = freeFlightFareDetails({ fare:{baggage:'1PC',refundable:true}, itinerary:{segments:[{baggage:{pieces:0},refundable:false}]} });
  assert.equal(condition(excluded, 'Багаж').v, 'Не включён');
  assert.equal(condition(excluded, 'Возврат').v, 'Невозвратный');
});


test('real UPT categories appear as linked conditions without guessing fees or prohibitions', () => {
  const source = { fare: { baggage: '0PC' }, fare_rules: { respond: { remarkGroups: { remarkGroup: [
    { segment: { locationBegin: { code: 'DME' }, locationEnd: { code: 'IST' }, travelDate: '2026-12-11' }, remarks: { remark: [
      { title: '<b>31. Добровольные изменения</b>', content: 'До вылета сбор 60 EUR. После вылета действуют другие условия.' },
      { title: '<b>33. Добровольные возвраты</b>', content: 'Сбор — 100 процентов. Применять данные категории 5.' },
    ] } },
    { segment: { locationBegin: { code: 'IST' }, locationEnd: { code: 'VKO' }, travelDate: '2026-12-18' }, remarks: { remark: [
      { title: '33. Добровольные возвраты', content: 'Другие условия обратного сегмента' },
    ] } },
  ] } } } };
  const details = freeFlightFareDetails({ backendOffer: source });
  assert.equal(condition(details, 'Багаж').v, 'Не включён');
  assert.equal(condition(details, 'Ручная кладь').v, 'Не указано', 'UPT contains no carry-on allowance');
  assert.equal(condition(details, 'Возврат').v, 'По условиям тарифа');
  assert.deepEqual(condition(details, 'Возврат').details.map(item => item.route), ['DME → IST · 11.12.2026', 'IST → VKO · 18.12.2026']);
  assert.equal(condition(details, 'Обмен').details[0].text, 'До вылета сбор 60 EUR. После вылета действуют другие условия.');
  assert.equal(condition(details, 'Возврат').tone, 'unknown', 'complex clauses never turn into an invented boolean');
});

test('Amadeus FRxCAT rules from the reported Moscow–Istanbul business quote populate carry-on, refund and exchange', () => {
  const remarks = [{title:'FR1CAT0',content:'S7 BUSINESS CLASS BASIC FARES\nINCLUDED-\n -CABIN BAGGAGE UP TO 15 KG\n NUMBER OF ITEMS IS NOT LIMITED\nAT CHARGE-\n -EXTRA BAG'},
    {title:'FR1CAT16',content:'CANCELLATIONS/REFUNDS ANYTIME\nNONREFUNDABLE IN CASE OF CANCELLATION\nVOLUNTARY CHANGES ANYTIME\nCHARGE 70.00 EUR FOR REISSUE'},
    {title:'FR1CAT31',content:'NO CHARGE IN CASE OF DEATH. IN OTHER CASES CHARGE APPLIES'},
    {title:'FR1CAT33',content:'VALID FOR INFANT WITHOUT A SEAT. OTHER CONDITIONS APPLY TO ADULTS'}];
  const source={fare:{booking_class:'U'},itinerary:{segments:[{origin:'DME',destination:'IST',baggage:'1PC'}]},fare_rules:{respond:{remarkGroups:{remarkGroup:[{segment:{locationBegin:{code:'MOW'},locationEnd:{code:'IST'},travelDate:'2026-12-07'},remarks:{remark:remarks}}]}}}};
  const details=freeFlightFareDetails({backendOffer:source});
  assert.equal(condition(details,'Ручная кладь').v,'До 15 кг');
  assert.equal(condition(details,'Багаж').v,'1 место');
  assert.equal(condition(details,'Возврат').v,'По условиям тарифа');
  assert.equal(condition(details,'Обмен').v,'По условиям тарифа');
  assert.equal(condition(details,'Обмен').details.length,2);
  assert.match(condition(details,'Возврат').details[0].title,/категория 16/);
  assert.match(condition(details,'Возврат').details[0].text,/NONREFUNDABLE/);
  assert.equal(condition(details,'Возврат').tone,'unknown','conditional text is not treated as a universal prohibition');
  remarks[0].content='NOT INCLUDED-\n -CABIN BAGGAGE UP TO 15 KG';
  assert.equal(condition(freeFlightFareDetails({backendOffer:source}),'Ручная кладь').v,'Норма в кг не указана');
  remarks[0].content='INCLUDED-\n -CABIN BAGGAGE UP TO 15 KG';
  source.fare_rules.respond.remarkGroups.remarkGroup.push({segment:{locationBegin:{code:'IST'},locationEnd:{code:'VKO'}},remarks:{remark:[{title:'FR2CAT0',content:'INCLUDED-\n -CABIN BAGGAGE UP TO 8 KG'}]}});
  assert.equal(condition(freeFlightFareDetails({backendOffer:source}),'Ручная кладь').v,'По сегментам','conflicting segment allowances must not collapse into a single weight');
  assert.deepEqual(condition(freeFlightFareDetails({backendOffer:source}),'Ручная кладь').segments.map(s=>s.v),['До 15 кг','До 8 кг']);
});

test('known allowances never mask missing routes or contradictory text for one route',()=>{
 const make=(code,text)=>({segment:{locationBegin:{code},locationEnd:{code:'IST'}},remarks:{remark:[{title:'FR1CAT0',content:text}]}});
 const source={fare_rules:{respond:{remarkGroups:{remarkGroup:[make('DME','INCLUDED-\n CABIN BAGGAGE UP TO 8 KG'),make('VKO','No cabin allowance specified')]}}}};
 const row=()=>condition(freeFlightFareDetails({backendOffer:source}),'Ручная кладь');
 assert.equal(row().v,'По сегментам');assert.deepEqual(row().segments.map(s=>s.v),['До 8 кг','Норма не передана']);
 source.fare_rules.respond.remarkGroups.remarkGroup=[make('DME','INCLUDED-\n CABIN BAGGAGE UP TO 8 KG\n HAND BAGGAGE UP TO 10 KG')];
 assert.equal(row().v,'Норма в кг не указана');
});
