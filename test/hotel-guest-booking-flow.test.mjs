import * as offerGroups from '../src/modules/services/search/offer-groups.js';
import * as terms from '../src/modules/services/hotels/terms-change.js';
import { plural } from '../src/shared/ui/plural.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import * as guests from '../src/modules/services/hotels/guests.js';
import * as creation from '../src/modules/services/hotels/guest-create.js';
import * as criteria from '../src/modules/services/hotels/search-criteria.js';
import * as searchResults from '../src/modules/services/hotels/search-results.js';
import * as presentation from '../src/modules/services/hotels/presentation.js';
import * as money from '../src/shared/lib/money.js';

const require = createRequire(import.meta.url);
const React = require('react');
const babel = require('next/dist/compiled/babel/core');
const source = fs.readFileSync(new URL('../src/modules/services/hotels/HotelsPage.jsx', import.meta.url), 'utf8');
const ast = babel.parseSync(source, { babelrc: false, configFile: false, presets: ['next/dist/compiled/babel/preset-react'] });
const picker = ast.program.body.find((node) => node.type === 'FunctionDeclaration' && node.id.name === 'HotelPicker');
const hookNames = picker.body.body.flatMap((node) => node.type === 'VariableDeclaration' ? node.declarations.filter((d) => d.id.type === 'ArrayPattern' && ['useState', 'useDraftState'].includes(d.init?.callee?.name)).map((d) => d.id.elements[0].name) : []);
const compiled = babel.transformSync(ast.program.body.filter((node) => !['ImportDeclaration', 'ExportNamedDeclaration'].includes(node.type)).map((node) => source.slice(node.start, node.end)).join('\n'), { babelrc: false, configFile: false, presets: ['next/dist/compiled/babel/preset-react'] }).code;

// Render the actual picker with controllable hooks; exercise its event handlers
// without a network server, search provider, or extra React testing dependencies.
function mountPicker({ orderId, participants, initialSearch, searchApi, applyError, pollSearch } = {}) {
  const state = [], results = [], refs = [];
  let cursor = 0, refCursor = 0, effectCursor = 0, visible = true;
  const effectDeps = [], pendingEffects = new Map();
  const useState = (initial) => { const index = cursor++; if (!(index in state)) state[index] = typeof initial === 'function' ? initial() : initial; return [state[index], (value) => { state[index] = typeof value === 'function' ? value(state[index]) : value; }]; };
  const bindings = Object.fromEntries(ast.program.body.filter((n) => n.type === 'ImportDeclaration').flatMap((n) => n.specifiers.map((s) => [s.local.name, s.local.name])));
  Object.assign(bindings, offerGroups, terms, {plural}, guests, creation, criteria, searchResults, presentation, money, {
    AbortController, pollHotelSearch: pollSearch || searchResults.pollHotelSearch,
    useDraftState: (_scope, _field, initial) => useState(initial), useDraftControls: () => ({ clear() {}, has: () => false }),
    usePanelVisibility: () => visible,
    servicesApi: searchApi, resultsOf: (payload) => payload.results || [],
    useRef(initial) { const index = refCursor++; return refs[index] ||= { current: initial }; },
    React, window: {}, useToast: () => () => {},
    useState(initial) { const index = cursor++; if (!(index in state)) state[index] = typeof initial === 'function' ? initial() : initial; return [state[index], (value) => { state[index] = typeof value === 'function' ? value(state[index]) : value; }]; },
    useEffect(effect, deps) { const index = effectCursor++; if (!effectDeps[index] || deps.some((value, i) => !Object.is(value, effectDeps[index][i]))) { effectDeps[index] = deps; pendingEffects.set(index, effect); } }, HOTEL_MEALS: [], fmtDate: (date) => criteria.hotelDateOnly(date),
    clientsApi: { person: async () => ({ surname: 'Иванов', given_name: 'Иван', latin_surname: 'IVANOV', latin_given_name: 'IVAN', birth_date: '1990-01-01', gender: 'male', citizenship: 'KG' }), personDocuments: async () => [{ id: 'doc', status: 'active', expires_at: '2030-01-01' }] },
  });
  vm.createContext(bindings); vm.runInContext(compiled, bindings);
  const props = { orderId, participants, initialSearch, onApply: async (offer) => { if (applyError) throw applyError; results.push(offer); } };
  const render = () => { cursor = 0; refCursor = 0; effectCursor = 0; return bindings.HotelPicker(props); };
  render();
  const set = (name, value) => { const index = hookNames.indexOf(name); assert.notEqual(index, -1, name); state[index] = value; };
  const get = (name) => state[hookNames.indexOf(name)];
  const find = (tree, type) => {
    if (!tree) return;
    if (Array.isArray(tree)) return tree.map((node) => find(node, type)).find(Boolean);
    if (tree.type === type || (typeof type === 'object' && type?.match?.(tree))) return tree;
    return find(tree.props?.children, type);
  };
  const setVisible = (value) => { visible = value; render(); const effects = [...pendingEffects.values()]; pendingEffects.clear(); effects.forEach((effect) => effect()); render(); };
  return { set, get, render, results, setVisible, bindings, find, placement: () => find(render(), bindings.PaxPlacementPanel), creation: () => find(render(), bindings.HotelGuestCreateDrawer), room: () => find(render(), bindings.RoomPanel), search: () => find(render(), { match: node => node.props?.className === 'hp-find-btn' }) };
}

