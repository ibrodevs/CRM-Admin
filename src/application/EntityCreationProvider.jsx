import { useRef, useState } from 'react';
import { EntityCreationContext } from '../shared/ui/EntityCreationContext.jsx';
import { useWorkspace } from '../shared/workspace/context.jsx';
import { ClientCreateModal } from '../modules/clients/index.js';
import { NewOrgDrawer, OrderCreateModal } from '../modules/orders/index.js';

export function EntityCreationProvider({ children }) {
  // Keep parent forms mounted while a related entity is being created.
  // Callbacks close their own request, never whichever form is currently on top.
  const [requests, setRequests] = useState([]);
  const nextId = useRef(0);
  const workspace = useWorkspace();
  const close = id => setRequests(current => current.filter(request => request.id !== id));
  const create = (mode, onCreated) => {
    if (!['person', 'company', 'order'].includes(mode)) throw new Error('Неизвестный тип записи');
    const request = { id: ++nextId.current, mode, onCreated };
    setRequests(current => [...current, request]);
  };
  const finish = async (request, value) => {
    if (await request.onCreated?.(value) === false) return false;
    close(request.id);
  };
  return <EntityCreationContext.Provider value={create}>
    {children}
    {requests.map(request => request.mode === 'person'
      ? <ClientCreateModal key={request.id} open onClose={() => close(request.id)} onCreated={value => finish(request, value)} />
      : request.mode === 'company'
        ? <NewOrgDrawer key={request.id} open onClose={() => close(request.id)} onCreated={workspace.createCompany} onSaved={value => finish(request, value)} onSelectExisting={value => finish(request, value)} />
        : <OrderCreateModal key={request.id} open submitLabel="Создать заказ" onClose={() => close(request.id)} onCreated={value => finish(request, value)} />)}
  </EntityCreationContext.Provider>;
}
