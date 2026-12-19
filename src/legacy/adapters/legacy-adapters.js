import { resolveCurrency } from '../../shared/lib/money.js';
import { RU_DATE_TIME } from '../../shared/lib/datetime.js';
import { proxiedMediaUrl } from '../../shared/lib/media-url.js';
const proposalStatus = { draft: 'Черновик', prepared: 'Подготовлено', sent: 'Отправлено клиенту', approved: 'Согласовано', rejected: 'Отклонено', archived: 'Архивировано' };
const returnStatus = { created: 'Создано', review: 'На проверке', awaiting_client_approval: 'Ожидает согласования клиента', submitted_to_supplier: 'Передано поставщику', processing: 'В обработке', completed: 'Завершено', cancelled: 'Отменено', rejected: 'Отклонено' };
const returnType = { refund: 'Возврат билета', exchange: 'Обмен билета', cancellation: 'Аннуляция бронирования', certificate: 'Оформление справки' };
const documentKind = { itinerary_receipt: 'Маршрут-квитанция', ticket: 'Билет', voucher: 'Ваучер', insurance_policy: 'Страховой полис', invoice: 'Счёт', act: 'Акт', contract: 'Договор', passport: 'Паспорт', certificate: 'Справка', supplier_confirmation: 'Подтверждение поставщика', application: 'Заявление', other: 'Прочее' };
const documentStatus = { draft: 'Черновик', uploaded: 'Сформирован', generated: 'Сформирован', accounting: 'В бухгалтерии', signing: 'На подписи', signed: 'Подписан', void: 'Аннулирован' };
const serviceKind = { avia: 'Авиа', rail: 'ЖД', hotel: 'Гостиница', transfer: 'Трансфер', bus: 'Автобус', tour: 'Тур', insurance: 'Страховка', visa: 'Виза', other: 'Прочее' };
const serviceStatus = { searching: 'Поиск', proposed: 'Предложено', approval: 'На согласовании', booked: 'Забронировано', confirmed: 'Подтверждено', issued: 'Выписано', refund_in_progress: 'Возврат', refunded: 'Возвращено', cancelled: 'Отменено', failed: 'Ошибка' };
const personDocumentKind = { foreign_passport: 'Загранпаспорт', national_passport: 'Общегражданский паспорт', id_card: 'ID-карта', birth_certificate: 'Свидетельство о рождении', visa: 'Виза', other: 'Документ' };

function orderFor(orders, id) { return orders.find((order) => order.id === id); }
function asDate(value) {
  if (!value) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}
function date(value) {
  const parsed = asDate(value);
  return parsed ? parsed.toLocaleDateString('ru-RU') : '—';
}
function dateTime(value) {
  const parsed = asDate(value);
  return parsed ? parsed.toLocaleString('ru-RU', RU_DATE_TIME) : '—';
}
function dateOrEmpty(value) {
  const parsed = asDate(value);
  return parsed ? parsed.toLocaleDateString('ru-RU') : '';
}
function idOf(item) { return item && (item.serverId || item.id || item); }
function nameOfParticipant(participant) {
  if (!participant) return '';
  if (typeof participant === 'string') return participant;
  return participant.name || participant.person_name || participant.guest_snapshot?.name || participant.guest_snapshot?.full_name || '';
}

function exchangeViewFromQuote(item, service, quote) {
  const oldItinerary = quote?.old_itinerary || {};
  const newItinerary = quote?.new_itinerary || {};
  const oldRoute = oldItinerary.route || oldItinerary.service || service?.title || 'Исходная услуга';
  const newRoute = newItinerary.route || [newItinerary.from, newItinerary.to].filter(Boolean).join(' → ') || oldRoute;
  const original = Number(quote?.original_paid || item?.financial_snapshot?.original_paid || service?.sum || 0);
  const diff = Number(quote?.exchange_difference || 0);
  return {
    oldP: {
      route: oldRoute,
      date: oldItinerary.date || service?.date || '—',
      fare: oldItinerary.fare || service?.sub || '—',
      price: original,
    },
    newP: {
      route: newRoute,
      date: newItinerary.date || newItinerary.local_datetime || '—',
      fare: newItinerary.fare || '—',
      price: Math.max(0, original + diff),
    },
    diff,
  };
}

