export function hotelTermsSnapshot(hotel) {
 return { cancellation: hotel.cancellation || hotel.freeCancel || 'Не указано поставщиком', deadline: hotel.freeCancel || null, amount: hotel.base, currency:hotel.currency,
   penalties:hotel.fare?.cancel || hotel.itinerary?.cancellation_rules || null };
}
const canonical = value => {
 if(Array.isArray(value))return value.map(canonical);
 if(value&&typeof value==='object')return Object.fromEntries(Object.keys(value).sort().map(key=>[key,canonical(value[key])]));
 if(typeof value==='string'&&/^\d{4}-\d{2}-\d{2}T/.test(value)&&Number.isFinite(Date.parse(value)))return new Date(value).toISOString();
 return value;
};
const sameTerms=(left,right)=>JSON.stringify(canonical(left))===JSON.stringify(canonical(right));
export function updatedHotelTerms(previous, updated, checkedAt = new Date().toISOString()) {
 const before=previous.terms_change?.before || hotelTermsSnapshot(previous),after=hotelTermsSnapshot(updated);
 return {...updated,terms_checked_at:checkedAt,terms_change:sameTerms(before,after)?null:{before,after}};
}
