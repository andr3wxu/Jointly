import { useEffect, useRef, useState } from 'react';
import CardFace from '../components/CardFace.jsx';
import ActivityFeed from '../components/ActivityFeed.jsx';
import { Heading, Icon, Status, Empty, kindIcon } from '../components/UI.jsx';
import { money } from '../lib/api.js';
import { CATEGORIES } from '../../shared/model.js';

export default function CardsPage({ data, cardId, setCardId, mutate, busy, navigate }) {
  const [form, setForm] = useState({ merchant: '', amount: '', category: 'Meals' });
  const [outcome, setOutcome] = useState(null);
  const choices = useRef(null);
  const card = data.cards.find(item => item.id === cardId) || data.cards.find(item => item.isDefault) || data.cards[0];
  const group = data.groups.find(item => item.id === card?.groupId);
  useEffect(() => {
    if (card && cardId !== card.id) setCardId(card.id);
    const selected = choices.current?.querySelector('.selected');
    if (selected) choices.current.scrollTo({ left: selected.offsetLeft, behavior: 'instant' });
  }, [card?.id, cardId, setCardId]);
  const select = id => { setCardId(id); setOutcome(null); };
  async function pay(event) {
    event.preventDefault();
    const result = await mutate('/card-payments', { ...form, cardId: card.id }, result => result.status === 'captured' ? 'Payment completed.' : result.status === 'requires_approval' ? 'Sent to the group owner for approval.' : result.reason);
    if (result) { setOutcome(result); if (result.status !== 'declined') setForm({ ...form, merchant: '', amount: '' }); }
  }
  return <>
    <Heading eyebrow="PERSONAL PORTFOLIO" title="Your cards" text="Your own card for every shared wallet." />
    {!card ? <Empty title="Your first card awaits">Create a group to get your own simulated card.</Empty> : <>
      <div ref={choices} className="card-choices" aria-label="Choose your card">{data.cards.map(item => <button key={item.id} className={`card-choice ${card.id === item.id ? 'selected' : ''}`} aria-pressed={card.id === item.id} onClick={() => select(item.id)}><span className={`mini-plastic ${item.kind} color-${item.color}`}><Icon name={kindIcon(item.kind)} size={16} /></span><span><strong>{item.groupName}</strong><small>•••• {item.last4} · {item.status === 'active' ? 'Active' : 'Inactive'}</small></span>{item.isDefault && <Icon name="star" size={16} />}</button>)}</div>
      <div className="two-column cards-layout">
        <div>
          <CardFace card={card} />
          <div className="card-controls"><Status status={card.status} /><button className="text-button" disabled={busy} onClick={() => mutate(`/cards/${card.id}`, { status: card.status === 'active' ? 'inactive' : 'active' }, 'Card updated.', 'PATCH')}>{card.status === 'active' ? 'Deactivate card' : 'Activate card'}</button></div>
          <button className={`default-control ${card.isDefault ? 'is-default' : ''}`} disabled={busy || card.isDefault || card.status === 'inactive'} onClick={() => mutate(`/cards/${card.id}`, { makeDefault: true }, 'Default card updated.', 'PATCH')}><Icon name={card.isDefault ? 'check' : 'star'} size={18} />{card.isDefault ? 'Your default card' : 'Set as default card'}<small>{card.status === 'inactive' ? 'Activate to set as default' : 'Selected first when you pay'}</small></button>
          <div className="panel card-wallet-info"><div className="section-heading"><h2>Connected wallet</h2><button className="text-button" onClick={() => navigate('group', group.id)}>View group <Icon name="arrow" size={14} /></button></div><span className="muted">{group.name} · Shared by {group.members.length}</span><strong className="wallet-number">{money(card.balanceCents)}</strong><div className="metrics"><div><span>Your daily allowance left</span><b>{money(card.availableTodayCents)}</b></div><div><span>Per-payment limit</span><b>{money(group.rules.transactionLimitCents)}</b></div></div></div>
        </div>
        <form className="panel payment-form" onSubmit={pay}>
          <div className="section-heading"><h2>Try a payment</h2><span className="subtle-tag">Simulation</span></div>
          <p className="muted">Use your {group.name} card. Completed payments draw from this group’s wallet.</p>
          <label>Merchant<input required maxLength={80} value={form.merchant} placeholder="e.g. Tokyo Coffee" onChange={event => setForm({ ...form, merchant: event.target.value })} /></label>
          <div className="form-grid"><label>Amount (USD)<input required type="number" min="0.01" step="0.01" value={form.amount} placeholder="0.00" onChange={event => setForm({ ...form, amount: event.target.value })} /></label><label>Category<select value={form.category} onChange={event => setForm({ ...form, category: event.target.value })}>{CATEGORIES.map(item => <option key={item}>{item}</option>)}</select></label></div>
          <div className="rule-hint"><Icon name="shield" /><p>{group.rules.approvalThresholdCents === null ? 'Payments follow the group’s spending limits.' : `Payments of ${money(group.rules.approvalThresholdCents)} or more need owner approval.`}<button type="button" className="text-button" onClick={() => navigate('group', group.id, 'rules')}>View spending rules</button></p></div>
          <button className="button full" disabled={busy || card.status !== 'active'}>{busy ? 'Processing…' : card.status !== 'active' ? 'Activate your card to pay' : 'Simulate payment'}<Icon name="arrow" size={17} /></button>
          {outcome && <div className={`payment-outcome ${outcome.status}`} role="status"><Status status={outcome.status} /><p>{outcome.status === 'captured' ? `${money(outcome.amountCents)} paid to ${outcome.merchant}.` : outcome.status === 'requires_approval' ? 'No money has left the wallet. Review the pending payment in group activity.' : outcome.reason}</p></div>}
        </form>
      </div>
      <section className="panel"><div className="section-heading"><h2>Your activity · {group.name}</h2></div><ActivityFeed data={data} groupId={group.id} userId={data.user.id} limit={5} mutate={mutate} busy={busy} /></section>
    </>}
  </>;
}
