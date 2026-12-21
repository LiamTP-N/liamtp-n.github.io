// RBE shared rules. A plain classic script: no DOM, no network, no window, no ES modules, so the same
// file runs in the browser (<script src="rules.js">), in Google Apps Script and in a Cloud Function.
// Everything is exposed on one namespace, globalThis.RBERules. Change the progression numbers here
// and nowhere else; tests\rules.test.html holds the golden cases.
(function (root) {
"use strict";

// v0.11 PROGRESSION RULES. Change the numbers here and nowhere else.
// PROVISIONAL: the rate of 2 percentage points a week (and the 20% start) has no
// published rationale and no trial behind it. It is the rate the app has always used,
// kept so that nobody's target jumps, and it needs a clinical review before anyone
// relies on it. The new rule only ever makes the target easier or the same, never harder.
// v0.12 (decided by Liam, 10 Nov 2026, still PROVISIONAL): pain eases by 5 points per
// painful session and the allowance may rise to 40%; a week with no session holds, and
// from the second missed week in a row the allowance steps back by missedStep a week.
const PROGRESSION = {
    startAllowance: 20,   // % of the baseline-to-standing range allowed in week 1
    maxAllowance: 40,     // the most the allowance can rise to after pain or a break
    weeklyStep: 2,        // points the allowance falls in a normal week
    easeStep: 5,          // points it rises for each painful DAY (v0.13; before, each painful session)
    missedStep: 2,        // points it rises per missed week, from the second in a row
    borgHold: 7,          // Borg CR-10 of 7 ("very strong") or more: hold
    confidenceHold: 2,    // confidence of 2 ("unlikely") or less out of 5: hold
    programmeWeeks: 16    // v0.13.10 (Liam, 21 Dec 2026): the programme ends after 16 weeks even if the allowance is above 0
};
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

// What one session says about the next step. 'ease' after pain, 'hold' after a very hard
// session or low confidence, otherwise 'advance'. A session without the new fields (an
// older record) advances, exactly as before.
// v0.13: a session whose post-session questions were skipped (questionnaireSubmitted is
// false) is a 'skipped' session, which the replay treats as a HOLD. Under v0.12 it carried
// no flag and so counted towards advancing. A record with no questionnaireSubmitted field
// at all (older than the field) still advances.
// v0.13 (Liam, 23 Nov 2026): a stopped-set record (stoppedSet: true, saved after the Stop button) is
// 'ease' only when the participant said the stop was because of pain (pain === true). Any other
// stop ('other' or 'unanswered') is 'ignore': the replay skips it entirely, so it has no effect on
// the allowance, does not make its week a week with a session (a week with only such a stop is a
// missed week), and neither breaks nor extends a pain run.
function progressionStepFor(session) {
    if (!session) return 'advance';
    if (session.stoppedSet === true) return session.pain === true ? 'ease' : 'ignore';
    if (session.pain === true) return 'ease';
    if (session.questionnaireSubmitted === false) return 'skipped';
    const borg = session.borgCr10;
    if (typeof borg === 'number' && isFinite(borg) && borg >= PROGRESSION.borgHold) return 'hold';
    const conf = session.confidence1to5;
    if (typeof conf === 'number' && isFinite(conf) && conf <= PROGRESSION.confidenceHold) return 'hold';
    return 'advance';
}

// v0.13: the calendar day a record belongs to, always in the Europe/London time zone, so the app
// (on any phone) and a server agree on what "one day" means. Returns 'YYYY-MM-DD'. The Intl
// formatter is the primary route; the hand-worked fallback (GMT, plus one hour from 01:00 UTC on
// the last Sunday of March to 01:00 UTC on the last Sunday of October) is for a runtime without
// time zone data, and the tests check the two agree.
let _londonFmt = null;
try { _londonFmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }); } catch (e) { _londonFmt = null; }
function _lastSundayUtc(year, monthIndex) {
    const d = new Date(Date.UTC(year, monthIndex + 1, 0, 1));   // 01:00 UTC on the month's last day
    d.setUTCDate(d.getUTCDate() - d.getUTCDay());
    return d.getTime();
}
function londonDayKeyFallback(ms) {
    const y = new Date(ms).getUTCFullYear();
    const bst = ms >= _lastSundayUtc(y, 2) && ms < _lastSundayUtc(y, 9);
    return new Date(ms + (bst ? 3600000 : 0)).toISOString().slice(0, 10);
}
function londonDayKey(ms) {
    if (_londonFmt) {
        const s = _londonFmt.format(new Date(ms));
        if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    }
    return londonDayKeyFallback(ms);
}

