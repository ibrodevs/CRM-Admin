import { plural } from '../../../shared/ui/plural.js';
import { groupOffers, hotelIdentity } from '../search/offer-groups.js';
import { updatedHotelTerms } from './terms-change.js';
import { Breadcrumbs } from '../../../shared/ui/Breadcrumbs.jsx';
import { pollHotelSearch } from './search-results.js';
import { SavedFilters } from '../../../shared/ui/SavedFilters.jsx';
import { SelectionSummary } from '../../../shared/ui/SelectionSummary.jsx';
import { CountryField } from '../../../shared/ui/CountryField.jsx';
import { useDraftState, useDraftControls } from '../../../shared/drafts/Drafts.jsx';
import { SectionInfo } from '../../../shared/ui/SectionInfo.jsx';
import { hotelStayTimes, loadHotelStayOffer } from './search-criteria.js';
import { InfoNotice } from '../../../shared/ui/InfoNotice.jsx';
import { HotelGuestCreateDrawer } from './HotelGuestCreateDrawer.jsx';
import { mergeHotelGuests, selectCreatedHotelGuest, validateHotelBookingGuests } from './guest-create.js';
import { HotelContent } from './HotelContent.jsx';
import { HotelRemarks } from './HotelRemarks.jsx';
import { HotelOccupancyPicker } from './HotelOccupancyPicker.jsx';
import { HotelMap } from './HotelMap.jsx';
import { clientsApi } from '../../clients/api.js';
import { hotelRoomsForPeople, hotelPersonToGuest, hotelGuestSelection, hotelRoomAssignments, remapHotelDraft } from './guests.js';
import { hotelPlainText, hotelBedDescription, hotelPaymentDescription, hotelCancellationDescription } from './presentation.js';
import { hotelSearchCriteria, hotelProviderCriteria, hotelDateOnly, hotelDateError, hotelOccupancy, hotelCitizenship, hotelBreakfastIncluded, revalidationNeedsConfirmation, hotelCancellationDeadline, hotelMatchesQuery } from './search-criteria.js';
import { useEffect, useRef, useState } from 'react';
import { Icon } from '../../../shared/icons/index.jsx';
import { ActionMenu } from '../../../shared/ui/ActionMenu.jsx';
import { Avatar } from '../../../shared/ui/Avatar.jsx';
import { Button } from '../../../shared/ui/Button.jsx';
import { Checkbox } from '../../../shared/ui/Checkbox.jsx';
import { DateRangeField, fmtDate } from '../../../shared/ui/DateFields.jsx';
import { EmptyState } from '../../../shared/ui/EmptyState.jsx';
import { Field } from '../../../shared/ui/Field.jsx';
import { Input } from '../../../shared/ui/Input.jsx';
import { Radio } from '../../../shared/ui/Radio.jsx';
import { SearchBox } from '../../../shared/ui/SearchBox.jsx';
import { Select } from '../../../shared/ui/Select.jsx';
import { useToast } from '../../../shared/ui/Toast.jsx';
import { HOTEL_MEALS } from '../../../legacy/data/index.jsx';
import { Topbar } from '../../../shared/ui/Topbar.jsx';
import { StackPanel, usePanelVisibility } from '../../locations/index.js';
import { UnifiedBindPicker, PeoplePickerDrawer } from '../../clients/index.js';
import { peopleOption } from '../../clients/model.js';
import { servicesApi } from '../api/servicesApi.js';
import { resultsOf } from '../../../shared/api/client.js';
import { currencySymbol, resolveCurrency } from '../../../shared/lib/money.js';







const HP_SORT_OPTS = [
  ['rec', 'Рекомендуемые'], ['cheap', 'Сначала дешёвые'], ['pricey', 'Сначала дорогие'],
  ['stars', 'По звёздам'], ['rating', 'По рейтингу'],
];
const HP_SORT_LABEL = HP_SORT_OPTS.reduce((m, [k, l]) => (m[k] = l, m), {});

const HP_RADIUS_OPTS = ['500 м', '1 км', '2 км', '5 км', '10 км', 'Без ограничений'];
const HP_STAY_TIME_OPTIONS = [
  { value: '', label: 'Стандартное время' },
  ...Array.from({ length: 24 }, (_, hour) => {
    const time = `${String(hour).padStart(2, '0')}:00`;
    return { value: time, label: time };
  }),
];

function hpM(n, currency) {
  return Number(n || 0).toLocaleString('ru-RU', { maximumFractionDigits: 2 }) + ' ' + currencySymbol(currency);
}
function hpStars(n) { return '★★★★★'.slice(0, n); }
function hpNights(ci, co) {
  if (!ci || !co) return 1;
  const d = Math.round((co - ci) / 86400000);
  return d > 0 ? d : 1;
}
function hotelOfferToUi(offer, criteria = {}) {
  const itinerary = offer.itinerary || {};
  const fare = offer.fare || {};
  const base = Number(offer.price?.amount || 0);
  const currency = resolveCurrency(offer.price?.currency);
  const rawCapacity = itinerary.max_occupancy ?? itinerary.capacity ?? fare.max_occupancy;
  const cap = Number.isFinite(Number(rawCapacity)) && Number(rawCapacity) > 0 ? Number(rawCapacity) : null;
  const cancellation = hotelCancellationDescription(fare, itinerary.cancellation_rules);
  const room = {
    id: offer.id, name: itinerary.room || 'Категория не указана', base, currency,
    beds: hotelBedDescription(itinerary.beds || itinerary.bed_type), cap,
    photo: itinerary.room_photo_url || null,
    count: typeof offer.availability === 'object' ? offer.availability.rooms ?? null : null,
    area: itinerary.area || null, floor: itinerary.floor || null,
    tariffs: [{
      id: offer.id, name: fare.name || fare.rate_name || itinerary.meal_plan || 'Тариф поставщика', price: base, currency,
      feats: [
        itinerary.meal_plan ? { ok: true, t: `Питание: ${itinerary.meal_plan}` } : null,
        cancellation ? { ok: true, t: String(cancellation) } : null,
        fare.confirmation_mode ? { ok: true, t: fare.confirmation_mode === 'ON_REQUEST' ? 'Подтверждение по запросу поставщику' : 'Онлайн-подтверждение' } : null,
        ...(fare.rooms || []).flatMap((room) => (room.information || []).map((info) => ({ ok: true, t: [room.roomName, info.title, info.text].map(hotelPlainText).filter(Boolean).join(': ') }))),
        ...(fare.information || []).map((info) => ({ ok: true, t: [info.title, info.text].map(hotelPlainText).filter(Boolean).join(': ') })),
        ...(fare.additional_charges || []).map((charge) => ({ ok: true, t: `${charge.type}: ${hpM(charge.price?.amount, charge.price?.currency)} · ${charge.isIncluded ? 'включено' : 'оплачивается в отеле'}` })),
      ].filter(Boolean),
    }],
  };
  return {
    ...offer,
    _backendOfferId: offer.id,
    id: offer.id,
    name: itinerary.property_name || offer.external_key || 'Гостиница',
    stars: itinerary.stars == null ? 0 : Number(itinerary.stars),
    addr: itinerary.address || itinerary.city || '—',
    addrFull: itinerary.address || itinerary.city || '—',
    city: itinerary.city || '',
    district: itinerary.district || itinerary.city || '',
    metro: itinerary.metro_distance ?? null,
    rating: itinerary.rating ?? null,
    ratingText: itinerary.rating_text || '',
    reviews: itinerary.reviews_count ?? null,
    base,
    breakfast: hotelBreakfastIncluded(itinerary.meal_plan),
    freeCancel: fare.free_cancel_until || itinerary.free_cancel_until || null,
    cancellation,
    payAtHotel: fare.pay_at_hotel ?? itinerary.pay_at_hotel ?? null,
    supplier: offer.provider_adapter || 'Подключённый поставщик',
    supplierId: offer.supplier || null,
    phone: itinerary.phone || '', email: itinerary.email || '', currency,
    rooms: [room],
  };
}


function HotelResultCard({ h, onPick }) {
  return (
    <div className="hp-card">
      <div className="hp-card-photo">
        {h.itinerary?.photo_url ? <img className="hp-photo" src={h.itinerary.photo_url} alt={h.name} loading="lazy" referrerPolicy="no-referrer" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <div className="hp-photo" style={{ display: 'grid', placeItems: 'center', color: 'var(--muted)' }}>Фото не передано</div>}
        {h.breakfast && <span className="hp-photo-badge"><Icon name="coffee" />Завтрак включён</span>}
      </div>
      <div className="hp-card-main">
        <div className="hp-card-name">{h.name} <span className="hp-stars">{hpStars(h.stars)}</span></div>
        <div className="hp-card-addr">{h.addr}</div>
        {(h.district || h.metro != null) && <div className="hp-card-loc"><Icon name="mapPin" />{h.district}{h.metro != null ? `${h.district ? ' · ' : ''}${h.metro} м до метро` : ''}</div>}
        <span className="hp-supplier"><Icon name="api" />{h.supplier}</span>
      </div>
      <div className="hp-card-rate">
        {h.rating != null && <div className="hp-rate-pill"><b>{h.rating}</b><span>{h.ratingText}</span></div>}
        {h.reviews != null && <div className="hp-rate-reviews">{h.reviews} отзывов</div>}
        <div className="hp-card-conds"><small>Предварительные условия · уточняются при выборе</small>
          {h.freeCancel && <div className="hp-condition ok"><Icon name="check" /><div><b>Бесплатная отмена</b><small title={h.freeCancel}>до {hotelCancellationDeadline(h.freeCancel)}</small></div></div>}
          <div className="hp-condition"><Icon name="bank" /><div><b>{hotelPaymentDescription(h.payAtHotel)}</b></div></div>
        </div>
      </div>
      <div className="hp-card-price">
        <div className="hp-price-from">от</div>
        <div className="hp-price-val">{hpM(h.base, h.currency)}</div>
        <div className="hp-price-night">за выбранный период</div>
        <Button size="sm" onClick={() => onPick(h)}>Выбрать номер</Button>
        <button className="hp-more-link" onClick={() => onPick(h)}>Подробнее о номерах</button>
      </div>
    </div>
  );
}


function HotelFilters({ stars, toggleStar, starCounts, districts, distSel, toggleDist, onReset, query, setQuery }) {
  const selCount = Object.values(stars).filter(Boolean).length + Object.values(distSel).filter(Boolean).length + (query && query.trim() ? 1 : 0);
  return (
    <aside className="hp-filters">
      <div className="hp-filters-head">
        <span>Фильтры{selCount > 0 && <span className="flt-count">{selCount}</span>}</span>
        <button className="hp-reset" onClick={onReset}>Очистить</button>
      </div>


      <SearchBox value={query || ''} onChange={setQuery} placeholder="Поиск отелей" style={{ minWidth: 0, width: '100%', height: 42, margin: '4px 0 10px' }} />

      <div className="hp-filter-block">
        <div className="hp-filter-title">Звёзды</div>
        {[5, 4, 3, 2, 0].map((s) => (
          <label key={s} className="hp-check-row">
            <Checkbox on={!!stars[s]} onChange={() => toggleStar(s)} />
            <span className="hp-check-label">{s ? s + (s === 5 ? ' звёзд' : ' звезды') : 'Без звёзд'}</span>
            <span className="hp-check-cnt">{starCounts[s] || 0}</span>
          </label>
        ))}
      </div>

      <div className="hp-filter-block">
        <div className="hp-filter-title">Район</div>
        {districts.map((d) => (
          <label key={d} className="hp-check-row">
            <Checkbox on={!!distSel[d]} onChange={() => toggleDist(d)} />
            <span className="hp-check-label">{d}</span>
          </label>
        ))}
      </div>
    </aside>
  );
}




