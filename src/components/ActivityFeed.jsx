import { useState } from 'react';
import { money, dateLabel } from '../lib/api.js';
import { Empty, Icon, Status } from './UI.jsx';

export default function ActivityFeed({ data, groupId, userId, limit, mutate, busy }) {
  const [moving, setMoving] = useState(null);
  const rows = [
    ...data.payments.map(item => ({ ...item, type: 'payment' })),
    ...data.contributions.map(item => ({ ...item, type: 'contribution' })),
  ].filter(item => (!groupId || item.groupId === groupId || item.movedFrom?.groupId === groupId) && (!userId || item.userId === userId))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (!rows.length) return <Empty title="A fresh start">Contributions and payments will appear here.</Empty>;
  async function requestMove(item) {
    const result = await mutate(`/card-payments/${item.id}/correction`, { toGroupId: moving.toGroupId }, `Move sent to ${data.groups.find(group => group.id === item.groupId)?.ownerName || 'the group owner'} for review.`);
    if (result) setMoving(null);
  }
  return <div className="activity-list">{(limit ? rows.slice(0, limit) : rows).map(item => {
    const group = data.groups.find(entry => entry.id === item.groupId);
    const isContribution = item.type === 'contribution';
    // A moved payment no longer counts in the group it left; show it there without the debit.
    const movedAway = Boolean(item.movedFrom) && (groupId ? groupId === item.movedFrom.groupId : !group);
    const shownGroup = movedAway ? data.groups.find(entry => entry.id === item.movedFrom.groupId) : group;
    const groupName = movedAway ? item.movedFrom.groupName : item.groupName || group?.name;
    const pendingMove = item.correction?.status === 'pending';
    const otherGroups = data.groups.filter(entry => entry.id !== item.groupId);
    return <article className="activity-item" key={`${item.type}-${item.id}`}>
      <span className={`activity-symbol ${isContribution ? 'green' : `color-${shownGroup?.color || 'lilac'}`}`}><Icon name={isContribution ? 'up' : 'cards'} /></span>
      <div className="activity-description"><strong>{isContribution ? 'Wallet contribution' : item.merchant}</strong><span>{item.memberName || 'Historical group expense'}{!groupId && <> · <i className={`group-dot color-${shownGroup?.color || 'lilac'}`} aria-hidden="true" />{groupName}</>}</span><small>{dateLabel(item.createdAt)}</small></div>
      <div className="activity-value"><b className={isContribution ? 'positive' : ''}>{isContribution ? '+' : item.status === 'captured' && !movedAway ? '−' : ''}{money(item.amountCents)}</b>{!isContribution && <Status status={movedAway ? 'moved' : pendingMove ? 'pending_move' : item.status} />}</div>
      {item.reason && <p className="activity-reason">{item.reason}</p>}
      {item.movedFrom && <p className="activity-note"><Icon name="swap" /><span>{movedAway ? `Moved to ${item.groupName}` : `Moved from ${item.movedFrom.groupName}`} · approved by {item.movedFrom.approvedByName}</span></p>}
      {pendingMove && <p className="activity-note"><Icon name="flag" /><span>Wrong card. {item.correction.requestedByName} asked to move this to {item.correction.toGroupName}.</span></p>}
      {item.correction?.status === 'declined' && item.userId === data.user.id && <p className="activity-reason">Move to {item.correction.toGroupName} declined: {item.correction.reason}</p>}
      {item.status === 'requires_approval' && group?.canManage && <div className="review-actions"><span>Review as group owner</span><button className="button small secondary" disabled={busy} onClick={() => mutate(`/card-payments/${item.id}/decision`, { decision: 'decline' }, 'Payment declined.')}>Decline</button><button className="button small" disabled={busy} onClick={() => mutate(`/card-payments/${item.id}/decision`, { decision: 'approve' }, result => result.status === 'captured' ? 'Payment approved.' : result.reason)}>Approve</button></div>}
      {pendingMove && group?.canManage && <div className="review-actions"><span>Move to {item.correction.toGroupName}?</span><button className="button small secondary" disabled={busy} onClick={() => mutate(`/card-payments/${item.id}/correction/decision`, { decision: 'decline' }, 'Move declined.')}>Decline move</button><button className="button small" disabled={busy} onClick={() => mutate(`/card-payments/${item.id}/correction/decision`, { decision: 'approve' }, result => result.status === 'approved' ? `Moved to ${item.correction.toGroupName}.` : result.reason)}>Approve move</button></div>}
      {item.canFlag && !movedAway && (moving?.id === item.id
        ? <form className="move-form" onSubmit={event => { event.preventDefault(); requestMove(item); }}><label>Move to<select value={moving.toGroupId} onChange={event => setMoving({ ...moving, toGroupId: event.target.value })}>{otherGroups.map(entry => <option key={entry.id} value={entry.id}>{entry.name}</option>)}</select></label><button type="button" className="button small secondary" onClick={() => setMoving(null)}>Cancel</button><button className="button small" disabled={busy}>Request move</button></form>
        : <div className="row-actions"><button className="text-button" onClick={() => setMoving({ id: item.id, toGroupId: otherGroups[0]?.id })}><Icon name="flag" size={14} />Wrong card</button></div>)}
    </article>;
  })}</div>;
}
