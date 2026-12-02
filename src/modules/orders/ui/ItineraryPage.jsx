import { WorkspaceContext } from '../../../shared/workspace/context.jsx';
import { useContext, useEffect, useState } from 'react';
import { ordersApi } from '../api/ordersApi.js';
import { toUiOrder } from '../model/orders.mapper.js';
import { documentsApi } from '../../documents/api.js';
import { Topbar } from '../../../shared/ui/Topbar.jsx';
import { Button } from '../../../shared/ui/Button.jsx';
import { SectionInfo } from '../../../shared/ui/SectionInfo.jsx';
import { Tabs } from '../../../shared/ui/Tabs.jsx';
import { Pill } from '../../../shared/ui/Pill.jsx';
import { EmptyState } from '../../../shared/ui/EmptyState.jsx';
import { SERVICE_KIND } from '../../../shared/constants/service-kind.js';
import { formatMoney } from '../../../shared/lib/money.js';

const serviceStatus = { proposed: 'Предложено', searching: 'Подбор', approval: 'На согласовании', booked: 'Забронировано', confirmed: 'Подтверждено', issued: 'Выписано', completed: 'Выполнено', cancelled: 'Отменено', refunded: 'Возвращено', refund_in_progress: 'Возврат в работе', failed: 'Ошибка' };
const actions = { 'order.created': 'Создан заказ', 'order.route_changed': 'Изменён маршрут', 'order.status_changed': 'Изменён статус заказа', 'order.participant_added': 'Добавлен участник', 'order.participant_updated': 'Изменён участник', 'order.participant_removed': 'Удалён участник', 'order.updated': 'Изменён заказ', 'service.created': 'Добавлена услуга', 'service.updated': 'Изменена услуга', 'service.transitioned': 'Изменён статус услуги' };
const when = value => {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('ru-RU', /^\d{4}-\d{2}-\d{2}$/.test(value) ? { dateStyle: 'short' } : { dateStyle: 'short', timeStyle: 'short' });
};
const pointDate = point => {
  if (!point.local_datetime) return '';
  try { return new Date(point.local_datetime).toLocaleString('ru-RU', { dateStyle: 'short', timeStyle: 'short', timeZone: point.timezone || undefined }); }
  catch { return when(point.local_datetime); }
};

