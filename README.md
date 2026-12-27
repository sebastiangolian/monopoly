# Monopoly

A classic-rules Monopoly game for 2–6 players on one device: people taking turns, computer players, or both. Available in English, Polish and Spanish. Built with React, TypeScript and Vite.

**Live game:** [https://sebastiangolian.github.io/monopoly/](https://sebastiangolian.github.io/monopoly/)

**Project roadmap:** [ROADMAP.md](./ROADMAP.md)

## How to play

### Start a game

1. Open the [live game](https://sebastiangolian.github.io/monopoly/).
2. Choose the board edition: USA, Europe, Poland or Spain, or **Your own** to name the streets, railroads and utilities yourself. The money and the cards then come from one of the four editions. **Send the board** hands it to another device as a link; the names are in the link itself and go to no server.
3. Add 2–6 players. Set each one to **Human** or **Computer** (easy, normal or hard); at least one must be human. Tap the piece next to a name to choose another one. From three players on, **Order and removal** moves them into the order in which you sit, or takes anybody out.
4. Choose the game length: no limit, 10, 20 or 30 rounds, or 30 to 120 minutes.
5. Select **Start game**. Each player starts on GO with $1,500 (or the same amount in the edition's currency). The game rolls the dice for everyone, and the highest roll starts.
6. Share the device and pass it to the player whose turn is shown. Computer players act on their own; you can change their speed, pause them or skip to your turn. When every person is bankrupt, **Show the result** plays the rest of the game at once. **Finish the game** in Settings ends a game at any time: debts are paid, and the highest net worth wins. They trade with each other and make you offers when both sides gain.

**House rules**, below the length of the game, adds a Free Parking pot, double pay on GO, a game without auctions, a first lap without buying or no rent for a player in Jail. Two more make the game shorter: four random spaces for everyone from the start, and an end at the first bankruptcy. In games between computers they cut the usual length from about 85 to 55 rounds with three players and from 75 to 30 with four. They apply to the whole game, and **How to play** lists them during it.

The new game screen remembers the players, edition, length and house rules of the last game started on the device.

**How to play**, on this screen and in Settings during a game, explains a turn, the board and trades in a few sentences.

### Take a turn

1. Select **Roll** and move clockwise by the total of the two dice. Passing or landing on GO pays $200.
2. Follow the instruction for the space:
   - Buy an unowned property, railroad or utility, or pass. A passed or unaffordable purchase goes to auction, where every player can bid, including the one who passed. The sheet warns when the cash left after buying may not cover your next roll.
   - Pay rent to the owner, or pay the listed tax.
   - Draw and resolve a Chance or Community Chest card.
   - Follow the Jail instructions when sent there.
3. Use **Manage properties** to build or sell houses and hotels (the button beside a colour puts one building on each of its streets), mortgage or unmortgage assets, and review ownership and rent details. The curved arrow beside the next action takes back what you have just bought, built, sold or mortgaged, step by step, until the game goes on.
4. Use **Trade** to offer another player cash, properties or Get Out of Jail Free cards. The other player must accept the offer.
5. When all actions are resolved, select **End turn**. Rolling doubles grants another roll, except when doubles are used to leave Jail.

If you cannot pay a required amount, the game pauses on the debt screen. It says how much is missing and proposes what to mortgage and sell; one tap does it, and it can be taken back until you pay. You can also choose yourself in Properties. If you cannot pay, declare bankruptcy. You can raise money in the same way when you land on a space you cannot quite afford, or for bail: **Raise the money** in the purchase or Jail sheet.

**End turns automatically** in Settings ends a turn two seconds after its last move; touch the screen to keep the turn, for example to build or trade.

**Patterns on colours** in Settings, off by default, gives the streets of every colour a pattern of their own on the board, in lists and in trades, for players who cannot tell red, brown and green apart.

**Hints** in Settings, off by default, helps beginners: one line says what a hard computer would do in your place, and why, when you buy, bid, may build, sit in Jail or answer a trade. A trade worth proposing opens as a form that is already filled in.

### Play on a phone

A whole turn fits on one screen that never scrolls. The cards at the top show every player's piece and cash, with the current player lit up. The board fills the middle: every space shows its name, its owner's tag and its houses, and a whole colour in one hand lights up. The button at the bottom is always the next action.

- Tap the dice, or **Roll dice**, to roll. The piece hops to its space, and every payment shows who pays whom.
- With a dark system setting the panels and sheets are dark as well; the board and the cards stay light like paper.
- When a card sends your piece on, the piece waits on the card space until you have read it and tapped **Continue**.
- When your turn starts, the table shows in one line for each player what the others did since your last turn; a colour that somebody now owns whole comes first.
- Purchases, auctions, Jail, debts and trade offers open from the bottom and leave part of the board in view. In an auction, raise the offer by 10, 50 or 100 with one tap; against computers alone, give a limit and the game bids for you up to it.
- **Players**, **Properties** and **Log** open over the board; the next action stays below them. Players shows everything a person owns as small deeds with their houses.
- In a trade, tap the deeds to choose them and set the cash with − and +. Streets of a colour group with buildings are locked, because the rules do not let them change hands. The hand-over screen shows whose turn it is to look at the offer. A line under the deeds says who would own a whole colour after the trade. With a computer, the form also says whether it likes the offer or wants more, and one tap sets the sum it would take. When a computer makes the offer, you can ask for more once: it agrees, or names its last word.
- An offer can be accepted, rejected or answered with a counter-offer: the same form opens with the two sides turned around. The other player, or the computer, decides then, and the turn goes on where it was.
- Tap one of your own spaces to build, mortgage or pay a mortgage back right there; tap another player's space to propose a trade for it.
- Tap any space to see its price, owner and rents, and whose next roll can end there with what chance; swipe sideways or use the buttons to move to the next property.
- Pinch or double-tap the board to zoom in.
- On Android, the back gesture closes what you opened: a tab, a space, a trade or the settings. It never answers a decision.
- Tablets and computers use the same layout with a larger board and larger text. Where there is room under the players, the latest purchases, payments, cards and trades are listed.
- On its side, the phone shows a wide board with the players beside it. Decisions open from the right.
- Phones that can vibrate tick for the dice, payments and a new turn. **Vibrate** in Settings switches this off.

### Win

The game ends when only one player remains solvent. With a round limit it also ends after the last round, and the highest net worth wins. With a time limit the round in which the time runs out is the last one; pauses, time in the background and more than five minutes for a single turn do not count. Net worth is cash, plus the price of owned spaces (the mortgage value while mortgaged), plus the building cost of houses and hotels. Ties go to the player with more cash. The Players tab shows everyone's net worth during the game, and the game over screen shows the final standings and game statistics.

A chart shows how everyone's net worth changed from round to round; move the slider to see the amounts of one round. **Share the result** hands it to another app as a short message. **Games** on the new game screen lists the last 30 games finished on this device and how many of their games each player won.

### Jail

When sent to Jail, you can pay the $50 bail, use a Get Out of Jail Free card, or try to roll doubles (up to three attempts). A successful doubles roll releases you and moves you. After three failed attempts, the $50 bail is due before moving by the third roll.

### Save and resume

The game saves automatically in this browser after every action and when you leave the app. Reloading the page resumes the saved game, including an in-progress turn, debt, auction or trade. The save is local to the browser and device; it is not synced between devices. **New game** in Settings asks whether to keep the current game for later or to delete it. When the app and a browser tab are both open, they show the same game: a window you return to goes on with the latest state. Computer players wait while the app is in the background.

Several games can wait at the same time, for example one against computers and one with the family. Starting or opening another game puts the saved one among the **Unfinished games**, up to five of them; before a sixth takes the place of the oldest, the game asks. They are listed below the saved game and under **Games** on the new game screen.

To go on with a game on another device, choose **Save the game to a file** in Settings. A phone offers to send the file straight to another one. There, open it with **New game → Games → Open a game from a file**. The file is a copy: both devices can go on from the same moment.

### Change a player during a game

When somebody has to go, open **Players** and choose **Change player**: a computer goes on with the same money, spaces and turn. The same form gives a computer's seat to a person, changes a name or the level of a computer. At least one player stays human.

## Supported rules

The game implements the classic 40-space board and these rules. Amounts are for the USA edition:

- **Players and turns:** 2–6 human or computer players on one device, two six-sided dice, clockwise movement, $200 GO salary, extra turns for doubles and Jail after three consecutive doubles.
- **Board spaces:** GO, Jail / Just Visiting, Go To Jail, Free Parking, Income Tax ($200), Luxury Tax ($100), all 22 streets, four railroads, two utilities, Chance and Community Chest.
- **Buying and rent:** purchase streets, railroads and utilities; complete colour groups; classic rent schedules for undeveloped streets, one to four houses and hotels; railroad and utility rent based on ownership; no rent on mortgaged properties.
- **Buildings:** even building within a complete, unmortgaged colour group; four houses per street before a hotel; finite bank supplies of 32 houses and 12 hotels; selling buildings back to the bank under the even-building rules, or all buildings of a colour at once, for which the bank needs no spare houses.
- **Mortgages:** mortgage eligible properties for half their purchase price; unmortgage for the mortgage value plus 10% interest. Mortgage interest is rounded up per property. Building and mortgage restrictions apply to the whole colour group.
- **Auctions:** auction a property when its landing player declines, or can neither pay for it nor raise the money with mortgages and sold buildings; auction properties returned to the bank after bankruptcy.
- **Cards and Jail:** Chance and Community Chest cards, including movement, payments, repairs, collecting from or paying other players, Jail and Get Out of Jail Free; Jail bail and doubles attempts.
- **Payments and bankruptcy:** rent and other mandatory payments, partial payments and debt resolution; raise funds by selling buildings and mortgaging properties; bankruptcy to the bank or another player, transfer of assets and elimination.
- **House rules (optional):** a Free Parking pot that collects taxes, bail and other payments to the bank; double pay for a roll that ends exactly on GO; no auctions, so a space nobody buys stays with the bank; four random spaces for everyone from the start; an end at the first bankruptcy, when the highest net worth wins. Chosen players can get a head start of $500, for example a child who plays with adults.
- **Trading and finish:** player-to-player trades of cash, properties and Get Out of Jail Free cards; winner and final standings when all but one player are bankrupt, or by net worth after an optional limit of rounds or time.
- **Persistence:** automatic local save and resume after reload, with validation and recovery for invalid or unsupported saves; a game can be moved to another device in a file.

## Scope and limitations

- **One device only.** Players take turns on the same screen. There is no online multiplayer, matchmaking or accounts.
- **Three printed editions and one board of your own.** USA, Europe and Poland boards; on your own board only the names change. One such board is kept on the device; a saved game or a game file carries its names with it. Three languages: English, Polish and Spanish interface. Space names belong to the edition and are not translated.
- **Seven optional house rules**, all off by default, and the limit of rounds or time. There is no Speed Die or other variant.
- **Income Tax is a fixed $200 payment.** The alternative percentage-based tax rule found in some editions is not offered.
- **Saves stay in the current browser.** They are not cloud-backed up or synced between devices; clearing browser storage can remove a save and the list of finished games. A file made with **Save the game to a file** is the only copy outside the browser. When the browser cannot store the game, for example because the device is full, a notice says so during the game.
- **PWA support depends on the browser and device.** Where supported, install the app using the browser's native installation option (for example, Chrome's install control or menu). The app does not display its own install banner or button. Offline availability is provided after the app's assets have been cached by a successful visit; installation and offline support vary by browser and device.

## Development

```sh
npm install
npm run dev      # start the dev server
npm test         # run unit and component tests
npm run build    # type-check and build for production (output in dist/)
npm run preview  # preview the production build locally
```

The `Screens on an emulated Google Pixel` workflow runs the game in the real Chrome of an Android emulator with the screen of a Pixel 7, for every pull request that changes `src/`, or by hand from the Actions tab. Its artifact `pixel-screens` holds pictures of the whole screen (light, dark and with larger system text) and `report.json` with the size of the window, the fonts used and every text that is cut or covered. Nothing Android is needed on your computer; the script is `scripts/pixel-shots.mjs`.

## Versioning

The `version` field in `package.json` is the single source of truth for the application version. Do not edit the version in `package.json` or `package-lock.json` by hand. The Vite build injects this version into the app; the shared header displays it, and each saved game records the application version that wrote the save.

Versions are bumped automatically after a pull request targeting `main` is merged. The `Bump application version` GitHub Actions workflow reads the pull request title and body and updates both package manifests in a dedicated commit on `main`. It applies Conventional Commits rules:

- `feat:` (including scoped forms such as `feat(ui):`) bumps the minor version.
- `feat!:` (including scoped forms such as `feat(api)!:`) or a `BREAKING CHANGE:` / `BREAKING-CHANGE:` footer in the pull request body bumps the major version.
- All other commit types, including `fix:`, `docs:`, `chore:`, `test:` and `refactor:`, bump the patch version.

The pull request title is therefore expected to follow Conventional Commits; put breaking-change details in its description when applicable. The bump runs only for merged pull requests, not closed unmerged pull requests. This repository uses feature branches and parallel pull requests, so versioning is deliberately performed once on `main` after merge rather than by a per-commit `post-commit` hook. This avoids repeated version changes within a PR and conflicts between concurrent branches. The workflow retries if `main` advances while it is publishing the version commit.

## Deployment

Every push to `main` triggers `.github/workflows/deploy.yml`, which builds the app and publishes it to GitHub Pages.
The repository must have Pages enabled with **Source: GitHub Actions** (Settings → Pages). If the deploy job fails with `Failed to create deployment (status: 404)`, Pages is not enabled yet:

```sh
gh api -X POST repos/<owner>/monopoly/pages -f build_type=workflow
```

The app is served at [https://sebastiangolian.github.io/monopoly/](https://sebastiangolian.github.io/monopoly/).

## PWA

`vite-plugin-pwa` generates the web manifest and the service worker during `npm run build`. The manifest includes app identity, icons, screenshots and shortcuts. Where supported, browsers expose their native installation UI; the app intentionally has no custom install banner or install button. The app supports offline use after its assets have been cached by a successful visit. The install pictures are not part of the offline copy. New service-worker versions activate automatically; the app checks for updates at startup, when a hidden tab becomes visible, and every 30 minutes. Update checks bypass the HTTP cache, and the app preserves the autosaved game when it reloads.

The icons are drawn in `public/icon.svg` and `public/icon-maskable.svg`. After changing them, run `node scripts/pwa-icons.mjs` to render the PNG files. To retake the install pictures, start `npm run dev -- --mode e2e` and run `node scripts/pwa-screenshots.mjs`. Both scripts need `@playwright/test`.

### Recovering from a stuck or broken service worker

If a deployed service worker repeatedly serves a broken application and normal deployments cannot recover it, temporarily publish a self-unregistering worker at the **same service-worker script URL and scope** (for this GitHub Pages app, `/monopoly/sw.js`). The browser checks the worker script independently of the page cache, so replacing that script lets the recovery worker install even when the cached application is unusable.

For an emergency recovery release, replace the generated `dist/sw.js` **after the build** with a minimal worker like this, then deploy that file at `/monopoly/sw.js`:

```js
self.addEventListener('install', () => self.skipWaiting())

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    await self.registration.unregister()
    const clients = await self.clients.matchAll({ type: 'window' })
    await Promise.all(clients.map((client) => client.navigate(client.url)))
  })())
})
```

The recovery worker takes control, unregisters its own registration and navigates open app tabs so they load the currently deployed page without the broken worker. It intentionally does not precache application assets. After the recovery deployment has reached clients, remove the temporary replacement and deploy a normal production build to restore PWA functionality. Verify the app reloads and the old registration is gone in the browser's Application → Service Workers panel. This is an emergency procedure; it does not restore local data that the browser or a broken application has already deleted.
