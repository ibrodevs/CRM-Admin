import assert from 'node:assert/strict';
import test from 'node:test';
import { receiptRegistryHasPrice } from '../src/modules/receipts/model/registry-price.js';

test('missing voucher price stays unknown despite derived zero totals and empty fee fields', () => {
  assert.equal(receiptRegistryHasPrice({ total: null, fare: null, supplierCost: '', ticketCost: '', reservedSeatCost: '', originalTotal: 0, taxes: 0, fees: 0 }, 0), false);
});

test('explicit zero supplier or customer price remains a real zero price', () => {
  for (const key of ['total', 'fare', 'supplierCost', 'ticketCost', 'reservedSeatCost']) {
    assert.equal(receiptRegistryHasPrice({ [key]: 0 }, 0), true, key);
    assert.equal(receiptRegistryHasPrice({ [key]: '0.00' }, 0), true, key);
  }
});

test('a known total remains visible after fees or a full discount', () => {
  assert.equal(receiptRegistryHasPrice({ fees: 500 }, 500), true);
  assert.equal(receiptRegistryHasPrice({ fare: 1000, discount: 1000 }, 0), true);
  assert.equal(receiptRegistryHasPrice({}, -500), true);
});

test('blank and invalid monetary input cannot claim an existing price', () => {
  for (const value of [undefined, null, '', ' ', 'нет', Number.NaN, Infinity]) {
    assert.equal(receiptRegistryHasPrice({ total: value }, 0), false);
  }
});
