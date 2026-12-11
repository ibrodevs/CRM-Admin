import { chromium } from 'playwright-core';
import { existsSync } from 'node:fs';

export async function launchBrowser() {
  if (process.env.CRM_TEST_BROWSER) return chromium.launch({ executablePath: process.env.CRM_TEST_BROWSER, headless: true });
  if (process.platform === 'darwin' && existsSync('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')) return chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
  if (process.platform === 'linux') {
    const { default: portable } = await import('@sparticuz/chromium');
    // Minimal build images default to the C locale. Chromium then replaces
    // Cyrillic download names with "download", irrespective of the HTML name.
    return chromium.launch({ executablePath: await portable.executablePath(), args: portable.args, headless: true, env: { ...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8' } });
  }
  return chromium.launch({ headless: true });
}
