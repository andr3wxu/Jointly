import { useEffect, useState } from 'react';
import { Heading, Icon, Avatar, GroupIcon, Modal } from '../components/UI.jsx';
import ActivityFeed from '../components/ActivityFeed.jsx';
import CardFace from '../components/CardFace.jsx';
import { api, money } from '../lib/api.js';
import { CATEGORIES, GROUP_COLORS } from '../../shared/model.js';

export function ColorPicker({ name, value, suggested, onChange }) {
  // Swatches only; the colour name is the accessible label and tooltip, and the selected swatch also shows a check.
  return <div className="color-options">{GROUP_COLORS.map(color => <label key={color.id} className={`color-option color-${color.id}`} title={`${color.label}${suggested === color.id ? ' (suggested)' : ''}`}><input type="radio" name={name} value={color.id} checked={value === color.id} onChange={() => onChange(color.id)} aria-label={`${color.label}${suggested === color.id ? ', suggested' : ''}`} /><span className="color-swatch" aria-hidden="true"><Icon name="check" size={14} /></span></label>)}</div>;
}

export function GroupTile({ group, onClick }) {
  return <button className={`group-tile color-${group.color}`} onClick={onClick}><div className="group-tile-top"><GroupIcon group={group} /><span>{group.members.length} member{group.members.length === 1 ? '' : 's'}</span><Icon name="arrow" size={16} /></div><h3>{group.name}</h3><p>Shared wallet</p><strong>{money(group.balanceCents)}</strong><div className="group-tile-footer"><div className="avatar-stack">{group.members.slice(0, 4).map(member => <Avatar key={member.id} user={member} />)}</div><span><Icon name="shield" size={14} /> Rules enabled</span></div></button>;
}
export function GroupsPage({ data, navigate, mutate, busy }) {
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ name: '', kind: 'trip', memberIds: [], color: '' });
  const [suggested, setSuggested] = useState('');
  const [chosen, setChosen] = useState(false);
  // Suggest the colour the selected members see least, until the creator picks one themselves.
  useEffect(() => {
    if (!creating) return;
    let current = true;
    api(`/groups/suggested-color?memberIds=${encodeURIComponent(form.memberIds.join(','))}`).then(result => { if (current) setSuggested(result.color); }).catch(() => {});
    return () => { current = false; };
  }, [creating, form.memberIds]);
  const color = chosen ? form.color : suggested || 'lilac';
  async function submit(event) {
    event.preventDefault();
    const result = await mutate('/groups', { ...form, color }, 'Group created. Your card is ready.');
    if (result) { setCreating(false); setChosen(false); setForm({ name: '', kind: 'trip', memberIds: [], color: '' }); navigate('group', result.id); }
  }
  return <><Heading eyebrow="BETTER TOGETHER" title="Your groups" text="Separate plans. Separate wallets. All in one place." action={<button className="button" onClick={() => setCreating(!creating)}><Icon name="plus" size={18} />New group</button>} />
    {creating && <form className="panel new-group-form" onSubmit={submit}><div className="section-heading"><h2>Create a group</h2><button className="text-button" type="button" onClick={() => setCreating(false)}>Cancel</button></div><div className="form-grid"><label>Group name<input required minLength={2} maxLength={60} placeholder="e.g. Summer in Lisbon" value={form.name} onChange={event => setForm({ ...form, name: event.target.value })} /></label><label>Group type<select value={form.kind} onChange={event => setForm({ ...form, kind: event.target.value })}><option value="trip">Trip</option><option value="home">Home</option><option value="everyday">Everyday</option></select></label></div><div className="card-look"><fieldset><legend>Card colour</legend><p className="muted">Everyone in the group sees this colour. We start you on the one your members use least.</p><ColorPicker name="new-group-color" value={color} suggested={suggested} onChange={value => { setChosen(true); setForm({ ...form, color: value }); }} /></fieldset><CardFace card={{ kind: form.kind, color, groupName: form.name.trim() || 'Your new group', ownerName: data.user.name, last4: '0000', status: 'active' }} /></div><fieldset><legend>Add demo members</legend><p className="muted">You’ll be the owner. Choose existing demo profiles to include.</p><div className="contact-options">{data.contacts.map(person => <label className="check-option" key={person.id}><input type="checkbox" checked={form.memberIds.includes(person.id)} onChange={event => setForm({ ...form, memberIds: event.target.checked ? [...form.memberIds, person.id] : form.memberIds.filter(id => id !== person.id) })} /><Avatar user={person} /><span>{person.name}</span></label>)}</div></fieldset><button className="button" disabled={busy}>Create group & your card<Icon name="arrow" size={17} /></button></form>}
    <div className="group-grid">{data.groups.map(group => <GroupTile key={group.id} group={group} onClick={() => navigate('group', group.id)} />)}</div>
  </>;
}

