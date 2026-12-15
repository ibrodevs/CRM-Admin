import { useEffect, useState } from 'react';
import { tripsApi } from '../api/tripsApi.js';
import { ordersApi } from '../../orders/api.js';
import { toUiOrder } from '../../orders/model.js';
import { documentsApi } from '../../documents/api.js';
import { useDraftState } from '../../../shared/drafts/Drafts.jsx';
import { RegistryWorkspace } from '../../../shared/drafts/RegistryWorkspace.jsx';
import { Button } from '../../../shared/ui/Button.jsx';
import { Topbar } from '../../../shared/ui/Topbar.jsx';
import { Drawer } from '../../../shared/ui/Overlays.jsx';
import { Field } from '../../../shared/ui/Field.jsx';
import { Input } from '../../../shared/ui/Input.jsx';
import { Checkbox } from '../../../shared/ui/Checkbox.jsx';
import { SearchBox } from '../../../shared/ui/SearchBox.jsx';
import { Select } from '../../../shared/ui/Select.jsx';
import { FilterChip } from '../../../shared/ui/FilterChip.jsx';
import { Tabs } from '../../../shared/ui/Tabs.jsx';
import { Pill } from '../../../shared/ui/Pill.jsx';
import { EmptyState } from '../../../shared/ui/EmptyState.jsx';
import { useToast } from '../../../shared/ui/Toast.jsx';
import { formatMoney } from '../../../shared/lib/money.js';

const statuses = [{ value: 'planned', label: 'Планируется' }, { value: 'upcoming', label: 'Предстоящая' }, { value: 'in_progress', label: 'В поездке' }, { value: 'completed', label: 'Завершена' }, { value: 'cancelled', label: 'Отменена' }];
const statusLabel = value => statuses.find(item => item.value === value)?.label || value;
const serviceStatuses = { searching: 'Поиск', proposed: 'Предложено', approval: 'На согласовании', booked: 'Забронировано', confirmed: 'Подтверждено', issued: 'Выписано', completed: 'Выполнено', cancelled: 'Отменено', refunded: 'Возвращено', refund_in_progress: 'Возврат в работе', failed: 'Ошибка' };
const taskStatuses = { open: 'Новая', in_progress: 'В работе', completed: 'Выполнена', cancelled: 'Отменена' };
const participantRoles = { passenger: 'Пассажир', contact: 'Контактное лицо', approver: 'Согласующий', other: 'Другой участник' };
const date = value => value ? new Date(value).toLocaleString('ru-RU', { dateStyle: 'short', timeStyle: 'short' }) : '—';
const totals = value => Object.entries(value || {}).map(([currency, amount]) => formatMoney(amount, currency)).join(' · ') || '—';

