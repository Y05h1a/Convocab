// Start the same production build on ports 3004 (ANALYTICS_ENABLED=true)
// and 3005 (false), both LOCAL_PREVIEW=true. No paid APIs or Mongo writes.
import { chromium } from '@playwright/test';
import { readFile, writeFile } from 'node:fs/promises';
import { stripTypeScriptTypes } from 'node:module';
import assert from 'node:assert/strict';
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const results = [];
const profiles = [{ name: 'desktop', width: 1440, height: 900, cpu: 1 },
  { name: 'mobile-4x', width: 390, height: 844, cpu: 4 }];
const modes = ['disabled', 'prompt', 'consented'];
async function setup(profile, mode) {
  const context = await browser.newContext({ viewport: { width: profile.width, height: profile.height } });
  if (mode === 'consented') await context.addCookies([{ name: 'convocab-analytics-consent', value: 'allow', domain: '127.0.0.1', path: '/' }]);
  await context.addInitScript(({ mode }) => {
    if (mode === 'consented') localStorage.setItem('convocab-analytics-choice', 'allow');
    window.__metrics = { lcp: 0, cls: 0, longMs: 0 };
    new PerformanceObserver(list => { for (const entry of list.getEntries()) { window.__metrics.lcp = entry.startTime; window.__metrics.lcpElement = entry.element?.tagName + '.' + entry.element?.className; } }).observe({ type: 'largest-contentful-paint', buffered: true });
    new PerformanceObserver(list => { for (const entry of list.getEntries()) if (!entry.hadRecentInput) window.__metrics.cls += entry.value; }).observe({ type: 'layout-shift', buffered: true });
    new PerformanceObserver(list => { for (const entry of list.getEntries()) window.__metrics.longMs += entry.duration; }).observe({ type: 'longtask', buffered: true });
  }, { mode });
  let analyticsBytes = 0, analyticsRequests = 0;
  await context.route('**/api/analytics', async route => {
    analyticsRequests++; analyticsBytes += Buffer.byteLength(route.request().postData() || '');
    await route.fulfill({ status: 204 });
  });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send('Network.enable'); await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: profile.cpu });
  if (profile.cpu > 1) await cdp.send('Network.emulateNetworkConditions', {
    offline: false, latency: 40, downloadThroughput: 200000, uploadThroughput: 100000,
  });
  return { context, page, counts: () => ({ analyticsBytes, analyticsRequests }) };
}
try {
  // Warm both app servers, but each measured visit uses a fresh browser context/cache.
  for (const port of [3004, 3005]) for (const path of ['/', '/learn']) await fetch(`http://127.0.0.1:${port}${path}`);
  for (const profile of profiles) {
    for (const path of ['/', '/learn']) {
      for (let round = 0; round < 5; round++) {
        // Rotate order rather than timing all disabled visits first.
        const order = [...modes.slice(round % 3), ...modes.slice(0, round % 3)];
        for (const mode of order) {
          const { context, page, counts } = await setup(profile, mode);
          const port = mode === 'disabled' ? 3005 : 3004;
          await page.goto(`http://127.0.0.1:${port}${path}`);
          await page.waitForLoadState('networkidle');
          await page.waitForTimeout(250);
          if (mode === 'prompt') await page.getByRole('button', { name: 'Allow usage analytics' }).waitFor();
          if (mode === 'disabled') assert.equal(await page.locator('.analytics-choice').count(), 0);
          if (mode === 'consented') await page.getByRole('button', { name: /Usage analytics.*Allowed/ }).first().waitFor();
          const metrics = await page.evaluate(() => {
            const nav = performance.getEntriesByType('navigation')[0];
            const scripts = performance.getEntriesByType('resource').filter(e => e.initiatorType === 'script');
            return { ...window.__metrics, dcl: nav.domContentLoadedEventEnd,
              fcp: performance.getEntriesByName('first-contentful-paint')[0]?.startTime,
              decodedJs: scripts.reduce((sum, e) => sum + e.decodedBodySize, 0) };
          });
          results.push({ profile: profile.name, path, mode, round, ...metrics, ...counts() });
          if (round === 0 && mode === 'prompt') {
            const label = profile.cpu === 1 ? 'desktop' : 'mobile';
            await page.screenshot({ path: `docs/images/analytics-consent-${path === '/' ? 'landing' : 'learn'}-${label}.png` });
            assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
            const box = await page.locator('.analytics-choice-panel').boundingBox();
            assert(box && box.x >= 0 && box.y >= 0 && box.y + box.height <= profile.height);
          }
          await context.close();
        }
        console.log(`${profile.name} ${path} round ${round + 1}/5 complete`);
      }
    }
  }
  await writeFile('docs/analytics-performance-results.json', JSON.stringify({ checkedAt: new Date().toISOString(), pageLoads: results }, null, 2));
} finally { await browser.close(); }
