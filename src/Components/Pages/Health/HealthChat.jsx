import { useEffect, useRef, useState } from 'react';

const number = (value) => (value == null ? 'not recorded' : Number(value).toLocaleString('en-IN', { maximumFractionDigits: 1 }));
const minutes = (value) => (value == null ? 'not recorded' : `${Math.floor(value / 60)}h ${Math.round(value % 60)}m`);
const average = (rows, field) => {
    const values = rows.map((row) => row[field]).filter((value) => Number.isFinite(value));
    return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
};
const total = (rows, field) => {
    const values = rows.map((row) => row[field]).filter((value) => Number.isFinite(value));
    return values.length ? values.reduce((sum, value) => sum + value, 0) : null;
};

function answerQuestion(question, days) {
    const text = question.toLowerCase();
    const recent = (days || []).slice(-7);
    const today = recent[recent.length - 1] || {};

    if (/burn|burned|energy expended/.test(text) && today.kcal != null) {
        return `The latest daily tracker estimate is ${Math.round(today.kcal).toLocaleString('en-IN')} kcal burned. That is estimated energy expenditure, not calories eaten; this dashboard has no food log.`;
    }

    if (/food|eat|meal|protein|calorie|nutrition|post.?workout/.test(text)) {
        return 'Your health data does not include food logs, so I cannot tell how many calories or grams of protein you have eaten or need. For a general Indian meal idea, pair dal, chana or another pulse with roti, millet or rice, vegetables, and curd or fruit. ICMR–NIN recommends variety, vegetables, whole grains, pulses or beans, fruit, and plain curd as part of a healthy meal.';
    }

    if (/sleep|rest|bed|insomnia/.test(text)) {
        const sleepDays = recent.filter((day) => Number.isFinite(day.sleepMin));
        const meanSleep = average(recent, 'sleepMin');
        return sleepDays.length
            ? `Across the last 7 days, sleep was recorded on ${sleepDays.length} day${sleepDays.length === 1 ? '' : 's'}. The average was ${minutes(meanSleep)}. The most recent day shows ${minutes(today.sleepMin)}${today.mainSleepMin == null ? '' : `, with a main sleep session of ${minutes(today.mainSleepMin)}`}. These are tracker measurements, not a sleep assessment.`
            : 'There are no sleep measurements in the loaded health data for the last 7 days.';
    }

    if (/heart|bpm|pulse|hrv|recovery|oxygen|spo2|vo2|temperature/.test(text)) {
        const values = [];
        if (today.bpm != null) values.push(`average heart rate ${Math.round(today.bpm)} bpm`);
        if (today.restingBpm != null) values.push(`resting heart rate ${Math.round(today.restingBpm)} bpm`);
        if (today.hrv != null) values.push(`HRV ${Math.round(today.hrv)} ms`);
        if (today.spo2 != null) values.push(`SpO₂ ${Number(today.spo2).toFixed(1)}%`);
        if (today.vo2Max != null) values.push(`VO₂ max ${Number(today.vo2Max).toFixed(1)} ml/kg/min`);
        return values.length
            ? `Most recent recorded values: ${values.join('; ')}. Wearable readings can vary and are not a diagnosis. Ask a clinician about symptoms or concerns.`
            : 'Those heart or recovery measurements are not available in the most recent day of loaded data.';
    }

    if (/workout|cardio|weight train|strength|exercise|should i train|today.?s activity/.test(text)) {
        const context = [];
        if (today.sleepMin != null) context.push(`the most recent sleep record is ${minutes(today.sleepMin)}`);
        if (today.activeMin != null) context.push(`${Math.round(today.activeMin)} active minutes are recorded today`);
        if (today.steps != null) context.push(`${number(today.steps)} steps are recorded today`);
        const detail = context.length ? `For context, ${context.join(' and ')}.` : 'There is limited activity or sleep data for today.';
        return `${detail} These measurements alone cannot determine whether cardio, strength training, or rest is right for you. Consider your energy, soreness, schedule, and any guidance from your clinician; keep activity comfortable and stop if you feel unwell.`;
    }

    if (/week|active|activity|step|walk|floor|distance/.test(text)) {
        const stepDays = recent.filter((day) => Number.isFinite(day.steps));
        const activeDays = recent.filter((day) => Number.isFinite(day.activeMin));
        const stepAverage = average(recent, 'steps');
        const activeTotal = total(recent, 'activeMin');
        const details = [];
        if (stepDays.length) details.push(`steps averaged ${number(stepAverage)} per recorded day (${stepDays.length} of 7 days)`);
        if (activeTotal != null) details.push(`${Math.round(activeTotal)} active minutes were recorded across ${activeDays.length} day${activeDays.length === 1 ? '' : 's'}`);
        const zoneTotal = total(recent, 'activeZoneMin');
        if (zoneTotal != null) details.push(`${Math.round(zoneTotal)} active-zone minutes were recorded`);
        return details.length
            ? `Over the last 7 days, ${details.join('; ')}.`
            : 'There are no step or activity measurements in the loaded data for the last 7 days.';
    }

    return 'I can answer questions about your last 7 days of activity, sleep, heart and recovery measurements, and what the tracker does or does not say about food. Try one of the suggested questions below.';
}