export function GroupDetail({ data, group, navigate, mutate, busy, initialTab = 'overview' }) {
  const [tab, setTab] = useState(initialTab);
  return <><button className="back-link" onClick={() => navigate('groups')}><Icon name="back" size={16} />All groups</button><Heading eyebrow="SHARED WALLET" title={group.name} text={`${group.members.length} members · Managed by ${group.ownerName}`} />
    <div className="tabs" aria-label="Group sections">{['overview', 'activity', 'rules'].map(item => <button key={item} className={tab === item ? 'selected' : ''} onClick={() => setTab(item)}>{item === 'rules' ? 'Spending rules' : item === 'overview' ? 'Overview' : `Activity${group.pendingCount ? ` (${group.pendingCount})` : ''}`}</button>)}</div>
    {tab === 'overview' && <div className="two-column"><div className="overview-stack"><div className={`wallet-hero`}><span className="eyebrow">AVAILABLE IN WALLET</span><strong>{money(group.balanceCents)}</strong><details className="wallet-breakdown"><summary>Wallet breakdown</summary><dl className="balance-lines wallet-stats">{walletLines(group).map(([label, cents]) => <div key={label}><dt>{label}</dt><dd>{signed(cents)}</dd></div>)}</dl></details><div className="hero-actions"><button className="button" onClick={() => navigate('cards', group.myCardId)}>Use your card<Icon name="arrow" size={16} /></button><button className="button light" onClick={() => navigate('fund', group.id)}><Icon name="plus" size={16} />Contribute</button></div></div><BalanceCard data={data} group={group} navigate={navigate} mutate={mutate} busy={busy} /></div><section className="panel"><div className="section-heading"><h2>Members & balances</h2></div>{group.members.map(member => { const position = group.settlement.members.find(item => item.userId === member.id); const you = member.id === data.user.id; return <details className="member-balance" key={member.id}><summary className="member-row"><Avatar user={member} /><div><strong>{member.name}{you ? ' (you)' : ''}</strong><small>{member.role}</small></div><b className={position?.outstandingCents > 0 ? 'positive' : ''}>{signed(position?.outstandingCents || 0)}</b></summary>{position && <dl className="balance-lines">{balanceLines(position, you).map(([label, cents]) => <div key={label}><dt>{label}</dt><dd>{signed(cents)}</dd></div>)}</dl>}</details>; })}</section></div>}
    {tab === 'activity' && <GroupActivity data={data} group={group} mutate={mutate} busy={busy} />}
    {tab === 'rules' && <RulesEditor key={`${group.id}-${JSON.stringify(group.rules)}`} group={group} mutate={mutate} busy={busy} />}
  </>;
}
const firstName = name => name?.split(' ')[0];
// A signed balance: + paid in more than your share, − less. Avoids "owed", which reads as Jointly owing you.
const signed = cents => cents > 0 ? `+${money(cents)}` : cents < 0 ? `−${money(-cents)}` : money(0);
// How a member's balance adds up. Cash expenses never touch the wallet, so they get their own line.
const balanceLines = (member, you = true) => [
  ['Contributed', member.contributedCents],
  [`Spent (${you ? 'your' : 'their'} share)`, -member.spentCents],
  ...(member.manualCents ? [['Paid outside the card', member.manualCents]] : []),
  ...(member.paidBackCents ? [[`Paid back to ${you ? 'you' : 'them'}`, -member.paidBackCents]] : []),
  ...(member.directCents ? [['Settled directly', member.directCents]] : []),
];
// The wallet balance as a sum: what came in, what the cards spent, what Settle up returned.
const walletLines = group => [
  ['Total contributed', group.contributedCents],
  ['Total spent', -group.spentCents],
  ...(group.paidOutCents ? [['Paid back', -group.paidOutCents]] : []),
];
// Your balance, how it adds up, and what you can do to bring it to zero.
function BalanceCard({ data, group, navigate, mutate, busy }) {
  const [confirming, setConfirming] = useState(false);
  const me = data.user.id;
  const plan = group.settlement;
  const mine = plan.members.find(member => member.userId === me);
  const closeOut = plan.payouts.find(line => line.toUserId === me);
  const owing = plan.transfers.filter(line => line.fromUserId === me);
  const owedBy = plan.transfers.filter(line => line.toUserId === me);
  const record = (line, message) => mutate(`/groups/${group.id}/settlements`, { fromUserId: line.fromUserId, toUserId: line.toUserId, amountCents: line.amountCents }, message);
  return <section className="panel settle-summary"><div className="section-heading"><h2>Your balance</h2></div>
    <p className={`settle-position ${mine.outstandingCents > 0 ? 'positive' : ''}`}>{signed(mine.outstandingCents)}</p>
    <dl className="balance-lines">{balanceLines(mine).map(([label, cents]) => <div key={label}><dt>{label}</dt><dd>{signed(cents)}</dd></div>)}</dl>
    {mine.outstandingCents < 0 && <div className="settle-options">
      <button className="button" disabled={busy} onClick={() => navigate('fund', group.id, 'overview', { amountCents: -mine.outstandingCents })}>Top up {money(-mine.outstandingCents)} to settle<Icon name="arrow" size={16} /></button>
      {owing.length > 0 && <div className="settle-direct"><h3>Or pay people directly</h3>{owing.map(line => <div className="settle-line" key={line.toUserId}><p>You owe <strong>{firstName(line.toName)}</strong> <b>{money(line.amountCents)}</b></p><button className="button small secondary" disabled={busy} onClick={() => record(line, `Marked ${money(line.amountCents)} to ${firstName(line.toName)} as paid.`)}>Mark as paid directly</button></div>)}</div>}
    </div>}
    {mine.outstandingCents > 0 && <div className="settle-options">
      {closeOut && <button className="button" disabled={busy} onClick={() => setConfirming(true)}>Close out {money(closeOut.amountCents)}<Icon name="arrow" size={16} /></button>}
      {closeOut && confirming && <CloseOutDialog group={group} balanceCents={mine.outstandingCents} line={closeOut} busy={busy} onCancel={() => setConfirming(false)} onConfirm={async () => { if (await record(closeOut, `Closed out ${money(closeOut.amountCents)}.`)) setConfirming(false); }} />}
      {owedBy.length > 0 && <div className="settle-direct"><h3>{closeOut ? 'The rest is owed to you directly' : 'Owed to you directly'}</h3>{owedBy.map(line => <div className="settle-line" key={line.fromUserId}><p><strong>{firstName(line.fromName)}</strong> owes you <b>{money(line.amountCents)}</b></p><button className="button small secondary" disabled={busy} onClick={() => record(line, `Marked ${money(line.amountCents)} from ${firstName(line.fromName)} as paid.`)}>Mark as paid</button></div>)}</div>}
    </div>}
  </section>;
}
// Confirming a close-out: what the wallet refunds, and what (if anything) is left to settle directly.
function CloseOutDialog({ group, balanceCents, line, busy, onCancel, onConfirm }) {
  const restCents = balanceCents - line.amountCents;
  return <Modal title="Close out your balance" onCancel={onCancel} actions={<><button className="button secondary" onClick={onCancel}>Cancel</button><button className="button" disabled={busy} onClick={onConfirm}>Refund {money(line.amountCents)}</button></>}>
    <p className="muted">The {group.name} wallet refunds your share of what’s left in it.</p>
    <dl className="balance-lines modal-lines">
      <div><dt>Your balance</dt><dd>{signed(balanceCents)}</dd></div>
      <div><dt>Refunded from the wallet</dt><dd>−{money(line.amountCents)}</dd></div>
      <div className="total"><dt>{restCents ? 'Still owed to you directly' : 'Balance after'}</dt><dd>{signed(restCents)}</dd></div>
    </dl>
    <p className="fine-print">In this demo, no money moves. The refund is recorded in Activity.</p>
  </Modal>;
}
function GroupActivity({ data, group, mutate, busy }) {
  const [adding, setAdding] = useState(false);
  return <section className="panel"><div className="section-heading"><h2>Activity</h2><button className="text-button" onClick={() => setAdding(!adding)} aria-expanded={adding}><Icon name={adding ? 'back' : 'plus'} size={14} />{adding ? 'Close' : 'Add expense'}</button></div>
    {adding && <ManualExpenseForm group={group} mutate={mutate} busy={busy} onDone={() => setAdding(false)} />}
    <ActivityFeed data={data} groupId={group.id} mutate={mutate} busy={busy} />
  </section>;
}
// The calendar day in the group's timezone, matching how the server checks "not in the future".
const groupToday = group => new Intl.DateTimeFormat('en-CA', { timeZone: group.timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
function ManualExpenseForm({ group, mutate, busy, onDone }) {
  const allowed = group.rules.allowedCategories;
  const today = groupToday(group);
  const [form, setForm] = useState({ merchant: '', amount: '', category: allowed[0] || '', date: today, note: '', splitWith: group.members.map(member => member.id) });
  async function submit(event) {
    event.preventDefault();
    const result = await mutate(`/groups/${group.id}/manual-expenses`, form, result => result.status === 'requires_approval' ? `Sent to ${group.ownerName} for approval.` : 'Expense added. The wallet balance is unchanged.');
    if (result) onDone();
  }
  const toggle = (memberId, checked) => setForm({ ...form, splitWith: checked ? [...form.splitWith, memberId] : form.splitWith.filter(value => value !== memberId) });
  if (!allowed.length) return <p className="inline-note">{group.name} doesn’t allow any spending categories right now.</p>;
  return <form className="manual-expense-form" onSubmit={submit} aria-label="Add expense">
    <p className="muted">For something you paid outside your {group.name} card, like cash or a personal card. It’s recorded for the group and doesn’t change the wallet balance.</p>
    <div className="form-grid"><label>Merchant<input required maxLength={80} placeholder="e.g. Taxi from the station" value={form.merchant} onChange={event => setForm({ ...form, merchant: event.target.value })} /></label><label>Amount (USD)<input required type="number" min="0.01" step="0.01" placeholder="0.00" value={form.amount} onChange={event => setForm({ ...form, amount: event.target.value })} /></label></div>
    <div className="form-grid"><label>Category<select value={form.category} onChange={event => setForm({ ...form, category: event.target.value })}>{allowed.map(item => <option key={item}>{item}</option>)}</select></label><label>Date<input required type="date" max={today} value={form.date} onChange={event => setForm({ ...form, date: event.target.value })} /></label></div>
    <label>Note (optional)<input maxLength={200} placeholder="What was it for?" value={form.note} onChange={event => setForm({ ...form, note: event.target.value })} /></label>
    <fieldset><legend>Split with</legend><div className="split-options">{group.members.map(member => <label className="check-option" key={member.id}><input type="checkbox" checked={form.splitWith.includes(member.id)} onChange={event => toggle(member.id, event.target.checked)} /><Avatar user={member} /><span>{member.name.split(' ')[0]}</span></label>)}</div></fieldset>
    {group.rules.approvalThresholdCents !== null && <p className="fine-print">Expenses of {money(group.rules.approvalThresholdCents)} or more need {group.ownerName}’s approval.</p>}
    <div className="form-actions"><button type="button" className="button secondary" onClick={onDone}>Cancel</button><button className="button" disabled={busy || !form.splitWith.length}>{busy ? 'Saving…' : 'Add expense'}<Icon name="check" size={17} /></button></div>
  </form>;
}
function RulesEditor({ group, mutate, busy }) {
  const [form, setForm] = useState({
    transactionLimit: String(group.rules.transactionLimitCents / 100), dailyMemberLimit: String(group.rules.dailyMemberLimitCents / 100), dailyWalletLimit: String(group.rules.dailyWalletLimitCents / 100),
    approvalThreshold: String((group.rules.approvalThresholdCents ?? 25000) / 100), approvals: group.rules.approvalThresholdCents !== null, allowedCategories: [...group.rules.allowedCategories],
  });
  function submit(event) {
    event.preventDefault();
    mutate(`/groups/${group.id}/rules`, { transactionLimitCents: Math.round(Number(form.transactionLimit) * 100), dailyMemberLimitCents: Math.round(Number(form.dailyMemberLimit) * 100), dailyWalletLimitCents: Math.round(Number(form.dailyWalletLimit) * 100), approvalThresholdCents: form.approvals ? Math.round(Number(form.approvalThreshold) * 100) : null, allowedCategories: form.allowedCategories }, 'Spending rules saved for this group.', 'PATCH');
  }
  return <form className="panel rules-form" onSubmit={submit}><div className="section-heading"><div><h2>A wallet everyone can trust</h2><p className="muted">These rules apply to every member’s card in {group.name}.</p></div><span className="shield-symbol"><Icon name="shield" size={26} /></span></div>
    {!group.canManage && <p className="inline-note">Only {group.ownerName}, the group owner, can edit these rules.</p>}
    <fieldset disabled={!group.canManage || busy}><legend>Spending limits · USD</legend><div className="form-grid"><label>Maximum per payment<input type="number" required min="0.01" max="1000000" step="0.01" value={form.transactionLimit} onChange={event => setForm({ ...form, transactionLimit: event.target.value })} /><small>A hard limit for a single purchase.</small></label><label>Daily limit per member<input type="number" required min="0.01" max="1000000" step="0.01" value={form.dailyMemberLimit} onChange={event => setForm({ ...form, dailyMemberLimit: event.target.value })} /><small>Across that member’s purchases in this group.</small></label><label>Daily limit for the wallet<input type="number" required min="0.01" max="1000000" step="0.01" value={form.dailyWalletLimit} onChange={event => setForm({ ...form, dailyWalletLimit: event.target.value })} /><small>Combined spending by all members.</small></label></div><p className="fine-print">Daily limits reset at midnight in {group.timezone}. Owner approval never overrides these limits.</p></fieldset>
    <fieldset disabled={!group.canManage || busy}><legend>Owner approval</legend><label className="check-option"><input type="checkbox" checked={form.approvals} onChange={event => setForm({ ...form, approvals: event.target.checked })} />Require approval for larger payments</label>{form.approvals && <label className="threshold-input">Require approval at or above (USD)<input type="number" required min="0.01" step="0.01" max="1000000" value={form.approvalThreshold} onChange={event => setForm({ ...form, approvalThreshold: event.target.value })} /></label>}</fieldset>
    <fieldset disabled={!group.canManage || busy}><legend>Allowed categories</legend><p className="muted">Purchases in unchecked categories are declined.</p><div className="category-options">{CATEGORIES.map(category => <label className="check-option" key={category}><input type="checkbox" checked={form.allowedCategories.includes(category)} onChange={event => setForm({ ...form, allowedCategories: event.target.checked ? [...form.allowedCategories, category] : form.allowedCategories.filter(value => value !== category) })} />{category}</label>)}</div></fieldset>
    {group.canManage && <button className="button" disabled={busy}>{busy ? 'Saving…' : 'Save spending rules'}<Icon name="check" size={17} /></button>}
  </form>;
}