function receiptDraftFromMetadata(item) {
  const metadata = item?.metadata || {};
  const receiptImport = metadata.receipt_import || {};
  const supplierOriginal = metadata.supplier_original || {};
  const supplierFinancialSource = supplierOriginal.verified_data
    || supplierOriginal.corrected_verified_data
    || {};
  // Saved operator corrections are the client-facing source of truth.  The
  // supplier snapshot is only a fallback for documents that were never edited.
  const stored = receiptImport.verified_data
    || receiptImport.corrected_fields
    || supplierOriginal.corrected_verified_data
    || supplierOriginal.verified_data
    || null;
  if (!stored || typeof stored !== 'object') return null;

  const passenger = stored.passenger || stored.passenger_name || '';
  const legs = stored.legs || stored.segments || [];
  const parserStatus = String(receiptImport.parser_status || '').toLowerCase();
  const confirmed = receiptImport.stage === 'confirmed';
  return {
    ...stored,
    carrier: stored.carrier || stored.issuer || '',
    passenger,
    passengers: stored.passengers || (passenger ? [{
      name: passenger,
      dob: stored.dob || stored.date_of_birth || '',
      document: stored.docNo || stored.document_number || '',
      ticketNo: stored.ticketNo || stored.ticket_number || '',
    }] : []),
    legs,
    ref: stored.ref || stored.reference || '',
    supplierOrderNo: stored.supplierOrderNo || stored.supplier_order_number || '',
    hotelBookingNo: stored.hotelBookingNo || stored.hotel_booking_number || '',
    ticketNo: stored.ticketNo || stored.ticket_number || '',
    docNo: stored.docNo || stored.document_number || '',
    dob: stored.dob || stored.date_of_birth || '',
    issueDate: stored.issueDate || stored.issue_date || '',
    cls: stored.cls || stored.booking_class || '',
    fareBasis: stored.fareBasis || stored.fare_basis || '',
    handBaggage: stored.handBaggage || stored.hand_baggage || '',
    tripType: stored.tripType || stored.trip_type || (receiptImport.service_kind === 'hotel' ? 'stay' : 'oneway'),
    fareBreakdown: stored.fareBreakdown || stored.fare_breakdown || [],
    taxBreakdown: stored.taxBreakdown || stored.tax_breakdown || [],
    feeBreakdown: stored.feeBreakdown || stored.fee_breakdown || [],
    sourceSupplierFinancials: {
      fare: supplierFinancialSource.fare,
      taxes: supplierFinancialSource.taxes,
      fees: supplierFinancialSource.fees,
      fareBreakdown: supplierFinancialSource.fareBreakdown || supplierFinancialSource.fare_breakdown || [],
      taxBreakdown: supplierFinancialSource.taxBreakdown || supplierFinancialSource.tax_breakdown || [],
      feeBreakdown: supplierFinancialSource.feeBreakdown || supplierFinancialSource.fee_breakdown || [],
    },
    output: stored.output || supplierOriginal.output_settings,
    auditLog: stored.auditLog || supplierOriginal.audit_log || [],
    originalTotal: stored.originalTotal ?? receiptImport.original_total ?? stored.total ?? item.amount ?? 0,
    recognitionPending: stored.recognitionPending ?? (!confirmed && parserStatus !== 'parsed'),
    manualCompletion: stored.manualCompletion ?? (confirmed && parserStatus !== 'parsed'),
  };
}

export function toLegacyProposal(item, orders = []) {
  const order = orderFor(orders, item.order);
  return {
    ...item,
    serverId: item.id,
    id: item.number,
    order: order?.no || item.order || null,
    client: item.interactive?.recipient || item.recipient || order?.client || 'Без получателя',
    status: item.interactive ? ({ draft: 'Черновик', published: 'Отправлено клиенту', review: 'На согласовании', awaiting_approval: 'На согласовании', approved: 'Согласовано' }[item.interactive.stage] || proposalStatus[item.status]) : proposalStatus[item.status] || item.status,
    docType: item.type === 'train' ? 'train' : 'generic',
    validUntil: date(item.valid_until),
    created: date(item.created_at),
    approvedVariant: item.approved_variant,
    variants: (item.variants || []).map((variant) => ({
      ...variant,
      items: (variant.items || []).map((entry) => ({
        ...entry,
        kind: entry.service_kind || 'Услуга',
        sub: entry.description || '',
        cost: Number(entry.price_amount || 0) * Number(entry.quantity || 1),
        fee: 0,
      })),
    })),
    history: [],
  };
}

