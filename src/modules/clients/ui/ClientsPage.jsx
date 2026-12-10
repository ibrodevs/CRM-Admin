import { RegistryTable } from '../../../shared/ui/RegistryTable.jsx';
import { RegistryWorkspace } from '../../../shared/drafts/RegistryWorkspace.jsx';
import { useAuth } from '../../../shared/auth/auth-context.jsx';
import { savePersonDocuments } from '../../../shared/lib/person-documents.js';
import { saveLoyaltyCards, validateLoyaltyCards } from '../../../shared/lib/loyalty.js';
import { countryCode } from '../../../shared/lib/countries.js';
import { clientRegistry, filterClientRegistry } from '../model/client-registry.js';
import { companiesApi } from '../../companies/api.js';
import { toUiCompany } from '../../companies/model.js';
import { resultsOf } from '../../../shared/api/client.js';
import { useDraftState } from '../../../shared/drafts/Drafts.jsx';
import { SectionInfo } from '../../../shared/ui/SectionInfo.jsx';
import { ordersApi } from '../../orders/api.js';
import { toUiOrder } from '../../orders/model.js';
import { Drawer } from '../../../shared/ui/Overlays.jsx';
import { documentsApi } from '../../documents/api.js';
import { clientsApi } from '../api/clientsApi.js';
import { useState, useEffect } from 'react';
import { Field } from '../../../shared/ui/Field.jsx';
import { Input } from '../../../shared/ui/Input.jsx';
import { Combobox } from '../../../shared/ui/Combobox.jsx';
import { Icon } from '../../../shared/icons/index.jsx';
import { Avatar } from '../../../shared/ui/Avatar.jsx';
import { Button } from '../../../shared/ui/Button.jsx';
import { EmptyState } from '../../../shared/ui/EmptyState.jsx';
import { FilterChip } from '../../../shared/ui/FilterChip.jsx';
import { Pill } from '../../../shared/ui/Pill.jsx';
import { SearchBox } from '../../../shared/ui/SearchBox.jsx';
import { Th, useSort } from '../../../shared/ui/Table.jsx';
import { useToast } from '../../../shared/ui/Toast.jsx';
import { CLIENT_STATUS, ORDERS, ORDER_STATUS } from '../../../legacy/data/index.jsx';
import { UnifiedDocumentDrawer, UnifiedPersonDrawer } from './UnifiedForms.jsx';
import { ufDateIso } from '../../../shared/ui/UnifiedDateField.jsx';
import { Topbar } from '../../../shared/ui/Topbar.jsx';
import { communicationsApi } from '../../chats/api.js';
import { toUiClient } from '../model/clients.mapper.js';
import { pUsd, orderDate, sumCurrencies, hasDebt } from '../model/people-helpers.js';
import { shortCode } from '../../../shared/lib/short-id.js';
import { currencySymbol } from '../../../shared/lib/money.js';

function ordersForClient(client, orders = ORDERS) {
  return orders.filter((order) => (
    (client?.id != null && order.client_person != null && String(order.client_person) === String(client.id))
    || (client?.name && order.client === client.name)
  ));
}

const citizenshipCode = countryCode;

const personPayloadFromUnified = (person) => ({
  surname: person.lastName || '',
  given_name: person.firstName || '',
  middle_name: person.middleName || '',
  ...(person.latLast !== undefined ? { latin_surname: person.latLast.trim() } : {}),
  ...(person.latFirst !== undefined ? { latin_given_name: person.latFirst.trim() } : {}),
  birth_date: ufDateIso(person.dob) || null,
  gender: { 'Мужской': 'male', 'Женский': 'female' }[person.gender] || '',
  citizenship: citizenshipCode(person.citizenship),
  phone: person.phone || '', secondary_phone: person.phone2 || '',
  email: person.email || '',
  city: person.city || '',
  notes: person.comment || '',
  travel_preferences: person.travelPreferences || {},
  documents: [...(person.documents || []), ...(person.docNo && !(person.documents || []).some((doc) => doc.docNo === person.docNo) ? [{ docNo: person.docNo, docType: person.docType, docExpiry: person.docExpiry }] : [])].map((doc) => doc.id ? { id: doc.id, ...(doc._changed ? { _changed:true,status:doc.status || 'active',type:doc.type,expires_at:ufDateIso(doc.docExpiry) || null,notes:doc.comment || doc.notes || '', ...(doc._numberChanged ? {number:doc.docNo} : {})} : {}) } : ({ type: ({ 'Загранпаспорт': 'foreign_passport', 'Общегражданский паспорт': 'national_passport', 'ID-карта': 'id_card', 'Виза': 'visa', 'Свидетельство о рождении': 'birth_certificate' })[doc.docType] || 'other', number: doc.docNo || '', expires_at: ufDateIso(doc.docExpiry) || null, issuing_country: citizenshipCode(person.citizenship), notes: doc.comment || '' })),
});

