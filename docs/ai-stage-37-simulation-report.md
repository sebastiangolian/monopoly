# Stage 37 deterministic simulation report

**Issue:** [#108 — Computer players build houses, hotels and manage mortgages](https://github.com/sebastiangolian/monopoly/issues/108)  
**Pull request:** [#121](https://github.com/sebastiangolian/monopoly/pull/121)  
**Status:** In progress; acceptance criteria not met.

## Scope and intended experiment

The intended comparison is 50 identical deterministic seeds (1–50), four computer-controlled players, and the same turn limit for each of three policies: legacy baseline, Stage 36 policy, and Stage 37 policy. The simulator records house/hotel construction and remaining inventory, building spend, mortgages recovered and unmortgage spend, reserve samples/violations, bankruptcies, and stalled/invalid/completed/turn-limited games.

## Available measured run — historical commit

The only completed Stage 37 comparison totals available for this report are from commit `bcfe1b6f9a5f666eba9cfb08377d78f11ca10356`. This was a **20-seed** run (seeds 1–20), four computer players, and a **200-turn** cap. It is not the required 50-seed experiment and is not the current PR head.

| Metric | Baseline | Stage 36 | Stage 37 |
|---|---:|---:|---:|
| Games with houses built | 0 | 0 | 10 |
| Houses built | 0 | 0 | 133 |
| Hotels built | 0 | 0 | 0 |
| Houses left on board | 0 | 0 | 125 |
| Hotels left on board | 0 | 0 | 0 |
| Mortgages recovered | 0 | 0 | 47 |
| Reserve checks | 0 | 0 | 180 |
| Reserve violations | 0 | 0 | 0 |
| Games with bankruptcy | 1 | 1 | 4 |
| Total bankruptcies | 1 | 1 | 8 |
| Completed games | 0 | 0 | 2 |
| Turn-limited games | 20 | 20 | 18 |
| Stalled / invalid games | 0 / 0 | 0 / 0 | 0 / 0 |

Additional Stage 37 totals: building investment **15,500**; unmortgage investment **4,699**; minimum sampled reserve surplus **2**.

## Interpretation

- Stage 37 built houses in 10 of the 20 games and recovered 47 mortgages.
- No policy built a hotel in this sample; Stage 37 built zero hotels.
- The Stage 37 policy had 8 total bankruptcies across 4 games, compared with 1 bankruptcy in 1 game for each of baseline and Stage 36.
- The instrumented investment checks recorded zero reserve violations, but that did not prevent the increase in bankruptcies.
- The 20-seed result therefore does not demonstrate hotel development or non-regression in bankruptcy behaviour.

## Current PR-head verification

Current PR head at the time of this report: `c80b5b7f770ea71e8466087595a5296156ea87ae`.

Fresh GitHub Actions runs for this head failed during `npm test` before a new comparison could execute:

1. Parser error at `src/game/ai/building-strategy.ts:180`: a `const` declaration appears in a single-statement branch without a block.
2. Two cash-reserve tests have outdated exact expectations: expected `225`, actual `375`; expected `281`, actual `469`.

The Deploy, Accessibility/quality and Full-game E2E workflows consequently failed at the unit-test step; their build/browser steps were skipped. Responsive screenshot and PWA/Lighthouse workflows were still in progress when inspected. The historical 20-seed totals above must not be attributed to this current head.

## Acceptance decision

**Stage 37 is not Done.** The 50-seed experiment has not been completed on a passing revision; the available sample produced no hotels and more bankruptcies than Stage 36; and current-head CI is failing. Keep the roadmap status as **In progress** until the syntax/test failures are fixed, CI passes, and the required 50-seed comparison demonstrates the acceptance criteria.