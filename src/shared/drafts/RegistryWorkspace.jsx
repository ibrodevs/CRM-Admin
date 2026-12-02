import { useState } from 'react';
import { DraftWorkspaceList } from './Drafts.jsx';
import { RegistryToolbar } from '../ui/RegistryToolbar.jsx';

export function RegistryWorkspace({ route, extraEntries = [], completed = false, onViewChange, renderToolbar, toolbarItems, toolbarClassName = '', toolbarLabel, stats, children }) {
  const [view, setView] = useState('work');
  const change = value => { setView(value); onViewChange?.(value); };
  const row = tabs => <RegistryToolbar tabs={tabs} stats={stats} tabsOnly={view === 'drafts'} className={toolbarClassName} label={toolbarLabel}>{toolbarItems}</RegistryToolbar>;

  // Embedded tables use the same filters without adding page-level draft views.
  if (!route) return <>{row(null)}{children}</>;

  const tabs = <div className="seg-toggle registry-view-tabs" role="tablist" aria-label="Вид списка">
    <button type="button" role="tab" aria-selected={view === 'work'} className={'seg-btn' + (view === 'work' ? ' active' : '')} onClick={() => change('work')}>{completed ? 'Активные' : 'Рабочий список'}</button>
    {completed && <button type="button" role="tab" aria-selected={view === 'completed'} className={'seg-btn' + (view === 'completed' ? ' active' : '')} onClick={() => change('completed')}>Завершённые</button>}
    <button type="button" role="tab" aria-selected={view === 'drafts'} className={'seg-btn' + (view === 'drafts' ? ' active' : '')} onClick={() => change('drafts')}>Черновики</button>
  </div>;
  const toolbar = renderToolbar ? renderToolbar({ tabs, view }) : toolbarItems ? row(tabs) : tabs;

  return <div className="registry-workspace">
    {toolbar}
    <div hidden={view === 'drafts'}>{children}</div>
    {view === 'drafts' && <DraftWorkspaceList embedded showEmpty route={route} extraEntries={extraEntries} />}
  </div>;
}
