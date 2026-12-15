import { Checkbox } from '../../../shared/ui/Checkbox.jsx';
import { useEffect, useState } from 'react';
import { tasksApi } from '../api/tasksApi.js';
import { TASK_STATUSES, TASK_PRIORITIES, taskForm, taskPayload, taskOverdue } from '../model/tasks.js';
import { useDraftState } from '../../../shared/drafts/Drafts.jsx';
import { RegistryWorkspace } from '../../../shared/drafts/RegistryWorkspace.jsx';
import { Button } from '../../../shared/ui/Button.jsx';
import { Topbar } from '../../../shared/ui/Topbar.jsx';
import { SectionInfo } from '../../../shared/ui/SectionInfo.jsx';
import { SearchBox } from '../../../shared/ui/SearchBox.jsx';
import { Select } from '../../../shared/ui/Select.jsx';
import { FilterChip } from '../../../shared/ui/FilterChip.jsx';
import { Pill } from '../../../shared/ui/Pill.jsx';
import { EmptyState } from '../../../shared/ui/EmptyState.jsx';
import { Drawer } from '../../../shared/ui/Overlays.jsx';
import { Input } from '../../../shared/ui/Input.jsx';
import { Field } from '../../../shared/ui/Field.jsx';
import { DateField } from '../../../shared/ui/CalendarField.jsx';
import { TimeField } from '../../../shared/ui/DateFields.jsx';
import { EmployeePickerDrawer } from '../../../shared/ui/EmployeePickerDrawer.jsx';
import { useToast } from '../../../shared/ui/Toast.jsx';

const initialFilters = { q: '', status: '', priority: '', mine: false, overdue: false, ordering: 'due_at' };
const dateLabel = value => value ? new Date(value).toLocaleString('ru-RU', { dateStyle: 'short', timeStyle: 'short' }) : 'Без срока';
const statusLabel = status => TASK_STATUSES.find(item => item.value === status)?.label || status;

