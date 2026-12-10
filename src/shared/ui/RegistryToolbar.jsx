import { Children, Fragment, isValidElement } from 'react';
import { RegistryStats } from './RegistryStats.jsx';
import { SearchToolbar } from './SearchToolbar.jsx';
import { SearchBox } from './SearchBox.jsx';

// Navigation, saved views and search share one row; conditions and reference
// totals wrap together below it without moving the navigation controls.
export function RegistryToolbar({ tabs, stats, tabsOnly = false, children, actions, label = 'Поиск и фильтры', className = '' }) {
  const flatten = nodes => Children.toArray(nodes).flatMap(child => isValidElement(child) && child.type === Fragment ? flatten(child.props.children) : [child]);
  const items = flatten(children);
  const searches = items.filter(child => isValidElement(child) && child.type === SearchBox);
  const filters = items.filter(child => !searches.includes(child) && !(isValidElement(child) && child.type === 'div' && !child.props.children && (child.props.className === 'topbar-spacer' || child.props.style?.flex === 1)));
  const row = summary => <>
    <SearchToolbar label={label} className="registry-list-toolbar registry-navigation-row">
      {tabs}{actions}{!tabsOnly && searches}
    </SearchToolbar>
    {!tabsOnly && (filters.length > 0 || summary) && <div className={'registry-toolbar-filters' + (className ? ' ' + className : '')}>{filters}{summary}</div>}
  </>;
  return <div className="registry-controls">
    {stats && !tabsOnly ? <RegistryStats renderToolbar={row}>{stats}</RegistryStats> : row(null)}
  </div>;
}
