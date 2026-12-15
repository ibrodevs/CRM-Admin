import { useRef, useState } from 'react';
import { servicesApi } from '../../services/api.js';
import { PeoplePickerDrawer } from '../../clients/index.js';
import { useDraftState } from '../../../shared/drafts/Drafts.jsx';
import { Drawer } from '../../../shared/ui/Overlays.jsx';
import { Button } from '../../../shared/ui/Button.jsx';
import { Field } from '../../../shared/ui/Field.jsx';
import { Input } from '../../../shared/ui/Input.jsx';
import { Select } from '../../../shared/ui/Select.jsx';
import { DateField } from '../../../shared/ui/CalendarField.jsx';
import { TimeField } from '../../../shared/ui/DateFields.jsx';
import { useToast } from '../../../shared/ui/Toast.jsx';

const kinds = [{ value: 'avia', label: 'Авиа' }, { value: 'rail', label: 'ЖД' }, { value: 'hotel', label: 'Гостиница' }, { value: 'transfer', label: 'Трансфер' }, { value: 'bus', label: 'Автобус' }, { value: 'insurance', label: 'Страхование' }, { value: 'visa', label: 'Виза' }, { value: 'other', label: 'Прочее' }];
const iso = date => new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const newRow = participants => ({ key: crypto.randomUUID(), kind: 'rail', title: '', supplier: '', responsible: '', currency: 'RUB', client_total: '', supplier_cost: '', startDate: '', startTime: '09:00', endDate: '', endTime: '18:00', participants: participants.map(row => row.id), allocations: {} });

