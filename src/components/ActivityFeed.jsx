import { money, dateLabel } from '../lib/api.js';
import { Empty, Icon, Status } from './UI.jsx';

export default function ActivityFeed({ data, groupId, userId, limit, mutate, busy }) {
  const rows = [
    ...data.payments.map(item => ({ ...item, type: 'payment' })),
    ...data.contributions.map(item => ({ ...item, type: 'contribution' })),
  ].filter(item => (!groupId || item.groupId === groupId) && (!userId || item.userId === userId))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (!rows.length) return <Empty title="A fresh start">Contributions and payments will appear here.</Empty>;
  return <div className="activity-list">{(limit ? rows.slice(0, limit) : rows).map(item => {
    const group = data.groups.find(group => group.id === item.groupId);
    const isContribution = item.type === 'contribution';
    return <article className="activity-item" key={`${item.type}-${item.id}`}>
      <span className={`activity-symbol ${isContribution ? 'green' : ''}`}><Icon name={isContribution ? 'up' : 'cards'} /></span>
      <div className="activity-description"><strong>{isContribution ? 'Wallet contribution' : item.merchant}</strong><span>{item.memberName || 'Historical group expense'}{!groupId ? ` · ${group?.name}` : ''}</span><small>{dateLabel(item.createdAt)}</small></div>
      <div className="activity-value"><b className={isContribution ? 'positive' : ''}>{isContribution ? '+' : item.status === 'captured' ? '−' : ''}{money(item.amountCents)}</b>{!isContribution && <Status status={item.status} />}</div>
      {item.reason && <p className="activity-reason">{item.reason}</p>}
      {item.status === 'requires_approval' && group?.canManage && <div className="review-actions"><span>Review as group owner</span><button className="button small secondary" disabled={busy} onClick={() => mutate(`/card-payments/${item.id}/decision`, { decision: 'decline' }, 'Payment declined.')}>Decline</button><button className="button small" disabled={busy} onClick={() => mutate(`/card-payments/${item.id}/decision`, { decision: 'approve' }, result => result.status === 'captured' ? 'Payment approved.' : result.reason)}>Approve</button></div>}
    </article>;
  })}</div>;
}
