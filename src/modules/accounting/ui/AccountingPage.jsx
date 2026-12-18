import { useEffect, useState } from 'react';
import { accountingApi } from '../api/accountingApi.js';
import { RegistryWorkspace } from '../../../shared/drafts/RegistryWorkspace.jsx';
import { useDraftState } from '../../../shared/drafts/Drafts.jsx';
import { Button } from '../../../shared/ui/Button.jsx';
import { Topbar } from '../../../shared/ui/Topbar.jsx';
import { Drawer } from '../../../shared/ui/Overlays.jsx';
import { Field } from '../../../shared/ui/Field.jsx';
import { Input } from '../../../shared/ui/Input.jsx';
import { Checkbox } from '../../../shared/ui/Checkbox.jsx';
import { SearchBox } from '../../../shared/ui/SearchBox.jsx';
import { Select } from '../../../shared/ui/Select.jsx';
import { FilterChip } from '../../../shared/ui/FilterChip.jsx';
import { DateField } from '../../../shared/ui/CalendarField.jsx';
import { Tabs } from '../../../shared/ui/Tabs.jsx';
import { Pill } from '../../../shared/ui/Pill.jsx';
import { EmptyState } from '../../../shared/ui/EmptyState.jsx';
import { useToast } from '../../../shared/ui/Toast.jsx';
import { formatMoney } from '../../../shared/lib/money.js';
import { saveDocumentBlob } from '../../../shared/lib/delivery.js';

const kinds = [{ value: 'invoice', label: 'Счёт' }, { value: 'act', label: 'Акт' }, { value: 'register', label: 'Реестр услуг' }, { value: 'reconciliation', label: 'Акт сверки' }];
const label = kind => kinds.find(row => row.value === kind)?.label || kind;
const isoDate = date => new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const blank = { kind: 'invoice', counterparty_type: 'company', counterparty_id: '', currency: 'RUB', period_from: '', period_to: '' };

function AccountingRules({ party, onClose, canEdit }) {
  const toast = useToast();
  const [form, setForm] = useState(null), [error, setError] = useState(''), [busy, setBusy] = useState(false), [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController(); setError('');
    accountingApi.profile(party.type, party.id, controller.signal).then(setForm).catch(err => { if (err.name !== 'AbortError') setError(err.message); });
    return () => controller.abort();
  }, [party.type, party.id, revision]);
  const save = async () => {
    setBusy(true);
    try { setForm(await accountingApi.saveProfile(party.type, party.id, form)); toast('Бухгалтерские правила сохранены', 'ok'); onClose(); }
    catch (err) { toast(err.message, 'err'); }
    finally { setBusy(false); }
  };
  return <Drawer open title="Бухгалтерские правила" sub={party.name} onClose={busy ? () => {} : onClose}
    footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Закрыть</Button>{canEdit && <Button onClick={save} disabled={busy || !form}>Сохранить правила</Button>}</>}>
    {error ? <div role="alert">{error}<Button onClick={() => setRevision(n => n + 1)}>Повторить</Button></div> : !form ? <p role="status">Загрузка правил…</p> : <div style={{ display: 'grid', gap: 16 }}>
      <Field label="Отсрочка оплаты, дней"><Input type="number" min={0} max={3650} disabled={!canEdit || busy} value={form.payment_days} onChange={event => setForm({ ...form, payment_days: event.target.value })} /></Field>
      <Field label="Отчётный период"><Select disabled={!canEdit || busy} value={form.period} options={[{ value: 'manual', label: 'Вручную' }, { value: 'weekly', label: 'Неделя' }, { value: 'monthly', label: 'Месяц' }]} onChange={event => setForm({ ...form, period: event.target.value })} /></Field>
      <label style={{ display: 'flex', alignItems: 'center', gap: 12 }}><Checkbox on={form.separate_fee} disabled={!canEdit || busy} onChange={() => setForm({ ...form, separate_fee: !form.separate_fee })} />Отдельно показывать стоимость услуги и сервисный сбор</label>
      <Field label="Описание услуги" hint="Доступные поля: {service}, {route}, {passengers}, {reference}, {order}, {dates}"><textarea className="input" rows={4} maxLength={1000} disabled={!canEdit || busy} value={form.description_template} onChange={event => setForm({ ...form, description_template: event.target.value })} /></Field>
    </div>}
  </Drawer>;
}

