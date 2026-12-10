import { RegistryTable } from '../../../shared/ui/RegistryTable.jsx';
import { useEffect, useState } from 'react';
import { employeesApi } from '../api.js';
import { saveEmployee } from '../model/saveEmployee.js';
import { EmployeeCreateDrawer } from '../../companies/index.js';
import { companiesApi } from '../../companies/api.js';
import { clientsApi } from '../../clients/api.js';
import { documentsApi } from '../../documents/api.js';
import { toUiOrder } from '../../orders/model.js';
import { resultsOf } from '../../../shared/api/client.js';
import { useAuth } from '../../../shared/auth/auth-context.jsx';
import { DraftScope, useDraftState } from '../../../shared/drafts/Drafts.jsx';
import { RegistryWorkspace } from '../../../shared/drafts/RegistryWorkspace.jsx';
import { Topbar } from '../../../shared/ui/Topbar.jsx';
import { Button } from '../../../shared/ui/Button.jsx';
import { Icon } from '../../../shared/icons/index.jsx';
import { SearchBox } from '../../../shared/ui/SearchBox.jsx';
import { SectionInfo } from '../../../shared/ui/SectionInfo.jsx';
import { FilterChip } from '../../../shared/ui/FilterChip.jsx';
import { Pill } from '../../../shared/ui/Pill.jsx';
import { Select } from '../../../shared/ui/Select.jsx';
import { Tabs } from '../../../shared/ui/Tabs.jsx';
import { Drawer } from '../../../shared/ui/Overlays.jsx';
import { EmptyState } from '../../../shared/ui/EmptyState.jsx';
import { countryName } from '../../../shared/lib/countries.js';

const day = value => value ? new Date(value).toLocaleDateString('ru-RU') : '—';
const statuses = [{ value: 'active', label: 'Активный' }, { value: 'inactive', label: 'Неактивный' }];
const statusLabel = value => statuses.find(item => item.value === value)?.label || value;

function CompanyPicker({ companies, title, onClose, onPick }) {
  const [q, setQ] = useState('');
  const rows = companies.filter(item => `${item.name || item.legal_name} ${item.inn || item.tax_id || ''}`.toLocaleLowerCase('ru').includes(q.toLocaleLowerCase('ru')));
  return <Drawer open title={title} onClose={onClose}><SearchBox value={q} onChange={setQ} placeholder="Компания или ИНН" />
    <div className="saved-filters-list">{rows.map(company => <Button key={company.id} variant="secondary" onClick={() => onPick(company)}>{company.name || company.legal_name}</Button>)}</div>
    {!rows.length && <EmptyState icon="building" title="Компании не найдены" />}
  </Drawer>;
}

function EmployeeEditor({ company, employee, onClose, onSaved }) {
  const [departments, setDepartments] = useState(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController(); setError('');
    companiesApi.companyDepartments(company.id, controller.signal).then(data => setDepartments(resultsOf(data)))
      .catch(err => { if (err.name !== 'AbortError') setError(err.message || 'Не удалось загрузить подразделения'); });
    return () => controller.abort();
  }, [company.id, retry]);
  if (!departments) return <Drawer open title="Сотрудник компании" onClose={onClose}>{error ? <div role="alert">{error}<Button onClick={() => setRetry(x => x + 1)}>Повторить</Button></div> : <p role="status">Загрузка подразделений…</p>}</Drawer>;
  const person = employee?.person_detail;
  const initial = employee ? {
    ...employee, personId: employee.person, personSource: person,
    name: person.full_name, phone: person.phone, phone2: person.secondary_phone, email: person.email,
    dob: person.birth_date, city: person.city, dept: employee.department,
  } : null;
  return <DraftScope name={`employees-editor/${company.id}/${employee?.id || 'new'}`}><EmployeeCreateDrawer open coName={company.name || company.legal_name} departments={departments} initial={initial} onClose={onClose}
    onCreate={async values => {
      const saved = await saveEmployee(company.id, values);
      onSaved(saved);
      return { ...saved, name: saved.person_detail.full_name };
    }} /></DraftScope>;
}

