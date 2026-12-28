import { runWindowGuard } from './src/orchestrator.js';
import { formatInZone } from './src/scheduler.js';

const $ = (id) => document.getElementById(id);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ledger = JSON.parse(localStorage.getItem('windowguard-ledger') || '[]');
let lastReport = null;

const inDays = (d) => {
  const t = new Date(Date.now() + d * 86400e3);
  t.setMinutes(t.getMinutes() - t.getTimezoneOffset());
  return t.toISOString().slice(0, 16);
};

const SAMPLES = [
  { name: 'Free streak (eligible)', title: 'NovaStreak Holiday Check-in', days: 9,
    text: 'Daily check-in streak earns points for 14 days. Claim points in the app every week. No deposit required.' },
  { name: 'Snapshot trap (not eligible)', title: 'CoinGift Snapshot Reward', days: 3,
    text: 'A $25 USDT gift for holders at the Dec 15 snapshot with a trading balance. Claim your token in the app.' },
  { name: 'Headline trap (unverified)', title: 'Mystery Holiday Drop', days: 5,
    text: 'Win up to $100 in our holiday event! Terms apply.' },
  { name: 'Verified-X gate (not eligible)', title: 'PerpArena Free Round', days: 2,
    text: 'Free entry requires a verified X account, or deposit $10 to join. Earn points and claim after the round.' },
];

for (const s of SAMPLES) {
  const b = document.createElement('button');
  b.className = 'ghost'; b.textContent = s.name;
  b.onclick = () => { $('title').value = s.title; $('terms').value = s.text; $('close').value = inDays(s.days); run(); };
  $('samples').appendChild(b);
}
$('terms').value = SAMPLES[0].text;
$('close').value = inDays(9);

function profile() {
  return {
    accountStatus: $('accountStatus').value,
    verifiedSocial: $('verifiedSocial').value,
    kycDone: $('kycDone').value,
    snapshotHeld: $('snapshotHeld').value,
    walletReady: $('walletReady').value,
    freeOnly: $('freeOnly').value === 'true',
  };
}

function renderLedger(audit) {
  if (!ledger.length) { $('ledger').textContent = 'No runs yet this session.'; return; }
  $('ledger').innerHTML = '<table><tr><th>When</th><th>Title</th><th>Verdict</th><th>Status</th><th>Proof</th></tr>' +
    ledger.slice(-8).reverse().map((e) =>
      `<tr><td>${esc(e.at.slice(5, 16).replace('T', ' '))}</td><td>${esc(e.title)}</td>` +
      `<td>${esc(e.verdict)}</td><td>${esc(e.status)}</td><td>${esc(e.proof)}</td></tr>`).join('') + '</table>' +
    (audit ? '<p class="muted">Audit: ' + esc(audit.total) + ' tracked window(s), ' +
      (audit.healthy ? 'no silent failures flagged.' : audit.flags.map((f) => esc(f.issue)).join(' ')) + '</p>' : '');
}

function run() {
  const closeVal = $('close').value;
  const report = runWindowGuard({
    title: $('title').value,
    text: $('terms').value,
    profile: profile(),
    closeAtISO: closeVal ? new Date(closeVal).toISOString() : null,
    timeZone: $('tz').value,
    ledger,
  });
  lastReport = report;
  ledger.push(report.ledgerEntry);
  localStorage.setItem('windowguard-ledger', JSON.stringify(ledger));

  const v = $('verdict');
  v.className = 'verdict ' + report.eligibility.verdict;
  v.textContent = report.eligibility.verdict.replaceAll('_', ' ');
  $('guardrail').textContent = report.eligibility.promiseGuardrail;

  $('checks').innerHTML = report.eligibility.checks.length
    ? '<table><tr><th>Gate</th><th>Status</th><th>Why</th><th>Evidence in terms</th></tr>' +
      report.eligibility.checks.map((c) =>
        `<tr><td>${esc(c.label)}</td><td class="${esc(c.status)}">${esc(c.status.toUpperCase())}</td>` +
        `<td>${esc(c.reason)}</td><td>“${esc(c.evidence)}”</td></tr>`).join('') + '</table>'
    : '<p class="muted">No gates found in the text — that itself is an unknown.</p>';

  const extra = [];
  if (report.terms.closeHint) extra.push('Close phrase in terms: “' + report.terms.closeHint + '”');
  for (const u of report.terms.unknowns) extra.push('Unknown: ' + u);
  if (extra.length) $('checks').innerHTML += '<p class="muted">' + extra.map(esc).join('<br>') + '</p>';

  $('trace').innerHTML = report.trace.map((t) =>
    `${esc(t.agent)} · ${esc(t.latencyMs)}ms · ${esc(t.summary)}`).join('<br>');

  $('schedule').innerHTML = report.schedule.status === 'open'
    ? '<table>' + report.schedule.checks.map((c) =>
        `<tr><td>${esc(c.label)}</td><td>${esc(formatInZone(c.at, $('tz').value))}</td></tr>`).join('') +
      `</table><p class="muted">${esc(report.schedule.note)}</p>`
    : report.schedule.note;

  $('alert').textContent = report.alert;
  renderLedger(report.audit);
}

$('run').onclick = run;
$('copy').onclick = () => navigator.clipboard.writeText($('alert').textContent);
$('export').onclick = () => {
  if (!lastReport) return;
  const blob = new Blob([JSON.stringify(lastReport, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = 'windowguard-report.json'; a.click();
};
renderLedger();
run();
