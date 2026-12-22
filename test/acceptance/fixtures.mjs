// Synthetic records only. Never export production responses or credentials here.
import { PDFDocument } from 'pdf-lib';

export const ids = Object.fromEntries(['user', 'tenant', 'order', 'person', 'participant', 'company', 'supplier', 'document', 'policy'].map((key, index) => [key, `00000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`]));
export const user = { id: ids.user, tenant_id: ids.tenant, first_name: 'Тест', last_name: 'Оператор', roles: ['admin'], is_superuser: true, permissions: ['orders.view', 'orders.change', 'clients.view', 'companies.view', 'suppliers.view', 'notifications.view', 'documents.view', 'reports.view', 'settings.manage'], preferences: { base_currency: 'RUB', auto_collapse_navigation: true, start_page: 'dashboard' }, session_security: { locked: false } };
export const person = { id: ids.person, first_name: 'Иван', last_name: 'Иванов', middle_name: 'Иванович', full_name: 'Иванов Иван Иванович', name: 'Иванов Иван Иванович', birth_date: '1990-01-01', email: 'test@example.invalid', documents: [] };
const secondPerson = { ...person, id: '00000000-0000-4000-8000-000000000010', last_name: 'Петров', first_name: 'Пётр', middle_name: 'Петрович', name: 'Петров Пётр Петрович', full_name: 'Петров Пётр Петрович' };
export const participant = { id: ids.participant, person: ids.person, person_name: person.name, name: person.name, role: 'passenger', person_data: person, documents: [], guest_snapshot: { name: person.name, birth_date: person.birth_date } };
export const company = { id: ids.company, legal_name: 'Тестовая организация с длинным названием', short_name: 'Тестовая организация', status: 'active', tax_id: '0000000000', metrics: { employees: 1, orders: 1, spent: {} } };
export const supplier = { id: ids.supplier, name: 'Тестовый API поставщик', legal_name: 'Тестовый API поставщик', organization_type: 'hotel_provider', status: 'active', service_kinds: ['hotel'], currencies: ['RUB'], countries: [], cities: [], metrics: {bookings: 2}, connection_type: 'api', provider_adapter: 'test_adapter', automation_capabilities: { adapter: 'test_adapter', priority: 0 } };
export const order = { id: ids.order, number: 'ORD-TEST-001', client_name: person.name, request_type: 'individual', status: 'in_progress', service_kind: 'hotel', operator: ids.user, operator_name: 'Оператор с очень длинной фамилией', total_amount: '12345678.90', base_currency: 'RUB', services_count: 123, created_at: '2026-12-11T09:00:00Z', version: 1, participants: [participant], route: { kind: 'one_way', version: 1, points: [{ location_code: 'MOW', location_name: 'Москва', local_datetime: '2027-12-18T23:30:00+03:00' }, { location_code: 'IST', location_name: 'Стамбул', local_datetime: '2027-12-19T03:30:00+03:00' }] } };
export const hotel = { crmOrderNo: order.number, passengers: [{ name: person.name }], hotel: { name: 'Тестовый отель', city: 'Санкт-Петербург', country: 'Россия', address: 'Тестовая улица, 1' }, legs: [{ date: '18.12.2027', endDate: '20.12.2027', dep: '14:00', arr: '12:00' }], rooms: [{ name: 'Стандарт', adults: 1, children: 0, meal: '' }], nights: 2, fare: 12000, currency: 'RUB', output: { mode: 'agency' } };
export const document = { id: ids.document, order: ids.order, title: 'Тестовый ваучер', kind: 'voucher', status: 'generated', current_version: 1, created_at: '2026-12-11T09:00:00Z', metadata: { receipt_import: { stage: 'confirmed', service_kind: 'hotel', service_type: 'Гостиница', parser_status: 'parsed', verified_data: hotel }, supplier_original: { verified_data: hotel } } };
const priceDocument = (id, name, amount) => {
  const verified = { ...hotel, passengers: [{ name }], fare: amount, total: amount };
  return { ...document, id, title: name, metadata: { receipt_import: { ...document.metadata.receipt_import, verified_data: verified }, supplier_original: { verified_data: verified } } };
};
const missingPriceDocument = priceDocument('99999999-0000-4000-8000-000000000078', 'Тест без стоимости', null);
const zeroPriceDocument = priceDocument('99999999-0000-4000-8000-000000000079', 'Тест нулевая стоимость', 0);
export const flight = { id: 'flight-offer-1', provider_adapter: 'test_adapter', supplier: ids.supplier, service_kind: 'avia', price: { amount: '12345.67', currency: 'RUB' }, fare: { cabin: 'economy', booking_class: 'Y', name: 'Эконом', baggage: '1PC', refundable: false }, availability: { seats: 4 }, itinerary: { segments: [{ origin: 'DME', destination: 'IST', airline: 'SU', flight_number: '100', departure: '2027-12-18T23:30:00+03:00', arrival: '2027-12-19T03:30:00+03:00', aircraft: 'Airbus A320' }] } };
const list = results => ({ results, count: results.length, next: null, previous: null });