function seed(picker, existing, provider = 'hotelbook') {
  const room = { id: 'room-offer', name: 'Twin', cap: 2, beds: 'Twin', tariffs: [{ id: 'tariff-1', price: 14500, currency: 'RUB', name: 'Завтрак' }] };
  const hotel = { id: 'hotel-1', _backendOfferId: 'offer-1', provider_adapter: provider, name: 'Отель', rooms: [room], currency: 'RUB', fare: { rooms: [{ roomName: 'Twin', adults: 2, quantity: 1 }], isRemarkFreeFormAllowed: true } };
  for (const [name, value] of Object.entries({ activeHotel: hotel, panel: 'pax', crmGuests: [existing], selRoom: room, selTariff: room.tariffs[0], guestSel: { 0: true }, mainGuest: 0, checkin: new Date(2027, 0, 10), checkout: new Date(2027, 0, 12), specialReq: 'Тихий номер', guestRooms: { 0: 'room:0' } })) picker.set(name, value);
}

test('actual booking picker creates and automatically selects a guest without resetting the search, tariff, dates or requests', async () => {
  const picker = mountPicker();
  seed(picker, { id: 'person-old', person: 'person-old', name: 'Первый гость' });
  picker.set('hotelRemarks', [{ remarkId: 7, data: null }]);
  const preserved = Object.fromEntries(['activeHotel', 'selRoom', 'selTariff', 'checkin', 'checkout', 'specialReq', 'hotelRemarks', 'guestRooms', 'occupancyRooms', 'liveHotels'].map((name) => [name, picker.get(name)]));
  picker.placement().props.onCreateGuest();
  assert.ok(picker.creation());
  await picker.creation().props.onCreated({ id: 'person-new', person: 'person-new', name: 'Новый гость' });
  picker.creation().props.onClose();
  const placement = picker.placement();
  assert.equal(placement.props.pax.length, 2);
  assert.deepEqual(placement.props.guestSel, { 0: true, 1: true });
  for (const [name, value] of Object.entries(preserved)) assert.equal(picker.get(name), value, name);
  await placement.props.onAdd();
  assert.deepEqual(picker.results[0].guestPersonIds, ['person-old', 'person-new']);
  assert.deepEqual(picker.results[0].guestRoomRefs, ['room:0', 'room:0']);
  assert.deepEqual(picker.results[0].hotelRemarks, [{ remarkId: 7, data: null }]);
  assert.equal(Object.hasOwn(picker.results[0], 'specialRequests'), false);
  assert.equal(picker.results[0].hotelOperatorRequest, 'Тихий номер');
  assert.equal(picker.results[0]._backendOfferId, 'offer-1');
});

