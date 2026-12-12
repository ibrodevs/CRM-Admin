export function receiptRegistryHasPrice(draft = {}, calculatedTotal = 0) {
  if (Number.isFinite(Number(calculatedTotal)) && Number(calculatedTotal) !== 0) return true;
  return ['total', 'fare', 'supplierCost', 'ticketCost', 'reservedSeatCost'].some(key => {
    const value = draft[key];
    return value !== null && value !== undefined && String(value).trim() !== ''
      && Number.isFinite(Number(value));
  });
}
