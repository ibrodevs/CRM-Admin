import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { assertAcceptanceCoverage } from '../scripts/lib/acceptance-coverage.mjs';
import { scenarios } from './acceptance/scenarios.mjs';

const matrix = JSON.parse(await readFile(new URL('./acceptance/requirements.json', import.meta.url)));
const ids = Object.keys(scenarios);
const green = ids.map(id => ({ id, status: 'passed' }));

test('all 33 correction requirements map to existing acceptance scenarios and contract suites', async () => {
  assertAcceptanceCoverage(matrix, green, ids);
  for (const row of matrix) for (const file of row.contracts) await readFile(new URL(`./${file}`, import.meta.url));
});
test('an absent browser result blocks publication', () => assert.throws(() => assertAcceptanceCoverage(matrix, green.slice(1), ids)));
test('a skipped browser check cannot produce a green release report', () => assert.throws(() => assertAcceptanceCoverage(matrix, green.map((row, index) => index ? row : { ...row, status: 'skipped' }), ids)));
test('a failed browser check blocks publication even when the matrix references other scenarios', () => assert.throws(() => assertAcceptanceCoverage(matrix, green.map((row, index) => index ? row : { ...row, status: 'failed' }), ids)));
test('duplicate results and missing requirement numbers cannot pass the release gate', () => {
  assert.throws(() => assertAcceptanceCoverage(matrix, [green[1], ...green.slice(1)], ids));
  assert.throws(() => assertAcceptanceCoverage(matrix.slice(1), green, ids));
});