function IssuerEditor({ onClose, canEdit }) {
  const toast = useToast();
  const [form, setForm] = useState(null), [error, setError] = useState(''), [busy, setBusy] = useState(false), [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController(); setError('');
    accountingApi.issuer(controller.signal).then(setForm).catch(err => { if (err.name !== 'AbortError') setError(err.message); });
    return () => controller.abort();
  }, [revision]);
  const save = async () => {
    setBusy(true); setError('');
    try { await accountingApi.saveIssuer(form); toast('Реквизиты исполнителя сохранены', 'ok'); onClose(); }
    catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };
  const fields = [['legal_name', 'Полное наименование'], ['tax_id', 'ИНН'], ['registration_code', 'КПП / код регистрации'], ['address', 'Юридический адрес'], ['bank_name', 'Банк'], ['bank_account', 'Расчётный счёт'], ['bank_code', 'БИК / код банка'], ['correspondent_account', 'Корреспондентский счёт'], ['signatory', 'Подписант']];
  return <Drawer open title="Реквизиты исполнителя" onClose={busy ? () => {} : onClose} footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Закрыть</Button>{canEdit && <Button onClick={save} disabled={busy || !form?.legal_name?.trim()}>Сохранить реквизиты</Button>}</>}>
    {error && <div role="alert" className="err-text">{error}<Button variant="secondary" onClick={() => setRevision(n => n + 1)}>Повторить</Button></div>}
    {form ? <div style={{ display: 'grid', gap: 16 }}>{fields.map(([key, title]) => <Field key={key} label={title} required={key === 'legal_name'}><Input disabled={!canEdit || busy} value={form[key] || ''} onChange={event => setForm(current => ({ ...current, [key]: event.target.value }))} /></Field>)}</div> : !error && <p role="status">Загрузка реквизитов…</p>}
  </Drawer>;
}