function HotelPicker({ participants, group = false, onApply, onCancel, currency, orderId, initialSearch, selectionMode = 'booking' }) {
  const panelVisible = usePanelVisibility();
  const toast = useToast();
  const [crmGuests, setCrmGuests] = useDraftState(`HotelPicker/${orderId || 'free'}`, 'crmGuests', []);
  const hotelDraft = useDraftControls(`HotelPicker/${orderId || 'free'}`);
  const [guestsLoading, setGuestsLoading] = useState(false);
  const [guestsError, setGuestsError] = useState('');
  const [addedGuests, setAddedGuests] = useDraftState(`HotelPicker/${orderId || 'free'}`, "addedGuests", []);
  const [createGuestOpen, setCreateGuestOpen] = useState(false);
  const [editGuestPersonId, setEditGuestPersonId] = useState(null);
  const [addingOffer, setAddingOffer] = useState(false);
  const [guestBookingError, setGuestBookingError] = useState('');
  const hasOrderGuests = !!orderId || (Array.isArray(participants) && participants.length > 0);
  const PAX = hasOrderGuests ? mergeHotelGuests(participants || [], addedGuests) : crmGuests;


  const [dest, setDest] = useDraftState(`HotelPicker/${orderId || 'free'}`, "dest", initialSearch?.destination || '');
  const [destLocation, setDestLocation] = useDraftState(`HotelPicker/${orderId || 'free'}`, "destLocation", null);
  const [radius, setRadius] = useDraftState(`HotelPicker/${orderId || 'free'}`, "radius", '2 км');
  const [checkin, setCheckin] = useDraftState(`HotelPicker/${orderId || 'free'}`, "checkin", initialSearch?.start ? new Date(`${initialSearch.start}T12:00:00`) : null);
  const [checkout, setCheckout] = useDraftState(`HotelPicker/${orderId || 'free'}`, "checkout", initialSearch?.end ? new Date(`${initialSearch.end}T12:00:00`) : null);
  const [earlyArrivalTime, setEarlyArrivalTime] = useDraftState(`HotelPicker/${orderId || 'free'}`, "earlyArrivalTime", '');
  const [lateDepartureTime, setLateDepartureTime] = useDraftState(`HotelPicker/${orderId || 'free'}`, "lateDepartureTime", '');
  const [occupancyRooms, setOccupancyRooms] = useDraftState(`HotelPicker/${orderId || 'free'}`, "occupancyRooms", () => initialSearch?.guests && participants?.length ? hotelRoomsForPeople(participants, initialSearch.start) : Array.from({ length: group ? Math.max(1, Math.ceil(PAX.length / 2)) : 1 }, (_, i) => ({ adults: group ? Math.max(1, Math.min(2, PAX.length - i * 2)) : 2, childrenAges: [] })));
  const occupancy = hotelOccupancy(occupancyRooms);
  const searchRooms = occupancyRooms.length;
  const searchGuests = occupancy.guests;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const dateError = hotelDateError(checkin, checkout, today);
  const [meal, setMeal] = useDraftState(`HotelPicker/${orderId || 'free'}`, "meal", 'BB');
  const [freeCancelOnly, setFreeCancelOnly] = useDraftState(`HotelPicker/${orderId || 'free'}`, "freeCancelOnly", false);
  const [citizenship, setCitizenship] = useDraftState(`HotelPicker/${orderId || 'free'}`, "citizenship", '');


  const [stars, setStars] = useDraftState(`HotelPicker/${orderId || 'free'}`, "stars", {});
  const [distSel, setDistSel] = useDraftState(`HotelPicker/${orderId || 'free'}`, "distSel", {});
  const [hotelQ, setHotelQ] = useDraftState(`HotelPicker/${orderId || 'free'}`, "hotelQ", '');
  const [sort, setSort] = useDraftState(`HotelPicker/${orderId || 'free'}`, "sort", 'rec');
  const [liveHotels, setLiveHotels] = useDraftState(`HotelPicker/${orderId || 'free'}`, "liveHotels", []);
  const [searching, setSearching] = useState(false);
  const [activeSearch, setActiveSearch] = useDraftState(`HotelPicker/${orderId || 'free'}`, 'activeSearch', null);
  const [searchProgress, setSearchProgress] = useState('');
  const searchRequest = useRef(0), searchAbort = useRef(null), searchInFlight = useRef(false);
  useEffect(() => {
    setSearching(false); searchInFlight.current = false;
    return () => { searchRequest.current++; searchAbort.current?.abort(); searchInFlight.current = false; };
  }, [dest, destLocation, checkin, checkout, occupancyRooms, meal, citizenship, radius, earlyArrivalTime, lateDepartureTime, currency]);
  const [openingHotel, setOpeningHotel] = useState(false);
  const selectingHotel = useRef(false);
  const [searchError, setSearchError] = useState('');
  useEffect(() => { setSearchError(''); }, [dest, checkin, checkout, occupancyRooms]);
  const [hasSearched, setHasSearched] = useDraftState(`HotelPicker/${orderId || 'free'}`, "hasSearched", false);
  const [mapOpen, setMapOpen] = useState(false);


  const [activeHotel, setActiveHotel] = useDraftState(`HotelPicker/${orderId || 'free'}`, "activeHotel", null);
  const [panel, setPanel] = useDraftState(`HotelPicker/${orderId || 'free'}`, "panel", null);
  const roomSearchVersion = useRef(0);
  const [roomSearchUnavailable, setRoomSearchUnavailable] = useState(false);
  const [groupMode, setGroupMode] = useDraftState(`HotelPicker/${orderId || 'free'}`, "groupMode", group);

  const [selRoom, setSelRoom] = useDraftState(`HotelPicker/${orderId || 'free'}`, "selRoom", null);
  const [selTariff, setSelTariff] = useDraftState(`HotelPicker/${orderId || 'free'}`, "selTariff", null);


  const [bedType, setBedType] = useDraftState(`HotelPicker/${orderId || 'free'}`, "bedType", 'double');
  const [mainGuest, setMainGuest] = useDraftState(`HotelPicker/${orderId || 'free'}`, "mainGuest", 0);
  const [guestSel, setGuestSel] = useDraftState(`HotelPicker/${orderId || 'free'}`, "guestSel", {});
  const [specialReq, setSpecialReq] = useDraftState(`HotelPicker/${orderId || 'free'}`, "specialReq", '');
  const [hotelRemarks, setHotelRemarks] = useDraftState(`HotelPicker/${orderId || 'free'}`, "hotelRemarks", []);
  const [guestRooms, setGuestRooms] = useDraftState(`HotelPicker/${orderId || 'free'}`, "guestRooms", {});


  const [roomGroups, setRoomGroups] = useDraftState(`HotelPicker/${orderId || 'free'}`, "roomGroups", []);
  const [editRoomId, setEditRoomId] = useState(null);
  const [addRoomOpen, setAddRoomOpen] = useState(false);


  const [supplierComment, setSupplierComment] = useDraftState(`HotelPicker/${orderId || 'free'}`, "supplierComment", '');
  const [savedGuestIds, setSavedGuestIds] = useDraftState(`HotelPicker/${orderId || 'free'}`, 'guestIds', []);
  const currentGuestIds = JSON.stringify(PAX.map((guest) => String(guest.person || guest.id)));
  useEffect(() => {
    if (!PAX.length || JSON.stringify(savedGuestIds) === currentGuestIds) return;
    if (savedGuestIds.length) {
      const next = remapHotelDraft(savedGuestIds, PAX, { selection: guestSel, assignments: guestRooms, mainGuest, groups: roomGroups });
      setGuestSel(next.selection); setGuestRooms(next.assignments); setMainGuest(next.mainGuest); setRoomGroups(next.groups);
    }
    setSavedGuestIds(JSON.parse(currentGuestIds));
  }, [currentGuestIds]);

  useEffect(() => {
    if (panel !== 'pax' || hasOrderGuests) return undefined;
    const controller = new AbortController();
    setGuestsLoading(true); setGuestsError('');
    clientsApi.persons({}, controller.signal).then((payload) => {
      if (!controller.signal.aborted) setCrmGuests((current) => mergeHotelGuests(current, resultsOf(payload).map(hotelPersonToGuest)));
    }).catch((error) => {
      if (!controller.signal.aborted) setGuestsError(error.message || 'Не удалось загрузить гостей');
    }).finally(() => { if (!controller.signal.aborted) setGuestsLoading(false); });
    return () => controller.abort();
  }, [panel, hasOrderGuests]);

  const nights = hpNights(checkin, checkout);


  const starCounts = liveHotels.reduce((a, h) => { a[h.stars] = (a[h.stars] || 0) + 1; return a; }, {});
  const anyStar = Object.values(stars).some(Boolean);
  const anyDist = Object.values(distSel).some(Boolean);
  const hq = hotelQ.trim().toLowerCase();
  let list = liveHotels.filter((h) => (!anyStar || stars[h.stars])
    && (!anyDist || distSel[h.district])
    && (!hq || hotelMatchesQuery(h, hq))
    && (!freeCancelOnly || h.freeCancel));
  list = [...list].sort((a, b) => {
    if (sort === 'cheap') return a.base - b.base;
    if (sort === 'pricey') return b.base - a.base;
    if (sort === 'stars') return b.stars - a.stars;
    if (sort === 'rating') return b.rating - a.rating;
    return b.rating - a.rating;
  });
  const hotelGroups = groupOffers(list, hotelIdentity);
  const resetFilters = () => { setStars({}); setDistSel({}); setFreeCancelOnly(false); setHotelQ(''); };
  const criteriaFor = (overrides = {}) => hotelSearchCriteria({ dest, destLocation, checkin: overrides.checkin ?? checkin, checkout: overrides.checkout ?? checkout,
    ...hotelStayTimes({ early_arrival_time: earlyArrivalTime, late_departure_time: lateDepartureTime }, overrides), occupancyRooms: overrides.occupancyRooms ?? occupancyRooms,
    citizenship, meal, radius, currency });
  const canResumeSearch = activeSearch?.signature === JSON.stringify(criteriaFor());
  const runHotelSearch = async (overrides = {}) => {
    if (searchInFlight.current || selectingHotel.current) return undefined;
    const requestedDateError = hotelDateError(overrides.checkin ?? checkin, overrides.checkout ?? checkout, today);
    if (requestedDateError || !dest.trim() || !hotelOccupancy(overrides.occupancyRooms ?? occupancyRooms).valid) {
      const message = requestedDateError || (!dest.trim() ? 'Укажите локацию или отель' : 'Укажите возраст каждого ребёнка');
      setSearchError(message); toast(message, 'err'); return;
    }
    const criteria = criteriaFor(overrides), signature = JSON.stringify(criteria);
    const request = ++searchRequest.current, controller = new AbortController();
    searchAbort.current?.abort(); searchAbort.current = controller; searchInFlight.current = true;
    setSearching(true); setSearchError(''); setHasSearched(true); setSearchProgress('Запускаем поиск…');
    if (activeSearch?.signature !== signature) setLiveHotels([]);
    setStars({}); setDistSel({}); setHotelQ('');
    try {
      const created = activeSearch?.signature === signature ? { search_id: activeSearch.id } : await servicesApi.search({ kind: 'hotel', criteria });
      if (request !== searchRequest.current || controller.signal.aborted) return;
      setActiveSearch({ id: created.search_id, signature });
      const result = await pollHotelSearch(created.search_id, servicesApi, { signal: controller.signal,
        onProgress: (rows, status) => {
          if (request !== searchRequest.current) return;
          setLiveHotels(rows.map(hotelOfferToUi));
          setSearchProgress(status.status === 'pending' ? 'Запрос ожидает обработки в очереди. Повторно запускать поиск не нужно.' : 'Получаем цены и условия от поставщиков…');
        },
      });
      if (!result || request !== searchRequest.current) return;
      if (result.pending) { setSearchProgress('Поиск ещё выполняется. Нажмите «Продолжить поиск» — получим результат того же запроса.'); return; }
      setActiveSearch(null); setSearchProgress('');
      const offers = result.rows.map(hotelOfferToUi);
      setLiveHotels(offers); toast(`Получено вариантов: ${offers.length}`, 'ok'); return offers;
    } catch (error) {
      if (controller.signal.aborted || request !== searchRequest.current) return;
      if (error.terminal || error.code === 'NOT_FOUND' || error.status === 404) setActiveSearch(null);
      setSearchError(error.message || 'Не удалось выполнить поиск гостиниц'); setSearchProgress('');
      toast(error.message || 'Не удалось выполнить поиск гостиниц', 'err');
    } finally { if (request === searchRequest.current) { setSearching(false); searchInFlight.current = false; } }
  };
  const openHotel = async (h, requestedGuests = searchGuests) => {
    if (selectingHotel.current) return false;
    const version = roomSearchVersion.current;
    if (h.provider_adapter === 'hotelbook') {
      selectingHotel.current = true; setOpeningHotel(true); setSearchError('');
      try {
        const offer = await loadHotelStayOffer(h, servicesApi.revalidate);
        if (version !== roomSearchVersion.current) return false;
        h = updatedHotelTerms(h, hotelOfferToUi(offer));
        setLiveHotels((rows) => rows.map((row) => row.id === h.id ? h : row));
      } catch (error) {
        const message = error.message || 'Не удалось получить актуальные условия тарифа. Повторите выбор.';
        setSearchError(message); toast(message, 'err'); return false;
      } finally { selectingHotel.current = false; setOpeningHotel(false); }
    }
    if (version !== roomSearchVersion.current) return false;
    setRoomSearchUnavailable(false);
    setActiveHotel(h);
    setGuestRooms({});
    setSpecialReq('');
    setHotelRemarks([]);
    const r = h.rooms[0];
    setSelRoom(r);
    setGuestSel(hasOrderGuests ? Object.fromEntries(PAX.slice(0, Math.min(requestedGuests, r.cap || requestedGuests)).map((_, i) => [i, true])) : {});
    setMainGuest(0);
    setSelTariff(r.tariffs[0]);
    setBedType(String(r.beds).toLowerCase().includes('twin') || String(r.beds).toLowerCase().includes('раздельн') ? 'twin' : 'double');
    setPanel('room');
    return true;
  };
  const pickRoom = (r) => { setSelRoom(r); setSelTariff(r.tariffs[0]); setBedType(String(r.beds).toLowerCase().includes('twin') || String(r.beds).toLowerCase().includes('раздельн') ? 'twin' : 'double'); };


  const proceedFromRoom = (tariff) => {
    if (groupMode && !activeHotel.rooms.every(room => room.cap != null)) {
      toast('Поставщик не передал вместимость номера — групповое размещение нельзя проверить', 'err');
      return;
    }
    setActiveHotel(current => ({...current, terms_change:null}));
    setSelTariff(tariff);
    if (groupMode) {

      if (activeHotel.provider_adapter === 'hotelbook') {
        const slots = hotelRoomAssignments([], {}, 0, activeHotel.fare?.rooms).slots;
        let offset = 0;
        setRoomGroups(slots.map((slot, i) => {
          const members = PAX.map((_, index) => index).slice(offset, offset + slot.capacity);
          offset += slot.capacity;
          return { id: `hb-rg-${i}`, cat: selRoom.id, bed: bedType, members };
        }));
        setPanel('group');
        return;
      }
      const seeded = [];
      const cats = activeHotel.rooms;
      let idx = 0;
      for (let i = 0; i < PAX.length; i += 2) {
        const members = [i]; if (i + 1 < PAX.length) members.push(i + 1);
        const cat = i === 0 ? selRoom : cats[Math.min(idx % 3 + 1, cats.length - 1)];
        const bed = String(cat.beds).toLowerCase().includes('twin') || String(cat.beds).toLowerCase().includes('раздельн') ? 'twin' : 'double';
        seeded.push({ id: 'rg' + i, cat: cat.id, bed, members });
        idx++;
      }
      setRoomGroups(seeded);
      setPanel('group');
    } else {
      setPanel('pax');
    }
  };


  const catById = (id) => activeHotel ? (activeHotel.rooms.find((r) => r.id === id) || activeHotel.rooms[0]) : null;
  const accommodationTotal = !activeHotel ? 0 : Number(selTariff?.price || activeHotel.base || 0);

  const grandTotal = accommodationTotal;


  const conflicts = (() => {
    if (!activeHotel) return [];
    const out = [];
    const seen = {};
    roomGroups.forEach((g) => {
      const cap = catById(g.cat).cap;
      g.members.forEach((m, i) => {
        if (cap != null && i >= cap) out.push({ type: 'capacity', pax: m, room: g.id, desc: `В номере уже размещено ${cap} ${cap === 1 ? 'гость' : 'гостя'} — превышение вместимости.` });
        if (seen[m] != null) out.push({ type: 'multi', pax: m, room: g.id, desc: `Пассажир уже назначен в другой номер (№${seen[m] + 1}).` });
        else seen[m] = roomGroups.indexOf(g);
      });
    });
    PAX.forEach((_, i) => { if (seen[i] == null) out.push({ type: 'unassigned', pax: i, room: null, desc: 'Гость не размещён ни в одном номере.' }); });
    return out;
  })();
  const totalCap = roomGroups.reduce((s, g) => { const c = catById(g.cat); return s + (c?.cap || 0); }, 0);


  const buildOffer = (sub) => ({
    _backendOfferId: activeHotel._backendOfferId,
    ...(activeHotel.provider_adapter === 'hotelbook' ? {
      guestRoomRefs: groupMode ? PAX.map((_, i) => `room:${roomGroups.findIndex((room) => room.members.includes(i))}`) : hotelRoomAssignments(PAX, guestSel, mainGuest, activeHotel.fare?.rooms, guestRooms).refs,
      hotelRemarks,
      hotelOperatorRequest: specialReq,
    } : {}),
    title: activeHotel.name + ' · ' + activeHotel.stars + '★',
    sub,
    guestBookingDocuments: Object.fromEntries((groupMode ? PAX : hotelGuestSelection(PAX, guestSel, mainGuest)).filter((p) => p.person && p.bookingDocument).map((p) => [p.person, p.bookingDocument])),
    cost: grandTotal, fee: 0, supplier: activeHotel.supplier,
    itinerary: activeHotel.itinerary,
    info: [{ l: 'Заезд', v: [fmtDate(checkin), hotelStayTimes(activeHotel.itinerary).checkinTime].filter(Boolean).join(' ') }, { l: 'Выезд', v: [fmtDate(checkout), hotelStayTimes(activeHotel.itinerary).checkoutTime].filter(Boolean).join(' ') }, { l: 'Ночей', v: nights }],
    tags: [selRoom.name, activeHotel.itinerary?.meal_plan].filter(Boolean),
    currency: activeHotel.currency,
    ...(hasOrderGuests
      ? { participantIds: (groupMode ? PAX : hotelGuestSelection(PAX, guestSel, mainGuest)).map((p) => p.serverId || p.id) }
      : { guestPersonIds: (groupMode ? PAX : hotelGuestSelection(PAX, guestSel, mainGuest)).map((p) => p.person), guestNames: (groupMode ? PAX : hotelGuestSelection(PAX, guestSel, mainGuest)).map((p) => p.name) }),
  });
  const acceptCreatedGuest = (guest) => {
    const next = editGuestPersonId
      ? { guests: mergeHotelGuests(PAX, [guest]), selection: guestSel, mainGuest }
      : selectCreatedHotelGuest(PAX, guestSel, mainGuest, guest);
    if (hasOrderGuests) setAddedGuests((current) => mergeHotelGuests(current, [guest]));
    else setCrmGuests(next.guests);
    setGuestSel(next.selection);
    setMainGuest(next.mainGuest);
    setGuestBookingError('');
    toast(editGuestPersonId ? 'Данные гостя сохранены' : 'Гость сохранён в CRM и выбран для бронирования', 'ok');
  };
  const finalizeSingle = async () => {
    if (addingOffer) return;
    setAddingOffer(true); setGuestBookingError('');
    try {
      if (activeHotel.provider_adapter === 'hotelbook') await validateHotelBookingGuests(hotelGuestSelection(PAX, guestSel, mainGuest), clientsApi, { documentRequired: true, checkout: hotelDateOnly(checkout) });
      const sub = `${selRoom.name} · ${nights} ${nights === 1 ? 'ночь' : 'ночи'} · ${selTariff.name}`;
      await onApply?.(buildOffer(sub));
      hotelDraft.clear();
      toast('Вариант гостиницы выбран', 'ok');
      closeAll();
    } catch (error) { setGuestBookingError(error.message || 'Не удалось добавить гостиницу'); }
    finally { setAddingOffer(false); }
  };
  const finalizeGroup = async () => {
    if (addingOffer) return;
    if (activeHotel.provider_adapter === 'hotelbook') {
      const slots = hotelRoomAssignments([], {}, 0, activeHotel.fare?.rooms).slots;
      if (slots.length !== roomGroups.length || slots.some((slot, i) => roomGroups[i].members.length !== slot.capacity)
        || PAX.some((_, i) => roomGroups.filter((room) => room.members.includes(i)).length !== 1)) {
        toast('Распределение гостей должно соответствовать номерам тарифа HBPRO. Для другого состава выполните новый поиск.', 'err');
        return;
      }
    }
    const sub = `${roomGroups.length} ${plural(roomGroups.length, ['номер','номера','номеров'])} · ${PAX.length} ${plural(PAX.length, ['гость','гостя','гостей'])} · ${nights} ${nights === 1 ? 'ночь' : 'ночи'}`;
    setAddingOffer(true); setGuestBookingError('');
    try {
      await onApply?.(buildOffer(sub));
      hotelDraft.clear();
      toast('Групповой вариант гостиницы выбран', 'ok');
      closeAll();
    } catch (error) { setGuestBookingError(error.message || 'Не удалось добавить гостиницу'); }
    finally { setAddingOffer(false); }
  };

  const closeAll = () => { roomSearchVersion.current += 1; setPanel(null); setActiveHotel(null); setRoomGroups([]); setEditRoomId(null); setAddRoomOpen(false); };
  useEffect(() => {
    if (!panelVisible) { closeAll(); setMapOpen(false); setCreateGuestOpen(false); }
  }, [panelVisible]);

  const searchHotelStay = async (draft) => {
    const version = ++roomSearchVersion.current;
    const hotel = activeHotel;
    const offers = await runHotelSearch(draft);
    if (!offers) return false;
    if (version !== roomSearchVersion.current) return false;
    const updated = offers.find((offer) => offer.supplier === hotel.supplier && (
      hotel.itinerary?.hotel_id && offer.itinerary?.hotel_id
        ? String(offer.itinerary.hotel_id) === String(hotel.itinerary.hotel_id)
        : offer.name === hotel.name && offer.addr === hotel.addr
    ));
    if (updated && !await openHotel(updated, hotelOccupancy(draft.occupancyRooms).guests)) return false;
    setCheckin(draft.checkin);
    setCheckout(draft.checkout);
    setOccupancyRooms(draft.occupancyRooms);
    setEarlyArrivalTime(draft.earlyArrivalTime ?? earlyArrivalTime);
    setLateDepartureTime(draft.lateDepartureTime ?? lateDepartureTime);
    if (updated) setRoomSearchUnavailable(false);
    else setRoomSearchUnavailable(true);
    return true;
  };

  const guestsLabel = `${searchRooms} ${plural(searchRooms, ['номер','номера','номеров'])} для ${searchGuests} ${plural(searchGuests, ['гостя','гостей','гостей'])}`;
  const [independentStay, setIndependentStay] = useState(false);
  const contextMismatch = initialSearch && ((initialSearch.destination && dest !== initialSearch.destination) || (initialSearch.start && hotelDateOnly(checkin) !== initialSearch.start) || (initialSearch.end && hotelDateOnly(checkout) !== initialSearch.end) || (initialSearch.guests && searchGuests !== initialSearch.guests));
  const applyTripContext = () => {
    searchAbort.current?.abort(); searchRequest.current += 1; searchInFlight.current = false; setSearching(false);
    setDest(initialSearch.destination || ''); setDestLocation(null);
    setCheckin(initialSearch.start ? new Date(`${initialSearch.start}T12:00:00`) : null);
    setCheckout(initialSearch.end ? new Date(`${initialSearch.end}T12:00:00`) : null);
    if (participants?.length) setOccupancyRooms(hotelRoomsForPeople(participants, initialSearch.start));
    setLiveHotels([]); setHasSearched(false); setActiveSearch(null); setSearchError('');
  };

  return (
    <div className="fade-in hp-root">
      {contextMismatch && !independentStay && <InfoNotice role="status"><span>Параметры размещения отличаются от поездки. Можно искать отдельный отель или применить город, даты и состав поездки.</span><Button variant="secondary" size="sm" onClick={applyTripContext}>Применить данные поездки</Button><Button variant="ghost" size="sm" onClick={() => setIndependentStay(true)}>Оставить отдельное размещение</Button></InfoNotice>}

      <div className="hp-searchbar">
        {searchError && dateError && <InfoNotice icon="calendar" tone={searchError ? 'error' : 'info'} role={searchError ? 'alert' : 'status'}>{dateError === 'Выберите даты заезда и выезда' ? 'Выберите даты заезда и выезда для поиска свободных номеров.' : dateError}</InfoNotice>}
        <div className="hp-search-row">
          <div className="hp-field hp-field-dest" title="Поиск по названию отеля, городу, адресу, организации или достопримечательности">
            <span className="hp-flabel">Локация или отель</span>
            <Input locationScope="hotel" value={dest} onChange={(e) => { setDest(e.target.value); setDestLocation(e.target.location || null); }} aria-label="Локация или отель" placeholder="Город, отель или адрес" leadIcon="mapPin" />
          </div>
          <div className="hp-field hp-field-radius">
            <span className="hp-flabel">Радиус</span>
            <Select options={HP_RADIUS_OPTS} value={radius} onChange={(e) => setRadius(e.target.value)} />
          </div>
          <div className="hp-field hp-field-date hp-field-period">
            <span className="hp-flabel">Заезд — Выезд</span>
            <DateRangeField startVal={checkin} endVal={checkout} minDate={today} requireComplete error={Boolean(searchError && dateError)} placeholder="Выберите даты заезда и выезда"
              onChange={(start, end) => { setCheckin(start); setCheckout(end); }} />
          </div>
          <div className="hp-field hp-field-guests">
            <span className="hp-flabel">Номера и гости</span>
            <HotelOccupancyPicker rooms={occupancyRooms} onChange={setOccupancyRooms} />
          </div>
          <Button className="hp-find-btn" size="field" disabled={searching} onClick={runHotelSearch}>{searching ? <><span className="hp-spinner" aria-hidden="true" />Поиск…</> : <><Icon name="search" />Найти</>}</Button>
        </div>

        <div className="hp-search-row hp-search-row-2">
          <div className="hp-field hp-field-meal"><span className="hp-flabel">Питание</span><div className="hp-meal-tabs">
            {HOTEL_MEALS.map((m) => (
              <button key={m.id} className={'hp-meal-tab' + (meal === m.id ? ' active' : '')} onClick={() => setMeal(m.id)} title={m.full}>{m.label}</button>
            ))}
          </div></div>
          <label className="hp-field hp-field-stay-time">
            <span className="hp-flabel">Ранний заезд</span>
            <Select aria-label="Ранний заезд" options={HP_STAY_TIME_OPTIONS} value={earlyArrivalTime} disabled={searching || openingHotel} onChange={(event) => { setEarlyArrivalTime(event.target.value); setLiveHotels([]); setHasSearched(false); setSearchError(''); }} />
          </label>
          <label className="hp-field hp-field-stay-time">
            <span className="hp-flabel">Поздний выезд</span>
            <Select aria-label="Поздний выезд" options={HP_STAY_TIME_OPTIONS} value={lateDepartureTime} disabled={searching || openingHotel} onChange={(event) => { setLateDepartureTime(event.target.value); setLiveHotels([]); setHasSearched(false); setSearchError(''); }} />
          </label>
          <div className="hp-field hp-field-sm">
            <span className="hp-flabel">Гражданство гостей</span>
            <CountryField value={citizenship} onChange={setCitizenship} title="Гражданство гостей" placeholder="Все" allowEmpty emptyLabel="Все" />
          </div>
          <label className="hp-inline-check">
            <Checkbox on={freeCancelOnly} onChange={() => setFreeCancelOnly((v) => !v)} />
            Бесплатная отмена
          </label>
          {PAX.length > 0 && <label className="hp-inline-check">
            <Checkbox on={groupMode} onChange={() => setGroupMode((v) => !v)} />
            Групповое размещение
          </label>}
        </div>
      </div>


      <SavedFilters namespace="hotels-results" value={{ stars, distSel, hotelQ, sort }} onApply={saved => { setStars(saved.stars); setDistSel(saved.distSel); setHotelQ(saved.hotelQ); setSort(saved.sort); }} />
      <div className="hp-results-head">
        <h3 className="hp-results-title">Результаты поиска <span>(отелей: {hotelGroups.length} · предложений: {list.length})</span></h3>
        <div className="hp-results-tools">
          <div className="hp-sort">
            <span>Сортировка:</span>
            <ActionMenu
              trigger={<button className="hp-sort-btn"><span>{HP_SORT_LABEL[sort]}</span><Icon name="chevDown" /></button>}
              items={HP_SORT_OPTS.map(([k, l]) => ({ icon: sort === k ? 'check' : undefined, label: l, onClick: () => setSort(k) }))} />
          </div>
          <button type="button" className="hp-map-btn" onClick={() => setMapOpen(true)}><Icon name="mapPin" />Карта</button>
        </div>
      </div>

      <div className="hp-layout section-workspace">
        <HotelFilters
          stars={stars} toggleStar={(s) => setStars((p) => ({ ...p, [s]: !p[s] }))} starCounts={starCounts}
          districts={[...new Set(liveHotels.map((hotel) => hotel.district).filter((district) => district && district !== '—'))]} distSel={distSel} toggleDist={(d) => setDistSel((p) => ({ ...p, [d]: !p[d] }))}
          query={hotelQ} setQuery={setHotelQ}
          onReset={resetFilters} />

        <div className="hp-results" aria-busy={searching}>
          {searching && <div className="hp-search-progress" role="status"><span className="hp-spinner" aria-hidden="true" /><div><b>Ищем доступные номера</b><small>{searchProgress || 'Получаем цены и условия от поставщиков…'}</small></div></div>}
          {!searching && canResumeSearch && <InfoNotice role="status"><span>{searchProgress || 'Поиск сохранён. Продолжите ожидание, чтобы получить актуальные номера.'}</span><Button variant="secondary" size="sm" onClick={() => runHotelSearch()}>Продолжить поиск</Button></InfoNotice>}
          {openingHotel && <InfoNotice role="status">Уточняем цену, штрафы и условия тарифа…</InfoNotice>}
          {searchError && <div className="hp-search-error" role="alert">{searchError}</div>}
          {list.length ? hotelGroups.map(group => <section className="hotel-offer-group" key={group.key}>
            <HotelResultCard h={group.primary} onPick={hotel => openHotel(hotel)} />
            {group.variants.length > 1 && <div className="hotel-offer-alternatives"><strong>Варианты номеров и условий · {group.variants.length}</strong>{group.variants.map(h => <button type="button" key={h.id} onClick={() => openHotel(h)}><span>{h.rooms[0]?.name} · {h.itinerary?.meal_plan || 'Питание не указано'} · {h.supplier}<small>{h.cancellation || (h.freeCancel ? `Отмена до ${hotelCancellationDeadline(h.freeCancel)}` : 'Условия отмены не указаны')}</small></span><strong>{hpM(h.base,h.currency)}</strong></button>)}</div>}
          </section>) : !searching && !searchError && !canResumeSearch && <EmptyState icon="building" title={hasSearched ? 'Ничего не найдено' : 'Найдите отель'} sub={hasSearched ? 'Измените фильтры или параметры поиска' : 'Укажите отель и даты, затем нажмите «Найти»'} />}
        </div>
      </div>


      {mapOpen && <StackPanel title="Отели на карте" width="min(1440px,96vw)" onClose={() => setMapOpen(false)} closeOnBackdrop className="hp-map-panel">
        <div className="hp-map-layout">
          <div className="hp-map-sidebar">
            <HotelFilters stars={stars} toggleStar={(s) => setStars((p) => ({ ...p, [s]: !p[s] }))} starCounts={starCounts}
              districts={[...new Set(liveHotels.map((hotel) => hotel.district).filter((district) => district && district !== '—'))]}
              distSel={distSel} toggleDist={(d) => setDistSel((p) => ({ ...p, [d]: !p[d] }))}
              query={hotelQ} setQuery={setHotelQ} onReset={resetFilters} />
            <label className="hp-inline-check"><Checkbox on={freeCancelOnly} onChange={() => setFreeCancelOnly((v) => !v)} />Бесплатная отмена</label>
            <p role="status">Найдено вариантов: {list.length}</p>
            <div className="hp-map-offers">{list.map((hotel) => <button type="button" className="hp-map-offer" key={hotel.id} disabled={searching} onClick={() => openHotel(hotel)}>
              <b>{hotel.name}</b><small>{hotel.addr}</small><strong>{hpM(hotel.base, hotel.currency)}</strong><span>Выбрать номер</span>
            </button>)}</div>
            {!list.length && <EmptyState icon="building" title={hasSearched ? 'Ничего не найдено' : 'Сначала найдите отель'} sub="Задайте параметры поиска или измените фильтры" />}
          </div>
          <HotelMap hotels={list} onPick={hotel => openHotel(hotel)} />
        </div>
      </StackPanel>}

      {panel === 'room' && activeHotel && (
        <RoomPanel hotel={activeHotel} selRoom={selRoom} selTariff={selTariff} onPickRoom={pickRoom}
          checkin={checkin} checkout={checkout} guestsLabel={guestsLabel} nights={nights}
          onClose={closeAll} onProceed={proceedFromRoom} groupMode={groupMode}
          occupancyRooms={occupancyRooms} onSearchStay={searchHotelStay} searching={searching || openingHotel} searchError={searchError} unavailable={roomSearchUnavailable}
          onContact={async () => {
            try {
              const result = await servicesApi.revalidate(activeHotel._backendOfferId);
              const updated = updatedHotelTerms(activeHotel, hotelOfferToUi(result.offer));
              setActiveHotel(updated);
              setSelRoom(updated.rooms[0]);
              setSelTariff(updated.rooms[0].tariffs[0]);
              setLiveHotels((hotels) => hotels.map((hotel) => hotel.id === updated.id ? updated : hotel));
              toast(result.revalidation?.status === 'price_changed' ? 'Цена изменилась. Показан актуальный тариф.' : 'Наличие и цена подтверждены поставщиком', 'ok');
            } catch (error) { toast(error.message, 'err'); }
          }} />
      )}

      {panel === 'pax' && activeHotel && (
        <PaxPlacementPanel orderId={orderId} selectionMode={selectionMode === 'proposal' ? 'proposal' : orderId ? 'order' : 'booking'} hotel={activeHotel} room={selRoom} tariff={selTariff} pax={PAX} nights={nights}
          checkin={checkin} checkout={checkout} requestedGuests={searchGuests} requestedRooms={searchRooms}
          guestsLoading={guestsLoading} guestsError={guestsError} onCreateGuest={() => { setEditGuestPersonId(null); setCreateGuestOpen(true); }} onEditGuest={(guest) => { setEditGuestPersonId(guest.person); setCreateGuestOpen(true); }} addingOffer={addingOffer} guestBookingError={guestBookingError}
          bedType={bedType} setBedType={setBedType} mainGuest={mainGuest} setMainGuest={setMainGuest}
          guestSel={guestSel} setGuestSel={setGuestSel} guestRooms={guestRooms} setGuestRooms={setGuestRooms} specialReq={specialReq} setSpecialReq={setSpecialReq} hotelRemarks={hotelRemarks} setHotelRemarks={setHotelRemarks}
          onClose={closeAll} onBack={() => setPanel('room')} onAdd={finalizeSingle} />
      )}

      {createGuestOpen && <HotelGuestCreateDrawer key={editGuestPersonId || "new"} personId={editGuestPersonId} documentRequired={activeHotel?.provider_adapter !== 'aanda'} checkout={hotelDateOnly(checkout)} orderId={orderId} onClose={() => setCreateGuestOpen(false)} onCreated={acceptCreatedGuest} />}

      {panel === 'group' && activeHotel && (
        <GroupAccommodationPanel hotel={activeHotel} pax={PAX} nights={nights} checkin={checkin} checkout={checkout}
          roomGroups={roomGroups} setRoomGroups={setRoomGroups} catById={catById} totalCap={totalCap}
          onAddRoom={() => setAddRoomOpen(true)} onEditRoom={(id) => setEditRoomId(id)}
          onClose={closeAll} onBack={() => setPanel('room')} onContinue={() => setPanel('matrix')} />
      )}

      {panel === 'matrix' && activeHotel && (
        <RoomingMatrixPanel hotel={activeHotel} pax={PAX} roomGroups={roomGroups} setRoomGroups={setRoomGroups}
          catById={catById} conflicts={conflicts} nights={nights} checkin={checkin} checkout={checkout}
          onEditRoom={(id) => setEditRoomId(id)} onConflicts={() => setPanel('conflicts')}
          onClose={closeAll} onBack={() => setPanel('group')} onContinue={() => setPanel('confirm')} />
      )}

      {panel === 'conflicts' && activeHotel && (
        <ConflictsPanel hotel={activeHotel} pax={PAX} roomGroups={roomGroups} setRoomGroups={setRoomGroups}
          catById={catById} conflicts={conflicts} nights={nights} checkin={checkin} checkout={checkout}
          onClose={closeAll} onBack={() => setPanel('matrix')} />
      )}

      {panel === 'confirm' && activeHotel && (
        <ConfirmPanel hotel={activeHotel} pax={PAX} roomGroups={roomGroups} catById={catById}
          nights={nights} checkin={checkin} checkout={checkout}
          accommodationTotal={accommodationTotal}
          grandTotal={grandTotal} meal={meal}
          supplierComment={supplierComment} setSupplierComment={setSupplierComment}
          onClose={closeAll} onBack={() => setPanel('matrix')} onBook={finalizeGroup} />
      )}


      {addRoomOpen && activeHotel && (
        <RoomGroupEditor title="Добавление номера" hotel={activeHotel}
          onClose={() => setAddRoomOpen(false)}
          onSave={(data) => { setRoomGroups((gs) => [...gs, { id: 'rg' + Date.now(), cat: data.cat, bed: data.bed, members: [] }]); setAddRoomOpen(false); toast('Номер добавлен', 'ok'); }} />
      )}
      {editRoomId && activeHotel && (() => {
        const g = roomGroups.find((x) => x.id === editRoomId);
        if (!g) return null;
        return <GroupCompositionEditor hotel={activeHotel} pax={PAX} roomGroups={roomGroups} group={g} catById={catById}
          onClose={() => setEditRoomId(null)}
          onSave={(members) => {
            setRoomGroups((gs) => gs.map((x) => x.id === g.id ? { ...x, members } : { ...x, members: x.members.filter((m) => !members.includes(m)) }));
            setEditRoomId(null);
          }}
          onRemove={() => { setRoomGroups((gs) => gs.filter((x) => x.id !== g.id)); setEditRoomId(null); }} />;
      })()}
    </div>
  );
}


