# Monopoly MVP Roadmap

This document tracks the planned scope for the first complete, playable version of the Monopoly app. It is the product-level roadmap; GitHub Issues remain the source of truth for implementation details and acceptance criteria for each task.

## Product goal

Deliver a complete local multiplayer Monopoly game for **2–4 players on one device**, playable from a new game through to a winner being declared.

The app is built with React, TypeScript and Vite and is deployed as a PWA on GitHub Pages.

## Current status

- Core board UI and responsive layout: implemented.
- GitHub Pages deployment and PWA setup: implemented.
- Turn flow, player movement, property ownership, purchases and rent: implemented.
- Core Jail rules and player actions: implemented.
- **Current stage: [Issue #14 – Chance and Community Chest card decks and effects](https://github.com/sebastiangolian/monopoly/issues/14) (in progress).**

The roadmap below contains six stages in total, including the current stage. The sequence is a working plan and may be adjusted when implementation reveals dependencies or rule gaps.

## Implementation stages

### 1. Chance and Community Chest — in progress

Issue: [#14](https://github.com/sebastiangolian/monopoly/issues/14)

- Add typed Chance and Community Chest decks with deterministic, testable draw order.
- Implement supported card effects: payments and collections, movement, GO salary, nearest railroad/utility rent, moving back three spaces, Go To Jail and Get Out of Jail Free.
- Reuse shared landing-space logic so card movement correctly triggers purchases, rent and other supported effects.
- Show the drawn card and any resulting player action in the UI.
- Cover card effects and interactions with unit tests.

### 2. Taxes and remaining special spaces

- Implement Income Tax and Luxury Tax with clear, centralized rules.
- Ensure every special board space has an explicit, tested landing effect.
- Verify that special-space effects interact correctly with turns, player cash and the existing landing flow.

### 3. Houses, hotels and developed-property rent

- Allow players to build houses and upgrade to hotels when the rules permit.
- Enforce even building across properties in a color group, available building supply and affordability.
- Calculate rent correctly for undeveloped properties, houses and hotels.
- Add UI for building, development costs and current development levels.
- Add domain and integration tests for building restrictions and rent calculations.

### 4. Debt, bankruptcy and player elimination

- Handle payments a player cannot afford, including rent, taxes and card effects.
- Define the supported ways to raise funds and settle outstanding debt.
- Implement bankruptcy transfers and remove bankrupt players from active turn order.
- Handle edge cases such as a player becoming bankrupt during another player's turn.
- Test cash, ownership, turn order and game-state consistency after elimination.

### 5. Victory condition and game lifecycle

- Detect when only one non-bankrupt player remains.
- Present a clear winner/game-over state and final player standings.
- Prevent further gameplay actions after the game ends.
- Provide a reliable new-game/restart flow for 2–4 players.
- Test complete game-ending and restart transitions.

### 6. UX polish, quality and release

- Review responsive behavior on mobile and desktop, including board controls and player panels.
- Improve feedback for dice rolls, movement, card draws, purchases, rent and other important actions.
- Add or complete end-to-end tests for the most important full-game flows.
- Check accessibility, loading/error states and PWA behavior.
- Ensure CI runs tests and production build successfully; verify the deployed GitHub Pages version.

## MVP acceptance criteria

The MVP is considered complete when:

- [ ] A new game can be started with 2–4 local players.
- [ ] The full board is visible and player tokens are rendered in the correct spaces.
- [ ] Players can take turns, roll dice and move according to the supported rules.
- [ ] Passing or landing on GO awards the salary exactly once.
- [ ] Doubles and Jail rules work, including the supported ways to leave Jail.
- [ ] Properties can be bought and rent is charged correctly.
- [ ] Chance and Community Chest cards have working effects.
- [ ] Income Tax and Luxury Tax are handled.
- [ ] Houses and hotels can be built legally and affect rent.
- [ ] Unaffordable payments and bankruptcy are resolved without corrupting game state.
- [ ] Bankrupt players are eliminated from active play.
- [ ] The game declares the winner and supports starting a new game.
- [ ] The main gameplay flow works on mobile and desktop.
- [ ] Automated tests and the production build pass in GitHub Actions.
- [ ] The deployed GitHub Pages app is checked after the final release changes.

## Explicitly out of scope for the first MVP

Unless a later decision changes the scope, defer these features until after the first complete local game:

- Online multiplayer and matchmaking.
- Persistent save/resume across sessions.
- Auctions.
- Player-to-player trading.
- Mortgages and unmortgaging.
- Advanced animations and presentation effects.
- Exhaustive implementation of every official-edition edge case that is not needed for the agreed core gameplay.

## Delivery principles

1. Keep game rules in the domain layer and make state transitions deterministic where practical.
2. Give each implementation stage its own focused GitHub Issue with observable acceptance criteria.
3. Reuse shared movement, landing, payment and turn logic rather than duplicating rule handling.
4. Add tests alongside each gameplay feature; do not postpone all testing until the final stage.
5. After each PR, review the implementation and CI results, verify deployment when relevant, and update this roadmap to reflect what actually shipped.
6. Treat this roadmap as a plan, not a guarantee: update scope and ordering when repository state or implementation findings require it.