test('actual order picker preserves existing guest selection and sends participant IDs instead of person IDs', async () => {
  const existing = { id: 'participant-old', person: 'person-old', name: 'Первый гость' };
  const picker = mountPicker({ orderId: 'order-1', participants: [existing] });
  seed(picker, existing);
  assert.equal(picker.placement().props.pax[0], existing);
  picker.placement().props.onCreateGuest();
  assert.equal(picker.creation().props.orderId, 'order-1');
  await picker.creation().props.onCreated({ id: 'participant-new', serverId: 'participant-new', person: 'person-new', name: 'Новый гость' });
  await picker.placement().props.onAdd();
  assert.deepEqual(picker.results[0].participantIds, ['participant-old', 'participant-new']);
  assert.equal(picker.results[0].guestPersonIds, undefined);
});

test('editing existing guest data stays inside placement and keeps selected tariff', async () => {
  const existing = { id: 'participant-old', person: 'person-old', name: 'Первый гость' };
  const picker = mountPicker({ orderId: 'order-1', participants: [existing] });
  seed(picker, existing);
  const tariff = picker.get('selTariff');
  picker.placement().props.onEditGuest(existing);
  assert.equal(picker.creation().props.personId, 'person-old');
  await picker.creation().props.onCreated({ ...existing, name: 'Исправленные данные' });
  assert.equal(picker.placement().props.pax.length, 1);
  assert.equal(picker.placement().props.pax[0].name, 'Исправленные данные');
  assert.equal(picker.get('selTariff'), tariff);
});

test('editing an unselected person does not change existing selection or exceed room capacity', async () => {
  const picker = mountPicker();
  seed(picker, { id: 'person-old', person: 'person-old', name: 'Первый гость' });
  picker.set('crmGuests', [...picker.get('crmGuests'), { id: 'person-other', person: 'person-other', name: 'Другой гость' }]);
  picker.placement().props.onEditGuest(picker.placement().props.pax[1]);
  await picker.creation().props.onCreated({ id: 'person-other', person: 'person-other', name: 'Исправленный гость' });
  assert.deepEqual(picker.placement().props.guestSel, { 0: true });
  assert.equal(picker.get('mainGuest'), 0);
});


test('editing the room header repeats search and replaces the old offer without leaving room selection', async () => {
  let request;
  const api = {
    search: async (body) => { request = body; return { search_id: 'updated-search' }; },
    revalidate: async (id) => { assert.equal(id, 'new-offer'); const raw = (await api.offers()).results[0]; return { offer: { ...raw, price: { amount: 19000, currency: 'RUB' }, fare: { cancel: [{ price: { amount: '500', currency: 'RUB' } }], isRemarkFreeFormAllowed: true } } }; },
    searchStatus: async () => ({ status: 'completed' }),
    offers: async () => ({ results: [{ id: 'new-offer', provider_adapter: 'hotelbook', price: { amount: 18000, currency: 'RUB' }, itinerary: { property_name: 'Отель', hotel_id: 'hb-1', address: 'Адрес', room: 'Twin', max_occupancy: 3 }, fare: {} }] }),
  };
  const picker = mountPicker({ searchApi: api });
  seed(picker, {});
  picker.set('panel', 'room'); picker.set('dest', 'Москва');
  picker.set('activeHotel', { ...picker.get('activeHotel'), supplier: 'hotelbook', addr: 'Адрес', itinerary: { hotel_id: 'hb-1' } });
  const draft = { checkin: new Date(2027, 1, 10), checkout: new Date(2027, 1, 14), occupancyRooms: [{ adults: 3, childrenAges: [] }] };
  assert.equal(await picker.room().props.onSearchStay(draft), true);
  assert.equal(request.criteria.check_in, '2027-02-10');
  assert.equal(request.criteria.check_out, '2027-02-14');
  assert.equal(request.criteria.guests, 3);
  assert.equal(picker.get('panel'), 'room');
  assert.equal(picker.get('activeHotel')._backendOfferId, 'new-offer');
  assert.equal(picker.get('selTariff').price, 19000);
  assert.equal(picker.get('activeHotel').fare.cancel[0].price.amount, '500');
  assert.equal(picker.get('roomSearchUnavailable'), false);
  assert.equal(picker.get('checkin'), draft.checkin);
});

