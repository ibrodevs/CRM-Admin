import test from 'node:test';
import assert from 'node:assert/strict';
import { offerDurationMinutes, compareOfferDuration, offerDates } from '../src/modules/services/search/offer-duration.js';
const segment = (departure, arrival, journey_index = 0) => ({ departure, arrival, journey_index });
test('rail supplier flat dates preserve minutes, overnight trips and offsets', () => {
  const itinerary = segment('2026-12-10T23:30:00+03:00', '2026-12-11T02:45:00+03:00');
  assert.equal(offerDurationMinutes(itinerary), 195);
  assert.equal(offerDates(itinerary).arrival.toISOString(), '2026-12-10T23:45:00.000Z');
});
test('fastest sorting is numeric and unknown times stay last', () => {
  const row = (id, hours) => ({ id, itinerary: hours == null ? {} : segment('2026-12-10T00:00:00Z', `2026-12-10T${String(hours).padStart(2, '0')}:00:00Z`) });
  assert.deepEqual([row('10h',10), row('unknown',null), row('2h',2)].sort(compareOfferDuration).map(x => x.id), ['2h', '10h', 'unknown']);
  assert.equal(compareOfferDuration(row('a',null),row('b',null)), 0);
  assert.equal(offerDates({ departure: 'invalid' }).departure, null);
});
test('flight connection time is included and the week in a hotel is excluded', () => {
  assert.equal(offerDurationMinutes({segments:[
    segment('2026-12-10T08:00:00Z','2026-12-10T10:00:00Z'),
    segment('2026-12-10T12:00:00Z','2026-12-10T14:00:00Z'),
    segment('2026-12-17T10:00:00Z','2026-12-17T12:00:00Z',1),
  ]}), 480);
});