export function ComplexServicesDrawer({ orderId, version, participants = [], suppliers = [], users = [], onClose, onSaved }) {
  const toast = useToast();
  const people = participants.map(row => ({ ...row, id: row.serverId || row.id, participantId: row.serverId || row.id }));
  const [rows, setRows] = useDraftState(`complex-services/${orderId}`, 'services', () => [newRow(people)]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false), [picker, setPicker] = useState(null);
  const attempt = useRef(null);
  const set = (key, field, value) => setRows(current => current.map(row => row.key === key ? { ...row, [field]: value } : row));
  const setAllocation = (key, person, field, value) => setRows(current => current.map(row => row.key === key ? { ...row, allocations: { ...row.allocations, [person]: { ...row.allocations[person], [field]: value } } } : row));
  const currentPicker = rows.find(row => row.key === picker);
  const save = async () => {
    if (busy || rows.some(row => !row.title.trim())) return;
    const body = { version, services: rows.map(row => ({
      kind: row.kind, title: row.title.trim(), currency: row.currency, supplier: row.supplier || null, responsible: row.responsible || null,
      client_total: row.client_total === '' ? null : row.client_total, supplier_cost: row.supplier_cost === '' ? null : row.supplier_cost,
      starts_at: row.startDate ? new Date(`${row.startDate}T${row.startTime || '00:00'}:00`).toISOString() : null,
      ends_at: row.endDate ? new Date(`${row.endDate}T${row.endTime || '00:00'}:00`).toISOString() : null,
      participants: row.participants,
      allocations: row.participants.filter(id => Object.values(row.allocations[id] || {}).some(value => value !== '')).map(id => ({ participant: id, ...Object.fromEntries(Object.entries(row.allocations[id]).filter(([, value]) => value !== '')) })),
    })) };
    const signature = JSON.stringify(body);
    if (attempt.current?.signature !== signature) attempt.current = { signature, key: crypto.randomUUID() };
    setBusy(true); setError('');
    try {
      const saved = await servicesApi.addBatchToOrder(orderId, body, attempt.current.key);
      setRows([newRow(people)]); attempt.current = null; onSaved(saved); toast('Комплекс услуг добавлен в заказ', 'ok');
    } catch (err) { setError(err.message || 'Не удалось сохранить комплекс услуг'); toast(err.message || 'Не удалось сохранить комплекс услуг', 'err'); }
    finally { setBusy(false); }
  };
  return <>
    <Drawer open title="Комплекс услуг" sub="Пассажиры, даты и тарифы для каждой услуги" onClose={busy ? () => {} : onClose}
      footer={<><Button variant="secondary" disabled={busy} onClick={onClose}>Закрыть</Button><Button disabled={busy || !rows.length || rows.some(row => !row.title.trim())} onClick={save}>{busy ? 'Сохраняем…' : 'Добавить комплекс услуг'}</Button></>}>
      {error && <div role="alert" className="err-text" style={{ marginBottom: 16 }}>{error}</div>}
      <div style={{ display: 'grid', gap: 20 }}>{rows.map((row, index) => <section key={row.key} className="card card-pad" style={{ display: 'grid', gap: 12 }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'space-between' }}><strong>Услуга {index + 1}</strong>{rows.length > 1 && <Button variant="ghost" disabled={busy} onClick={() => setRows(current => current.filter(item => item.key !== row.key))}>Убрать услугу</Button>}</div>
        <Field label="Категория"><Select disabled={busy} value={row.kind} options={kinds} onChange={event => set(row.key, 'kind', event.target.value)} /></Field>
        <Field label="Название услуги" required><Input disabled={busy} value={row.title} maxLength={255} onChange={event => set(row.key, 'title', event.target.value)} placeholder="Маршрут или описание услуги" /></Field>
        <Field label="Поставщик"><Select disabled={busy} placeholder="Не указан" value={row.supplier} options={suppliers.map(s => ({ value: s.serverId || s.id, label: s.name }))} onChange={event => set(row.key, 'supplier', event.target.value)} /></Field>
        <Field label="Ответственный по услуге"><Select disabled={busy} placeholder="Не назначен" value={row.responsible} options={users.map(u => ({ value: u.id, label: u.name || u.email }))} onChange={event => set(row.key, 'responsible', event.target.value)} /></Field>
        <Field label="Валюта"><Select disabled={busy} value={row.currency} options={['RUB', 'USD', 'EUR', 'KGS', 'KZT', 'AED', 'CNY']} onChange={event => set(row.key, 'currency', event.target.value)} /></Field>
        <div className="grid-2"><Field label="Стоимость для клиента"><Input disabled={busy} type="number" min="0" step="0.01" value={row.client_total} onChange={event => set(row.key, 'client_total', event.target.value)} /></Field><Field label="Стоимость поставщика"><Input disabled={busy} type="number" min="0" step="0.01" value={row.supplier_cost} onChange={event => set(row.key, 'supplier_cost', event.target.value)} /></Field></div>
        <div className="grid-2"><DateField label="Дата начала услуги" value={row.startDate} minDate={null} onChange={date => set(row.key, 'startDate', iso(date))} /><TimeField label="Время начала" value={row.startTime} onChange={value => set(row.key, 'startTime', value)} /></div>
        <div className="grid-2"><DateField label="Дата окончания услуги" value={row.endDate} minDate={null} onChange={date => set(row.key, 'endDate', iso(date))} /><TimeField label="Время окончания" value={row.endTime} onChange={value => set(row.key, 'endTime', value)} /></div>
        <Field label="Состав пассажиров"><Button variant="secondary" disabled={busy} iconRight="chevRight" onClick={() => setPicker(row.key)}>Выбрать пассажиров · {row.participants.length}</Button></Field>
        {row.participants.map(id => <div className="card card-pad" key={id} style={{ display: 'grid', gap: 8 }}><strong>{people.find(p => p.id === id)?.name || id}</strong><div className="grid-2"><Field label="Тариф пассажира"><Input disabled={busy} maxLength={64} value={row.allocations[id]?.fare_code || ''} onChange={event => setAllocation(row.key, id, 'fare_code', event.target.value)} /></Field><Field label="Место"><Input disabled={busy} maxLength={16} value={row.allocations[id]?.seat_ref || ''} onChange={event => setAllocation(row.key, id, 'seat_ref', event.target.value)} /></Field></div><div className="grid-2"><Field label="Номер / комната"><Input disabled={busy} maxLength={64} value={row.allocations[id]?.room_ref || ''} onChange={event => setAllocation(row.key, id, 'room_ref', event.target.value)} /></Field><Field label="Индивидуальная стоимость"><Input disabled={busy} type="number" min="0" step="0.01" value={row.allocations[id]?.price || ''} onChange={event => setAllocation(row.key, id, 'price', event.target.value)} /></Field></div></div>)}
      </section>)}</div>
      <Button variant="secondary" icon="plus" disabled={busy || rows.length >= 30} onClick={() => setRows(current => [...current, newRow(people)])} style={{ marginTop: 16 }}>Добавить ещё услугу</Button>
    </Drawer>
    {currentPicker && <PeoplePickerDrawer open title="Пассажиры услуги" options={people} optionsAreParticipants allowAnonymous allowCreate={false} minSelected={0} modes={['person']} initialMode="person" value={people.filter(person => currentPicker.participants.includes(person.id))} onClose={() => setPicker(null)} onApply={selected => { set(currentPicker.key, 'participants', selected.map(person => person.participantId || person.id)); setPicker(null); }} />}
  </>;
}
