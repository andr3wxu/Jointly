import { useEffect, useState } from 'react';
import { Heading, Icon, Avatar, GroupIcon } from '../components/UI.jsx';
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
  return <><button className="back-link" onClick={() => navigate('groups')}><Icon name="back" size={16} />All groups</button><Heading eyebrow="SHARED WALLET" title={group.name} text={`${group.members.length} members · Managed by ${group.ownerName}`} action={<button className="button" onClick={() => navigate('fund', group.id)}><Icon name="plus" size={17} />Contribute</button>} />
    <div className="tabs" aria-label="Group sections">{['overview', 'activity', 'rules'].map(item => <button key={item} className={tab === item ? 'selected' : ''} onClick={() => setTab(item)}>{item === 'rules' ? 'Spending rules' : item === 'overview' ? 'Overview' : `Activity${group.pendingCount ? ` (${group.pendingCount})` : ''}`}</button>)}</div>
    {tab === 'overview' && <div className="two-column"><div className={`wallet-hero color-${group.color}`}><span className="eyebrow">AVAILABLE IN WALLET</span><strong>{money(group.balanceCents)}</strong><p>Shared money for your shared plans.</p><div className="wallet-stats"><div><span>Contributed</span><b>{money(group.contributedCents)}</b></div><div><span>Spent</span><b>{money(group.spentCents)}</b></div></div><button className="button light" onClick={() => navigate('cards', group.myCardId)}>Use your group card<Icon name="arrow" size={16} /></button></div><section className="panel"><div className="section-heading"><h2>Members & contributions</h2></div>{group.members.map(member => <div className="member-row" key={member.id}><Avatar user={member} /><div><strong>{member.name}{member.id === data.user.id ? ' (you)' : ''}</strong><small>{member.role}</small></div><b>{money(member.contributedCents)}</b></div>)}<p className="fine-print">Contribution history is shared. Each member’s card stays private.</p></section><section className="panel span-two color-panel"><fieldset disabled={!group.canManage || busy}><legend>Card colour</legend><p className="muted">{group.canManage ? 'Everyone in this group sees this colour on their card.' : `Only ${group.ownerName}, the group owner, can change it.`}</p><ColorPicker name={`color-${group.id}`} value={group.color} onChange={value => mutate(`/groups/${group.id}`, { color: value }, 'Card colour updated.', 'PATCH')} /></fieldset></section><section className="panel span-two"><div className="section-heading"><h2>Contribution balance</h2><span className="muted">Equal target · {money(Math.round(group.contributedCents / group.members.length))} each</span></div><p className="muted">A comparison of contributions so far; these figures are not repayments or refunds.</p><div className="balance-comparison">{group.members.map((member, index) => {
      const target = Math.floor(group.contributedCents / group.members.length) + (index < group.contributedCents % group.members.length ? 1 : 0);
      const gap = member.contributedCents - target;
      return <div key={member.id}><span>{member.name.split(' ')[0]}</span><b>{gap === 0 ? 'Even' : `${money(Math.abs(gap))} ${gap > 0 ? 'above' : 'below'}`}</b></div>;
    })}</div></section></div>}
    {tab === 'activity' && <section className="panel"><ActivityFeed data={data} groupId={group.id} mutate={mutate} busy={busy} /></section>}
    {tab === 'rules' && <RulesEditor key={`${group.id}-${JSON.stringify(group.rules)}`} group={group} mutate={mutate} busy={busy} />}
  </>;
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
