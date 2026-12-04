import { useEffect, useRef, useState } from 'react';
import { clientsApi } from '../api.js';
import { companiesApi } from '../../companies/api.js';
import { ordersApi } from '../../orders/api.js';
import { resultsOf } from '../../../shared/api/client.js';
import { useEntityCreation } from '../../../shared/ui/EntityCreationContext.jsx';
import { Drawer } from '../../../shared/ui/Overlays.jsx';
import { Button } from '../../../shared/ui/Button.jsx';
import { Field } from '../../../shared/ui/Field.jsx';
import { Select } from '../../../shared/ui/Select.jsx';
import { SearchBox } from '../../../shared/ui/SearchBox.jsx';
import { Icon } from '../../../shared/icons/index.jsx';
import { peopleOption, uniquePeople, filterPeople, selectPeople } from '../model/people-selection.js';

const MODES = [['organization', 'Организация'], ['person', 'Физ. лицо'], ['order', 'Заказ']];
const EMPTY = [];

// Every caller receives selected people with their original records and CRM IDs.
// Closing or changing sources never mutates the caller's selection.
export function PeoplePickerDrawer({ open, onClose, onApply, title = 'Выбор командируемых', sub,
  value = EMPTY, multiple = true, minSelected = 1, maxSelected = Infinity, excludeIds = EMPTY,
  companyId, fixedCompanyId, orderId, participants, options, optionsAreParticipants = false,
  onCreate, onEdit, allowMixedSources = true, allowCreate = true, allowAnonymous = false, modes = MODES.map(([key]) => key), initialMode, confirmLabel = 'Выбрать',
}) {
  const createEntity = useEntityCreation();
  const firstMode = () => fixedCompanyId ? 'organization' : initialMode || (orderId || participants?.length ? 'order' : companyId ? 'organization' : 'person');
  const [mode, setMode] = useState(firstMode);
  const [company, setCompany] = useState(fixedCompanyId || companyId || '');
  const [order, setOrder] = useState(orderId || '');
  const [department, setDepartment] = useState('');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState([]);
  const [rows, setRows] = useState([]);
  const [companies, setCompanies] = useState([]), [orders, setOrders] = useState([]), [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(false), [indexLoading, setIndexLoading] = useState(false);
  const [error, setError] = useState(''), [indexError, setIndexError] = useState('');
  const [retry, setRetry] = useState(0), [limit, setLimit] = useState(30), [busy, setBusy] = useState(false);
  const [created, setCreated] = useState([]), [pendingCreated, setPendingCreated] = useState(null);
  const search = useRef(null);
  const max = multiple ? maxSelected : 1;
  const keyOf = row => peopleOption(row, { participant: optionsAreParticipants });
  const allowed = Array.isArray(options) ? uniquePeople(options.map(keyOf)) : null;

  useEffect(() => {
    if (!open) return;
    const existingSource = !allowMixedSources && value.map(row => row.selectionSource || row.source_context).find(Boolean);
    const nextMode = fixedCompanyId ? 'organization' : existingSource?.type || firstMode(); setMode(fixedCompanyId ? 'organization' : modes.includes(nextMode) ? nextMode : modes[0]);
    setCompany(fixedCompanyId || (existingSource?.type === 'organization' ? existingSource.id : companyId || '')); setOrder(existingSource?.type === 'order' ? existingSource.id : orderId || ''); setDepartment(''); setQuery(''); setLimit(30);
    setSelected(uniquePeople(value.map(row => row.personId !== undefined && row.source ? row : keyOf(row))));
    setError(''); setCreated([]);setPendingCreated(null);
  }, [open, fixedCompanyId]);
  useEffect(() => { if (open) search.current?.focus({ preventScroll: true }); }, [open, mode]);
  useEffect(() => {
    if (!open || mode === 'person') { setIndexLoading(false); setIndexError(''); return; }
    const controller = new AbortController(); setIndexLoading(true); setIndexError('');
    const request = mode === 'organization' ? companiesApi.companies({}, controller.signal) : ordersApi.all({}, controller.signal);
    request.then(data => { if (!controller.signal.aborted) (mode === 'organization' ? setCompanies : setOrders)(resultsOf(data)); })
      .catch(e => { if (!controller.signal.aborted) setIndexError(e.message || 'Не удалось загрузить список'); })
      .finally(() => { if (!controller.signal.aborted) setIndexLoading(false); });
    return () => controller.abort();
  }, [open, mode, retry]);
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController(); setLoading(true); setError(''); setRows([]); setDepartments([]);
    const load = async () => {
      let found = [], deps = [];
      if (mode === 'person') found = allowed || resultsOf(await clientsApi.persons({}, controller.signal)).map(row => peopleOption(row));
      else if (mode === 'organization' && company) {
        const [employees, list] = await Promise.all([companiesApi.companyEmployees(company, controller.signal), companiesApi.companyDepartments(company, controller.signal)]);
        deps = resultsOf(list); found = resultsOf(employees).filter(row => row.status !== 'removed').map(row => peopleOption(row));
      } else if (mode === 'order') {
        const data = (!order || order === orderId) && Array.isArray(participants) ? participants : order ? resultsOf(await ordersApi.participants(order, controller.signal)) : EMPTY;
        found = data.filter(row => row.status !== 'removed').map(row => peopleOption(row, { participant: true }));
      }
      if (allowed && mode !== 'person') found = found.flatMap(row => {
        const existing = allowed.find(item => item.id === row.id);
        return existing ? [{ ...row, source: existing.source }] : [];
      });
      if (!controller.signal.aborted) { setRows(uniquePeople(found).map(row => ({ ...row, selectionSource: { type: mode, ...(mode === 'organization' ? { id: company, label: companies.find(item => String(item.id) === String(company))?.short_name || companies.find(item => String(item.id) === String(company))?.legal_name || 'Организация', department_id: row.departmentId || null, policy_id: deps.find(dep => String(dep.id) === row.departmentId)?.travel_policy || null } : mode === 'order' ? { id: order || orderId, label: orders.find(item => String(item.id) === String(order || orderId))?.number || 'Участники заказа' } : {}) } }))); setDepartments(deps); }
    };
    load().catch(e => { if (!controller.signal.aborted) setError(e.message || 'Не удалось загрузить людей'); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [open, mode, company, order, orderId, participants, options, retry]);

  const sourceRows = uniquePeople([...rows, ...(mode === 'person' ? created : [])]);
  const filtered = filterPeople(sourceRows, query, mode === 'organization' ? department : '');
  const sourceOf = row => row.selectionSource || row.source_context || row.source?.source_context;
  const selectedSource = selected.map(sourceOf).find(Boolean);
  const sourceLocked = !allowMixedSources && selected.length > 0 && selectedSource;
  const outsideCompany = row => Boolean(fixedCompanyId && !loading && !error && !rows.some(member => member.id === row.id));
  const blocked = row => excludeIds.includes(row.id) || (!allowAnonymous && !row.personId) || outsideCompany(row);
  const outsideCount = selected.filter(outsideCompany).length;
  const current = selected.filter(row => !blocked(row)).map(row => fixedCompanyId ? rows.find(member => member.id === row.id) || row : row);
  const eligible = filtered.filter(row => !blocked(row));
  const all = eligible.length > 0 && eligible.every(row => current.some(item => item.id === row.id));
  const toggle = row => {
    if (busy || blocked(row)) return;
    setSelected(old => multiple ? selectPeople(old.filter(item => !blocked(item)), [row], { max, deselect: old.some(item => item.id === row.id) }) : [row]);
  };
  const submit = async () => {
    if (busy || loading || indexLoading || Boolean(fixedCompanyId && (error || indexError)) || current.length < minSelected || current.length > max) return;
    setBusy(true); setError('');
    try { const result = await onApply(current); if (result !== false) onClose(); }
    catch (e) { setError(e.message || 'Не удалось применить выбор. Уже выполненные действия не нужно повторять.'); }
    finally { setBusy(false); }
  };
  const attachCreated = async (row, context) => {
    setBusy(true); setError('');
    try {
      let next = row;
      if (context.type === 'organization') {
        const employees = resultsOf(await companiesApi.companyEmployees(context.id));
        let employee = employees.find(item => String(item.person) === row.personId && item.status !== 'removed');
        if (!employee) employee = await companiesApi.createCompanyEmployee(context.id, { person: row.personId, department: context.department_id || null, status: 'active' });
        next = { ...row, departmentId: String(employee.department || ''), selectionSource: context };
      } else if (context.type === 'order') {
        const members = resultsOf(await ordersApi.participants(context.id));
        const member = members.find(item => String(item.person) === row.personId && item.status !== 'removed') || await ordersApi.addParticipant(context.id, { person: row.personId, role: 'passenger' });
        next = { ...row, participantId: member.id, selectionSource: context };
      } else next = { ...row, selectionSource: { type: 'person' } };
      setRows(old => uniquePeople([...old, next]));
      if (context.type === 'person') { setCreated(old => uniquePeople([...old, next]));setMode('person'); }
      setSelected(old => multiple ? selectPeople(old, [next], { max, excluded: excludeIds }) : [next]);
      setPendingCreated(null);setQuery('');
    } catch(e) { setPendingCreated({row,context});setError(`Карточка создана, но добавить её в выбранный источник не удалось: ${e.message || 'повторите попытку'}. Повтор не создаст дубликат человека.`); }
    finally { setBusy(false); }
  };
  const add = () => {
    if (onCreate) { onCreate(); return; }
    const context = (fixedCompanyId || !allowMixedSources) && mode === 'organization' && company ? { type:'organization',id:company,department_id:department || null,label:companies.find(row=>String(row.id)===String(company))?.legal_name || 'Организация' }
      : !allowMixedSources && mode === 'order' && (order || orderId) ? { type:'order',id:order || orderId,label:orders.find(row=>String(row.id)===String(order || orderId))?.number || 'Участники заказа' } : { type:'person' };
    createEntity?.('person', record => attachCreated(peopleOption(record.person_detail || record.source || record), context));
  };
  const changeMode = next => { setMode(next); setDepartment(''); setQuery(''); setLimit(30); };
  return <Drawer open={open} title={title} sub={sub} width="min(760px,100vw)" className="people-picker-drawer" showDraftNotice={false} onClose={() => { if (!busy) onClose(); }}
    footer={<><span className="people-picker-total">Выбрано: {current.length}{Number.isFinite(max) ? ` из ${max}` : ''}</span><Button variant="secondary" disabled={busy} onClick={onClose}>Отмена</Button><Button disabled={busy || loading || indexLoading || Boolean(fixedCompanyId && (error || indexError)) || current.length < minSelected || current.length > max} onClick={submit}>{busy ? 'Применяем…' : `${confirmLabel}${multiple ? ` · ${current.length}` : ''}`}</Button></>}>
    <div className="people-picker-controls">
      {fixedCompanyId && <p className="people-picker-hint">КП предназначено компании: доступны только её сотрудники. Можно выбирать людей из разных подразделений или добавить нового сотрудника.</p>}
      {outsideCount > 0 && <p className="people-picker-error" role="alert">В прежнем составе есть люди вне выбранной компании: {outsideCount}. При применении выбора они будут исключены; «Отмена» сохраняет прежний состав.</p>}
      {!fixedCompanyId && !allowMixedSources && <p className="people-picker-hint">Состав из разных организаций и заказов пока не согласован. Для смены источника сначала снимите выбор всех людей. Между отделами одной организации отметки сохраняются.</p>}
      {!fixedCompanyId && modes.length > 1 && <div className="seg-toggle people-picker-modes" role="tablist" aria-label="Источник пассажиров">{MODES.filter(([key]) => modes.includes(key)).map(([key,label]) => <button type="button" role="tab" aria-selected={mode === key} key={key} className={`seg-btn${mode === key ? ' active' : ''}`} disabled={busy || Boolean(sourceLocked && selectedSource.type !== key)} onClick={() => changeMode(key)}>{label}</button>)}</div>}
      {mode === 'organization' && <><Field label="Организация"><Select aria-label="Организация" disabled={Boolean(fixedCompanyId) || indexLoading || busy || Boolean(sourceLocked)} value={company} options={[{value:'',label:'Выберите организацию'},...companies.map(row => ({value:row.id,label:row.short_name || row.legal_name || row.name}))]} onChange={e => {setCompany(e.target.value);setDepartment('');setLimit(30);}} /></Field><Field label="Подразделение / отдел"><Select aria-label="Подразделение / отдел" disabled={!company || loading || busy} value={department} options={[{value:'',label:'Все подразделения'},...departments.map(row=>({value:String(row.id),label:row.name}))]} onChange={e=>{setDepartment(e.target.value);setLimit(30);}} /></Field></>}
      {mode === 'order' && <Field label="Заказ"><Select aria-label="Заказ" disabled={indexLoading || busy || Boolean(sourceLocked)} value={order} options={[{value:'',label:participants?.length?'Участники текущего заказа':'Выберите заказ'},...orders.map(row=>({value:row.id,label:[row.number || row.no,row.client_name || row.client].filter(Boolean).join(' · ')}))]} onChange={e=>{setOrder(e.target.value);setLimit(30);}} /></Field>}
      <div className="people-picker-search"><SearchBox inputRef={search} value={query} onChange={next=>{setQuery(next);setLimit(30);}} placeholder="Поиск по ФИО, телефону или e-mail" />{allowCreate && (onCreate || createEntity) && <Button variant="secondary" icon="plus" aria-label="Добавить человека" title="Добавить человека" disabled={busy || loading || indexLoading || (multiple && current.length >= max)} onClick={add} />}</div>
    </div>
    {pendingCreated && <Button variant="secondary" disabled={busy} onClick={()=>attachCreated(pendingCreated.row,pendingCreated.context)}>Повторить добавление созданного человека</Button>}
    {(error || indexError) && <div className="people-picker-error" role="alert"><p>{error || indexError}</p><Button variant="secondary" size="sm" onClick={()=>setRetry(n=>n+1)} disabled={busy}>Повторить загрузку</Button></div>}
    {(loading || indexLoading) && <p role="status">Загружаем список…</p>}
    <div className="people-picker-list-head">{multiple && <label><input type="checkbox" checked={all} disabled={busy || !eligible.length} onChange={()=>setSelected(old=>selectPeople(old.filter(item=>!blocked(item)),eligible,{max,deselect:all}))} />Выбрать всех найденных</label>}<span>Найдено: {filtered.length}</span></div>
    {multiple && Number.isFinite(max) && current.length >= max && <p className="people-picker-hint">Достигнут лимит: {max}. Снимите выбор, чтобы добавить другого человека.</p>}
    <div className="people-picker-list" aria-busy={loading}>
      {!loading && filtered.slice(0,limit).map(row=>{const on=current.some(item=>item.id===row.id);const disabled=busy || blocked(row) || (multiple && !on && current.length>=max);return <div className={`people-picker-row${on?' selected':''}`} key={row.id}><label><input type={multiple?'checkbox':'radio'} name="people-picker-selection" checked={on} disabled={disabled} onChange={()=>toggle(row)} /><span className="people-picker-symbol"><Icon name="user" /></span><span className="people-picker-person"><strong>{row.name}</strong><small>{[row.departmentName || departments.find(dep=>String(dep.id)===row.departmentId)?.name,row.position,row.birthDate ? `Дата рождения: ${String(row.birthDate).replace(/^(\d{4})-(\d{2})-(\d{2})$/, '$3.$2.$1')}` : '',row.email || row.phone].filter(Boolean).join(' · ') || 'Дополнительные данные не указаны'}</small>{blocked(row) && <small>{excludeIds.includes(row.id)?'Уже добавлен':'Нет связанной карточки физлица'}</small>}</span></label>{onEdit&&<Button variant="ghost" size="sm" icon="edit" aria-label={`Изменить данные ${row.name}`} disabled={busy} onClick={()=>onEdit(row)} />}</div>;})}
    </div>
    {!loading&&!indexLoading&&!filtered.length&&<p className="people-picker-empty">{mode==='organization'&&!company?'Выберите организацию.':mode==='order'&&!order&&!participants?.length?'Выберите заказ.':fixedCompanyId?'Сотрудники не найдены. Измените поиск или добавьте сотрудника.':'Ничего не найдено. Измените поиск или источник.'}</p>}
    {limit < filtered.length && <Button variant="secondary" onClick={()=>setLimit(n=>n+30)}>Показать ещё · {Math.min(30,filtered.length-limit)}</Button>}
    {current.length>0 && <Button variant="ghost" size="sm" disabled={busy} onClick={()=>setSelected([])}>Снять весь выбор</Button>}
    {current.length>0&&<details className="people-picker-selected"><summary>Выбранные люди · {current.length}</summary>{current.map(row=><div key={row.id}><span>{row.name}</span><Button variant="ghost" size="sm" icon="x" aria-label={`Убрать ${row.name}`} disabled={busy} onClick={()=>setSelected(old=>old.filter(item=>item.id!==row.id))} /></div>)}</details>}
    <p className="people-picker-hint">{fixedCompanyId ? 'Выбор сохраняется при переключении подразделений и поиске.' : 'Выбор сохраняется при переключении источников и поиске.'} «Отмена» не применяет изменения.</p>
  </Drawer>;
}