export function toLegacyReturn(item, orders = [], services = []) {
  const order = orderFor(orders, item.order);
  const service = services.find((row) => String(idOf(row)) === String(item.service));
  const quote = (item.quotes || []).find((row) => String(row.id) === String(item.current_quote)) || (item.quotes || []).slice(-1)[0];
  const snapshot = item.financial_snapshot || {};
  const finSource = quote || snapshot;
  const participantIds = (item.participants || []).map(String);
  const participantNames = participantIds.map((id) => {
    const found = (order?.participants || []).find((participant) => String(idOf(participant)) === id);
    return nameOfParticipant(found);
  }).filter(Boolean);
  return {
    ...item,
    serverId: item.id,
    orderId: item.order,
    no: item.number,
    order: order?.no || item.order,
    client: order?.client || '—',
    type: returnType[item.type] || item.type,
    serviceId: item.service || null,
    serviceKind: service?.kind || null,
    hasFinancialQuote: Boolean(quote || snapshot.original_paid != null),
    service: service ? `${service.kind} · ${service.title}` : (item.service || '—'),
    supplier: service?.supplier || item.supplier || '—',
    initiator: item.initiator === 'client' ? 'Клиент' : 'Оператор',
    resp: item.responsible_name || order?.operator || '—',
    statusCode: item.status,
    status: returnStatus[item.status] || item.status,
    created: date(item.created_at),
    deadline: date(item.deadline),
    participants: participantNames,
    documents: [],
    history: [],
    currentQuoteVersion: quote?.quote_version || item.client_approved_quote_version || null,
    fin: {
      original: Number(finSource.original_paid || 0),
      supplierPenalty: Number(finSource.supplier_penalty || 0),
      serviceFee: Number(finSource.agency_service_fee || 0),
      extraHold: Number(finSource.other_withholdings || 0),
      refund: Number(finSource.refund_total || snapshot.result || 0),
    },
    exchange: item.exchange || exchangeViewFromQuote(item, service, quote),
    finOp: snapshot.refund_id || snapshot.obligation_id || null,
  };
}

export function toLegacyDocument(item, orders = []) {
  const order = orderFor(orders, item.order);
  const metadata = item.metadata || {};
  const receiptImport = metadata.receipt_import || {};
  const supplierOriginal = metadata.supplier_original || {};
  const parsed = receiptDraftFromMetadata(item);
  const serviceKindValue = receiptImport.service_kind || parsed?.service_kind || '';
  const serviceTypeValue = receiptImport.service_type || parsed?.service_type || serviceKind[serviceKindValue] || '';
  return {
    ...item,
    serverId: item.id,
    orderId: item.order || null,
    personId: item.person || null,
    companyId: item.company || null,
    no: item.document_number || `D-${String(item.id).slice(0, 6).toUpperCase()}`,
    name: item.title,
    type: documentKind[item.kind] || item.kind,
    order: order?.no || item.order || '—',
    participant: item.person || '—',
    service: item.service || '—',
    finOp: '—',
    status: documentStatus[item.status] || item.status,
    isReceiptDraft: receiptImport.stage === 'draft',
    version: item.current_version || item.version || 0,
    date: item.document_date || date(item.created_at),
    parsed,
    service_kind: serviceKindValue,
    service_type: serviceTypeValue,
    supplier_original: {
      ...supplierOriginal,
      verified_data: parsed || supplierOriginal.verified_data,
    },
    size: '—', versions: [], history: [],
  };
}