function HotelPanelHead({ hotel, checkin, checkout, nights, guestsLabel, guests, rooms, onEdit, occupancyRooms, onSearchStay, searching = false, searchError = '', onEditingChange }) {
  const [editing, setEditing] = useDraftState(`hotel-header/${hotel.id}`, "editing", false);
  const [draft, setDraft] = useDraftState(`hotel-header/${hotel.id}`, "draft", null);
  const startEditing = () => {
    if (!onSearchStay) { onEdit?.(); return; }
    const times = hotelStayTimes(hotel.itinerary);
    setDraft({ checkin, checkout, earlyArrivalTime: times.earlyArrivalTime, lateDepartureTime: times.lateDepartureTime,
      occupancyRooms: occupancyRooms.map((room) => ({ ...room, childrenAges: [...room.childrenAges] })) });
    setEditing(true); onEditingChange?.(true);
  };
  const stopEditing = () => { setEditing(false); onEditingChange?.(false); };
  const apply = async () => { if (await onSearchStay(draft)) stopEditing(); };
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const draftError = editing ? hotelDateError(draft.checkin, draft.checkout, today) : '';
  const draftOccupancy = editing ? hotelOccupancy(draft.occupancyRooms) : null;
  const roomCount = occupancyRooms?.length ?? rooms ?? 1;
  const guestCount = occupancyRooms ? hotelOccupancy(occupancyRooms).guests : guests;
  const stayNights = editing ? hpNights(draft.checkin, draft.checkout) : nights;
  const stayTimes = hotelStayTimes(hotel.itinerary, editing ? draft : {});
  const nightsText = `${stayNights} ${stayNights % 10 === 1 && stayNights % 100 !== 11 ? 'ночь' : [2, 3, 4].includes(stayNights % 10) && ![12, 13, 14].includes(stayNights % 100) ? 'ночи' : 'ночей'}`;
  const placement = guestCount != null ? `${roomCount} ${plural(roomCount, ['номер','номера','номеров'])} · ${guestCount} ${plural(guestCount, ['гость','гостя','гостей'])}` : guestsLabel;
  return (
    <div className="hp-panel-head">
      <div className="hp-head-property">
        {hotel.itinerary?.photo_url ? <img className="hp-photo hp-photo-sm" src={hotel.itinerary.photo_url} alt={hotel.name} referrerPolicy="no-referrer" style={{ objectFit: 'cover' }} /> : <span className="hp-hotel-fallback" aria-hidden="true"><Icon name="building" /></span>}
        <div className="hp-ph-info">
          <div className="hp-ph-name">{hotel.name} <span className="hp-stars">{hpStars(hotel.stars)}</span></div>
          <div className="hp-ph-addr">{hotel.addr}{hotel.metro != null ? ` · ${hotel.metro} м до метро` : ''}</div>
          <span className="hp-supplier"><Icon name="api" />{hotel.supplier}</span>
        </div>
      </div>
      <div className="hp-head-search">
        <fieldset className="hp-head-fields" disabled={searching} aria-busy={searching}>
          <div className="hp-field hp-head-period">
            <span className="hp-flabel">Заезд — Выезд</span>
            {editing ? <DateRangeField startVal={draft.checkin} endVal={draft.checkout} minDate={today} requireComplete
              placeholder="Выберите даты заезда и выезда" onChange={(start, end) => setDraft((value) => ({ ...value, checkin: start, checkout: end }))} />
              : <div className="hp-head-value"><Icon name="calendar" /><span>{fmtDate(checkin)} — {fmtDate(checkout)}</span></div>}
          </div>
          <div className="hp-field hp-head-occupancy">
            <span className="hp-flabel">Номера и гости</span>
            {editing ? <HotelOccupancyPicker rooms={draft.occupancyRooms} onChange={(value) => setDraft((current) => ({ ...current, occupancyRooms: value }))} />
              : <div className="hp-head-value"><Icon name="users" /><span>{placement}</span></div>}
          </div>
          <Button className="hp-head-action" icon={editing ? 'search' : undefined} variant={editing ? 'primary' : 'secondary'}
            disabled={searching || (editing && (!!draftError || !draftOccupancy.valid))} onClick={editing ? apply : startEditing}>
            {searching ? 'Поиск…' : editing ? 'Найти' : 'Изменить'}
          </Button>
          {editing && hotel.provider_adapter === 'hotelbook' && <div className="hp-head-stay-times">
            <div className="hp-field"><span className="hp-flabel">Ранний заезд</span><Select aria-label="Ранний заезд" options={HP_STAY_TIME_OPTIONS} value={draft.earlyArrivalTime} onChange={(event) => setDraft((value) => ({ ...value, earlyArrivalTime: event.target.value }))} /></div>
            <div className="hp-field"><span className="hp-flabel">Поздний выезд</span><Select aria-label="Поздний выезд" options={HP_STAY_TIME_OPTIONS} value={draft.lateDepartureTime} onChange={(event) => setDraft((value) => ({ ...value, lateDepartureTime: event.target.value }))} /></div>
          </div>}
        </fieldset>
        <div className="hp-head-meta">
          <span>{nightsText}</span>
          {stayTimes.checkinTime && <span>{stayTimes.earlyArrivalTime ? 'Ранний заезд' : 'Заезд'}: {stayTimes.checkinTime}</span>}
          {stayTimes.checkoutTime && <span>{stayTimes.lateDepartureTime ? 'Поздний выезд' : 'Выезд'}: {stayTimes.checkoutTime}</span>}
          <button type="button" style={{ visibility: editing ? 'visible' : 'hidden' }} aria-hidden={!editing} tabIndex={editing ? 0 : -1} disabled={!editing || searching} onClick={stopEditing}>Отменить изменения</button>
        </div>
        {editing && (draftError || searchError) && <div className="hp-head-error" role="alert">{draftError || searchError}</div>}
      </div>
    </div>
  );
}

