import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Icon } from '../icons/index.jsx';
import { createDraftStore } from './store.js';
import { draftsForRoute, DRAFT_STAGES, filterDrafts } from './workspaces.js';
import { SearchBox } from '../ui/SearchBox.jsx';
import { SearchToolbar } from '../ui/SearchToolbar.jsx';
import { Checkbox } from '../ui/Checkbox.jsx';
import { FilterChip } from '../ui/FilterChip.jsx';
const DraftContext = createContext(null);
const ScopeContext = createContext('');
export function DraftScope({ name, children }) {
  const parent = useContext(ScopeContext);
  return <ScopeContext.Provider value={[parent, name].filter(Boolean).join('/')}>{children}</ScopeContext.Provider>;
}
const emptyLocations = [];
const emptyStatus = { restored: false, failed: false };

export function DraftProvider({ owner, children }) {
  const store = useMemo(() => {
    if (!owner || typeof window === 'undefined') return null;
    // Keep failures visible when browser storage is blocked.
    const storage = { getItem: (key) => window.localStorage.getItem(key), setItem: (key, value) => window.localStorage.setItem(key, value), removeItem: (key) => window.localStorage.removeItem(key) };
    return createDraftStore(new Proxy(storage, { ownKeys: () => Object.keys(window.localStorage), getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }) }), owner);
  }, [owner]);
  return <DraftContext.Provider value={store}>{children}</DraftContext.Provider>;
}

export function useDraftStore() { return useContext(DraftContext); }

