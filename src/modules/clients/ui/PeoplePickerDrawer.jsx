import { useEffect, useRef, useState } from 'react';
import { clientsApi } from '../api.js';
import { companiesApi } from '../../companies/api.js';
import { ordersApi } from '../../orders/api.js';
import { resultsOf } from '../../../shared/api/client.js';
import { useEntityCreation } from '../../../shared/ui/EntityCreationContext.jsx';
import { Drawer, ConfirmDialog } from '../../../shared/ui/Overlays.jsx';
import { Button } from '../../../shared/ui/Button.jsx';
import { Field } from '../../../shared/ui/Field.jsx';
import { Combobox } from '../../../shared/ui/Combobox.jsx';
import { travelPolicyApi } from '../../companies/api.js';
import { departmentIds, departmentOptions, companySearchText, orderSearchText, latinKey, refreshPickedPerson, policyForPerson } from '../model/people-picker-context.js';
import { Select } from '../../../shared/ui/Select.jsx';
import { SearchBox } from '../../../shared/ui/SearchBox.jsx';
import { Icon } from '../../../shared/icons/index.jsx';
import { peopleOption, uniquePeople, filterPeople, selectPeople } from '../model/people-selection.js';

const MODES = [['organization', 'Юридическое лицо'], ['person', 'Физ. лицо'], ['order', 'Заказ']];
const EMPTY = [];

