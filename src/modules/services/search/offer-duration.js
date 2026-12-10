// Compare actual journey time, including connections, without counting the stay
// between outbound and return journeys. Missing supplier times sort last.
export function offerDurationMinutes(itinerary = {}) {
  if (!itinerary || typeof itinerary !== 'object') return Infinity;
  const segments = Array.isArray(itinerary.segments) && itinerary.segments.length ? itinerary.segments : [itinerary];
  const journeys = new Map();
  for (const segment of segments) {
    if (!segment?.departure || !segment?.arrival) return Infinity;
    const departure = Date.parse(segment.departure), arrival = Date.parse(segment.arrival);
    if (!Number.isFinite(departure) || !Number.isFinite(arrival) || arrival < departure) return Infinity;
    const key = segment.journey_index ?? 0;
    const span = journeys.get(key) || { departure, arrival };
    journeys.set(key, { departure: Math.min(span.departure, departure), arrival: Math.max(span.arrival, arrival) });
  }
  return [...journeys.values()].reduce((sum, span) => sum + (span.arrival - span.departure) / 60000, 0);
}

export function compareOfferDuration(a, b) {
  const left = offerDurationMinutes(a.itinerary || a.selectedOffer?.itinerary);
  const right = offerDurationMinutes(b.itinerary || b.selectedOffer?.itinerary);
  return left === right ? 0 : left < right ? -1 : 1;
}

export function offerDates(itinerary = {}) {
  const segments = itinerary.segments?.length ? itinerary.segments : [itinerary];
  const parse = value => {
    const date = value ? new Date(value) : null;
    return date && Number.isFinite(date.getTime()) ? date : null;
  };
  return { departure: parse(segments[0]?.departure), arrival: parse(segments.at(-1)?.arrival) };
}
