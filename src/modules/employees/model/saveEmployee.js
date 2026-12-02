import { clientsApi } from '../../clients/api.js';
import { personPayloadFromUnified } from '../../clients/index.js';
import { companiesApi } from '../../companies/api.js';
import { savePersonDocuments } from '../../../shared/lib/person-documents.js';
import { saveLoyaltyCards, validateLoyaltyCards } from '../../../shared/lib/loyalty.js';
import { resultsOf } from '../../../shared/api/client.js';

// Keep the same person/document workflow as the company editor. If a later
// request fails, the editor retains the saved person ID for a safe retry.
export async function saveEmployee(companyId, { person, initial, onPersonSaved }) {
  validateLoyaltyCards(person.loyaltyCards);
  const { documents, ...payload } = personPayloadFromUnified(person);
  let personId = initial?.personId || initial?.person;
  if (personId) await clientsApi.updatePerson(personId, payload);
  else personId = (await clientsApi.createPerson(payload)).id;
  onPersonSaved(personId);
  await savePersonDocuments(clientsApi, personId, documents);
  await saveLoyaltyCards(clientsApi, personId, person.loyaltyCards);
  const existing = initial?.id ? initial : resultsOf(await companiesApi.companyEmployees(companyId)).find(row => row.person === personId);
  const body = { person: personId, department: person.dept || null, position: person.position || '', status: initial?.status || 'active' };
  return existing?.id ? companiesApi.updateCompanyEmployee(companyId, existing.id, body) : companiesApi.createCompanyEmployee(companyId, body);
}
