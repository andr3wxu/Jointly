# Jointly demo script

This is a walkthrough of every feature, using the seed data. It takes about 15–18 minutes. Part A is a short look as Jessica, to show the "someone owes you" side of settling. Part B is everything else, as Helen Yin. The steps build on each other, so run them in order. Every amount below is for a fresh seed and was checked against the model.

## Before you start

**Reset to a fresh seed.** The seed only loads when there's no ledger.

```sh
# stop the API server first
mv data/jointly.json data/jointly.json.before-demo
JOINTLY_USER_ID=jessica npm run dev     # Part A; http://localhost:5173
```

- **Switching profiles:** there's no profile switcher in the app; the profile is set when the server starts. After Part A, stop the server and run `npm run dev` to continue as Helen. Your data is kept.
- **Hosted static preview:** it always runs as Helen, so skip Part A. To reset it, clear the `jointly-wallet-demo-v4` localStorage key and reload.
- **Mobile:** run `npm run server` and `npm run mobile`. After any restart, press `r` in Expo.

**Starting point for Helen:**

| Group | Wallet | Helen's balance | Used for |
|---|---|---|---|
| Japan 2027 (Helen owns it) | $3,888.00 | +$1,046.90 | Approvals, rules, card colour, manual expense, close out, wrong card |
| Home together (Jessica owns it) | $60.00 | −$61.55 | Pay directly, top up to settle |
| Friday dinners (Aayush owns it) | $14.00 | −$17.00 | A second example of being behind |

---

## Part A: as Jessica (2 minutes)

Jessica is ahead in Home together, but the wallet can't refund all of it.

1. Go to **Groups → Home together**. Jessica's **Your balance** card shows **+$66.67**:

   | Line | Amount |
   |---|---|
   | Contributed | +$250.00 |
   | Spent (your share) | −$163.33 |
   | Settled directly | −$20.00 |

2. Click **Close out $45.90**. The dialog shows:
   - Your balance +$66.67;
   - Refunded from the wallet −$45.90;
   - **Still owed to you directly +$20.77**, because the wallet only has $60.00 and Andrew is owed some of it too.

   Click **Cancel**.
3. Under **The rest is owed to you directly**, point out **Helen owes you $20.77** and **Mark as paid**, which either person can record. **Don't click it**: Part B settles this from Helen's side.
4. Optional: Jessica owns Home together, so on **Cards** her Home card's colour block is enabled, and **Spending rules** is editable for her. In Part B, Helen will see both of those locked.

> The wallet pays back as much as it holds, and the rest is settled between people.

Stop the server and restart it as Helen with `npm run dev`.

---

## Part B: as Helen

### 1. Overview (30 seconds)

1. Open **Overview**. It shows **$3,962.00** across your group wallets, with 3 groups and 3 active cards.
2. Point out the Japan 2027 card as your default card, the three group tiles (each with its own colour and icon), and **Recent activity**.

### 2. Create a group and fund it (2 minutes)

1. Go to **Groups → New group**.
2. Enter the name **Weekend crew**, set the type to **Everyday**, and tick **Andrew Xu** under **Add demo members**.
3. **Card colour:** **Ocean** is preselected as *suggested*. Helen and Andrew already see lilac and sage, so Jointly suggests a colour they don't have yet.
   - Click a couple of other swatches to show the card preview update, then go back to **Ocean**.
4. Click **Create group & your card**. The group opens with a **$0.00** wallet, and Andrew's card was created too.
5. In the purple card, click **Contribute**. The wallet and amount can be changed, and it always says "Contributing as Helen Yin (you)".
   - Enter **$100**, then click **Add demo contribution**. If Stripe is configured, use **Continue to Stripe test Checkout** instead: the wallet is credited only after Stripe's webhook confirms the payment.

> Every group gets its own wallet and one card per member.

### 3. Cards: pay, split, default, deactivate (2 minutes)

1. Go to **Cards**. Helen now has four cards: lilac (trip), sage (home), amber (everyday) and ocean (everyday). The pattern shows the group type, and the name is always on the card.
2. Select **Weekend crew**. In **Try a payment**, enter **Coffee**, **$30**, **Meals**.
   - Open **Split with** and untick Andrew.
   - Click **Simulate payment** → **$30.00 paid to Coffee**.
   - Only Helen's share counts against her balance.
3. Click **Set as default card**, then **Deactivate card**. The pay button changes to "Activate your card to pay". Click **Activate card** to undo.

### 4. Owner approval and spending rules (2 minutes)

1. Still on **Cards**, select **Japan 2027**. Pay **Ryokan deposit**, **$300**, **Activities**.
   - The hint says payments of $250.00 or more need owner approval, so the result is **Needs approval**: no money has left the wallet.
2. Go to **Groups → Japan 2027 → Activity**. The tab count includes the waiting Lawson move. On the ryokan payment, **Review as group owner → Approve**. It's now **Completed**.
3. Open the **Spending rules** tab. As the owner, Helen can change the per-payment, per-member daily and wallet daily limits, the allowed categories and the approval threshold. Don't save.
4. Open **Home together → Spending rules**. It's read-only: "Only Jessica Xu, the group owner, can edit these rules."

> Shared money, with rules the group agreed on.

### 5. Card colour (1 minute)

1. Go to **Cards**, select **Japan 2027**, and scroll to **Card colour** at the bottom.
2. Click **Rose**. The **Change card colour?** dialog previews the card in rose. Click **Cancel**: nothing changes.
3. Click **Rose** again, then **Change to rose**. Every member of Japan 2027 now sees a rose card.
4. Select **Home together**. The colour block is disabled: "Only Jessica Xu, the group owner, can change it."