export function AccountingPage({ companies = [], people = [], suppliers = [], user, initialParty }) {
  const toast = useToast();
  const [issuerOpen, setIssuerOpen] = useState(false);
  const [tab, setTab] = useState('documents'), [rows, setRows] = useState([]), [count, setCount] = useState(0), [page, setPage] = useState(1), [status, setStatus] = useState(''), [filterKind, setFilterKind] = useState('');
  const [loading, setLoading] = useState(true), [error, setError] = useState(''), [revision, setRevision] = useState(0), [busy, setBusy] = useState(false);
  const [form, setForm] = useDraftState('accounting-builder', 'form', blank);
  const [operationError, setOperationError] = useState('');
  const [preview, setPreview] = useState(null), [picker, setPicker] = useState(false), [query, setQuery] = useState(''), [rules, setRules] = useState(false), [voidRecord, setVoidRecord] = useState(null), [voidReason, setVoidReason] = useState('');
  const has = code => user?.is_superuser || user?.permissions?.includes(code);
  const parties = [
    ...companies.map(row => ({ id: row.serverId || row.id, type: 'company', name: row.name || row.short_name || row.legal_name })),
    ...people.map(row => ({ id: row.id, type: 'person', name: row.full_name || [row.surname, row.given_name, row.middle_name].filter(Boolean).join(' ') })),
    ...suppliers.map(row => ({ id: row.serverId || row.id, type: 'supplier', name: row.name })),
  ];
  const party = parties.find(row => row.id === form.counterparty_id && row.type === form.counterparty_type);
  useEffect(() => { if (initialParty?.id) { setForm(current => ({ ...current, counterparty_type: initialParty.type, counterparty_id: initialParty.id, kind: initialParty.type === 'supplier' ? 'reconciliation' : 'invoice' })); setTab('build'); } }, [initialParty?.id, initialParty?.type]);
  useEffect(() => {
    const controller = new AbortController(); setLoading(true); setError('');
    accountingApi.documents({ page, page_size: 25, kind: filterKind, status }, controller.signal).then(data => { setRows(data.results || []); setCount(data.count || 0); })
      .catch(err => { if (err.name !== 'AbortError') setError(err.message); }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [page, filterKind, status, revision]);
  const set = (key, value) => { setForm(current => ({ ...current, [key]: value })); setPreview(null); };
  const body = () => ({ ...form, period_from: form.period_from || null, period_to: form.period_to || null });
  const download = async (record, format = 'pdf') => {
    try { const file = await accountingApi.file(record.id, format); saveDocumentBlob(file, `${record.number}.${format}`); }
    catch (err) { toast(err.message, 'err'); }
  };
  const buildPreview = async () => {
    setBusy(true); setPreview(null); setOperationError('');
    try { setPreview(await accountingApi.preview(body())); }
    catch (err) { setOperationError(err.message || 'Не удалось проверить операции'); toast(err.message, 'err'); }
    finally { setBusy(false); }
  };
  const issue = async () => {
    setBusy(true); setOperationError('');
    try {
      const record = await accountingApi.issue({ ...body(), preview_fingerprint: preview.fingerprint });
      setRevision(n => n + 1); setTab('documents'); setPreview(null); await download(record); toast('Документ сформирован и сохранён в истории', 'ok');
    } catch (err) { setOperationError(err.message || 'Не удалось сформировать документ'); toast(err.message, 'err'); }
    finally { setBusy(false); }
  };
  const voidDoc = async () => {
    setBusy(true);
    try { await accountingApi.void(voidRecord.id, { version: voidRecord.version, reason: voidReason }); setVoidRecord(null); setVoidReason(''); setRevision(n => n + 1); toast('Документ аннулирован. Исходный файл сохранён в истории.', 'ok'); }
    catch (err) { toast(err.message, 'err'); }
    finally { setBusy(false); }
  };
  const previousPeriod = async () => {
    if (!party) return;
    try {
      const profile = await accountingApi.profile(party.type, party.id), today = new Date();
      let from, to;
      if (profile.period === 'weekly') {
        to = new Date(today.getFullYear(), today.getMonth(), today.getDate() - ((today.getDay() + 6) % 7) - 1);
        from = new Date(to.getFullYear(), to.getMonth(), to.getDate() - 6);
      } else if (profile.period === 'monthly') { from = new Date(today.getFullYear(), today.getMonth() - 1, 1); to = new Date(today.getFullYear(), today.getMonth(), 0); }
      else { toast('Для контрагента выбран ручной период', 'info'); return; }
      setForm(current => ({ ...current, period_from: isoDate(from), period_to: isoDate(to) })); setPreview(null);
    } catch (err) { toast(err.message, 'err'); }
  };
  return <>
    <Topbar title="Бухгалтерия" sub="Счета, акты, реестры и сверки из операций CRM"><div className="topbar-spacer" /><Button variant="secondary" onClick={() => setIssuerOpen(true)}>Реквизиты исполнителя</Button>{has('documents.generate') && <Button icon="plus" onClick={() => setTab('build')}>Сформировать документ</Button>}</Topbar>
    <div className="content accounting-content"><Tabs value={tab} onChange={setTab} tabs={[{ key: 'documents', label: 'История документов' }, ...(has('documents.generate') ? [{ key: 'build', label: 'Формирование' }] : [])]} />
      {tab === 'documents' && <RegistryWorkspace route={null} toolbarItems={<><FilterChip label="Вид документа" options={kinds} value={filterKind} onChange={value => { setFilterKind(value); setPage(1); }} /><FilterChip label="Статус" options={[{ value: 'issued', label: 'Сформирован' }, { value: 'void', label: 'Аннулирован' }]} value={status} onChange={value => { setStatus(value); setPage(1); }} /></>}>
        {error ? <div role="alert" className="card card-pad">{error}<Button onClick={() => setRevision(n => n + 1)}>Повторить</Button></div> : loading ? <p role="status">Загрузка документов…</p> : !rows.length ? <EmptyState icon="docs" title="Документов пока нет" sub="Сформируйте документ по операциям контрагента." /> : <div className="table-card" style={{ overflowX: 'auto' }}><table className="tbl"><thead><tr><th>Документ</th><th>Контрагент</th><th>Период / срок оплаты</th><th>Сумма</th><th>Статус</th><th>Действия</th></tr></thead><tbody>{rows.map(row => <tr key={row.id}><td><strong>{row.number}</strong><div>{label(row.kind)} · {row.issue_date}</div></td><td>{row.counterparty_name}</td><td>{row.period_from || 'Все операции'} — {row.period_to || ''}<div>Оплата до {row.due_date || '—'}</div></td><td>{formatMoney(row.total, row.currency)}</td><td><Pill tone={row.status === 'void' ? 'gray' : 'green'}>{row.status === 'void' ? 'Аннулирован' : 'Сформирован'}</Pill></td><td><div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}><Button size="sm" variant="secondary" onClick={() => download(row)}>PDF</Button>{has('finance.export') && <Button size="sm" variant="secondary" onClick={() => download(row, 'xlsx')}>XLSX</Button>}{row.status === 'issued' && has('finance.reconcile') && <Button size="sm" variant="ghost" onClick={() => { setVoidRecord(row); setVoidReason(''); }}>Аннулировать</Button>}</div></td></tr>)}</tbody></table></div>}
        <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginTop: 16 }}><span>Всего: {count}</span><Button variant="secondary" disabled={page === 1 || loading} onClick={() => setPage(n => n - 1)}>Назад</Button><span>{page}</span><Button variant="secondary" disabled={page * 25 >= count || loading} onClick={() => setPage(n => n + 1)}>Далее</Button></div>
      </RegistryWorkspace>}
      {tab === 'build' && has('documents.generate') && <div className="card card-pad" style={{ display: 'grid', gap: 16 }}>
        <Field label="Контрагент" required><Button variant="secondary" iconRight="chevRight" disabled={busy} onClick={() => setPicker(true)}>{party?.name || 'Выберите контрагента'}</Button></Field>
        {party && <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}><Button variant="secondary" disabled={busy} onClick={() => setRules(true)}>Бухгалтерские правила</Button><Button variant="secondary" disabled={busy} onClick={previousPeriod}>Предыдущий отчётный период</Button></div>}
        <div className="grid-2"><Field label="Вид документа"><Select value={form.kind} disabled={busy} options={kinds.filter(row => form.counterparty_type !== 'supplier' || !['invoice', 'act'].includes(row.value))} onChange={event => set('kind', event.target.value)} /></Field><Field label="Валюта"><Select value={form.currency} disabled={busy} options={['RUB', 'USD', 'EUR', 'KGS', 'KZT', 'AED', 'CNY']} onChange={event => set('currency', event.target.value)} /></Field></div>
        <div className="grid-2"><DateField label="Начало периода начислений" value={form.period_from} minDate={null} onChange={date => set('period_from', isoDate(date))} /><DateField label="Конец периода начислений" value={form.period_to} minDate={null} onChange={date => set('period_to', isoDate(date))} /></div>
        {(form.period_from || form.period_to) && <Button variant="ghost" disabled={busy} onClick={() => { setForm(current => ({ ...current, period_from: '', period_to: '' })); setPreview(null); }}>Весь период</Button>}
        {operationError && <div role="alert" className="err-text">{operationError}</div>}
        <Button variant="secondary" disabled={busy || !party} onClick={buildPreview}>{busy ? 'Обработка…' : 'Проверить операции'}</Button>
        {preview && <><h3>Операции к включению · {preview.lines.length}</h3><div>Итого: {formatMoney(preview.total, preview.currency)} · Оплачено: {formatMoney(preview.paid, preview.currency)} · Остаток: {formatMoney(preview.outstanding, preview.currency)}</div><div>Срок оплаты: {preview.due_date}</div><div className="table-card" style={{ overflowX: 'auto' }}><table className="tbl"><thead><tr><th>Заказ</th><th>Описание</th><th>Услуга</th><th>Сбор</th><th>Сумма</th></tr></thead><tbody>{preview.lines.map(row => <tr key={row.obligation}><td>{row.order_number}</td><td>{row.description}</td><td>{formatMoney(row.service_amount, preview.currency)}</td><td>{formatMoney(row.service_fee, preview.currency)}</td><td>{formatMoney(row.amount, preview.currency)}</td></tr>)}</tbody></table></div><Button disabled={busy || !preview.lines.length} onClick={issue}>Сформировать и скачать PDF</Button></>}
      </div>}
    </div>
    <Drawer open={picker} title="Контрагент для бухгалтерии" onClose={() => setPicker(false)}><SearchBox value={query} onChange={setQuery} placeholder="Компания, клиент или поставщик" /><div style={{ display: 'grid', gap: 8, marginTop: 16 }}>{parties.filter(row => row.name?.toLowerCase().includes(query.toLowerCase())).map(row => <Button key={`${row.type}/${row.id}`} variant="secondary" onClick={() => { setForm(current => ({ ...current, counterparty_type: row.type, counterparty_id: row.id, kind: row.type === 'supplier' ? 'reconciliation' : current.kind })); setPreview(null); setPicker(false); }}>{row.name} · {row.type === 'supplier' ? 'Поставщик' : row.type === 'company' ? 'Компания' : 'Физлицо'}</Button>)}</div></Drawer>
    {issuerOpen && <IssuerEditor canEdit={has('settings.manage')} onClose={() => { setIssuerOpen(false); setPreview(null); }} />}
    {rules && party && <AccountingRules party={party} canEdit={has('finance.reconcile')} onClose={() => { setRules(false); setPreview(null); }} />}
    <Drawer compact open={!!voidRecord} title="Аннулирование документа" onClose={busy ? () => {} : () => setVoidRecord(null)} footer={<><Button variant="secondary" disabled={busy} onClick={() => setVoidRecord(null)}>Отмена</Button><Button variant="danger" disabled={busy || !voidReason.trim()} onClick={voidDoc}>Аннулировать документ</Button></>}><Field label="Причина аннулирования" required><textarea className="input" rows={3} maxLength={4000} value={voidReason} onChange={event => setVoidReason(event.target.value)} /></Field></Drawer>
  </>;
}