function ClientCard({ c: c0, orders: allOrders = ORDERS, onBack, onOpenOrder, onUpdate, onCreateOrder, onOpenChat, clients = [], onMerged }) {
  const { user } = useAuth();
  const [mergeOpen, setMergeOpen] = useState(false);
  const toast = useToast();
  const [entityOrders, setEntityOrders] = useState(allOrders);
  useEffect(() => { const controller = new AbortController(); ordersApi.all({ client: c0.id }, controller.signal).then((result) => setEntityOrders(result.results.map(toUiOrder))).catch((error) => { if (error.name !== 'AbortError') toast(error.message, 'err'); }); return () => controller.abort(); }, [c0.id]);

  const [c, setC] = useState(c0);
  const [edit, setEdit] = useState(false);
  const [docOpen, setDocOpen] = useState(false);
  const [selectedDocument, setSelectedDocument] = useState(null);
  const [docs, setDocs] = useState(c0.documents || []);
  useEffect(() => {
    setC(c0);
    setDocs(c0.documents || []);
    const controller = new AbortController();
    clientsApi.personDocuments(c0.id, controller.signal)
      .then((rows) => setDocs((rows || []).map((doc) => ({ ...doc, docType: ({ foreign_passport: 'Загранпаспорт', national_passport: 'Общегражданский паспорт', id_card: 'ID-карта', birth_certificate: 'Свидетельство о рождении', visa: 'Виза', other: 'Другой документ' })[doc.type] || doc.type, docNo: doc.number_masked || '—' }))))
      .catch((error) => { if (error.name !== 'AbortError') toast(error.message || 'Не удалось загрузить документы', 'err'); });
    return () => controller.abort();
  }, [c0.id]);
  const startChat = async () => {
    try { const thread = await communicationsApi.createThread({ type: 'client', client_person: c.id, title: c.name, status: 'active' }); onOpenChat?.(thread); }
    catch (error) { toast(error.message, 'err'); }
  };
  const saveDocument = async (doc) => {
    if (!doc.docNo) { toast('Введите номер документа', 'err'); return; }
    try {
      const file = doc.sourceFile ? await documentsApi.upload(doc.sourceFile, { kind: 'passport', title: doc.sourceFile.name, person: c.id, source: 'upload' }) : null;
      const saved = await clientsApi.addPersonDocument(c.id, {
        ...(file ? { file: file.id } : {}),
        type: { 'Загранпаспорт': 'foreign_passport', 'Общегражданский паспорт': 'national_passport', 'ID-карта': 'id_card', 'Свидетельство о рождении': 'birth_certificate', 'Виза': 'visa' }[doc.docType] || 'other',
        number: doc.docNo || '',
        notes: doc.comment || '',
        person_data: { ...(doc.latLast ? { latin_surname: doc.latLast } : {}), ...(doc.latFirst ? { latin_given_name: doc.latFirst } : {}), ...(doc.latMiddle ? { latin_middle_name: doc.latMiddle } : {}), ...(ufDateIso(doc.dob) ? { birth_date: ufDateIso(doc.dob) } : {}), ...(doc.phone ? { phone: doc.phone } : {}), ...(doc.phone2 ? { secondary_phone: doc.phone2 } : {}) },
        series: doc.series || '',
        expires_at: ufDateIso(doc.docExpiry) || null,
        issuing_country: citizenshipCode(c.citizenship),
        nationality: citizenshipCode(c.citizenship),
      });
      setDocs((cur) => [...cur, { ...saved, docType: doc.docType || saved.type, docNo: saved.number_masked || doc.docNo }]);
      setDocOpen(false);
      toast('Документ добавлен в backend', 'ok');
    } catch (error) { toast(error.message || 'Не удалось добавить документ', 'err'); return false; }
  };
  const orders = ordersForClient(c, entityOrders);
  return (
    <div data-detail-workspace="true" className="fade-in">
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
        <Button variant="secondary" size="sm" icon="chevLeft" onClick={onBack}>К реестру</Button>
        <span style={{ color: 'var(--muted)', fontSize: 14 }} title={c.id}>Клиенты / {shortCode(c.id, 'CL')}</span>
      </div>

      <div className="card card-pad" style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 18, flexWrap: 'wrap' }}>
        <Avatar name={c.name} size={56} />
        <div style={{ flex: 1, minWidth: 200 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}><h2 className="card-title">{c.name}</h2><Pill tone={CLIENT_STATUS[c.status]}>{c.status}</Pill></div>
          <div style={{ color: 'var(--muted)', fontSize: 14, marginTop: 4 }}>{c.type} · {c.company !== '—' ? c.company : 'частное лицо'} · клиент с {c.since}</div>
        </div>
        <Button variant="secondary" icon="edit" onClick={() => setEdit(true)}>Изменить</Button>
        {user?.permissions?.includes('crm.change') && onMerged && <Button variant="secondary" onClick={() => setMergeOpen(true)}>Объединить дубликат</Button>}
        <Button variant="secondary" icon="chat" onClick={startChat}>Написать</Button>
        <Button icon="plus" onClick={() => onCreateOrder({ kind: 'person', id: c.id })}>Новый заказ</Button>
      </div>
      <ClientCreateModal open={edit} initial={c} onClose={() => setEdit(false)} onCreated={(u) => { setC(u); onUpdate && onUpdate(u); }} />
      {mergeOpen && <ClientMergeDrawer source={c} clients={clients} onClose={() => setMergeOpen(false)} onMerged={onMerged} />}
      <UnifiedDocumentDrawer open={docOpen} person={{ name: c.name, citizenship: c.citizenship }}
        onClose={() => setDocOpen(false)} onSave={saveDocument} />

      <Drawer open={!!selectedDocument} onClose={() => setSelectedDocument(null)} title="Документ клиента" footer={<Button onClick={() => setSelectedDocument(null)}>Закрыть</Button>}>
        {selectedDocument && <><p>{selectedDocument.docType} · {selectedDocument.docNo}</p><p>Серия: {selectedDocument.series || '—'}</p><p>Действителен до: {selectedDocument.expires_at || '—'}</p><p>Страна выдачи: {selectedDocument.issuing_country || '—'}</p>{selectedDocument.file ? <a className="btn btn-secondary" href={documentsApi.downloadUrl(selectedDocument.file)} target="_blank" rel="noopener noreferrer">Скачать файл</a> : <p>Прикреплённого файла нет</p>}</>}
      </Drawer>
      <div className="grid-2" style={{ alignItems: 'start' }}>
        <div className="card card-pad">
          <h3 className="card-title" style={{ fontSize: 17, marginBottom: 14 }}>Контактные данные</h3>
          <div className="kv">
            <div className="kv-row"><span className="k">Телефон</span><span className="v">{c.phone}</span></div>
            <div className="kv-row"><span className="k">E-mail</span><span className="v">{c.email}</span></div>
            <div className="kv-row"><span className="k">Город</span><span className="v">{c.city}</span></div>
            <div className="kv-row"><span className="k">Документ</span><span className="v">{docs.map((doc) => `${doc.docType} ${doc.docNo}`).join(' · ') || '—'}</span></div>
            <div className="kv-row"><span className="k">Дата рождения</span><span className="v">{c.dob}</span></div>
            <div className="kv-row"><span className="k">Компания</span><span className="v">{c.company}</span></div>
          </div>
        </div>
        <div className="card card-pad">
          <h3 className="card-title" style={{ fontSize: 17, marginBottom: 14 }}>Сводка</h3>
          <div className="oc-kpi"><span className="l">Заказов всего</span><span className="v">{c.orders}</span></div>
          <div className="oc-kpi"><span className="l">Сумма покупок</span><span className="v">{pUsd(c.spent)}</span></div>
          <div className="oc-kpi"><span className="l">Задолженность</span><span className={'v' + (hasDebt(c.debt) ? ' red' : '')}>{pUsd(c.debt)}</span></div>
          <div className="oc-kpi"><span className="l">Клиент с</span><span className="v">{c.since}</span></div>
        </div>
      </div>

      <h3 className="section-title" style={{ fontSize: 20, margin: '24px 0 14px' }}>Заказы клиента</h3>
      <div className="table-card">
        {orders.length ? (
          <table className="tbl">
            <thead><tr><th>№</th><th>Дата</th><th>Тип</th><th>Статус</th><th>Услуга</th><th style={{ textAlign: 'right' }}>Сумма</th><th></th></tr></thead>
            <tbody>
              {orders.map((o, i) => (
                <tr key={i} style={{ cursor: 'pointer' }} onClick={() => onOpenOrder(o)}>
                  <td className="t-strong">{o.no}</td><td>{orderDate(o)}</td><td><Pill tone="blue">{o.requestType}</Pill></td>
                  <td><Pill color={o.statusColor} tone={ORDER_STATUS[o.status]}>{o.status}</Pill></td><td>{o.service}</td>
                  <td style={{ textAlign: 'right', fontWeight: 600 }}>{o.sum} {currencySymbol(o.currency)}</td>
                  <td><span className="go-dot"><Icon name="chevRight" /></span></td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <EmptyState icon="orders" title="Заказов пока нет" />}
      </div>

      <h3 className="section-title" style={{ fontSize: 20, margin: '24px 0 14px' }}>Документы</h3>
      <div className="grid-4">
        {docs.map((d, i) => (<button key={'ud' + i} className="doc-chip" onClick={() => setSelectedDocument(d)}><span style={{ display: 'flex', alignItems: 'center', gap: 8 }}><Icon name="idcard" />{d.docType} · {d.docNo}</span><Icon name="chevRight" /></button>))}
        <button className="doc-chip" style={{ borderStyle: 'dashed', color: 'var(--blue)' }} onClick={() => setDocOpen(true)}><span style={{ display: 'flex', alignItems: 'center', gap: 8 }}><Icon name="plus" />Загрузить</span></button>
      </div>
    </div>
  );
}

function ClientCreateModal({ open, initial, defaults, drawerWidth, employmentContext, onClose, onCreated, title, showRole = false, children }) {
  const [employment,setEmployment]=useState(employmentContext || {});
  useEffect(()=>{if(open)setEmployment(employmentContext || {});},[open]);
  const [duplicates,setDuplicates] = useState([]);
  const [savedProfile,setSavedProfile] = useState(null);
  useEffect(() => { if(open) {setSavedProfile(null);setDuplicates([]);} },[open,initial?.profileId]);
  const toast = useToast();
  const mode = initial ? 'edit' : 'create';
  const save = async (person) => {
    const payload = {
      surname: person.lastName, given_name: person.firstName, middle_name: person.middleName,
      latin_surname: person.latLast || '', latin_given_name: person.latFirst || '', latin_middle_name: person.latMiddle || '',
      birth_date: ufDateIso(person.dob) || null,
      gender: { 'Мужской': 'male', 'Женский': 'female' }[person.gender] || '',
      citizenship: citizenshipCode(person.citizenship),
      phone: person.phone, secondary_phone: person.phone2 || '', email: person.email, city: person.city, notes: person.comment, travel_preferences: person.travelPreferences || {},
      status: { 'Новый': 'new', 'Активный': 'active', VIP: 'vip', 'Неактивный': 'inactive' }[person.status] || 'active',
    };
    const drafts = [...(person.documents || [])];
    if (person.docNo && !drafts.some((doc) => doc.docNo === person.docNo)) drafts.push({ docType: person.docType, docNo: person.docNo, docExpiry: person.docExpiry });
    const documents = drafts.map((doc) => doc.id ? { id: doc.id, ...(doc._changed ? { _changed:true,status:doc.status || 'active',type:doc.type,expires_at:ufDateIso(doc.docExpiry) || null,notes:doc.comment || doc.notes || '', ...(doc._numberChanged ? {number:doc.docNo} : {})} : {}) } : ({ type: { 'Загранпаспорт': 'foreign_passport', 'Общегражданский паспорт': 'national_passport', 'Паспорт РФ': 'national_passport', 'ID-карта': 'id_card', 'Свидетельство о рождении': 'birth_certificate', 'Виза': 'visa' }[doc.docType] || 'other', number: doc.docNo || '', expires_at: ufDateIso(doc.docExpiry) || null, issuing_country: payload.citizenship }));
    try {
      validateLoyaltyCards(person.loyaltyCards);
      let profile;
      if (initial || savedProfile) {
        const updated = await clientsApi.updateClient((initial || savedProfile).profileId, { person_data: payload, status: payload.status, documents });
        profile = toUiClient(updated);
      } else {
        const created = await clientsApi.createClient({ client_type: 'individual', status: payload.status, person_data: payload, documents });
        profile = toUiClient(created);
      }
      setSavedProfile(profile);
      await savePersonDocuments(clientsApi,profile.id,personPayloadFromUnified(person).documents);
      await saveLoyaltyCards(clientsApi,profile.id,person.loyaltyCards);
      if (await onCreated({...profile,peopleEmployment:employment}, person) === false) return false;
      toast('Клиент «' + profile.name + '» ' + (mode === 'edit' ? 'обновлён' : 'добавлен'), 'ok'); onClose();
    } catch (error) {
      const candidates=error.details?.candidates || error.payload?.error?.details?.candidates || [];
      if(candidates.length)setDuplicates(candidates);
      toast(error.message || 'Не удалось сохранить клиента', 'err'); return false;
    }
  };
  return (
    <UnifiedPersonDrawer open={open} width={drawerWidth} company={employmentContext?{id:employmentContext.company_id || employmentContext.id,name:employmentContext.label}:undefined} externallyDirty={JSON.stringify(employment)!==JSON.stringify(employmentContext || {})} kind="person" title={title} showRole={showRole} showLoyalty mode={mode} initial={initial || defaults}
      onExistingPerson={async person=>{if(await onCreated({...person,person_detail:person,peopleEmployment:employment})!==false)onClose();}} onClose={onClose} onSave={save}>{employmentContext&&<details className="uf-person-section" open><summary>Организация и подразделение</summary><div><p>{employmentContext.label}</p><div className="form-grid"><Field label="Подразделение"><Combobox value={employment.department_id || ''} options={[{value:'',label:'Без подразделения'},...(employmentContext.departments || []).map(row=>({value:String(row.id),label:row.name}))]} onChange={next=>setEmployment(old=>({...old,department_id:next}))} /></Field><Field label="Должность"><Input value={employment.position || ''} onChange={e=>setEmployment(old=>({...old,position:e.target.value}))} /></Field><Field label="Категория сотрудника"><Input maxLength={100} value={employment.category || ''} onChange={e=>setEmployment(old=>({...old,category:e.target.value}))} /></Field><Field label="Табельный номер"><Input maxLength={32} value={employment.personnel_number || ''} onChange={e=>setEmployment(old=>({...old,personnel_number:e.target.value}))} /></Field></div><p className="people-picker-hint">После сохранения человек будет добавлен сотрудником этой организации.</p></div></details>}{duplicates.length>0&&<section className="people-picker-error" role="alert"><strong>Похожие карточки уже есть в CRM</strong><p>Проверьте данные и используйте существующего человека. Новая карточка не создана.</p>{duplicates.map(person=><Button key={person.id} variant="secondary" onClick={async()=>{if(await onCreated({...person,person_detail:person})!==false)onClose();}}>{person.full_name} · {person.birth_date || person.phone || person.email}</Button>)}</section>}{children}</UnifiedPersonDrawer>
  );
}

function ClientMergeDrawer({ source, clients, onClose, onMerged }) {
  const toast = useToast();
  const [query, setQuery] = useState('');
  const [pair, setPair] = useState(null);
  const [busy, setBusy] = useState(false);
  const choose = async target => {
    setBusy(true);
    try { const [from, to] = await Promise.all([clientsApi.person(source.id), clientsApi.person(target.id)]); setPair({ from, to }); }
    catch (error) { toast(error.message || 'Не удалось загрузить карточки', 'err'); }
    finally { setBusy(false); }
  };
  const merge = async () => {
    if (!pair || busy) return;
    setBusy(true);
    try {
      const saved = await clientsApi.mergePerson(source.id, { target: pair.to.id, version: pair.from.version, target_version: pair.to.version });
      onMerged(saved); toast('Карточки объединены', 'ok');
    } catch (error) { toast(error.message || 'Не удалось объединить карточки', 'err'); }
    finally { setBusy(false); }
  };
  return <Drawer open title="Объединение дубликатов" onClose={busy ? () => {} : onClose}
    footer={<><Button variant="secondary" disabled={busy} onClick={onClose}>Отмена</Button>{pair && <Button disabled={busy} onClick={merge}>{busy ? 'Объединение…' : 'Объединить карточки'}</Button>}</>}>
    <p>Текущая карточка: <strong>{source.name}</strong>.</p>
    {pair ? <><p>Основной станет карточка <strong>{pair.to.full_name}</strong> · {pair.to.phone || pair.to.email || 'без контактов'}.</p>
      <p>Заказы, поездки, документы и связанные записи будут перенесены в основную карточку. Её заполненные поля сохранятся, пустые будут дополнены. Текущая карточка останется в архиве, объединение попадёт в журнал действий.</p>
      <Button variant="secondary" disabled={busy} onClick={() => setPair(null)}>Выбрать другую карточку</Button></>
      : <><SearchBox value={query} onChange={setQuery} placeholder="Найдите основную карточку" />
        <div style={{ display: 'grid', gap: 8, marginTop: 12 }}>{clients.filter(item => item.id !== source.id && `${item.name} ${item.phone} ${item.email}`.toLocaleLowerCase('ru').includes(query.toLocaleLowerCase('ru'))).map(item => <Button key={item.id} variant="secondary" disabled={busy} onClick={() => choose(item)}>{item.name} · {item.phone}</Button>)}</div></>}
  </Drawer>;
}

function ClientsPage({ initialClients = [], orders = [], onClientsChange, onOpenOrder, onCreateOrder, onOpenChat, onOpenCompany, intent, onConsume }) {
  const [view, setView] = useDraftState('ClientsPage', 'view', 'list');
  const [active, setActive] = useDraftState('ClientsPage', 'active', null);
  const [q, setQ] = useState('');
  const [fStatus, setFStatus] = useState('');
  const [fType, setFType] = useState('');
  const [companies, setCompanies] = useState([]);
  const [companiesError, setCompaniesError] = useState('');
  const [companiesLoading, setCompaniesLoading] = useState(true);
  const [retry, setRetry] = useState(0);
  const [clients, setClients] = useState(initialClients);
  const [createOpen, setCreateOpen] = useDraftState('ClientsPage', 'createOpen', false);
  const { sort, setSort, onSort, apply } = useSort(null);

  useEffect(() => { setClients(initialClients); }, [initialClients]);
  useEffect(() => {
    const controller = new AbortController(); setCompaniesLoading(true); setCompaniesError('');
    companiesApi.companies({}, controller.signal).then((payload) => setCompanies(resultsOf(payload).map(toUiCompany))).catch((e) => { if (e.name !== 'AbortError') setCompaniesError(e.message || 'Не удалось загрузить юридических лиц'); }).finally(() => { if (!controller.signal.aborted) setCompaniesLoading(false); });
    return () => controller.abort();
  }, [retry]);

  useEffect(() => { if (intent && intent.type === 'create') { setCreateOpen(true); onConsume && onConsume(); } }, [intent]);
  const commitClients = (updater) => {
    const next = typeof updater === 'function' ? updater(clients) : updater;
    setClients(next); onClientsChange?.(next);
  };
  const addClient = (c) => commitClients((cur) => [c, ...cur]);
  const upsertClient = (c) => commitClients((cur) => cur.some((x) => x.id === c.id) ? cur.map((x) => x.id === c.id ? c : x) : [c, ...cur]);

  if (view === 'card' && active) return (<><Topbar title="Карточка клиента" /><div className="content">
        <SectionInfo section="clients" /><ClientCard c={active} orders={orders} clients={clients} onMerged={result => {
          commitClients(current => current.filter(item => item.id !== result.source).map(item => item.id === result.person.id ? toUiClient({ ...item, id: item.profileId, person_detail: result.person }) : item));
          setActive(null); setView('list');
        }} onBack={() => setView('list')} onOpenOrder={onOpenOrder} onCreateOrder={onCreateOrder} onOpenChat={onOpenChat} onUpdate={(u) => { upsertClient(u); setActive(u); }} />

      </div></>);

  const registry = clientRegistry(clients, companies);
  let rows = filterClientRegistry(registry, { type: fType, status: fStatus, query: q });
  rows = apply(rows, { name: (r) => r.name, orders: (r) => r.orders, spent: (r) => pUsd(r.spent), debt: (r) => pUsd(r.debt) });
  const STATS = [['Всего клиентов', registry.length], ['Активные', registry.filter((c) => c.status === 'Активный' || c.status === 'VIP').length], ['VIP', registry.filter((c) => c.status === 'VIP').length], ['С задолженностью', pUsd(sumCurrencies(registry, 'debt'))]];

  return (
    <>
      <Topbar title="Клиенты"><div className="topbar-spacer" /><Button icon="plus" onClick={() => setCreateOpen(true)}>Добавить клиента</Button></Topbar>
      <div className="content fade-in">
        <SectionInfo section="clients" />

        <RegistryWorkspace route="clients" filterState={{ q, fStatus, fType, sort }} onApplyFilters={saved => { setQ(saved.q); setFStatus(saved.fStatus); setFType(saved.fType); setSort(saved.sort); }} stats={<><div className="grid-4" style={{ marginBottom: 22 }}>{STATS.map(([l, v]) => (<div className="stat-card" key={l}><div className="s-label">{l}</div><div className="s-value">{v}</div></div>))}</div></>} toolbarItems={<>
          <SearchBox value={q} onChange={setQ} placeholder="Имя, компания, ИНН, телефон, ID…" style={{ width: 280 }} />
          <FilterChip label="Тип клиента" value={fType} onChange={setFType} options={[{ value: 'individual', label: 'Физлица' }, { value: 'legal', label: 'Юрлица' }]} />
          <FilterChip label="Статус" value={fStatus} onChange={setFStatus} options={Object.keys(CLIENT_STATUS)} />
        </>}>
        {fType !== 'individual' && companiesLoading && <p role="status">Загрузка юридических лиц…</p>}
        {fType !== 'individual' && companiesError && <div role="alert"><p>{companiesError}</p><Button variant="secondary" onClick={() => setRetry((n) => n + 1)}>Повторить загрузку</Button></div>}
        <section className="section-workspace" aria-label="Рабочая область списка"><div className="table-card">
          {rows.length ? (
            <RegistryTable selectionLabel="клиентов" className="tbl clients-registry">
              <thead><tr><th>ID</th><Th label="Клиент" col="name" sort={sort} onSort={onSort} /><th>Тип</th><th>Компания</th><th>Город</th><Th label="Заказов" col="orders" sort={sort} onSort={onSort} /><Th label="Покупки" col="spent" sort={sort} onSort={onSort} style={{ textAlign: 'right' }} /><Th label="Долг" col="debt" sort={sort} onSort={onSort} style={{ textAlign: 'right' }} /><th>Статус</th></tr></thead>
              <tbody>
                {rows.map((c) => (
                  <tr key={`${c.entityType}:${c.id}`} style={{ cursor: 'pointer' }} onClick={() => { if (c.entityType === 'legal') { onOpenCompany?.(c.id); return; } setActive(c); setView('card'); }}>
                    <td className="t-strong" title={c.id}>{shortCode(c.id, c.entityType === 'legal' ? 'CO' : 'CL')}</td>
                    <td><span className="clients-registry-person"><Avatar name={c.name} size={32} /><span>{c.name}</span></span></td>
                    <td>{c.type}</td><td className="t-muted">{c.company}</td><td>{c.city}</td><td>{c.orders}</td>
                    <td className="clients-registry-money" style={{ textAlign: 'right', fontWeight: 600 }}>{pUsd(c.spent)}</td>
                    <td className="clients-registry-money" style={{ textAlign: 'right', color: hasDebt(c.debt) ? 'var(--red)' : 'var(--muted-2)', fontWeight: 600 }}>{hasDebt(c.debt) ? pUsd(c.debt) : '—'}</td>
                    <td><Pill tone={CLIENT_STATUS[c.status]}>{c.status}</Pill></td>
                  </tr>
                ))}
              </tbody>
            </RegistryTable>
          ) : <EmptyState icon="user" title="Клиентов не найдено" />}
        </div></section>

      </RegistryWorkspace>

      </div>
      <ClientCreateModal open={createOpen} onClose={() => setCreateOpen(false)} onCreated={addClient} />
    </>
  );
}

export { ordersForClient, citizenshipCode, personPayloadFromUnified, ClientCard, ClientCreateModal, ClientsPage };