### 6. Manual expense (1.5 minutes)

1. Go to **Groups → Japan 2027 → Activity → Add expense**.
2. Enter **Ramen stall**, **$24.00**, **Meals**, today's date, and the note "Cash only". Under **Split with**, keep only Helen and Aurora. Click **Add expense**.
3. In Activity it shows as **Paid manually by Helen**, with "Split between Helen, Aurora" and no minus sign.
4. On **Overview**, the wallet is unchanged, and **Your balance** has a **Paid outside the card** line.
5. Point at Aurora's seeded **Taxi from Haneda**, the same kind of entry.
6. Back in **Activity**, click **Delete** on the ramen, then **Delete expense**. The payer can delete within 24 hours, and the owner can delete any manual expense.
   - Expenses of $250 or more wait for owner approval, just like card payments.

> Paid cash? It still counts, without pretending it came from the wallet.

### 7. Settling when you're behind: Home together (3 minutes)

1. Go to **Groups → Home together**. **Your balance** shows **−$61.55**:

   | Line | Amount |
   |---|---|
   | Contributed | +$100.00 |
   | Spent (your share) | −$163.35 |
   | Paid outside the card | −$18.20 |
   | Settled directly | +$20.00 |

   - "Paid outside the card" is Helen's share of Andrew's hardware-store expense.
   - "Settled directly" is $20 she already paid Jessica.
2. Open **Members & balances → Jessica Xu** (+$66.67) for the same breakdown, and **Wallet breakdown** in the purple card.
3. **Option 1, pay directly:** next to **You owe Andrew $40.78**, click **Mark as paid directly**. Helen is now at **−$20.77**; this doesn't touch the wallet.
4. **Option 2, top up:** click **Top up $20.77 to settle**.
   - Contribute opens with the group and amount locked, and the note "This adds $20.77 to the Home together wallet and brings your balance to $0.00."
   - Click **Add demo contribution**. You're back on Overview at **$0.00**, with "You're settled up."
   - The wallet is now $80.77. Jessica can close out what she's owed from it, which is the Part A dialog with no remainder.

### 8. Friday dinners (30 seconds)

1. Go to **Groups → Friday dinners**: **−$17.00**, with $5 to Aurora already **Settled directly**.
2. Show **Top up $17.00 to settle** and the two lines, **You owe Aayush $14.00** and **You owe Aurora $3.00**. Leave them.

### 9. Settling when you're ahead: close out in Japan 2027 (1.5 minutes)

1. Go to **Groups → Japan 2027**. Helen is at **+$986.90**: she started at +$1,046.90, and her share of the $300 ryokan is −$60.00.
2. Click **Close out $986.90**. The dialog shows the balance, **Refunded from the wallet −$986.90** and **Balance after $0.00**.
3. Click **Refund $986.90**. Helen is at **$0.00**, and the wallet drops to **$2,601.10**.
4. Go to **Activity**. You'll see **Refund to Helen · Helen closed out**, plus **Helen paid Andrew directly** and the top-up from step 7.

> Money you put in can come back out. You can never take out more than you're owed.

### 10. Wrong card (2 minutes)

Helen owns Japan 2027, so she decides on moves out of it. Do this section last.

1. **Approve a move.** In **Activity**, find **Lawson grocery run** (Andrew, Japan 2027, "Move requested"). Click **Approve move**.
   - It moves to Home together and shows **Moved from Japan 2027**.
   - The recheck passed because Home allows Groceries and its wallet could cover the $42.00.
   - Open **Home together**: Helen is now at **−$14.00** (owing Jessica $14.00), because she shares the grocery run. Balances follow the spending.
2. **Request a move that fails its recheck.** On **Dinner at Sushi Saito** (Helen's own payment), click **Wrong card → Move to: Home together → Request move**.
   - As Japan's owner, click **Approve move**. It's declined: **"Meals isn't allowed in Home together."**
3. Point out that the flag only appears on your own completed card payments that haven't been moved yet. It never appears on manual expenses, contributions or other people's payments.

> Grabbed the wrong card? Ask to move it. The owner still gets a say, and the rules still apply.

---

## Mobile (optional, 2 minutes)

The Expo app has the same features: group screen tabs, **Your balance** with Top up, Close out and pay-directly lines, card colour at the bottom of Cards, and manual expenses in Activity. Close out and the colour change open as centred pop-ups. Good quick checks:
- the Home together balance card;
- the close-out pop-up in Japan;
- the **Contribute** button at the bottom of the "Across your group wallets" block.

## Feature checklist

| Feature | Where |
|---|---|
| Create a group, suggested colour, card preview | B2 |
| Contribution (demo / Stripe test Checkout) | B2 |
| Card payment, Split with, default card, deactivate/activate | B3 |
| Owner approval of a payment | B4 |
| Spending rules (owner edit, read-only for members) | B4 |
| Card colour change with confirmation; locked for non-owners | B5 (and A4) |
| Manual expense: add, split, delete | B6 |
| Balance breakdown, members' balances, wallet breakdown | B7 |
| Pay directly | B7 |
| Top up to settle | B7, B8 |
| Close out, full | B9 |
| Close out with a remainder still owed directly | A2 |
| Someone owes you → Mark as paid | A3 |
| Settlement entries in Activity | B9 |
| Wrong card: approved move, and a move declined by the recheck | B10 |

## Known limits to mention if asked

- **No money moves.** Close out and Mark as paid are records only; real refunds are future work.
- **Manual expenses can push someone's balance beyond what the wallet can refund.** The extra shows as a pay-directly line.
- **The profile is a developer setting, not a login.**
