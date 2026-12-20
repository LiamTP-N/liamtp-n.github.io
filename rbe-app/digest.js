// RBE weekly clinician digest, stage 3: the PURE builder. It reads participant records and returns
// rows and text. It does not send anything, store anything or call the network, and it never reads
// the clock unless you leave `now` out. Load rules.js first; this file adds buildDigest and
// renderDigestText to the same namespace (globalThis.RBERules). Plain classic script, so it runs in
// a browser, Google Apps Script or a Cloud Function (in Node: require('./rules.js') then
// require('./digest.js'), then use globalThis.RBERules).
//
// PRIVACY RULE: the output is study IDs, counts, numbers, dates and fixed flag names ONLY.
// There is no free text, no comment, no name and no email anywhere in a row, ever. Rows are built
// field by field from numbers and fixed vocabularies; nothing a participant typed is copied, and
// even the study ID and app version are checked against a strict pattern. tests\digest.tests.js
// proves it with records that carry free text and an email address.
(function (root) {
"use strict";

const R = root.RBERules;
if (!R || typeof R.weeksAndAllowance !== 'function') throw new Error('digest.js needs rules.js loaded first');

const DAY_MS = 24 * 60 * 60 * 1000;
const SAFE_TOKEN = /^[A-Za-z0-9._-]{1,40}$/;     // study IDs and app versions: no spaces, no @
const TRIGGER_TYPES = ['consecutive_pain', 'missed_weeks', 'allowance_cap'];
const STATUSES = ['advance', 'ease', 'hold', 'break'];
const HOLD_REASONS = ['hard_or_unsure', 'questions_skipped'];

function msOf(v) {
    if (typeof v === 'number') return isFinite(v) ? v : NaN;
    if (typeof v === 'string' && v) return new Date(v).getTime();
    return NaN;
}
function finiteOrNull(v) { return (typeof v === 'number' && isFinite(v)) ? v : null; }
function safeToken(v, fallback) { return (typeof v === 'string' && SAFE_TOKEN.test(v)) ? v : fallback; }

// Which kind of stop a stopped-set record is. Anything unrecognised is sorted by its pain flag and
// never copied: 'pain' if pain is true, otherwise 'unanswered'.
function stopKind(s) {
    if (s.stopReason === 'pain') return 'pain';
    if (s.stopReason === 'other') return 'other';
    if (s.stopReason === 'unanswered') return 'unanswered';
    return s.pain === true ? 'pain' : 'unanswered';
}

// The run of missed weeks that ends with the last COMPLETED programme week before `nowMs`,
// using the same test as the progression rules: a week is missed if it has no record that the
// rules count (stops that were not for pain do not count; a pain stop does).
function missedWeekRun(userData, sessions, nowMs) {
    const start = msOf(R.programmeStartOf(userData));
    if (!isFinite(start)) return 0;
    const weeks = Math.max(0, Math.floor((nowMs - start) / R.WEEK_MS));
    const has = {};
    sessions.forEach(s => {
        const t = s && s.date ? new Date(s.date).getTime() : NaN;
        if (!isFinite(t) || R.progressionStepFor(s) === 'ignore') return;
        has[Math.max(0, Math.floor((t - start) / R.WEEK_MS))] = true;
    });
    let run = 0;
    for (let k = weeks - 1; k >= 0 && !has[k]; k--) run++;
    return run;
}

function buildRow(p, nowMs, sinceMs) {
    const userData = (p && p.userData && typeof p.userData === 'object') ? p.userData : {};
    const sessions = Array.isArray(userData.sessions) ? userData.sessions : [];
    // Only these three fields of the participant document are ever read.
    const ud = { programmeStartDate: userData.programmeStartDate, baselineDate: userData.baselineDate, sessions: sessions };
    const inPeriod = t => isFinite(t) && t > sinceMs && t <= nowMs;

    let completed = 0;
    const painDays = {};
    const stops = { pain: 0, other: 0, unanswered: 0 };
    let latestBorg = null, latestBorgT = -Infinity;
    let latestConf = null, latestConfT = -Infinity;
    let latestVersion = null, latestRecT = -Infinity;

    sessions.forEach(s => {
        if (!s || typeof s !== 'object') return;
        const t = s.date ? new Date(s.date).getTime() : NaN;
        if (!isFinite(t) || t > nowMs) return;     // undated and future-dated records are not counted
        if (t >= latestRecT) { latestRecT = t; latestVersion = safeToken(s.appVersion, null); }
        const isSession = R.isCompletedSession(s);
        if (inPeriod(t)) {
            if (isSession) completed++;
            else stops[stopKind(s)]++;
            if (R.progressionStepFor(s) === 'ease') painDays[R.londonDayKey(t)] = true;
        }
        if (isSession) {
            const b = finiteOrNull(s.borgCr10), c = finiteOrNull(s.confidence1to5);
            if (b !== null && t >= latestBorgT) { latestBorgT = t; latestBorg = b; }
            if (c !== null && t >= latestConfT) { latestConfT = t; latestConf = c; }
        }
    });

    const start = R.programmeStartOf(ud);
    const r = R.weeksAndAllowance(start, sessions.filter(s => { const t = s && s.date ? new Date(s.date).getTime() : NaN; return !isFinite(t) || t <= nowMs; }), nowMs);
    const triggers = r.reviewTriggers
        .filter(x => TRIGGER_TYPES.indexOf(x.type) >= 0 && inPeriod(new Date(x.at).getTime()))
        .map(x => ({ type: x.type, at: new Date(x.at).toISOString(), programmeWeek: finiteOrNull(x.programmeWeek) }));
    const endOfProgramme = !!r.endOfProgramme;
    // Liam, 23 Nov 2026: a participant stays flagged on every digest while 2 or more programme
    // weeks in a row are missed, not only in the week the missed_weeks trigger fired. Otherwise
    // someone who has stopped training drops off the digest after one week.
    const missedRun = missedWeekRun(ud, sessions, nowMs);

    return {
        studyId: safeToken(p && p.studyId, 'INVALID_ID'),
        completedSessions: completed,
        painfulDays: Object.keys(painDays).length,
        stops: stops,
        latestBorg: latestBorg,
        latestConfidence: latestConf,
        missedWeekRun: missedRun,
        triggers: triggers,
        endOfProgramme: endOfProgramme,
        allowancePercent: finiteOrNull(r.allowancePercent),
        status: STATUSES.indexOf(r.status) >= 0 ? r.status : null,
        holdReason: HOLD_REASONS.indexOf(r.holdReason) >= 0 ? r.holdReason : null,
        appVersion: latestVersion,
        needsReview: triggers.length > 0 || endOfProgramme || missedRun >= 2
    };
}

// participants: [{ studyId, userData }] with userData shaped like the Firestore users/{uid} document.
// options: { now, since } as ms or ISO strings. `now` defaults to the clock, `since` to now minus 7
// days. The period is (since, now]. Missed-week and cap triggers use `now`, never the clock.
function buildDigest(participants, options) {
    const o = options || {};
    const nowMs = isFinite(msOf(o.now)) ? msOf(o.now) : Date.now();
    const sinceMs = isFinite(msOf(o.since)) ? msOf(o.since) : nowMs - 7 * DAY_MS;
    return (Array.isArray(participants) ? participants : []).map(p => buildRow(p, nowMs, sinceMs));
}

function show(v, suffix) { return v === null || v === undefined ? '-' : String(v) + (suffix || ''); }

// Plain text for the digest: the first line is "N of M participants need review", then one line
// per participant with those that need review first (then by study ID), then one closing line
// giving the period. Study IDs and flags only.
function renderDigestText(rows, options) {
    const o = options || {};
    const nowMs = isFinite(msOf(o.now)) ? msOf(o.now) : Date.now();
    const sinceMs = isFinite(msOf(o.since)) ? msOf(o.since) : nowMs - 7 * DAY_MS;
    const list = (Array.isArray(rows) ? rows : []).slice();
    list.sort((a, b) => (a.needsReview === b.needsReview ? 0 : (a.needsReview ? -1 : 1))
        || String(a.studyId).localeCompare(String(b.studyId), 'en', { numeric: true }));
    const need = list.filter(r => r.needsReview).length;
    const lines = [need + ' of ' + list.length + ' participants need review'];
    list.forEach(r => {
        const flags = r.triggers.map(t => t.type);
        if (r.endOfProgramme) flags.push('end_of_programme');
        if (r.missedWeekRun >= 2 && flags.indexOf('missed_weeks') < 0) flags.push('still_missing');
        lines.push([
            r.studyId,
            r.needsReview ? 'REVIEW: ' + flags.join(', ') : 'ok',
            'sessions ' + r.completedSessions,
            'painful days ' + r.painfulDays,
            'stops pain ' + r.stops.pain + ' other ' + r.stops.other + ' unanswered ' + r.stops.unanswered,
            'Borg ' + show(r.latestBorg),
            'confidence ' + show(r.latestConfidence),
            'missed weeks in a row ' + r.missedWeekRun,
            'allowance ' + show(r.allowancePercent, '%') + ' ' + show(r.status) + (r.holdReason ? ' (' + r.holdReason + ')' : ''),
            'app ' + show(r.appVersion)
        ].join(' | '));
    });
    lines.push('Period: ' + R.londonDayKey(sinceMs) + ' to ' + R.londonDayKey(nowMs) + ' (Europe/London dates). Study IDs and flags only.');
    return lines.join('\n');
}

R.buildDigest = buildDigest;
R.renderDigestText = renderDigestText;
R.missedWeekRun = function (userData, now) {
    const sessions = (userData && Array.isArray(userData.sessions)) ? userData.sessions : [];
    return missedWeekRun(userData || {}, sessions, isFinite(msOf(now)) ? msOf(now) : Date.now());
};
})(typeof globalThis !== 'undefined' ? globalThis : (typeof self !== 'undefined' ? self : this));
