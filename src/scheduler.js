// SchedulerAgent: places every check BEFORE the window closes, with a
// retry buffer. A safeguard scheduled after the close is no safeguard.

const OFFSETS_MS = [
  { label: 'T-24h readiness check', ms: 24 * 3600e3 },
  { label: 'T-6h prerequisite re-verify', ms: 6 * 3600e3 },
  { label: 'T-1h action window', ms: 3600e3 },
  { label: 'T-15m final retry', ms: 15 * 60e3 },
];

export function planSchedule(closeAtISO, now = new Date()) {
  const close = closeAtISO ? new Date(closeAtISO) : new Date(NaN);
  if (Number.isNaN(close.getTime())) {
    return { status: 'unknown-close', closeAt: null, checks: [],
      note: 'Close time is unknown — schedule a check for the official announcement instead of guessing.' };
  }
  if (close <= now) {
    return { status: 'closed', closeAt: close.toISOString(), checks: [],
      note: 'Window already closed. Report what was lost plainly; do not chase it.' };
  }
  const checks = OFFSETS_MS
    .map((o) => ({ label: o.label, at: new Date(close.getTime() - o.ms).toISOString() }))
    .filter((c) => new Date(c.at) > now);
  if (checks.length === 0) {
    checks.push({ label: 'Immediate check (window closing soon)', at: now.toISOString() });
  }
  const msLeft = close - now;
  return {
    status: 'open',
    closeAt: close.toISOString(),
    hoursLeft: Math.round((msLeft / 3600e3) * 10) / 10,
    checks,
    note: 'Every check lands before the close, leaving room for one failed attempt plus a same-window retry.',
  };
}

export function formatInZone(iso, timeZone = 'Asia/Jakarta') {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone, day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false,
  }).format(new Date(iso)) + ' (' + timeZone + ')';
}
