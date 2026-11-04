import { chromium, expect } from '@playwright/test';
import { createServer, preview } from 'vite';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.js';
import { openStore } from '../server/store.js';

// No .env or user ledger: browser checks use an isolated, disposable local API.
const directory = await mkdtemp(path.join(tmpdir(), 'jointly-browser-'));
const staticMode = process.argv.includes('--static');
const repository = await openStore(path.join(directory, 'ledger.json'));
let apiServer, vite, browser;
try {
  apiServer = await new Promise(resolve => {
    const server = createApp({ repository, appUrl: 'http://localhost:5179' }).listen(0, '127.0.0.1', () => resolve(server));
  });
  if (staticMode) vite = await preview({ preview: { host: '127.0.0.1', port: 5179, strictPort: true } });
  else {
    vite = await createServer({ server: { host: '127.0.0.1', port: 5179, strictPort: true, proxy: { '/api': `http://127.0.0.1:${apiServer.address().port}` } } });
    await vite.listen();
  }
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1080 } });
  const failures = [];
  if (staticMode) await page.route('**/api/**', route => route.abort());
  page.on('pageerror', error => failures.push(error.message));
  const nav = name => page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name, exact: true }).click();
  await page.goto('http://localhost:5179');
  await expect(page.getByRole('heading', { name: 'Hey, Helen.' })).toBeVisible();
  await page.screenshot({ path: '/private/tmp/jointly-overview.png', fullPage: true });
  await nav('Cards');
  await expect(page.getByRole('heading', { name: 'Your cards', exact: true })).toBeVisible();
  await expect(page.locator('.card-face-bottom')).toContainText('Helen Yin');
  await expect(page.locator('.card-choice')).toHaveCount(2);
  await page.screenshot({ path: '/private/tmp/jointly-cards-desktop.png', fullPage: true });
  await nav('Groups');
  await page.getByRole('button', { name: /Home together.*Shared wallet/ }).click();
  await page.getByRole('button', { name: 'Spending rules', exact: true }).click();
  await expect(page.getByLabel('Maximum per payment')).toBeDisabled();
  await expect(page.getByText('Only Jessica Xu, the group owner, can edit these rules.')).toBeVisible();
  await nav('Groups');
  await page.getByRole('button', { name: 'New group', exact: true }).click();
  await page.getByLabel('Group name').fill('Weekend crew');
  await page.getByRole('checkbox', { name: /Andrew Xu/ }).check();
  await page.getByRole('button', { name: 'Create group & your card' }).click();
  await expect(page.getByRole('heading', { name: 'Weekend crew', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Contribute', exact: true }).click();
  await expect(page.locator('.contributor')).toContainText('Helen Yin (you)');
  await expect(page.locator('select')).toHaveCount(1); // Group choice only; no contributor impersonation.
  await page.getByLabel('Contribution amount (USD)').fill('100');
  await page.getByRole('button', { name: 'Add demo contribution' }).click();
  await expect(page.locator('.wallet-hero > strong')).toHaveText('$100.00');
  await nav('Cards');
  await expect(page.locator('.card-choice')).toHaveCount(3);
  await page.getByRole('button', { name: /Weekend crew.*Active/ }).click();
  await page.getByRole('button', { name: 'Set as default card', exact: false }).click();
  await expect(page.getByRole('button', { name: /Your default card/ })).toBeDisabled();
  await page.getByRole('button', { name: 'Deactivate card', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Activate your card to pay' })).toBeDisabled();
  await page.reload();
  await nav('Cards');
  await page.getByRole('button', { name: /Weekend crew.*Inactive/ }).click();
  await page.getByRole('button', { name: 'Activate card', exact: true }).click();
  await page.getByRole('button', { name: /Set as default card/ }).click();
  await page.getByRole('button', { name: 'View group', exact: false }).click();
  await page.getByRole('button', { name: 'Spending rules', exact: true }).click();
  await page.getByLabel('Maximum per payment').fill('20');
  await page.getByLabel('Daily limit per member').fill('30');
  await page.getByLabel('Daily limit for the wallet').fill('50');
  await page.getByLabel('Require approval for larger payments').uncheck();
  await page.getByRole('button', { name: 'Save spending rules' }).click();
  await expect(page.getByRole('status')).toContainText('Spending rules saved');
  await page.screenshot({ path: '/private/tmp/jointly-rules-desktop.png', fullPage: true });
  await nav('Cards');
  await expect(page.locator('.card-group-name')).toHaveText('Weekend crew');
  await page.getByLabel('Merchant', { exact: true }).fill('Coffee with friends');
  await page.getByLabel('Amount (USD)', { exact: true }).fill('25');
  await page.getByRole('button', { name: 'Simulate payment' }).click();
  await expect(page.locator('.payment-outcome')).toContainText('per-payment limit');
  await page.getByLabel('Amount (USD)', { exact: true }).fill('10');
  await page.getByRole('button', { name: 'Simulate payment' }).click();
  await expect(page.locator('.payment-outcome')).toContainText('$10.00 paid to Coffee with friends.');
  await expect(page.locator('.wallet-number')).toHaveText('$90.00');
  await expect(page.locator('.activity-list')).toContainText('Coffee with friends');
  await page.reload();
  await nav('Cards');
  await expect(page.locator('.card-group-name')).toHaveText('Weekend crew');
  await expect(page.locator('.wallet-number')).toHaveText('$90.00');
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole('navigation', { name: 'Main navigation' })).toBeInViewport();
  await page.screenshot({ path: '/private/tmp/jointly-cards-mobile.png', fullPage: false });
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    for (const name of ['Overview', 'Cards', 'Groups', 'Activity']) {
      await nav(name);
      const layout = await page.evaluate(() => ({ width: window.innerWidth, documentWidth: document.documentElement.scrollWidth, overflowing: [...document.querySelectorAll('main *')].filter(element => { const rect = element.getBoundingClientRect(); return rect.right > window.innerWidth + 1 && getComputedStyle(element).position !== 'absolute'; }).map(element => ({ tag: element.tagName, class: element.className, right: element.getBoundingClientRect().right })).slice(0, 15) }));
      expect(layout.documentWidth, `${name} at ${width}px: ${JSON.stringify(layout)}`).toBeLessThanOrEqual(layout.width);
    }
    await nav('Cards');
    await page.getByRole('button', { name: 'View spending rules', exact: true }).click();
    await expect(page.getByLabel('Maximum per payment')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
  expect(failures).toEqual([]);
  console.log(`${staticMode ? 'Static demo' : 'Local API'} browser checks passed: groups, privacy, self-contributions, defaults, activation, rules, payments, persistence, and 390/320px layouts.`);
  console.log('Screenshots: /private/tmp/jointly-{overview,cards-desktop,rules-desktop,cards-mobile}.png');
} finally {
  await browser?.close();
  if (staticMode && vite) await new Promise(resolve => vite.httpServer.close(resolve));
  else await vite?.close();
  if (apiServer) await new Promise(resolve => apiServer.close(resolve));
  await rm(directory, { recursive: true, force: true });
}
