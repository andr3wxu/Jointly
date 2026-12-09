import { useEffect, useRef, useState } from 'react';
import HomePage from './pages/HomePage.jsx';
import CardsPage from './pages/CardsPage.jsx';
import { GroupsPage, GroupDetail } from './pages/GroupsPage.jsx';
import ContributionPage from './pages/ContributionPage.jsx';
import ActivityFeed from './components/ActivityFeed.jsx';
import { Avatar, Heading, Icon } from './components/UI.jsx';
import { api } from './lib/api.js';

const navigation = [{ id: 'home', title: 'Overview', icon: 'home' }, { id: 'groups', title: 'Groups', icon: 'groups' }, { id: 'cards', title: 'Cards', icon: 'cards' }, { id: 'activity', title: 'Activity', icon: 'activity' }];
const initialQuery = new URLSearchParams(window.location.search);

export default function App() {
  const [data, setData] = useState(null);
  const [config, setConfig] = useState({});
  const [page, setPage] = useState(initialQuery.get('checkout') === 'success' ? 'group' : initialQuery.has('checkout') ? 'fund' : 'home');
  const [groupId, setGroupId] = useState(initialQuery.get('group'));
  const [cardId, setCardId] = useState(null);
  const [groupTab, setGroupTab] = useState('overview');
  const [settle, setSettle] = useState(null);
  const [activityGroup, setActivityGroup] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const working = useRef(false);
  const revision = useRef(0);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let mounted = true;
    async function load(initial = false) {
      if (working.current) return;
      const atRevision = revision.current;
      try {
        const [app, settings] = await Promise.all([api('/app'), api('/config')]);
        if (!mounted || atRevision !== revision.current || working.current) return;
        setData(app); setConfig(settings);
        if (initial) setError('');
      } catch (failure) { if (mounted) setError(failure.message); }
    }
    load(true);
    const interval = setInterval(() => load(), 5000);
    return () => { mounted = false; clearInterval(interval); };
  }, [retry]);
  useEffect(() => {
    if (initialQuery.has('checkout')) {
      setNotice(initialQuery.get('checkout') === 'success' ? 'Checkout finished. Your wallet will update when Stripe confirms payment.' : 'Checkout cancelled. No contribution has been added.');
      window.history.replaceState({}, '', window.location.pathname.replace(/\/{2,}/g, '/'));
    }
  }, []);
  useEffect(() => { if (notice) { const timeout = setTimeout(() => setNotice(''), 7000); return () => clearTimeout(timeout); } }, [notice]);

  function navigate(next, id, tab = 'overview', settleWith = null) {
    setPage(next); setError('');
    setGroupTab(tab);
    // Topping up to settle locks the contribution form to one group and the exact amount you owe.
    setSettle(next === 'fund' ? settleWith : null);
    if (next === 'cards') setCardId(id || null);
    else if (id) setGroupId(id);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }
  async function mutate(path, body, message, method) {
    if (working.current) return;
    working.current = true; revision.current++; setBusy(true); setError('');
    try {
      const response = await api(path, body, method);
      setData(response.app);
      setNotice(typeof message === 'function' ? message(response.result) : message || 'Saved.');
      return response.result;
    } catch (failure) { setError(failure.message); }
    finally { working.current = false; setBusy(false); }
  }
  async function checkout(id, amount) {
    if (working.current) return;
    working.current = true; revision.current++; setBusy(true); setError('');
    try {
      const { url } = await api('/stripe/contribution-checkout', { groupId: id, amount });
      window.location.assign(url);
    } catch (failure) { setError(failure.message); }
    finally { working.current = false; setBusy(false); }
  }
  if (!data) return <div className="loading-screen"><div className="wordmark">jointly<span>•</span></div>{error ? <><p role="alert">{error}</p><button className="button" onClick={() => setRetry(retry + 1)}>Try again</button></> : <p>Opening your wallets…</p>}</div>;
  const group = data.groups.find(item => item.id === groupId) || data.groups[0];
  const props = { data, mutate, busy, navigate };
  const currentNav = page === 'group' || page === 'fund' ? 'groups' : page;
  return <div className="app-shell">
    <aside className="sidebar"><button className="wordmark" onClick={() => navigate('home')} aria-label="Jointly home">jointly<span>•</span></button><span className="sidebar-caption">MONEY, TOGETHER.</span><nav aria-label="Main navigation">{navigation.map(item => <button key={item.id} aria-current={currentNav === item.id ? 'page' : undefined} className={currentNav === item.id ? 'selected' : ''} onClick={() => navigate(item.id)}><Icon name={item.icon} /><span>{item.title}</span></button>)}</nav><div className="sidebar-bottom"><div className="sidebar-note"><Icon name="shield" /><p>Your cards.<br /><strong>Your shared plans.</strong></p></div><div className="profile"><Avatar user={data.user} /><div><strong>{data.user.name}</strong><small>Demo profile</small></div></div></div></aside>
    <div className="main-shell"><header className="topbar"><span className="mobile-wordmark">jointly<span>•</span></span><div className="topbar-right"><span className="currency-label">USD</span><Avatar user={data.user} /></div></header>
      <main>{error && <div className="error-banner" role="alert"><span>{error}</span><button onClick={() => setError('')} aria-label="Dismiss error">×</button></div>}
        {page === 'home' && <HomePage {...props} />}
        {page === 'cards' && <CardsPage {...props} cardId={cardId} setCardId={setCardId} />}
        {page === 'groups' && <GroupsPage {...props} />}
        {page === 'group' && group && <GroupDetail {...props} key={`${group.id}-${groupTab}`} group={group} initialTab={groupTab} />}
        {page === 'fund' && group && <ContributionPage {...props} key={settle ? `settle-${settle.amountCents}` : 'fund'} settle={settle} config={config} groupId={group.id} setGroupId={setGroupId} checkout={checkout} />}
        {page === 'activity' && <><Heading eyebrow="THE SHARED PICTURE" title="Activity" text="Contributions and payments across your group wallets." action={<label className="filter-label">Group<select value={activityGroup} onChange={event => setActivityGroup(event.target.value)}><option value="">All groups</option>{data.groups.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>} /><section className="panel"><ActivityFeed {...props} groupId={activityGroup || undefined} /></section></>}
      </main><footer className="app-footer">A little yours. A little ours. <span>Jointly.</span></footer>
    </div>
    {notice && <div className="toast" role="status"><Icon name="check" size={18} /><span>{notice}</span><button aria-label="Dismiss notification" onClick={() => setNotice('')}>×</button></div>}
  </div>;
}