function RoomPanel({ hotel, selRoom, selTariff, onPickRoom, checkin, checkout, guestsLabel, nights, onClose, onProceed, groupMode, onContact, occupancyRooms, onSearchStay, searching, searchError, unavailable }) {
  const [headerEditing, setHeaderEditing] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  useEffect(() => setTermsAccepted(false), [hotel.terms_checked_at]);
  return (
    <StackPanel workspace title="Выбор номера" width="min(1240px,96vw)" onClose={onClose}>
      <Breadcrumbs items={[{label:'Подбор услуг'}, {label:'Отели',onClick:onClose}, {label:'Выбор номера'}]} />
      <HotelPanelHead hotel={hotel} checkin={checkin} checkout={checkout} nights={nights} guestsLabel={guestsLabel} onEdit={onClose}
        occupancyRooms={occupancyRooms} onSearchStay={onSearchStay} searching={searching} searchError={searchError} onEditingChange={setHeaderEditing} />

      {searching && <div className="hp-search-progress" role="status"><span className="hp-spinner" />Ищем номера по новым параметрам…</div>}
      {unavailable && <EmptyState icon="building" title="Нет номеров на выбранные даты и состав гостей" sub="Измените параметры в шапке или вернитесь к списку отелей" />}
      {!searching && !unavailable && <>
      {hotel.provider_adapter === 'hotelbook' && <HotelContent offerId={hotel._backendOfferId} />}
      {hotel.terms_change && <section role="alert" className="hotel-terms-change"><h4>Поставщик обновил условия</h4><p>Ранее: {hotel.terms_change.before.cancellation}{hotel.terms_change.before.deadline && ` · до ${hotelCancellationDeadline(hotel.terms_change.before.deadline)}`} · {hpM(hotel.terms_change.before.amount,hotel.terms_change.before.currency)}</p><p>Сейчас: {hotel.terms_change.after.cancellation}{hotel.terms_change.after.deadline && ` · до ${hotelCancellationDeadline(hotel.terms_change.after.deadline)}`} · {hpM(hotel.terms_change.after.amount,hotel.terms_change.after.currency)}</p><label><input type="checkbox" checked={termsAccepted} onChange={event=>setTermsAccepted(event.target.checked)} />Подтверждаю актуальные условия</label></section>}
      {hotel.terms_checked_at && <p className="hint">Проверено: {new Date(hotel.terms_checked_at).toLocaleString('ru-RU')}</p>}
      <div className="hp-room-grid">

        <div className="hp-room-col">
          <div className="hp-col-title">1. Выберите категорию номера</div>
          {hotel.rooms.map((r) => (
            <div key={r.id} className={'hp-roomcat' + (selRoom.id === r.id ? ' sel' : '')} onClick={() => onPickRoom(r)}>
              <div className="hp-rc-main">
                <div className="hp-rc-name">{r.name}</div>
                <div className="hp-rc-meta">{r.cap != null ? `до ${r.cap} ${r.cap === 1 ? 'гостя' : 'гостей'} · ` : ''}{r.beds}</div>
                {r.count != null && <div className="hp-rc-left">{r.count} {r.count === 1 ? 'номер' : 'номеров'}</div>}
              </div>
              <div className="hp-rc-price">{hpM(r.base, r.currency)}</div>
            </div>
          ))}
          <div className="hp-room-help"><button disabled={headerEditing} onClick={onContact}>Проверить наличие и цену у поставщика</button></div>
        </div>


        <div className="hp-room-col">
          <div className="hp-col-title">2. {selRoom.name}</div>
          {selRoom.photo && <div className="hp-gallery"><img className="hp-gallery-main" src={selRoom.photo} alt={selRoom.name} /></div>}
          <div className="hp-room-specs">
            {selRoom.area && <span><Icon name="grid" />{selRoom.area} м²</span>}
            {selRoom.floor && <span><Icon name="building" />Этаж {selRoom.floor}</span>}
            {selRoom.cap != null && <span><Icon name="users" />{selRoom.cap} гостя</span>}
            <span><Icon name="bed" />{selRoom.beds}</span>
          </div>
          <div className="hp-col-subtitle">Питание</div>
          <div className="hp-room-line"><Icon name="coffee" />{hotel.itinerary?.meal_plan || 'Питание не указано поставщиком'}</div>
          <div className="hp-col-subtitle">Условия отмены</div>
          <div className="hp-room-line"><Icon name="docs" />{hotelCancellationDescription(hotel.fare, hotel.cancellation) || (hotel.freeCancel ? `Бесплатная отмена до ${hotelCancellationDeadline(hotel.freeCancel)}` : 'Поставщик не передал условия отмены')}</div>
          <div className="hp-col-subtitle">Условия оплаты</div>
          <div className="hp-room-line"><Icon name="bank" />{hotelPaymentDescription(hotel.payAtHotel)}</div>
        </div>


        <div className="hp-room-col">
          <div className="hp-col-title">3. Доступные тарифы</div>
          <div className="hp-tariff-note">Цена поставщика за выбранный период</div>
          {selRoom.tariffs.map((t) => (
            <div key={t.id} className={'hp-tariff' + (selTariff.id === t.id ? ' sel' : '')} onClick={() => onPickRoom && undefined}>
              {t.badge && <span className="hp-tariff-badge">{t.badge}</span>}
              <div className="hp-tariff-price">{hpM(t.price, t.currency)}<small>за период</small></div>
              {t.feats.map((f, i) => (<div key={i} className={'hp-tariff-feat ' + (f.ok ? 'ok' : 'no')}><Icon name={f.ok ? 'check' : 'x'} />{f.t}</div>))}
              <Button size="sm" style={{ width: '100%', marginTop: 10 }} variant={selTariff.id === t.id ? 'primary' : 'secondary'}
                disabled={headerEditing || (!!hotel.terms_change && !termsAccepted)} onClick={() => onProceed(t)}>{groupMode ? 'Выбрать и разместить' : 'Выбрать этот тариф'}</Button>
            </div>
          ))}
          <div className="hp-room-footnote">Состав цены и правила показываются только в объёме, который передал поставщик.</div>
        </div>
      </div>
      </>}
    </StackPanel>
  );
}


