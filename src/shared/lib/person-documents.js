import { resultsOf } from '../api/client.js';

// A person can already be saved when a document request fails. Retrying the
// form must add only missing documents, keeping existing document IDs intact.
export async function savePersonDocuments(api, personId, documents = []) {
  for (const doc of documents.filter(row => row.id && row._changed)) {
    const { id, _changed, ...body } = doc;
    await api.updatePersonDocument(personId, id, body);
  }
  const added = documents.filter(doc => !doc.id && String(doc.number || '').trim());
  if (!added.length) return;
  const existing = [...resultsOf(await api.personDocuments(personId))];
  const number = value => String(value || '').replace(/\s+/g, '').toUpperCase();
  for (const doc of added) {
    if (existing.some(row => row.type === doc.type && number(row.number_masked || row.number) === number(doc.number))) continue;
    existing.push(await api.addPersonDocument(personId, doc));
  }
}
