import { Icon } from './UI.jsx';

export default function CardFace({ card }) {
  return <div className={`card-face ${card.kind} ${card.status === 'inactive' ? 'is-inactive' : ''}`}>
    <div className="card-orbit orbit-one" /><div className="card-orbit orbit-two" />
    <div className="card-face-top"><span className="card-wordmark">jointly<span>•</span></span><span className="card-simulated">SIMULATED</span></div>
    <div className="card-group-name">{card.groupName}</div>
    <div className="card-hardware"><Icon name="chip" size={35} /><Icon name="tap" size={24} /></div>
    <div className="card-number"><span>••••</span><span>••••</span><span>••••</span><span>{card.last4}</span></div>
    <div className="card-face-bottom"><span>{card.ownerName}</span><span>{card.status === 'inactive' ? 'INACTIVE' : 'GROUP WALLET'}</span></div>
  </div>;
}
