// Verifică faptul că aplicația pornește fără internet (service worker): node e2e/offline.mjs [url]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const URL = process.argv[2] || 'http://localhost:4173/';
const browser = await chromium.launch();
const ctx = await browser.newContext();
const page = await ctx.newPage();
await page.goto(URL);
await page.evaluate(() => navigator.serviceWorker.ready);
await page.waitForTimeout(500);
await ctx.setOffline(true);
await page.reload();
const ok = await page.getByRole('button', { name: '+ Tablou nou' }).isVisible();
console.log(ok ? '✓ merge offline' : 'EȘEC: nu merge offline');
await browser.close();
process.exit(ok ? 0 : 1);
