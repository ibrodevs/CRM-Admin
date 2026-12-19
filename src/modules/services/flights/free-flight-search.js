import { flightIdentity } from '../search/offer-groups.js';
import { dateWithinBounds } from '../../../shared/ui/date-range.js';
import { flightLocationCode } from './airport-options.js';
import { resolveCurrency } from '../../../shared/lib/money.js';
import { resultsOf } from '../../../shared/api/client.js';
import { flightFareConditions } from './flight-fare-conditions.js';

// Counts belong to the free search; no order or participant IDs exist yet.
export function freeFlightSegments(params) {
  return params.segments?.length ? params.segments : [
    { from: params.from, to: params.to, date: params.depDate },
    { from: params.to, to: '', date: null },
  ];
}
export function freeFlightDate(value) {
  if (!(value instanceof Date)) return value || undefined;
  if (!Number.isFinite(value.getTime())) return undefined;
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`;
}
export function validateFreeFlightSearch(params, today = new Date()) {
  const segments = params.trip === 'mc' ? freeFlightSegments(params) : [{ from: params.from, to: params.to, date: params.depDate }];
  if (segments.some((s) => !s.from || !s.to || !freeFlightDate(s.date)) || (params.trip === 'rt' && !freeFlightDate(params.retDate))) return 'Заполните маршрут и даты поездки';
  if (segments.some((segment) => !dateWithinBounds(freeFlightDate(segment.date), today)) || (params.trip === 'rt' && !dateWithinBounds(freeFlightDate(params.retDate), today))) return 'Дата поездки должна быть не раньше сегодняшнего дня';
  if (segments.some((s) => flightLocationCode(s.from) === flightLocationCode(s.to))) return 'Выберите разные аэропорты отправления и прибытия';
  if (params.trip === 'rt' && freeFlightDate(params.retDate) < freeFlightDate(params.depDate)) return 'Дата возвращения должна быть не раньше вылета';
  if (params.trip === 'mc' && segments.some((s, i) => i > 0 && freeFlightDate(s.date) < freeFlightDate(segments[i - 1].date))) return 'Даты перелётов должны идти по порядку';
  if (!(params.pax?.adt >= 1)) return 'Укажите хотя бы одного взрослого пассажира';
  if (params.pax.infNoSeat > params.pax.adt) return 'На каждого младенца без места нужен отдельный взрослый сопровождающий. Добавьте взрослого или выберите младенцу место';
  return null;
}
export function freeFlightCriteria(params) {
  const pax = params.pax;
  const first = params.trip === 'mc' ? freeFlightSegments(params)[0] : { from: params.from, to: params.to, date: params.depDate };
  return {
    origin: flightLocationCode(first.from), destination: flightLocationCode(first.to), date: freeFlightDate(first.date),
    ...(params.trip === 'rt' ? { return_date: freeFlightDate(params.retDate) } : {}),
    cabin: { 'Эконом': 'economy', 'Комфорт': 'premium_economy', 'Бизнес': 'business', 'Первый': 'first' }[params.cabin] || 'economy',
    passengers: pax.adt + pax.chd + pax.infNoSeat + pax.infSeat,
    // Preserve the detailed mask alongside the current numeric passengers contract.
    passenger_types: { adults: pax.adt, children: pax.chd, infants_without_seat: pax.infNoSeat, infants_with_seat: pax.infSeat },
    special_categories: { ...pax.special }, subsidized_programs: { ...pax.subsidized },
    same_class: !!params.sameClass, allow_different_classes: !!params.allowDiffClasses,
    seek_subsidized: !!params.seekSubsidized, seek_group_fares: !!params.seekGroupFares,
    baggage: !!params.baggage, flexible_dates: !!params.flex, direct_only: !!params.direct, airline: params.airline || '',
    currency: resolveCurrency(params.currency), trip: params.trip,
    ...(params.trip === 'mc' ? { segments: freeFlightSegments(params).map((s) => ({ origin: flightLocationCode(s.from), destination: flightLocationCode(s.to), date: freeFlightDate(s.date) })) } : {}),
  };
}
export async function waitFreeFlightOffers(searchId, api, pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms)), { shouldContinue = () => true, onProgress } = {}) {
  // TTBooking SEARCHRESULT can take over a minute; never create another search
  // merely because the browser stopped waiting before the worker finished.
  let shownCount = 0;
  for (let attempt = 0; attempt < 240; attempt += 1) {
    if (!shouldContinue()) return null;
    const status = await api.searchStatus(searchId);
    if (!shouldContinue()) return null;
    if (['completed', 'partial', 'failed', 'cancelled'].includes(status.status)) {
      if (status.status === 'cancelled') throw new Error('Поиск отменён');
      if (status.status === 'failed') {
        const codes = (status.provider_runs || []).map((run) => run.error_code);
        const messages = {
          PROVIDER_NOT_CONFIGURED: 'Авиа API не настроен. Обратитесь к администратору.',
          AUTH_ERROR: 'Поставщик отклонил авторизацию. Требуется проверка API-доступа.',
          TIMEOUT: 'Поставщик не ответил в отведённое время. Попробуйте поиск позднее.',
        };
        throw new Error(codes.map((code) => messages[code]).find(Boolean) || 'Поиск у поставщика завершился ошибкой. Попробуйте позднее.');
      }
      const payload = await api.offers(searchId, { page_size: 100 });
      const rows = [...resultsOf(payload)];
      for (let page = 2; rows.length < payload.count; page += 1) {
        if (!shouldContinue()) return null;
        const batch = resultsOf(await api.offers(searchId, { page_size: 100, page }));
        if (!batch.length) break;
        rows.push(...batch);
      }
      return shouldContinue() ? rows : null;
    }
    if (onProgress && Number(status.offers_count) > shownCount) {
      const payload = await api.offers(searchId, { page_size: 100 });
      if (!shouldContinue()) return null;
      const rows = resultsOf(payload);
      shownCount = Number(payload.count) || rows.length;
      onProgress(rows, shownCount);
    }
    await pause(1000);
  }
  throw new Error('Поиск ещё выполняется. Нажмите «Продолжить ожидание», чтобы получить результат без повторного запроса.');
}
export async function searchFreeFlightOffers(params, api, pause, options = {}) {
  const created = await api.search({ kind: 'avia', criteria: freeFlightCriteria(params), ...(options.refresh ? { refresh: true } : {}) });
  options.onCreated?.(created.search_id, created);
  return waitFreeFlightOffers(created.search_id, api, pause, options);
}

export function freeFlightDraft(offer, params) {
  return {
    ...offer, _backendOfferId: offer._backendOfferId || offer.id,
    title: (offer.itinerary?.segments || []).map((s) => `${s.origin} → ${s.destination}`).join(' · '),
    sub: [
      ...(offer.itinerary?.segments || []).map(s => `${s.airline || ''} ${s.flight_number || ''} · ${s.departure || ''} → ${s.arrival || ''}`.trim()),
      ...flightFareConditions(offer.backendOffer || offer).map(rule => `${rule.k}: ${rule.v}${rule.segments ? ' · ' + rule.segments.map(segment => `${segment.route}: ${segment.v}`).join('; ') : ''}`),
    ].join(' · '),
    cost: Number(offer.backendOffer?.price?.amount ?? offer.fare), currency: offer.currency,
    ...(params.ticketMode === 'split' ? { flightDirection: params.flightDirection || 'outbound' } : {}),
    searchCriteria: freeFlightCriteria(params), selectedOffer: offer.backendOffer || offer,
  };
}

// Fare tiles represent real alternatives for the same itinerary, provider and currency.
export function freeFlightFareOptions(selected, offers) {
  const route = (offer) => JSON.stringify((offer.itinerary?.segments || []).map((s) => [s.origin, s.destination, s.departure, s.arrival, s.airline, s.flight_number]));
  const provider = (offer) => offer.provider ?? offer.backendOffer?.provider ?? offer.provider_adapter;
  if (!selected.itinerary?.segments?.length) return [selected];
  const signature = route(selected);
  const matching = offers.filter((offer) => route(offer) === signature && provider(offer) === provider(selected) && flightIdentity(offer) === flightIdentity(selected) && offer.currency === selected.currency);
  return [...new Map([selected, ...matching].map((offer) => [offer.id, offer])).values()];
}
export function freeFlightLocalPassengers(pax) {
  return [
    ['adt', 'Взрослый'], ['chd', 'Ребёнок 2–11'], ['infNoSeat', 'Младенец без места'], ['infSeat', 'Младенец с местом'],
  ].flatMap(([key, role]) => Array.from({ length: pax[key] || 0 }, (_, i) => ({ id: `${key}-${i}`, name: `${role} ${i + 1}`, role })));
}
export function freeFlightFareDetails(offer) {
  const source = offer.backendOffer || offer.selectedOffer || offer;
  const fare = typeof source.fare === 'object' && source.fare ? source.fare : {};
  const segment = source.itinerary?.segments?.[0] || {};
  const rules = flightFareConditions(source);
  const features = rules.map((rule) => ({ text: `${rule.k}: ${rule.v}`, ok: rule.tone === 'green' }));
  return { name: fare.fare_name || fare.name || fare.brand || offer.fareName, code: fare.booking_class || segment.booking_class || '—', cabin: { economy: 'Эконом', premium_economy: 'Комфорт', business: 'Бизнес', first: 'Первый' }[fare.cabin || segment.cabin] || offer.cabin, features, rules };
}