export function ItineraryPage({ orderId, onBack, onOpenOrder }) {
  const workspace = useContext(WorkspaceContext);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [tab, setTab] = useState('services');
  const [history, setHistory] = useState({ results: [], count: 0 });
  const [historyError, setHistoryError] = useState('');
  const [historyLoading, setHistoryLoading] = useState(false);
  const [page, setPage] = useState(1);
  useEffect(() => {
    const controller = new AbortController(); setLoading(true); setError('');
    ordersApi.itinerary(orderId, controller.signal).then(setData)
      .catch(err => { if (err.name !== 'AbortError') setError(err.message || 'Не удалось загрузить маршрут'); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [orderId, refresh]);
  useEffect(() => {
    if (tab !== 'history') return;
    const controller = new AbortController(); setHistoryLoading(true); setHistoryError('');
    ordersApi.itineraryHistory(orderId, { page, page_size: 25 }, controller.signal).then(setHistory)
      .catch(err => { if (err.name !== 'AbortError') setHistoryError(err.message || 'Не удалось загрузить историю'); })
      .finally(() => { if (!controller.signal.aborted) setHistoryLoading(false); });
    return () => controller.abort();
  }, [orderId, tab, page, refresh]);
  const order = data?.order;
  const statusInfo = workspace?.meta?.enums?.order_statuses?.find(s => s.code === order?.status);
  const uiOrder = order && toUiOrder({ ...order, status_display: statusInfo?.name, status_color: statusInfo?.color });
  const routeName = data?.route?.points?.map(point => point.location_name || point.location_code).join(' → ');
  return <><Topbar title="Карточка маршрута" /><div className="content"><SectionInfo section="itinerary" />
    <Button variant="secondary" icon="chevLeft" onClick={onBack}>К реестру</Button>
    {loading ? <p role="status">Загрузка маршрута…</p> : error ? <div role="alert" className="card card-pad">{error}<Button onClick={() => setRefresh(x => x + 1)}>Повторить</Button></div> : data && <>
      <div className="card card-pad entity-record-header"><div><h2 className="card-title">{routeName || `Маршрут заказа № ${order.number}`} <Pill color={uiOrder.statusColor}>{uiOrder.status}</Pill></h2><p className="hint">{order.client_name} · {when(order.planned_start || data.starts_at)} — {when(order.planned_end || data.ends_at)}</p></div><Button variant="secondary" icon="orders" onClick={() => onOpenOrder(uiOrder)}>Открыть заказ</Button></div>
      {data.route?.points?.length > 0 && <div className="card card-pad itinerary-points">{data.route.points.map(point => <div key={point.id}><strong>{point.location_name || point.location_code}</strong><div className="hint">{pointDate(point)} {point.timezone}</div></div>)}</div>}
      <Tabs tabs={[{ key: 'services', label: 'Услуги', count: data.services.length }, { key: 'participants', label: 'Участники', count: data.participants.length }, { key: 'documents', label: 'Документы', count: data.documents.length }, { key: 'finance', label: 'Финансы' }, { key: 'history', label: 'История изменений' }]} value={tab} onChange={setTab} />
      {tab === 'services' && (data.services.length ? <div className="table-card" style={{ overflowX: 'auto' }}><table className="tbl"><thead><tr><th>Услуга</th><th>Поставщик</th><th>Даты</th><th>Участники</th><th>Статус</th>{data.access.finance && <th>Стоимость</th>}</tr></thead><tbody>{data.services.map(service => <tr key={service.id}><td><strong>{service.title}</strong><div className="hint">{SERVICE_KIND[service.kind] || service.kind}</div></td><td>{service.supplier_name || '—'}</td><td>{when(service.starts_at)}<br />{when(service.ends_at)}</td><td>{service.participant_ids.map(id => data.participants.find(p => p.id === id)?.name).filter(Boolean).join(', ') || 'Не назначены'}</td><td><Pill>{serviceStatus[service.status] || service.status}</Pill></td>{data.access.finance && <td>{service.client_total === null ? 'Не указана' : formatMoney(service.client_total, service.currency)}</td>}</tr>)}</tbody></table></div> : <EmptyState icon="route" title="Услуги в маршрут ещё не добавлены" />)}
      {tab === 'participants' && (data.participants.length ? <div className="card card-pad">{data.participants.map(participant => <p key={participant.id}><strong>{participant.name || 'Имя не указано'}</strong> · {({ passenger: 'Пассажир', traveler: 'Путешественник', contact: 'Контактное лицо', leader: 'Руководитель' })[participant.role] || 'Участник'}</p>)}</div> : <EmptyState icon="users" title="Участники не добавлены" />)}
      {tab === 'documents' && (!data.access.documents ? <p>Нет права на просмотр документов.</p> : data.documents.length ? <div className="saved-filters-list">{data.documents.map(document => <div className="card card-pad" key={document.id}><a href={documentsApi.previewUrl(document.id)} target="_blank" rel="noopener noreferrer">{document.title}</a> · v{document.current_version}<div className="hint">{document.service ? data.services.find(service => service.id === document.service)?.title : 'Документ заказа'}</div></div>)}</div> : <EmptyState icon="docs" title="Документы не прикреплены" />)}
      {tab === 'finance' && (!data.access.finance ? <p>Нет права на просмотр финансовой информации.</p> : <div className="grid-3">{[['services_total', 'Стоимость услуг'], ['paid', 'Оплачено'], ['outstanding', 'Задолженность']].map(([key, label]) => <div key={key} className="card card-pad"><h3 className="card-title">{label}</h3>{data.finance[key]?.length ? data.finance[key].map(money => <p key={money.currency}>{formatMoney(money.amount, money.currency)}</p>) : <p className="hint">Данные не сформированы</p>}</div>)}</div>)}
      {tab === 'history' && (historyLoading ? <p role="status">Загрузка истории…</p> : historyError ? <div role="alert">{historyError}<Button onClick={() => setRefresh(x => x + 1)}>Повторить</Button></div> : <>
        {history.results.length ? <div className="card card-pad timeline">{history.results.map(row => <div className="tl-item" key={row.id}><span className="tl-dot" /><span className="tl-line" /><div><div className="tl-time">{when(row.occurred_at)} · {row.actor_name}</div><div className="tl-text">{actions[row.action] || row.action}{row.reason && ` · ${row.reason}`}</div></div></div>)}</div> : <EmptyState icon="clock" title="История изменений пуста" />}
        <div className="entity-record-actions"><Button variant="secondary" disabled={page === 1} onClick={() => setPage(x => x - 1)}>Назад</Button><span>{page}</span><Button variant="secondary" disabled={page * 25 >= history.count} onClick={() => setPage(x => x + 1)}>Далее</Button></div>
      </>)}
    </>}
  </div></>;
}