function PaxPlacementPanel({ orderId, selectionMode = 'booking', hotel, room, tariff, pax, nights, checkin, checkout, requestedGuests, requestedRooms, guestsLoading, guestsError, onCreateGuest, onEditGuest, addingOffer, guestBookingError, bedType, setBedType, mainGuest, setMainGuest, guestSel, setGuestSel, guestRooms, setGuestRooms, specialReq, setSpecialReq, hotelRemarks, setHotelRemarks, onClose, onBack, onAdd }) {
  const [peopleOpen, setPeopleOpen] = useState(false);
  const selected = pax.map((_, i) => i).filter((i) => guestSel[i]);
  const cap = Math.min(room.cap || requestedGuests, requestedGuests);
  const fixedBeds = hotel.provider_adapter === 'hotelbook';
  const selectedPeople = hotelGuestSelection(pax, guestSel, mainGuest);
  const roomAssignments = hotelRoomAssignments(pax, guestSel, mainGuest, hotel.fare?.rooms, guestRooms);
  const placementReady = (!fixedBeds || roomAssignments.valid && hotelRemarks.every((item) => item.data === null || item.data.trim())) && selected.length === requestedGuests && requestedGuests <= cap && selected.includes(mainGuest);
  useEffect(() => { if (selected.length && !selected.includes(mainGuest)) setMainGuest(selected[0]); }, [selected.join(','), mainGuest]);
  const toggleGuest = (i) => {
    if (guestSel[i]) { const n = { ...guestSel }; delete n[i]; setGuestSel(n); }
    else { if (selected.length >= cap) return; setGuestSel({ ...guestSel, [i]: true }); }
  };
  const total = tariff.price;
  return (
    <StackPanel showDraftNotice={false} title="Пассажиры и размещение" width="min(1180px,96vw)" onClose={onClose}
      footer={<>
        <Button variant="secondary" icon="chevLeft" onClick={onBack}>Назад</Button>
        <div style={{ flex: 1 }} />
        <SelectionSummary amount={total} currency={tariff.currency} caption={`Итого · гостей: ${requestedGuests}`}>Бронь ещё не создана</SelectionSummary>
        <Button icon="check" disabled={!placementReady || guestsLoading || addingOffer} onClick={onAdd}>{selectionMode === 'proposal' ? 'Добавить в КП' : selectionMode === 'order' ? 'Добавить в заказ' : 'В подборку'}</Button>
      </>}>
      <HotelPanelHead hotel={hotel} checkin={checkin} checkout={checkout} nights={nights} guests={requestedGuests} rooms={requestedRooms} onEdit={onBack} />

      <div className="hp-pax-grid">
        <div>
          <div className="hp-col-subtitle">1. Выбранный номер</div>
          <div className="hp-selroom-card">
            <div>
              <div className="hp-rc-name">{room.name}</div>
              <div className="hp-room-specs sm">
                {room.area && <span><Icon name="grid" />{room.area} м²</span>}{room.floor && <span><Icon name="building" />Этаж {room.floor}</span>}{room.cap != null && <span><Icon name="users" />{room.cap} гостя</span>}
              </div>
              <div className="hp-room-line sm"><Icon name="docs" />{hotelCancellationDescription(hotel.fare, hotel.cancellation) || (hotel.freeCancel ? `Бесплатная отмена до ${hotelCancellationDeadline(hotel.freeCancel)}` : 'Условия отмены не переданы')}</div>
            </div>
            <div className="hp-selroom-price"><span>Цена за период</span><b>{hpM(tariff.price, tariff.currency)}</b></div>
          </div>

          <div className="hp-col-subtitle">2. Тип размещения</div>
          {fixedBeds ? <div className="hp-room-line"><Icon name="bed" />{room.beds}</div> : <div className="hp-bed-opts" role="radiogroup" aria-label="Тип размещения">
            {[['double', '1 двуспальная кровать'], ['twin', '2 раздельные кровати']].map(([value, label]) => <label key={value} className={'hp-bed-opt' + (bedType === value ? ' sel' : '')}>
              <input type="radio" name="hotel-bed-preference" checked={bedType === value} onChange={() => setBedType(value)} />
              <span>{label}</span><Icon name="bed" />
            </label>)}
          </div>}
          {fixedBeds && <InfoNotice icon="alertCircle">Тип кровати указан поставщиком для выбранного тарифа.</InfoNotice>}

          <div className="hp-col-subtitle">3. Гости номера</div>
          <InfoNotice icon="alertCircle">Выерите гостей, которые будут проживать в номере. Назначено {selected.length} из {requestedGuests}</InfoNotice>
          {guestsLoading && <div className="hp-hint" role="status">Загружаем гостей из CRM…</div>}
          {guestsError && <div className="hp-hint" role="alert">{guestsError}</div>}
          {!guestsLoading && !guestsError && !pax.length && <InfoNotice icon="alertCircle">Гостей пока нет. Добавьте нового гостя здесь — выбранный отель и тариф сохранятся.</InfoNotice>}
          <Button variant="secondary" icon="users" iconRight="chevRight" disabled={guestsLoading || addingOffer} onClick={()=>setPeopleOpen(true)}>Выбрать гостей · {selected.length} из {requestedGuests}</Button>
          {guestBookingError && <div className="hp-placement-alert" role="alert">{guestBookingError}</div>}
          <div className="hp-guest-list">
            {selected.map(i=><div key={i} className="hp-guest-row sel"><Avatar name={pax[i].name} size={32} /><div className="hp-guest-info"><div className="nm">{pax[i].name}</div><div className="mt">{pax[i].dob?`Дата рождения: ${pax[i].dob}`:'Данные гостя из CRM'}</div></div>{pax[i].person&&<Button variant="ghost" size="sm" icon="edit" aria-label={`Изменить данные ${pax[i].name}`} disabled={addingOffer} onClick={()=>onEditGuest(pax[i])} />}<Button variant="ghost" size="sm" icon="x" aria-label={`Убрать ${pax[i].name}`} disabled={addingOffer} onClick={()=>toggleGuest(i)} /></div>)}
          </div>
          {peopleOpen&&<PeoplePickerDrawer open title="Выбор гостей номера" orderId={orderId} participants={pax} options={pax} optionsAreParticipants allowAnonymous value={selected.map(i=>peopleOption(pax[i],{participant:true}))} maxSelected={cap} minSelected={0} onClose={()=>setPeopleOpen(false)} onCreate={onCreateGuest} onEdit={row=>{if(row.source.person)onEditGuest(row.source);}} onApply={rows=>setGuestSel(Object.fromEntries(rows.map(row=>[pax.findIndex(person=>peopleOption(person,{participant:true}).id===row.id),true]).filter(([i])=>i>=0)))} />}
          {room.cap != null && selected.length >= room.cap && <div className="hp-cap-note"><Icon name="alertCircle" />Максимальное размещение — {room.cap} гостя</div>}
        </div>

        <div>
          {fixedBeds && roomAssignments.slots.length > 1 && <div>
            <div className="hp-col-subtitle">Распределение по номерам</div>
            <div className="hp-room-assignments">
              {selected.map((i) => <div key={i} className="hp-room-assignment">
                <div className="hp-room-assignment-guest"><Avatar name={pax[i].name} size={30} /><b>{pax[i].name}</b></div>
                <Field label={`Номер для ${pax[i].name}`}><Select value={roomAssignments.byIndex[i] || ''} onChange={(event) => setGuestRooms((old) => ({ ...old, [i]: event.target.value }))}
                  options={roomAssignments.slots.map((slot, n) => ({ value: `room:${n}`, label: `Номер ${n + 1} · ${slot.name} · ${slot.capacity} гостя` }))} /></Field>
              </div>)}
              {!selected.length && <InfoNotice icon="alertCircle">Выберите гостей, чтобы распределить их по номерам.</InfoNotice>}
            </div>
            {!roomAssignments.valid && selected.length > 0 && <div className="hp-placement-alert" role="alert"><Icon name="alertCircle" /><span>Количество гостей в каждом номере должно соответствовать тарифу.</span></div>}
          </div>}
          <div className="hp-col-subtitle">4. Основной гость</div>
          <InfoNotice icon="alertCircle">Укажите гостя, который будет основным при проживании</InfoNotice>
          <div className="hp-main-guest">
            {selected.map((i) => (
              <label key={i} className={'hp-mg-row' + (mainGuest === i ? ' sel' : '')} onClick={() => setMainGuest(i)}>
                <input type="radio" name="hotel-main-guest" aria-label={pax[i].name} checked={mainGuest === i} onChange={() => setMainGuest(i)} />
                <div><div className="nm">{pax[i].name}</div><div className="mt">{pax[i].dob ? `Дата рождения: ${String(pax[i].dob).replace(/^(\d{4})-(\d{2})-(\d{2})$/, '$3.$2.$1')}` : 'Основной гость номера'}</div></div>
              </label>
            ))}
            {!selected.length && <InfoNotice icon="alertCircle">Сначала выберите гостей номера</InfoNotice>}
          </div>

          {fixedBeds && <HotelRemarks offerId={hotel._backendOfferId} value={hotelRemarks} onChange={setHotelRemarks} operatorRequest={specialReq} onOperatorRequestChange={setSpecialReq} />}
          {!fixedBeds && <><div className="hp-col-subtitle">5. Специальные пожелания <span className="hp-opt">(необязательно)</span></div>
          <textarea className="hp-textarea" rows={4} maxLength={2000} value={specialReq} onChange={(e) => setSpecialReq(e.target.value)}
            placeholder="Например: высокий этаж, ранний заезд, кровати рядом, тихий номер и т.д." /></>}

          <div className="hp-summary">
            <div className="hp-sum-title">Итог размещения</div>
            <div className="hp-sum-row"><span>Номер</span><b>{room.name}</b></div>
            <div className="hp-sum-row"><span>Тип размещения</span><b>{fixedBeds ? room.beds : bedType === 'double' ? '1 двуспальная кровать' : '2 раздельные кровати'}</b></div>
            <div className="hp-sum-row top"><span>Гости</span><b className="hp-sum-guests">{selectedPeople.map((p) => p.name).join(', ') || `${requestedGuests} ${plural(requestedGuests, ['гость','гостя','гостей'])} — выберите людей из CRM`}</b></div>
            <div className="hp-sum-divider" />
            <div className="hp-sum-row"><span>Стоимость за период</span><b>{hpM(tariff.price, tariff.currency)}</b></div>
            <div className="hp-sum-row"><span>Количество ночей</span><b>{nights}</b></div>
            <div className="hp-sum-total"><span>Итого</span><b>{hpM(total, tariff.currency)}</b></div>
          </div>
          {!placementReady && <InfoNotice icon="alertCircle">Назначьте {requestedGuests} {requestedGuests === 1 ? 'гостя' : 'гостей'} и выберите основного гостя.</InfoNotice>}
          <div className="hp-room-footnote">Номер будет добавлен в заказ. Бронирование запускается отдельно после подтверждения.</div>
        </div>
      </div>
    </StackPanel>
  );
}


