// TermsAgent: deterministic extraction of reward form, gates and unknowns
// from raw opportunity text. No LLM, no paid API: every claim in the output
// is traceable to a matched phrase in the source text.

const GATE_PATTERNS = [
  { id: 'deposit', label: 'Deposit / top-up required', kind: 'capital',
    re: /\b(deposit|top[-\s]?up|add money|fund (your|the) account|minimum balance)\b/i },
  { id: 'purchase', label: 'Purchase required', kind: 'capital',
    re: /\b(make a purchase|buy\b[^.]{0,40}\bto (qualify|unlock|earn)|spend (at least|\$|rp|idr))/i },
  { id: 'kyc', label: 'Identity verification (KYC)', kind: 'identity',
    re: /\b(kyc|identity verification|verify your identity|id verification)\b/i },
  { id: 'verified_social', label: 'Verified social account required', kind: 'account',
    re: /\b(verified (x|twitter|account)|x premium|twitter blue)\b/i },
  { id: 'new_user_only', label: 'New users only', kind: 'account',
    re: /\b(new users? only|only for new|first[-\s]time users?)\b/i },
  { id: 'existing_user_only', label: 'Existing users only', kind: 'account',
    re: /\b(existing users? only|only for existing)\b/i },
  { id: 'snapshot', label: 'Snapshot-based eligibility', kind: 'timing',
    re: /\b(snapshot|held (at|on|before)|holders? (at|as of)|balance (at|as of))\b/i },
  { id: 'invite', label: 'Invites / referrals required', kind: 'social',
    re: /\b(invite|referral|refer)\b[^.]{0,60}\b(friends?|users?|people|sign[-\s]?ups?)\b/i },
  { id: 'wallet', label: 'Wallet connection / signing required', kind: 'account',
    re: /\b(connect (your )?wallet|sign (a |the )?(message|transaction)|wallet signature)\b/i },
  { id: 'gas_fee', label: 'On-chain fee / gas may apply', kind: 'capital',
    re: /\b(gas fee|network fee|claim fee|pay[^.]{0,30}\bfee)\b/i },
  { id: 'trade_volume', label: 'Trading volume / paid activity required', kind: 'capital',
    re: /\b(trade|trading volume|swap|stake|staking)\b[^.]{0,50}\b(to qualify|to unlock|to earn|at least|minimum|volume)\b/i },
  { id: 'streak', label: 'Daily streak / check-in required', kind: 'timing',
    re: /\b(daily (check[-\s]?in|reward|task)|streak|check in every day)\b/i },
  { id: 'region', label: 'Region restriction mentioned', kind: 'identity',
    re: /\b(only (available|open) (in|to)|eligible countr|not available in|residents of)\b/i },
  { id: 'age', label: 'Age requirement mentioned', kind: 'identity',
    re: /\b(18\+|21\+|legal age|age of majority|at least 18)\b/i },
];

const REWARD_FORMS = [
  { form: 'chance', label: 'Chance / prize draw (not guaranteed)',
    re: /\b(chance to win|prize draw|raffle|randomly selected|lucky draw|up to)\b/i },
  { form: 'points', label: 'Points (value unconfirmed until redemption)',
    re: /\b(points?|pts|xp)\b/i },
  { form: 'credits', label: 'Platform credits / spend-only bonus',
    re: /\b(credits?|bonus balance|spend[-\s]?only|voucher|coupon)\b/i },
  { form: 'token', label: 'Token / crypto asset',
    re: /\b(token|airdrop|coins?|crypto)\b/i },
  { form: 'cash', label: 'Cash',
    re: /\b(cash|usd|usdt|\$|rp\.?\s?\d|idr)\b/i },
];

function firstMatch(text, re) {
  const m = text.match(re);
  return m ? m[0] : null;
}

export function extractTerms(rawText) {
  const text = String(rawText || '').trim();
  const lower = text.toLowerCase();

  const gates = [];
  for (const g of GATE_PATTERNS) {
    const m = text.match(g.re);
    if (!m) continue;
    // Negation guard: "no deposit required" is the absence of a gate.
    const before = text.slice(Math.max(0, m.index - 24), m.index).toLowerCase();
    if (/\b(no|not|without|never|free of)\b[^.]*$/.test(before)) continue;
    const gate = { id: g.id, label: g.label, kind: g.kind, evidence: m[0] };
    if (g.id === 'invite') {
      const around = text.slice(Math.max(0, m.index - 40), m.index + m[0].length + 40);
      const count = around.match(/\b(\d{1,4})\s*(friends?|users?|people|sign[-\s]?ups?|invites?)\b/i)
        || around.match(/\binvite\s+(\d{1,4})\b/i);
      if (count) gate.detail = 'inviteCount=' + count[1];
    }
    gates.push(gate);
  }

  let reward = { form: 'unknown', label: 'Reward form not stated in the text', evidence: null };
  for (const r of REWARD_FORMS) {
    const evidence = firstMatch(text, r.re);
    if (evidence) { reward = { form: r.form, label: r.label, evidence }; break; }
  }

  const amountMatch = text.match(/(\$|rp\.?|idr|usdt)\s?[\d.,]+/i);
  const headlineAmount = amountMatch ? amountMatch[0] : null;

  const unknowns = [];
  if (reward.form === 'unknown') unknowns.push('Reward form (cash / points / credits / chance) is not stated.');
  if (!/\b(claim|redeem|withdraw|payout|distribution)\b/i.test(lower)) {
    unknowns.push('How and when the reward is claimed or paid is not stated.');
  }
  if (gates.length === 0) unknowns.push('No eligibility gates were found in the text — terms may be incomplete.');
  if (/\b(terms apply|t&c|subject to|may vary|at (our|the) discretion)\b/i.test(lower)) {
    unknowns.push('Text defers to additional terms that are not included here.');
  }

  // Close-date hint: quote the phrase, never invent a year or timezone.
  const closeMatch = text.match(/\b(ends?|closes?|deadline|until|before)\b[^.]{0,60}\b(\d{1,2}\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*(\s+\d{4})?|(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2}(,?\s+\d{4})?|\d{4}-\d{2}-\d{2})\b/i);
  const closeHint = closeMatch ? closeMatch[0].trim() : null;
  if (!closeHint) unknowns.push('No close date/time phrase found in the text — confirm the deadline from the official page.');

  return {
    reward,
    headlineAmount,
    closeHint,
    gates,
    unknowns,
    wordCount: text ? text.split(/\s+/).length : 0,
  };
}
