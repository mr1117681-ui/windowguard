# WindowGuard — Architecture & Setup Summary

Zyrelyx Global AI Hackathon (Devpost), solo build, December 2026.
Live demo: https://mr1117681-ui.github.io/windowguard/
Source: https://github.com/mr1117681-ui/windowguard

## Problem

Time-boxed rewards, claims and streaks fail in two repeatable ways:

1. **Headline-first chasing.** "Win up to $100" gets chased before anyone
   reads the terms; the reward turns out to be points, chance-based,
   snapshot-gated, or locked behind a deposit / verified account / KYC.
2. **Scheduled-but-unproven runs.** A daily check-in is scheduled, nobody
   verifies it actually ran, and the window closes unnoticed.

WindowGuard inverts the order: verify terms and eligibility **before** any
promise, place every check **before** the window closes, and treat a run as
unproven until its proof is observed.

## System design — four specialist agents, one orchestrator

```
terms text + user profile + close time
        │
        ▼
┌──────────────────┐  reward form, gates (each with the exact evidence
│    TermsAgent    │  phrase matched in the source), unknowns, close hint
└────────┬─────────┘  src/terms.js — deterministic, negation-aware
         ▼
┌──────────────────┐  ELIGIBLE_TO_TRY / NOT_ELIGIBLE / UNVERIFIED
│ EligibilityAgent │  per-gate checks vs the user's actual profile
└────────┬─────────┘  src/eligibility.js — no "guaranteed" state exists
         ▼
┌──────────────────┐  T-24h / T-6h / T-1h / T-15m checks, all before close,
│  SchedulerAgent  │  leaving room for a failed attempt + same-window retry
└────────┬─────────┘  src/scheduler.js — timezone-aware formatting
         ▼
┌──────────────────┐  persistent ledger entry with proof values; flags
│   AuditorAgent   │  scheduled-but-unproven runs and closed-unactioned
└──────────────────┘  windows. src/auditor.js
         │
         ▼
  alert (while action is still possible) + JSON report export + trace
  src/orchestrator.js — per-agent trace with latency and output summary
```

## Key engineering decisions

- **Deterministic core, not a prompt wrapper.** Extraction is a rule engine
  over 14 gate patterns (deposit, purchase, trade volume, KYC, verified
  social, new/existing-user-only, snapshot, invites with count, wallet
  signing, gas fee, streak, region, age). Every gate carries the exact
  evidence phrase from the source text, so a judge can audit each claim.
- **Guardrails are structural.** The verdict type has no "guaranteed" state.
  Unknowns force `UNVERIFIED`. A free-only profile hard-fails capital gates.
  "No deposit required" parses as the *absence* of a gate (negation guard).
  A missing close time yields `unknown-close`, never a guessed deadline.
- **State/memory.** A persistent ledger (localStorage in the demo) records
  verdict, status and proof for every tracked window; the AuditorAgent
  flags entries that are scheduled without proof or closed unactioned.
- **Traceability.** Every run emits a per-agent trace (latency + summary)
  and an exportable JSON report.
- **Zero paid dependencies.** Vanilla ES modules, no API keys, no build
  step. The same engine runs in the browser demo and under `node:test`.

## Edge cases handled

- Negated gates ("no deposit required", "without KYC").
- Invite counts extracted with evidence ("Invite 3 friends" → inviteCount=3,
  verdict stays UNVERIFIED until invite quality is confirmed).
- Headline amounts are reported as headlines, never converted to promises.
- Snapshot already passed: hard fail — depositing now cannot fix it.
- Close-date phrases are quoted verbatim; no year/timezone is invented.
- All user text is HTML-escaped before rendering (no markup injection).

## Run / test

```bash
npm start    # static demo on http://localhost:4173
npm test     # 13 engine tests, node:test, zero dependencies
```

Try the four sample scenarios in the demo: a clean free streak
(ELIGIBLE TO TRY), a snapshot trap and a verified-X gate (NOT ELIGIBLE),
and a headline-only announcement (UNVERIFIED).

## Honest limitations & what's next

- Extraction is pattern-based English; an LLM extraction adapter can sit
  behind the same `extractTerms` interface with the deterministic engine as
  verifier — the guardrails do not depend on the extractor.
- The ledger is local to the browser; a hosted version would sync it and
  deliver alerts (chat/email) at each scheduled check.
- Multi-window dashboard: many tracked windows, one audit view (the ledger
  and audit flags already provide the data model).

## Attribution

Original code written during the hackathon period (December 2026).
No third-party APIs, libraries or paid services are used at runtime.
AI assistance was used during development, as allowed by the rules;
all architecture decisions, guardrails and tests are in this repository
for inspection.