function GroupAccommodationPanel({ hotel, pax, nights, checkin, checkout, roomGroups, setRoomGroups, catById, totalCap, onAddRoom, onEditRoom, onClose, onBack, onContinue }) {
  const [q, setQ] = useState('');
  const assigned = new Set(roomGroups.flatMap((g) => g.members));
  const selectedGuests = pax.map((_, i) => i).filter((i) => assigned.has(i));
  const s = q.trim().toLowerCase();
  const shown = pax.map((p, i) => ({ p, i })).filter(({ p }) => !s || p.name.toLowerCase().includes(s));
  const allDistributed = selectedGuests.length === pax.length && totalCap >= pax.length;

  return (
    <StackPanel title="Создание групп проживания" width="min(1180px,96vw)" onClose={onClose}
      footer={<>
        <Button variant="secondary" icon="chevLeft" onClick={onBack}>Назад</Button>
        <div style={{ flex: 1 }} />
        <Button variant="secondary" onClick={onClose}>Отмена</Button>
        <Button icon="chevRight" iconRight="chevRight" onClick={onContinue}>Продолжить к размещению гостей</Button>
      </>}>
      <HotelPanelHead hotel={hotel} checkin={checkin} checkout={checkout} nights={nights} guests={pax.length} rooms={roomGroups.length} onEdit={onBack} />

      <InfoNotice icon="alertCircle">Создайте группы проживания и распределите гостей по номерам. Одна группа = один номер.</InfoNotice>

      <div className="hp-group-grid">
        <div>
          <div className="hp-col-title">1. Гости для размещения</div>
          <InfoNotice icon="alertCircle">Выберите гостей, которых необходимо разместить</InfoNotice>
          <SearchBox value={q} onChange={setQ} placeholder="Поиск пассажира" />
          <div className="hp-selcount">Выбрано {selectedGuests.length} из {pax.length}<button onClick={() => setRoomGroups((gs) => gs.map((g) => ({ ...g, members: [] })))}>Очистить</button></div>
          <div className="hp-guest-list">
            {shown.map(({ p, i }) => {
              const on = assigned.has(i);
              const room = roomGroups.find((g) => g.members.includes(i));
              return (
                <div key={i} className={'hp-guest-row' + (on ? ' sel' : '')}>
                  <Checkbox on={on} onChange={() => {}} style={{ pointerEvents: 'none' }} />
                  <Avatar name={p.name} size={32} />
                  <div className="hp-guest-info"><div className="nm">{p.name}</div><div className="mt">{p.docType || 'Паспорт'} {p.docNo || p.doc}{room ? ' · ' + catById(room.cat).name : ''}</div></div>
                  <span className="hp-guest-role">{p.role}</span>
                </div>
              );
            })}
          </div>
          <div className="hp-cap-note info"><Icon name="alertCircle" />При необходимости вы сможете изменить состав групп позже в заказе.</div>
        </div>

        <div>
          <div className="hp-col-title">2. Группы проживания (номера)</div>
          <InfoNotice icon="alertCircle">Создайте группы проживания и укажите тип номера</InfoNotice>
          <button className="hp-add-room" onClick={onAddRoom}><Icon name="plus" />Добавить группу</button>
          {roomGroups.map((g, idx) => {
            const cat = catById(g.cat);
            return (
              <div key={g.id} className="hp-roomgroup">
                <span className="hp-rg-num">{idx + 1}</span>
                <div className="hp-rg-main">
                  <div className="hp-rg-name">{cat.name}</div>
                  <div className="hp-rg-bed"><Icon name="bed" />{g.bed === 'double' ? '1 двуспальная кровать' : '2 раздельные кровати'}</div>
                </div>
                <span className={'hp-rg-count' + (g.members.length > cat.cap ? ' over' : '')}>{g.members.length} / {cat.cap} {cat.cap === 1 ? 'гость' : 'гостя'}</span>
                <button className="hp-rg-ic" onClick={() => onEditRoom(g.id)}><Icon name="edit" /></button>
                <button className="hp-rg-ic" onClick={() => setRoomGroups((gs) => gs.filter((x) => x.id !== g.id))}><Icon name="trash" /></button>
              </div>
            );
          })}
          <div className={'hp-distrib-note' + (allDistributed ? ' ok' : ' warn')}>
            <Icon name={allDistributed ? 'checkCircle' : 'alertCircle'} />
            {allDistributed
              ? `Все распределены. Суммарная вместимость номеров: ${totalCap} гостей`
              : `Распределено ${selectedGuests.length} из ${pax.length}. Вместимость номеров: ${totalCap} гостей`}
          </div>
        </div>
      </div>
    </StackPanel>
  );
}


