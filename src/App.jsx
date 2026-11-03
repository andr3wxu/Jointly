import { useEffect, useMemo, useState } from 'react';

const members = [
  { initial: 'H', name: 'Helen Yin', tone: 'peach', role: 'Group owner' },
  { initial: 'J', name: 'Jessica Xu', tone: 'lilac', role: 'Member' },
  { initial: 'A', name: 'Aayush Patel', tone: 'mint', role: 'Member' },
  { initial: 'A', name: 'Andrew Xu', tone: 'gold', role: 'Member' },
  { initial: 'A', name: 'Aurora Shi', tone: 'rose', role: 'Member' }
];

const initialLedger = {
  balance: 14235.34,
  transactions: [
    { id: 'tx_seed_1', merchant: 'Dinner at Sushi Saito', amount: 240, icon: '🍣', actor: 'Helen', kind: 'payment', time: 'Today · 18:40' },
    { id: 'tx_seed_2', merchant: 'Helen added funds', amount: 430, icon: '↥', actor: 'Helen', kind: 'topup', time: 'Today · 10:12' },
    { id: 'tx_seed_3', merchant: 'Bullet train to Kyoto', amount: 180, icon: '🎫', actor: 'Aayush', kind: 'payment', time: 'Today · 14:15' },
    { id: 'tx_seed_4', merchant: 'Hotel breakfast', amount: 65, icon: '🏨', actor: 'Aurora', kind: 'payment', time: 'Yesterday · 09:30' }
  ]
};

const dollars = (amount) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amount);

function Avatar({ member, compact = false }) {
  return <span className={`avatar ${member.tone} ${compact ? 'compact' : ''}`}>{member.initial}</span>;
}

function Transaction({ item }) {
  const isTopup = item.kind === 'topup';
  return <article className="transaction">
    <span className="transaction-icon">{item.icon}</span>
    <div className="transaction-copy"><strong>{item.merchant}</strong><small>{isTopup ? 'Contribution to Japan 2027' : `${item.actor}'s virtual card`} · {item.time}</small></div>
    <strong className={isTopup ? 'amount positive' : 'amount negative'}>{isTopup ? '+' : '−'}{dollars(item.amount)}</strong>
  </article>;
}

function Header({ title, goHome }) {
  return <header className="screen-header"><button className="back" onClick={goHome} aria-label="Back">‹</button><h1>{title}</h1></header>;
}

