import { useRef, useState } from 'react';
import { DraftWorkspaceList } from './Drafts.jsx';
import { RegistryToolbar } from '../ui/RegistryToolbar.jsx';
import { TableColumns } from '../ui/TableColumns.jsx';
import { SavedFilters } from '../ui/SavedFilters.jsx';

export function RegistryWorkspace({ route, extraEntries = [], completed = false, onViewChange, renderToolbar, toolbarItems, toolbarClassName = '', toolbarLabel, stats, filterState, onApplyFilters, filterNamespace, children }) {
  const [view, setView] = useState('work');
  const workspaceRef = useRef(null);
  const change = value => { setView(value); onViewChange?.(value); };
  const saved = filterState && onApplyFilters && (filterNamespace || route)
    ? <SavedFilters key={filterNamespace || route} namespace={filterNamespace || route} value={completed ? { ...filterState, registryView: view } : filterState} onApply={values => {
      if (!completed) { onApplyFilters(values); return; }
      const { registryView, ...filters } = values;
      if (['work', 'completed'].includes(registryView)) change(registryView);
      onApplyFilters(filters);
    }} /> : null;

  const row = tabs => <RegistryToolbar tabs={tabs} stats={stats} tabsOnly={view === 'drafts'} className={toolbarClassName} label={toolbarLabel} actions={<>{view !== 'drafts' && saved}<TableColumns workspaceRef={workspaceRef} namespace={filterNamespace || route || 'embedded'} viewKey={view} /></>}>{toolbarItems}</RegistryToolbar>;
  // Embedded tables retain the same workspace and toolbar contract.
  if (!route) return <div ref={workspaceRef} className="registry-workspace">{row(null)}<div className="registry-workspace-body">{children}</div></div>;

  const tabs = <div className="seg-toggle registry-view-tabs" role="tablist" aria-label="Вид списка">
    <button type="button" role="tab" aria-selected={view === 'work'} className={'seg-btn' + (view === 'work' ? ' active' : '')} onClick={() => change('work')}>{completed ? 'Активные' : 'Рабочий список'}</button>
    {completed && <button type="button" role="tab" aria-selected={view === 'completed'} className={'seg-btn' + (view === 'completed' ? ' active' : '')} onClick={() => change('completed')}>Завершённые</button>}
    <button type="button" role="tab" aria-selected={view === 'drafts'} className={'seg-btn' + (view === 'drafts' ? ' active' : '')} onClick={() => change('drafts')}>Черновики</button>
  </div>;
  const toolbar = renderToolbar ? renderToolbar({ tabs, view }) : row(tabs);

  return <div ref={workspaceRef} className="registry-workspace">
    {toolbar}
    {renderToolbar && view !== 'drafts' && saved}
    <div className="registry-workspace-body" hidden={view === 'drafts'}>{children}</div>
    {view === 'drafts' && <DraftWorkspaceList embedded showEmpty route={route} extraEntries={extraEntries} />}
  </div>;
}
