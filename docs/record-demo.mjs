// Records a ~1 minute demo of the newest Jointly features against a throwaway, freshly seeded ledger.
// Run from the repo root: node <this file> <output.webm>
const repo = process.cwd();
const { chromium } = await import(`${repo}/node_modules/@playwright/test/index.mjs`);
const { createServer } = await import(`${repo}/node_modules/vite/dist/node/index.js`);
const { createApp } = await import(`${repo}/server/app.js`);
const { openStore } = await import(`${repo}/server/store.js`);
import { mkdtemp, rm, rename } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

const output = path.resolve(process.argv[2] || 'jointly-demo.webm');
const directory = await mkdtemp(path.join(tmpdir(), 'jointly-demo-'));
const repository = await openStore(path.join(directory, 'ledger.json'));
const size = { width: 1440, height: 900 };
let api, vite, browser;
try {
  api = await new Promise(resolve => { const s = createApp({ repository, appUrl: 'http://localhost:5180' }).listen(0, '127.0.0.1', () => resolve(s)); });
  vite = await createServer({ root: repo, logLevel: 'error', server: { host: '127.0.0.1', port: 5180, strictPort: true, proxy: { '/api': `http://127.0.0.1:${api.address().port}` } } });
  await vite.listen();
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  const context = await browser.newContext({ viewport: size, deviceScaleFactor: 1, recordVideo: { dir: directory, size } });
  // A visible cursor and a caption bar, since headless recordings show neither.
  await context.addInitScript(() => addEventListener('DOMContentLoaded', () => {
    const style = document.createElement('style');
    style.textContent = `#demo-cursor{position:fixed;z-index:99999;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;background:rgba(124,58,237,.35);border:2px solid #7c3aed;pointer-events:none;transition:transform .15s}
      #demo-cursor.down{transform:scale(.6)}
      #demo-caption{position:fixed;z-index:99998;left:50%;top:22px;transform:translateX(-50%);background:rgba(17,17,27,.88);color:#fff;font:600 20px/1.3 system-ui,sans-serif;padding:12px 22px;border-radius:999px;pointer-events:none;opacity:0;transition:opacity .3s;white-space:nowrap}`;
    document.head.append(style);
    const cursor = Object.assign(document.createElement('div'), { id: 'demo-cursor' });
    const caption = Object.assign(document.createElement('div'), { id: 'demo-caption' });
    document.body.append(cursor, caption);
    addEventListener('mousemove', e => { cursor.style.left = `${e.clientX}px`; cursor.style.top = `${e.clientY}px`; }, true);
    addEventListener('mousedown', () => cursor.classList.add('down'), true);
    addEventListener('mouseup', () => cursor.classList.remove('down'), true);
  }));
  const page = await context.newPage();
  const wait = ms => page.waitForTimeout(ms);
  const caption = text => page.evaluate(t => { const c = document.getElementById('demo-caption'); c.textContent = t; c.style.opacity = t ? 1 : 0; }, text);
  const move = async locator => {
    await locator.evaluate(el => el.scrollIntoView({ behavior: 'smooth', block: 'center' }));
    await wait(450);
    const box = await locator.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 14 });
  };
  const click = async (locator, after = 450) => { await move(locator); await wait(120); await page.mouse.down(); await page.mouse.up(); await wait(after); };
  const type = async (locator, text) => { await click(locator, 80); await locator.pressSequentially(text, { delay: 35 }); };
  const nav = name => click(page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name, exact: true }));
  const openGroup = async name => { await nav('Groups'); await click(page.getByRole('button', { name: new RegExp(`${name}.*Shared wallet`) }), 700); };
  const tab = name => click(page.locator('.tabs').getByRole('button', { name: new RegExp(`^${name}`) }));

  await page.goto('http://localhost:5180');
  await page.getByRole('heading', { name: 'Hey, Helen.' }).waitFor();
  await page.mouse.move(720, 450);
  await caption('Jointly: what’s new');
  await wait(1800);

  // 1. Group appearance
  await nav('Cards');
  await caption('Group owners pick the card colour for everyone');
  await click(page.locator('.color-panel .color-option.color-rose'), 900);
  await click(page.getByRole('dialog', { name: 'Change card colour?' }).getByRole('button', { name: 'Change to rose' }), 300);
  await move(page.locator('.cards-layout .card-face'));
  await wait(1500);

  // 2. Manual expense
  await openGroup('Japan 2027');
  await tab('Activity');
  await caption('Paid cash? Add it as a manual expense');
  await click(page.getByRole('button', { name: 'Add expense', exact: true }));
  const form = page.getByRole('form', { name: 'Add expense' });
  await type(form.getByLabel('Merchant'), 'Ramen stall');
  await type(form.getByLabel('Amount (USD)'), '24');
  await form.getByLabel('Category').selectOption('Meals');
  await type(form.getByLabel('Note (optional)'), 'Cash only');
  for (const label of await form.locator('fieldset .check-option').all()) {
    const name = await label.innerText();
    if (!/Helen|Aurora/.test(name) && await label.locator('input').isChecked()) await click(label.locator('input'), 250);
  }
  await click(form.getByRole('button', { name: 'Add expense' }), 700);
  await move(page.locator('.activity-item', { hasText: 'Ramen stall' }));
  await caption('Split fairly, without touching the wallet');
  await wait(1800);

  // 3. Balance tracking + top up to settle
  await openGroup('Home together');
  await caption('Your balance shows exactly where you stand');
  await move(page.locator('.settle-summary .balance-lines'));
  await wait(2000);
  const jessica = page.locator('.member-balance', { hasText: 'Jessica Xu' });
  await click(jessica.locator('summary'), 1500);
  await caption('Behind? Top up the wallet to settle');
  const topUp = page.locator('.settle-summary').getByRole('button', { name: /^Top up .* to settle/ });
  await click(topUp, 1200);
  await click(page.getByRole('button', { name: 'Add demo contribution' }), 900);
  await caption('Settled up: $0.00');
  await move(page.locator('.settle-position'));
  await wait(1600);

  // 4. Close out
  await openGroup('Japan 2027');
  await caption('Ahead? Close out and get refunded from the wallet');
  await click(page.locator('.settle-summary').getByRole('button', { name: /^Close out/ }), 1500);
  await click(page.getByRole('dialog', { name: 'Close out your balance' }).getByRole('button', { name: /^Refund/ }), 900);
  await move(page.locator('.settle-position'));
  await wait(1500);

  // 5. Move a transaction
  await nav('Activity');
  await caption('Wrong card? Move it, and the owner approves');
  const lawson = page.locator('.activity-item', { hasText: 'Lawson grocery run' });
  await move(lawson);
  await wait(1000);
  await click(lawson.getByRole('button', { name: 'Approve move' }), 900);
  await move(page.locator('.activity-item', { hasText: 'Lawson grocery run' }).filter({ hasText: 'Moved' }).first());
  await caption('Moved to Home together, and balances follow');
  await wait(2200);
  await caption('');
  await wait(400);

  const video = page.video();
  await context.close();
  await rename(await video.path(), output);
  console.log(`Saved ${output}`);
} finally {
  await browser?.close();
  await vite?.close();
  if (api) await new Promise(resolve => api.close(resolve));
  await rm(directory, { recursive: true, force: true });
}