export function toLegacyUser(item) {
  const roleNames = { admin: 'Админ', operator: 'Оператор', accountant: 'Бухгалтер', manager: 'Менеджер' };
  const statuses = { active: 'Активный', invited: 'Приглашён', suspended: 'Заблокированный', archived: 'Заблокированный' };
  // roleCode нужен, чтобы сопоставлять роль по коду, а не по подписи:
  // подписи в разных экранах расходились («Менеджер» / «Руководитель»).
  return { ...item, serverId: item.id, avatar: proxiedMediaUrl(item.avatar), name: item.full_name || item.email, roleCode: item.roles?.[0] || '', role: roleNames[item.roles?.[0]] || item.roles?.[0] || 'Оператор', status: statuses[item.status] || item.status, last: dateTime(item.last_login) };
}

export function toLegacyOrderService(item) {
  return {
    ...item,
    serverId: item.id,
    orderId: item.order,
    supplier: item.supplier_name || item.supplier || '—',
    supplierId: item.supplier,
    id: item.id,
    kind: serviceKind[item.kind] || item.kind,
    status: serviceStatus[item.status] || item.status,
    title: item.title,
    date: dateTime(item.starts_at),
    sum: item.client_total === null || item.client_total === undefined || item.client_total === ''
      ? null
      : Number(item.client_total),
    currency: resolveCurrency(item.currency),
    passengers: (item.passengers || []).map((row) => row.name).filter(Boolean),
    participantIds: (item.passengers || []).map((row) => row.participant).filter(Boolean),
    calc: { tariff: Number(item.supplier_cost || 0), taxes: Number(item.taxes || 0), fee: Number(item.agency_fee || 0), markup: Number(item.markup || 0), commission: Number(item.commission || 0), discount: Number(item.discount || 0), total: item.client_total === null || item.client_total === undefined || item.client_total === '' ? null : Number(item.client_total) },
  };
}

export function toLegacyParticipant(item) {
  const snapshot = item.guest_snapshot || {};
  const rawDocuments = item.documents || snapshot.documents || [];
  const documents = rawDocuments.map((doc) => ({
    ...doc,
    docType: doc.docType || personDocumentKind[doc.type] || doc.type || 'Документ',
    docNo: doc.docNo || doc.number || doc.no || '',
    docExpiry: doc.docExpiry || dateOrEmpty(doc.expires_at),
    citizenship: doc.citizenship || doc.nationality || doc.issuing_country || '',
  }));
  const bookingDoc = item.booking_document_detail ? {
    ...item.booking_document_detail,
    docType: item.booking_document_detail.docType || personDocumentKind[item.booking_document_detail.type] || 'Документ',
    docNo: item.booking_document_detail.docNo || item.booking_document_detail.number || '',
    docExpiry: item.booking_document_detail.docExpiry || dateOrEmpty(item.booking_document_detail.expires_at),
  } : null;
  const primaryDoc = bookingDoc || documents[0] || {};
  const docNo = primaryDoc.docNo || primaryDoc.no || primaryDoc.number || snapshot.document || '';
  return {
    ...item,
    serverId: item.id,
    id: item.id,
    name: item.person_name || snapshot.name || snapshot.full_name || 'Участник',
    role: snapshot.role || (item.role === 'traveler' || item.role === 'passenger' ? 'Взрослый' : item.role),
    phone: snapshot.phone || item.person_phone || item.phone || '',
    email: snapshot.email || item.person_email || item.email || '',
    dob: snapshot.dob || snapshot.birth_date || item.person_birth_date || item.dob || '',
    citizenship: snapshot.citizenship || item.person_citizenship || item.citizenship || '',
    documents: bookingDoc && !documents.some((doc) => String(doc.id) === String(bookingDoc.id)) ? [bookingDoc, ...documents] : documents,
    doc: docNo || '—',
    docType: primaryDoc.docType || snapshot.docType || '',
    docNo,
    docExpiry: primaryDoc.docExpiry || snapshot.docExpiry || '',
    docStatus: docNo ? 'ok' : 'missing',
    notes: item.notes || snapshot.comment || '',
    isContact: Boolean(item.is_contact),
    lead: Boolean(item.is_contact),
  };
}