function weeksAndAllowance(baselineDate, sessions, now) {
    // Single source of truth for the week count and allowance %, shared by
    // calculateDailyTarget, refreshStats and sessionProvenance so they cannot drift
    // (audit A7).
    // With no sessions list passed this is the old fixed schedule (used only for the
    // week number). With a list, the allowance is replayed week by week:
    //   - a week with pain eases by easeStep for EACH painful DAY (v0.13: not each session), and
    //     does not advance;
    //   - otherwise a week with a very hard or low-confidence session holds;
    //   - otherwise a week with at least one session advances by weeklyStep;
    //   - a week with no session holds, and from the second missed week in a row the
    //     allowance also steps back by missedStep.
    // v0.12: the WORST answer in a week decides it. v0.11 used the latest session only, so
    // a later session with the questions skipped wiped out a pain report (audit).
    // Pain in the current week eases today's target at once.
    // `status` says why the target is not on the normal schedule:
    // 'ease', 'hold', 'break' (missed weeks) or 'advance'.
    const start = baselineDate ? new Date(baselineDate).getTime() : NaN;
    // `now` (ms since 1970) is optional and defaults to the clock. A server working out a digest
    // passes its own time, so the result does not depend on when the code runs.
    const nowMs = (typeof now === 'number' && isFinite(now)) ? now : Date.now();
    const weeks = isFinite(start) ? Math.max(0, Math.floor((nowMs - start) / WEEK_MS)) : 0;
    const useSessions = Array.isArray(sessions) && isFinite(start);
    const byWeek = {};
    const ordered = [];        // v0.13: every dated session, for the consecutive-pain check
    const reviewTriggers = []; // v0.13: clinical-review triggers, see below
    if (useSessions) {
        // v0.13: records are taken in date order (ties keep the stored order) so that "once per
        // painful day" does not depend on how the list happens to be stored. Records whose step is
        // 'ignore' (a stop that was not for pain) are dropped here, before anything else looks at
        // them, so they cannot make a week, break a run or extend one.
        const recs = [];
        sessions.forEach((s, idx) => {
            const t = s && s.date ? new Date(s.date).getTime() : NaN;
            if (!isFinite(t)) return;
            const step = progressionStepFor(s);
            if (step === 'ignore') return;
            recs.push({ t, idx, step });
        });
        recs.sort((a, b) => (a.t - b.t) || (a.idx - b.idx));
        const painDaysCounted = {};
        recs.forEach(r => {
            const t = r.t, step = r.step;
            const k = Math.max(0, Math.floor((t - start) / WEEK_MS));
            const w = byWeek[k] || (byWeek[k] = { pain: 0, hold: false, hard: false, painSeen: false });
            const day = londonDayKey(t);
            ordered.push({ t, k, date: new Date(t).toISOString(), pain: step === 'ease', skipped: step === 'skipped', day });
            if (step === 'ease') {
                // v0.13: pain counts at most once per calendar day (Europe/London), however many
                // painful records the day holds. A repeat on the same day still marks its week as
                // a week with pain (so it does not advance) but adds no further easing.
                w.painSeen = true;
                if (!painDaysCounted[day]) { painDaysCounted[day] = true; w.pain++; }
                if (!w.lastPainAt || t > new Date(w.lastPainAt).getTime()) w.lastPainAt = new Date(t).toISOString();
            }
            else if (step === 'hold') { w.hold = true; w.hard = true; }
            else if (step === 'skipped') w.hold = true;   // v0.13: skipped questions hold
        });
    }
    const clamp = a => Math.min(PROGRESSION.maxAllowance, Math.max(0, a));
    let allowance = PROGRESSION.startAllowance;
    // v0.13 clinical-review triggers. Each is { type, at, programmeWeek }, worked out again
    // from the sessions every time, so the same record always gives the same list:
    //   'consecutive_pain': a painful DAY straight after another painful day (the previous day
    //       with records that counts for the run). A day whose records are only sessions with
    //       skipped questions (and/or stops that were not for pain, which are dropped earlier)
    //       neither breaks the run nor extends it (Liam, 23 Nov 2026), so pain, a skipped-only day,
    //       pain fires on the second painful day. A day with at least one completed session whose
    //       questions were answered and no pain breaks the run;
    //   'missed_weeks': the second missed week in a row (fires once per run of misses,
    //       using the same missed-week test as the progression rules);
    //   'allowance_cap': the allowance reaches the maximum (40%) from below.
    // Nothing here changes the allowance or locks anything; training goes on under the
    // existing ease rules.
    const addTrigger = (type, at, wk) => reviewTriggers.push({ type, at, programmeWeek: wk });
    const bump = (delta, at, wk) => {
        const before = allowance;
        allowance = clamp(allowance + delta);
        if (before < PROGRESSION.maxAllowance && allowance >= PROGRESSION.maxAllowance) addTrigger('allowance_cap', at, wk);
    };
    const weekEnd = k => new Date(start + (k + 1) * WEEK_MS).toISOString();
    // v0.13: the consecutive-pain check works on calendar DAYS (Europe/London). `ordered` is
    // already in date order. A day is painful if any of its records is painful; the trigger fires
    // at the first painful record of a painful day whose previous day-with-records was also
    // painful. Two painful records on one day are one painful day and fire nothing. A stop that
    // was not for pain is not a record here at all, so it neither breaks nor extends a run. A
    // day whose only records are sessions with skipped questions is left out of the run (it
    // neither breaks nor extends it); a day with an answered, pain-free session is kept as a
    // non-painful day and breaks the run.
    const days = [];
    ordered.forEach(o => {
        let d = days[days.length - 1];
        if (!d || d.key !== o.day) { d = { key: o.day, pain: false, answered: false }; days.push(d); }
        if (o.pain && !d.pain) { d.pain = true; d.at = o.date; d.k = o.k; }
        if (!o.pain && !o.skipped) d.answered = true;
    });
    const runDays = days.filter(d => d.pain || d.answered);
    for (let i = 1; i < runDays.length; i++) {
        if (runDays[i].pain && runDays[i - 1].pain) addTrigger('consecutive_pain', runDays[i].at, runDays[i].k + 1);
    }
    let missedRun = 0;
    let lastStep = 'advance';
    let lastHoldHard = false;   // v0.13: did the last held week hold for effort or confidence?
    // v0.13: the first time the allowance reaches 0 at the end of a completed week (after
    // 10 advancing weeks from the 20% start, so the participant is entering week 11), an
    // end-of-programme review is flagged. At 0 the target is the day's baseline (see
    // calculateDailyTarget: buffer 0), so it already holds there. The flag stays raised
    // even if later pain lifts the allowance again.
    // v0.13.10 (Liam, 21 Dec 2026): it is also flagged when week 16 (programmeWeeks) is completed
    // with the allowance still above 0, so the programme's 16-week limit always ends in a review.
    let endOfProgramme = null;
    const noteEnd = k => {
        if (!endOfProgramme && (allowance === 0 || k + 1 >= PROGRESSION.programmeWeeks)) {
            endOfProgramme = { programmeWeek: k + 2, at: new Date(start + (k + 1) * WEEK_MS).toISOString() };
        }
    };
    for (let k = 0; k < weeks; k++) {
        if (!useSessions) {
            allowance = clamp(allowance - PROGRESSION.weeklyStep);
            noteEnd(k);
            continue;
        }
        const w = byWeek[k];
        if (!w) {
            missedRun++;
            if (missedRun === 2) addTrigger('missed_weeks', weekEnd(k), k + 1);
            if (missedRun >= 2) bump(PROGRESSION.missedStep, weekEnd(k), k + 1);
            lastStep = 'break';
        } else {
            missedRun = 0;
            if (w.pain > 0 || w.painSeen) {
                bump(PROGRESSION.easeStep * w.pain, w.lastPainAt, k + 1);
                lastStep = 'ease';
            } else if (w.hold) {
                lastStep = 'hold';
                lastHoldHard = w.hard;
            } else {
                allowance = clamp(allowance - PROGRESSION.weeklyStep);
                lastStep = 'advance';
            }
        }
        noteEnd(k);
    }
    let status = 'advance';
    let holdHard = false;
    const cur = useSessions ? byWeek[weeks] : null;
    if (cur && (cur.pain > 0 || cur.painSeen)) {
        bump(PROGRESSION.easeStep * cur.pain, cur.lastPainAt, weeks + 1);
        status = 'ease';
    } else if (cur && cur.hold) {
        status = 'hold';
        holdHard = cur.hard;
    } else if (weeks > 0 && lastStep !== 'advance') {
        status = lastStep;
        holdHard = lastHoldHard;
    }
    // holdReason says why a 'hold' is a hold: 'questions_skipped' when no session that
    // week was held for effort or confidence and the answers were skipped (v0.13).
    const holdReason = status === 'hold' ? (holdHard ? 'hard_or_unsure' : 'questions_skipped') : null;
    reviewTriggers.sort((a, b) => new Date(a.at) - new Date(b.at));
    return { weeks, allowancePercent: allowance, status, holdReason, endOfProgramme, reviewTriggers };
}

