# Monopoly Roadmap

This document is the product-level plan for taking the app from its current state to a complete, fully playable Monopoly game. Every stage below has its own numbered GitHub Issue, which is the source of truth for scope and acceptance criteria.

## Product goal

A complete local multiplayer Monopoly game for **2–4 players on one device** (hot-seat), following the classic rules: buying and rent, Jail, Chance and Community Chest, houses and hotels, mortgages, auctions, trading, bankruptcy and a declared winner. Games survive a page reload, and the app works as an installable, offline-capable PWA on GitHub Pages.

The app is built with React, TypeScript and Vite.

## Current status

Done:

- **Stage 1 – Housekeeping** ([#16](https://github.com/sebastiangolian/monopoly/issues/16)): deterministic deck reshuffling with serializable PRNG state, generic card money transfers separated from rent, and GitHub Actions concurrency scoped by ref. Unit coverage includes deck exhaustion, repeatable reshuffle order, card balances, partial payments and rent-specific messages.
- **Stage 2 – Complete and test every special board space** ([#17](https://github.com/sebastiangolian/monopoly/issues/17)): exhaustive landing-effect switches for every space type and corner kind; centralized Income Tax ($200) and Luxury Tax ($100) amounts; explicit GO, Just Visiting, Free Parking and Go To Jail outcomes; table-driven landing coverage for all 40 spaces; dedicated tests for tax after doubles and card-driven movement onto Income Tax. Card movement already used the shared landing resolver, so no duplicate movement implementation was needed.
- **Stage 3 – Unaffordable payments and bankruptcy to the bank** ([#18](https://github.com/sebastiangolian/monopoly/issues/18)): all mandatory charges use one payment pipeline; insufficient funds create a blocking `debt` phase with a single pending obligation; rolling and ending the turn are blocked until the debt is paid or the debtor declares bankruptcy to the bank. Bank bankruptcy releases properties, returns held Get Out of Jail Free cards to their decks, removes the token and skips the player in turn order. The GamePanel shows debtor, creditor and amount and confirms bankruptcy before applying it. Tests cover unaffordable rent, tax, card charges and forced Jail bail, debt settlement/resumption, blocked actions and bank bankruptcy cleanup. Fund-raising and bank auctions remain in later stages.
- **Stage 4 – Bankruptcy to another player** ([#19](https://github.com/sebastiangolian/monopoly/issues/19)): when a debtor goes bankrupt to another player, the creditor receives all remaining cash, every property and all held Get Out of Jail Free cards; the debtor is eliminated using the Stage 3 turn-order flow. Ownership is reflected immediately in rent calculations, including completed colour groups and doubled rent. The GamePanel communicates the creditor and summarizes transferred assets. Regression tests cover balances, properties, cards, deck integrity, elimination and doubled rent after a transfer. Mortgaged-property transfer rules were subsequently completed in Stage 8 (#23).
- **Stage 8 – Unmortgage properties and transfer mortgaged properties** ([#23](https://github.com/sebastiangolian/monopoly/issues/23)): owners can release a mortgage by paying the mortgage principal plus 10% interest; fractional interest is rounded up to the next whole currency unit (`Math.ceil`) for each property independently. When a mortgaged property transfers to another player through bankruptcy, the recipient immediately owes the bank 10% interest while the mortgage remains in place; insufficient cash uses the existing debt flow, and the recipient may settle the debt and unmortgage later at principal plus 10%. The *Manage properties* panel displays mortgage status and release cost and disables unaffordable actions. Domain, bankruptcy and UI regression tests cover rounding, affordability boundaries, transfer, unpaid interest, mortgage retention and later release. **Scope notes:** no Stage 8 acceptance criteria were dropped; trading mortgaged properties remains out of scope for Stage 17 (#32), and building-related mortgage restrictions remain in Stage 12 (#27). **Delivery:** implementation, tests and this roadmap update merged via [PR #62](https://github.com/sebastiangolian/monopoly/pull/62); GitHub Actions passed `npm test` and `npm run build`.
- **Stage 9 – Full rent tables and developed-property rent** ([#24](https://github.com/sebastiangolian/monopoly/issues/24)): added classic six-level rent tables (base, 1–4 houses and hotel) for all 22 streets, plus the classic house cost for each of the eight colour groups. `GameState.buildings` stores each street's development level (1–4 or `hotel`); missing entries mean undeveloped, and new games initialize an empty development map. `calculateRent` now selects the table value for developed streets and doubles base rent for a complete colour group only when the landed street is undeveloped; mortgage, railroad and utility rent rules remain unchanged. Table-driven regression coverage checks all 132 street/level combinations, table completeness, group house costs, complete/incomplete groups, developed rent, mortgages and existing railroad/utility behaviour. **Scope notes:** no Stage 9 acceptance criteria were intentionally dropped. This stage supplies rent data and state only; it does not implement building/selling actions, even-building rules, supply limits, building UI or board indicators, which remain in Stages 10–14 (#25–#29). GitHub Actions passed `npm test` and `npm run build` for PR #63 after correcting the developed-rent regression expectation and TypeScript build diagnostics. **Delivery:** implementation, regression tests and roadmap update merged to `main` via [PR #63](https://github.com/sebastiangolian/monopoly/pull/63).
- **Stage 10 – Build houses** ([#25](https://github.com/sebastiangolian/monopoly/issues/25)): players can build on their own turn only when they own the complete colour group and no street in it is mortgaged. Building enforces even development (group levels may differ by at most one), a maximum of four houses per street, the existing group-specific house cost and the bank's shared supply of 32 houses. The *Manage properties* panel shows bank supply, each street's current development and next-house cost, and disables invalid build actions. House development is stored in `GameState.buildings` and immediately feeds the Stage 9 rent tables; undeveloped complete-group rent, railroad rent and utility rent retain their existing rules. Domain and UI regression tests cover ownership, mortgages, phases, even building, per-street limits, costs, affordability, bank supply, displayed state and build callbacks. **Scope notes:** no issue #25 acceptance criteria were intentionally dropped. Hotels, selling buildings and building-related mortgage restrictions remain in their later stages (#26, #27); no hotel or selling UI is included. Local `npm test` and `npm run build` could not be run in the available environment; GitHub Actions passed both checks on PR #64.
- **Stage 11 – Hotels and building shortages** ([#26](https://github.com/sebastiangolian/monopoly/issues/26)): players can upgrade a street with exactly four houses to a hotel when they own the complete, unmortgaged colour group and every other street in that group has four houses or a hotel. The upgrade costs the group's house price, replaces the four houses with one hotel and returns those four houses to the shared bank supply. The bank has a separate finite supply of 12 hotels; building is rejected when the relevant supply is empty, while returned houses can be reused. `GameState.buildings` remains the source of truth for both supplies, avoiding duplicated counters. The *Manage properties* panel displays available houses and hotels, each street's development and hotel-upgrade cost, and disables actions that fail ownership, phase, affordability or supply checks. Domain and UI regression tests cover successful and invalid upgrades, all eight group costs, house returns and reuse, exact/insufficient cash, ownership, mortgages, phases and both bank limits. **Scope notes:** no issue #26 acceptance criteria were intentionally dropped; no additional gameplay scope was introduced. The implementation derives bank availability from placed buildings rather than adding separate supply fields to `GameState`.
- **Stage 7 – Mortgage properties** ([#22](https://github.com/sebastiangolian/monopoly/issues/22)): every purchasable property, railroad and utility has a mortgage value equal to half its purchase price; players can mortgage their own assets during `roll`, `endTurn` and `debt`, receiving the proceeds while retaining ownership. Mortgaged spaces generate no rent but remain included in colour-group, railroad and utility ownership counts. The *Manage properties* panel lists the active player's (or current debtor's) assets, purchase and mortgage values, mortgage status and available actions. Regression tests cover values, successful and invalid actions, phase/ownership validation, cash transfers, debt settlement and turn resumption, no-rent behaviour, ownership counts and UI interactions. **Scope notes:** no Stage 7 acceptance criteria were dropped. Unmortgaging and mortgaged-property transfer rules were completed in Stage 8 (#23); building-related mortgage restrictions remain in Stage 12 (#27). **Delivery:** implementation and regression tests merged to `main` via [PR #61](https://github.com/sebastiangolian/monopoly/pull/61); GitHub Actions passed `npm test` (222 tests) and `npm run build`.
- **Stage 6 – Victory, final standings and new game** ([#21](https://github.com/sebastiangolian/monopoly/issues/21)): detects the last non-bankrupt player and enters `gameOver` with a stable `winnerId`; calculates deterministic final standings with the winner first and bankrupt players in reverse elimination order, including remaining cash, owned property value and net worth; blocks gameplay actions after completion; displays the winner and full standings; and supports *New game* with prior player names/count prefilled plus a separately confirmed *Restart* that returns to clean setup defaults. Regression tests cover winner transitions, blocked actions, standings and valuations, fresh game-state initialization and setup prefill. Follow-up UI tests exercise opening the Restart dialog, cancelling without changing game state, and confirming a clean setup reset with default names; the React state mock is restored in `finally`. **Scope notes:** no gameplay acceptance criteria were removed or deferred. **Delivery:** implementation merged via [PR #54](https://github.com/sebastiangolian/monopoly/pull/54), with restart interaction, cancellation, confirmation and test-mock cleanup in [PRs #55–#58](https://github.com/sebastiangolian/monopoly/pulls?q=is%3Apr+55%2C56%2C57%2C58); GitHub Actions passed `npm test` and `npm run build`.
- **Stage 5 – Payments involving several players and bankruptcy outside your own turn** ([#20](https://github.com/sebastiangolian/monopoly/issues/20)): `payEach` and `collectFromEach` build a deterministic payment queue in turn order after the active player; affordable obligations settle immediately and unaffordable ones block on the current debtor. Non-active debtors can settle or declare bankruptcy during the interrupted player's turn. Queue cleanup removes obligations involving eliminated players, preserves creditor transfers, skips bankrupt players and resumes the interrupted turn with dice, doubles and pending action state intact. If only one player survives, the game enters `gameOver` and sets `winnerId` as the Stage 6 integration hook. The GamePanel identifies the acting debtor, creditor, amount, interrupted active player and ordered remaining queue, and provides settlement plus confirmed bankruptcy actions. Domain regression coverage exercises both card effects, ordering, multiple debtors, bankruptcy cleanup/transfers, eliminated players, doubles and turn resumption; UI regression coverage verifies debt/queue presentation, settlement availability and winner display. GitHub Actions passed `npm test` and `npm run build` on the Stage 5 test PR. **Scope notes:** no Stage 5 acceptance criteria were dropped; the `gameOver`/`winnerId` hook was delivered early to satisfy the single-survivor criterion, while final standings and starting a new game remain Stage 6. Mortgaged-property transfer rules remain deferred to Stage 8 (#23), per Stage 4 scope. **Delivery traceability:** implementation and regression work was merged through [PRs #46–#51](https://github.com/sebastiangolian/monopoly/pulls?q=is%3Apr+46%2C47%2C48%2C49%2C50%2C51); Stage 5 roadmap documentation was finalized in [PR #52](https://github.com/sebastiangolian/monopoly/pull/52).
- Project scaffold, GitHub Pages deployment and PWA setup ([#1](https://github.com/sebastiangolian/monopoly/issues/1), [#4](https://github.com/sebastiangolian/monopoly/issues/4)).
- Responsive board UI ([#3](https://github.com/sebastiangolian/monopoly/issues/3)).
- Turn loop, movement, GO salary, doubles and 2–4 players ([#7](https://github.com/sebastiangolian/monopoly/issues/7), [#10](https://github.com/sebastiangolian/monopoly/issues/10)).
- Property purchases and undeveloped rent ([#8](https://github.com/sebastiangolian/monopoly/issues/8)).
- Jail rules: bail, doubles attempts, Get Out of Jail Free ([#12](https://github.com/sebastiangolian/monopoly/issues/12)).
- Chance and Community Chest decks and effects ([#14](https://github.com/sebastiangolian/monopoly/issues/14)).
- Income Tax and Luxury Tax are charged (full special-space coverage is Stage 2).

**Next stage: [Stage 13 – Property repair cards (#28)](https://github.com/sebastiangolian/monopoly/issues/28).**

Repository administration follow-up: `Automatically delete head branches` is still disabled, and seven feature branches associated with merged PRs remain. These settings/cleanup actions were identified during Stage 1 but could not be applied through the available GitHub operations; they do not affect the implemented game/domain changes.

## Stages

Stages are small and ordered by dependency: each one builds on the previous one. The order may change when implementation reveals new dependencies; update this table when it does.

| Stage | Issue | Milestone | Status |
|---:|---|---|---|
| 1 | [Housekeeping: deterministic reshuffle, CI concurrency and payment naming](https://github.com/sebastiangolian/monopoly/issues/16) | A | Done |
| 2 | [Complete and test every special board space](https://github.com/sebastiangolian/monopoly/issues/17) | A | Done |
| 3 | [Unaffordable payments and bankruptcy to the bank](https://github.com/sebastiangolian/monopoly/issues/18) | A | Done |
| 4 | [Bankruptcy to another player](https://github.com/sebastiangolian/monopoly/issues/19) | A | Done |
| 5 | [Payments involving several players and bankruptcy outside your own turn](https://github.com/sebastiangolian/monopoly/issues/20) | A | Done |
| 6 | [Victory, final standings and new game](https://github.com/sebastiangolian/monopoly/issues/21) | A | Done |
| 7 | [Mortgage properties](https://github.com/sebastiangolian/monopoly/issues/22) | B | Done |
| 8 | [Unmortgage properties and transfer mortgaged properties](https://github.com/sebastiangolian/monopoly/issues/23) | B | Done |
| 9 | [Full rent tables and developed-property rent](https://github.com/sebastiangolian/monopoly/issues/24) | B | Done |
| 10 | [Build houses](https://github.com/sebastiangolian/monopoly/issues/25) | B | Done |
| 11 | [Hotels and building shortages](https://github.com/sebastiangolian/monopoly/issues/26) | B | Done |
| 12 | [Sell buildings and raise funds before bankruptcy](https://github.com/sebastiangolian/monopoly/issues/27) | B | Done |
| 13 | [Property repair cards](https://github.com/sebastiangolian/monopoly/issues/28) | B | Planned |
| 14 | [Board indicators and property details](https://github.com/sebastiangolian/monopoly/issues/29) | B | Planned |
| 15 | [Auctions for declined properties](https://github.com/sebastiangolian/monopoly/issues/30) | C | Planned |
| 16 | [Auction properties returned to the bank](https://github.com/sebastiangolian/monopoly/issues/31) | C | Planned |
| 17 | [Trading between players](https://github.com/sebastiangolian/monopoly/issues/32) | C | Planned |
| 18 | [Save and resume the game](https://github.com/sebastiangolian/monopoly/issues/33) | D | Planned |
| 19 | [Game log and action feedback](https://github.com/sebastiangolian/monopoly/issues/34) | D | Planned |
| 20 | [Mobile and responsive review](https://github.com/sebastiangolian/monopoly/issues/35) | D | Planned |
| 21 | [Accessibility pass](https://github.com/sebastiangolian/monopoly/issues/36) | D | Planned |
| 22 | [End-to-end tests for full-game flows](https://github.com/sebastiangolian/monopoly/issues/37) | D | Planned |
| 23 | [PWA, offline play and error handling](https://github.com/sebastiangolian/monopoly/issues/38) | D | Planned |
| 24 | [Release 1.0](https://github.com/sebastiangolian/monopoly/issues/39) | D | Planned |
| 25 | [Language support – English, Polish and Spanish](https://github.com/sebastiangolian/monopoly/issues/66) | E | Planned |

### Milestone A – Playable from start to winner (Stages 1–6)

A game can be played to the end without houses, mortgages or auctions.

1. [x] **Housekeeping.** Deterministic deck reshuffle, CI concurrency per ref, separate card payments from rent.
2. [x] **Special spaces.** Exhaustive, tested landing effects for GO, taxes, Just Visiting, Free Parking and Go To Jail.
3. [x] **Unaffordable payments and bankruptcy to the bank.** One payment pipeline, a blocking `debt` phase instead of recorded debts, elimination from turn order. Raising funds and bank auctions remain deferred.
4. [x] **Bankruptcy to another player.** Remaining cash, all properties and held Jail cards transfer to the creditor; ownership immediately affects rent, and the debtor is eliminated from turn order. The GamePanel summarizes the transfer. No scope changes from issue #19: mortgaged-property transfer rules remain deferred to Stage 8 (#23).
5. [x] **Several-player payments.** *Pay each player* and *collect from every player* use a deterministic ordered queue following turn order after the active player. Affordable obligations settle immediately; an unaffordable obligation blocks on its debtor, who may settle or declare bankruptcy outside their own turn. Bankruptcy transfers assets to the creditor where applicable and removes every pending obligation involving the eliminated player. The interrupted active turn resumes only after the queue is resolved, preserving dice, doubles and pending action state. If only one player survives, the game enters `gameOver` and exposes `winnerId` for Stage 6. The GamePanel shows the current debtor, creditor, amount, interrupted active player, next player to act and ordered remaining queue, with settlement and confirmed bankruptcy actions. Domain and UI regression tests cover payment effects, order, multiple debtors, cleanup/transfers, eliminated players, doubles, turn resumption and winner presentation. **Scope notes:** no Stage 5 acceptance criteria were dropped; the `gameOver`/winner hook was introduced as the required Stage 6 integration point, while final standings and starting a new game remain in Stage 6. Mortgaged-property transfer rules are completed in Stage 8 (#23).
6. [x] **Victory and new game.** Game-over phase, winner, final standings, new game and confirmed restart. Implementation and regression coverage are complete; no gameplay acceptance criteria were removed or deferred. GamePanel UI tests exercise opening the Restart dialog, cancelling without changing game state, and confirming restart back to the clean setup with default player names. The React state mock is restored in `finally` to prevent test leakage. Delivered in [PR #54](https://github.com/sebastiangolian/monopoly/pull/54), with follow-up test coverage and cleanup in [PR #55](https://github.com/sebastiangolian/monopoly/pull/55), [PR #56](https://github.com/sebastiangolian/monopoly/pull/56), [PR #57](https://github.com/sebastiangolian/monopoly/pull/57) and [PR #58](https://github.com/sebastiangolian/monopoly/pull/58). GitHub Actions passed `npm test` and `npm run build`.

### Milestone B – Mortgages and buildings (Stages 7–14)

The full property economy.

7. [x] **Mortgage.** All purchasable properties, railroads and utilities have mortgage values equal to half their purchase prices. Players can mortgage owned spaces on their own turn in `roll`, `endTurn` and `debt` phases; proceeds are credited to the owner and can settle outstanding debt before bankruptcy. Mortgaged spaces produce no rent but remain counted for colour groups, railroads and utilities. The *Manage properties* panel displays owned assets, purchase/mortgage values, status and mortgage actions, including the debtor's assets during debt resolution. Domain and UI regression tests cover values, valid/invalid actions, phases, ownership, cash, debt settlement/resumption, rent and ownership counts. **Scope notes:** no Stage 7 criteria were dropped; unmortgaging and mortgaged-property transfer rules remain Stage 8 (#23), and building-related mortgage restrictions remain Stage 12 (#27).
8. [x] **Unmortgage and mortgaged-property transfer.** Owners pay mortgage principal plus 10% interest to release a mortgage; interest is rounded up per property to the next whole currency unit. A creditor receiving mortgaged property through bankruptcy immediately pays 10% interest to the bank, while the mortgage remains; unpaid interest becomes a normal bank debt and the recipient can later unmortgage for principal plus 10%. The *Manage properties* panel shows the release cost and affordability-aware action. Domain, bankruptcy and UI tests cover costs, rounding, exact/insufficient funds, transfer, debt recovery and mortgage retention. **Scope notes:** trading mortgaged properties remains Stage 17 (#32); building-related mortgage restrictions remain Stage 12 (#27). Delivered in [PR #62](https://github.com/sebastiangolian/monopoly/pull/62); CI passed `npm test` and `npm run build`.
9. [x] **Rent tables.** Classic six-level rent tables (base, 1–4 houses, hotel) for all 22 streets, house costs for all eight colour groups, and per-street development state in `GameState`. Rent uses the selected development level; complete colour groups double rent only on undeveloped streets. Mortgage, railroad and utility rules are preserved. Table-driven regression tests cover all 132 street/level combinations and related rent rules. **Scope notes:** building/selling mechanics, even-building constraints, bank supply, mortgage/building restrictions and UI are intentionally deferred to Stages 10–14 (#25–#29); no Stage 9 rent-table or calculation requirement was intentionally omitted. Local test/build execution was not verified during this stage.
10. [x] **Build houses.** Build on the active player's turn only with complete, unmortgaged colour groups; enforce even development and four houses per street; charge the group's house cost and enforce the shared 32-house bank supply. *Manage properties* shows supply, development levels and costs and exposes an availability-aware build action. Built houses immediately affect Stage 9 rent. Domain and UI regression tests cover the rules and interactions. **Scope notes:** no Stage 10 acceptance criteria were intentionally omitted; hotels (#26), selling buildings (#27) and board indicators (#29) remain separate later stages. Local test/build commands could not be run in the available environment; GitHub Actions passed `npm test` and `npm run build` on PR #64.
11. [x] **Hotels and building shortages.** Upgrade a street with four houses to a hotel only when the complete colour group is owned, unmortgaged and evenly developed (every other street has four houses or a hotel); charge the group's house cost and return four houses to the bank. Enforce the separate supply of 12 hotels and shared supply of 32 houses, and allow returned houses to be reused. The *Manage properties* panel displays both supplies, development levels and hotel costs, with invalid actions disabled. Domain and UI regression tests cover upgrade rules, costs, affordability, ownership, mortgages, phases, house returns/reuse and both supply limits. **Scope notes:** no issue #26 acceptance criteria were intentionally omitted; available supplies are derived from `GameState.buildings` rather than stored as duplicate counters.
12. [x] **Selling buildings.** Players can sell houses and hotels to the bank for half the relevant building cost, subject to even development across the colour group. Selling a hotel returns four houses when the bank has sufficient supply; otherwise the hotel sale is rejected and eligible lower-level buildings can still be sold. A street can be mortgaged only when its entire colour group has no buildings. Building sales are available during `debt`, allowing the debtor to raise cash, mortgage eligible properties and settle obligations before bankruptcy. Bankruptcy automatically liquidates every building owned by the debtor at half cost, removes the buildings from the board (restoring bank supply), and directs proceeds to the creditor when the creditor is another player; bank bankruptcy does not create a player payout. Domain and UI regression tests cover even sales, proceeds, hotel breakdown with and without house supply, mortgage restrictions, debt-phase sales and settlement, bankruptcy to the bank and another player, preservation of other players' buildings, and creditor proceeds. **Scope notes:** no issue #27 acceptance criteria were intentionally dropped; bank building supplies continue to be derived from `GameState.buildings` rather than duplicated counters. GitHub Actions validation is recorded in the delivery PR.
13. **Repair cards.** General repairs (Chance) and street repairs (Community Chest).
14. **Board indicators.** Owner, buildings and mortgage status on the board; property details dialog.

### Milestone C – Auctions and trading (Stages 15–17)

The remaining official rules that involve several players.

15. **Auctions.** Declined properties are auctioned among all players.
16. **Bank auctions.** Properties returned to the bank by bankruptcy are auctioned.
17. **Trading.** Properties, cash and Jail cards between players, with a hand-over confirmation.

### Milestone D – Persistence, polish and release (Stages 18–24)

18. **Save and resume.** Versioned autosave in `localStorage`.
19. **Game log and feedback.** Event log, dice and movement feedback with reduced-motion support.
20. **Responsive review.** Every screen on phone, tablet and desktop.
21. **Accessibility.** Keyboard play, focus management, screen-reader labels, contrast.
22. **End-to-end tests.** Playwright with injected dice and deck order for the main full-game flows, run in CI.
23. **PWA and errors.** Offline play, update prompt, error boundary.
24. **Release 1.0.** Final checks, README *How to play*, `v1.0.0` tag, deployed app verified.

### Milestone E – After 1.0 (Stage 25)

25. **Language support.** English, Polish and Spanish for the UI, card texts and game log, with a language switch; the board keeps its classic property names.

## Definition of done (version 1.0)

- [x] A new game can be started with 2–4 local players.
- [x] The full board is visible and player tokens are rendered in the correct spaces.
- [x] Players can take turns, roll dice and move according to the rules.
- [x] Passing or landing on GO awards the salary exactly once.
- [x] Doubles and Jail rules work, including every way to leave Jail.
- [x] Properties can be bought and undeveloped rent is charged correctly.
- [x] Chance and Community Chest cards have working effects.
- [x] Every special space has a tested landing effect, including Income Tax and Luxury Tax.
- [x] Unaffordable payments are resolved by a blocking debt phase and, within Stage 3 scope, bankruptcy to the bank without negative cash or unresolved payments while play advances. Mortgage-based fund-raising is delivered in Stage 7 (#22); building sales and liquidation remain deferred to Stage 12 (#27).
- [x] Bankrupt players are eliminated and removed from turn order. Bank bankruptcy releases properties and returns held Jail cards to the appropriate decks; bankruptcy to another player transfers remaining cash, all properties and held Jail cards to the creditor, with immediate rent recalculation. Mortgaged-property transfer rules remain deferred to Stage 8 (#23).
- [x] The game declares the winner, presents final standings and supports starting a new game with preserved setup names plus a confirmed restart.
- [x] Owned properties can be mortgaged to raise funds; mortgaged properties generate no rent while retaining ownership-group counts.
- [x] Mortgaged properties can be unmortgaged for principal plus 10% interest and transferred under bankruptcy rules, including immediate recipient interest, retained mortgage status and later unmortgaging (Stage 8, #23).
- [x] All 22 streets use the classic rent table for undeveloped, 1–4 houses and hotel levels; complete colour groups double rent only for undeveloped streets (Stage 9, #24).
- [x] Hotels can be built from four houses when the complete colour group is fully developed; the upgrade charges the correct house cost, returns four houses to the bank and consumes one of 12 hotels. House and hotel shortages block invalid construction, and returned houses can be reused (Stage 11, #26).
- [x] Houses and hotels can be built and sold legally and affect rent (Stages 10–12); repair-card effects remain Stage 13.
- [ ] Declined and bank-returned properties are auctioned.
- [ ] Players can trade properties, cash and Jail cards.
- [ ] A game survives a page reload.
- [ ] The main screens work on mobile and desktop and are keyboard accessible.
- [ ] Unit tests, end-to-end tests and the production build pass in GitHub Actions.
- [ ] The deployed GitHub Pages app is checked after the release.

## Out of scope for version 1.0

- Online multiplayer and matchmaking.
- Computer-controlled (AI) players.
- House rules such as a Free Parking jackpot, and other editions or localized boards.
- Accounts, cloud saves and multiple save slots.
- Advanced animations and sound.
- Translations: the UI is English-only until Stage 25 (#66), planned after 1.0.

## Delivery principles

1. Keep game rules in the domain layer as pure, deterministic state transitions; inject dice and deck order.
2. One stage = one GitHub Issue = one focused pull request with observable acceptance criteria.
3. Reuse the shared movement, landing, payment and turn logic instead of duplicating rule handling.
4. Add tests with each feature; do not postpone testing to the final stages.
5. After each merged pull request, update the stage status and *Current status* in this roadmap to reflect what actually shipped.
6. Treat this roadmap as a plan, not a guarantee: change scope and order when the repository state or implementation findings require it.
