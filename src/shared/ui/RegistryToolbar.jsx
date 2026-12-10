import { RegistryStats } from './RegistryStats.jsx';
import { SearchToolbar } from './SearchToolbar.jsx';

// All list navigation, reference totals and filters share the same row.
// Expanded totals remain in normal flow below that row.
export function RegistryToolbar({ tabs, stats, tabsOnly = false, children, actions, label = 'Поиск и фильтры', className = '' }) {
  const row = summary => <SearchToolbar label={label} className={'registry-list-toolbar' + (className ? ' ' + className : '')}>
    {tabs}{!tabsOnly && summary}{!tabsOnly && children}{actions}
  </SearchToolbar>;
  return <div className="registry-controls">
    {stats && !tabsOnly ? <RegistryStats renderToolbar={row}>{stats}</RegistryStats> : row(null)}
  </div>;
}
