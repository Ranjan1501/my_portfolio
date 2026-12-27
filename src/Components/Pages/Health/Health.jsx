import { useEffect, useState } from 'react';
import './Health.css';


function Ring({ label, value, ratio, color, goal }) {
    return (
        <div className="ring" style={{ '--c': color, '--p': `${Math.min(ratio || 0, 1) * 100}%` }}>
            <div><b>{value}</b><small>{label}</small><small>{goal}</small></div>
        </div>
    );
}

const fmt = (v, f) => (v == null ? 'No data' : f(v));
const sleepText = (m) => `${Math.floor(m / 60)}h ${m % 60}m`;

export default function HealthDashboard() {
    const [days, setDays] = useState(null);
    const [error, setError] = useState('');
    const [pick, setPick] = useState(13);

    const [passcode, setPasscode] = useState('');
    const [key, setKey] = useState(() => {
        try { return localStorage.getItem('healthKey') || ''; } catch { return ''; }
    });

    const [tick, setTick] = useState(0);
    const [updated, setUpdated] = useState('');

    useEffect(() => {
        const refresh = () => { if (!document.hidden) setTick((t) => t + 1); };
        const id = setInterval(refresh, 5 * 60 * 1000);
        document.addEventListener('visibilitychange', refresh);
        return () => { clearInterval(id); document.removeEventListener('visibilitychange', refresh); };
    }, []);

    useEffect(() => {
        if (!key) return;
        setError('');
        fetch('/api/ranjan-health-metrics', { headers: { 'x-health-key': key } })
            .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
            .then((j) => {
                setDays(j.days);
                setError('');
                setUpdated(new Date().toLocaleTimeString('en-IN', { timeStyle: 'short' }));
                try { localStorage.setItem('healthKey', key); } catch { }
            })
            .catch((status) => {
                if (status === 404) {
                    try { localStorage.removeItem('healthKey'); } catch { }
                    setKey('');
                    setDays(null);
                }
                setError(
          status === 404 ? 'The passcode was rejected (404).'
            : typeof status === 'number' ? `The server failed (${status}). Check the Vercel logs.`
            : `The browser could not complete the request: ${status && status.message}`
        );
            });
    }, [key, tick]);

    const d = days?.[pick];

    return (
        <section className="hd" id="health">
            <h2>My health</h2>
            {!days && (
                <form onSubmit={(e) => { e.preventDefault(); setError(''); setKey(passcode.trim().replace(/^["']|["']$/g, '')); setTick((t) => t + 1); }}>
                    <label>Passcode <input type="password" value={passcode} onChange={(e) => setPasscode(e.target.value)} /></label>
                    <input type="submit" value="Show my data" />
                </form>
            )}
            {error && <p>{days ? 'Refresh failed. ' : ''}{error}</p>}
            {key && !error && !days && <p>Loading health data…</p>}
            {d && (
                <>
                    <p>{new Date(d.date).toLocaleDateString('en-IN', { dateStyle: 'full', timeZone: 'UTC' })}</p>
                    <div className="rings">
                        <Ring label="Sleep" goal="of 8h" color="#7aa7ff" ratio={d.sleepMin / 480} value={fmt(d.sleepMin, sleepText)} />
                        <Ring label="Steps" goal="of 10,000" color="#35d6a4" ratio={d.steps / 10000} value={fmt(d.steps, (v) => v.toLocaleString('en-IN'))} />
                        <Ring label="Energy" goal="of 2,500 kcal" color="#ffb454" ratio={d.kcal / 2500} value={fmt(d.kcal, (v) => Math.round(v))} />
                    </div>
                    <dl>
                        <div><dt>Average heart rate</dt><dd>{fmt(d.bpm, (v) => `${Math.round(v)} bpm`)}</dd></div>
                        <div><dt>Distance</dt><dd>{fmt(d.distanceMm, (v) => `${(v / 1e6).toFixed(1)} km`)}</dd></div>
                        <div><dt>Updated</dt><dd>{updated}</dd></div>
                    </dl>
                    <p>Sleep, last 14 days</p>
                    <div className="chart">
                        {days.map((x, i) => (
                            <button key={x.date} aria-pressed={i === pick} onClick={() => setPick(i)}
                                aria-label={`${x.date}: ${x.sleepMin ?? 'no'} minutes of sleep`}>
                                <i style={{ height: `${Math.min((x.sleepMin || 0) / 600, 1) * 80}px` }} />
                                {Number(x.date.slice(8))}
                            </button>
                        ))}
                    </div>
                </>
            )}
        </section>
    );
}