export function useDraftState(scope, field, initial) {
  const store = useContext(DraftContext);
  const prefix = useContext(ScopeContext);
  scope = [prefix, scope].filter(Boolean).join('/');
  const fallback = useMemo(() => typeof initial === 'function' ? initial() : initial, [store, scope, field]);
  const subscribe = useCallback((fn) => store ? store.subscribe(fn) : () => {}, [store]);
  const snapshot = useCallback(() => store ? store.read(scope, field, fallback) : fallback, [store, scope, field, fallback]);
  const value = useSyncExternalStore(subscribe, snapshot, () => fallback);
  const [local, setLocal] = useState(fallback);
  const set = useCallback((next) => {
    if (!store) { setLocal(next); return; }
    const current = store.read(scope, field, fallback);
    store.write(scope, field, typeof next === 'function' ? next(current) : next);
  }, [store, scope, field, fallback]);
  return [store ? value : local, set];
}
export function useRecentLocations(kind = 'general') {
  const store = useContext(DraftContext);
  const [local, setLocal] = useState(emptyLocations);
  const subscribe = useCallback((fn) => store ? store.subscribe(fn) : () => {}, [store]);
  const snapshot = useCallback(() => store ? store.read('location-history', kind, emptyLocations) : emptyLocations, [store, kind]);
  const recent = useSyncExternalStore(subscribe, snapshot, () => emptyLocations);
  const remember = (option) => {
    const current = store ? store.read('location-history', kind, emptyLocations) : local;
    const id = (item) => String(item.value || item.id || item.title || item.label || '').trim().toLocaleLowerCase('ru');
    const next = [option, ...current.filter((item) => id(item) !== id(option))].slice(0, 4);
    if (store) store.write('location-history', kind, next); else setLocal(next);
  };
  return [store ? recent : local, remember];
}
export function useDraftControls(scope = '') {
  const store = useContext(DraftContext);
  const prefix = useContext(ScopeContext);
  scope = [prefix, scope].filter(Boolean).join('/');
  return useMemo(() => ({ clear: () => store?.clear(scope), hasWork: (searchKind, defaults) => store?.hasWork?.(scope, searchKind, defaults) ?? store?.workspaces().some((entry) => !scope || entry.scope === scope || entry.scope.startsWith(scope + '/')) ?? false, has: (field) => store?.has(scope, field) || false }), [store, scope]);
}
export function useDraftNavigation(handler) {
  const store = useContext(DraftContext);
  const current = useRef(handler);
  current.current = handler;
  useEffect(() => { const open = (entry) => current.current(entry, store); const dispose=store?.setOpener?.(open); const event=e=>open(e.detail); window.addEventListener('open-work-draft',event); return()=>{dispose?.();window.removeEventListener('open-work-draft',event);}; }, [store]);
}
export function useDraftStatus() {
  const store = useContext(DraftContext);
  return useSyncExternalStore(store?.subscribe || (() => () => {}), store?.status || (() => emptyStatus), () => emptyStatus);
}
// Saved work is part of its workspace, independent of dismissed notifications.
export function DraftWorkspaceList({ route = 'dashboard', className = '', extraEntries = [], showEmpty = false, embedded = false }) {
  const store = useContext(DraftContext);
  const status = useDraftStatus();
  const [pendingDelete, setPendingDelete] = useState(null);
  const [savedCollapsed, setCollapsed] = useDraftState('workspace-display', 'draftsCollapsed', false);
  const collapsed = embedded ? false : savedCollapsed;
  const [stage, setStage] = useState('');
  const [category, setCategory] = useState('');
  const [service, setService] = useState('');
  const [query, setQuery] = useState('');
  const [selection, setSelection] = useState([]);
  const listId = useId();
  const entries = useMemo(() => [...new Map([...draftsForRoute(store?.workspaces?.() || [], route), ...extraEntries].map(entry => [entry.id, entry])).values()].sort((a, b) => b.savedAt - a.savedAt), [store, status, route, extraEntries]);
  const visible = filterDrafts(entries, { stage, service, category }).filter(entry => `${entry.title} ${(entry.services || []).join(' ')}`.toLocaleLowerCase('ru').includes(query.toLocaleLowerCase('ru')));
  const services = [...new Set(entries.flatMap(entry => entry.services))].sort();
  if (!entries.length && !showEmpty) return null;
  return <section className={'card draft-workspace' + (collapsed ? ' is-collapsed' : '') + (embedded ? ' is-embedded' : '') + ' ' + className} aria-label="Черновики">
    <header className="draft-workspace-head" hidden={embedded}><button type="button" className="draft-workspace-toggle" aria-expanded={!collapsed} aria-controls={listId} onClick={() => { setCollapsed(!collapsed); setPendingDelete(null); }}><span className="draft-workspace-title">Черновики <span>{entries.length}</span></span><span className="draft-workspace-toggle-action">{collapsed ? 'Показать' : 'Свернуть'}<Icon name={collapsed ? 'chevDown' : 'chevUp'} /></span></button>{!collapsed && <p>Сохранённые поиски, формы и предложения. Перед бронированием проверим цену и наличие.</p>}</header>
    <div className="draft-workspace-list" id={listId} hidden={collapsed}>
      <SearchToolbar label="Поиск и фильтры черновиков" className="draft-workspace-filters"><FilterChip label="Тип черновика" allLabel="Все типы" aria-label="Тип черновика" value={category} onChange={setCategory} options={[{value:'services',label:'Подбор услуг'},{value:'proposals',label:'Коммерческие предложения'},{value:'orders',label:'Заказы'},{value:'receipts',label:'Квитанции и импорт'}]} />
        <FilterChip label="Этап" allLabel="Все этапы" aria-label="Этап черновика" value={stage} onChange={setStage} options={[...DRAFT_STAGES]} />
        <FilterChip label="Услуга" allLabel="Все услуги" aria-label="Услуга черновика" value={service} onChange={setService} options={[...services.map(value => ({ value, label: value }))]} />
        <span role="status">Найдено: {visible.length} из {entries.length}</span>
        {(stage || service || category) && <button type="button" onClick={() => { setStage(''); setService(''); setCategory(''); }}>Сбросить</button>}
        <SearchBox value={query} onChange={setQuery} placeholder="Поиск черновиков" />
      </SearchToolbar>
      {selection.length > 0 && <div className="registry-selection-bar"><span>Выбрано черновиков: {selection.length}</span><button type="button" className="btn btn-secondary btn-sm" onClick={() => setSelection([])}>Снять выбор</button></div>}
      {!visible.length && <p className="draft-workspace-empty">{entries.length ? 'Нет черновиков по выбранным фильтрам.' : 'Сохранённых черновиков пока нет. Они появятся здесь после сохранения КП, подбора услуг или импорта документов.'}</p>}
      {visible.length > 0 && <div className="table-card draft-local-table-wrap"><table className="tbl draft-local-table"><thead><tr>
        <th className="registry-select-cell"><Checkbox aria-label="Выбрать все черновики" on={visible.every(entry => selection.includes(entry.id))} onChange={() => setSelection(current => visible.every(entry => current.includes(entry.id)) ? [] : visible.map(entry => entry.id))} /></th>
        <th>Черновик</th><th>Клиент / заказ</th><th>Услуги</th><th>Этап</th><th>Сохранён</th><th>Действия</th>
      </tr></thead><tbody>{visible.map(entry => <tr className="draft-local-row" key={entry.id} aria-selected={selection.includes(entry.id)}>
        <td className="registry-select-cell"><Checkbox aria-label={`Выбрать черновик ${entry.title}`} on={selection.includes(entry.id)} onChange={() => setSelection(current => current.includes(entry.id) ? current.filter(id => id !== entry.id) : [...current, entry.id])} /></td>
        <td><strong>{entry.title}</strong></td><td>{entry.client || 'Клиент не выбран'}<small>{entry.orderNumber || 'Без заказа'}</small></td>
        <td>{(entry.services || []).join(' · ') || 'Не выбраны'}{entry.count ? <small>Услуг: {entry.count}</small> : null}</td>
        <td><span className="pill pill-gray">{DRAFT_STAGES.find(item => item.value === (entry.stage || 'form'))?.label || 'Заполнение формы'}</span></td>
        <td>{new Date(entry.savedAt).toLocaleString('ru-RU', {day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})}</td>
        <td>{pendingDelete === entry.id ? <div className="draft-workspace-actions"><span>Удалить черновик?</span><button type="button" className="draft-workspace-delete" onClick={() => { if (entry.onDelete) entry.onDelete(); else store.clear(entry.scope); setSelection(current => current.filter(id => id !== entry.id)); setPendingDelete(null); }}>Удалить</button><button type="button" onClick={() => setPendingDelete(null)}>Отмена</button></div> : <div className="draft-workspace-actions"><button type="button" onClick={() => entry.onContinue ? entry.onContinue() : store.open(entry)}>Продолжить<Icon name="arrowRight" /></button><button hidden={entry.canDelete === false} type="button" className="draft-workspace-delete" title="Удалить черновик" aria-label={`Удалить черновик: ${entry.title}`} onClick={() => setPendingDelete(entry.id)}><Icon name="trash" /></button></div>}</td>
      </tr>)}</tbody></table></div>}

    </div>
  </section>;
}

export function DraftSaveWarning() {
  const store = useContext(DraftContext);
  const status = useDraftStatus();
  useEffect(() => { store?.notify(); }, [store]);
  useEffect(() => {
    if (!status.failed) return undefined;
    const warn = (event) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [status.failed]);
  if (!status.failed) return null;
  return <div className="draft-recovery-notice error" role="alert"><span className="draft-recovery-icon"><Icon name="alertCircle" /></span><div className="draft-recovery-content"><strong>Автосохранение недоступно</strong><span>Не удалось сохранить данные в браузере. Не закрывайте вкладку.</span></div></div>;
}
