// Orchestrator: routes one opportunity through four specialist agents,
// records a full trace (input, output, latency, guardrail decisions),
// and composes the alert that reaches the user while action is possible.

import { extractTerms } from './terms.js';
import { evaluateEligibility } from './eligibility.js';
import { planSchedule, formatInZone } from './scheduler.js';
import { makeLedgerEntry, auditLedger } from './auditor.js';

function timed(trace, agent, fn, summarize) {
  const start = performance.now();
  const out = fn();
  trace.push({
    agent,
    latencyMs: Math.max(0.1, Math.round((performance.now() - start) * 10) / 10),
    summary: summarize(out),
    status: 'ok',
  });
  return out;
}

export function runWindowGuard({ title, text, profile, closeAtISO, timeZone = 'Asia/Jakarta', ledger = [] }) {
  const trace = [];

  const terms = timed(trace, 'TermsAgent', () => extractTerms(text),
    (t) => `reward=${t.reward.form}, gates=${t.gates.length}, unknowns=${t.unknowns.length}`);

  // A close time supplied by the user resolves the "no close phrase" unknown;
  // without either, the verdict stays UNVERIFIED rather than guessing.
  if (closeAtISO) {
    terms.unknowns = terms.unknowns.filter((u) => !u.startsWith('No close date'));
  }

  const eligibility = timed(trace, 'EligibilityAgent', () => evaluateEligibility(terms, profile),
    (e) => `verdict=${e.verdict}, checks=${e.checks.length}`);

  const schedule = timed(trace, 'SchedulerAgent', () => planSchedule(closeAtISO),
    (s) => `status=${s.status}, checks=${s.checks.length}`);

  const report = { title: title || 'Untitled opportunity', terms, eligibility, schedule, trace };

  const entry = timed(trace, 'AuditorAgent', () => makeLedgerEntry(report),
    (e) => `ledger ${e.id} status=${e.status}`);
  report.ledgerEntry = entry;
  report.audit = auditLedger([...ledger, entry]);

  report.alert = composeAlert(report, timeZone);
  return report;
}

function composeAlert(report, timeZone) {
  const { title, terms, eligibility, schedule } = report;
  const lines = [];
  lines.push(`[${eligibility.verdict}] ${title}`);
  lines.push(`Reward form: ${terms.reward.label}` +
    (terms.headlineAmount ? ` (headline ${terms.headlineAmount} is not a promise)` : ''));
  const fails = eligibility.checks.filter((c) => c.status === 'fail');
  const unknowns = eligibility.checks.filter((c) => c.status === 'unknown');
  if (fails.length) lines.push('Blocking: ' + fails.map((c) => c.label).join('; '));
  if (unknowns.length) lines.push('Verify first: ' + unknowns.map((c) => c.label).join('; '));
  if (terms.unknowns.length) lines.push('Unstated in terms: ' + terms.unknowns.join(' '));
  if (schedule.status === 'open') {
    lines.push(`Closes ${formatInZone(schedule.closeAt, timeZone)} — next check ` +
      formatInZone(schedule.checks[0].at, timeZone) + '.');
  } else {
    lines.push(schedule.note);
  }
  lines.push(eligibility.promiseGuardrail);
  return lines.join('\n');
}