function TripEditor({ trip, orders, users, onClose, onSaved }) {
  const toast = useToast();
  const [form, setForm] = useDraftState(`trip/${trip?.id || 'new'}`, 'form', () => ({ title: trip?.title || '', description: trip?.description || '', orders: trip?.orders?.map(row => row.id) || [], responsible: trip?.responsible || '', status: trip?.status || 'planned' }));
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [picker, setPicker] = useState(false);
  const [orderSelection, setOrderSelection] = useState([]);
  const [query, setQuery] = useState('');
  const set = (key, value) => setForm(current => ({ ...current, [key]: value }));
  const save = async () => {
    if (busy || !form.title.trim()) return;
    setBusy(true); setSaveError('');
    try {
      const body = { ...form, title: form.title.trim(), responsible: form.responsible || null, ...(trip ? { version: trip.version } : {}) };
      const saved = trip ? await tripsApi.update(trip.id, body) : await tripsApi.create(body);
      if (!trip) setForm({ title: '', description: '', orders: [], responsible: '', status: 'planned' }); onSaved(saved); toast('Поездка сохранена', 'ok');
    } catch (err) { setSaveError(err.message || 'Не удалось сохранить поездку'); toast(err.message || 'Не удалось сохранить поездку', 'err'); }
    finally { setBusy(false); }
  };
  return <>
    <Drawer open title={trip ? 'Редактирование поездки' : 'Новая поездка'} onClose={busy ? () => {} : onClose}
      footer={<><Button variant="secondary" disabled={busy} onClick={onClose}>Отмена</Button><Button disabled={busy || !form.title.trim()} onClick={save}>{busy ? 'Сохраняем…' : 'Сохранить поездку'}</Button></>}>
      {saveError && <div role="alert" className="err-text">{saveError}</div>}
      <div style={{ display: 'grid', gap: 16 }}>
        <Field label="Название поездки" required><Input value={form.title} maxLength={255} disabled={busy} onChange={event => set('title', event.target.value)} /></Field>
        <Field label="Описание"><textarea className="input" rows={3} value={form.description} disabled={busy} onChange={event => set('description', event.target.value)} /></Field>
        <Field label="Ответственный"><Select value={form.responsible} disabled={busy} placeholder="Не назначен" options={users.map(user => ({ value: user.id, label: user.name || user.full_name || user.email }))} onChange={event => set('responsible', event.target.value)} /></Field>
        <Field label="Статус поездки"><Select value={form.status} disabled={busy} options={statuses} onChange={event => set('status', event.target.value)} /></Field>
        <Field label="Заказы поездки" hint="Можно объединить заказы одного клиента или компании. Пассажиры, услуги и суммы подтянутся автоматически."><Button variant="secondary" iconRight="chevRight" disabled={busy} onClick={() => { setOrderSelection(form.orders); setPicker(true); }}>Выбрать заказы · {form.orders.length}</Button></Field>
        {form.orders.map(id => <div className="kv-row" key={id}><span>№ {orders.find(row => row.id === id)?.no || trip?.orders?.find(row => row.id === id)?.number || id}</span><Button variant="ghost" disabled={busy} onClick={() => set('orders', form.orders.filter(value => value !== id))}>Исключить</Button></div>)}
      </div>
    </Drawer>
    <Drawer open={picker} title="Заказы поездки" onClose={() => setPicker(false)} footer={<Button onClick={() => { set('orders', orderSelection); setPicker(false); }}>Применить</Button>}>
      <SearchBox value={query} onChange={setQuery} placeholder="Номер заказа или клиент" />
      <div style={{ display: 'grid', gap: 12, marginTop: 16 }}>{orders.filter(row => `${row.no || row.number} ${row.client || row.client_name || ''}`.toLowerCase().includes(query.toLowerCase())).map(order => <label className="card card-pad" key={order.id} style={{ display: 'flex', gap: 12, alignItems: 'center' }}><Checkbox aria-label={`Заказ ${order.no || order.number}`} on={orderSelection.includes(order.id)} onChange={() => setOrderSelection(current => current.includes(order.id) ? current.filter(id => id !== order.id) : [...current, order.id])} /><span>№ {order.no || order.number} · {order.client || order.client_name}</span></label>)}</div>
    </Drawer>
  </>;
}

