// Identity is based on supplier and complete transport/property identifiers.
// Missing identity stays separate; equal names/prices are never a merge key.
export function flightIdentity(offer) {
  const raw = offer.backendOffer || offer.selectedOffer || offer;
  const segments = raw.itinerary?.segments || offer.itinerary?.segments;
  if (!segments?.length) return `unknown:${offer.id}`;
  return JSON.stringify([raw.provider || raw.supplier || offer.supplierId, raw.provider_adapter || offer.provider_adapter, raw.price?.currency || offer.currency, segments.map(s => [s.origin,s.destination,s.departure,s.arrival,s.airline,s.flight_number,s.journey_index])]);
}
export function hotelIdentity(offer) {
  const id = offer.itinerary?.property_id || offer.itinerary?.hotel_id || offer.hotel_id;
  return id ? JSON.stringify([offer.provider || offer.supplierId || offer.supplier,offer.provider_adapter,id]) : `unknown:${offer.id}`;
}
export function groupOffers(offers, identity) {
  const groups = new Map();
  for (const offer of offers) {
    const key = identity(offer);
    if (!groups.has(key)) groups.set(key, { key, primary: offer, variants: [] });
    groups.get(key).variants.push(offer);
  }
  return [...groups.values()];
}