function TaskEditor({ task, orders, users, onClose, onSaved, canEdit, onOpenOrder }) {
  const toast = useToast();
  const [form, setForm] = useDraftState(`task-editor/${task.id || 'new'}`, 'form', () => taskForm(task));
  const [saving, setSaving] = useState(false);
  const [picker, setPicker] = useState(null);
  const [query, setQuery] = useState('');
  const set = (key, value) => setForm(current => ({ ...current, [key]: value }));
  const order = orders.find(item => String(item.id) === String(form.order));
  const save = async () => {
    if (saving || !form.title.trim() || !form.order) return;
    setSaving(true);
    try {
      const body = taskPayload(form);
      const saved = task.id ? await tasksApi.update(task.order, task.id, body) : await tasksApi.create(body);
      setForm(taskForm(task.id ? saved : {}));
      toast(task.id ? 'Задача сохранена' : 'Задача создана', 'ok');
      onSaved(saved);
    } catch (error) { toast(error.message || 'Не удалось сохранить задачу', 'err'); }
    finally { setSaving(false); }
  };
  return <>
    <Drawer open title={task.id ? 'Карточка задачи' : 'Новая задача'} onClose={saving ? () => {} : onClose}
      footer={<><Button variant="secondary" onClick={onClose} disabled={saving}>К реестру</Button>{canEdit && <Button onClick={save} disabled={saving || !form.title.trim() || !form.order}>{saving ? 'Сохранение…' : 'Сохранить'}</Button>}</>}>
      <div className="card card-pad" style={{ marginBottom: 18 }}><strong>{task.title || 'Новая задача'}</strong> <Pill>{statusLabel(task.status || 'open')}</Pill>
        {task.created_at && <div style={{ color: 'var(--muted)', marginTop: 8 }}>Создана {dateLabel(task.created_at)}</div>}
        {task.completed_at && <div>Выполнена {dateLabel(task.completed_at)}</div>}
      </div>
      <div style={{ display: 'grid', gap: 16 }}>
        <Field label="Название" required><Input value={form.title} maxLength={255} onChange={event => set('title', event.target.value)} disabled={!canEdit || saving} /></Field>
        <Field label="Описание"><textarea className="input" rows={4} value={form.description} onChange={event => set('description', event.target.value)} disabled={!canEdit || saving} /></Field>
        <Field label="Заказ" required><Button variant="secondary" iconRight="chevRight" disabled={!canEdit || !!task.id || saving} onClick={() => { setQuery(''); setPicker('order'); }}>{order ? `№ ${order.no || order.number} · ${order.client || order.client_name || ''}` : task.order_number ? `№ ${task.order_number}` : 'Выберите заказ'}</Button>
          {task.order && <Button variant="ghost" onClick={() => onOpenOrder(task.order)}>Открыть заказ</Button>}
        </Field>
        <Field label="Исполнитель"><Button variant="secondary" iconRight="chevRight" disabled={!canEdit || saving} onClick={() => setPicker('assignee')}>{form.assigneeName || 'Не назначен'}</Button>
          {form.assignee && canEdit && <Button variant="ghost" disabled={saving} onClick={() => { set('assignee', ''); set('assigneeName', ''); }}>Снять назначение</Button>}
        </Field>
        <Field label="Соисполнители"><Button variant="secondary" iconRight="chevRight" disabled={!canEdit || saving} onClick={() => setPicker('coexecutor')}>Добавить соисполнителя</Button></Field>
        {(form.coexecutors || []).map(id => <div className="kv-row" key={id}><span>{users.find(user => user.id === id)?.name || form.coexecutorNames.find(user => user.id === id)?.name || id}</span>{canEdit && <Button variant="ghost" disabled={saving} onClick={() => set('coexecutors', form.coexecutors.filter(value => value !== id))}>Убрать</Button>}</div>)}
        <Field label="Статус"><Select options={TASK_STATUSES} value={form.status} onChange={event => set('status', event.target.value)} disabled={!canEdit || saving} /></Field>
        <Field label="Приоритет"><Select options={TASK_PRIORITIES} value={form.priority} onChange={event => set('priority', event.target.value)} disabled={!canEdit || saving} /></Field>
        {canEdit ? <><DateField label="Срок выполнения" value={form.date} minDate={null} triggerProps={{ disabled: saving }} onChange={date => {
          const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
          set('date', local.toISOString().slice(0, 10));
        }} />
          {form.date && <><TimeField label="Время" value={form.time} onChange={value => set('time', value)} /><Button variant="ghost" disabled={saving} onClick={() => set('date', '')}>Убрать срок</Button></>}
        </> : <div>Срок: {dateLabel(task.due_at)}</div>}
      </div>
    </Drawer>
    <EmployeePickerDrawer open={picker === 'assignee'} options={users} currentId={form.assignee} onClose={() => setPicker(null)} onPick={employee => { set('assignee', employee.id); set('assigneeName', employee.name); setPicker(null); }} />
    <EmployeePickerDrawer open={picker === 'coexecutor'} title="Соисполнитель задачи" options={users.filter(user => !(form.coexecutors || []).includes(user.id) && user.id !== form.assignee)} onClose={() => setPicker(null)} onPick={employee => { set('coexecutors', [...(form.coexecutors || []), employee.id]); setPicker(null); }} />
    {picker === 'order' && <Drawer open title="Выберите заказ" onClose={() => setPicker(null)}>
      <SearchBox value={query} onChange={setQuery} placeholder="Номер или клиент" />
      <div style={{ display: 'grid', gap: 8, marginTop: 12 }}>{orders.filter(item => `${item.no || item.number} ${item.client || item.client_name || ''}`.toLocaleLowerCase('ru').includes(query.toLocaleLowerCase('ru'))).map(item => <Button key={item.id} variant="secondary" onClick={() => { set('order', item.id); setPicker(null); }}>№ {item.no || item.number} · {item.client || item.client_name}</Button>)}</div>
    </Drawer>}
  </>;
}

