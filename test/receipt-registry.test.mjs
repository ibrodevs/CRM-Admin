import test from 'node:test';
import assert from 'node:assert/strict';
import { toLegacyDocument } from '../src/legacy/adapters/legacy-adapters.js';
import { isReceiptEditorDocument } from '../src/modules/receipts/model/registry.js';
test('a persisted aviation receipt remains visible after the real API-to-UI mapping', () => {
 const mapped=toLegacyDocument({id:'test-document',kind:'itinerary_receipt',title:'Маршрутная квитанция',status:'generated',metadata:{receipt_import:{stage:'confirmed',service_kind:'avia'}}});
 assert.equal(mapped.type,'Маршрут-квитанция');
 assert.equal(isReceiptEditorDocument(mapped),true);
 assert.equal(isReceiptEditorDocument({type:'Маршрутная квитанция'}),true);
 assert.equal(isReceiptEditorDocument(toLegacyDocument({id:'contract',kind:'contract'})),false);
});
