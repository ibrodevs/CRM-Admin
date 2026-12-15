import { AccountingPage } from '../../modules/accounting/index.js';
import { TripsPage } from '../../modules/trips/index.js';


import { DashboardPage } from '../../modules/dashboard/index.js';
import { FlightsPage } from '../../modules/services/index.js';
import { OrdersPage } from '../../modules/orders/ui/OrdersPageEnhanced.jsx';
import { OffersPage } from '../../modules/proposals/index.js';
import { DocCenterPage, FulfillmentPage } from '../../modules/documents/index.js';
import { ReceiptEditorPage, receiptDashboardDrafts } from '../../modules/receipts/index.js';
import { FinancePage } from '../../modules/finance/index.js';
import { ReturnsPage } from '../../modules/returns/index.js';
import { NotificationsPage } from '../../modules/notifications/index.js';
import { ServiceFlow, ServicesHubPage } from '../../modules/services/index.js';
import { HotelsPage } from '../../modules/services/index.js';
import { ClientsPage } from '../../modules/clients/index.js';
import { CompaniesPage } from '../../modules/companies/index.js';
import { SuppliersPage } from '../../modules/suppliers/index.js';
import { ChatsPage } from '../../modules/chats/index.js';
import { SettingsPage } from '../../modules/settings/index.js';
import { TripCalendarPage } from '../../modules/calendar/index.js';
import { ProfilePage } from '../../modules/profile/index.js';
import { AccountSettingsPage } from '../../modules/account/index.js';
import { TasksPage } from '../../modules/tasks/index.js';
import { AuditPage } from '../../modules/audit/index.js';
import { EmployeesPage } from '../../modules/employees/index.js';
import { ItineraryPage } from '../../modules/orders/index.js';

