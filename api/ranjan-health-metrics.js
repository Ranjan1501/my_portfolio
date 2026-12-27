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

    const listPoints = async (type, filter, pageSize = 100, method = 'dataPoints') => {
      const points = [];
      let pageToken;
      do {
        const query = new URLSearchParams({ filter, pageSize: String(pageSize) });
        if (pageToken) query.set('pageToken', pageToken);
        const page = await call(`${API}/${type}/dataPoints${method === 'reconcile' ? ':reconcile' : ''}?${query}`, { headers: auth });
        points.push(...(page.dataPoints || []));
        pageToken = page.nextPageToken;
      } while (pageToken);
      return points;
    };

    const addDaily = async (type, filterName, fieldName, readValues) => {
      const start = shift(-13).toISOString().slice(0, 10);
      const end = shift(1).toISOString().slice(0, 10);
      const filter = `${filterName}.date >= "${start}" AND ${filterName}.date < "${end}"`;
      const points = await listPoints(type, filter);
      for (const point of points) {
        const value = point[fieldName];
        const date = value?.date;
        const day = date && days[key(date)];
        if (day) readValues(day, value);
      }
    };

    const rollup = async (type, field, prop, name) => {
      const j = await call(`${API}/${type}/dataPoints:dailyRollUp`, {
        method: 'POST',
        headers: { ...auth, 'Content-Type': 'application/json' },
        body: JSON.stringify({ range: { start: civil(shift(-13)), end: civil(shift(1)) }, windowSizeDays: 1 }),
      });
      for (const p of j.rollupDataPoints || []) {
        const day = days[key(p.civilStartTime.date)];
        if (day && p[field]) {
          const value = typeof prop === 'function' ? prop(p[field]) : p[field][prop];
          if (value != null) day[name] = value;
        }
      }
    };

    const sleep = async () => {
      const start = shift(-13).toISOString().slice(0, 10);
      const end = shift(1).toISOString().slice(0, 10);
      const filter = `sleep.interval.civil_end_time >= "${start}" AND sleep.interval.civil_end_time < "${end}"`;
      const points = await listPoints('sleep', filter, 25, 'reconcile');
      for (const { sleep: s } of points) {
        const offset = Number(String(s.interval.endUtcOffset || '0s').replace(/s$/, ''));
        const date = new Date(Date.parse(s.interval.endTime) + offset * 1000).toISOString().slice(0, 10);
        const day = days[date];
        if (!day) continue;
        const summary = s.summary || {};
        const stages = summary.stagesSummary || [];
        const stageMin = (type) => Number(stages.find((stage) => stage.type === type)?.minutes || 0);
        const mins = Number(summary.minutesAsleep || 0);
        day.sleepMin = (day.sleepMin || 0) + mins;
        day.sleepAwakeMin = (day.sleepAwakeMin || 0) + Number(summary.minutesAwake || 0);
        day.sleepDeepMin = (day.sleepDeepMin || 0) + stageMin('DEEP');
        day.sleepRemMin = (day.sleepRemMin || 0) + stageMin('REM');
        day.sleepLightMin = (day.sleepLightMin || 0) + stageMin('LIGHT');
        if (s.metadata?.mainSleep) {
          day.mainSleepMin = mins;
          day.mainSleepInBedMin = Number(summary.minutesInSleepPeriod || 0);
          day.sleepLatencyMin = Number(summary.minutesToFallAsleep || 0);
          day.sleepEfficiency = day.mainSleepInBedMin > 0
            ? Math.round((mins / day.mainSleepInBedMin) * 100)
            : null;
        }
      }
    };

    // Optional data types can be absent when the connected Google account or
    // OAuth grant does not include their scope. Keep successful metrics.
    const metricNames = [
      'steps', 'floors', 'distance', 'calories', 'heartRate', 'activeZoneMinutes', 'activeMinutes',
      'sleep', 'hrv', 'restingHeartRate', 'respiratoryRate', 'oxygenSaturation', 'sleepTemperature', 'vo2Max',
    ];
    const results = await Promise.allSettled([
      rollup('steps', 'steps', 'countSum', 'steps'),
      rollup('floors', 'floors', 'countSum', 'floors'),
      rollup('distance', 'distance', 'millimetersSum', 'distanceMm'),
      rollup('total-calories', 'totalCalories', 'kcalSum', 'kcal'),
      rollup('heart-rate', 'heartRate', 'beatsPerMinuteAvg', 'bpm'),
      rollup('active-zone-minutes', 'activeZoneMinutes', (v) =>
        Number(v.sumInFatBurnHeartZone || 0) + Number(v.sumInCardioHeartZone || 0) + Number(v.sumInPeakHeartZone || 0), 'activeZoneMin'),
      rollup('active-minutes', 'activeMinutes', (v) => (v.activeMinutesRollupByActivityLevel || []).reduce((sum, level) => sum + Number(level.activeMinutesSum || 0), 0), 'activeMin'),
      sleep(),
      addDaily('daily-heart-rate-variability', 'daily_heart_rate_variability', 'dailyHeartRateVariability', (day, v) => {
        day.hrv = v.averageHeartRateVariabilityMilliseconds;
        day.hrvDeep = v.deepSleepRootMeanSquareOfSuccessiveDifferencesMilliseconds;
      }),
      addDaily('daily-resting-heart-rate', 'daily_resting_heart_rate', 'dailyRestingHeartRate', (day, v) => {
        day.restingBpm = Number(v.beatsPerMinute);
      }),
      addDaily('daily-respiratory-rate', 'daily_respiratory_rate', 'dailyRespiratoryRate', (day, v) => {
        day.respiratoryRate = v.breathsPerMinute;
      }),
      addDaily('daily-oxygen-saturation', 'daily_oxygen_saturation', 'dailyOxygenSaturation', (day, v) => {
        day.spo2 = v.averagePercentage;
      }),
      addDaily('daily-sleep-temperature-derivations', 'daily_sleep_temperature_derivations', 'dailySleepTemperatureDerivations', (day, v) => {
        day.sleepTempC = v.nightlyTemperatureCelsius;
        day.sleepTempBaselineC = v.baselineTemperatureCelsius;
      }),
      addDaily('daily-vo2-max', 'daily_vo2_max', 'dailyVo2Max', (day, v) => {
        day.vo2Max = v.vo2Max;
        day.cardioFitnessLevel = v.cardioFitnessLevel;
      }),
    ]);
    results.filter((r) => r.status === 'rejected').forEach((r) => console.error(r.reason.message));
    if (results.every((r) => r.status === 'rejected')) throw new Error('all metrics failed');

    const unavailableMetrics = results.flatMap((result, index) => result.status === 'rejected' ? [metricNames[index]] : []);
    res.status(200).json({ days: Object.values(days), unavailableMetrics });
  } catch (e) {
    console.error(e.message);
    res.status(502).json({ error: 'Health data is unavailable' });
  }
};