export default function App() {
  const [screen, setScreen] = useState('home');
  const [ledger, setLedger] = useState(initialLedger);
  const [config, setConfig] = useState(null);
  const [apiAvailable, setApiAvailable] = useState(false);
  const [topup, setTopup] = useState('100.00');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  const refresh = async () => {
    try {
      const [ledgerResponse, configResponse] = await Promise.all([fetch('/api/ledger'), fetch('/api/config')]);
      if (!ledgerResponse.ok || !configResponse.ok) throw new Error('API unavailable');
      setLedger(await ledgerResponse.json());
      setApiAvailable(true);
      if (configResponse.ok) setConfig(await configResponse.json());
    } catch { setApiAvailable(false); setConfig({ mode: 'demo', stripeConfigured: false, webhookConfigured: false }); }
  };
  useEffect(() => { refresh(); }, []);
  useEffect(() => { if (!notice) return; const timer = setTimeout(() => setNotice(''), 3300); return () => clearTimeout(timer); }, [notice]);

  const equalShare = useMemo(() => ledger.balance / members.length, [ledger.balance]);
  const recent = ledger.transactions.slice(0, 2);
  const updateLedger = (data) => setLedger({ balance: data.balance, transactions: data.transactions });
  const request = async (url, body) => {
    const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Something went wrong.');
    return data;
  };
  const addFunds = async () => {
    setBusy(true);
    try { const data = await request('/api/ledger/topup', { amount: Number(topup) }); updateLedger(data); setScreen('home'); setNotice(`${dollars(Number(topup))} added to the group pool.`); }
    catch (error) { if (!apiAvailable && Number(topup) > 0) { setLedger(current => ({ balance: current.balance + Number(topup), transactions: [{ id: crypto.randomUUID(), merchant: 'Helen added funds', amount: Number(topup), icon: '↥', actor: 'Helen', kind: 'topup', time: 'Just now' }, ...current.transactions] })); setScreen('home'); setNotice(`${dollars(Number(topup))} added to the group pool.`); } else setNotice(error.message); } finally { setBusy(false); }
  };
  const simulate = async () => {
    setBusy(true);
    try { const data = await request('/api/payments/simulate', { amount: 42.5, merchant: 'Card payment' }); updateLedger(data); setNotice('Payment approved and added to group history.'); }
    catch (error) { if (!apiAvailable && ledger.balance >= 42.5) { setLedger(current => ({ balance: current.balance - 42.5, transactions: [{ id: crypto.randomUUID(), merchant: 'Card payment', amount: 42.5, icon: '⌁', actor: 'Helen', kind: 'payment', time: 'Just now' }, ...current.transactions] })); setNotice('Payment approved and added to group history.'); } else setNotice(error.message); } finally { setBusy(false); }
  };
  const connectStripe = async () => {
    setBusy(true);
    try { const result = await request('/api/stripe/bootstrap', {}); setNotice(`${result.cards.length} Stripe test cards created — one per member.`); await refresh(); }
    catch (error) { setNotice(error.message); } finally { setBusy(false); }
  };

  return <main className="app-shell">
    {notice && <div className="toast" role="status">{notice}</div>}
    {screen === 'home' && <section>
      <header className="hero"><div className="status"><span>9:41</span><span>● ● ● ▰</span></div><div className="greeting"><div className="profile"><Avatar member={members[0]} /><div><small>Hello,</small><strong>Helen</strong></div></div><button className="icon-button" aria-label="Settings">⚙</button></div><div className="balance-card"><span>Japan 2027 pool</span><strong>{dollars(ledger.balance)}</strong><div className="quick-actions"><button onClick={() => setScreen('fund')}><b>↥</b>Top up</button><button onClick={() => setScreen('group')}><b>＋</b>Invite</button><button onClick={() => setScreen('card')}><b>▣</b>Your card</button></div></div></header>
      <div className="content"><SectionTitle title="Your group" action="Manage" onAction={() => setScreen('group')} /><article className="group-card"><div className="group-top"><div className="trip"><span>✈</span><div><h2>Japan 2027</h2><p>5 members · 5 virtual cards enabled</p></div></div><i>Active</i></div><div className="stats"><Stat label="Virtual cards" value="5 cards" /><Stat label="Equal split" value={dollars(equalShare)} /><Stat label="Next expense" value="Meals" /></div><div className="member-stack">{members.map(m => <Avatar key={m.name} member={m} compact />)}<small>One group pool</small></div></article><SectionTitle title="Recent activity" action="See all" onAction={() => setScreen('history')} /><div className="recent">{recent.map(item => <Transaction key={item.id} item={item} />)}</div></div>
    </section>}

    {screen === 'history' && <section><Header title="Group expenses" goHome={() => setScreen('home')} /><div className="search">⌕ <span>Search expenses</span><b>☷ Filter</b></div><div className="transactions"><p className="date-label">Recent</p>{ledger.transactions.map(item => <Transaction key={item.id} item={item} />)}</div></section>}

    {screen === 'fund' && <section><Header title="Add to Japan 2027" goHome={() => setScreen('home')} /><div className="form"><div className="funding-person"><Avatar member={members[0]} /><div><strong>Helen Yin</strong><small>Funding the shared pool</small></div></div><label htmlFor="amount">Enter amount</label><input id="amount" className="amount-input" inputMode="decimal" value={topup} onChange={e => setTopup(e.target.value)} /><button className="primary" onClick={addFunds} disabled={busy}>{busy ? 'Adding…' : 'Add funds'}</button><button className="secondary" onClick={() => setScreen('home')}>Cancel</button></div></section>}

    {screen === 'group' && <section><Header title="Manage group" goHome={() => setScreen('home')} /><div className="form"><p className="label">MEMBERS</p>{members.map(member => <div className="member-row" key={member.name}><Avatar member={member} /><div><strong>{member.name}</strong><small>{member.role} · {dollars(equalShare)} contributed</small></div>{member.role === 'Group owner' && <i>Active</i>}</div>)}<button className="secondary" onClick={() => setNotice('Invite link copied.')}>＋ Invite a member</button><p className="label rules-label">SPENDING RULES</p><Rule title="Every member has a card" text="Each active member uses their own virtual card; all cards draw from this group pool." /><Rule title="$1,000 per purchase" text="Purchases over this amount need approval." /></div></section>}

    {screen === 'card' && <section><Header title="Your virtual card" goHome={() => setScreen('home')} /><div className="virtual-card"><div><b>Helen's Jointly card</b><span className="chip" /></div><small>•••• 3245</small><strong>JAPAN 2027 POOL · {dollars(ledger.balance)}</strong></div><div className="pay-panel"><span className="contactless">⌁</span><h2>Ready to pay</h2><p>This is Helen’s card. It spends from the Japan 2027 group pool alongside every member’s individual card.</p><button className="primary" onClick={simulate} disabled={busy}>{busy ? 'Processing…' : 'Simulate a $42.50 payment'}</button><button className="secondary" onClick={connectStripe} disabled={busy}>{config?.stripeConfigured ? 'Create 5 Stripe test cards' : 'Connect Stripe test account'}</button><div className="connection"><span className={config?.stripeConfigured ? 'dot ready' : 'dot'} />{config?.stripeConfigured ? 'Stripe sandbox key detected' : 'Demo mode — add STRIPE_SECRET_KEY to .env'}</div></div></section>}

    <nav className="bottom-nav"><Nav active={screen === 'home'} icon="⌂" label="Home" onClick={() => setScreen('home')} /><Nav active={screen === 'history'} icon="▤" label="History" onClick={() => setScreen('history')} /><Nav active={screen === 'card'} icon="▣" label="Cards" onClick={() => setScreen('card')} /><Nav active={screen === 'group'} icon="☷" label="Group" onClick={() => setScreen('group')} /></nav>
  </main>;
}

function SectionTitle({ title, action, onAction }) { return <div className="section-title"><h1>{title}</h1><button onClick={onAction}>{action}</button></div>; }
function Stat({ label, value }) { return <div className="stat"><small>{label}</small><strong>{value}</strong></div>; }
function Rule({ title, text }) { return <article className="rule"><strong>{title}</strong><p>{text}</p></article>; }
function Nav({ active, icon, label, onClick }) { return <button className={active ? 'active' : ''} onClick={onClick}><b>{icon}</b>{label}</button>; }
