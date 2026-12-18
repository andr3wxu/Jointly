## 1. Distinct group cards and wrong-card correction

### Card colours

- **Palette:** every group has a `color` from a fixed palette of eight: lilac, sage, ocean, coral, amber, rose, teal and slate. It is defined once as `GROUP_COLORS` in `shared/model.js`, with matching `color-*` CSS classes and `groupColors` in `mobile/lib/theme.ts`.
- **Suggested colour:** `createGroup` suggests the colour the group's members see least across their other groups. The new-group form previews the card and lets you pick another colour.
- **Changing the colour:** only the owner can change it, on the **Cards** page.
  - The **Card colour** block is the last block on the page, below "Your activity".
  - Picking a swatch opens a "Change card colour?" dialog with a preview of your card in the new colour, **Cancel**, and **Change to {colour}**. Nothing changes until you confirm.
  - Other members see the block disabled, with "Only {owner}, the group owner, can change it."
- **Where the colour appears:** on `CardFace`, the card chooser on the Cards page, `GroupTile`, and group dots in Activity. The "Available in wallet" hero on the group screen stays Jointly purple.
- **Not colour alone:** each card also shows its group's pattern (trip, home or everyday) and the group name.

### Wrong card

- **Asking:** on a completed card payment they made, the spender chooses **Wrong card** and picks another group they belong to. This records a pending `correction: { toGroupId, requestedBy, requestedAt, status }` on the payment.
- **Deciding:** the owner of the original group approves or declines it in Activity, next to other approvals.
  - Approval rechecks the target group's allowed categories and wallet balance, then moves the payment. It stops counting against the original wallet and is debited from the target wallet.
  - If the target wallet can't cover the payment, or the category isn't allowed there, the correction is declined with a clear reason.
- **Audit trail:** the payment keeps `movedFrom: { groupId, approvedBy, approvedAt }`, and both groups show "Moved from {group}".
- **When the flag shows:** the flag appears only on payments that can be moved:
  - card payments only, never manual expenses;
  - completed only;
  - made by you;
  - never moved before;
  - with no move already waiting;
  - and only when you belong to another group.
- **Who can act:** only the spender can ask, only the original group's owner can decide, and a payment moves at most once.

## 2. Manual expenses

These are for purchases paid outside the group card: cash, a personal card, or a dead phone.

- **Adding one:** **Group → Activity → Add expense** asks for:
  - merchant and amount;
  - a category the group allows;
  - the date, from today back to one year ago in the group's timezone;
  - an optional note;
  - **Split with**, a non-empty subset of members, everyone by default.
- **How it's stored:** in `state.payments`, with `source: 'manual'`, `paidByUserId`, `spentOn`, `note` and, when it isn't everyone, `splitWith`.
  - Route: `POST /api/groups/:groupId/manual-expenses`.
- **In Activity:** it shows as "Paid manually by {name}", with the day it was spent, the note, and "Split between …" or "Just for …". There's no "−", because nothing left the wallet.
- **The wallet:** a manual expense never changes the wallet balance, and it doesn't count toward anyone's daily card allowance.
- **Approval:** an expense at or above the group's approval threshold waits for the owner. Approval rechecks only the category.
- **Deleting:** the payer can delete their own expense while it waits for approval, or within 24 hours of adding it. The group owner can delete any manual expense. Deletion asks for confirmation inline.
  - Route: `DELETE /api/manual-expenses/:paymentId`. Clients must send `{}` as the body.
- **Moving:** manual expenses can't be moved with Wrong card.
- **Split with on card payments:** the payment form on Cards also has **Split with**, so someone left out of a purchase doesn't pay their share of it.

## 3. Balances and settling

> **Changed from the plan:** there is no Settle up tab. Owner payouts and "Mark as paid out" are gone, and top-up is an ordinary contribution. Everything happens on a **Your balance** card on the group's Overview.

### The model: `settlement(state, groupId, now)`

It returns `{ walletCents, members, payouts, transfers }`. Each member has these parts:

| Part               | Meaning                                                                                         |
| ------------------ | ----------------------------------------------------------------------------------------------- |
| `contributedCents` | Their contributions.                                                                            |
| `spentCents`       | Their equal share of every completed card payment they were part of (`splitWith`, or everyone). |
| `manualCents`      | What they paid on manual expenses, minus their own share of all approved manual expenses.       |
| `paidBackCents`    | Close-outs they received from the wallet.                                                       |
| `directCents`      | Direct payments they sent, minus direct payments they received.                                 |

- **Balance:** `outstandingCents` is the sum of those five parts. Everyone's balances always add up to `walletCents`, which the tests assert.
- **Close-outs (`payouts`), one per positive member, never more than their balance:**
  - The first pass water-fills the wallet using contributed − spent + manual − paid back. It ignores direct payments, so recording a direct payment doesn't change anyone's close-out.
  - The second pass gives anything held back by the cap to whoever is still owed.
  - Water-filling means the wallet refunds whoever is owed most first, until everyone owed is at the same level.
- **Direct lines (`transfers`):** whatever the wallet can't cover becomes lines from negative to positive members.
  - Exact matches are paired first, then the largest debtor is matched with the largest creditor.
  - There are at most n − 1 lines, and the rounding is exact to the cent.
- **Recording one line doesn't change the others.** `recordSettlement` checks the line against the current plan. A stale amount gets a 409 with "Settle-up changed. Check the new amounts."
  - Route: `POST /api/groups/:groupId/settlements`.
- **What's saved:** a settlement is stored as `{ id, groupId, kind: 'payout' | 'transfer', fromUserId, toUserId, amountCents, status: 'completed', recordedBy, createdAt, completedAt }`.
  - `wallet().paidOutCents` counts completed payouts, so a close-out lowers the wallet balance.

### Overview layout

1. **Available in wallet** (purple):
   - the balance;
   - a **Wallet breakdown** dropdown (Total contributed, Total spent, Paid back);
   - **Use your card** (primary) and **Contribute**.
2. **Your balance:**
   - the signed balance;
   - how it adds up: Contributed, Spent (your share), Paid outside the card, Paid back to you, Settled directly;
   - the settling actions below.
3. **Members & balances:** each member's signed balance, with a dropdown that shows the same breakdown.

### Settling from Your balance

- **Negative balance:** **Top up $X to settle** opens Contribute with the group and the exact amount locked. The note reads "Settling up. This adds $X to the {group} wallet and brings your balance to $0.00."
  - It's an ordinary contribution, demo or Stripe test Checkout, so nothing about Stripe changes.
  - After a demo contribution you return to Overview with "You're settled up. Your balance is $0.00."
- **Or pay people directly:** lines like "You owe Andrew $40.78", each with **Mark as paid directly**. This records a `transfer` and doesn't touch the wallet.
- **Positive balance:** **Close out $X** opens a "Close out your balance" dialog showing:
  - Your balance;
  - Refunded from the wallet;
  - Balance after, or "Still owed to you directly" if the wallet can't cover all of it;
  - "In this demo, no money moves. The refund is recorded in Activity."
  - **Refund $X** records a `payout`. Only you can close out your own balance; anyone else gets a 403.
  - Any remainder shows as "{name} owes you $X", with **Mark as paid**.
- **Who can record a direct payment:** only the two people in the line.
- **In Activity:** recorded settlements appear as "Helen paid Andrew directly", or "Refund to Helen · Helen closed out".

### Overview page

The **Contribute** button sits at the bottom of the "Across your group wallets" block, full width, not in the page heading.

## Known gaps

- **Manual expenses can leave someone owed more than the wallet can refund.** Manual expenses count toward balances, but they never put money into the wallet. When that happens, the extra shows as a direct line, not a close-out. One option is to keep manual expenses out of the wallet balance entirely and track them only as direct debts. Not decided.
- **No money moves.** Close-out is a ledger entry only. Real refunds, for example Stripe refunds to the contributor's card, are future work.
- **Hidden flags.** Payments that can't be moved show no Wrong card flag at all. A disabled flag with a reason ("Only Aurora can move this", "Already moved once") could make that clearer.