test('no matching rooms hides the previous tariff, and closing an in-flight search never reopens the panel', async () => {
  let finish;
  const api = { search: async () => ({ search_id: 'search' }), searchStatus: () => new Promise((resolve) => { finish = resolve; }), offers: async () => ({ results: [] }) };
  const picker = mountPicker({ searchApi: api });
  seed(picker, {}); picker.set('panel', 'room'); picker.set('dest', 'Москва');
  const draft = { checkin: new Date(2027, 1, 10), checkout: new Date(2027, 1, 14), occupancyRooms: [{ adults: 2, childrenAges: [] }] };
  let pending = picker.room().props.onSearchStay(draft);
  await new Promise(setImmediate); finish({ status: 'completed' }); await pending;
  assert.equal(picker.room().props.unavailable, true);
  pending = picker.room().props.onSearchStay(draft);
  await new Promise(setImmediate); picker.room().props.onClose(); finish({ status: 'completed' }); await pending;
  assert.equal(picker.get('panel'), null);
});


test('closing room details retains all found hotels, search criteria, filters and ordering', () => {
  const picker = mountPicker(); seed(picker, {}); picker.set('panel', 'room');
  const hotels = [picker.get('activeHotel'), { ...picker.get('activeHotel'), id: 'hotel-2' }];
  picker.set('liveHotels', hotels); picker.set('hasSearched', true); picker.set('dest', 'Москва');
  picker.set('hotelQ', 'Отель'); picker.set('stars', { 4: true }); picker.set('sort', 'cheap');
  const preserved = Object.fromEntries(['liveHotels', 'hasSearched', 'dest', 'checkin', 'checkout', 'occupancyRooms', 'meal', 'stars', 'hotelQ', 'sort'].map((key) => [key, picker.get(key)]));
  picker.room().props.onClose();
  assert.equal(picker.room(), undefined);
  for (const [key, value] of Object.entries(preserved)) assert.equal(picker.get(key), value, key);
});

test('hiding and reopening the booking mask retains results and closes only temporary hotel panels', () => {
  const picker = mountPicker(); seed(picker, {}); picker.set('panel', 'room');
  const hotels = [picker.get('activeHotel')]; picker.set('liveHotels', hotels); picker.set('hasSearched', true);
  picker.set('mapOpen', true); picker.set('createGuestOpen', true);
  const arrival = picker.get('checkin'), departure = picker.get('checkout');
  picker.setVisible(false);
  assert.equal(picker.get('panel'), null); assert.equal(picker.get('activeHotel'), null);
  assert.equal(picker.get('mapOpen'), false); assert.equal(picker.get('createGuestOpen'), false);
  picker.setVisible(true);
  assert.equal(picker.get('liveHotels'), hotels); assert.equal(picker.get('hasSearched'), true);
  assert.equal(picker.get('checkin'), arrival); assert.equal(picker.get('checkout'), departure);
});


