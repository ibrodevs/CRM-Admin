import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { startAcceptanceServer } from './acceptance-server.mjs';
import { launchBrowser } from '../test/acceptance/browser.mjs';
import { installFixtures, ids } from '../test/acceptance/fixtures.mjs';
import { scenarios } from '../test/acceptance/scenarios.mjs';
import { assertAcceptanceCoverage } from './lib/acceptance-coverage.mjs';

const destination = 'test-results/acceptance';
await mkdir(destination, { recursive: true });
const report = { startedAt: new Date().toISOString(), commit: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(), buildId: (await readFile('.next/BUILD_ID', 'utf8')).trim(), cases: [] };
report.passed = false;
report.workingTreeDirty = Boolean(execFileSync('git', ['status', '--porcelain', '--untracked-files=no'], { encoding: 'utf8' }).trim());
report.buildManifestHash = createHash('sha256').update(await readFile('.next/build-manifest.json')).digest('hex');
await writeFile(`${destination}/report.json`, JSON.stringify(report, null, 2));
let browser, server;
try {
  server = await startAcceptanceServer();
  for (const [id, run] of Object.entries(scenarios)) {
    // Portable headless Chromium runs in a single process. Closing an isolated
    // context can terminate that process; never reuse it for the next scenario.
    browser = await launchBrowser();
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'ru-RU', timezoneId: 'Asia/Bishkek', reducedMotion: 'reduce', acceptDownloads: true });
    const fixture = await installFixtures(context, server.baseURL), page = await context.newPage();
    page.setDefaultTimeout(12000);
    const errors = [], started = Date.now();
    page.on('pageerror', error => errors.push(error.message));
    const nav = async name => { await page.locator('.sidebar .nav-item').and(page.getByTitle(name, { exact: true })).click(); };
    try {
      await page.goto(server.baseURL, { waitUntil: 'networkidle', timeout: 60000 });
      await page.getByRole('heading', { name: /Добрый день/ }).waitFor();
      await run({ page, context, fixture, nav, ids, destination });
      assert.deepEqual(fixture.unknown, [], 'Unexpected API/provider requests: add an explicit contract fixture, never a blanket empty response');
      assert.deepEqual(errors, [], 'Uncaught browser errors');
      report.cases.push({ id, status: 'passed', durationMs: Date.now() - started });
      console.log(`PASS ${id}`);
    } catch (error) {
      await page.screenshot({ animations: 'disabled', path: `${destination}/${id}-failure.png`, fullPage: true }).catch(() => {});
      report.cases.push({ id, status: 'failed', message: error.stack, browserErrors: errors, unknownRequests: fixture.unknown, requests: fixture.requests.map(({ path, method }) => ({ path, method })), durationMs: Date.now() - started });
      console.error(`FAIL ${id}: ${error.message}`);
    } finally { await browser.close(); browser = undefined; }
    await writeFile(`${destination}/report.json`, JSON.stringify(report, null, 2));
  }
  const matrix = JSON.parse(await readFile('test/acceptance/requirements.json', 'utf8'));
  assertAcceptanceCoverage(matrix, report.cases, Object.keys(scenarios));
  for (const row of matrix) {
    for (const file of row.contracts) await readFile(`test/${file}`);
  }
  report.passed = true;
} catch (error) { report.passed = false; report.error = error.stack; process.exitCode = 1; console.error(error.message); }
finally {
  report.finishedAt = new Date().toISOString();
  report.requirementsHash = createHash('sha256').update(await readFile('test/acceptance/requirements.json')).digest('hex');
  await writeFile(`${destination}/report.json`, JSON.stringify(report, null, 2));
  await browser?.close(); await server?.stop();
}
