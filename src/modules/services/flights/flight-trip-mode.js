// The business-trip period is a hint; each ticket has its own editable dates.
export function saveSplitFlightLeg(params, patch = {}) {
  const next = { ...params, ...patch };
  if (params.ticketMode !== 'split') return next;
  const direction = params.flightDirection || 'outbound';
  return { ...next, splitLegs: { ...params.splitLegs, [direction]: { from: next.from, to: next.to, depDate: next.depDate } } };
}

export function selectSplitFlightLeg(params, direction) {
  const saved = saveSplitFlightLeg(params);
  return { ...saved, ...saved.splitLegs[direction], trip: 'ow', flightDirection: direction };
}

export function selectFlightTicketMode(params, mode) {
  const saved = saveSplitFlightLeg(params);
  const outbound = saved.ticketMode === 'split' && saved.splitLegs?.outbound || { from: saved.from, to: saved.to, depDate: saved.depDate };
  const inbound = saved.ticketMode === 'split' && saved.splitLegs?.inbound || { from: outbound.to, to: outbound.from, depDate: saved.retDate || null };
  if (mode === 'split') return { ...saved, ...outbound, ticketMode: 'split', trip: 'ow', flightDirection: 'outbound', splitLegs: { outbound, inbound } };
  return { ...saved, ...(saved.ticketMode === 'split' ? outbound : {}), ticketMode: mode, trip: mode, flightDirection: null, ...(saved.ticketMode === 'split' && mode === 'rt' ? { retDate: inbound.depDate } : {}) };
}
