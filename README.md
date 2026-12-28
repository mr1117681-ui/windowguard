# WindowGuard

**Eligibility-first multi-agent guard for time-boxed rewards, claims and streaks.**

Built for the Zyrelyx Global AI Hackathon (Devpost), solo, December 2026.

**Live demo:** https://mr1117681-ui.github.io/windowguard/  
**Architecture & setup summary:** [ARCHITECTURE.md](ARCHITECTURE.md)

## The problem

Every week, apps announce "win up to $100", snapshot gifts, streak bonuses and
claim windows. People (and agents acting for them) chase the headline first and
read the terms later — then discover the reward was points, or chance-based,
or gated behind a deposit, a verified account, or a snapshot that already
passed. The other failure is quieter: a daily streak or claim is *scheduled*,
nobody verifies it actually ran, and the window closes unnoticed.

WindowGuard inverts the order: **verify terms and eligibility before any
promise, place every check before the window closes, and treat a run as
unproven until its proof is observed.**

## Architecture — four specialist agents, one orchestrator

```
terms text + profile + close time
        │
        ▼
┌───────────────┐   reward form, gates (with evidence phrases), unknowns
│  TermsAgent   │   deterministic extraction, negation-aware
└──────┬────────┘
       ▼
┌──────────────────┐  ELIGIBLE_TO_TRY / NOT_ELIGIBLE / UNVERIFIED
│ EligibilityAgent │  per-gate checks vs the user's actual profile;
│                  │  headline amounts are never converted into promises
└──────┬───────────┘
       ▼
┌────────────────┐  T-24h / T-6h / T-1h / T-15m checks, all before close,
│ SchedulerAgent │  leaving room for a failed attempt + same-window retry
└──────┬─────────┘
       ▼
┌───────────────┐   ledger entry with proof values; flags scheduled-but-
│ AuditorAgent  │   unproven runs and windows that closed unactioned
└───────────────┘
        │
        ▼
  alert (while action is still possible) + exportable JSON report + trace
```

Design choices that matter for reliability:

- **No thin LLM wrapper.** The reasoning core is a deterministic, testable
  rule engine. Every gate in the output carries the exact evidence phrase
  matched in the source terms, so a judge (or user) can audit each claim.
- **Guardrails are structural, not prompts.** The verdict type has no
  "guaranteed" state. Unknowns force `UNVERIFIED`. A free-only profile
  hard-fails capital gates. "No deposit required" is parsed as the absence
  of a gate (negation guard).
- **State/memory:** a persistent ledger (localStorage in the demo) records
  verdict, status and proof for every run; the AuditorAgent flags entries
  that are scheduled without proof.
- **Traceability:** every run emits a per-agent trace with latency and an
  output summary, plus a JSON report export.
- **Zero paid dependencies.** Vanilla ES modules, no API keys, runs anywhere
  static files can be served.

## Run it

```bash
npm start          # serves on http://localhost:4173
npm test           # 13 engine tests (node:test, no dependencies)
```

Or open `index.html` through any static server. Try the four sample
scenarios: a clean free streak (eligible), a snapshot trap and a verified-X
gate (not eligible), and a headline-only announcement (unverified).

## Roadmap inside the hackathon window

- [x] Core 4-agent engine + tests + demo UI (Dec 21)
- [x] Live deployment (GitHub Pages) + public repo (Dec 28)
- [x] Invite-count + trade-volume gates, close-date hint, audit view,
      HTML-escaping, 13 tests (Dec 28)
- [ ] Optional LLM extraction adapter behind the same interface (free tier),
      with the deterministic engine as verifier
- [ ] Multi-window dashboard: many tracked windows, one audit view
      (ledger + audit flags already provide the data model)
- [ ] Technical walkthrough video + Devpost submission (target Dec 30)

## License

MIT