export function RouteRenderer({ route, role, auth, orders, suppliers, workspace, navigate, createOrder, openOrder, createOrderFromPicker, openChat, intent, setIntent, addOrder, setCtxOrder, openServiceSearch, svcSearch, setSvcSearch, addSupplier, openChatThread, focusedChat, createReceiptOrder, toast }) {
  const page = (
      <>
      {route.startsWith('itinerary/') && <ItineraryPage key={route} orderId={route.split('/')[1]} onBack={() => navigate('orders')} onOpenOrder={openOrder} />}
      {route === 'employees' && <EmployeesPage companies={workspace.companies} onOpenOrder={openOrder} onOpenCompany={id => { navigate('companies'); setIntent({ type: 'open', id }); }} />}
      {route === 'audit' && <AuditPage />}
      {(route === 'trips' || route.startsWith('trips/')) && <TripsPage key={route} tripId={route.split('/')[1]} orders={orders} users={workspace.users} user={auth.user} onNavigate={navigate} onOpenOrder={openOrder} />}
      {route === 'tasks' && <TasksPage orders={orders} users={workspace.users} user={auth.user} onOpenOrder={openOrder} />}
      {route === 'dashboard' && <DashboardPage onOpenDraft={(entry) => { if(entry.proposalId){navigate('offers');setIntent({type:'open',id:entry.proposalId});} else if(entry.type==='receipt-draft'){navigate('receipts');setIntent({type:'receipt-draft',...entry});} else { window.dispatchEvent(new CustomEvent('open-work-draft',{detail:entry})); } }} extraDrafts={receiptDashboardDrafts(workspace.documents, typeof window !== 'undefined' ? window.localStorage : null, entry => { navigate('receipts'); setIntent({ type: 'receipt-draft', ...entry }); })} onOpenProposal={proposal => { navigate('offers'); setIntent({ type: 'open', id: proposal.serverId || proposal.id }); }} role={role} user={auth.user} orders={orders} orderServices={workspace.orderServices} clients={workspace.clients} companies={workspace.companies} proposals={workspace.proposals} returns={workspace.returns} chats={workspace.chats} dashboard={workspace.dashboard} calendar={workspace.calendar} finance={workspace.finance} resources={workspace.resources} incidents={workspace.integrationIncidents} slaQueue={workspace.slaQueue} currentShift={workspace.currentShift} motivationAccruals={workspace.motivationAccruals} users={workspace.users} suppliers={workspace.suppliers} onNavigate={navigate} onAddOrder={createOrder} onOpenOrder={openOrder} onCreateOrder={createOrderFromPicker} onOpenChat={openChat} onReload={() => workspace.reload()} />}
      {route === 'calendar' && <TripCalendarPage role={role} feed={workspace.calendar} orders={orders} clients={workspace.clients} companies={workspace.companies} users={workspace.users} suppliers={workspace.suppliers} onCreateOrder={workspace.createOrder} onOpenOrder={(no) => { const target = orders.find((o) => String(o.no) === String(no) || String(o.id) === String(no)); if (target) openOrder(target); else toast('Заказ не найден или недоступен', 'warn'); }} />}
      {route === 'orders' && <OrdersPage intent={intent} onConsume={() => setIntent(null)} orders={orders} clients={workspace.clients} companies={workspace.companies} addOrder={addOrder} onOrderUpdated={(order) => workspace.update('orders', (rows) => [order, ...rows.filter((row) => row.id !== order.id)])} onDetailChange={setCtxOrder} onOpenChat={openChat} onNavigate={navigate} onOpenRoute={id => navigate(`itinerary/${id}`)} currentUser={auth.user} />}
      {route === 'services' && <ServicesHubPage onNavigate={navigate} onAddOrder={createOrder} onSearch={openServiceSearch} onOpenOrder={openOrder} onCreateOrder={createOrderFromPicker} clients={workspace.clients} companies={workspace.companies} orders={orders} />}
      {route === 'flights' && <FlightsPage searchIntent={svcSearch && svcSearch.key === 'flights' ? svcSearch : null} onConsumeSearch={() => setSvcSearch(null)} orders={orders} clients={workspace.clients} companies={workspace.companies} />}
      {route === 'suppliers' && <SuppliersPage onOpenOrder={openOrder} intent={intent} onConsume={() => setIntent(null)} suppliers={suppliers} addSupplier={addSupplier} onNavigate={navigate} onOpenChat={openChatThread} />}
      {route === 'chats' && <ChatsPage clients={workspace.clients} onOpenChat={openChatThread} initialThreads={workspace.chats} focusThread={focusedChat} orders={orders} orderServices={workspace.orderServices} users={workspace.users} currentUserId={auth.user.id} onOpenOrder={openOrder} />}
      {(route === 'accounting' || route.startsWith('accounting/')) && <AccountingPage companies={workspace.companies} people={workspace.persons} suppliers={workspace.suppliers} user={auth.user} initialParty={route.split('/')[2] ? {type: route.split('/')[1], id: route.split('/')[2]} : null} />}
      {route === 'finance' && <FinancePage overview={workspace.finance} transactions={workspace.transactions} clients={workspace.clients} companies={workspace.companies} suppliers={workspace.suppliers} orders={orders} meta={workspace.meta} />}
      {route === 'documents' && <DocCenterPage documents={workspace.documents} orders={orders} />}
      {route === 'receipts' && <ReceiptEditorPage intent={intent} documents={workspace.documents} orders={orders}
        services={workspace.orderServices} companies={workspace.companies} clients={workspace.clients}
        onChanged={() => workspace.reload()} onConsume={() => setIntent(null)} onOpenOrder={openOrder} onCreateOrder={createReceiptOrder} />}
      {route === 'fulfillment' && <FulfillmentPage onOpenOrder={openOrder} orders={orders} documents={workspace.documents} returns={workspace.returns} />}
      {route === 'settings' && <SettingsPage users={workspace.users} onUsersChange={(next) => workspace.update('users', next)} />}
      {route === 'profile' && <ProfilePage user={auth.user} onNavigate={navigate} />}
      {route === 'account' && <AccountSettingsPage user={auth.user} onNavigate={navigate} />}

      {route === 'rail' && <ServiceFlow routeKey="rail" searchIntent={svcSearch && svcSearch.key === 'rail' ? svcSearch : null} onConsumeSearch={() => setSvcSearch(null)} orders={orders} clients={workspace.clients} companies={workspace.companies} services={workspace.orderServices} />}
      {route === 'hotels' && <HotelsPage orders={orders} />}
      {route === 'transfers' && <ServiceFlow routeKey="transfers" searchIntent={svcSearch && svcSearch.key === 'transfers' ? svcSearch : null} onConsumeSearch={() => setSvcSearch(null)} orders={orders} clients={workspace.clients} companies={workspace.companies} services={workspace.orderServices} />}
      {route === 'buses' && <ServiceFlow routeKey="buses" searchIntent={svcSearch && svcSearch.key === 'buses' ? svcSearch : null} onConsumeSearch={() => setSvcSearch(null)} orders={orders} clients={workspace.clients} companies={workspace.companies} services={workspace.orderServices} />}
      {route === 'tours' && <ServiceFlow routeKey="tours" searchIntent={svcSearch && svcSearch.key === 'tours' ? svcSearch : null} onConsumeSearch={() => setSvcSearch(null)} orders={orders} clients={workspace.clients} companies={workspace.companies} services={workspace.orderServices} />}

      {route === 'clients' && <ClientsPage initialClients={workspace.clients} orders={orders} onOpenCompany={(id) => { setIntent({ type: 'open', id }); navigate('companies'); }} onOpenChat={openChatThread} onClientsChange={(next) => workspace.update('clients', next)} onOpenOrder={openOrder} onCreateOrder={createOrder} intent={intent} onConsume={() => setIntent(null)} />}
      {route === 'companies' && <CompaniesPage initialCompanies={workspace.companies} orders={orders} onOpenChat={openChatThread} onCompaniesChange={(next) => workspace.update('companies', next)} onOpenOrder={openOrder} onCreateOrder={createOrder} intent={intent} onConsume={() => setIntent(null)} />}
      {route === 'offers' && <OffersPage proposals={workspace.proposals} orders={orders} onOpenOrder={openOrder} intent={intent} onConsume={() => setIntent(null)}
        onChanged={(proposal) => workspace.update('proposals', (current) => [
          proposal,
          ...current.filter((item) => String(item.serverId) !== String(proposal.serverId)),
        ])} />}
      {route === 'notifications' && <NotificationsPage notifications={workspace.notifications} orders={orders} onChange={(next) => workspace.update('notifications', next)} onNavigate={navigate} onOpenOrder={openOrder} />}
      {route === 'returns' && <ReturnsPage cases={workspace.returns} orders={orders} onOpenOrder={openOrder} />}
      </>
  );
  return page;
}
