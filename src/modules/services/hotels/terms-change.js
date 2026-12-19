export function hotelTermsSnapshot(hotel) {
 return { cancellation: hotel.cancellation || hotel.freeCancel || 'Не указано поставщиком', deadline: hotel.freeCancel || null, amount: hotel.base, currency:hotel.currency };
}
export function updatedHotelTerms(previous, updated, checkedAt = new Date().toISOString()) {
 const before=hotelTermsSnapshot(previous),after=hotelTermsSnapshot(updated);
 return {...updated,terms_checked_at:checkedAt,terms_change:JSON.stringify(before)!==JSON.stringify(after)?{before,after}:null};
}
