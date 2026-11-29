import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { savePersonDocuments } from '../src/shared/lib/person-documents.js';
import { saveLoyaltyCards, validateLoyaltyCards } from '../src/shared/lib/loyalty.js';
import { countryName } from '../src/shared/lib/countries.js';

test('editing an employee resolves documents by person ID and preserves citizenship, Latin name and notes', () => {
  const source = readFileSync(new URL('../src/modules/clients/ui/UnifiedForms.jsx', import.meta.url), 'utf8');
  const start = source.indexOf('function ufFromClient('), end = source.indexOf('\n}', start) + 2;
  const fromClient = Function('countryName', 'ufBlankPerson', 'ufSplitName', `${source.slice(start, end)};return ufFromClient;`)(countryName, () => ({}), () => ({}));
  const result = fromClient({ id: 'employee-1', personId: 'person-1', personSource: { id: 'person-1', citizenship: 'KG', latin_surname: 'IVANOV', notes: 'Комментарий из CRM' } }, 'employee');
  assert.equal(result.personId, 'person-1'); assert.equal(result.id, 'employee-1');
  assert.equal(result.citizenship, 'Кыргызстан'); assert.equal(result.latLast, 'IVANOV'); assert.equal(result.comment, 'Комментарий из CRM');
});

test('company employee retry preserves the saved person, documents and cards instead of creating duplicates', async () => {
  const source = readFileSync(new URL('../src/modules/companies/ui/CompaniesPage.jsx', import.meta.url), 'utf8');
  const handler = source.slice(source.indexOf('const addEmployee = async'), source.indexOf('const addDepartment = async'));
  const documents = [], cards = [], employees = [], calls = [];
  let fail = true, personId, uiStaff = { employees: [] };
  const clientsApi = {
    createPerson: async body => { calls.push('create-person'); assert.ok(!('documents' in body)); return { id: 'person-1' }; },
    updatePerson: async id => { assert.equal(id, 'person-1'); calls.push('update-person'); },
    personDocuments: async () => documents,
    addPersonDocument: async (id, body) => { assert.equal(id, 'person-1'); const doc = { ...body, id: 'doc-1' }; documents.push(doc); return doc; },
    personLoyaltyCards: async () => cards,
    addPersonLoyaltyCard: async (id, body) => { const card = { ...body, id: 'card-1' }; cards.push(card); return card; },
  };
  const companiesApi = {
    companyEmployees: async () => ({ results: employees }),
    createCompanyEmployee: async (id, body) => {
      assert.equal(id, 'company-1'); assert.equal(body.person, 'person-1');
      if (fail) throw new Error('link failed');
      const emp = { ...body, id: 'employee-1' }; employees.push(emp); return emp;
    },
    updateCompanyEmployee: async (id, eid, body) => { assert.equal(eid, 'employee-1'); return { ...body, id: eid }; },
  };
  const bindings = { validateLoyaltyCards, savePersonDocuments, saveLoyaltyCards, clientsApi, companiesApi,
    personPayloadFromUnified: person => ({ surname: person.lastName, documents: [{ type: 'id_card', number: 'QA123' }] }),
    resultsOf: value => value.results || value, co: { id: 'company-1' }, toUiEmployee: value => value,
    setStaff: updater => { uiStaff = updater(uiStaff); },
  };
  const save = Function(...Object.keys(bindings), `${handler}; return addEmployee;`)(...Object.values(bindings));
  const person = { lastName: 'Тест', dept: 'department', position: 'Специалист', loyaltyCards: [{ provider: 'QA', number: '123' }] };
  const attempt = () => save({ person, initial: personId ? { personId } : null, onPersonSaved: id => { personId = id; } });
  await assert.rejects(attempt(), /link failed/);
  assert.equal(personId, 'person-1');
  fail = false;
  await attempt();
  await attempt();
  assert.deepEqual(calls, ['create-person', 'update-person', 'update-person']);
  assert.equal(documents.length, 1); assert.equal(cards.length, 1); assert.equal(employees.length, 1);
  assert.equal(uiStaff.employees.length, 1);
});
