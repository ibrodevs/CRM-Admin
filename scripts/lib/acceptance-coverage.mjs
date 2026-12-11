import assert from 'node:assert/strict';

export function assertAcceptanceCoverage(matrix, cases, scenarioIds) {
  assert.deepEqual(matrix.map(row => row.number), Array.from({ length: 33 }, (_, index) => index + 1), 'Every original requirement must be accounted for exactly once');
  assert.equal(new Set(cases.map(row => row.id)).size, cases.length, 'Duplicate results cannot substitute for a missing scenario');
  assert.deepEqual(cases.map(row => row.id).sort(), [...scenarioIds].sort(), 'Missing or unexpected acceptance scenarios');
  assert.ok(cases.every(row => row.status === 'passed'), 'Failed, skipped or incomplete scenarios block publication');
  const passed = new Set(cases.map(row => row.id));
  for (const row of matrix) {
    assert.ok(row.browser.length + row.contracts.length > 0, `Requirement ${row.number} has no verification`);
    for (const id of row.browser) assert.ok(passed.has(id), `Requirement ${row.number}: ${id} did not pass`);
  }
}
