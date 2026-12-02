import { useState } from 'react';
import { DraftWorkspaceList } from './Drafts.jsx';
import { RegistryToolbar } from '../ui/RegistryToolbar.jsx';
import { SavedFilters } from '../ui/SavedFilters.jsx';

export function RegistryWorkspace({ route, extraEntries = [], completed = false, onViewChange, renderToolbar, toolbarItems, toolbarClassName = '', toolbarLabel, stats, filterState, onApplyFilters, filterNamespace, children }) {
  const [view, setView] = useState('work');
  const change = value => { setView(value); onViewChange?.(value); };
  const row = tabs => <RegistryToolbar tabs={tabs} stats={stats} tabsOnly={view === 'drafts'} className={toolbarClassName} label={toolbarLabel}>{toolbarItems}</RegistryToolbar>;
  const saved = filterState && onApplyFilters && (filterNamespace || route)
    ? <SavedFilters key={filterNamespace || route} namespace={filterNamespace || route} value={completed ? { ...filterState, registryView: view } : filterState} onApply={values => {
      if (!completed) { onApplyFilters(values); return; }
      const { registryView, ...filters } = values;
      if (['work', 'completed'].includes(registryView)) change(registryView);
      onApplyFilters(filters);
    }} /> : null;

  // Embedded tables use the same filters without adding page-level draft views.
  if (!route) return <>{row(null)}{saved}{children}</>;

  const tabs = <div className="seg-toggle registry-view-tabs" role="tablist" aria-label="Вид списка">
    <button type="button" role="tab" aria-selected={view === 'work'} className={'seg-btn' + (view === 'work' ? ' active' : '')} onClick={() => change('work')}>{completed ? 'Активные' : 'Рабочий список'}</button>
    {completed && <button type="button" role="tab" aria-selected={view === 'completed'} className={'seg-btn' + (view === 'completed' ? ' active' : '')} onClick={() => change('completed')}>Завершённые</button>}
    <button type="button" role="tab" aria-selected={view === 'drafts'} className={'seg-btn' + (view === 'drafts' ? ' active' : '')} onClick={() => change('drafts')}>Черновики</button>
  </div>;
  const toolbar = renderToolbar ? renderToolbar({ tabs, view }) : toolbarItems ? row(tabs) : tabs;

  return <div className="registry-workspace">
    {toolbar}
    {view !== 'drafts' && saved}
    <div hidden={view === 'drafts'}>{children}</div>
    {view === 'drafts' && <DraftWorkspaceList embedded showEmpty route={route} extraEntries={extraEntries} />}
  </div>;
}
