import { useEffect, useMemo, useState } from 'react';

const fallback = {
  group: { name: 'Japan 2027', poolBalance: 3930, totalContributed: 4500, totalSpent: 570, perMemberTarget: 900, approvalThreshold: 2 },
  members: [
    { id: 'helen', name: 'Helen Yin', initial: 'H', tone: 'peach', role: 'Owner', contributed: 1200, contributionGap: 300 },
    { id: 'jessica', name: 'Jessica Xu', initial: 'J', tone: 'lilac', role: 'Member', contributed: 900, contributionGap: 0 },
    { id: 'aayush', name: 'Aayush Patel', initial: 'A', tone: 'mint', role: 'Member', contributed: 950, contributionGap: 50 },
    { id: 'andrew', name: 'Andrew Xu', initial: 'A', tone: 'gold', role: 'Member', contributed: 700, contributionGap: -200 },
    { id: 'aurora', name: 'Aurora Shi', initial: 'A', tone: 'rose', role: 'Member', contributed: 750, contributionGap: -150 }
  ],
  requests: [
    { id: 'rail', merchant: 'Kyoto day-trip tickets', amount: 420, category: 'Transit', requester: 'Aayush Patel', requestedBy: 'aayush', status: 'pending', approvals: ['helen'], approvalCount: 1, createdAt: 'Today' },
    { id: 'hotel', merchant: 'Osaka hotel deposit', amount: 680, category: 'Lodging', requester: 'Aurora Shi', requestedBy: 'aurora', status: 'approved', approvals: ['helen', 'jessica'], approvalCount: 2, createdAt: 'Yesterday' }
  ],
  transactions: [
    { id: 'sushi', kind: 'expense', merchant: 'Dinner at Sushi Saito', amount: 240, category: 'Meals', actor: 'Group pool', time: 'Today · 18:40' },
    { id: 'rail-expense', kind: 'expense', merchant: 'Bullet train to Kyoto', amount: 180, category: 'Transit', actor: 'Group pool', time: 'Today · 14:15' },
    { id: 'helen', kind: 'contribution', merchant: 'Helen Yin added funds', amount: 1200, category: 'Contribution', actor: 'Helen Yin', time: 'Trip setup' }
  ]
};
const dollars = (amount) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amount || 0);

function Avatar({ member, compact = false }) { return <span className={`avatar ${member.tone} ${compact ? 'compact' : ''}`}>{member.initial}</span>; }
function Header({ title, onBack }) { return <header className="screen-header"><button className="back" onClick={onBack} aria-label="Back">‹</button><h1>{title}</h1></header>; }
function Status({ value }) { return <span className={`status-pill ${value}`}>{value}</span>; }
function SectionTitle({ title, action, onAction }) { return <div className="section-title"><h1>{title}</h1>{action && <button onClick={onAction}>{action}</button>}</div>; }
function Nav({ active, icon, label, onClick }) { return <button className={active ? 'active' : ''} onClick={onClick}><b>{icon}</b>{label}</button>; }

function Transaction({ item }) {
  const contribution = item.kind === 'contribution';
  return <article className="transaction"><span className="transaction-icon">{contribution ? '↥' : item.category === 'Meals' ? '🍣' : item.category === 'Transit' ? '🎫' : '✦'}</span><div className="transaction-copy"><strong>{item.merchant}</strong><small>{item.category} · {item.time}</small></div><strong className={contribution ? 'amount positive' : 'amount negative'}>{contribution ? '+' : '−'}{dollars(item.amount)}</strong></article>;
}

