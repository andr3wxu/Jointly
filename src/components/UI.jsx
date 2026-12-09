import { useEffect, useRef } from 'react';

export function Icon({ name, size = 20, ...props }) {
  const paths = {
    home: <><path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z" /></>,
    cards: <><rect x="3" y="5" width="18" height="14" rx="3" /><path d="M3 10h18M7 15h4" /></>,
    groups: <><circle cx="9" cy="8" r="3" /><path d="M3 21v-3a6 6 0 0 1 12 0v3M16 5a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 4v3" /></>,
    activity: <><path d="M4 4h16v16H4zM8 8h8M8 12h8M8 16h4" /></>,
    arrow: <path d="m9 5 7 7-7 7" />,
    plus: <path d="M12 5v14M5 12h14" />,
    back: <path d="m15 5-7 7 7 7" />,
    shield: <><path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6z" /><path d="m8 12 3 3 5-6" /></>,
    wallet: <><rect x="3" y="5" width="18" height="15" rx="3" /><path d="M17 11h4v5h-4a2.5 2.5 0 0 1 0-5ZM4 5l13-3v3" /></>,
    star: <path d="m12 3 3 6 6 1-4.5 4.5 1 6.5-5.5-3-5.5 3 1-6.5L3 10l6-1Z" />,
    chip: <><rect x="3" y="5" width="18" height="14" rx="3" /><path d="M9 5v14m6-14v14M3 12h6m6 0h6" /></>,
    tap: <><path d="M7 10a4 4 0 0 1 0 4m4-7a9 9 0 0 1 0 10m4-13a14 14 0 0 1 0 16" /></>,
    trip: <path d="m2 14 9-3 4-8 3 1-2 8 5 4-1 2-7-2-5 5-2-1 3-5-6 1Z" />,
    check: <path d="m5 12 4 4L19 6" />,
    lock: <><rect x="5" y="10" width="14" height="11" rx="2" /><path d="M8 10V6a4 4 0 0 1 8 0v4m-4 5v2" /></>,
    up: <path d="m5 12 7-7 7 7m-7-7v15" />,
    flag: <path d="M5 21V4m0 0h11l-2 4 2 4H5" />,
    receipt: <><path d="M6 3h12v18l-3-2-3 2-3-2-3 2Z" /><path d="M9 8h6M9 12h6" /></>,
    swap: <path d="M4 8h13l-3-3m6 11H7l3 3" />,
  };
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>{paths[name] || paths.wallet}</svg>;
}
export function Avatar({ user }) { return <span className={`avatar ${user.tone || 'lilac'}`} aria-label={user.name}>{user.initial || user.name?.[0]}</span>; }
export function Status({ status }) {
  const labels = { active: 'Active', inactive: 'Inactive', captured: 'Completed', requires_approval: 'Needs approval', declined: 'Declined', moved: 'Moved', pending_move: 'Move requested' };
  return <span className={`badge ${status}`}><i />{labels[status] || status}</span>;
}
export function Heading({ eyebrow, title, text, action }) { return <div className="page-heading"><div>{eyebrow && <p className="eyebrow">{eyebrow}</p>}<h1>{title}</h1>{text && <p className="muted">{text}</p>}</div>{action}</div>; }
export const kindIcon = kind => kind === 'trip' ? 'trip' : kind === 'home' ? 'home' : 'groups';
export function GroupIcon({ group }) { return <span className={`group-icon ${group.kind} color-${group.color}`}><Icon name={kindIcon(group.kind)} /></span>; }
export function Empty({ title, children }) { return <div className="empty"><Icon name="wallet" size={30} /><h3>{title}</h3><p>{children}</p></div>; }

// A confirmation dialog. Native <dialog> traps focus; Esc and clicking the backdrop cancel.
export function Modal({ title, children, actions, onCancel }) {
  const ref = useRef(null);
  useEffect(() => { const dialog = ref.current; dialog.showModal(); return () => dialog.close(); }, []);
  return <dialog ref={ref} className="modal" aria-label={title} onCancel={event => { event.preventDefault(); onCancel(); }} onClick={event => { if (event.target === ref.current) onCancel(); }}>
    <div className="modal-body"><h2>{title}</h2>{children}<div className="modal-actions">{actions}</div></div>
  </dialog>;
}
