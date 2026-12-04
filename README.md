# Monopoly

A classic-rules, local multiplayer Monopoly game for 2–4 players sharing one device. Built with React, TypeScript and Vite.

**Live game:** [https://sebastiangolian.github.io/monopoly/](https://sebastiangolian.github.io/monopoly/)

**Project roadmap:** [ROADMAP.md](./ROADMAP.md)

## How to play

### Start a game

1. Open the [live game](https://sebastiangolian.github.io/monopoly/).
2. Choose 2, 3 or 4 players and enter a name for each player.
3. Select **Start game**. Each player starts on GO with $1,500.
4. Share the device and pass it to the player whose turn is shown.

### Take a turn

1. Select **Roll** and move clockwise by the total of the two dice. Passing or landing on GO pays $200.
2. Follow the instruction for the space:
   - Buy an unowned property, railroad or utility, or pass. A passed or unaffordable purchase goes to auction.
   - Pay rent to the owner, or pay the listed tax.
   - Draw and resolve a Chance or Community Chest card.
   - Follow the Jail instructions when sent there.
3. Use **Manage properties** to build or sell houses and hotels, mortgage or unmortgage assets, and review ownership and rent details.
4. Use **Trade** to offer another player cash, properties or Get Out of Jail Free cards. The other player must accept the offer.
5. When all actions are resolved, select **End turn**. Rolling doubles grants another roll, except when doubles are used to leave Jail.

If you cannot pay a required amount, the game pauses on the debt screen. Raise funds by selling buildings or mortgaging eligible properties, then settle the debt. If you cannot pay, declare bankruptcy. The game ends when only one player remains solvent.

### Jail

When sent to Jail, you can pay the $50 bail, use a Get Out of Jail Free card, or try to roll doubles (up to three attempts). A successful doubles roll releases you and moves you. After three failed attempts, the $50 bail is due before moving by the third roll.

### Save and resume

The game saves automatically in this browser. Reloading the page resumes the saved game, including an in-progress turn, debt, auction or trade. The save is local to the browser and device; it is not synced between devices. Use **Restart** only when you want to discard the current game and return to setup.

## Rules supported in version 1.0

The game implements the classic 40-space US Monopoly board and these rules:

- **Players and turns:** 2–4 local hot-seat players, two six-sided dice, clockwise movement, $200 GO salary, extra turns for doubles and Jail after three consecutive doubles.
- **Board spaces:** GO, Jail / Just Visiting, Go To Jail, Free Parking, Income Tax ($200), Luxury Tax ($100), all 22 streets, four railroads, two utilities, Chance and Community Chest.
- **Buying and rent:** purchase streets, railroads and utilities; complete colour groups; classic rent schedules for undeveloped streets, one to four houses and hotels; railroad and utility rent based on ownership; no rent on mortgaged properties.
- **Buildings:** even building within a complete, unmortgaged colour group; four houses per street before a hotel; finite bank supplies of 32 houses and 12 hotels; selling buildings back to the bank under the even-building rules.
- **Mortgages:** mortgage eligible properties for half their purchase price; unmortgage for the mortgage value plus 10% interest. Mortgage interest is rounded up per property. Building and mortgage restrictions apply to the whole colour group.
- **Auctions:** auction a property when its landing player declines or cannot afford to buy it; auction properties returned to the bank after bankruptcy.
- **Cards and Jail:** Chance and Community Chest cards, including movement, payments, repairs, collecting from or paying other players, Jail and Get Out of Jail Free; Jail bail and doubles attempts.
- **Payments and bankruptcy:** rent and other mandatory payments, partial payments and debt resolution; raise funds by selling buildings and mortgaging properties; bankruptcy to the bank or another player, transfer of assets and elimination.
- **Trading and finish:** player-to-player trades of cash, properties and Get Out of Jail Free cards; winner and final standings when all but one player are bankrupt.
- **Persistence:** automatic local save and resume after reload, with validation and recovery for invalid or unsupported saves.

## Version 1.0 scope and limitations

- **One device, local multiplayer only.** Players take turns on the same screen. There is no online multiplayer, matchmaking, accounts or computer-controlled opponent.
- **One classic US board and English interface.** Alternate boards, editions, currencies and translations are not included.
- **No optional house rules.** Free Parking does not collect a jackpot; there is no Speed Die or other optional variant.
- **Income Tax is a fixed $200 payment.** The alternative percentage-based tax rule found in some editions is not offered.
- **Saves stay in the current browser.** They are not cloud-backed up or shared across devices; clearing browser storage can remove a save.
- **PWA support depends on the browser and device.** Where supported, install the app using the browser's native installation option (for example, Chrome's install control or menu). The app does not display its own install banner or button. Offline availability is provided after the app's assets have been cached by a successful visit; installation and offline support vary by browser and device.

## Development

```sh
npm install
npm run dev      # start the dev server
npm test         # run unit and component tests
npm run build    # type-check and build for production (output in dist/)
npm run preview  # preview the production build locally
```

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

`vite-plugin-pwa` generates the web manifest and the service worker during `npm run build`. The manifest includes app identity, icons, screenshots and shortcuts. Where supported, browsers expose their native installation UI; the app intentionally has no custom install banner or install button. The app supports offline use after its assets have been cached by a successful visit. New service-worker versions activate automatically; the app checks for updates at startup, when a hidden tab becomes visible, and every 30 minutes. Update checks bypass the HTTP cache, and the app preserves the autosaved game when it reloads.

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
