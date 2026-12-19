import { useEffect, useState } from 'react';
import { list, create, patch } from '../api/operations.js';
import { apiPath, apiRequest } from '../api/client.js';
import { Select } from './Select.jsx';
import { restoreSavedFilters } from './saved-filters.js';
import { Button } from './Button.jsx';
import { Drawer } from './Overlays.jsx';
import { Field } from './Field.jsx';
import { Input } from './Input.jsx';
import { EmptyState } from './EmptyState.jsx';

export function SavedFilters({ namespace, value, onApply }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [scope, setScope] = useState('personal');
  const [department, setDepartment] = useState('');
  const [access, setAccess] = useState({ permissions: {}, departments: [] });
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [name, setName] = useState('');
  const [reload, setReload] = useState(0);
  const path = 'saved-filters/';
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setReady(false); setError('');
    list(path, { namespace }, controller.signal).then(data => {
      setItems(data.items || []); setAccess({ permissions: data.permissions || {}, departments: data.departments || [] }); setDepartment(String(data.department || data.departments?.[0]?.id || '')); setReady(true);
    }).catch(err => { if (err.name !== 'AbortError') setError(err.message || 'Не удалось загрузить фильтры'); });
    return () => controller.abort();
  }, [open, namespace, reload]);
  const persist = async action => {
    if (!ready || busy) return;
    setBusy(true); setError('');
    try { await action(); setReload(x => x + 1); setName(''); }
    catch (err) { setError(err.message || 'Не удалось сохранить фильтр'); }
    finally { setBusy(false); }
  };
  const existing = items.find(item => item.name === name.trim() && item.scope === scope && (scope !== 'department' || String(item.department) === department));
  const save = () => persist(() => existing
    ? patch(`saved-filters/${existing.id}/`, { filters: value, version: existing.version })
    : create(path, { namespace, name: name.trim(), filters: value, scope, ...(scope === 'department' ? { department: Number(department) } : {}) }));
  const labels = { personal: 'Личный', department: 'Для отдела', tenant: 'Для организации' };
  return <>
    <div className="saved-filters-bar"><Button variant="secondary" className="saved-filters-trigger" icon="filter" iconRight="chevDown" onClick={() => setOpen(true)}>Сохранённые фильтры</Button></div>
    {open && <Drawer open title="Сохранённые фильтры" onClose={busy ? () => {} : () => setOpen(false)} footer={<Button onClick={save} disabled={!ready || busy || !name.trim() || (existing && !existing.can_manage) || (scope === 'department' && !department)}>Сохранить текущий фильтр</Button>}>
      <p className="hint">Сохраните текущие условия поиска под названием, затем нажмите на набор в списке, чтобы применить его к этому реестру. Личный набор доступен только вам, общий — выбранному отделу или организации.</p>
      {error && <div role="alert" className="card card-pad">{error}<Button variant="secondary" disabled={busy} onClick={() => setReload(x => x + 1)}>Обновить список</Button></div>}
      {!ready && !error && <p role="status">Загрузка фильтров…</p>}
      {ready && <>
        <Field label="Доступ к фильтру"><Select aria-label="Доступ к сохранённому фильтру" value={scope} onChange={event => setScope(event.target.value)} options={Object.entries(labels).filter(([key]) => key === 'personal' || access.permissions[key]).map(([value, label]) => ({ value, label }))} /></Field>
        {scope === 'department' && <Field label="Отдел" hint={access.departments.length ? 'Подразделение вашей CRM, которому будет доступен набор.' : 'Согласованные отделы вашей CRM пока отсутствуют. Выберите личный набор или набор для организации.'}><Select aria-label="Отдел для сохранённого фильтра" value={department} disabled={busy || !access.departments.length} onChange={event => setDepartment(event.target.value)} options={access.departments.map(d => ({ value: String(d.id), label: d.name }))} placeholder={!access.departments.length ? 'Нет доступных отделов' : undefined} /></Field>}
        <Field label="Название фильтра"><Input value={name} maxLength={100} disabled={busy} onChange={event => setName(event.target.value)} placeholder="Например: Мои активные заказы" /></Field>
        {existing && <p className="hint">Существующий набор с этим названием будет обновлён.</p>}
        <div className="saved-filters-list">{items.map(item => <div key={item.id} className="saved-filter-row">
          <Button variant="secondary" disabled={busy} onClick={() => { onApply(restoreSavedFilters(item.filters, value)); setOpen(false); }}>{item.name} · {labels[item.scope]}{item.department_name ? `: ${item.department_name}` : ''}</Button>
          {item.can_manage && <Button variant="ghost" icon="trash" aria-label={`Удалить фильтр «${item.name}»`} disabled={busy} onClick={() => persist(() => apiRequest(apiPath(`saved-filters/${item.id}/`), { method: 'DELETE', body: { version: item.version } }))} />}
        </div>)}</div>
        {!items.length && <EmptyState icon="filter" title="Сохранённых фильтров пока нет" sub="Установите нужные условия в реестре и сохраните их под своим названием." />}
      </>}
    </Drawer>}
  </>;
}
