import { render } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import './styles.css';
import type { Data } from './types.ts';
import { unlock, update } from './lib/load.ts';
import { useRoute } from './lib/router.ts';
import { Today } from './pages/Today.tsx';
import { Growth } from './pages/Growth.tsx';
import { Mix } from './pages/Mix.tsx';
import { Holding, Holdings } from './pages/Holdings.tsx';
import { Dividends } from './pages/Dividends.tsx';
import { Records } from './pages/Records.tsx';

const NAV = [['today', 'Today'], ['growth', 'Growth'], ['mix', 'Mix'], ['holdings', 'Holdings'], ['dividends', 'Dividends'], ['records', 'Records']] as const;
const KEY = 'my-finance-password'; // this tab only

function Unlock({ onData }: { onData: (d: Data) => void }) {
    const [error, setError] = useState(''), [busy, setBusy] = useState(() => !!sessionStorage.getItem(KEY));
    const open = async (password: string) => {
        setBusy(true); setError('');
        try { const d = await unlock(password); sessionStorage.setItem(KEY, password); onData(d); }
        catch (e) { sessionStorage.removeItem(KEY); setError((e as Error).message); setBusy(false); }
    };
    useEffect(() => { const p = sessionStorage.getItem(KEY); if (p) open(p); }, []);
    if (busy) return <p class="empty">Opening…</p>;
    return <form class="unlock panel" onSubmit={e => { e.preventDefault(); open(String(new FormData(e.currentTarget as HTMLFormElement).get('password'))); }}>
        <h1>My Finance</h1>
        <label for="password">Password</label>
        <input id="password" name="password" type="password" autocomplete="current-password" autofocus required />
        {error && <p class="down" role="alert">{error}</p>}
        <button type="submit">Open</button>
    </form>;
}

function App() {
    const route = useRoute(), [data, setData] = useState<Data | null>(null), [section = 'today', id] = route.path;
    // Like the old site, look for a newer sync whenever a page is opened, and on coming back to this tab.
    const [failed, setFailed] = useState(false), checked = useRef(0), busy = useRef(false), current = useRef<Data | null>(null);
    const check = async (from: Data) => {
        if (busy.current || Date.now() - checked.current < 2 * 60_000) return;
        checked.current = Date.now();
        const password = sessionStorage.getItem(KEY);
        if (!password) return;
        const open = (d: Data) => { setFailed(false); if (sessionStorage.getItem(KEY)) show(d); };
        busy.current = true;
        try { open(await update(from, password, open)); }
        catch (e) { console.warn('Could not check for a newer sync:', (e as Error).message); setFailed(true); }
        finally { busy.current = false; }
    };
    const show = (d: Data | null) => { current.current = d; setData(d); };
    // Show the newest straight away, but don't wait long for GitHub.
    const opened = async (d: Data) => {
        checked.current = 0;
        await Promise.race([check(d), new Promise(r => setTimeout(r, 4000))]);
        if (!current.current && sessionStorage.getItem(KEY)) show(d);
    };
    useEffect(() => {
        const back = () => { if (!document.hidden && current.current) check(current.current); };
        document.addEventListener('visibilitychange', back);
        return () => document.removeEventListener('visibilitychange', back);
    }, []);
    useEffect(() => { scrollTo(0, 0); if (current.current) check(current.current); }, [route.path.join('/')]);
    if (!data) return <Unlock onData={opened} />;
    return <>
        <header class="topbar"><div class="topbar__inner">
            <a class="brand" href="#/">My Finance</a>
            <nav aria-label="Main">{NAV.map(([k, l]) => <a href={`#/${k}`} aria-current={section === k ? 'page' : undefined}>{l}</a>)}</nav>
            <span class="muted small">Synced {new Date(data.synced).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}{failed && ' · couldn\'t check for newer'}</span>
            <button type="button" class="text-btn" onClick={() => { sessionStorage.removeItem(KEY); show(null); }}>Lock</button>
        </div></header>
        {section === 'growth' ? <Growth data={data} route={route} /> : section === 'mix' ? <Mix data={data} /> : section === 'dividends' ? <Dividends data={data} /> : section === 'records' ? <Records data={data} />
            : section === 'holdings' ? (id ? <Holding data={data} t={id} /> : <Holdings data={data} route={route} />) : <Today data={data} />}
    </>;
}
render(<App />, document.getElementById('app')!);
