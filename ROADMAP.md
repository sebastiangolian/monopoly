# Monopoly Roadmap

The product-level plan for the Monopoly app. Every stage has its own numbered GitHub Issue, which is the source of truth for scope and acceptance criteria; verification details (CI runs, screenshots, test counts) belong in the pull request that delivers the stage, not in this file.

## Product goal

A complete local Monopoly game for **2–4 players on one device** — humans in hot-seat mode and computer opponents — following the classic rules: buying and rent, Jail, Chance and Community Chest, houses and hotels, mortgages, auctions, trading, bankruptcy and a declared winner. The game is available in English, Polish and Spanish with USA, Europe and Poland board editions, survives a page reload, and works as an installable, offline-capable PWA on GitHub Pages.

Built with React, TypeScript and Vite; live at <https://sebastiangolian.github.io/monopoly/>.

## Current status

**Stages 1–60 are delivered** (Milestones A–J; issues closed, pull requests merged), followed by the improvements in Milestones K, L and M. The app version is set automatically from Conventional Commits and shown in the header.

Open items:

- **Physical-device checks.** The Android Chrome and iPhone Safari checklist in [`docs/device-checks.md`](docs/device-checks.md) is still `NOT RUN`: installation, offline use, saved-game resume and a production update from one release to the next have been verified only with Playwright and Lighthouse emulation.
- **Release tag.** No release tag exists; `v1.0.0` was held back pending the device checks. Decide whether to tag the current version once they pass.
- **Repository housekeeping.** *Automatically delete head branches* is disabled and branches of merged pull requests remain.

## Stages

