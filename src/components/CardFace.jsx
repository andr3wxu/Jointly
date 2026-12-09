import { Icon } from './UI.jsx';
import CardPattern from './CardPattern.jsx';

export default function CardFace({ card }) {
  return <div className={`card-face ${card.kind} color-${card.color} ${card.status === 'inactive' ? 'is-inactive' : ''}`}>
    <CardPattern kind={card.kind} />
    <div className="card-group-name">{card.groupName}</div>
    <div className="card-hardware"><Icon name="chip" size={35} /><Icon name="tap" size={24} /></div>
    <div className="card-number"><span>••••</span><span>••••</span><span>••••</span><span>{card.last4}</span></div>
    <div className="card-face-bottom"><span>{card.ownerName}</span><span className="card-wordmark" aria-label="Jointly">jointly<span>•</span></span></div>
  </div>;
}
