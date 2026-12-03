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

Current PR head: `36e0f1d61b9d62adf6073ff00d50e7ccc14835ff` (3 Dec 2026). The latest workflow runs for the PR head's merge commit `a0ff4ecd9689587b51d8e1f25d9589f82a2869a5` report:

- `npm test`: **FAIL**, 14 failed, 939 passed, 5 skipped across 43 test files.
- Hotel strategy: four hotel-upgrade tests receive `null` candidates; the hotel-driver test consequently does not build a hotel.
- Auction strategy: implementation uses a 15-unit minimum increment, while tests expect 20/40/60/29; four auction-driver assertions still expect 1-unit bids.
- Deterministic simulation: Stage 37 has more bankruptcy-affected games than Stage 36, violating the current non-regression assertion.
- `npm run build`, full-game Playwright and responsive screenshot capture were skipped because the preceding test step failed. The responsive artifact was therefore not produced.
- Lighthouse mobile/PWA audit and PWA install screenshot workflows passed; these do not satisfy the failed test/build/Playwright acceptance criteria.

The run IDs are `47111506704` (Full-game E2E), `47111506587` (Deploy/build), `47111506823` (Responsive screenshots), and `47111506782` (Accessibility/quality). The merge commit is a workflow checkout artifact; the PR branch head remains `36e0f1d61b9d62adf6073ff00d50e7ccc14835ff`.

## Acceptance decision

**Stage 37 is not Done.** The 50-seed experiment has not been completed on a passing revision; the available sample produced no hotels and more bankruptcies than Stage 36; and current-head CI is failing. Keep the roadmap status as **In progress** until the syntax/test failures are fixed, CI passes, and the required 50-seed comparison demonstrates the acceptance criteria.