| Stage | Issue | Milestone | Delivered in |
|---:|---|:---:|---|
| 1 | [Housekeeping: deterministic reshuffle, CI concurrency and payment naming](https://github.com/sebastiangolian/monopoly/issues/16) | A | #41 |
| 2 | [Complete and test every special board space](https://github.com/sebastiangolian/monopoly/issues/17) | A | #42 |
| 3 | [Unaffordable payments and bankruptcy to the bank](https://github.com/sebastiangolian/monopoly/issues/18) | A | #43 |
| 4 | [Bankruptcy to another player](https://github.com/sebastiangolian/monopoly/issues/19) | A | #44 |
| 5 | [Payments involving several players and bankruptcy outside your own turn](https://github.com/sebastiangolian/monopoly/issues/20) | A | #53 |
| 6 | [Victory, final standings and new game](https://github.com/sebastiangolian/monopoly/issues/21) | A | #54 |
| 7 | [Mortgage properties](https://github.com/sebastiangolian/monopoly/issues/22) | B | #61 |
| 8 | [Unmortgage properties and transfer mortgaged properties](https://github.com/sebastiangolian/monopoly/issues/23) | B | #62 |
| 9 | [Full rent tables and developed-property rent](https://github.com/sebastiangolian/monopoly/issues/24) | B | #63 |
| 10 | [Build houses](https://github.com/sebastiangolian/monopoly/issues/25) | B | #64 |
| 11 | [Hotels and building shortages](https://github.com/sebastiangolian/monopoly/issues/26) | B | #68 |
| 12 | [Sell buildings and raise funds before bankruptcy](https://github.com/sebastiangolian/monopoly/issues/27) | B | #69 |
| 13 | [Property repair cards](https://github.com/sebastiangolian/monopoly/issues/28) | B | #70, #71 |
| 14 | [Board indicators and property details](https://github.com/sebastiangolian/monopoly/issues/29) | B | #72 |
| 15 | [Auctions for declined properties](https://github.com/sebastiangolian/monopoly/issues/30) | C | #73 |
| 16 | [Auction properties returned to the bank](https://github.com/sebastiangolian/monopoly/issues/31) | C | #74 |
| 17 | [Trading between players](https://github.com/sebastiangolian/monopoly/issues/32) | C | #75 |
| 18 | [Save and resume the game](https://github.com/sebastiangolian/monopoly/issues/33) | D | #76 |
| 19 | [Game log and action feedback](https://github.com/sebastiangolian/monopoly/issues/34) | D | #79 |
| 20 | [Mobile and responsive review](https://github.com/sebastiangolian/monopoly/issues/35) | D | #81 |
| 21 | [Accessibility pass](https://github.com/sebastiangolian/monopoly/issues/36) | D | #83 |
| 22 | [End-to-end tests for full-game flows](https://github.com/sebastiangolian/monopoly/issues/37) | D | #84 |
| 23 | [PWA, offline play and error handling](https://github.com/sebastiangolian/monopoly/issues/38) | D | #85 |
| 24 | [Release 1.0](https://github.com/sebastiangolian/monopoly/issues/39) | D | #86 |
| 25 | [Language support – English, Polish and Spanish](https://github.com/sebastiangolian/monopoly/issues/66) | E | #89 |
| 26 | [Selectable board editions – USA, Europe and Poland](https://github.com/sebastiangolian/monopoly/issues/77) | E | #92, #97 |
| 27 | [App version numbering and display](https://github.com/sebastiangolian/monopoly/issues/90) | E | #93, #96, #98 |
| 28 | [Update automatically to a new version without manual cache clearing](https://github.com/sebastiangolian/monopoly/issues/91) | E | #94, #95, #97 |
| 29 | [Mobile game layout: board and controls outside the board centre](https://github.com/sebastiangolian/monopoly/issues/99) | F | #113 |
| 30 | [Readable board on phones: zoom, prices and token placement](https://github.com/sebastiangolian/monopoly/issues/100) | F | #114 |
| 31 | [Mobile panels: tabs and bottom sheets for log, players, properties and trade](https://github.com/sebastiangolian/monopoly/issues/101) | F | #115 |
| 32 | [PWA installability and browser-native installation](https://github.com/sebastiangolian/monopoly/issues/102) | F | #116 |
| 33 | [Mobile and PWA verification on real devices](https://github.com/sebastiangolian/monopoly/issues/103) | F | #117 (device checks not run) |
| 34 | [Computer players: player type and game setup](https://github.com/sebastiangolian/monopoly/issues/105) | G | #118 |
| 35 | [Computer player engine and turn driver](https://github.com/sebastiangolian/monopoly/issues/106) | G | #119 |
| 36 | [Computer players in auctions and debt](https://github.com/sebastiangolian/monopoly/issues/107) | G | #120 |
| 37 | [Computer players build houses, hotels and manage mortgages](https://github.com/sebastiangolian/monopoly/issues/108) | G | #121 |
| 38 | [Trading with computer players](https://github.com/sebastiangolian/monopoly/issues/109) | G | #127 |
| 39 | [Computer difficulty levels](https://github.com/sebastiangolian/monopoly/issues/110) | G | #128 |
| 40 | [Computer turn experience: speed, pause and feedback](https://github.com/sebastiangolian/monopoly/issues/111) | G | #133 |
| 41 | [Board-first interface and contextual game controls](https://github.com/sebastiangolian/monopoly/issues/122) | H | #131 |
| 41.1 | [Simplify the board centre and prioritise core actions](https://github.com/sebastiangolian/monopoly/issues/123) | H | #132 |
| 41.2 | [Move secondary game panels into clear navigation](https://github.com/sebastiangolian/monopoly/issues/124) | H | #131 |
| 41.3 | [Use contextual dialogs and non-blocking game notifications](https://github.com/sebastiangolian/monopoly/issues/125) | H | #131 |
| 41.4 | [Unify responsive behaviour and accessibility for the board-first UI](https://github.com/sebastiangolian/monopoly/issues/126) | H | #131 |
| 42 | [Show decisions and notifications only after the token reaches its space](https://github.com/sebastiangolian/monopoly/issues/135) | I | #139 |
| 43 | [Remove the in-app PWA install banner](https://github.com/sebastiangolian/monopoly/issues/136) | I | #140 |
| 44 | [Fix the Manage properties panel layout](https://github.com/sebastiangolian/monopoly/issues/137) | I | #141 |
| 45 | [Make player tokens clearly visible on the board](https://github.com/sebastiangolian/monopoly/issues/138) | I | #158 |
| 46 | [Shared visual style for buttons, inputs, cards and dialogs](https://github.com/sebastiangolian/monopoly/issues/142) | J | #159 |
| 47 | [Board space names without broken or clipped text](https://github.com/sebastiangolian/monopoly/issues/143) | J | #160 |
| 48 | [Readable property auction dialog](https://github.com/sebastiangolian/monopoly/issues/144) | J | #166 |
| 49 | [Game notifications keep pace with the game](https://github.com/sebastiangolian/monopoly/issues/145) | J | #165 |
| 50 | [Open the trade form on demand in a dialog](https://github.com/sebastiangolian/monopoly/issues/146) | J | #167 |
| 51 | [Hide computer-player controls when no computer plays](https://github.com/sebastiangolian/monopoly/issues/147) | J | #164 |
| 52 | [Show the current player's name with the colour dot in the panel](https://github.com/sebastiangolian/monopoly/issues/148) | J | #164 |
| 53 | [Move *Keep screen awake* into a settings menu](https://github.com/sebastiangolian/monopoly/issues/149) | J | #169 |
| 54 | [Board fits a desktop screen; zoom controls only where useful](https://github.com/sebastiangolian/monopoly/issues/150) | J | #170 |
| 55 | [Board centre with dice and a clear turn status](https://github.com/sebastiangolian/monopoly/issues/151) | J | #171 |
| 56 | [Phone action bar: one styled primary action and dice shown once](https://github.com/sebastiangolian/monopoly/issues/152) | J | #172 |
| 57 | [Panel tab labels never break inside a word](https://github.com/sebastiangolian/monopoly/issues/153) | J | #168 |
| 58 | [Players tab: readable jail status and property colour groups](https://github.com/sebastiangolian/monopoly/issues/154) | J | #174 |
| 59 | [New game screen redesign](https://github.com/sebastiangolian/monopoly/issues/155) | J | #175 |
| 60 | [Header layout: title, version and language aligned](https://github.com/sebastiangolian/monopoly/issues/156) | J | #173 |

Before Stage 1: project scaffold and Pages deployment (#1, #4), board UI (#3), turn loop and doubles (#7, #10), purchases and rent (#8), Jail (#12) and Chance / Community Chest (#14).


## Milestones

### A – Playable from start to winner (Stages 1–6)

One payment pipeline with a blocking `debt` phase; bankruptcy to the bank or to another player, also outside your own turn; game over with a winner, final standings, new game and confirmed restart. Every special space has a tested landing effect.

### B – Mortgages and buildings (Stages 7–14)

Mortgaging and unmortgaging (principal + 10% interest, rounded up per property), classic rent tables, even building of houses and hotels with the 32-house / 12-hotel bank supply, selling buildings and liquidation in bankruptcy, repair cards, and owner / building / mortgage indicators with a property details dialog.

### C – Auctions and trading (Stages 15–17)

Auctions for declined properties and for properties returned to the bank; trading of properties, cash and Get Out of Jail Free cards with a private hand-over, also during debt.

### D – Persistence, polish and release (Stages 18–24)

Versioned autosave and resume, game log and dice / movement feedback, responsive layouts, accessibility (keyboard, focus, `aria-live`, axe checks), Playwright end-to-end flows in CI, offline PWA with error boundary, and the 1.0 README and release preparation.

### E – Languages, editions and updates (Stages 25–28)

English, Polish and Spanish UI, cards and log; USA, Europe and Poland board editions defined as data in a registry ([`docs/edition-content-decisions.md`](docs/edition-content-decisions.md)); automatic version bump after each merged pull request followed by a deploy; automatic PWA updates without clearing site data.

### F – Mobile view and installable app (Stages 29–33)

Phone layout with controls outside the board centre and a sticky action bar, zoomable board, tabs and bottom sheets for secondary panels, an installable PWA with manifest screenshots and shortcuts using the browser's native installation UI, a Lighthouse mobile audit in CI and a physical-device checklist.

### G – Play against the computer (Stages 34–40)

Human or computer per seat; an offline, seeded decision engine for turns, Jail, auctions, debt, building, mortgages and trades; Easy / Normal / Hard presets checked by simulations ([`docs/ai-stage-37-simulation-report.md`](docs/ai-stage-37-simulation-report.md)); speed, pause and *Skip to my turn* for computer turns.

### H – Board-first interface (Stage 41)

A simplified board centre with the active player and phase-specific primary actions, shared Game / Players / Properties / Log navigation, contextual dialogs and non-blocking notifications, and unified responsive and accessibility behaviour.

### I – Playtesting fixes (Stages 42–45)

Issues found while playing the deployed app: decisions and notifications wait until the token reaches its space (and a decision is shown in one place only); the custom in-app PWA install banner is removed so supported browsers can provide their native installation experience; the *Manage properties* panel gets a card layout that never breaks text letter by letter; player tokens become larger, higher-contrast and distinguishable without colour.

### J – Visual polish (Stages 46–60)

Findings of a visual review of v1.14.1 on desktop and phone: one shared style for controls and dialogs; complete, unclipped space names; a readable auction dialog; notifications that keep pace with the game; the trade form and device settings moved out of the main view; computer controls only in games with computer players; a board that fits a laptop screen with dice in its centre; a cleaner phone action bar, panel tabs, Players tab, header and new game screen. Stage 46 delivered CSS design tokens, the shared button / form-control / card / dialog styles and SVG board-space icons; Stage 47 made board labels fit without rotation and shows colour, icon and price on phone boards, with names at 2× zoom. Stages 48–52 made modal dialogs dim and block the page (readable auction dialog with one set of bid controls), reduced notifications to the latest event over the board centre, moved the trade form into an on-demand dialog, showed computer controls only when a computer plays and named the current player next to the colour dot. Stages 53–57 added a header Settings menu (keep screen awake, restart), sized the board to fit a desktop screen without a zoom bar, turned the board centre into a game table with dice in every phase, gave the phone action bar one primary action and the dice once, and kept panel tab labels on one line.

### K – Playtesting improvements (after Stage 60)

Delivered directly as pull requests, without stage issues.

| Improvement | Delivered in |
|---|---|
| Dice shown at once, dialogs and notices on every tab | #176, #182 |
| Everyone's cash on the Game tab, newest log entries first, owner initials on the board | #177, #178, #181 |
| Reliable saving, also when leaving the app, and updates that a failed save cannot block | #179, #180 |
| Different card order in every game | #183 |
| New game screen remembers the last setup | #184 |
| Purchase dialog explains passing and shows the cash left | #185 |
| Net worth of every player | #186 |
| Next player stays in Jail after a bankruptcy | #187 |
| Optional game length in rounds | #188 |
| Game statistics on the game over screen | #189 |

### L – A comfortable phone game (after Stage 60)

Found by playing whole games on phone-sized screens (390×664 and 360×640, a phone browser with its address bar). Delivered directly as pull requests, without stage issues.

| Improvement | Delivered in |
|---|---|
| A whole turn fits on one screen; zoom controls only while zoomed in | #191 |
| Board centre shows the turn, dice, everyone's cash and the latest event | #192 |
| Decisions rise from the bottom and keep the board in view; rents shown before buying | #193 |
| Short, readable list of properties with only the available actions | #194 |
| Auctions on one screen with one-tap raises | #195 |
| Whole spaces open their details, with the neighbouring properties one tap away | #196 |
| Trade form with both sides next to each other | #197 |
| New game screen fits on one screen | #198 |
| Calm computer turns; computer-only auctions settled at once | #199 |
| Device hand-over only with two or more people; readable game over screen | #200 |
| Optional automatic end of turn | #201 |
| One home for phone styles (`src/phone.css`) | #202 |
| Full-height board for phones in landscape | #203 |

### M – A phone game that looks like a board game (after Stage 60)

Phones showed a small board without names above a form. The board now fills the screen and looks and moves like the one on a table.

| Improvement | Delivered in |
|---|---|
| One fixed game screen: players' cards, board, next action, navigation | #205 |
| Tall board with a name on every space | #206 |
| Owners, houses and mortgages readable on the board | #207 |
| Playing pieces that hop from space to space | #208 |
| Dice to tap and a card of the current space on the table | #209 |
| Every payment shown: who pays whom and how much | #210 |
| Title deeds, colour groups and drawn cards | #211 |
| Players, properties, log and trades drawn like the board | #212 |
| Start, saved game and game over screens | #213 |
| Wide board for a phone on its side | #214 |
| App icon, install pictures and safe screen edges | #215 |
| Closed notices stay closed after a bankruptcy | #217 |
| Card piles on the table and dice with pips from the start | #218 |
| A ribbon announces whose turn it is | #219 |
| Purchases and new houses move on the board | #220 |
| Bidders side by side; Jail tries shown as dice | #222 |
| Cash of a trade set by tapping | #223 |
| Vibration for dice, payments and a new turn | #224 |
| Auctions fit a phone on its side; trade offers show deeds | #225 |
| An available update waits in one low row | #226 |
| Players' cards always show the whole cash | #228 |
| Crowded and mortgaged spaces stay readable | #229 |
| Deeds with houses in the Players tab | #230 |
| A fuller table with nothing cut on it | #231 |
| Small flaws found by random play | #232 |
| Large text fits the phone game | #233 |
| The table tells what the others did since your last turn | #235, #237 |
| Coloured drawings on corners and special spaces | #236 |
| The update notice leaves the game free | #238 |
| Trade offers follow the rules while they are put together | #239 |
| The phone layout works in Safari | #240 |
| A long owner's name stays inside the space card | #241 |
| Build and mortgage from the details of a space | #243 |
| A saved game stays until a new one starts | #244 |
| Android's back gesture closes what is open and not the app | #246 |
| Unfolded phones and small tablets get the phone layout | #247 |
| Whole amounts and names on phones 280 to 360 px wide | #248 |
| Payments stay below the dice on low screens | #249 |
| The phone layout on unfolded phones and small tablets on their side | #251 |
| A long name no longer squeezes the space card | #252 |
| Computers have short names: Ada, Leo, Mia and Tom | #253 |
| A more compact new game form with computers | #254 |
| The board beside its controls on every tablet on its side | #256 |
| Propose a trade from the details of a space | #257 |
| Restart and bankruptcy questions answered in every phone layout | #258 |
| Double taps, the automatic end of a turn and a half-filled form | #259 |
| A second quick tap no longer rolls while the piece moves | #261 |
| A card is read before the piece moves on | #262 |
| The piece goes to Jail in one leap, not round the board | #264 |
| Debts to the bank and the printed price in plain words | #265 |
| Cards name the space that is on the board of the edition | #266 |
| Larger browser text fits on the table and in auctions | #268 |
| The whole game waits while a card is read | #269 |
| START on the cards of boards that say START, computers keep their names | #270 |
| An old window no longer overwrites a newer game | #271 |
| Long street names in readable letters on phones | #273 |
| Dark panels on phones with a dark system setting | #274 |
| The Jail sheet, focus lines and the error screen in the dark | #276 |
| “How to play” inside the game | #277 |
| A notice when the game is not being saved | #278 |
| A game survives an unreadable log entry | #279 |
| The error screen in the language of the game | #280 |
| The bar of a computer's turn on a phone on its side | #281 |
| The auction with enlarged browser text on phones | #283 |
| The purchase and the sideways auction with enlarged text | #284 |
| Trades, the Jail sheet and space details with enlarged text | #285 |
| Follow-ups about failed saves, unreadable logs and narrow screens | #286 |
| The focus follows the next step of a turn on phones | #287 |
| Long games stay quick: the log opens in steps | #288 |
| The focus and the help work in Safari before 17.4 | #289 |
| The game in forced colours (high contrast) | #290 |
| A sign of life while the game is loading | #291 |
| Follow-ups about the focus, the long log and forced colours | #292 |
| The name being typed stays above the keyboard | #293 |
| Amounts being typed stay above the keyboard sideways | #294 |
| The action bar and the tabs with enlarged text | #295 |
| Final standings and statistics laid out for phones | #296 |
| The games finished on this device | #297 |
| The net worth of every round after a game | #298 |
| A game moved to another device in a file | #299 |
| Documentation of the chart, the finished games and game files | #300 |
| Follow-ups about the end of the game and game files | #301 |
| Computers trade with each other, so their games end | #302 |
| The highest roll decides who starts | #303 |
| A trade says who gets a whole colour | #304 |
| The trade form says what a computer thinks of the offer | #305 |
| Follow-ups about computer trades | #306 |
| News when somebody owns a whole colour | #307 |
| The table on the board with enlarged text | #308 |
| Building on a whole colour with one tap | #309 |
| Properties and the log with enlarged text | #310 |
| Sharing the result of a game | #311 |
| The end of a game opens at the winner on a computer | #312 |
| Every player chooses a playing piece | #313 |
| Follow-ups of a review of trades and news | #314 |
| Whole amounts on the player cards and in the news | #315 |
| The log of one player | #316 |
| Whole names in the group list and amounts that never break | #317 |
| Text, dice and pieces that grow with a tablet | #318 |
| One layout for phones, tablets and computers | #319 |
| Fair swaps with a computer, whole amounts with enlarged text and other review findings | #320 |
| The old computer layout removed from the code, styles and tests | #321 |
| The latest events beside the board on a wide screen | #322 |
| The end of a game, the deeds and the help on a wide screen | #323 |
| Optional house rules: Free Parking pot, double pay on GO, no auctions | #324 |
| The browser tests run once in six parts for every pull request | #325 |
| A shorter game: spaces from the start and an end at the first bankruptcy | #326 |
| What is still owed after a partial payment, in words | #327 |
| A board with the player's own names | #328 |
| Hard computers build boldly and win more | #329 |
| What a repair or birthday card costs or brings in all | #330 |
| Several unfinished games on one device | #331 |
| Computers at Instant speed without React errors | #332 |
| A player changed during the game: a computer takes over, or a person | #333 |
| The sum a computer would take in a trade, set with one tap | #334 |
| Hints for beginners: what a hard computer would do, and why | #335 |
| Asking a computer for more in a trade it proposes | #336 |
| Follow-ups of a review of player changes, prices and hints | #337 |
| Safari: larger lists, the focus after a form, and its engine in the checks of every pull request | #338 |
| Taking back the last purchase, building, sale or mortgage | #339 |
| The game panel in one file per sheet and tab | #340 |
| Mortgages and sold buildings that pay for a purchase or bail | #341 |
| Follow-ups of a review of undo, player changes and the log | #342 |
| All buildings of a colour sold at once, also when the bank has no houses | #343 |
| The properties of the person, not of the computer that plays | #344 |
| Hard computers mortgage to complete a colour, and a hint to do the same | #345 |
| Follow-ups of a review of raising money, and the new moves in the help | #346 |
| A counter-offer as the third answer to a trade | #347 |
| A head start in cash for chosen players | #348 |
| Computers keep their word in a counter-offer, and mortgage enough for a bid | #349 |
| A debt says what is missing, and raises it with one tap | #350 |
| The same proposal for a purchase or bail | #351 |
| The game bids for you up to a limit in an auction with computers | #352 |
| Hints for trades: what to propose and what to answer | #353 |
| Double taps in the new sheets, leaner proposals and the interest after a bank auction | #354 |
| A double tap never takes the move of the next player | #355 |
| The result at once when only computers are left | #356 |
| A game finished at any time, by net worth | #357 |
| The next turn after a bankruptcy during bank auctions, the result behind an open question | #358 |
| A game for an agreed time | #359 |
| Finishing after the round that is being played | #360 |
| Highlights of a finished game | #361 |
| House rules: a first lap without buying, no rent for a player in Jail | #362 |
| Follow-ups of a review of the time limit and the highlights | #363 |
| The rent a space has earned so far, in its details | #364 |
| The whole card of a space on a low table | #365 |
| Follow-ups of a review of the house rules and the end by time | #366 |
| Patterns on the colours of the streets for colour-blind players | #367 |
| The chart and the highlights of every finished game | #368 |
| The end by time after a bankruptcy, and computers that leave Jail for one more round of rents | #369 |
| Games with five and six players | #370 |
| What each of five others did since your turn, and whole words on the main button | #371 |
| A Spanish board | #372 |
| A player's own board sent as a link | #373 |
| Fast computers whose pieces hurry too, and five trade partners at a glance | #374 |
| The owner and the rent on the card of the space, also with enlarged text | #375 |
| The order of the players, and anybody can leave the new game form | #376 |
| The whole name on the ribbon that says whose turn it is | #377 |
| Words on green buttons stay readable under the mouse, and whole names of trade partners and neighbours | #378 |
| Who can land on a space with the next roll, and how likely it is | #379 |
| A warning before a purchase when the next roll may cost more than the cash left | #380 |
| Wins out of the games played, for every player | #381 |
| Pieces that leave the names of the spaces in view, and whole names of the players | #382 |
| Houses that can be counted on all four sides, and owners that no longer look like a colour group | #383 |
| Dice that look like the real ones, and pieces with a rim, light and shadow | #384 |
| A middle of the board with a dice tray, a small town and news on paper of its own | #386 |
| Players, properties and the log with what matters first, and lighter settings | #388 |
| Letters on the board that can be read on a phone, upright and on its side | #389 |
| With a mouse, the turn is ended where the dice are rolled, in the middle of the board | #390 |
| With a mouse, a purchase opens in the middle of the board, beside the dice | #391 |

## Definition of done (version 1.0)

- [x] A new game can be started with 2–4 players and played through to a declared winner.
- [x] Movement, GO salary, doubles, Jail, Chance and Community Chest, and every special space follow the rules.
- [x] Buying, rent, mortgages, houses and hotels, repair cards, auctions and trading work.
- [x] Unaffordable payments are resolved by raising funds or bankruptcy without corrupting game state.
- [x] A game survives a page reload.
- [x] The main screens work on mobile and desktop and are keyboard accessible.
- [x] Unit tests, end-to-end tests, accessibility checks and the production build pass in GitHub Actions.
- [ ] Installation, offline play, resume and updates are checked on a physical Android phone and iPhone ([`docs/device-checks.md`](docs/device-checks.md)).

## Out of scope

- Online multiplayer and matchmaking.
- Accounts and cloud saves; a game moves to another device as a file.
- Sound.
- Further languages and ready-made board editions; players can name the spaces of their own board.

## Delivery principles

1. Keep game rules in the domain layer as pure, deterministic state transitions; inject dice and deck order.
2. One stage = one GitHub Issue = one focused pull request with observable acceptance criteria.
3. Reuse the shared movement, landing, payment and turn logic instead of duplicating rule handling.
4. Add tests with each feature; do not postpone testing to the final stages.
5. After each merged pull request, update the stage's row in this roadmap. Keep entries short: test counts, CI run links and verification notes go in the pull request description.
6. Treat this roadmap as a plan, not a guarantee: change scope and order when the repository state or implementation findings require it.
