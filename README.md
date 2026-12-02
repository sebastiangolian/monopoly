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
- **PWA support depends on the browser and device.** Installation and offline availability are provided where supported; browser-specific installation behaviour may vary.

## Development

```sh
npm install
npm run dev      # start the dev server
npm test         # run unit and component tests
npm run build    # type-check and build for production (output in dist/)
npm run preview  # preview the production build locally
```

## Deployment

Every push to `main` triggers `.github/workflows/deploy.yml`, which builds the app and publishes it to GitHub Pages.
The repository must have Pages enabled with **Source: GitHub Actions** (Settings → Pages). If the deploy job fails with `Failed to create deployment (status: 404)`, Pages is not enabled yet:

```sh
gh api -X POST repos/<owner>/monopoly/pages -f build_type=workflow
```

The app is served at [https://sebastiangolian.github.io/monopoly/](https://sebastiangolian.github.io/monopoly/).

## Versioning

The application version has one source of truth: the `version` field in `package.json`. Do not edit that field or the corresponding `package-lock.json` metadata manually.

When a pull request is merged into `main`, the deployment workflow reads its title as a [Conventional Commit](https://www.conventionalcommits.org/) message and automatically increments the version before building and deploying. Use a squash merge so the pull request title becomes the single commit message used for versioning. The workflow first checks whether that PR has already been versioned (so rerunning a deployment cannot bump it twice), applies the bump, and runs `npm test`. It then commits the updated `package.json` and `package-lock.json` to `main` and builds the production app from that exact commit, injecting its short SHA and the matching package version. GitHub Pages deploys that build in the same workflow. If tests fail, no version commit is made; if the build or deployment needs a retry after the version commit, the PR marker prevents another increment. No local Git hook or manual version bump is required.

The increment level is determined by the pull request title:

- `feat!:` (including scoped forms such as `feat(ui)!`) or a `BREAKING CHANGE:` footer → **major** version.
- `feat:` (including scoped forms such as `feat(game):`) → **minor** version.
- Every other type, including `fix:`, `docs:`, `chore:`, `refactor:` and `test:` → **patch** version.

The current version is displayed beside the Monopoly title on both setup and gameplay screens. Hover over it to see the short commit SHA used for the build. New saved games also record the application version that created them; older saves without this metadata remain supported.

## PWA

`vite-plugin-pwa` generates the web manifest and the service worker during `npm run build`. The app can be installed and supports offline use after its assets have been cached by a successful visit.