export function TasksPage({ orders = [], users = [], user, onOpenOrder }) {
  const toast = useToast();
  const [filters, setFilters] = useDraftState('tasks', 'filters', initialFilters);
  const [rows, setRows] = useState([]);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [selected, setSelected] = useState(null);
  const [selection, setSelection] = useState([]);
  const canEdit = user?.is_superuser || user?.permissions?.includes('orders.change');
  const setFilter = (key, value) => { setPage(1); setFilters(current => ({ ...initialFilters, ...current, [key]: value })); };
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError('');
    const timer = setTimeout(() => tasksApi.list({ ...filters, mine: filters.mine ? 'true' : '', overdue: filters.overdue ? 'true' : '', page, page_size: 25 }, controller.signal)
      .then(data => { setRows(data.results || []); setCount(data.count || 0); })
      .catch(err => { if (err.name !== 'AbortError') setError(err.message || 'Не удалось загрузить задачи'); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); }), 200);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [filters, page, refresh]);
  const openOrder = id => {
    const order = orders.find(item => String(item.id) === String(id));
    if (order) onOpenOrder(order, 'tasks'); else toast('Заказ недоступен в текущем списке', 'warn');
  };
  return <>
    <Topbar title="Задачи" sub="Сроки, исполнители и ход работы"><div className="topbar-spacer" />{canEdit && <Button icon="plus" onClick={() => setSelected({})}>Создать задачу</Button>}</Topbar>
    <div className="content">
      <SectionInfo section="tasks" />
      <RegistryWorkspace filterNamespace="tasks" filterState={filters} onApplyFilters={next => { setPage(1); setFilters(next); }} route={null} toolbarClassName="tasks-toolbar" toolbarItems={<>
        <FilterChip label="Статус" value={filters.status} options={TASK_STATUSES} onChange={value => setFilter('status', value)} />
        <FilterChip label="Приоритет" value={filters.priority} options={TASK_PRIORITIES} onChange={value => setFilter('priority', value)} />
        <button type="button" className={'chip filter-chip-trigger' + (filters.mine ? ' is-active' : '')} aria-pressed={filters.mine} onClick={() => setFilter('mine', !filters.mine)}>Мои</button>
        <button type="button" className={'chip filter-chip-trigger' + (filters.overdue ? ' is-active' : '')} aria-pressed={filters.overdue} onClick={() => setFilter('overdue', !filters.overdue)}>Просроченные</button>
        <Select aria-label="Сортировка задач" value={filters.ordering} onChange={event => setFilter('ordering', event.target.value)} options={[{ value: 'due_at', label: 'По сроку' }, { value: '-created_at', label: 'Сначала новые' }, { value: 'title', label: 'По названию' }]} />
        <SearchBox value={filters.q} onChange={value => setFilter('q', value)} placeholder="Поиск задач" />
      </>}>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '12px 0' }}>
          <Button variant="ghost" onClick={() => { setPage(1); setFilters(initialFilters); }}>Сбросить</Button>
        </div>
        {selection.length > 0 && <div className="registry-selection-bar"><span>Выбрано задач: {selection.length}</span><Button variant="secondary" size="sm" onClick={() => setSelection([])}>Снять выбор</Button></div>}
        {error ? <div role="alert" className="card card-pad">{error} <Button onClick={() => setRefresh(value => value + 1)}>Повторить</Button></div>
          : loading ? <div role="status" className="card card-pad">Загрузка задач…</div>
          : !rows.length ? <EmptyState icon="clipboard" title="Задачи не найдены" sub="Измените фильтры или создайте задачу." />
          : <div className="table-card" style={{ overflowX: 'auto' }}><table className="tbl"><thead><tr><th className="registry-select-cell"><Checkbox aria-label="Выбрать задачи на странице" on={rows.length > 0 && rows.every(row => selection.includes(row.id))} onChange={() => setSelection(current => rows.every(row => current.includes(row.id)) ? current.filter(id => !rows.some(row => row.id === id)) : [...new Set([...current, ...rows.map(row => row.id)])])} /></th><th>Задача</th><th>Заказ</th><th>Исполнитель</th><th>Срок</th><th>Статус</th></tr></thead><tbody>
            {rows.map(task => <tr key={task.id} aria-selected={selection.includes(task.id)}><td className="registry-select-cell"><Checkbox aria-label={`Выбрать задачу ${task.title}`} on={selection.includes(task.id)} onChange={() => setSelection(current => current.includes(task.id) ? current.filter(id => id !== task.id) : [...current, task.id])} /></td><td><Button variant="ghost" onClick={() => setSelected(task)}>{task.title}</Button></td><td><Button variant="ghost" onClick={() => openOrder(task.order)}>№ {task.order_number}</Button></td><td>{task.assignee_name || 'Не назначен'}</td><td>{dateLabel(task.due_at)} {taskOverdue(task) && <Pill tone="red">Просрочена</Pill>}</td><td><Pill tone={task.status === 'completed' ? 'green' : 'gray'}>{statusLabel(task.status)}</Pill></td></tr>)}
          </tbody></table></div>}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 16 }}><span>Всего: {count}</span><Button variant="secondary" disabled={loading || page === 1} onClick={() => setPage(value => value - 1)}>Назад</Button><span>{page}</span><Button variant="secondary" disabled={loading || page * 25 >= count} onClick={() => setPage(value => value + 1)}>Далее</Button></div>
      </RegistryWorkspace>
    </div>
    {selected && <TaskEditor key={selected.id || 'new'} task={selected} orders={orders} users={users} onClose={() => setSelected(null)} onSaved={() => { setSelected(null); setRefresh(value => value + 1); }} canEdit={canEdit} onOpenOrder={openOrder} />}

  </>;
}
