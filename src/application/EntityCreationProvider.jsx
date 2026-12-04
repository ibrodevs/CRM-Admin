import { useRef, useState } from 'react';
import { EntityCreationContext } from '../shared/ui/EntityCreationContext.jsx';
import { useWorkspace } from '../shared/workspace/context.jsx';
import { PersonEditDrawer, ClientCreateModal } from '../modules/clients/index.js';
import { NewOrgDrawer, OrderCreateModal } from '../modules/orders/index.js';

export function EntityCreationProvider({ children }) {
  // Keep parent forms mounted while a related entity is being created.
  // Callbacks close their own request, never whichever form is currently on top.
  const [requests, setRequests] = useState([]);
  const nextId = useRef(0);
  const workspace = useWorkspace();
  const close = id => setRequests(current => current.filter(request => request.id !== id));
  const create = (mode, onCreated, options = {}) => {
    if (!['person', 'company', 'order'].includes(mode)) throw new Error('Неизвестный тип записи');
    const request = { id: ++nextId.current, mode, onCreated, options };
    setRequests(current => [...current,request]);
  };
  const finish = async (request, value) => {
    if (await request.onCreated?.(value) === false) return false;
    close(request.id);
  };
  return <EntityCreationContext.Provider value={create}>
    {children}
    {requests.map(request => request.mode === 'person'
      ? request.options.personId ? <PersonEditDrawer key={request.id} personId={request.options.personId} employmentContext={request.options.employmentContext} onClose={() => close(request.id)} onSaved={value => request.onCreated?.(value)} /> : <ClientCreateModal key={request.id} defaults={request.options.defaults} employmentContext={request.options.employmentContext} drawerWidth={request.options.width} open onClose={() => close(request.id)} onCreated={value => finish(request, value)} />
      : request.mode === 'company'
        ? <NewOrgDrawer key={request.id} defaults={request.options.defaults} open onClose={() => close(request.id)} width={request.options.width} submitLabel={request.options.company ? 'Сохранить изменения' : 'Создать и выбрать'} initial={request.options.company} onCreated={request.options.company ? body=>workspace.updateCompany(request.options.company.id,{legal_name:body.fullName,type:body.type,status:({'Действующий':'active','На паузе':'paused','Архив':'archived'})[body.status] || 'active',short_name:body.shortName,tax_id:body.inn,okpo:body.okpo,kpp:body.kpp,ogrn:body.ogrn,legal_address:body.addr,phone:body.phone,email:body.email,director:body.dir,bank_name:body.bank,vat_mode:body.vat,requires_e_sign:body.requiresESign}) : workspace.createCompany} onSaved={value => finish(request, value)} onSelectExisting={value => finish(request, value)} />
        : <OrderCreateModal key={request.id} open submitLabel="Создать заказ" onClose={() => close(request.id)} onCreated={value => finish(request, value)} />)}
  </EntityCreationContext.Provider>;
}