export async function installFixtures(context, baseURL) {
  const pdf = await PDFDocument.create(); pdf.addPage([595.28, 841.89]);
  const pdfBytes = Buffer.from(await pdf.save());
  const state = { trips: [], accountingRecords: [], accountingPreviewFailure: false, batchFailure: false, batchBody: null, accountingBody: null, sessionUser: user, currentShift: null, shiftPreviewFailure: false, shiftCloseFailure: false, closedShift: null, unknown: [], requests: [], savedFilters: [], drafts: [{ id: 'draft-layout-test', key: 'layout-test', source: 'local', category: 'services', title: 'Тестовый черновик подбора услуг', client: 'Тестовый клиент', order_number: 'ORD-TEST-001', responsible_name: 'Тест Оператор', stage: 'form', created_at: '2026-12-11T09:00:00Z', updated_at: '2026-12-11T10:00:00Z', navigation: { scope: 'layout-test' }, records: [], version: 1 }], financeFailure: false, pdfFailure: false };
  const emptyLists = ['chat/threads', 'proposals', 'after-sales', 'services', 'finance/transactions', 'integration-incidents', 'integration-operations', 'sla/queue', 'motivation/accruals', 'work-drafts', 'tasks', 'integration-providers', 'supplier-search-priorities'];
  const payloads = {
    users: list([{...user,full_name:'Тест Оператор',email:'test@example.invalid',status:'active'}]),
    orders: list([order]), persons: list([person, secondPerson]), clients: list([person, secondPerson]), companies: list([company]), suppliers: list([supplier]), documents: list([document, missingPriceDocument, zeroPriceDocument]), 'user-directory': list([{ ...user, full_name: 'Тест Оператор', email: 'test@example.invalid', status: 'active' }]),
    notifications: list([{ id: 'notification-1', title: 'Проверка уведомления', message: 'Тестовое уведомление', kind: 'order', status: 'unread', created_at: '2026-12-11T09:00:00Z' }]),
    dashboard: { kpi: { orders_total: 1, orders_active: 1 }, orders: {}, deadlines: [], trips_today: [] }, 'calendar/feed': { trips: [], events: [] }, 'finance/overview': {}, meta: {}, 'shifts/current': null,
    'finance/accounts': list([{ id: 'account-1', name: 'Тестовый расчётный счёт', kind: 'bank', currency: 'RUB', balance: '12345678.90' }]), 'finance/payments': list([]),
    'finance/obligations': list([0, 1].map(index => ({ id: `obligation-${index}`, order: ids.order, order_number: order.number, direction: index ? 'supplier_payable' : 'client_receivable', client_name: person.name, supplier_name: supplier.name, status: 'open', currency: 'RUB', original_amount: '12345678.90', paid_amount: '0', outstanding: '12345678.90', due_date: '2027-12-20', created_at: '2026-12-11T09:00:00Z' }))),
    'finance/cashflow': { cashflow: [] }, 'finance/economics': { by_kind: [] },
    [`orders/${ids.order}/overview`]: { order, services: [], allowed_actions: { transitions: [] }, finance_summary: {}, proposals: [], returns: [] },
    [`orders/${ids.order}`]: order, [`orders/${ids.order}/tasks`]: list([]), [`orders/${ids.order}/history`]: list([]), [`orders/${ids.order}/itinerary/history`]: list([]), [`orders/${ids.order}/participants`]: list([participant]),
    [`persons/${ids.person}`]: person, [`persons/${ids.person}/documents`]: list([]),
    [`companies/${ids.company}`]: company, [`companies/${ids.company}/departments`]: [], [`companies/${ids.company}/employees`]: list([{ ...person, person: ids.person, company: ids.company }]),
    [`companies/${ids.company}/travel-policies`]: list([{ id: ids.policy, name: 'Тестовая тревел-политика', title: 'Тестовая тревел-политика', is_active: true, status: 'active' }]),
    [`companies/${ids.company}/finance-summary`]: {}, [`companies/${ids.company}/contracts`]: list([]),
    [`suppliers/${ids.supplier}/settings`]: { value: { api: { provider_adapter: 'test_adapter', environment: 'sandbox', status: 'Реквизиты настроены', lastSync: '2026-12-11T09:00:00Z' } }, connections: [{ provider_adapter: 'test_adapter', environment: 'sandbox', status: 'active', has_secrets: true }] },
    [`suppliers/${ids.supplier}/credentials`]: list([{ id: 'credential-1', environment: 'sandbox', version: 1, is_active: true }]), [`suppliers/${ids.supplier}/markup-rules`]: list([]),
    'integration-operations': list([{ id: 'operation-1', supplier: ids.supplier, operation: 'search', status: 'success', http_status: 200, duration_ms: 588, created_at: '2026-12-11T09:00:00Z', environment: 'sandbox', provider_adapter: 'test_adapter', request_sanitized: { query: 'test' }, response_sanitized: { count: 1 } }]),
    [`documents/${ids.document}`]: document,
    'service-offers/flight-offer-1/fare-rules': { offer: flight, fare_rules: { text: 'Тестовые условия тарифа' } },
  };
  await context.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url());
    // The production stylesheet is remote. Keep tests offline with its explicit
    // fallback-font mode; application/provider requests still fail closed.
    if (url.origin === 'https://fonts.googleapis.com' && url.pathname === '/css2') return route.fulfill({ contentType: 'text/css', body: '' });
    // These are Chrome's built-in PDF viewer assets, not network destinations.
    if ((url.protocol === 'chrome-extension:' && url.hostname === 'mhjfbmdgcfjbbpaeojofohoefgiehjai') || (url.protocol === 'chrome:' && url.hostname === 'resources')) return route.continue();
    // No request from the test browser can reach providers or a production API.
    if (url.origin !== baseURL && !['data:', 'blob:'].includes(url.protocol)) {
      state.unknown.push(`external ${request.method()} ${url.origin}${url.pathname}`);
      return route.abort('blockedbyclient');
    }
    if (!url.pathname.startsWith('/api/')) return route.continue();
    const path = url.pathname.replace(/^\/api\/backend\//, '').replace(/\/$/, '');
    const method = request.method(); state.requests.push({ path, method, body: request.postData() });
    const fulfill = (json, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(json) });
    if (path === '/api/session' && method === 'GET') return fulfill({ user: state.sessionUser });
    if (method === 'GET' && state.forbiddenWorkspacePaths?.includes(path)) return fulfill({error:{code:'PERMISSION_DENIED',message:'Запрос запрещён для этой роли'}},403);
    if (path === 'travel-trips' && method === 'GET') return fulfill(list(state.trips));
    if (path === 'travel-trips' && method === 'POST') {
      const body = request.postDataJSON();
      const item = { ...body, id: 'trip-internal-test', version: 1, client_name: person.name, orders_count: body.orders.length, services_count: 1, totals_by_currency: { RUB: '1500.00' }, orders: body.orders.map(id => ({ id, number: order.number, status: 'in_progress' })), services: [{ id: 'service-trip', title: 'Тестовая поездка ЖД', kind: 'rail', order: ids.order, status: 'booked', currency: 'RUB', client_total: '1500.00' }], participants: [], documents: [], tasks: [], finance: null };
      state.trips.push(item); return fulfill(item, 201);
    }
    if (path === 'travel-trips/trip-internal-test' && method === 'GET') return fulfill(state.trips[0]);
    if (path === 'travel-trips/trip-internal-test/history' && method === 'GET') return fulfill(list([{ id: 'trip-event', action: 'trip.created', actor: 'Тест Оператор', occurred_at: '2026-12-15T10:00:00Z' }]));
    if (path === 'accounting/documents' && method === 'GET') return fulfill(list(state.accountingRecords));
    if (path === 'accounting/preview' && method === 'POST') {
      if (state.accountingPreviewFailure) return fulfill({ error: { message: 'Ошибка расчёта документа' } }, 503);
      return fulfill({ ...request.postDataJSON(), fingerprint: 'a'.repeat(64), total: '1500.00', paid: '0.00', outstanding: '1500.00', due_date: '2026-12-29', lines: [{ obligation: 'obligation-test', order_number: order.number, description: 'Проезд Москва — Казань', service_amount: '1300.00', service_fee: '200.00', amount: '1500.00' }] });
    }
    if (path === 'accounting/documents' && method === 'POST') {
      state.accountingBody = request.postDataJSON();
      const record = { id: 'accounting-test', number: 'INVOICE-2026-000001', kind: 'invoice', counterparty_name: company.short_name, issue_date: '2026-12-15', due_date: '2026-12-29', currency: 'RUB', total: '1500.00', status: 'issued', version: 1 };
      state.accountingRecords.push(record); return fulfill(record, 201);
    }
    if (path === 'accounting/documents/accounting-test/file' && method === 'GET') return route.fulfill({ contentType: 'application/pdf', headers: { 'Content-Disposition': 'attachment; filename="INVOICE-2026-000001.pdf"' }, body: pdfBytes });
    if (path === `suppliers/${ids.supplier}/workspace` && method === 'GET') return fulfill({ id: ids.supplier, services_count: 1, finance: { RUB: { accrued: '1000.00', paid: '300.00', debt: '700.00', overdue: '0.00' } }, services: [{ id: 'supplier-service', order: ids.order, order_number: order.number, title: 'Тестовая услуга поставщика', kind: 'hotel', status: 'issued', supplier_cost: '1000.00', currency: 'RUB' }], documents: [], history: [] });
    if (path === `orders/${ids.order}/services/batch` && method === 'POST') {
      state.batchBody = request.postDataJSON();
      if (state.batchFailure) return fulfill({ error: { message: 'Ошибка сохранения комплекса' } }, 503);
      return fulfill({ order_version: 2, services: state.batchBody.services }, 201);
    }
    if (path === 'shifts/current' && method === 'GET') return fulfill({ shift: state.currentShift });
    if (path === 'shifts/shift-handover-test/preview-close' && method === 'POST') {
      if (state.shiftPreviewFailure) return fulfill({ error: { message: 'Ошибка загрузки передачи' } }, 503);
      return fulfill({ report: { pending: { counts: { orders: 1, tasks: 2, services: 1, sla: 1 }, services: [{ id: 'pending-service', title: 'ЖД Москва — Казань', deadline: '2027-12-18T12:00:00Z' }] } }, handover_candidates: [{ id: '00000000-0000-4000-8000-000000000099', name: 'Следующий оператор' }] });
    }
    if (path === 'shifts/shift-handover-test/close' && method === 'POST') {
      if (state.shiftCloseFailure) return fulfill({ error: { message: 'Не удалось передать смену' } }, 503);
      state.closedShift = request.postDataJSON();
      const closed = { ...state.currentShift, ended_at: '2026-12-15T12:00:00Z', status: 'closed' };
      state.currentShift = null;
      return fulfill(closed);
    }
    if (path === 'notifications/read-all' && method === 'POST') return fulfill({ updated: 1 });
    if (path.startsWith('workspace-settings/') && method === 'GET') return fulfill({ value: {} });
    if (path === 'events' && method === 'GET') return fulfill({ events: [], cursor: '' });
    if (path === 'work-drafts' && method === 'GET') return fulfill(list(state.drafts));
    if (path === 'work-drafts' && method === 'PUT') { const body = request.postDataJSON(); const item = { ...body, id: `draft-${body.key}` }; state.drafts = [...state.drafts.filter(row => row.key !== body.key), item]; return fulfill(item); }
    if (path === 'saved-filters' && method === 'GET') return fulfill({ items: state.savedFilters.filter(item => item.namespace === url.searchParams.get('namespace')), permissions: { tenant: true, department: true }, departments: [{ id: 7, name: 'Тестовый отдел' }] });
    if (path === 'saved-filters' && method === 'POST') { const item = { ...request.postDataJSON(), id: 'filter-1', version: 1, can_manage: true }; state.savedFilters.push(item); return fulfill(item, 201); }
    if (path === 'saved-filters/filter-1' && method === 'DELETE') { state.savedFilters = []; return fulfill({}); }
    if (path === `companies/${ids.company}/departments` && method === 'POST') return fulfill({ ...request.postDataJSON(), id: 8 }, 201);
    if (path === `documents/${ids.document}/supplier-pdf` && method === 'GET') {
      if (state.pdfFailure) return fulfill({ detail: 'Тестовая ошибка загрузки' }, 503);
      return route.fulfill({ contentType: 'application/pdf', body: pdfBytes });
    }
    if (state.financeFailure && path === 'finance/obligations') return fulfill({ detail: 'Тестовая ошибка финансов' }, 503);
    if (state.individualFares && method === 'POST' && path === 'service-searches') return fulfill({search_id:'individual-qa'},201);
    if (state.individualFares && method === 'GET' && path === 'service-searches/individual-qa') return fulfill({status:'completed',offers_count:1});
    if (state.individualFares && method === 'GET' && path === 'service-searches/individual-qa/offers') return fulfill(list([{...flight,id:'individual-flight-qa'}]));
    if (state.individualFares && method === 'GET' && path === 'service-offers/individual-flight-qa/fare-rules') return fulfill({offer:{...flight,id:'individual-flight-qa'},fare_rules:{text:'Условия индивидуального тарифа'}});
    if (state.individualFares && method === 'GET' && path === 'persons') return fulfill(list([{...person,surname:person.last_name,given_name:person.first_name,birth_date:null}]));
    if (state.individualFares && method === 'GET' && path === `persons/${ids.person}`) return fulfill({...person,surname:person.last_name,given_name:person.first_name,birth_date:null});
    if (state.individualFares && method === 'GET' && path === `persons/${ids.person}/loyalty-cards`) return fulfill(list([]));
    if (state.rosterMode && method === 'GET' && path === `companies/${ids.company}/employees`) return fulfill(list([{ id: 'employee-roster', person: ids.person, person_detail: { ...person, gender: '', citizenship: 'RU', birth_date: '1942-03-14' }, department: null, position: 'Тестовый сотрудник', status: 'active' }]));
    if (state.rosterMode && method === 'GET' && path === `persons/${ids.person}/documents`) {
      if (state.rosterDocumentsFailure) return fulfill({error:{message:'Не удалось загрузить документы'}},503);
      return fulfill(list([{id:'domestic-roster',type:'national_passport',number:'4510123456'},{id:'foreign-roster',type:'foreign_passport',number:'741234567',expires_at:'2031-03-14'}]));
    }
    if (state.rosterMode && method === 'POST' && path === 'roster-export') {
      state.rosterExport=request.postDataJSON();
      const {headers,rows,delimiter=';'}=state.rosterExport;
      return route.fulfill({contentType:'text/csv; charset=utf-8',body:'\uFEFF'+[headers,...rows].map(row=>row.join(delimiter)).join('\n')});
    }
    if (method === 'GET' && Object.hasOwn(payloads, path)) return fulfill(payloads[path]);
    if (method === 'GET' && emptyLists.includes(path)) return fulfill(list([]));
    state.unknown.push(`${method} ${path}`);
    return fulfill({ detail: `No acceptance fixture: ${method} ${path}` }, 501);
  });
  return state;
}