// Every caller receives selected people with their original records and CRM IDs.
// Closing or changing sources never mutates the caller's selection.
export function PeoplePickerDrawer({ open, onClose, onApply, title = 'Выбор командируемых', sub,
  value = EMPTY, multiple = true, minSelected = 1, maxSelected = Infinity, excludeIds = EMPTY,
  companyId, fixedCompanyId, orderId, participants, options, optionsAreParticipants = false,
  onCreate, onEdit, allowMixedSources = true, allowCreate = true, allowAnonymous = false, modes = MODES.map(([key]) => key), initialMode, confirmLabel = 'Применить',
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
  const [closeConfirm,setCloseConfirm]=useState(false);
  const [onlySelected, setOnlySelected] = useState(false);
  const [policies, setPolicies] = useState([]), [policyError, setPolicyError] = useState('');
  const [documentMatches,setDocumentMatches]=useState([]);
  const [recentIds,setRecentIds]=useState([]);
  const [companyQuery, setCompanyQuery] = useState('');
  const max = multiple ? maxSelected : 1;
  const keyOf = row => peopleOption(row, { participant: optionsAreParticipants });
  const allowed = Array.isArray(options) ? uniquePeople(options.map(keyOf)) : null;

  useEffect(() => {
    if (!open) return;
    const existingSource = !allowMixedSources && value.map(row => row.selectionSource || row.source_context).find(Boolean);
    const nextMode = fixedCompanyId ? 'organization' : existingSource?.type || firstMode(); setMode(fixedCompanyId ? 'organization' : modes.includes(nextMode) ? nextMode : modes[0]);
    setCompany(fixedCompanyId || (existingSource?.type === 'organization' ? existingSource.id : companyId || '')); setOrder(existingSource?.type === 'order' ? existingSource.id : orderId || ''); setDepartment(''); setQuery(''); setLimit(30);
    setSelected(uniquePeople(value.map(row => row.personId !== undefined && row.source ? row : keyOf(row))));
    setError(''); setCreated([]);setPendingCreated(null);setOnlySelected(false);
    try{setRecentIds(JSON.parse(sessionStorage.getItem('psc.people-picker.recent') || '[]'));}catch{setRecentIds([]);}
  }, [open, fixedCompanyId]);
  useEffect(() => { if (open) search.current?.focus({ preventScroll: true }); }, [open, mode]);
  useEffect(() => {
    if (!open || mode === 'person') { setIndexLoading(false); setIndexError(''); return; }
    const controller = new AbortController(); setIndexLoading(true); setIndexError('');
    const request = mode === 'organization' ? companiesApi.companies({}, controller.signal) : ordersApi.all({people_picker:1}, controller.signal);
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
      if (!controller.signal.aborted) { setRows(uniquePeople(found).map(row => ({ ...row, selectionSource: { type: mode, ...(mode === 'organization' ? { id: company, label: companies.find(item => String(item.id) === String(company))?.short_name || companies.find(item => String(item.id) === String(company))?.legal_name || 'Организация', department_id: row.departmentId || null, policy_id: row.policyContext?.id || deps.find(dep => String(dep.id) === row.departmentId)?.travel_policy || null } : mode === 'order' ? { id: order || orderId, label: orders.find(item => String(item.id) === String(order || orderId))?.number || 'Участники заказа' } : {}) } }))); setDepartments(deps); }
    };
    load().catch(e => { if (!controller.signal.aborted) setError(e.message || 'Не удалось загрузить людей'); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [open, mode, company, order, orderId, participants, options, retry]);

  useEffect(() => {
    setPolicies([]);setPolicyError('');
    if (!open || mode !== 'organization' || !company) return;
    const controller = new AbortController();
    travelPolicyApi.list(company, controller.signal).then(data => {if(!controller.signal.aborted)setPolicies(resultsOf(data));})
      .catch(e=>{if(!controller.signal.aborted)setPolicyError(e.message || 'Не удалось загрузить тревел-политику');});
    return ()=>controller.abort();
  },[open,mode,company,retry]);
  useEffect(()=>{
    setDocumentMatches([]);
    if(!open || mode!=='person' || allowed || !/\d{4}/.test(query.replace(/\s/g,'')))return;
    const controller=new AbortController();
    const timer=setTimeout(()=>clientsApi.persons({q:query},controller.signal).then(data=>{if(!controller.signal.aborted)setDocumentMatches(resultsOf(data).map(row=>peopleOption(row)));}).catch(()=>{}),300);
    return()=>{clearTimeout(timer);controller.abort();};
  },[open,mode,query,Boolean(allowed)]);
  const sourceRows = uniquePeople([...rows, ...(mode === 'person' ? created : [])]);
  const departmentScope = departmentIds(departments, department);
  const matching = uniquePeople([...filterPeople(sourceRows.filter(row=>mode !== 'organization' || !department || departmentScope.has(row.departmentId)), query),...documentMatches]);
  const filtered = onlySelected ? selected : !query && mode==='person' ? [...matching].sort((a,b)=>(recentIds.includes(b.id)?1:0)-(recentIds.includes(a.id)?1:0)) : matching;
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
    try { const result = await onApply(current); if (result !== false) {try{sessionStorage.setItem('psc.people-picker.recent',JSON.stringify([...new Set([...current.map(row=>row.id),...recentIds])].slice(0,12)));}catch{}onClose();} }
    catch (e) { setError(e.message || 'Не удалось применить выбор. Уже выполненные действия не нужно повторять.'); }
    finally { setBusy(false); }
  };
  const attachCreated = async (row, context, employment={}) => {
    setBusy(true); setError('');
    try {
      let next = row;
      if (context.type === 'organization') {
        const employees = resultsOf(await companiesApi.companyEmployees(context.id));
        let employee = employees.find(item => String(item.person) === row.personId && item.status !== 'removed');
        if (!employee) employee = await companiesApi.createCompanyEmployee(context.id, { person: row.personId, department: employment.department_id || context.department_id || null, ...(employment.position?{position:employment.position}:{}), ...(employment.personnel_number?{personnel_number:employment.personnel_number}:{}), ...(employment.category?{category:employment.category}:{}), status: 'active' });
        next = { ...row, source:employee,category:employee.category || employment.category || '',policyContext:employee.policy_context || null,position:employee.position || employment.position || '',personnelNumber:employee.personnel_number || employment.personnel_number || '',departmentId: String(employee.department || ''), selectionSource: {...context,department_id:employee.department || null,policy_id:employee.policy_context?.id || null} };
      } else if (context.type === 'order') {
        const members = resultsOf(await ordersApi.participants(context.id));
        const member = members.find(item => String(item.person) === row.personId && item.status !== 'removed') || await ordersApi.addParticipant(context.id, { person: row.personId, role: 'passenger' });
        next = { ...row, participantId: member.id, selectionSource: context };
      } else next = { ...row, selectionSource: { type: 'person' } };
      setRows(old => uniquePeople([...old, next]));
      if (context.type === 'person') { setCreated(old => uniquePeople([...old, next]));setMode('person'); }
      setSelected(old => multiple ? selectPeople(old, [next], { max, excluded: excludeIds }) : [next]);
      setPendingCreated(null);setQuery('');
    } catch(e) { setPendingCreated({row,context,employment});setError(`Карточка создана, но добавить её в выбранный источник не удалось: ${e.message || 'повторите попытку'}. Повтор не создаст дубликат человека.`); }
    finally { setBusy(false); }
  };
  const add = () => {
    if (onCreate) { onCreate(); return; }
    const context = mode === 'organization' && company ? { type:'organization',id:company,department_id:department || null,label:companies.find(row=>String(row.id)===String(company))?.legal_name || 'Организация' }
      : !allowMixedSources && mode === 'order' && (order || orderId) ? { type:'order',id:order || orderId,label:orders.find(row=>String(row.id)===String(order || orderId))?.number || 'Участники заказа' } : { type:'person' };
    const names=query.trim().split(/\s+/);
    createEntity?.('person', record => attachCreated(peopleOption(record.person_detail || record.source || record), context,record.peopleEmployment), {width:'min(600px,100vw)',employmentContext:context.type==='organization'?{...context,departments}:undefined,defaults:{kind:'person',lastName:names[0] || '',firstName:names[1] || '',middleName:names.slice(2).join(' ')}});
  };
  const edit = row => {
    if(onEdit){onEdit(row);return;}
    if(!row.personId)return;
    createEntity?.('person', person=>{
      setRows(old=>old.map(item=>item.id===row.id?refreshPickedPerson(item,person):item));
      setCreated(old=>old.map(item=>item.id===row.id?refreshPickedPerson(item,person):item));
      setSelected(old=>old.map(item=>item.id===row.id?refreshPickedPerson(item,person):item));
    },{personId:row.personId,width:'min(600px,100vw)',employmentContext:mode==='organization'?{id:row.source?.id,company_id:company,label:companies.find(item=>String(item.id)===String(company))?.legal_name,department_id:row.departmentId,position:row.position,personnel_number:row.personnelNumber,category:row.category,departments}:undefined});
  };
  const chooseCompany = record => {
    const next={...record,id:record.serverId || record.id,legal_name:record.legal_name || record.fullName || record.name,short_name:record.short_name || record.shortName,tax_id:record.tax_id || record.inn};
    setCompanies(old=>[next,...old.filter(item=>String(item.id)!==String(next.id))]);
    setCompany(String(next.id));setDepartment('');setQuery('');setOnlySelected(false);
  };
  const addCompany = () => createEntity?.('company',chooseCompany,{width:'min(600px,100vw)',defaults:/^\d+$/.test(companyQuery)?{inn:companyQuery}:{full:companyQuery}});
  const companyOptions=companies.map(row=>({value:String(row.id),label:[row.short_name || row.legal_name || row.name,row.tax_id || row.inn].filter(Boolean).join(' · '),keywords:companySearchText(row)+' '+latinKey(companySearchText(row))}));
  const selectedPolicies=current.map(row=>({row,resolved:policyForPerson(row,departments,policies)}));
  const changeMode = next => { setOnlySelected(false);setMode(next); setDepartment(''); setQuery(''); setLimit(30); };
  return <Drawer open={open} title={title} sub={sub} width="min(760px,100vw)" className="people-picker-drawer" showDraftNotice={false} onClose={() => { if(busy)return;const initialIds=value.map(row=>row.personId || row.person_id || keyOf(row).id).sort().join(',');if(current.map(row=>row.id).sort().join(',')!==initialIds)setCloseConfirm(true);else onClose(); }}
    footer={<><span className="people-picker-total">Выбрано: {current.length}{Number.isFinite(max) ? ` из ${max}` : ''}</span><Button variant="ghost" size="sm" disabled={busy || !current.length} onClick={()=>{setOnlySelected(true);setLimit(30);}}>Посмотреть</Button><Button variant="ghost" size="sm" disabled={busy || !current.length} onClick={()=>setSelected([])}>Очистить</Button><Button variant="secondary" disabled={busy} onClick={onClose}>Отмена</Button><Button disabled={busy || loading || indexLoading || Boolean(fixedCompanyId && (error || indexError)) || current.length < minSelected || current.length > max} onClick={submit}>{busy ? 'Применяем…' : `${confirmLabel}${multiple ? ` · ${current.length}` : ''}`}</Button></>}>
    <ConfirmDialog open={closeConfirm} title="Закрыть выбор пассажиров?" message="Новый состав ещё не применён. Текущий заказ или КП останется открыт с прежним составом." confirmLabel="Закрыть без применения" confirmVariant="secondary" onConfirm={()=>{setCloseConfirm(false);onClose();}} onCancel={()=>setCloseConfirm(false)} />
    <div className="people-picker-controls">
      {fixedCompanyId && <p className="people-picker-hint">КП предназначено компании: доступны только её сотрудники. Можно выбирать людей из разных подразделений или добавить нового сотрудника.</p>}
      {outsideCount > 0 && <p className="people-picker-error" role="alert">В прежнем составе есть люди вне выбранной компании: {outsideCount}. При применении выбора они будут исключены; «Отмена» сохраняет прежний состав.</p>}
      {!fixedCompanyId && !allowMixedSources && <p className="people-picker-hint">Состав из разных организаций и заказов пока не согласован. Для смены источника сначала снимите выбор всех людей. Между отделами одной организации отметки сохраняются.</p>}
      {!fixedCompanyId && modes.length > 1 && <div className="seg-toggle people-picker-modes" role="tablist" aria-label="Источник пассажиров">{MODES.filter(([key]) => modes.includes(key)).map(([key,label]) => <button type="button" role="tab" aria-selected={mode === key} key={key} className={`seg-btn${mode === key ? ' active' : ''}`} disabled={busy || Boolean(sourceLocked && selectedSource.type !== key)} onClick={() => changeMode(key)}>{label}</button>)}</div>}
      {mode === 'organization' && <><Field label="Организация"><div className="people-picker-source"><Combobox recentKey="psc.people-picker.companies" aria-label="Организация" disabled={Boolean(fixedCompanyId) || indexLoading || busy || Boolean(sourceLocked)} value={String(company)} options={companyOptions} placeholder="Название, ИНН, КПП или ОГРН" searchPlaceholder="Название, ИНН, КПП или ОГРН" onQueryChange={setCompanyQuery} onChange={next=>{setCompanyQuery('');setCompany(next);setDepartment('');setLimit(30);}} />{allowCreate && createEntity && !fixedCompanyId && <Button variant="secondary" icon="plus" aria-label="Добавить организацию" disabled={busy || Boolean(sourceLocked)} onClick={addCompany} />}{createEntity&&company&&<Button variant="ghost" icon="edit" aria-label="Изменить организацию" disabled={busy} onClick={()=>{const item=companies.find(row=>String(row.id)===String(company));if(item)createEntity('company',chooseCompany,{width:'min(600px,100vw)',company:{...item,name:item.legal_name,fullName:item.legal_name,shortName:item.short_name,inn:item.tax_id,addr:item.legal_address,dir:item.director,bank:item.bank_name,vat:item.vat_mode}});}} />}</div></Field><Field label="Подразделение / отдел"><Combobox aria-label="Подразделение / отдел" disabled={!company || loading || busy} value={department} options={[{value:'',label:'Все подразделения'},...departmentOptions(departments,sourceRows)]} onChange={next=>{setDepartment(next);setLimit(30);}} /></Field></>}
      {mode === 'order' && <><Field label="Заказ"><Combobox recentKey="psc.people-picker.orders" aria-label="Заказ" disabled={indexLoading || busy || Boolean(sourceLocked)} value={String(order)} options={[{value:'',label:participants?.length?'Участники текущего заказа':'Выберите заказ'},...orders.map(row=>({value:String(row.id),label:[row.number || row.no,row.client_name || row.client,row.passenger_picker?.route || row.route,row.passenger_picker?.starts_at?.slice(0,10) || row.travel_start,row.passenger_picker?.ends_at?.slice(0,10),row.status_display,row.passenger_picker ? `${row.passenger_picker.people_count} пасс.` : ''].filter(Boolean).join(' · '),keywords:orderSearchText(row)+' '+latinKey(orderSearchText(row))}))]} searchPlaceholder="Номер, клиент, маршрут, дата или PNR" onChange={next=>{setOrder(next);setLimit(30);}} /></Field><p className="people-picker-hint">Выбираем пассажиров из заказа. Новая услуга не привязывается к этому заказу автоматически.</p></>}
      <div className="people-picker-search"><SearchBox inputRef={search} value={query} onChange={next=>{setQuery(next);setLimit(30);}} placeholder="ФИО, латиница, табельный номер, телефон…" /><Button variant="ghost" size="sm" disabled={!query} aria-label="Очистить поиск пассажиров" onClick={()=>{setQuery('');search.current?.focus();}}>Сбросить</Button>{allowCreate && (onCreate || createEntity) && <Button variant="secondary" icon="plus" aria-label="Добавить человека" title="Добавить человека" disabled={busy || loading || indexLoading || (multiple && current.length >= max)} onClick={add} />}</div>
    </div>
    {pendingCreated && <Button variant="secondary" disabled={busy} onClick={()=>attachCreated(pendingCreated.row,pendingCreated.context,pendingCreated.employment)}>Повторить добавление созданного человека</Button>}
    {(error || indexError) && <div className="people-picker-error" role="alert"><p>{error || indexError}</p><Button variant="secondary" size="sm" onClick={()=>setRetry(n=>n+1)} disabled={busy}>Повторить загрузку</Button></div>}
    {(loading || indexLoading) && <p role="status">Загружаем список…</p>}
    {mode==='organization'&&companies.find(item=>String(item.id)===String(company))?.contacts?.length>0&&<details className="people-picker-policy"><summary>Контактные лица организации</summary>{companies.find(item=>String(item.id)===String(company)).contacts.map(person=><p key={person.person_id}>{person.name} · {person.role || 'Контакт'}{person.is_primary?' · основной':''}</p>)}<p>Контактные лица не добавляются в состав пассажиров автоматически.</p></details>}
    {mode==='organization'&&company&&<details className="people-picker-policy"><summary>Тревел-политика · {policyError?'не загружена':policies.length?'условия компании':'не настроена'}</summary>{policyError?<p role="alert">{policyError}</p>:!policies.length?<p>Обязательные ограничения не настроены. Пожелания пассажира не являются ограничениями компании.</p>:<>{selectedPolicies.length ? selectedPolicies.map(({row,resolved})=><p key={row.id}><strong>{row.name}</strong> — {resolved?`${resolved.policy.name} · ${resolved.source}`:'Действующая политика не настроена'}{resolved&&<small className="people-policy-limits">{[resolved.policy.allowed_avia_cabins?.length?`Авиа: ${resolved.policy.allowed_avia_cabins.join(', ')}`:'',...Object.entries(resolved.policy.price_limits || {}).filter(([,limit])=>limit?.amount!=null).map(([kind,limit])=>`${({avia:'Авиа',hotel:'Отель / ночь',rail:'ЖД',transfer:'Трансфер'})[kind] || kind}: ${limit.amount} ${limit.currency}`)].filter(Boolean).join(' · ')}</small>}</p>) : <p>Выберите сотрудников, чтобы увидеть действующую политику каждого.</p>}<p>Условия и лимиты проверяются при подборе конкретной услуги; наличие политики не означает согласование.</p></>}</details>}
    {multiple&&<button type="button" className={`people-picker-view${onlySelected?' active':''}`} aria-pressed={onlySelected} onClick={()=>{setOnlySelected(next=>!next);setLimit(30);}}>{onlySelected?'Показать все источники':`Только выбранные · ${current.length}`}</button>}
    <div className="people-picker-list-head">{multiple && <label><input type="checkbox" checked={all} disabled={busy || !eligible.length} onChange={()=>setSelected(old=>selectPeople(old.filter(item=>!blocked(item)),eligible,{max,deselect:all}))} />{onlySelected?'Снять / выбрать итоговый состав':query?'Выбрать всех найденных':mode==='organization'?department?'Выбрать подразделение и вложенные отделы':'Выбрать всю организацию':mode==='order'?'Выбрать всех пассажиров заказа':'Выбрать всех найденных'}</label>}<span>Найдено: {filtered.length}</span></div>
    {multiple && Number.isFinite(max) && current.length >= max && <p className="people-picker-hint">Достигнут лимит: {max}. Снимите выбор, чтобы добавить другого человека.</p>}
    <div className="people-picker-list" aria-busy={loading} onKeyDown={event=>{if(!['ArrowDown','ArrowUp','Home','End'].includes(event.key))return;const controls=[...event.currentTarget.querySelectorAll('label input:not(:disabled)')];const index=controls.indexOf(document.activeElement);if(index<0 || !controls.length)return;event.preventDefault();controls[event.key==='Home'?0:event.key==='End'?controls.length-1:(index+(event.key==='ArrowDown'?1:-1)+controls.length)%controls.length]?.focus({preventScroll:false});}}>
      {!loading && filtered.slice(0,limit).map(row=>{const on=current.some(item=>item.id===row.id);const disabled=busy || blocked(row) || (multiple && !on && current.length>=max);return <div className={`people-picker-row${on?' selected':''}`} key={row.id}><label><input type={multiple?'checkbox':'radio'} name="people-picker-selection" checked={on} disabled={disabled} onChange={()=>toggle(row)} /><span className="people-picker-symbol"><Icon name="user" /></span><span className="people-picker-person"><strong>{row.name}{!query&&mode==='person'&&recentIds.includes(row.id)&&<span className="people-picker-recent" title="Недавно выбирали"> · недавний</span>}</strong><small>{[row.departmentName || departments.find(dep=>String(dep.id)===row.departmentId)?.name,row.position,row.birthDate ? `Дата рождения: ${String(row.birthDate).replace(/^(\d{4})-(\d{2})-(\d{2})$/, '$3.$2.$1')}` : '',].filter(Boolean).join(' · ') || 'Дополнительные данные не указаны'}</small><small className="people-picker-indicators">{row.person?.document_summary ? `Документы: ${row.person.document_summary.valid} действуют${row.person.document_summary.expired?` · ${row.person.document_summary.expired} просрочены`:''}`:'Документы: проверьте в карточке'}{row.person?.loyalty_count>0?` · Бонусные программы: ${row.person.loyalty_count}`:''}{row.policyContext?.source==='Индивидуальные условия'?' · Индивидуальная политика':''}</small>{blocked(row) && <small>{excludeIds.includes(row.id)?'Уже добавлен':'Нет связанной карточки физлица'}</small>}</span></label>{(onEdit || createEntity)&&row.personId&&<Button variant="ghost" size="sm" icon="edit" aria-label={`Изменить данные ${row.name}`} disabled={busy} onClick={()=>edit(row)} />}</div>;})}
    </div>
    {!loading&&!indexLoading&&!filtered.length&&<p className="people-picker-empty">{mode==='organization'&&!company?'Выберите организацию.':mode==='order'&&!order&&!participants?.length?'Выберите заказ.':fixedCompanyId?'Сотрудники не найдены. Измените поиск или добавьте сотрудника.':'Ничего не найдено. Измените поиск или источник.'}</p>}
    {limit < filtered.length && <Button variant="secondary" onClick={()=>setLimit(n=>n+30)}>Показать ещё · {Math.min(30,filtered.length-limit)}</Button>}
    {current.length>0 && <Button variant="ghost" size="sm" disabled={busy} onClick={()=>setSelected([])}>Снять весь выбор</Button>}
    {current.length>0&&current.length<=5&&<div className="people-picker-chips">{current.map(row=><span key={row.id}>{row.name}<button type="button" aria-label={`Убрать ${row.name}`} disabled={busy} onClick={()=>setSelected(old=>old.filter(item=>item.id!==row.id))}><Icon name="x" /></button></span>)}</div>}
    <p className="people-picker-hint">{fixedCompanyId ? 'Выбор сохраняется при переключении подразделений и поиске.' : 'Выбор сохраняется при переключении источников и поиске.'} «Отмена» не применяет изменения.</p>
  </Drawer>;
}
