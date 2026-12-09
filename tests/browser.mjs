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
  await expect(page.locator('.home-summary').getByRole('button', { name: 'Contribute' })).toBeVisible(); // Contribute lives with the wallet total.
  await page.screenshot({ path: '/private/tmp/jointly-overview.png', fullPage: true });
  await nav('Cards');
  await expect(page.getByRole('heading', { name: 'Your cards', exact: true })).toBeVisible();
  await expect(page.locator('.card-face-bottom')).toContainText('Helen Yin');
  await expect(page.locator('.card-choice')).toHaveCount(3);
  // Seed cards differ by colour and pattern, and each names its group.
  await expect(page.locator('.card-choice .mini-plastic').nth(0)).toHaveClass(/trip color-lilac/);
  await expect(page.locator('.card-choice .mini-plastic').nth(1)).toHaveClass(/home color-sage/);
  await expect(page.locator('.card-choice .mini-plastic').nth(2)).toHaveClass(/everyday color-amber/);
  await expect(page.locator('.card-face .card-group-name')).toHaveText('Japan 2027');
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
  // Helen and Andrew already see lilac and sage, so ocean is suggested; the preview follows the choice.
  await expect(page.getByRole('radio', { name: 'Ocean, suggested' })).toBeChecked();
  await page.locator('.color-option.color-coral').click();
  await expect(page.locator('.card-look .card-face')).toHaveClass(/color-coral/);
  await expect(page.locator('.card-look .card-group-name')).toHaveText('Weekend crew');
  await page.screenshot({ path: '/private/tmp/jointly-new-group.png', fullPage: true });
  await page.getByRole('button', { name: 'Create group & your card' }).click();
  await expect(page.getByRole('heading', { name: 'Weekend crew', exact: true })).toBeVisible();
  await expect(page.locator('.wallet-hero')).not.toHaveClass(/color-/); // The wallet stays Jointly purple.
  await expect(page.locator('.color-panel')).toHaveCount(0); // Card colour lives on the Cards page.
  await page.screenshot({ path: '/private/tmp/jointly-group-desktop.png', fullPage: true });
  await page.getByRole('button', { name: 'Contribute', exact: true }).click();
  await expect(page.locator('.contributor')).toContainText('Helen Yin (you)');
  await expect(page.locator('select')).toHaveCount(1); // Group choice only; no contributor impersonation.
  await page.getByLabel('Contribution amount (USD)').fill('100');
  await page.getByRole('button', { name: 'Add demo contribution' }).click();
  await expect(page.locator('.wallet-hero > strong')).toHaveText('$100.00');
  await nav('Cards');
  await expect(page.locator('.card-choice')).toHaveCount(4);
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
  // The owner changes the card colour from the Cards page.
  // Card colour sits at the bottom of Cards and asks before changing everyone's card.
  expect(await page.evaluate(() => [...document.querySelectorAll('main .panel')].at(-1).classList.contains('color-panel'))).toBe(true);
  await page.locator('.color-panel .color-option.color-teal').click();
  const colorDialog = page.getByRole('dialog', { name: 'Change card colour?' });
  await expect(colorDialog.locator('.card-face')).toHaveClass(/color-teal/);
  await page.screenshot({ path: '/private/tmp/jointly-color-confirm.png' });
  await colorDialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('.cards-layout .card-face')).toHaveClass(/color-coral/);
  await page.locator('.color-panel .color-option.color-teal').click();
  await page.getByRole('dialog', { name: 'Change card colour?' }).getByRole('button', { name: 'Change to teal' }).click();
  await expect(page.getByRole('status')).toContainText('Card colour updated');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('.card-face')).toHaveClass(/color-teal/);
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
  await expect(page.locator('.card-face')).toHaveClass(/color-teal/);
  // Wrong card: Helen moves the coffee to Japan 2027, then approves it as Weekend crew's owner.
  await page.getByRole('button', { name: 'Wrong card' }).click();
  await page.getByLabel('Move to').selectOption({ label: 'Japan 2027' });
  await page.getByRole('button', { name: 'Request move' }).click();
  await expect(page.getByRole('status')).toContainText('Move sent to Helen Yin for review.');
  await page.getByRole('button', { name: 'View group', exact: false }).click();
  await page.locator('.tabs').getByRole('button', { name: 'Activity (1)' }).click();
  await page.getByRole('button', { name: 'Approve move' }).click();
  await expect(page.getByRole('status')).toContainText('Moved to Japan 2027.');
  await expect(page.locator('.activity-list')).toContainText('Moved to Japan 2027');
  await page.locator('.tabs').getByRole('button', { name: 'Overview' }).click();
  await expect(page.locator('.wallet-hero > strong')).toHaveText('$100.00');
  await nav('Activity');
  await expect(page.locator('.activity-item', { hasText: 'Coffee with friends' }).filter({ hasText: 'Completed' })).toContainText('Moved from Weekend crew');
  await expect(page.locator('.activity-item', { hasText: 'Lawson grocery run' }).getByRole('button', { name: 'Approve move' })).toBeVisible();
  // Manual expense: recorded in activity, wallet unchanged, and the payer can delete it.
  await nav('Groups');
  await page.getByRole('button', { name: /Weekend crew.*Shared wallet/ }).click();
  await page.locator('.tabs').getByRole('button', { name: /^Activity/ }).click();
  await page.getByRole('button', { name: 'Add expense', exact: true }).click();
  const expenseForm = page.getByRole('form', { name: 'Add expense' });
  await expenseForm.getByLabel('Merchant').fill('Cash dumplings');
  await expenseForm.getByLabel('Amount (USD)').fill('12.40');
  await expenseForm.getByLabel('Note').fill('Night market stall, cash only');
  await expenseForm.getByRole('checkbox', { name: /Andrew/ }).uncheck();
  await expenseForm.getByRole('button', { name: 'Add expense' }).click();
  await expect(page.getByRole('status')).toContainText('Expense added');
  const manualRow = page.locator('.activity-item', { hasText: 'Cash dumplings' });
  await expect(manualRow).toContainText('Paid manually by Helen Yin');
  await expect(manualRow).toContainText('Night market stall, cash only · Just for Helen');
  await expect(manualRow.locator('.activity-value b')).toHaveText('$12.40');
  await page.screenshot({ path: '/private/tmp/jointly-manual-expense.png', fullPage: true });
  await page.locator('.tabs').getByRole('button', { name: 'Overview' }).click();
  await expect(page.locator('.wallet-hero > strong')).toHaveText('$100.00');
  await expect(page.locator('.wallet-stats')).not.toContainText('Paid manually'); // Manual expenses don't change the wallet.
  await page.locator('.tabs').getByRole('button', { name: /^Activity/ }).click();
  await manualRow.getByRole('button', { name: 'Delete', exact: true }).click();
  await manualRow.getByRole('button', { name: 'Delete expense' }).click();
  await expect(page.getByRole('status')).toContainText('Expense deleted.');
  await expect(page.locator('.activity-item', { hasText: 'Cash dumplings' })).toHaveCount(0);
  // Settle up in Home together: Helen owes Andrew and Jessica, pays one directly and tops up the other.
  await nav('Groups');
  await page.getByRole('button', { name: /Home together.*Shared wallet/ }).click();
  await expect(page.locator('.settle-position')).toHaveText('−$61.55');
  await expect(page.locator('.settle-summary .balance-lines')).toHaveText(['Contributed+$100.00', 'Spent (your share)−$163.35', 'Paid outside the card−$18.20', 'Settled directly+$20.00'].join(''));
  const jessicaRow = page.locator('.member-balance', { hasText: 'Jessica Xu' });
  await expect(jessicaRow.locator('summary b')).toHaveText('+$66.67');
  await expect(jessicaRow.locator('.balance-lines')).toBeHidden();
  await jessicaRow.locator('summary').click();
  await expect(jessicaRow.locator('.balance-lines')).toHaveText('Contributed+$250.00Spent (their share)−$163.33Settled directly−$20.00');
  // Settling happens on the balance card: no Settle up tab, and Helen can't pay out anyone else.
  await expect(page.locator('.tabs').getByRole('button', { name: 'Settle up' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Close out/ })).toHaveCount(0);
  await page.screenshot({ path: '/private/tmp/jointly-settle-desktop.png', fullPage: true });
  await page.locator('.settle-line', { hasText: 'You owe Andrew $40.78' }).getByRole('button', { name: 'Mark as paid directly' }).click();
  await expect(page.getByRole('status')).toContainText('Marked $40.78 to Andrew as paid.');
  await expect(page.locator('.settle-line', { hasText: 'You owe Andrew' })).toHaveCount(0);
  await expect(page.locator('.settle-position')).toHaveText('−$20.77');
  await page.locator('.settle-summary').getByRole('button', { name: 'Top up $20.77 to settle' }).click();
  await expect(page.locator('.settle-note')).toContainText('Settling up. This adds $20.77 to the Home together wallet and brings your balance to $0.00.');
  await expect(page.getByLabel('Contribution amount (USD)')).toHaveValue('20.77');
  await expect(page.getByLabel('Group wallet')).toBeDisabled();
  await page.getByRole('button', { name: 'Add demo contribution' }).click();
  await expect(page.getByRole('status')).toContainText('You’re settled up. Your balance is $0.00.');
  await expect(page.locator('.tabs .selected')).toHaveText('Overview');
  await expect(page.locator('.settle-position')).toHaveText('$0.00');
  await expect(page.locator('.settle-options')).toHaveCount(0);
  await expect(page.locator('.wallet-stats')).toBeHidden(); // The breakdown is tucked away until asked for.
  await page.getByText('Wallet breakdown').click();
  await expect(page.locator('.wallet-stats')).toBeVisible();
  await expect(page.locator('.wallet-stats')).toHaveText('Total contributed+$570.77Total spent−$490.00');
  await page.screenshot({ path: '/private/tmp/jointly-wallet-breakdown.png' });
  // Friday dinners: Helen is behind, already paid Aurora $5 directly, and can top up or pay the rest directly.
  await nav('Groups');
  await page.getByRole('button', { name: /Friday dinners.*Shared wallet/ }).click();
  await expect(page.locator('.settle-position')).toHaveText('−$17.00');
  await expect(page.locator('.settle-summary .balance-lines')).toContainText('Settled directly+$5.00');
  await expect(page.locator('.settle-summary').getByRole('button', { name: 'Top up $17.00 to settle' })).toBeVisible();
  await expect(page.locator('.settle-line')).toHaveText(['You owe Aayush $14.00Mark as paid directly', 'You owe Aurora $3.00Mark as paid directly']);
  await page.screenshot({ path: '/private/tmp/jointly-friday.png', fullPage: true });
  // Helen is ahead in Japan 2027, so she can close out her own balance from the wallet.
  await nav('Groups');
  await page.getByRole('button', { name: /Japan 2027.*Shared wallet/ }).click();
  await expect(page.locator('.settle-position')).toHaveText(/^\+\$/);
  const ahead = (await page.locator('.settle-position').textContent()).slice(1); // Earlier steps changed Japan, so read it.
  await page.locator('.settle-summary').getByRole('button', { name: `Close out ${ahead}` }).click();
  const closeOutDialog = page.getByRole('dialog', { name: 'Close out your balance' });
  await expect(closeOutDialog).toBeVisible();
  await expect(closeOutDialog.locator('.modal-lines')).toHaveText(`Your balance+${ahead}Refunded from the wallet−${ahead}Balance after$0.00`);
  await page.screenshot({ path: '/private/tmp/jointly-close-out.png' });
  await closeOutDialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(closeOutDialog).toHaveCount(0);
  await page.locator('.settle-summary').getByRole('button', { name: `Close out ${ahead}` }).click();
  await page.getByRole('dialog', { name: 'Close out your balance' }).getByRole('button', { name: `Refund ${ahead}` }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('status')).toContainText(`Closed out ${ahead}.`);
  await expect(page.locator('.settle-position')).toHaveText('$0.00');
  await expect(page.locator('.settle-summary .balance-lines')).toContainText(`Paid back to you−${ahead}`);
  await nav('Activity');
  await expect(page.locator('.activity-item', { hasText: 'Refund to Helen' })).toContainText('Helen closed out');
  await expect(page.locator('.activity-item', { hasText: 'Helen paid Andrew directly' })).toBeVisible();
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
    await nav('Groups');
    await page.getByRole('button', { name: /Weekend crew.*Shared wallet/ }).click();
    for (const tab of ['Overview', 'Activity']) {
      await page.locator('.tabs').getByRole('button', { name: new RegExp(`^${tab}`) }).click();
      expect(await page.evaluate(() => document.documentElement.scrollWidth), `Group ${tab} at ${width}px`).toBeLessThanOrEqual(width);
    }
    await page.locator('.tabs').getByRole('button', { name: /^Activity/ }).click();
    await page.getByRole('button', { name: 'Add expense', exact: true }).click();
    await expect(page.getByRole('form', { name: 'Add expense' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth), `Add expense form at ${width}px`).toBeLessThanOrEqual(width);
    if (width === 320) await page.screenshot({ path: '/private/tmp/jointly-manual-expense-320.png', fullPage: true });
    await nav('Groups');
    await page.getByRole('button', { name: /Home together.*Shared wallet/ }).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth), `Home balance at ${width}px`).toBeLessThanOrEqual(width);
    if (width === 320) await page.screenshot({ path: '/private/tmp/jointly-settle-320.png', fullPage: true });
    await nav('Groups');
    await page.getByRole('button', { name: 'New group', exact: true }).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth), `New group form at ${width}px`).toBeLessThanOrEqual(width);
    await nav('Cards');
    await page.getByRole('button', { name: 'View spending rules', exact: true }).click();
    await expect(page.getByLabel('Maximum per payment')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
  expect(failures).toEqual([]);
  console.log(`${staticMode ? 'Static demo' : 'Local API'} browser checks passed: groups, privacy, self-contributions, defaults, activation, rules, payments, manual expenses, settle up, persistence, and 390/320px layouts.`);
  console.log('Screenshots: /private/tmp/jointly-{overview,cards-desktop,new-group,group-desktop,rules-desktop,cards-mobile,manual-expense,manual-expense-320,settle-desktop,settle-320}.png');
} finally {
  await browser?.close();
  if (staticMode && vite) await new Promise(resolve => vite.httpServer.close(resolve));
  else await vite?.close();
  if (apiServer) await new Promise(resolve => apiServer.close(resolve));
  await rm(directory, { recursive: true, force: true });
}
