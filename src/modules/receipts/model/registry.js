// Prefer stable API kind codes; older UI drafts carry only translated labels.
export function isReceiptEditorDocument(document) {
  return ['itinerary_receipt', 'ticket', 'voucher'].includes(document.kind)
    || ['Маршрутная квитанция', 'Маршрут-квитанция', 'Ваучер', 'Билет'].includes(document.type);
}