function EmployeeCard({ id, onBack, onEdit, onOpenOrder, onOpenCompany, canEdit, permissions }) {
  const [employee, setEmployee] = useState(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [tab, setTab] = useState('overview');
  const [orders, setOrders] = useState({ results: [], count: 0 });
  const [page, setPage] = useState(1);
  const [docs, setDocs] = useState([]);
  const [files, setFiles] = useState([]);
  const [loading, setLoading] = useState(false);
  const [tabError, setTabError] = useState('');
  useEffect(() => {
    const controller = new AbortController(); setError('');
    employeesApi.detail(id, controller.signal).then(setEmployee).catch(err => { if (err.name !== 'AbortError') setError(err.message || 'Не удалось загрузить сотрудника'); });
    return () => controller.abort();
  }, [id, retry]);
  useEffect(() => {
    if (!employee || tab === 'overview') return;
    const controller = new AbortController(); setLoading(true); setTabError('');
    const load = async () => {
      if (tab === 'trips') {
        if (!permissions.includes('orders.view')) { setTabError('Нет права на просмотр поездок'); return; }
        setOrders(await employeesApi.orders(id, { page, page_size: 25 }, controller.signal));
      } else {
        setDocs(resultsOf(await clientsApi.personDocuments(employee.person, controller.signal)));
        setFiles(permissions.includes('documents.view') ? resultsOf(await documentsApi.all({ person: employee.person }, controller.signal)) : []);
      }
    };
    load().catch(err => { if (err.name !== 'AbortError') setTabError(err.message || 'Не удалось загрузить данные'); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [employee, tab, page, retry]);
  const p = employee?.person_detail;
  return <><Topbar title="Карточка сотрудника" /><div className="content">
    <Button variant="secondary" icon="chevLeft" onClick={onBack}>К реестру</Button>
    {error && <div role="alert" className="card card-pad">{error}<Button onClick={() => setRetry(x => x + 1)}>Повторить</Button></div>}
    {!employee && !error && <p role="status">Загрузка сотрудника…</p>}
    {employee && <>
      <div className="card card-pad entity-record-header"><div><h2 className="card-title">{p.full_name} <Pill>{statusLabel(employee.status)}</Pill></h2><p className="hint">{employee.company_name} · {employee.position || 'Должность не указана'}</p></div>
        <div className="entity-record-actions"><Button variant="secondary" onClick={() => onOpenCompany(employee.company)}>Компания</Button>{canEdit && <Button icon="edit" onClick={() => onEdit(employee)}>Редактировать</Button>}</div>
      </div>
      <Tabs tabs={[{ key: 'overview', label: 'Данные' }, { key: 'trips', label: 'История поездок' }, { key: 'documents', label: 'Документы' }]} value={tab} onChange={setTab} />
      {tab === 'overview' && <div className="card card-pad"><dl className="service-detail-grid">
        {Object.entries({ 'Компания': employee.company_name, 'Подразделение': employee.department_name, 'Должность': employee.position, 'Табельный номер': employee.personnel_number, 'Телефон': p.phone, 'Дополнительный телефон': p.secondary_phone, 'E-mail': p.email, 'Дата рождения': p.birth_date, 'Гражданство': countryName(p.citizenship), 'Примечания': p.notes }).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value || '—'}</dd></div>)}
      </dl></div>}
      {tab !== 'overview' && (loading ? <p role="status">Загрузка…</p> : tabError ? <div role="alert">{tabError}<Button onClick={() => setRetry(x => x + 1)}>Повторить</Button></div> : tab === 'trips' ? <>
        {orders.results.length ? <div className="table-card" style={{ overflowX: 'auto' }}><table className="tbl"><thead><tr><th>Заказ</th><th>Клиент</th><th>Статус</th><th>Даты поездки</th></tr></thead><tbody>{orders.results.map(order => <tr key={order.id}><td><Button variant="ghost" onClick={() => onOpenOrder(toUiOrder(order))}>№ {order.number}</Button></td><td>{order.client_name}</td><td>{toUiOrder(order).status}</td><td>{day(order.planned_start || order.trip_starts_at)} — {day(order.planned_end || order.trip_ends_at)}</td></tr>)}</tbody></table></div> : <EmptyState icon="plane" title="Поездок пока нет" />}
        <div className="entity-record-actions"><Button variant="secondary" disabled={page === 1} onClick={() => setPage(x => x - 1)}>Назад</Button><span>{page}</span><Button variant="secondary" disabled={page * 25 >= orders.count} onClick={() => setPage(x => x + 1)}>Далее</Button></div>
      </> : <><h3>Документы сотрудника</h3>{docs.length ? <div className="card card-pad">{docs.map(doc => <p key={doc.id}>{({ foreign_passport: 'Загранпаспорт', national_passport: 'Общегражданский паспорт', id_card: 'ID-карта', visa: 'Виза', birth_certificate: 'Свидетельство о рождении' })[doc.type] || 'Документ'} · {doc.number_masked} {doc.expires_at && `· до ${doc.expires_at}`}</p>)}</div> : <EmptyState icon="docs" title="Документы не добавлены" />}
        <h3>Прикреплённые файлы</h3>{files.map(file => <div key={file.id} className="card card-pad"><a href={documentsApi.downloadUrl(file.id)} target="_blank" rel="noopener noreferrer">{file.title}</a> · v{file.current_version}</div>)}
        {!permissions.includes('documents.view') ? <p className="hint">Нет права на просмотр прикреплённых файлов.</p> : !files.length && <p className="hint">Файлы не прикреплены.</p>}
      </>)}
    </>}
  </div></>;
}

export function EmployeesPage({ companies = [], onOpenOrder, onOpenCompany }) {
  const { user } = useAuth();
  const [filters, setFilters] = useDraftState('employees', 'filters', { q: '', company: '', status: '', ordering: 'name' });
  const [data, setData] = useState({ results: [], count: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [refresh, setRefresh] = useState(0);
  const [selected, setSelected] = useState(null);
  const [picker, setPicker] = useState(null);
  const [editor, setEditor] = useState(null);
  const canEdit = user.permissions.includes('crm.change');
  const set = (key, value) => { setFilters(current => ({ ...current, [key]: value })); setPage(1); };
  useEffect(() => {
    const controller = new AbortController(); setLoading(true); setError('');
    const timer = setTimeout(() => employeesApi.list({ ...filters, page, page_size: 25 }, controller.signal).then(setData)
      .catch(err => { if (err.name !== 'AbortError') setError(err.message || 'Не удалось загрузить сотрудников'); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); }), 200);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [filters, page, refresh]);
  const edit = employee => setEditor({ company: { id: employee.company, name: employee.company_name }, employee });
  const editing = editor && <EmployeeEditor key={editor.employee?.id || editor.company.id} {...editor} onClose={() => setEditor(null)} onSaved={() => { setRefresh(x => x + 1); setSelected(null); }} />;
  if (selected) return <><EmployeeCard key={`${selected}-${refresh}`} id={selected} onBack={() => setSelected(null)} onEdit={edit} onOpenOrder={onOpenOrder} onOpenCompany={onOpenCompany} canEdit={canEdit} permissions={user.permissions} />{editing}</>;
  return <><Topbar title="Сотрудники компаний"><div className="topbar-spacer" />{canEdit && <Button icon="plus" onClick={() => setPicker('create')}>Добавить сотрудника</Button>}</Topbar>
    <div className="content"><SectionInfo section="employees" />
      <RegistryWorkspace route="employees" toolbarClassName="employees-toolbar" filterState={filters} onApplyFilters={value => { setFilters(value); setPage(1); }} toolbarItems={<>
        <button type="button" className={'chip filter-chip-trigger' + (filters.company ? ' is-active' : '')} onClick={() => setPicker('filter')}><span>{companies.find(item => item.id === filters.company)?.name || 'Компания'}</span><Icon name="chevRight" /></button>
        {!!filters.company && <Button variant="ghost" onClick={() => set('company', '')}>Все компании</Button>}
        <FilterChip label="Статус" options={statuses} value={filters.status} onChange={value => set('status', value)} />
        <Select aria-label="Сортировка сотрудников" value={filters.ordering} options={[{ value: 'name', label: 'По имени' }, { value: 'company', label: 'По компании' }, { value: 'position', label: 'По должности' }]} onChange={event => set('ordering', event.target.value)} />
        <SearchBox value={filters.q} onChange={value => set('q', value)} placeholder="ФИО, телефон, компания, должность" />
      </>}>
        {loading ? <p role="status">Загрузка сотрудников…</p> : error ? <div role="alert">{error}<Button onClick={() => setRefresh(x => x + 1)}>Повторить</Button></div> : !data.results.length ? <EmptyState icon="users" title="Сотрудники не найдены" /> : <div className="table-card" style={{ overflowX: 'auto' }}><RegistryTable selectionLabel="сотрудников" className="tbl"><thead><tr><th>Сотрудник</th><th>Компания</th><th>Должность</th><th>Контакты</th><th>Статус</th></tr></thead><tbody>{data.results.map(employee => <tr key={employee.id}><td><Button variant="ghost" onClick={() => setSelected(employee.id)}>{employee.person_detail.full_name}</Button></td><td>{employee.company_name}</td><td>{employee.position || '—'}</td><td>{employee.person_detail.phone || employee.person_detail.email || '—'}</td><td><Pill>{statusLabel(employee.status)}</Pill></td></tr>)}</tbody></RegistryTable></div>}
        <div className="entity-record-actions"><span>Всего: {data.count}</span><Button variant="secondary" disabled={loading || page === 1} onClick={() => setPage(x => x - 1)}>Назад</Button><span>{page}</span><Button variant="secondary" disabled={loading || page * 25 >= data.count} onClick={() => setPage(x => x + 1)}>Далее</Button></div>
      </RegistryWorkspace>
    </div>
    {picker && <CompanyPicker title={picker === 'create' ? 'Компания нового сотрудника' : 'Фильтр по компании'} companies={companies} onClose={() => setPicker(null)} onPick={company => { if (picker === 'create') setEditor({ company }); else set('company', company.id); setPicker(null); }} />}
    {editing}
  </>;
}
