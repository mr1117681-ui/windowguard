// AuditorAgent: a scheduled run is unproven until its proof is observed.
// The ledger records verdict + proof values, and flags silent failures.

export function auditLedger(entries) {
  const flags = [];
  for (const e of entries) {
    if (e.status === 'scheduled' && !e.proof) {
      flags.push({ id: e.id, issue: 'Scheduled but no proof observed — treat as not done.' });
    }
    if (e.status === 'done' && !e.proof) {
      flags.push({ id: e.id, issue: 'Marked done without proof values — verify before reporting.' });
    }
    if (e.verdict === 'ELIGIBLE_TO_TRY' && e.status === 'scheduled' && e.closeAt &&
        new Date(e.closeAt) < new Date()) {
      flags.push({ id: e.id, issue: 'Window closed while still only scheduled — surface the miss the same day.' });
    }
  }
  return { total: entries.length, flags, healthy: flags.length === 0 };
}

export function makeLedgerEntry(report) {
  return {
    id: 'wg-' + Math.random().toString(36).slice(2, 9),
    at: new Date().toISOString(),
    title: report.title,
    verdict: report.eligibility.verdict,
    rewardForm: report.terms.reward.form,
    closeAt: report.schedule.closeAt,
    status: report.eligibility.verdict === 'NOT_ELIGIBLE' ? 'skipped' : 'scheduled',
    proof: 'verdict=' + report.eligibility.verdict +
      '; gates=' + report.terms.gates.length +
      '; checks=' + report.schedule.checks.length,
  };
}
