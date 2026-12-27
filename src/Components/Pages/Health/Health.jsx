import { useEffect, useState } from 'react';
import HealthChat from './HealthChat';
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
    const [unavailableMetrics, setUnavailableMetrics] = useState([]);
    const [error, setError] = useState('');
    const [pick, setPick] = useState(13);

    const [passcode, setPasscode] = useState('');
    // Keep the passcode in memory only; don't auto-submit a stale saved key.
    const [key, setKey] = useState('');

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
        fetch('/api/ranjan-health-metrics', { cache: 'no-store', headers: { 'x-health-key': key } })
            .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
            .then((j) => {
                setDays(j.days);
                setUnavailableMetrics(j.unavailableMetrics || []);
                setError('');
                setUpdated(new Date().toLocaleTimeString('en-IN', { timeStyle: 'short' }));
            })
            .catch((status) => {
                if (status === 401) {
                    setKey('');
                    setDays(null);
                }
                setError(
          status === 401 ? 'The passcode was rejected.'
            : status === 404 ? 'The health endpoint was not found (404). Check the deployed API route.'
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
                    {unavailableMetrics.length > 0 && <p>Some metrics could not be fetched. Check the Vercel function logs and the Google OAuth read scopes.</p>}
                    <div className="rings">
                        <Ring label="Sleep" goal="of 8h" color="#7aa7ff" ratio={d.sleepMin / 480} value={fmt(d.sleepMin, sleepText)} />
                        <Ring label="Steps" goal="of 10,000" color="#35d6a4" ratio={d.steps / 10000} value={fmt(d.steps, (v) => v.toLocaleString('en-IN'))} />
                        <Ring label="Energy" goal="of 2,500 kcal" color="#ffb454" ratio={d.kcal / 2500} value={fmt(d.kcal, (v) => Math.round(v))} />
                        <Ring label="HRV" goal="RMSSD ms" color="#c49bff" ratio={d.hrv / 100} value={fmt(d.hrv, (v) => `${Math.round(v)} ms`)} />
                    </div>
                    <dl>
                        <div><dt>Average heart rate</dt><dd>{fmt(d.bpm, (v) => `${Math.round(v)} bpm`)}</dd></div>
                        <div><dt>Resting heart rate</dt><dd>{fmt(d.restingBpm, (v) => `${Math.round(v)} bpm`)}</dd></div>
                        <div><dt>Floors</dt><dd>{fmt(d.floors, (v) => Math.round(v).toLocaleString('en-IN'))}</dd></div>
                        <div><dt>Active minutes</dt><dd>{fmt(d.activeMin, (v) => `${Math.round(v)} min`)}</dd></div>
                        <div><dt>Active zone minutes</dt><dd>{fmt(d.activeZoneMin, (v) => `${Math.round(v)} min`)}</dd></div>
                        <div><dt>Distance</dt><dd>{fmt(d.distanceMm, (v) => `${(v / 1e6).toFixed(1)} km`)}</dd></div>
                        <div><dt>Respiratory rate</dt><dd>{fmt(d.respiratoryRate, (v) => `${v.toFixed(1)} breaths/min`)}</dd></div>
                        <div><dt>Blood oxygen (SpO₂)</dt><dd>{fmt(d.spo2, (v) => `${v.toFixed(1)}%`)}</dd></div>
                        <div><dt>Cardio fitness (VO₂ max)</dt><dd>{fmt(d.vo2Max, (v) => `${v.toFixed(1)} ml/kg/min`)}</dd></div>
                        <div><dt>Main sleep</dt><dd>{fmt(d.mainSleepMin, sleepText)}</dd></div>
                        <div><dt>Sleep efficiency</dt><dd>{fmt(d.sleepEfficiency, (v) => `${v}%`)}</dd></div>
                        <div><dt>Deep sleep</dt><dd>{fmt(d.sleepDeepMin, sleepText)}</dd></div>
                        <div><dt>REM sleep</dt><dd>{fmt(d.sleepRemMin, sleepText)}</dd></div>
                        <div><dt>Light sleep</dt><dd>{fmt(d.sleepLightMin, sleepText)}</dd></div>
                        <div><dt>Awake during sleep</dt><dd>{fmt(d.sleepAwakeMin, sleepText)}</dd></div>
                        <div><dt>Time to fall asleep</dt><dd>{fmt(d.sleepLatencyMin, sleepText)}</dd></div>
                        <div><dt>Nightly skin temperature</dt><dd>{fmt(d.sleepTempC, (v) => d.sleepTempBaselineC == null ? `${v.toFixed(1)}°C` : `${v.toFixed(1)}°C (${v - d.sleepTempBaselineC >= 0 ? '+' : ''}${(v - d.sleepTempBaselineC).toFixed(1)}°C vs baseline)`)}</dd></div>
                        <div><dt>Skin temperature baseline</dt><dd>{fmt(d.sleepTempBaselineC, (v) => `${v.toFixed(1)}°C`)}</dd></div>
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
                    <HealthChat days={days} />
                </>
            )}
        </section>
    );
}
