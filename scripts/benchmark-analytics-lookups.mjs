import { chromium } from '@playwright/test';
import { readFile, writeFile } from 'node:fs/promises';
import { stripTypeScriptTypes } from 'node:module';
import assert from 'node:assert/strict';
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const results = [];
const compile = async path => stripTypeScriptTypes(await readFile(path, 'utf8'))
  .replace(/^import .*;\r?$/gm, '').replace(/^export /gm, '');
const actualClientCode = (await compile('src/lib/analytics-client.ts')) + '\n' +
  (await compile('src/lib/api-client.ts')) + '\n' + (await compile('src/lib/lookup-cache.ts'));
const sampleFixture = new Function((await compile('src/lib/sample.ts')) + '; return sample;')();
try {
  for (const cpu of [1, 4]) {
    for (const mode of ['disabled', 'consented']) {
      const context = await browser.newContext({ viewport: { width: cpu === 1 ? 1440 : 390, height: 900 } });
      if (mode === 'consented') await context.addCookies([{ name: 'convocab-analytics-consent', value: 'allow', domain: '127.0.0.1', path: '/' }]);
      if (mode === 'consented') await context.addInitScript(() => localStorage.setItem('convocab-analytics-choice', 'allow'));
      let telemetryPending = 0;
      // Intentionally leave every analytics request unanswered throughout the test.
      await context.route('**/api/analytics', () => { telemetryPending++; });
      const page = await context.newPage();
      const cdp = await context.newCDPSession(page);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
      await page.goto(`http://127.0.0.1:${mode === 'disabled' ? 3005 : 3004}/learn`);
      // Provision fixed transcript data through a mocked import, independent of
      // the removed sample entry point and real provider/network availability.
      await page.route('**/api/guest/session', route => route.fulfill({ json: { expiresAt: new Date(Date.now() + 86400000).toISOString() } }));
      await page.route('**/api/youtube', route => route.fulfill({ json: sampleFixture }));
      await page.getByRole('button', { name: 'Import YouTube video', exact: true }).click();
      await page.getByRole('textbox', { name: 'YouTube video URL' }).fill('https://www.youtube.com/watch?v=abcdefghijk');
      await page.getByRole('dialog').locator('form').evaluate(form => form.requestSubmit());
      await page.locator('.transcript-lines').waitFor();
      const panelMs = [];
      for (let i = 0; i < 10; i++) {
        const elapsed = await page.locator('.transcript-lines .segment-text').first().evaluate(async element => {
          const range = document.createRange(); range.setStart(element.firstChild, 0); range.setEnd(element.firstChild, 2);
          const selected = window.getSelection(); selected.removeAllRanges(); selected.addRange(range);
          const start = performance.now();
          return new Promise(resolve => {
            const check = () => {
              const dialog = document.querySelector('[role="dialog"][aria-labelledby="lookup-panel-title"]');
              if (dialog) requestAnimationFrame(() => resolve(performance.now() - start));
              else requestAnimationFrame(check);
            };
            element.dispatchEvent(new MouseEvent('mouseup', { bubbles: true })); check();
          });
        });
        panelMs.push(elapsed);
        await page.getByRole('button', { name: 'Close lookup', exact: true }).click();
      }
      results.push({ cpu, mode, kind: 'actual-sample-lookup-panel', timings: panelMs, telemetryPending });
      await context.close();

      // Controlled API latency isolates the actual request/cache/tracker code from
      // Gemini, authentication and Mongo latency. It is not a live provider benchmark.
      const isolated = await browser.newContext();
      let pending = 0, calls = 0;
      await isolated.route('**/__analytics-benchmark', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Local benchmark</title>' }));
      await isolated.route('**/api/analytics', () => { pending++; });
      await isolated.route('**/api/lookup', async route => {
        calls++; await new Promise(resolve => setTimeout(resolve, 500));
        await route.fulfill({ json: { meaning: 'Hello', pinyin: 'nǐ hǎo' } });
      });
      const isolatedPage = await isolated.newPage();
      const isolatedCdp = await isolated.newCDPSession(isolatedPage);
      await isolatedCdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
      await isolatedPage.goto('http://127.0.0.1:3004/__analytics-benchmark');
      await isolatedPage.addScriptTag({ content: `(() => { ${actualClientCode}\nwindow.__lookupBench = { api, createLookupCache, beginAnalyticsPage, trackAnalytics, flushAnalytics }; })();` });
      const timings = await isolatedPage.evaluate(async mode => {
        const b = window.__lookupBench;
        if (mode === 'consented') { localStorage.setItem('convocab-analytics-choice', 'allow'); b.beginAnalyticsPage('/learn'); }
        const cache = b.createLookupCache(); const fresh = [], cached = [];
        for (let i = 0; i < 10; i++) {
          const start = performance.now(); b.trackAnalytics('lookup_requested');
          const result = await cache.get(String(i), () => b.api('lookup', { text: '你好' }));
          b.trackAnalytics('translation_received'); b.flushAnalytics();
          fresh.push(performance.now() - start);
          if (result.meaning !== 'Hello') throw new Error('Unexpected lookup');
          const cachedStart = performance.now();
          await cache.get(String(i), () => { throw new Error('Cache miss'); });
          cached.push(performance.now() - cachedStart);
        }
        return { fresh, cached };
      }, mode);
      assert.equal(calls, 10);
      if (mode === 'consented') assert(pending > 0);
      assert(Math.max(...timings.fresh) < 2000, 'Lookup was delayed unexpectedly');
      results.push({ cpu, mode, kind: 'actual-client-controlled-500ms-api', ...timings, telemetryPending: pending, lookupCalls: calls });
      await isolated.close();
      console.log(`CPU ${cpu}x ${mode}: panel and controlled API completed with stalled telemetry`);
    }
  }
  await writeFile('docs/analytics-lookup-performance.json', JSON.stringify({ checkedAt: new Date().toISOString(), results }, null, 2));
} finally { await browser.close(); }
