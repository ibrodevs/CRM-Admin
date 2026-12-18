import { RegistryWorkspace } from '../../shared/drafts/RegistryWorkspace.jsx';
import { DraftSaveWarning } from '../../shared/drafts/Drafts.jsx';
import { ORDER_OPS_SECTIONS, SERVICE_KEYS } from '../../shared/constants/navigation.js';
import { NAV_ITEMS } from '../routing/navigation.js';
import { NavGroup, Sidebar, ProfileCard } from './Sidebar.jsx';
import { Topbar } from '../../shared/ui/Topbar.jsx';

function AppShell({ route, onNavigate, onLogout, role, user, topbar, overlays, children, sidebarCollapsed, onToggleSidebar, navigationCounts = {} }) {
  return (
    <div className="app">
      <Sidebar route={route} onNavigate={onNavigate} onLogout={onLogout} role={role} user={user} collapsed={sidebarCollapsed} counts={navigationCounts} onToggleCollapse={onToggleSidebar} />
      <main className="main scroll">
        {topbar}
        <DraftSaveWarning />
        {['chats','trips','accounting','dashboard','itinerary','employees','tasks','audit','calendar','services','offers','receipts','orders','clients','companies','suppliers','returns','flights','rail','transfers','buses','tours','notifications','finance','documents','settings'].includes(route.split('/')[0]) ? children : <RegistryWorkspace key={route} route={route}>{children}</RegistryWorkspace>}
      </main>
      {overlays}
    </div>
  );
}

Object.assign(window, { NAV_ITEMS, SERVICE_KEYS, ORDER_OPS_SECTIONS, NavGroup, Sidebar, ProfileCard, AppShell, Topbar });

export { AppShell };
export { NAV_ITEMS } from '../routing/navigation.js';
export { ORDER_OPS_SECTIONS } from '../../shared/constants/navigation.js';
export { SERVICE_KEYS } from '../../shared/constants/navigation.js';
export { NavGroup } from './Sidebar.jsx';
export { Sidebar } from './Sidebar.jsx';
export { ProfileCard } from './Sidebar.jsx';
export { Topbar } from '../../shared/ui/Topbar.jsx';
