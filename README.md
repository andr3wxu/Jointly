# Jointly

A React/Vite demo of personal cards connected to shared group wallets. The local Express API stores a synthetic USD ledger and uses Stripe test Checkout for wallet contributions. Card payments are simulated locally; Stripe Issuing is not required.

## Run locally

```sh
npm install
npm run dev
```

Open `http://localhost:5173`. The API listens on `127.0.0.1:4242`. Restart `npm run dev` after changing `.env` or server code. Your existing `.env` is preserved; `.env.example` lists the configuration fields. Without Stripe configured, demo contributions and card payments still work.

## Expo mobile app

The native iOS/Android client lives in `mobile/` and uses the same Express API and shared wallet model. Install it once, configure the API address, then start Expo:

```sh
npm --prefix mobile install
cp mobile/.env.example mobile/.env
npm run mobile
```

For an iOS simulator or Android emulator, set `EXPO_PUBLIC_API_URL` to an address that the simulator can reach. For a physical phone, use your computer's LAN address and set `HOST=0.0.0.0` in the server `.env` while on a trusted network. Run the API with `npm run server`, then open the Expo app. Do not put secrets in `EXPO_PUBLIC_` variables.

The mobile app uses the `jointly://checkout-result` deep link for Stripe test Checkout. Ordinary screens can be explored in Expo Go, but testing that custom-scheme return requires an iOS/Android development build (`npx expo run:ios` or `npx expo run:android` from `mobile/`). Set `MOBILE_APP_URL` if the production app uses a different scheme or universal link. Stripe crediting remains webhook-driven; returning to the app never credits a wallet by itself.

For Stripe test Checkout, set `STRIPE_SECRET_KEY` to a test key, start the listener, and put its printed `whsec_…` value in `STRIPE_WEBHOOK_SECRET`:

```sh
npx @stripe/cli listen --events checkout.session.completed,checkout.session.async_payment_succeeded --forward-to localhost:4242/api/stripe/webhook
```

Use the same Stripe sandbox/account as the API key. Keep the listener running. Checkout creates a contribution for the current profile and selected group. Only a matching, paid, signed test webhook credits the wallet; duplicate deliveries are ignored. The redirect alone never adds money. Checkout sessions created before the group migration cannot be credited automatically; start a fresh Checkout session after restarting.

## Groups, cards and rules

- **Groups → New group:** name a group, pick a card colour and select existing synthetic members. Each group has its own wallet, contributions, payments, rules, and one card for each member.
- **Card look:** every card has a pattern from its group type (trip, home, everyday), a colour from a palette of eight, and the group name, so colour is never the only signal. The suggested colour is the one the group’s members see least across their other groups. The owner can change it later on the **Cards** page (choose that group’s card, then **Card colour**); everyone in the group sees the same card.
- **Cards:** only your cards across groups appear. Choose a default, deactivate/reactivate a card, or simulate a payment. Deactivating the default selects another active personal card when possible. The default is selected when you open Cards.
- **Contribute:** choose the wallet and an amount. Your identity is fixed by the server; contributions cannot be attributed to another member through the form or request body.
- **Group → Spending rules:** the owner sets per-payment, per-member daily, and whole-wallet daily caps, allowed categories, and an optional approval threshold. Other members can read the rules.
- **Group → Activity:** shared purchase history shows the spender, amount, merchant, and status, without other members’ card identifiers. Owners review payments requiring approval here. Pending and declined payments do not debit the wallet. Approval rechecks the card, balance, category, and all hard limits.
- **Wrong card:** on a completed card payment you made, choose **Wrong card** and pick another of your groups. The owner of the original group approves or declines the move in Activity. Approval rechecks the target group’s allowed categories and wallet balance, then moves the payment: it stops counting against the original wallet and is debited from the target. Both groups show “Moved from …” with who approved it. Only the spender can ask, only the original owner can decide, and a payment can be moved once.
- **Group → Activity → Add expense:** record something you paid outside the card, such as cash or a personal card: merchant, amount, an allowed category, the date (today or up to a year back, in the group’s timezone), an optional note, and who it was split with. It shows as “Paid manually by …” and never changes the wallet balance or anyone’s daily card allowance; Expenses at or above the approval threshold wait for the owner, whose approval rechecks only the allowed category. You can delete your own expense while it waits for approval or within 24 hours of adding it; the group owner can delete any manual expense. Manual expenses can’t be moved with Wrong card.
- **Split with:** card payments (under **Cards → Split with**) and manual expenses can be shared by only some members. Everyone is the default.
- **Your balance (Group → Overview):** your *paid in* (contributions plus manual expenses you paid) minus *used* (your equal share of every completed purchase you were part of), shown as a signed amount, e.g. −$61.55. Everyone's balances add up to the wallet balance. The members card shows each member's balance with a breakdown.
  - **Close out** (positive balance): refunds the wallet's share of your balance to you. Wallet refunds go to whoever is owed most first, and never exceed what you're owed. Only you can close out your own balance. In this demo it's a ledger entry; no money moves.
  - **Top up to settle** (negative balance): opens Contribute locked to your group and the exact amount you owe. It's an ordinary contribution (demo or Stripe test Checkout), so it brings your balance to $0.00 and makes the wallet able to refund the people you owed.
  - **Pay people directly:** any part the wallet can't cover shows as “You owe Andrew $40.78”; either person can **Mark as paid directly** after paying outside the app. This doesn't touch the wallet.
  - Recording one line doesn't change the others. If the amounts changed in the meantime, the app asks you to check the new figures instead of recording a stale one. Recorded settlements appear in Activity.

