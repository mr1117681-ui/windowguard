import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractTerms } from '../src/terms.js';
import { evaluateEligibility } from '../src/eligibility.js';
import { planSchedule } from '../src/scheduler.js';
import { runWindowGuard } from '../src/orchestrator.js';

const profile = {
  accountStatus: 'existing', verifiedSocial: 'no', kycDone: 'no',
  walletReady: 'yes', freeOnly: true, snapshotHeld: 'no',
};

test('deposit gate fails a free-only profile', () => {
  const terms = extractTerms('Deposit $10 to unlock a $25 cash reward. Claim in the app.');
  const e = evaluateEligibility(terms, profile);
  assert.equal(e.verdict, 'NOT_ELIGIBLE');
});

test('snapshot missed cannot be fixed by depositing now', () => {
  const terms = extractTerms('Rewards for holders at the Dec 15 snapshot. Claim your token airdrop.');
  const e = evaluateEligibility(terms, profile);
  assert.equal(e.verdict, 'NOT_ELIGIBLE');
  assert.match(e.checks[0].reason, /cannot fix/);
});

test('verified-social gate fails without a verified account', () => {
  const terms = extractTerms('Free route requires a verified X account. Earn points, claim weekly.');
  assert.equal(evaluateEligibility(terms, profile).verdict, 'NOT_ELIGIBLE');
});

test('clean free streak is eligible to try, never a promise', () => {
  const terms = extractTerms('Daily check-in streak earns points. Claim points in the app every week.');
  const e = evaluateEligibility(terms, profile);
  assert.equal(e.verdict, 'ELIGIBLE_TO_TRY');
  assert.match(e.promiseGuardrail, /not a guarantee/);
});

test('missing claim info stays unverified', () => {
  const terms = extractTerms('Win up to $100 in our holiday event!');
  assert.equal(terms.reward.form, 'chance');
  assert.equal(evaluateEligibility(terms, profile).verdict, 'UNVERIFIED');
});

test('scheduler places every check before the close', () => {
  const close = new Date(Date.now() + 48 * 3600e3).toISOString();
  const s = planSchedule(close);
  assert.equal(s.status, 'open');
  assert.ok(s.checks.length >= 3);
  for (const c of s.checks) assert.ok(new Date(c.at) < new Date(close));
});

test('closed window is reported closed', () => {
  const s = planSchedule(new Date(Date.now() - 3600e3).toISOString());
  assert.equal(s.status, 'closed');
  assert.equal(s.checks.length, 0);
});

test('orchestrator produces trace, ledger entry and alert', () => {
  const r = runWindowGuard({
    title: 'NovaStreak Holiday Check-in',
    text: 'Daily check-in streak earns points. Claim points in the app.',
    profile,
    closeAtISO: new Date(Date.now() + 72 * 3600e3).toISOString(),
  });
  assert.equal(r.trace.length, 4);
  assert.equal(r.ledgerEntry.verdict, 'ELIGIBLE_TO_TRY');
  assert.match(r.alert, /ELIGIBLE_TO_TRY/);
});
