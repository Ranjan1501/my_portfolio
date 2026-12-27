// Private endpoint: GET /api/ranjan-health-metrics with an x-health-key header.
// The repo is public, so the passcode (HEALTH_ACCESS_KEY) lives only in Vercel.
const { createHash, timingSafeEqual } = require('crypto');
// Ignore spaces or quotes pasted around the passcode, on either side
const clean = (v) => String(v || '').trim().replace(/^["']+|["']+$/g, '').trim();
const hash = (v) => createHash('sha256').update(clean(v)).digest();
const API = 'https://health.googleapis.com/v4/users/me/dataTypes';

async function accessToken() {
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID,
      client_secret: process.env.GOOGLE_CLIENT_SECRET,
      refresh_token: process.env.GOOGLE_REFRESH_TOKEN,
      grant_type: 'refresh_token',
    }),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(`token: ${j.error}`);
  return j.access_token;
}

const civil = (d) => ({ date: { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() } });
const key = ({ year, month, day }) =>
  `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Robots-Tag', 'noindex');
  const expected = clean(process.env.HEALTH_ACCESS_KEY);
  if (!expected || !timingSafeEqual(hash(req.headers['x-health-key']), hash(expected))) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  try {
    const auth = { Authorization: `Bearer ${await accessToken()}` };
    // "Today" in India, held as a UTC date
    const today = new Date(new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }));
    const shift = (n) => new Date(today.getTime() + n * 86400000);
    const days = {};
    for (let i = -13; i <= 0; i++) {
      const date = shift(i).toISOString().slice(0, 10);
      days[date] = { date };
    }

    const call = async (url, options) => {
      const r = await fetch(url, options);
      if (!r.ok) throw new Error(`${r.status} ${await r.text()}`);
      return r.json();
    };

    const rollup = async (type, field, prop, name) => {
      const j = await call(`${API}/${type}/dataPoints:dailyRollUp`, {
        method: 'POST',
        headers: { ...auth, 'Content-Type': 'application/json' },
        body: JSON.stringify({ range: { start: civil(shift(-13)), end: civil(shift(1)) }, windowSizeDays: 1 }),
      });
      for (const p of j.rollupDataPoints || []) {
        const day = days[key(p.civilStartTime.date)];
        if (day && p[field]?.[prop] != null) day[name] = Number(p[field][prop]);
      }
    };

    const sleep = async () => {
      const filter = `sleep.interval.civil_end_time >= "${shift(-13).toISOString().slice(0, 10)}"`;
      const j = await call(`${API}/sleep/dataPoints?pageSize=25&filter=${encodeURIComponent(filter)}`, { headers: auth });
      for (const { sleep: s } of j.dataPoints || []) {
        const end = new Date(s.interval.endTime).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
        const mins = Number(s.summary?.minutesAsleep || 0);
        if (days[end]) days[end].sleepMin = (days[end].sleepMin || 0) + mins;
      }
    };

    // One failing metric should not blank the whole page
    const results = await Promise.allSettled([
      rollup('steps', 'steps', 'countSum', 'steps'),
      rollup('distance', 'distance', 'millimetersSum', 'distanceMm'),
      rollup('total-calories', 'totalCalories', 'kcalSum', 'kcal'),
      rollup('heart-rate', 'heartRate', 'beatsPerMinuteAvg', 'bpm'),
      sleep(),
    ]);
    results.filter((r) => r.status === 'rejected').forEach((r) => console.error(r.reason.message));
    if (results.every((r) => r.status === 'rejected')) throw new Error('all metrics failed');

    res.status(200).json({ days: Object.values(days) });
  } catch (e) {
    console.error(e.message);
    res.status(502).json({ error: 'Health data is unavailable' });
  }
};