export function TripsPage({ tripId, orders = [], users = [], user, onNavigate, onOpenOrder }) {
  const toast = useToast();
  const [rows, setRows] = useState([]), [trip, setTrip] = useState(null), [history, setHistory] = useState([]);
  const [query, setQuery] = useState(''), [status, setStatus] = useState(''), [archived, setArchived] = useState(false), [page, setPage] = useState(1), [count, setCount] = useState(0);
  const [tab, setTab] = useState('overview'), [editor, setEditor] = useState(false), [loading, setLoading] = useState(true), [error, setError] = useState(''), [revision, setRevision] = useState(0);
  const has = code => user?.is_superuser || user?.permissions?.includes(code);
  useEffect(() => {
    const controller = new AbortController(); setLoading(true); setError('');
    const call = tripId ? tripsApi.detail(tripId, controller.signal) : tripsApi.list({ q: query, status, archived: archived ? 'true' : '', page, page_size: 25 }, controller.signal);
    call.then(data => { if (tripId) setTrip(data); else { setRows(data.results || []); setCount(data.count || 0); } })
      .catch(err => { if (err.name !== 'AbortError') setError(err.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [tripId, query, status, archived, page, revision]);
  useEffect(() => {
    if (!tripId || tab !== 'history') return;
    const controller = new AbortController();
    tripsApi.history(tripId, controller.signal).then(data => setHistory(data.results || [])).catch(err => { if (err.name !== 'AbortError') toast(err.message, 'err'); });
    return () => controller.abort();
  }, [tripId, tab, revision]);
  const openOrder = async id => {
    try { onOpenOrder(orders.find(order => order.id === id) || toUiOrder(await ordersApi.detail(id))); }
    catch (err) { toast(err.message, 'err'); }
  };
  const archive = async row => {
    if (!window.confirm(`Переместить поездку «${row.title}» в архив?`)) return;
    try { await tripsApi.archive(row.id, row.version); onNavigate('trips'); setRevision(n => n + 1); toast('Поездка в архиве', 'ok'); }
    catch (err) { toast(err.message, 'err'); }
  };
  const restore = async row => {
    try { await tripsApi.restore(row.id, row.version); setRevision(n => n + 1); toast('Поездка восстановлена', 'ok'); }
    catch (err) { toast(err.message, 'err'); }
  };
  const state = error ? <div role="alert" className="card card-pad">{error} <Button onClick={() => setRevision(n => n + 1)}>Повторить</Button></div> : loading ? <div role="status" className="card card-pad">Загрузка поездок…</div> : null;
  return <>
    <Topbar title={tripId ? 'Карточка поездки' : 'Поездки'}><div className="topbar-spacer" />{!tripId && has('orders.create') && <Button icon="plus" onClick={() => setEditor(true)}>Создать поездку</Button>}</Topbar>
    <div className="content">
      {tripId ? <>
        <Button variant="secondary" onClick={() => onNavigate('trips')}>К реестру</Button>
        {state || (trip && <>
          <div className="card card-pad" style={{ marginTop: 16, marginBottom: 16, display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}><div style={{ flex: 1, minWidth: 180 }}><h2 className="card-title">{trip.title}</h2><div>{trip.client_name} · {date(trip.starts_at)} — {date(trip.ends_at)}</div></div><Pill>{statusLabel(trip.status)}</Pill>{has('orders.change') && <Button variant="secondary" onClick={() => setEditor(true)}>Редактировать</Button>}{has('orders.delete') && <Button variant="secondary" onClick={() => archive(trip)}>В архив</Button>}</div>
          <div className="trip-detail-tabs"><Tabs value={tab} onChange={setTab} tabs={[{ key: 'overview', label: 'Обзор' }, { key: 'orders', label: 'Заказы', count: trip.orders_count }, { key: 'services', label: 'Хронология', count: trip.services_count }, { key: 'people', label: 'Пассажиры', count: trip.participants?.length }, { key: 'documents', label: 'Документы', count: trip.documents?.length }, { key: 'tasks', label: 'Задачи', count: trip.tasks?.length }, { key: 'history', label: 'История' }]} /></div>
          <div className="card card-pad" style={{ marginTop: 16, display: 'grid', gap: 12 }}>
            {tab === 'overview' && <><p>{trip.description || 'Описание не добавлено'}</p><div>Ответственный: {trip.responsible_name || 'Не назначен'}</div><div>Стоимость: {totals(trip.totals_by_currency)}</div>{trip.finance && <div>Задолженность: {totals(trip.finance.debt_by_currency)}</div>}</>}
            {tab === 'orders' && trip.orders.map(order => <div className="kv-row" key={order.id}><Button variant="ghost" onClick={() => openOrder(order.id)}>№ {order.number}</Button><Pill>{toUiOrder(order).status}</Pill></div>)}
            {tab === 'services' && (trip.services?.length ? trip.services.map(service => <div className="card card-pad" key={service.id}><strong>{service.title}</strong><div>{date(service.starts_at)} — {date(service.ends_at)}</div><div>{[service.supplier_name, serviceStatuses[service.status] || service.status].filter(Boolean).join(' · ')}</div><div>{service.client_total != null ? formatMoney(service.client_total, service.currency) : 'Стоимость не указана'}</div><Button variant="ghost" onClick={() => openOrder(service.order)}>Открыть заказ</Button></div>) : <p>Услуги ещё не добавлены</p>)}
            {tab === 'people' && (trip.participants?.length ? trip.participants.map(person => <div className="kv-row" key={person.id}><span>{person.name} · {participantRoles[person.role] || person.role}</span><Button variant="ghost" onClick={() => openOrder(person.order)}>Заказ</Button></div>) : <p>Пассажиры ещё не добавлены</p>)}
            {tab === 'documents' && (trip.documents?.length ? trip.documents.map(doc => <div className="kv-row" key={doc.id}><span>{doc.title}</span><Button variant="secondary" onClick={() => window.open(documentsApi.downloadUrl(doc.id), '_blank', 'noopener')}>Скачать</Button></div>) : <p>Нет доступных документов</p>)}
            {tab === 'tasks' && (trip.tasks?.length ? trip.tasks.map(task => <div className="kv-row" key={task.id}><span>{task.title} · {taskStatuses[task.status] || task.status} · {date(task.due_at)}</span><Button variant="ghost" onClick={() => openOrder(task.order_id)}>Заказ</Button></div>) : <p>Задач нет</p>)}
            {tab === 'history' && (history.length ? history.map(row => <div key={row.id}>{date(row.occurred_at)} · {row.actor} · {row.action}{row.reason ? ` · ${row.reason}` : ''}</div>) : <p>История пуста</p>)}
          </div>
        </>)}
      </> : <RegistryWorkspace route={null} toolbarItems={<><FilterChip label="Статус" value={status} options={statuses} onChange={value => { setStatus(value); setPage(1); }} /><button className="chip filter-chip-trigger" aria-pressed={archived} onClick={() => { setArchived(v => !v); setPage(1); }}>{archived ? 'Архив' : 'Активные'}</button><SearchBox value={query} onChange={value => { setQuery(value); setPage(1); }} placeholder="Поиск поездок" /></>}>
        {state || (!rows.length ? <EmptyState icon="route" title="Поездки не найдены" sub="Создайте поездку и объедините связанные заказы." /> : <div className="table-card" style={{ overflowX: 'auto' }}><table className="tbl"><thead><tr><th>Поездка</th><th>Клиент</th><th>Заказы</th><th>Статус</th><th>Стоимость</th></tr></thead><tbody>{rows.map(row => <tr key={row.id}><td>{archived ? <><span>{row.title}</span>{has('orders.change') && <Button variant="ghost" onClick={() => restore(row)}>Восстановить</Button>}</> : <Button variant="ghost" onClick={() => onNavigate(`trips/${row.id}`)}>{row.title}</Button>}</td><td>{row.client_name || '—'}</td><td>{row.orders_count}</td><td>{statusLabel(row.status)}</td><td>{totals(row.totals_by_currency)}</td></tr>)}</tbody></table></div>)}
        <div style={{ display: 'flex', gap: 12, marginTop: 16, alignItems: 'center' }}><span>Всего: {count}</span><Button variant="secondary" disabled={page === 1 || loading} onClick={() => setPage(n => n - 1)}>Назад</Button><span>{page}</span><Button variant="secondary" disabled={page * 25 >= count || loading} onClick={() => setPage(n => n + 1)}>Далее</Button></div>
      </RegistryWorkspace>}
    </div>
    {editor && <TripEditor trip={tripId ? trip : null} orders={orders} users={users} onClose={() => setEditor(false)} onSaved={saved => { setEditor(false); setTrip(saved); setRevision(n => n + 1); onNavigate(`trips/${saved.id}`); }} />}
  </>;
}
