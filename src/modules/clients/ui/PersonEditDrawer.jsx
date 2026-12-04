import { useEffect, useState } from 'react';
import { companiesApi } from '../../companies/api.js';
import { Field } from '../../../shared/ui/Field.jsx';
import { Input } from '../../../shared/ui/Input.jsx';
import { Combobox } from '../../../shared/ui/Combobox.jsx';
import { clientsApi } from '../api.js';
import { UnifiedPersonDrawer, ufFromClient } from './UnifiedForms.jsx';
import { personPayloadFromUnified } from './ClientsPage.jsx';
import { Drawer } from '../../../shared/ui/Overlays.jsx';
import { Button } from '../../../shared/ui/Button.jsx';
import { ufDateIso } from '../../../shared/ui/UnifiedDateField.jsx';
import { savePersonDocuments } from '../../../shared/lib/person-documents.js';
import { saveLoyaltyCards, validateLoyaltyCards } from '../../../shared/lib/loyalty.js';

// Edit the actual person (not a client profile or employee ID) above the current workflow.
export function PersonEditDrawer({ personId, onClose, onSaved, employmentContext, requireBirthDate = false }) {
  const [employment,setEmployment]=useState(employmentContext || {});
  const [person, setPerson] = useState(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setPerson(null); setError('');
    clientsApi.person(personId, controller.signal).then(value => {
      if (!controller.signal.aborted) setPerson(value);
    }).catch(err => { if (!controller.signal.aborted) setError(err.message || 'Не удалось загрузить карточку пассажира'); });
    return () => controller.abort();
  }, [personId, retry]);
  if (!person || String(person.id) !== String(personId)) return <Drawer open title="Карточка пассажира" width="min(600px,100vw)" showDraftNotice={false} onClose={onClose}
    footer={<Button variant="secondary" onClick={onClose}>Закрыть</Button>}>
    {error ? <div role="alert"><p>{error}</p><Button variant="secondary" onClick={() => setRetry(value => value + 1)}>Повторить загрузку</Button></div> : <p role="status">Загружаем данные пассажира…</p>}
  </Drawer>;
  const card = { id: person.id, personId: person.id, name: person.full_name || [person.surname, person.given_name, person.middle_name].filter(Boolean).join(' '),
    dob: person.birth_date || '', citizenship: person.citizenship || '', phone: person.phone || '', phone2: person.secondary_phone || '', email: person.email || '', city: person.city || '', source: person };
  const initial = { ...ufFromClient(card, 'person'), kind: 'person', lastName: person.surname || '', firstName: person.given_name || '', middleName: person.middle_name || '', travelPreferences:person.travel_preferences || {} };
  const save = async form => {
    validateLoyaltyCards(form.loyaltyCards);
    const { documents, ...body } = personPayloadFromUnified(form);
    const saved = await clientsApi.updatePerson(personId, { ...body, latin_middle_name: form.latMiddle?.trim() || '' });
    await savePersonDocuments(clientsApi, personId, documents);
    await saveLoyaltyCards(clientsApi, personId, form.loyaltyCards);
    let savedEmployment;
    if(employmentContext?.id&&employmentContext?.company_id)savedEmployment=await companiesApi.updateCompanyEmployee(employmentContext.company_id,employmentContext.id,{department:employment.department_id || null,position:employment.position || '',personnel_number:employment.personnel_number || '',category:employment.category || ''});
    const refreshed = await clientsApi.person(personId);
    await onSaved?.({...refreshed,...(employmentContext?{peopleEmployment:{...employment,policy_context:savedEmployment?.policy_context}}:{})});
    onClose();
  };
  return <UnifiedPersonDrawer open company={employmentContext?{id:employmentContext.company_id,name:employmentContext.label}:undefined} externallyDirty={JSON.stringify(employment)!==JSON.stringify(employmentContext || {})} kind="person" mode="edit" title="Карточка пассажира" initial={initial} validate={form => requireBirthDate && !ufDateIso(form.dob) ? {dob:'Укажите дату рождения перед поиском услуг'} : {}} showLoyalty showDraftNotice={false} onClose={onClose} onSave={save}>{employmentContext?.id&&<details className="uf-person-section" open><summary>Организация и подразделение</summary><div><p>{employmentContext.label}</p><div className="form-grid"><Field label="Подразделение"><Combobox value={employment.department_id || ''} options={[{value:'',label:'Без подразделения'},...(employmentContext.departments || []).map(row=>({value:String(row.id),label:row.name}))]} onChange={next=>setEmployment(old=>({...old,department_id:next}))} /></Field><Field label="Должность"><Input value={employment.position || ''} onChange={e=>setEmployment(old=>({...old,position:e.target.value}))} /></Field><Field label="Категория сотрудника"><Input maxLength={100} value={employment.category || ''} onChange={e=>setEmployment(old=>({...old,category:e.target.value}))} /></Field><Field label="Табельный номер"><Input maxLength={32} value={employment.personnel_number || ''} onChange={e=>setEmployment(old=>({...old,personnel_number:e.target.value}))} /></Field></div></div></details>}<p className="people-picker-hint">Изменения сохраняются в карточке CRM. Уже оформленные билеты и документы не меняются; при действующей брони корректировку нужно согласовать с поставщиком.</p></UnifiedPersonDrawer>;
}