test('failed attachment keeps hotel, guests and operator requests available for retry', async () => {
  const picker = mountPicker({ applyError: new Error('Connection interrupted') });
  seed(picker, { id: 'person-old', person: 'person-old', name: 'Иванов Иван', dob: '1990-01-01' });
  const before = { hotel: picker.get('activeHotel'), notes: picker.get('specialReq'), guests: picker.get('guestSel') };
  await picker.placement().props.onAdd();
  assert.equal(picker.get('activeHotel'), before.hotel);
  assert.equal(picker.get('specialReq'), before.notes);
  assert.equal(picker.get('guestSel'), before.guests);
  assert.equal(picker.get('panel'), 'pax');
  assert.equal(picker.get('guestBookingError'), 'Connection interrupted');
  assert.equal(picker.get('addingOffer'), false);
});


test('hotel picker resumes a delayed search without creating duplicates, then starts a new search for changed criteria', async () => {
  let created = 0, polled = [];
  const picker = mountPicker({ searchApi: { search: async () => ({ search_id: `search-${++created}` }) },
    pollSearch: async (id) => { polled.push(id); return polled.length === 1 ? { pending: true } : { rows: [], pending: false }; } });
  picker.set('dest', 'Hilton Cologne');
  picker.set('checkin', new Date(2027, 0, 10)); picker.set('checkout', new Date(2027, 0, 11));
  await picker.search().props.onClick();
  assert.equal(picker.get('searching'), false);
  assert.equal(picker.get('activeSearch').id, 'search-1');
  await picker.search().props.onClick();
  assert.equal(created, 1); assert.deepEqual(polled, ['search-1', 'search-1']);
  assert.equal(picker.get('activeSearch'), null);
  picker.set('dest', 'Casa Manzella');
  await picker.search().props.onClick();
  assert.equal(created, 2);
});

test('restored hotel criteria can explicitly return to trip context without discarding the parent order',()=>{
 const participant={id:'participant',person:'person',dob:'01.01.1990',name:'Тест Гость'};
 const picker=mountPicker({orderId:'order',participants:[participant],initialSearch:{destination:'Стамбул',start:'2027-01-10',end:'2027-01-12',guests:1}});
 picker.set('dest','Старый город');picker.set('liveHotels',[{id:'old'}]);
 const apply=picker.find(picker.render(),{match:node=>node.type==='Button'&&node.props.children==='Применить данные поездки'});
 assert.ok(apply);apply.props.onClick();
 assert.equal(picker.get('dest'),'Стамбул');assert.equal(criteria.hotelDateOnly(picker.get('checkin')),'2027-01-10');
 assert.equal(criteria.hotelOccupancy(picker.get('occupancyRooms')).guests,1);assert.equal(picker.get('liveHotels').length,0);
 assert.equal(picker.find(picker.render(),{match:node=>node.type==='Button'&&node.props.children==='Применить данные поездки'}),undefined);
});

test('changed hotel cancellation deadline blocks the actual room action until explicitly accepted',()=>{
 const picker=mountPicker();let cursor=0;const state=[];
 picker.bindings.useState=initial=>{const index=cursor++;if(!(index in state))state[index]=initial;return[state[index],value=>state[index]=value];};
 picker.bindings.useEffect=()=>{};
 const room={id:'r',name:'Стандарт',currency:'RUB',base:100,tariffs:[{id:'t',price:100,currency:'RUB',feats:[]}]};
 const hotel=terms.updatedHotelTerms({base:100,currency:'RUB',freeCancel:'2027-01-11T00:00:00Z'},{base:100,currency:'RUB',freeCancel:'2027-01-11T15:00:00Z',rooms:[room],fare:{}});
 const render=()=>{cursor=0;return picker.bindings.RoomPanel({hotel,selRoom:room,selTariff:room.tariffs[0]});};
 const action=()=>picker.find(render(),{match:node=>node.type==='Button'&&node.props.children==='Выбрать этот тариф'});
 assert.equal(action().props.disabled,true);
 picker.find(render(),{match:node=>node.type==='input'&&node.props.type==='checkbox'}).props.onChange({target:{checked:true}});
 assert.equal(action().props.disabled,false);
});