const suggestions = [
    'How active have I been this week?',
    'How did I sleep this week?',
    'What does my latest heart data show?',
    'Should I do cardio or strength today?',
    'Suggest a general Indian meal',
];

export default function HealthChat({ days }) {
    const [messages, setMessages] = useState([
        { role: 'assistant', text: 'Hi. Ask me about your recent activity, sleep, heart or recovery measurements, or what your data can tell you about food.' },
    ]);
    const [question, setQuestion] = useState('');
    const logRef = useRef(null);

    useEffect(() => {
        if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
    }, [messages]);

    const ask = (value) => {
        const cleanQuestion = value.trim();
        if (!cleanQuestion) return;
        setMessages((current) => [
            ...current,
            { role: 'user', text: cleanQuestion },
            { role: 'assistant', text: answerQuestion(cleanQuestion, days) },
        ]);
        setQuestion('');
    };

    return (
        <section className="health-chat" aria-labelledby="health-chat-title">
            <div className="health-chat-heading">
                <div>
                    <h3 id="health-chat-title">Ask about your health data</h3>
                    <p>Answers use simple on-page rules and your loaded metrics. No AI model is connected.</p>
                </div>
            </div>
            <div className="health-chat-log" ref={logRef} role="log" aria-live="polite" aria-relevant="additions">
                {messages.map((message, index) => (
                    <div className={`health-chat-message ${message.role}`} key={`${message.role}-${index}`}>
                        <span>{message.role === 'assistant' ? 'Health data' : 'You'}</span>
                        <p>{message.text}</p>
                    </div>
                ))}
            </div>
            <div className="health-chat-suggestions" aria-label="Suggested questions">
                {suggestions.map((suggestion) => (
                    <button type="button" key={suggestion} onClick={() => ask(suggestion)}>{suggestion}</button>
                ))}
            </div>
            <form className="health-chat-form" onSubmit={(event) => { event.preventDefault(); ask(question); }}>
                <label className="sr-only" htmlFor="health-chat-question">Ask about your health data</label>
                <input
                    id="health-chat-question"
                    value={question}
                    maxLength={300}
                    onChange={(event) => setQuestion(event.target.value)}
                    placeholder="Ask about activity, sleep, or recovery…"
                />
                <button type="submit" disabled={!question.trim()}>Ask</button>
            </form>
            <p className="health-chat-source">
                General meal guidance: <a href="https://www.nin.res.in/dietaryguidelines/pdfjs/locale/DGI07052024P.pdf" target="_blank" rel="noreferrer">ICMR–NIN Dietary Guidelines for Indians</a>.
            </p>
        </section>
    );
}
