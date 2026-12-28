// EligibilityAgent: compares extracted gates against the user's actual
// profile. Core guardrail: a headline amount is never a promise. The only
// verdicts are ELIGIBLE_TO_TRY, NOT_ELIGIBLE, or UNVERIFIED.

// profile: {
//   accountStatus: 'new' | 'existing' | 'unknown',
//   verifiedSocial: 'yes' | 'no' | 'unknown',
//   kycDone: 'yes' | 'no' | 'unknown',
//   walletReady: 'yes' | 'no' | 'unknown',
//   freeOnly: boolean,          // refuses any capital requirement
//   snapshotHeld: 'yes' | 'no' | 'unknown',
// }

export function evaluateEligibility(terms, profile) {
  const checks = [];
  let hardFail = false;
  let unverified = false;

  const add = (gate, status, reason) => {
    checks.push({ gateId: gate.id, label: gate.label, status, reason,
      evidence: gate.evidence, detail: gate.detail || null });
    if (status === 'fail') hardFail = true;
    if (status === 'unknown') unverified = true;
  };

  for (const gate of terms.gates) {
    switch (gate.id) {
      case 'deposit':
      case 'purchase':
      case 'trade_volume':
        if (profile.freeOnly) add(gate, 'fail', 'Requires capital; profile is free-only, so this route is skipped.');
        else add(gate, 'unknown', 'Requires capital; amount and risk must be confirmed before acting.');
        break;
      case 'gas_fee':
        if (profile.freeOnly) add(gate, 'unknown', 'A fee may apply; exact cost must be verified before claiming.');
        else add(gate, 'pass', 'Fee noted; confirm the exact amount at claim time.');
        break;
      case 'kyc':
        if (profile.kycDone === 'yes') add(gate, 'pass', 'Identity verification already done.');
        else if (profile.kycDone === 'no') add(gate, 'unknown', 'KYC is required and not done yet — a user-only step.');
        else add(gate, 'unknown', 'KYC status unknown.');
        break;
      case 'verified_social':
        if (profile.verifiedSocial === 'yes') add(gate, 'pass', 'Verified social account available.');
        else if (profile.verifiedSocial === 'no') add(gate, 'fail', 'Requires a verified social account; profile does not have one.');
        else add(gate, 'unknown', 'Verified-social status unknown.');
        break;
      case 'new_user_only':
        if (profile.accountStatus === 'new') add(gate, 'pass', 'Account is new.');
        else if (profile.accountStatus === 'existing') add(gate, 'fail', 'New users only; this account already exists.');
        else add(gate, 'unknown', 'Account age status unknown.');
        break;
      case 'existing_user_only':
        if (profile.accountStatus === 'existing') add(gate, 'pass', 'Account already exists.');
        else if (profile.accountStatus === 'new') add(gate, 'fail', 'Existing users only; this account is new.');
        else add(gate, 'unknown', 'Account age status unknown.');
        break;
      case 'snapshot':
        if (profile.snapshotHeld === 'yes') add(gate, 'pass', 'Held the required asset/account state at snapshot time.');
        else if (profile.snapshotHeld === 'no') add(gate, 'fail', 'Snapshot already passed without the required holding — depositing now cannot fix it.');
        else add(gate, 'unknown', 'Snapshot holding is unverified; a recorded spot is not entitlement.');
        break;
      case 'wallet':
        if (profile.walletReady === 'yes') add(gate, 'pass', 'Wallet is ready to connect/sign.');
        else add(gate, 'unknown', 'Wallet readiness unverified; never sign with a seed phrase on a third-party site.');
        break;
      case 'invite':
        add(gate, 'unknown', gate.detail
          ? 'Terms require ' + gate.detail.replace('inviteCount=', '') +
            ' invites — confirm they must be new, verified users before promising anything.'
          : 'Invite count requirement must be read from the official terms before promising anything.');
        break;
      case 'streak':
        add(gate, 'pass', 'Daily streak: schedulable — the SchedulerAgent places checks before each reset.');
        break;
      case 'region':
      case 'age':
        add(gate, 'unknown', 'Restriction mentioned; confirm it covers this profile from the official text.');
        break;
      default:
        add(gate, 'unknown', 'Gate needs manual confirmation.');
    }
  }

  if (terms.unknowns.length > 0) unverified = true;

  let verdict;
  if (hardFail) verdict = 'NOT_ELIGIBLE';
  else if (unverified || checks.length === 0) verdict = 'UNVERIFIED';
  else verdict = 'ELIGIBLE_TO_TRY';

  const promiseGuardrail =
    verdict === 'ELIGIBLE_TO_TRY'
      ? 'Eligible to try — this is not a guarantee of payment. Reward form: ' + terms.reward.label + '.'
      : verdict === 'NOT_ELIGIBLE'
        ? 'Do not spend effort or capital chasing this. The failing gate above is decisive.'
        : 'Do not promise an amount or a claim time until the unknown items are verified from the official source.';

  return { verdict, checks, promiseGuardrail };
}