function RoomingMatrixPanel({ hotel, pax, roomGroups, setRoomGroups, catById, conflicts, nights, checkin, checkout, onEditRoom, onConflicts, onClose, onBack, onContinue }) {
  const [q, setQ] = useState('');
  const memberRoom = (i) => roomGroups.findIndex((g) => g.members.includes(i));
  const assign = (paxIdx, roomId) => {
    setRoomGroups((gs) => gs.map((g) => {
      if (g.id === roomId) return g.members.includes(paxIdx) ? { ...g, members: g.members.filter((m) => m !== paxIdx) } : { ...g, members: [...g.members, paxIdx] };
      return { ...g, members: g.members.filter((m) => m !== paxIdx) };
    }));
  };
  const s = q.trim().toLowerCase();
  const rows = pax.map((p, i) => ({ p, i })).filter(({ p }) => !s || p.name.toLowerCase().includes(s));

  return (
    <StackPanel title="Матрица расселения" width="min(1240px,96vw)" onClose={onClose}
      footer={<>
        <Button variant="secondary" icon="chevLeft" onClick={onBack}>Назад к группам</Button>
        <div style={{ flex: 1 }} />
        <Button icon="chevRight" onClick={onContinue}>К подтверждению</Button>
      </>}>
      <HotelPanelHead hotel={hotel} checkin={checkin} checkout={checkout} nights={nights} guests={pax.length} rooms={roomGroups.length} onEdit={onBack} />

      <InfoNotice icon="alertCircle">Матрица показывает размещение гостей по номерам. Нажимайте на ячейки, чтобы переместить гостя между номерами.</InfoNotice>

      {conflicts.length > 0 && (
        <div className="hp-conflict-banner">
          <Icon name="alertCircle" />Обнаружено конфликтов: {conflicts.length}. Их необходимо решить перед бронированием.
          <button onClick={onConflicts}>Показать конфликты</button>
        </div>
      )}

      <div className="hp-matrix-tools">
        <SearchBox value={q} onChange={setQ} placeholder="Поиск по гостям" style={{ width: 240 }} />
        <span className="hp-matrix-count">Гостей: {pax.length} · Номеров: {roomGroups.length}</span>
      </div>

      <div className="hp-matrix-wrap">
        <table className="hp-matrix">
          <thead>
            <tr>
              <th className="hp-mx-corner">Гости ({pax.length})</th>
              {roomGroups.map((g, idx) => (
                <th key={g.id} className="hp-mx-room" onClick={() => onEditRoom(g.id)}>
                  <span className="hp-mx-roomno">№{idx + 1}</span>
                  <span className="hp-mx-roomname">{catById(g.cat).name}</span>
                  <span className="hp-mx-roomcap">{g.members.length}/{catById(g.cat).cap}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ p, i }) => {
              const homeRoom = memberRoom(i);
              return (
                <tr key={i}>
                  <td className="hp-mx-guest">
                    <Avatar name={p.name} size={28} />
                    <div><div className="nm">{p.name}</div><div className="mt">{homeRoom < 0 ? 'Не размещён' : 'Номер №' + (homeRoom + 1)}</div></div>
                  </td>
                  {roomGroups.map((g) => {
                    const here = g.members.includes(i);
                    const over = g.members.length > catById(g.cat).cap;
                    return (
                      <td key={g.id} className={'hp-mx-cell' + (here ? ' on' : '') + (here && over ? ' over' : '')} onClick={() => assign(i, g.id)}>
                        {here ? <span className="hp-mx-chip">{p.name.split(' ')[0]} {p.name.split(' ')[1] ? p.name.split(' ')[1][0] + '.' : ''}<Icon name="x" /></span> : <span className="hp-mx-plus">+</span>}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </StackPanel>
  );
}


function ConflictsPanel({ hotel, pax, roomGroups, setRoomGroups, catById, conflicts, nights, checkin, checkout, onClose, onBack }) {
  const toast = useToast();
  const [tab, setTab] = useState('all');
  const groups = {
    capacity: conflicts.filter((c) => c.type === 'capacity'),
    multi: conflicts.filter((c) => c.type === 'multi'),
    unassigned: conflicts.filter((c) => c.type === 'unassigned'),
  };
  const TABS = [
    ['all', 'Все конфликты', conflicts.length],
    ['capacity', 'Превышение вместимости', groups.capacity.length],
    ['multi', 'Назначен в несколько номеров', groups.multi.length],
    ['unassigned', 'Не размещены', groups.unassigned.length],
  ];
  const shown = tab === 'all' ? conflicts : groups[tab];
  const roomIdx = (id) => roomGroups.findIndex((g) => g.id === id);

  const resolve = (c) => {
    if (c.type === 'multi' || c.type === 'capacity') {

      setRoomGroups((gs) => {
        let removed = false;
        const cleaned = gs.map((g) => { if (g.members.includes(c.pax)) { removed = true; return { ...g, members: g.members.filter((m) => m !== c.pax) }; } return g; });
        const free = cleaned.find((g) => g.members.length < catById(g.cat).cap);
        return cleaned.map((g) => g === free ? { ...g, members: [...g.members, c.pax] } : g);
      });
    } else if (c.type === 'unassigned') {
      setRoomGroups((gs) => {
        const free = gs.find((g) => g.members.length < catById(g.cat).cap);
        return gs.map((g) => g === free ? { ...g, members: [...g.members, c.pax] } : g);
      });
    }
    toast('Конфликт решён', 'ok');
  };
  const resolveAll = () => { shown.forEach(resolve); };

  const conflictTitle = { capacity: 'Превышение вместимости', multi: 'Назначен в несколько номеров', unassigned: 'Гость не размещён' };

  return (
    <StackPanel title="Конфликты размещения" width="min(1100px,96vw)" onClose={onClose}
      footer={<>
        <Button variant="secondary" icon="chevLeft" onClick={onBack}>К матрице</Button>
        <div style={{ flex: 1 }} />
        {shown.length > 0 && <Button variant="secondary" icon="zap" onClick={resolveAll}>Решить автоматически</Button>}
        <Button icon="check" disabled={conflicts.length > 0} onClick={onBack}>Готово</Button>
      </>}>
      <HotelPanelHead hotel={hotel} checkin={checkin} checkout={checkout} nights={nights} guests={pax.length} rooms={roomGroups.length} onEdit={onBack} />

      {conflicts.length > 0
        ? <div className="hp-conflict-banner solid"><Icon name="alertCircle" />Обнаружены конфликты размещения, которые необходимо решить перед применением.</div>
        : <div className="hp-distrib-note ok"><Icon name="checkCircle" />Все конфликты решены. Размещение можно подтверждать.</div>}

      <div className="hp-conf-tabs">
        {TABS.map(([k, l, n]) => (
          <button key={k} className={'hp-conf-tab' + (tab === k ? ' active' : '')} onClick={() => setTab(k)}>{l}{n > 0 && <span className="b">{n}</span>}</button>
        ))}
      </div>

      {shown.length === 0 ? <EmptyState icon="checkCircle" title="Конфликтов нет" sub="В этой категории всё в порядке" /> : (
        <div className="hp-conf-table">
          <div className="hp-conf-h"><span>Пассажир / Проблема</span><span>Назначение</span><span>Описание конфликта</span><span>Действие</span></div>
          {shown.map((c, idx) => {
            const ri = c.room != null ? roomIdx(c.room) : -1;
            return (
              <div key={idx} className="hp-conf-row">
                <div className="hp-conf-pax"><Avatar name={pax[c.pax].name} size={30} /><div><div className="nm">{pax[c.pax].name}</div><div className="mt">{pax[c.pax].docType || 'Паспорт'} {pax[c.pax].docNo || pax[c.pax].doc}</div></div></div>
                <div className="hp-conf-room">{ri >= 0 ? <><b>№{ri + 1} {catById(c.room).name}</b><span>{catById(c.room).cap} гостя</span></> : <span className="muted">—</span>}</div>
                <div className="hp-conf-desc"><span className={'hp-conf-tag ' + c.type}><Icon name="alertCircle" />{conflictTitle[c.type]}</span><div>{c.desc}</div></div>
                <div className="hp-conf-act"><Button size="sm" variant="secondary" icon="swap" onClick={() => resolve(c)}>Переназначить</Button></div>
              </div>
            );
          })}
        </div>
      )}
    </StackPanel>
  );
}


function ExtrasPanel({ hotel, pax, nights, checkin, checkout, roomsCount, extras, setExtras, extrasByCat, extrasTotal, extrasCount, hotelComment, setHotelComment, onClose, onBack, onContinue, groupMode }) {
  const [cat, setCat] = useState('stay');
  const defaultQty = (it) => it.per === 'guest' ? pax.length : it.per === 'room' ? roomsCount : 1;
  const setQty = (id, q) => setExtras((e) => { const n = { ...e }; if (q <= 0) delete n[id]; else n[id] = q; return n; });
  const toggle = (it) => { const cur = extras[it.id] || 0; setQty(it.id, cur > 0 ? 0 : defaultQty(it)); };
  const catTotal = (c) => HOTEL_EXTRAS.find((x) => x.cat === c).items.reduce((s, it) => s + (extras[it.id] || 0) * it.price, 0);
  const catCount = (c) => HOTEL_EXTRAS.find((x) => x.cat === c).items.filter((it) => (extras[it.id] || 0) > 0).length;
  const active = HOTEL_EXTRAS.find((c) => c.cat === cat);

  return (
    <StackPanel title="Дополнительные услуги" width="min(1240px,96vw)" onClose={onClose}
      footer={<>
        <Button variant="secondary" icon="chevLeft" onClick={onBack}>Назад</Button>
        <div style={{ flex: 1 }} />
        <div className="hp-foot-total">Доп. услуги<b>{hpM(extrasTotal)}</b></div>
        <Button icon="check" onClick={onContinue}>{groupMode ? 'Добавить услуги и продолжить' : 'Применить услуги'}</Button>
      </>}>
      <HotelPanelHead hotel={hotel} checkin={checkin} checkout={checkout} nights={nights} guests={pax.length} rooms={roomsCount} onEdit={onBack} />

      <div className="hp-extras-grid">

        <div className="hp-extras-nav">
          <div className="hp-col-subtitle" style={{ marginTop: 0 }}>Категории услуг</div>
          {HOTEL_EXTRAS.map((c) => (
            <button key={c.cat} className={'hp-extras-navitem' + (cat === c.cat ? ' active' : '')} onClick={() => setCat(c.cat)}>
              <Icon name={c.icon} />{c.label}
              {catCount(c.cat) > 0 && <span className="b">{catCount(c.cat)}</span>}
            </button>
          ))}
        </div>


        <div className="hp-extras-list">
          <div className="hp-extras-listhead">
            <span className="hp-extras-listtitle"><Icon name={active.icon} />{active.label}</span>
            <span className="hp-extras-listsub">{catCount(cat)} услуг на сумму {hpM(catTotal(cat))}</span>
          </div>
          {active.items.map((it) => {
            const qty = extras[it.id] || 0; const on = qty > 0;
            return (
              <div key={it.id} className={'hp-extra-row' + (on ? ' sel' : '')}>
                <Checkbox on={on} onChange={() => toggle(it)} />
                <div className="hp-extra-main" onClick={() => toggle(it)}>
                  <div className="hp-extra-name">{it.label}{it.note ? <span className="hp-extra-note"> · {it.note}</span> : ''}</div>
                  <div className="hp-extra-per">{it.per === 'guest' ? 'за гостя' : it.per === 'room' ? 'за номер' : 'за услугу'}</div>
                </div>
                <div className="hp-extra-price">{it.price ? hpM(it.price) : 'бесплатно'}</div>
                <div className={'hp-stepper sm' + (on ? '' : ' off')}>
                  <button disabled={!on} onClick={() => setQty(it.id, qty - 1)}>−</button>
                  <b>{qty}</b>
                  <button onClick={() => setQty(it.id, (qty || 0) + 1)}>+</button>
                </div>
              </div>
            );
          })}
          <div className="hp-col-subtitle">Комментарий для отеля</div>
          <textarea className="hp-textarea" rows={3} value={hotelComment} onChange={(e) => setHotelComment(e.target.value)}
            placeholder="Напишите ваши пожелания или особые запросы, которые мы передадим персоналу отеля" />
        </div>


        <div className="hp-extras-totals">
          <div className="hp-sum-title">Итог по услугам</div>
          {HOTEL_EXTRAS.map((c) => (
            <div key={c.cat} className="hp-sum-row"><span>{c.label}</span><b>{catTotal(c.cat) ? hpM(catTotal(c.cat)) : '—'}</b></div>
          ))}
          <div className="hp-sum-total"><span>Итого</span><b>{hpM(extrasTotal)}</b></div>
          <div className="hp-distrib-note ok"><Icon name="checkCircle" />Все выбранные услуги доступны на даты заезда.</div>
        </div>
      </div>
    </StackPanel>
  );
}


function ConfirmPanel({ hotel, pax, roomGroups, catById, nights, checkin, checkout, accommodationTotal, grandTotal, supplierComment, setSupplierComment, onClose, onBack, onBook }) {
  const [showRooms, setShowRooms] = useState(true);
  return (
    <StackPanel title="Подтверждение варианта гостиницы" width="min(1240px,96vw)" onClose={onClose}
      footer={<>
        <Button variant="secondary" icon="chevLeft" onClick={onBack}>Назад</Button>
        <div style={{ flex: 1 }} />
        <div className="hp-foot-total big">Итого к оплате<b>{hpM(grandTotal, hotel.currency)}</b></div>
        <Button variant="secondary" onClick={onClose}>Отмена</Button>
        <Button icon="check" onClick={onBook}>Добавить в заказ</Button>
      </>}>
      <HotelPanelHead hotel={hotel} checkin={checkin} checkout={checkout} nights={nights} guests={pax.length} rooms={roomGroups.length} onEdit={onBack} />

      <div className="hp-confirm-grid">
        <div>
          <div className="hp-col-title">1. Размещение <span className="hp-opt">{roomGroups.length} номеров · {pax.length} гостей</span></div>
          <button className="hp-toggle-link" onClick={() => setShowRooms((v) => !v)}>{showRooms ? 'Скрыть' : 'Показать'} размещение по номерам<Icon name={showRooms ? 'chevUp' : 'chevDown'} /></button>
          {showRooms && (
            <div className="hp-confirm-rooms">
              {roomGroups.map((g, idx) => {
                const cat = catById(g.cat);
                return (
                  <div key={g.id} className="hp-confirm-room">
                    <span className="hp-cr-no">№{idx + 1}</span>
                    <span className="hp-cr-name">{cat.name}</span>
                    <span className="hp-cr-guests">{g.members.length} {plural(g.members.length, ['гость','гостя','гостей'])}</span>
                    <span className="hp-cr-bed">{g.bed === 'double' ? '1 двуспальная кровать' : '2 раздельные кровати'}</span>
                  </div>
                );
              })}
            </div>
          )}

          <div className="hp-col-title">2. Контакты отеля</div>
          {hotel.phone && <div className="hp-contact"><Icon name="phone" />{hotel.phone}</div>}
          {hotel.email && <div className="hp-contact"><Icon name="mail" />{hotel.email}</div>}
          <div className="hp-contact"><Icon name="mapPin" />{hotel.addrFull}</div>

          <div className="hp-col-title">3. Комментарий для поставщика</div>
          <textarea className="hp-textarea" rows={3} value={supplierComment} onChange={(e) => setSupplierComment(e.target.value)}
            placeholder="Уточните важные пожелания или особые запросы для отеля" />
        </div>

        <div>
          <div className="hp-col-subtitle" style={{ marginTop: 0 }}>4. Стоимость</div>
          <div className="hp-summary">
            <div className="hp-sum-row"><span>Предложение поставщика · {nights} {nights === 1 ? 'ночь' : 'ночи'}</span><b>{hpM(accommodationTotal, hotel.currency)}</b></div>
            <div className="hp-sum-total"><span>Итого</span><b>{hpM(grandTotal, hotel.currency)}</b></div>
            <div className="hp-distrib-note"><Icon name="alertCircle" />Валюта поставщика: {hotel.currency}. Состав налогов и сборов не дополняется на фронте.</div>
          </div>

          <div className="hp-col-subtitle">5. Поставщик</div>
          <div className="hp-prov"><Icon name="api" /><div><b>{hotel.supplier}</b>{hotel.supplierId && <span>ID: {hotel.supplierId}</span>}</div></div>

          <div className="hp-col-subtitle">6. Условия</div>
          <div className="hp-cond-list">
            <div className="hp-cond"><span>Отмена</span><b>{hotelCancellationDescription(hotel.fare, hotel.cancellation) || (hotel.freeCancel ? `бесплатно до ${hotelCancellationDeadline(hotel.freeCancel)}` : 'не передано поставщиком')}</b></div>
            <div className="hp-cond"><span>Оплата</span><b>{hotelPaymentDescription(hotel.payAtHotel)}</b></div>
          </div>
          <div className="hp-room-footnote">Перед добавлением в заказ backend повторно проверит актуальность предложения по правилам поставщика.</div>
        </div>
      </div>
    </StackPanel>
  );
}


function RoomGroupEditor({ title, hotel, onClose, onSave }) {
  const [cat, setCat] = useDraftState(`room-editor/${hotel.id}`, "cat", hotel.rooms[0].id);
  const [bed, setBed] = useDraftState(`room-editor/${hotel.id}`, "bed", 'double');
  return (
    <StackPanel title={title} width="min(560px,92vw)" onClose={onClose}
      footer={<><Button variant="secondary" style={{ flex: 1 }} onClick={onClose}>Отмена</Button>
        <Button style={{ flex: 1 }} icon="plus" onClick={() => onSave({ cat, bed })}>Добавить номер</Button></>}>
      <Field label="Категория номера">
        <Select options={hotel.rooms.map((r) => ({ value: r.id, label: `${r.name} · ${hpM(r.base, r.currency)}` }))} value={cat} onChange={(e) => setCat(e.target.value)} />
      </Field>
      <Field label="Тип кроватей">
        <div className="hp-bed-opts">
          <label className={'hp-bed-opt' + (bed === 'double' ? ' sel' : '')} onClick={() => setBed('double')}><Radio on={bed === 'double'} onChange={() => setBed('double')} /><span>1 двуспальная кровать</span><Icon name="bed" /></label>
          <label className={'hp-bed-opt' + (bed === 'twin' ? ' sel' : '')} onClick={() => setBed('twin')}><Radio on={bed === 'twin'} onChange={() => setBed('twin')} /><span>2 раздельные кровати</span><Icon name="bed" /></label>
        </div>
      </Field>
    </StackPanel>
  );
}


function GroupCompositionEditor({ hotel, pax, roomGroups, group, catById, onClose, onSave, onRemove }) {
  const [members, setMembers] = useDraftState(`group-editor/${hotel.id}/${group.id}`, "members", [...group.members]);
  const [peopleOpen, setPeopleOpen] = useState(false);
  const cat = catById(group.cat);
  const otherRoomOf = (i) => roomGroups.find((g) => g.id !== group.id && g.members.includes(i));
  const toggle = (i) => setMembers((m) => m.includes(i) ? m.filter((x) => x !== i) : [...m, i]);
  return (
    <StackPanel title={'Изменение состава · ' + cat.name} width="min(900px,94vw)" onClose={onClose}
      footer={<>
        <Button variant="secondary" icon="trash" onClick={onRemove}>Удалить номер</Button>
        <div style={{ flex: 1 }} />
        <Button variant="secondary" onClick={onClose}>Отмена</Button>
        <Button icon="check" onClick={() => onSave(members)}>Сохранить</Button>
      </>}>
      <InfoNotice icon="alertCircle">Выберите гостей для номера.{cat.cap != null && <> Вместимость: {cat.cap} {cat.cap === 1 ? 'гость' : 'гостя'}. {members.length > cat.cap && <b style={{ color: 'var(--red)' }}>Превышение вместимости!</b>}</>}</InfoNotice>
      <div className="hp-group-grid">
        <div>
          <div className="hp-col-title">Гости для размещения</div>
          <Button variant="secondary" icon="users" onClick={() => setPeopleOpen(true)}>Выбрать гостей · {members.length}</Button>
          <p className="people-picker-hint">Вместимость номера учитывается при выборе. Гости, назначенные в другие номера, недоступны для повторного добавления.</p>
          {peopleOpen && <PeoplePickerDrawer open title="Выбор гостей номера" options={pax} optionsAreParticipants allowAnonymous allowCreate={false} minSelected={0}
            value={members.map(i => peopleOption(pax[i], { participant: true }))} maxSelected={cat.cap || Infinity}
            excludeIds={pax.flatMap((person, i) => otherRoomOf(i) ? [peopleOption(person, { participant: true }).id] : [])}
            onClose={() => setPeopleOpen(false)} onApply={rows => setMembers(rows.map(row => pax.findIndex(person => peopleOption(person, { participant: true }).id === row.id)).filter(i => i >= 0))} />}

        </div>
        <div>
          <div className="hp-col-title">В номере «{cat.name}»</div>
          {members.length === 0 ? <InfoNotice icon="alertCircle">Пока никого не добавлено</InfoNotice> : (
            <div className="hp-guest-list">
              {members.map((i) => (
                <div key={i} className="hp-guest-row sel">
                  <Avatar name={pax[i].name} size={32} />
                  <div className="hp-guest-info"><div className="nm">{pax[i].name}</div><div className="mt">{pax[i].docType || 'Паспорт'} {pax[i].docNo || pax[i].doc}</div></div>
                  <button className="hp-rg-ic" onClick={(e) => { e.stopPropagation(); toggle(i); }}><Icon name="x" /></button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </StackPanel>
  );
}


function HotelsPage({ orders = [] }) {
  const toast = useToast();
  const [selectedOffer, setSelectedOffer] = useDraftState('HotelsPage', "selectedOffer", null);
  const attach = async (target) => {
    const order = target.order;
    if (!order?.id || !selectedOffer?._backendOfferId) return;
    try {
      const validation = await servicesApi.revalidate(selectedOffer._backendOfferId);
      if (revalidationNeedsConfirmation(selectedOffer, validation)) {
        setSelectedOffer({ ...selectedOffer, cost: Number(validation.offer.price.amount), currency: validation.offer.price.currency,
          title: `${validation.offer.itinerary.property_name} · ${hpM(validation.offer.price.amount, validation.offer.price.currency)}`,
          sub: [validation.offer.itinerary.room, validation.offer.itinerary.meal_plan, validation.offer.fare?.cancellation_rules].filter(Boolean).join(' · ') });
        toast('Цена или условия изменились. Проверьте актуальный тариф и повторно выберите заказ для подтверждения.', 'info');
        return;
      }
      await servicesApi.addToOrder(order.id, { offer_id: selectedOffer._backendOfferId });
      toast(`Гостиница добавлена в backend-заказ № ${order.no || order.number}`, 'ok');
      setSelectedOffer(null);
    } catch (error) { toast(error.message || 'Не удалось добавить гостиницу в заказ', 'err'); }
  };
  return (
    <>
      <Topbar title="Гостиницы" />
      <div className="content">
        <SectionInfo section="hotels" />
        <HotelPicker participants={[]} group={false}
          onApply={setSelectedOffer}
          onCancel={() => {}} />

      </div>
      {selectedOffer && <UnifiedBindPicker open title="Добавить гостиницу в заказ" sub={[selectedOffer.title, selectedOffer.sub].filter(Boolean).join(' · ')}
        modes={['order']} orderOptions={orders} onClose={() => setSelectedOffer(null)} onPick={attach} />}
    </>
  );
}

Object.assign(window, { HotelPicker, HotelsPage });



export { HP_SORT_OPTS, HP_SORT_LABEL, HP_RADIUS_OPTS, hpM, hpStars, hpNights, HotelResultCard, HotelFilters, HotelPicker, HotelPanelHead, RoomPanel, PaxPlacementPanel, GroupAccommodationPanel, RoomingMatrixPanel, ConflictsPanel, ConfirmPanel, RoomGroupEditor, GroupCompositionEditor, HotelsPage };
