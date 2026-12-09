import { useState } from 'react';
import { Heading, Icon, Avatar, GroupIcon } from '../components/UI.jsx';
import { money } from '../lib/api.js';

export default function ContributionPage({ data, groupId, setGroupId, config, mutate, checkout, busy, navigate, settle }) {
  const [amount, setAmount] = useState(settle ? (settle.amountCents / 100).toFixed(2) : '');
  const group = data.groups.find(item => item.id === groupId) || data.groups[0];
  return <><Heading eyebrow="MAKE ROOM FOR THE PLAN" title="Contribute to a wallet" text="Choose a group. Your contribution is always made as you." />
    <div className="two-column contribution-layout"><form className="panel" onSubmit={event => { event.preventDefault(); checkout(group.id, amount); }}>
      {settle && <p className="inline-note settle-note"><Icon name="swap" size={16} /><span>Settling up. This adds {money(settle.amountCents)} to the {group.name} wallet and brings your balance to $0.00.</span></p>}
      <label>Group wallet<select disabled={Boolean(settle)} value={group.id} onChange={event => setGroupId(event.target.value)}>{data.groups.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
      <div className="contributor"><Avatar user={data.user} /><div><small>Contributing as</small><strong>{data.user.name} (you)</strong></div><Icon name="lock" size={17} /></div>
      <label>Contribution amount (USD)<input required readOnly={Boolean(settle)} type="number" min="0.01" max="1000000" step="0.01" placeholder="0.00" value={amount} onChange={event => setAmount(event.target.value)} /></label>
      {!settle && <div className="amount-options">{[25, 50, 100, 200].map(value => <button className={Number(amount) === value ? 'selected' : ''} type="button" key={value} onClick={() => setAmount(String(value))}>${value}</button>)}</div>}
      <button className="button full" disabled={busy || !config.checkoutReady}>Continue to Stripe test Checkout<Icon name="arrow" size={17} /></button>
      <p className="fine-print">{config.browserDemo ? 'This browser demo uses sample contributions. Stripe test Checkout is available when running the local app.' : config.checkoutReady ? 'Use Stripe test details. Your wallet is credited after payment confirmation.' : 'To use test Checkout, add your Stripe test key and webhook secret to .env, start the listener, and restart the local server.'}</p>
      <div className="divider"><span>or explore without Checkout</span></div>
      <button className="button secondary full" type="button" disabled={busy || !amount} onClick={async () => { const result = await mutate('/contributions', { groupId: group.id, amount }, settle ? 'You’re settled up. Your balance is $0.00.' : 'Your demo contribution was added to the wallet.'); if (result) navigate('group', group.id); }}>Add demo contribution<Icon name="plus" size={17} /></button>
    </form><div><div className={`wallet-hero`}><GroupIcon group={group} /><h2>{group.name}</h2><span className="eyebrow">AVAILABLE IN WALLET</span><strong>{money(group.balanceCents)}</strong><p>Shared by {group.members.length} members.</p></div><div className="contribution-note"><Icon name="shield" size={25} /><div><h3>Shared wallet. Personal cards.</h3><p>Everyone contributes as themselves and spends with their own card. Your group’s spending rules apply to every payment.</p></div></div></div></div>
  </>;
}
