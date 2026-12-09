import { Heading, Icon, Avatar } from '../components/UI.jsx';
import CardFace from '../components/CardFace.jsx';
import ActivityFeed from '../components/ActivityFeed.jsx';
import { GroupTile } from './GroupsPage.jsx';
import { money } from '../lib/api.js';

export default function HomePage({ data, navigate, mutate, busy }) {
  const card = data.cards.find(item => item.isDefault);
  return <>
    <Heading eyebrow="A LITTLE MORE TOGETHER" title={`Hey, ${data.user.name.split(' ')[0]}.`} text="One place for the money you share." />
    <div className="home-overview">
      <section className="home-summary"><span className="eyebrow">ACROSS YOUR GROUP WALLETS</span><strong className="summary-amount">{money(data.groups.reduce((sum, group) => sum + group.balanceCents, 0))}</strong><p>Shared balances, ready for your next plan.</p><div className="summary-bottom"><div className="summary-count"><Icon name="groups" /><b>{data.groups.length}</b><span>groups</span></div><div className="summary-count"><Icon name="cards" /><b>{data.cards.filter(item => item.status === 'active').length}</b><span>active cards</span></div></div><button className="button summary-contribute" onClick={() => navigate('fund')}><Icon name="plus" size={18} />Contribute</button></section>
      <section className="home-card"><div className="section-heading"><h2>Your default card</h2><button className="text-button" onClick={() => navigate('cards')}>All cards <Icon name="arrow" size={14} /></button></div>{card ? <button className="card-preview-button" onClick={() => navigate('cards', card.id)} aria-label={`Use your ${card.groupName} card`}><CardFace card={card} /></button> : <div className="inline-note">Activate a card in Cards to set a default.</div>}</section>
    </div>
    <section><div className="section-heading"><h2>Your groups <span className="count">{data.groups.length}</span></h2><button className="text-button" onClick={() => navigate('groups')}>Manage groups <Icon name="arrow" size={14} /></button></div><div className="group-grid">{data.groups.map(group => <GroupTile key={group.id} group={group} onClick={() => navigate('group', group.id)} />)}</div></section>
    <section className="panel"><div className="section-heading"><h2>Recent activity</h2><button className="text-button" onClick={() => navigate('activity')}>View all <Icon name="arrow" size={14} /></button></div><ActivityFeed data={data} limit={5} mutate={mutate} busy={busy} /></section>
    <div className="privacy-note"><Avatar user={data.user} /><p>You’re viewing Jointly as <strong>{data.user.name}</strong>. Only your cards appear in your portfolio.</p></div>
  </>;
}