Amounts are stored in integer cents. Daily limits use each group’s configured timezone (Asia/Hong_Kong by default). Payments and approvals are serialized to prevent simultaneous payments from overdrawing a wallet. Approval does not reserve funds; the wallet can change before a payment is reviewed.

This remains a local demo with a server-selected identity, defaulting to Helen Yin. Optionally set `JOINTLY_USER_ID` to `andrew`, `aurora`, `jessica`, or `aayush` and restart to test that profile. This is a developer setting, not authentication. Real multi-user deployment needs authenticated sessions before replacing this identity with the signed-in user. The local API enforces group membership, card ownership, and owner-only rules against the selected identity.

## Existing data

The first API restart migrates `data/jointly.json` to the multi-group schema, preserves existing balances and card history, and saves the original as `data/jointly.json.pre-groups.backup`. Ledgers from the previous multi-group version (schema 2) are upgraded to schema 3, which gives each group a card colour (keeping its current look where possible) and leaves balances, cards and payments unchanged; the original is saved as `data/jointly.json.pre-v3.backup`. Existing users keep their existing group; use New group to add more. Fresh installations include three sample groups: Japan 2027 (Helen is ahead and can close out), Home together, and Friday dinners (Helen is behind, with a top-up and pay-directly lines). Historical expenses without a spender remain unattributed instead of being assigned to a guessed member. Legacy text timestamps are imported at migration time and retained in `legacyTimeLabel`.

The data directory, backups, and `.env` are ignored by Git. `JOINTLY_DATA_FILE` can point to a separate ledger for development.

## Source and checks

`src/pages` contains the screens, `src/components` reusable UI, `shared/model.js` the ledger and access rules, and `server/app.js` the HTTP/Stripe integration. `server/store.js` handles migration and atomic file persistence.

```sh
npm test
npm run test:browser
npm run build
```

Browser checks use installed Google Chrome, temporary localhost servers, and disposable data. They do not read your Stripe credentials or modify your wallet. They cover group creation, self-contributions, card controls, rules, payment history, persistence, and narrow layouts. API tests use signed fixture events, with no calls to your Stripe account.

## Hosted preview

The existing private Site is a browser demo built with `JOINTLY_STATIC_PREVIEW=1`. It shares the same domain rules but keeps synthetic data in browser localStorage (`jointly-wallet-demo-v4`). It is separate from your local ledger and does not connect to the local Stripe backend. Stripe test Checkout remains available in the local app. A normal `npm run build` produces the API-connected frontend.
