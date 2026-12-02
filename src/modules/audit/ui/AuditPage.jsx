import { useEffect, useState } from 'react';
import { list } from '../../../shared/api/operations.js';
import { Topbar } from '../../../shared/ui/Topbar.jsx';
import { SectionInfo } from '../../../shared/ui/SectionInfo.jsx';
import { RegistryWorkspace } from '../../../shared/drafts/RegistryWorkspace.jsx';
import { useDraftState } from '../../../shared/drafts/Drafts.jsx';
import { SearchBox } from '../../../shared/ui/SearchBox.jsx';
import { Select } from '../../../shared/ui/Select.jsx';
import { Button } from '../../../shared/ui/Button.jsx';
import { Drawer } from '../../../shared/ui/Overlays.jsx';
import { EmptyState } from '../../../shared/ui/EmptyState.jsx';
import { FilterChip } from '../../../shared/ui/FilterChip.jsx';

const when = value => new Date(value).toLocaleString('ru-RU');
const actions = {
  'auth.login': 'Вход в систему', 'auth.logout': 'Выход из системы',
  'task.updated': 'Изменена задача', 'order.task_created': 'Создана задача заказа',
  'order.task_updated': 'Изменена задача заказа', 'order.task_deleted': 'Удалена задача заказа',
  'order.created': 'Создан заказ', 'order.updated': 'Изменён заказ', 'order.transitioned': 'Изменён статус заказа',
  'crm.person_created': 'Создан клиент', 'crm.person_updated': 'Изменён клиент', 'crm.person_merged': 'Объединены дубликаты клиента',
  'documents.uploaded': 'Загружен документ', 'documents.version_added': 'Добавлена версия документа',
  'workspace.setting_saved': 'Сохранены настройки рабочего пространства',
};
const resourceTypes = [
  { value: 'Order', label: 'Заказы' }, { value: 'OrderTask', label: 'Задачи' }, { value: 'Person', label: 'Клиенты' },
  { value: 'Company', label: 'Компании' }, { value: 'Document', label: 'Документы' }, { value: 'User', label: 'Пользователи' },
];

export function AuditPage() {
  const [q, setQ] = useDraftState('audit', 'query', '');
  const [ordering, setOrdering] = useDraftState('audit', 'ordering', '-occurred_at');
  const [resourceType, setResourceType] = useDraftState('audit', 'resourceType', '');
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ results: [], count: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [selected, setSelected] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError('');
    const timer = setTimeout(() => list('audit-events/', { q, ordering, resource_type: resourceType, page, page_size: 25 }, controller.signal)
      .then(setData).catch(err => { if (err.name !== 'AbortError') setError(err.message || 'Не удалось загрузить журнал'); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); }), 200);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [q, ordering, resourceType, page, refresh]);
  return <>
    <Topbar title="История действий" sub="Журнал изменений CRM" />
    <div className="content"><SectionInfo section="audit" />
      <RegistryWorkspace route={null} filterNamespace="audit" filterState={{ q, ordering, resourceType }} onApplyFilters={saved => { setQ(saved.q); setOrdering(saved.ordering); setResourceType(saved.resourceType); setPage(1); }} toolbarItems={<>
        <FilterChip label="Объект" options={resourceTypes} value={resourceType} onChange={value => { setResourceType(value); setPage(1); }} />
        <Select aria-label="Порядок записей журнала" value={ordering} onChange={event => { setOrdering(event.target.value); setPage(1); }} options={[{ value: '-occurred_at', label: 'Сначала новые' }, { value: 'occurred_at', label: 'Сначала старые' }]} />
        <SearchBox value={q} onChange={value => { setQ(value); setPage(1); }} placeholder="Действие, объект, пользователь" />
      </>}>
        {error ? <div role="alert" className="card card-pad">{error} <Button onClick={() => setRefresh(value => value + 1)}>Повторить</Button></div>
          : loading ? <div role="status" className="card card-pad">Загрузка истории…</div>
          : !data.results.length ? <EmptyState icon="clock" title="Записи не найдены" />
          : <div className="table-card" style={{ overflowX: 'auto' }}><table className="tbl"><thead><tr><th>Дата и время</th><th>Пользователь</th><th>Действие</th><th>Объект</th></tr></thead><tbody>{data.results.map(row => <tr key={row.id}>
            <td>{when(row.occurred_at)}</td><td>{row.actor_name}</td><td><Button variant="ghost" title={row.action} onClick={() => setSelected(row)}>{actions[row.action] || row.action}</Button></td><td>{resourceTypes.find(type => type.value === row.resource_type)?.label || row.resource_type}<div style={{ fontSize: 12, color: 'var(--muted)', overflowWrap: 'anywhere' }}>{row.resource_id}</div></td>
          </tr>)}</tbody></table></div>}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 16 }}><span>Всего: {data.count}</span><Button variant="secondary" disabled={loading || page === 1} onClick={() => setPage(value => value - 1)}>Назад</Button><span>{page}</span><Button variant="secondary" disabled={loading || page * 25 >= data.count} onClick={() => setPage(value => value + 1)}>Далее</Button></div>
      </RegistryWorkspace>
    </div>
    {selected && <Drawer open title="Запись истории" onClose={() => setSelected(null)} footer={<Button variant="secondary" onClick={() => setSelected(null)}>Закрыть</Button>}>
      <dl><dt>Действие</dt><dd>{selected.action}</dd><dt>Дата</dt><dd>{when(selected.occurred_at)}</dd><dt>Пользователь</dt><dd>{selected.actor_name}</dd><dt>Объект</dt><dd style={{ overflowWrap: 'anywhere' }}>{selected.resource_type} · {selected.resource_id}</dd>{selected.reason && <><dt>Описание</dt><dd>{selected.reason}</dd></>}</dl>
      {['before', 'after'].map(key => selected[key] && <div key={key}><strong>{key === 'before' ? 'До изменения' : 'После изменения'}</strong><pre style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontSize: 12 }}>{JSON.stringify(selected[key], null, 2)}</pre></div>)}
    </Drawer>}
  </>;
}