// v0.13: true for a completed session, false for a stopped-set record. Anything that counts
// sessions (history list, chart, adherence, the digest) must go through this, so a stop record
// can never be counted as a session. Older records have no stoppedSet field and are completed.
function isCompletedSession(s) {
    return !!s && s.stoppedSet !== true;
}

// v0.13.1 (Liam, 23 Nov 2026): whether the participant message for a review trigger is shown at
// `now` (ms). `windowMs` is the normal window (14 days in the app). Every trigger shows for the
// window after it fired. The 'missed_weeks' trigger differs: the participant is away when it
// fires, so the window is measured from the later of the trigger and their return, the first
// session or pain stop recorded at or after the trigger (stops that were not for pain do not
// count as a return, as they do not end a run of missed weeks). Until they return the message
// keeps showing, so it is waiting for them whenever they next open the app. It works from the
// stored records only, so nothing new is written anywhere.
function reviewNoteShown(trigger, sessions, now, windowMs) {
    const at = trigger && trigger.at ? new Date(trigger.at).getTime() : NaN;
    if (!isFinite(at)) return false;
    let from = at;
    if (trigger.type === 'missed_weeks') {
        let back = Infinity;
        (Array.isArray(sessions) ? sessions : []).forEach(s => {
            const t = s && s.date ? new Date(s.date).getTime() : NaN;
            if (isFinite(t) && t >= at && t < back && progressionStepFor(s) !== 'ignore') back = t;
        });
        if (back === Infinity) return true;
        from = back;
    }
    return now - from <= windowMs;
}

// The date the programme clock runs from. New records carry programmeStartDate, written
// once at the first calibration. Older records only have baselineDate, which every
// calibration overwrote, so the earliest of it and the first session date is the best
// surviving estimate of when the programme began.
function programmeStartOf(d) {
    if (!d) return null;
    if (d.programmeStartDate) return d.programmeStartDate;
    const times = [d.baselineDate, ...(d.sessions || []).map(s => s && s.date)]
        .filter(Boolean).map(x => new Date(x).getTime()).filter(t => isFinite(t));
    return times.length ? new Date(Math.min(...times)).toISOString() : null;
}


root.RBERules = { PROGRESSION, WEEK_MS, progressionStepFor, weeksAndAllowance, programmeStartOf, isCompletedSession, reviewNoteShown, londonDayKey, londonDayKeyFallback };
})(typeof globalThis !== 'undefined' ? globalThis : (typeof self !== 'undefined' ? self : this));
