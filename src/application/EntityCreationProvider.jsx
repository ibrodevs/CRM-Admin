import { useState } from 'react';
import { EntityCreationContext } from '../shared/ui/EntityCreationContext.jsx';
import { useWorkspace } from '../shared/workspace/context.jsx';
import { ClientCreateModal } from '../modules/clients/index.js';
import { NewOrgDrawer, OrderCreateModal } from '../modules/orders/index.js';

export function EntityCreationProvider({ children }) {
  const [request, setRequest] = useState(null);
  const workspace = useWorkspace();
  const close = () => setRequest(null);
  const finish = value => { request?.onCreated(value); close(); };
  return <EntityCreationContext.Provider value={(mode,onCreated) => setRequest({mode,onCreated})}>
    {children}
    {request?.mode === 'person' && <ClientCreateModal open onClose={close} onCreated={finish} />}
    {request?.mode === 'company' && <NewOrgDrawer open onClose={close} onCreated={async draft => { const company=await workspace.createCompany(draft);finish(company);return company; }} />}
    {request?.mode === 'order' && <OrderCreateModal open submitLabel="Создать заказ" onClose={close} onCreated={finish} />}
  </EntityCreationContext.Provider>;
}
