import test from 'node:test';
import assert from 'node:assert/strict';
import { savePersonDocuments } from '../src/shared/lib/person-documents.js';

test('retry after a partial document failure preserves existing records and adds only the missing document', async () => {
  const stored = [{ id: 'existing', type: 'foreign_passport', number_masked: 'AB 123' }];
  const calls = [];
  let fail = true;
  const api = {
    personDocuments: async id => { assert.equal(id, 'person'); return { results: stored }; },
    addPersonDocument: async (id, doc) => {
      calls.push(doc.number);
      if (doc.number === 'CD789' && fail) throw new Error('temporary failure');
      const saved = { ...doc, id: 'saved-' + doc.number }; stored.push(saved); return saved;
    },
  };
  const docs = [{ id: 'existing' }, { type: 'foreign_passport', number: 'ab123' }, { type: 'id_card', number: 'CD456' }, { type: 'visa', number: 'CD789' }];
  await assert.rejects(savePersonDocuments(api, 'person', docs), /temporary failure/);
  fail = false;
  await savePersonDocuments(api, 'person', docs);
  assert.deepEqual(calls, ['CD456', 'CD789', 'CD789']);
  assert.deepEqual(stored.map(doc => doc.id), ['existing', 'saved-CD456', 'saved-CD789']);
});

test('a form containing only saved or empty documents makes no write or lookup requests', async () => {
  await savePersonDocuments({}, 'person', [{ id: 'saved' }, { type: 'visa', number: ' ' }]);
});

test('explicit document edits and archives call the scoped endpoint without deleting omitted records',async()=>{
 const calls=[];
 await savePersonDocuments({updatePersonDocument:async(...args)=>calls.push(args)},'person',[{id:'kept'},{id:'archived',_changed:true,status:'archived'}]);
 assert.deepEqual(calls,[['person','archived',{status:'archived'}]]);
});