export default function App() {
  const [screen, setScreen] = useState('home');
  const [appData, setAppData] = useState(fallback);
  const [config, setConfig] = useState({ stripeConfigured: false });
  const [apiAvailable, setApiAvailable] = useState(false);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [memberId, setMemberId] = useState('helen');
  const [amount, setAmount] = useState('100.00');
  const [requestForm, setRequestForm] = useState({ merchant: '', amount: '', category: 'Meals', requestedBy: 'helen' });

  const refresh = async () => {
    try {
      const [appResponse, configResponse] = await Promise.all([fetch('/api/app'), fetch('/api/config')]);
      if (!appResponse.ok || !configResponse.ok) throw new Error('Local API is unavailable.');
      setAppData(await appResponse.json()); setConfig(await configResponse.json()); setApiAvailable(true);
    } catch { setApiAvailable(false); }
  };
  useEffect(() => { refresh(); }, []);
  useEffect(() => { if (!notice) return; const timeout = setTimeout(() => setNotice(''), 3500); return () => clearTimeout(timeout); }, [notice]);
  const poolPercent = useMemo(() => Math.min(100, (appData.group.poolBalance / appData.group.totalContributed) * 100), [appData]);
  const call = async (url, body = {}) => {
    const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Something went wrong.');
    return data;
  };
  const run = async (work) => { setBusy(true); try { await work(); await refresh(); } catch (error) { setNotice(error.message); } finally { setBusy(false); } };
  const contribute = () => run(async () => { await call('/api/contributions', { memberId, amount: Number(amount) }); setNotice(`${dollars(Number(amount))} added to the group pool.`); setScreen('home'); });
  const stripeCheckout = () => run(async () => { const result = await call('/api/stripe/contribution-checkout', { memberId, amount: Number(amount) }); window.location.assign(result.url); });
  const createRequest = () => run(async () => { await call('/api/requests', { ...requestForm, amount: Number(requestForm.amount) }); setRequestForm({ merchant: '', amount: '', category: 'Meals', requestedBy: 'helen' }); setNotice('Spend request submitted for approval.'); setScreen('requests'); });
  const decide = (id, decision) => run(async () => { await call(`/api/requests/${id}/decision`, { memberId: 'helen', decision }); setNotice(decision === 'approve' ? 'Approval recorded.' : 'Spend request declined.'); });
  const complete = (id) => run(async () => { await call(`/api/requests/${id}/complete`); setNotice('Expense recorded and deducted from the pool.'); });
  const inactive = !apiAvailable;

  return <main className="app-shell">
    {notice && <div className="toast" role="status">{notice}</div>}
    {screen === 'home' && <section><header className="hero"><div className="status"><span>9:41</span><span>● ● ● ▰</span></div><div className="greeting"><div className="profile"><Avatar member={appData.members[0]} /><div><small>Japan 2027</small><strong>Helen’s group</strong></div></div><button className="icon-button" onClick={() => setScreen('group')} aria-label="Group settings">☷</button></div><div className="balance-card"><span>Available group pool</span><strong>{dollars(appData.group.poolBalance)}</strong><div className="pool-meter"><i style={{ width: `${poolPercent}%` }} /></div><small>{dollars(appData.group.totalContributed)} contributed · {dollars(appData.group.totalSpent)} spent</small><div className="quick-actions"><button onClick={() => setScreen('fund')}><b>↥</b>Contribute</button><button onClick={() => setScreen('new-request')}><b>＋</b>Request spend</button><button onClick={() => setScreen('settle')}><b>⇆</b>Settle up</button></div></div></header><div className="content">{inactive && <div className="offline-note">Preview mode — run <code>npm run dev</code> for persistent group actions.</div>}<SectionTitle title="Spend requests" action="See all" onAction={() => setScreen('requests')} /><div className="request-preview">{appData.requests.slice(0, 2).map(item => <RequestCard key={item.id} item={item} threshold={appData.group.approvalThreshold} onApprove={() => decide(item.id, 'approve')} onComplete={() => complete(item.id)} busy={busy} />)}</div><SectionTitle title="Recent activity" action="History" onAction={() => setScreen('activity')} /><div className="recent">{appData.transactions.slice(0, 3).map(item => <Transaction key={item.id} item={item} />)}</div></div></section>}

    {screen === 'activity' && <section><Header title="Group activity" onBack={() => setScreen('home')} /><div className="transactions"><p className="date-label">ALL ACTIVITY</p>{appData.transactions.map(item => <Transaction key={item.id} item={item} />)}</div></section>}

    {screen === 'fund' && <section><Header title="Contribute to pool" onBack={() => setScreen('home')} /><div className="form"><p className="helper">A contribution increases the group’s available pool. In local demo mode, it is a ledger entry; Stripe Checkout is test-only.</p><label>Who is contributing?</label><select value={memberId} onChange={e => setMemberId(e.target.value)}>{appData.members.map(member => <option key={member.id} value={member.id}>{member.name}</option>)}</select><label htmlFor="contribution">Contribution amount</label><input id="contribution" className="amount-input" inputMode="decimal" value={amount} onChange={e => setAmount(e.target.value)} /><button className="primary" disabled={busy || inactive} onClick={contribute}>{busy ? 'Saving…' : 'Record contribution'}</button><button className="secondary" disabled={busy || inactive || !config.stripeConfigured} onClick={stripeCheckout}>{config.stripeConfigured ? 'Pay with Stripe test checkout' : 'Stripe Checkout unavailable'}</button></div></section>}

    {screen === 'new-request' && <section><Header title="Request group spend" onBack={() => setScreen('home')} /><div className="form"><p className="helper">An approved request can be marked paid from the group pool. It’s a transparent replacement for a shared card.</p><label>Requested by</label><select value={requestForm.requestedBy} onChange={e => setRequestForm({ ...requestForm, requestedBy: e.target.value })}>{appData.members.map(member => <option key={member.id} value={member.id}>{member.name}</option>)}</select><label>Merchant or purchase</label><input value={requestForm.merchant} placeholder="e.g. Tokyo Metro passes" onChange={e => setRequestForm({ ...requestForm, merchant: e.target.value })} /><div className="input-grid"><label>Amount<input inputMode="decimal" value={requestForm.amount} placeholder="0.00" onChange={e => setRequestForm({ ...requestForm, amount: e.target.value })} /></label><label>Category<select value={requestForm.category} onChange={e => setRequestForm({ ...requestForm, category: e.target.value })}>{['Meals', 'Transit', 'Lodging', 'Activities', 'Other'].map(category => <option key={category}>{category}</option>)}</select></label></div><button className="primary" disabled={busy || inactive} onClick={createRequest}>{busy ? 'Submitting…' : 'Submit for approval'}</button></div></section>}

    {screen === 'requests' && <section><Header title="Spend requests" onBack={() => setScreen('home')} /><div className="content"><button className="primary compact-button" onClick={() => setScreen('new-request')}>＋ New spend request</button><div className="request-list">{appData.requests.map(item => <RequestCard key={item.id} item={item} threshold={appData.group.approvalThreshold} onApprove={() => decide(item.id, 'approve')} onComplete={() => complete(item.id)} busy={busy || inactive} />)}</div></div></section>}

    {screen === 'settle' && <section><Header title="Settle contributions" onBack={() => setScreen('home')} /><div className="content"><div className="settlement-hero"><span>Equal pool target</span><strong>{dollars(appData.group.perMemberTarget)}</strong><p>Each member’s suggested contribution for the current pool.</p></div>{appData.members.map(member => <article className="settlement-row" key={member.id}><Avatar member={member} /><div><strong>{member.name}</strong><small>{dollars(member.contributed)} contributed</small></div><div className={member.contributionGap >= 0 ? 'settlement positive' : 'settlement negative'}><b>{member.contributionGap >= 0 ? 'Credit' : 'To add'}</b><span>{dollars(Math.abs(member.contributionGap))}</span></div></article>)}<p className="footnote">This suggests equal contributions; it does not initiate real transfers.</p></div></section>}

    {screen === 'group' && <section><Header title="Japan 2027 group" onBack={() => setScreen('home')} /><div className="form"><p className="label">MEMBERS</p>{appData.members.map(member => <article className="member-row" key={member.id}><Avatar member={member} /><div><strong>{member.name}</strong><small>{member.role} · {dollars(member.contributed)} contributed</small></div>{member.role === 'Owner' && <i>Owner</i>}</article>)}<p className="label rules-label">POOL RULES</p><article className="rule"><strong>{appData.group.approvalThreshold} approvals required</strong><p>Spend requests need approval before they can be recorded as paid.</p></article><article className="rule"><strong>Equal contribution target</strong><p>Jointly calculates each member’s contribution gap automatically.</p></article></div></section>}

    <nav className="bottom-nav"><Nav active={screen === 'home'} icon="⌂" label="Home" onClick={() => setScreen('home')} /><Nav active={screen === 'activity'} icon="▤" label="Activity" onClick={() => setScreen('activity')} /><Nav active={screen === 'requests'} icon="✓" label="Requests" onClick={() => setScreen('requests')} /><Nav active={screen === 'settle'} icon="⇆" label="Settle" onClick={() => setScreen('settle')} /></nav>
  </main>;
}

function RequestCard({ item, threshold, onApprove, onComplete, busy }) {
  const canApprove = item.status === 'pending' && !item.approvals.includes('helen');
  return <article className="request-card"><div className="request-top"><div><span className="category">{item.category}</span><h2>{item.merchant}</h2><p>Requested by {item.requester} · {item.createdAt}</p></div><strong>{dollars(item.amount)}</strong></div><div className="request-footer"><span><b>{item.approvalCount}/{threshold}</b> approvals</span><Status value={item.status} /></div>{canApprove && <button className="inline-action" disabled={busy} onClick={onApprove}>Approve as Helen</button>}{item.status === 'approved' && <button className="inline-action paid" disabled={busy} onClick={onComplete}>Mark paid from pool</button>}</article>;
}
