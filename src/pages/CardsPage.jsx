import { useEffect, useRef, useState } from 'react';
import CardFace from '../components/CardFace.jsx';
import ActivityFeed from '../components/ActivityFeed.jsx';
import { Heading, Icon, Status, Empty, kindIcon, Avatar, Modal } from '../components/UI.jsx';
import { money } from '../lib/api.js';
import { CATEGORIES, GROUP_COLORS } from '../../shared/model.js';
import { ColorPicker } from './GroupsPage.jsx';

export default function CardsPage({ data, cardId, setCardId, mutate, busy, navigate }) {
  const [form, setForm] = useState({ merchant: '', amount: '', category: 'Meals' });
  const [outcome, setOutcome] = useState(null);
  const [splitWith, setSplitWith] = useState(null); // null means everyone in the group
  const [newColor, setNewColor] = useState(null); // a colour waiting for the owner to confirm
  const choices = useRef(null);
  const card = data.cards.find(item => item.id === cardId) || data.cards.find(item => item.isDefault) || data.cards[0];
  const group = data.groups.find(item => item.id === card?.groupId);
  useEffect(() => {
    if (card && cardId !== card.id) setCardId(card.id);
    const selected = choices.current?.querySelector('.selected');
    if (selected) choices.current.scrollTo({ left: selected.offsetLeft, behavior: 'instant' });
  }, [card?.id, cardId, setCardId]);
  const select = id => { setCardId(id); setOutcome(null); setSplitWith(null); };
  async function pay(event) {
    event.preventDefault();
    const result = await mutate('/card-payments', { ...form, cardId: card.id, ...(splitWith ? { splitWith } : {}) }, result => result.status === 'captured' ? 'Payment completed.' : result.status === 'requires_approval' ? 'Sent to the group owner for approval.' : result.reason);
    if (result) { setOutcome(result); if (result.status !== 'declined') { setForm({ ...form, merchant: '', amount: '' }); setSplitWith(null); } }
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
          <details className="split-details"><summary>Split with <span>{!splitWith ? `Everyone in ${group.name}` : `${splitWith.length} of ${group.members.length} people`}</span></summary><div className="split-options">{group.members.map(member => { const checked = !splitWith || splitWith.includes(member.id); return <label className="check-option" key={member.id}><input type="checkbox" checked={checked} disabled={checked && splitWith?.length === 1} onChange={event => { const next = event.target.checked ? [...(splitWith || []), member.id] : (splitWith || group.members.map(item => item.id)).filter(value => value !== member.id); setSplitWith(next.length === group.members.length ? null : next); }} /><Avatar user={member} /><span>{member.name.split(' ')[0]}</span></label>; })}</div><p className="fine-print">Settle up splits this purchase only among the people checked.</p></details>
          <div className="rule-hint"><Icon name="shield" /><p>{group.rules.approvalThresholdCents === null ? 'Payments follow the group’s spending limits.' : `Payments of ${money(group.rules.approvalThresholdCents)} or more need owner approval.`}<button type="button" className="text-button" onClick={() => navigate('group', group.id, 'rules')}>View spending rules</button></p></div>
          <button className="button full" disabled={busy || card.status !== 'active'}>{busy ? 'Processing…' : card.status !== 'active' ? 'Activate your card to pay' : 'Simulate payment'}<Icon name="arrow" size={17} /></button>
          {outcome && <div className={`payment-outcome ${outcome.status}`} role="status"><Status status={outcome.status} /><p>{outcome.status === 'captured' ? `${money(outcome.amountCents)} paid to ${outcome.merchant}.` : outcome.status === 'requires_approval' ? 'No money has left the wallet. Review the pending payment in group activity.' : outcome.reason}</p></div>}
        </form>
      </div>
      <section className="panel"><div className="section-heading"><h2>Your activity · {group.name}</h2></div><ActivityFeed data={data} groupId={group.id} userId={data.user.id} limit={5} mutate={mutate} busy={busy} /></section>
      <section className="panel color-panel"><fieldset disabled={!group.canManage || busy}><legend>Card colour</legend><p className="muted">{group.canManage ? `Everyone in ${group.name} sees this colour on their card.` : `Only ${group.ownerName}, the group owner, can change it.`}</p><ColorPicker name={`color-${group.id}`} value={group.color} onChange={value => { if (value !== group.color) setNewColor(value); }} /></fieldset></section>
      {newColor && <Modal title="Change card colour?" onCancel={() => setNewColor(null)} actions={<><button className="button secondary" onClick={() => setNewColor(null)}>Cancel</button><button className="button" disabled={busy} onClick={async () => { if (await mutate(`/groups/${group.id}`, { color: newColor }, 'Card colour updated.', 'PATCH')) setNewColor(null); }}>Change to {GROUP_COLORS.find(color => color.id === newColor).label.toLowerCase()}</button></>}>
        <p className="muted">Every member of {group.name} will see their card in the new colour.</p>
        <div className="modal-card"><CardFace card={{ ...card, color: newColor }} /></div>
      </Modal>}
    </>}
  </>;
}
