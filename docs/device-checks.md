# Stage 33 — physical-device verification

This document is the repeatable manual test record for the installed PWA on real
Android/Chrome and iPhone/Safari devices. Complete it against a deployed release,
not a Vite development server or a Playwright device emulation.

## Test record

Create one record per physical device and release. Do not mark a scenario as
passed based only on a desktop browser, emulation, source inspection, or CI.

| Field | Android | iPhone |
|---|---|---|
| Device / model | _fill in_ | _fill in_ |
| OS version | _fill in_ | _fill in_ |
| Browser and version | Chrome _fill in_ | Safari _fill in_ |
| App URL / deployment | _fill in_ | _fill in_ |
| App version / commit | _fill in_ | _fill in_ |
| Test date (local) | _YYYY-MM-DD_ | _YYYY-MM-DD_ |
| Tester | _fill in_ | _fill in_ |
| Result | NOT RUN | NOT RUN |
| Evidence / issue links | _fill in_ | _fill in_ |

**Result vocabulary:** `NOT RUN`, `PASS`, `FAIL`, `BLOCKED`. A blocked test
must include the reason. Record failures with reproduction steps, expected and
actual results, screenshots/video where practical, and a GitHub issue link.

## Common preparation

Repeat these steps for each device and each release under test.

- [ ] Use a physical device and a supported, up-to-date browser.
- [ ] Record the device, OS, browser version, app version/commit, deployment URL,
      date and tester in the table above.
- [ ] Open the production deployment over HTTPS. Confirm the URL is in the
      expected application scope (currently `/monopoly/` on GitHub Pages).
- [ ] Confirm the page loads without browser-console errors visible through
      available remote debugging tools.
- [ ] Start online and leave the app open long enough for the Service Worker to
      install and activate. Confirm a controller is present where browser tools
      expose this information; otherwise record that it could not be inspected.
- [ ] Do not clear browser data, uninstall the app, or reset storage between
      offline, relaunch, and resume checks. Those actions destroy the state being
      tested.
- [ ] Use a fresh game with two players named `Player One` and `Player Two`.
      Keep the same game for the save/offline/relaunch scenarios unless a step
      explicitly asks for a new game.

## Android — Chrome

### A. Install and launch

- [ ] Open the deployed app in Chrome while online.
- [ ] Verify the app title, board identity, and page layout are correct.
- [ ] Verify Chrome offers installation (install icon/menu item or the app's
      install prompt, depending on Chrome's current install heuristics).
- [ ] Install the app using Chrome's own install flow.
- [ ] Verify an app icon/entry is created in the launcher.
- [ ] Launch it from the launcher, not from the original browser tab.
- [ ] Verify it opens in standalone display mode without normal browser chrome.
- [ ] Verify the install prompt is no longer shown in standalone mode.
- [ ] Close and relaunch from the launcher once; verify the app still opens.

**Pass condition:** install succeeds, launcher entry opens the expected app in
standalone mode, and no repeated install prompt is shown.

### B. Complete a full turn

- [ ] Start a new game with Player One and Player Two.
- [ ] Verify the selected board edition and player names before starting.
- [ ] Roll for Player One and complete the resulting action.
- [ ] If a property purchase prompt appears, buy the property; otherwise complete
      the auction or other offered action without leaving a blocking dialog open.
- [ ] Complete any resulting payment, debt, card or jail decision required to
      finish the action.
- [ ] End Player One's turn.
- [ ] Verify Player Two becomes the active player and can roll.
- [ ] Roll for Player Two and complete the offered action.
- [ ] Verify balances, ownership and turn indicator remain consistent.
- [ ] Confirm the board and gameplay controls remain usable in portrait and,
      if supported by the device, landscape orientation.

**Pass condition:** both players can complete their actions and hand over the
turn; the game does not become stuck or lose visible state.

### C. Offline operation

- [ ] While online, load the app and wait for the Service Worker to activate.
- [ ] Start or resume the test game and make a state-changing move.
- [ ] Enable airplane mode (or disable both Wi-Fi and mobile data).
- [ ] Return to the app without closing it; verify the current game remains
      usable.
- [ ] Navigate through the available gameplay panels and complete another
      action, such as ending the current turn.
- [ ] Reload the app while offline, if Chrome permits the reload.
- [ ] Verify the app shell loads from cache and the game is still accessible.
- [ ] Record any feature that correctly requires network access separately;
      core local gameplay and local save/resume must not depend on connectivity.
- [ ] Restore connectivity after the checks.

**Pass condition:** the previously cached app opens and local gameplay remains
available offline without a blank page or unrecoverable loading state.

### D. Force-close, relaunch and resume the save

- [ ] With the game active, note the active player, phase, balances and at least
      one owned property (if acquired).
- [ ] Send the app to the background, then force-stop/close it using Android's
      app switcher or system app controls.
- [ ] Keep network disabled for one relaunch; launch from the app icon.
- [ ] Verify the app opens and offers the saved game.
- [ ] Choose **Resume game**.
- [ ] Verify the active player, turn phase, balances, property ownership and
      board edition match the state recorded before force-close.
- [ ] Re-enable network and repeat a normal close/relaunch/resume once.

**Pass condition:** the saved game can be resumed after a real process close,
including when the device is offline after the app has been cached.

- [ ] In **Settings**, choose **Save the game to a file** and send the file to
      another phone from the share sheet.
- [ ] On the other phone, open it with **New game**, **Games**, **Open a game
      from a file**, and verify players, balances and turn before starting.

**Pass condition:** the game goes on from the same moment on the other phone.

### E. Automatic update

This check requires two deployed app builds at the same origin and path. Coordinate
with the release owner; do not simulate an update by changing local files.

- [ ] Install and launch release A. Record its app version/commit.
- [ ] Start a game and make a state-changing move; leave the game in a stable
      state with no text field, modal dialog, auction or trade editor open.
- [ ] Publish release B to the same URL and scope while keeping the installed app
      and its browser storage intact.
- [ ] Keep the app online. Bring it to the foreground or wait for the normal
      update check interval (30 minutes).
- [ ] Verify the new worker is detected and the update notice/refresh behaviour
      occurs. Record whether it happens automatically or requires a user action.
- [ ] If prompted, apply the update only after confirming the current game state
      has been saved. Do not dismiss a blocking gameplay dialog to force reload.
- [ ] Verify the app reloads into release B and displays the updated version
      confirmation where provided.
- [ ] Resume the game and verify active player, phase, balances and ownership
      are preserved.
- [ ] Close and relaunch the updated app once; verify release B remains active.

**Pass condition:** release B becomes active at the same installed URL and the
in-progress game remains resumable with no lost action. Record update detection
latency and any manual action required.

### F. Language and board edition

- [ ] In the app, switch the UI language to English, Polish and Spanish.
- [ ] For each language, verify the document/UI language and visible controls,
      actions and gameplay messages change appropriately.
- [ ] Verify player-entered names, balances, ownership and game state do not
      change when switching language.
- [ ] Reload the app and verify the selected language persists.
- [ ] Start a separate new game in each available board edition: USA, Europe and
      Poland. Verify the selected edition is actually used.
- [ ] For each edition, check representative board labels and currency formatting
      (symbol, placement and separators) against that edition's definition.
- [ ] Save a game in a non-default edition, reload, choose **Resume game**, and
      verify the same edition and its board/economy remain selected.
- [ ] Verify changing language does not silently change the board edition.

**Pass condition:** language preference persists independently, and a saved
game resumes using its original board edition.

## iPhone — Safari

### A. Add to Home Screen and launch

- [ ] Open the deployed app in Safari while online. Do not use an in-app browser.
- [ ] Verify the page and board load correctly.
- [ ] Open Safari's Share menu and choose **Add to Home Screen**. If the menu
      item is absent, record the iOS version and exact reason as BLOCKED/FAIL.
- [ ] Keep the suggested app name (or record any name change) and add it.
- [ ] Verify the app icon appears on the Home Screen.
- [ ] Launch the app from that icon, not from the Safari tab.
- [ ] Verify it opens as a standalone web app and the Safari address/navigation
      bars are absent.
- [ ] Verify the app's safe-area layout: no important controls are hidden behind
      the notch, Dynamic Island, status bar or Home Indicator.
- [ ] Close and relaunch from the Home Screen once.

**Pass condition:** Add to Home Screen creates a working standalone app and its
content respects iPhone safe areas.

### B. Complete a full turn

- [ ] Start a two-player game with Player One and Player Two.
- [ ] Verify the selected edition and names before starting.
- [ ] Roll for Player One and resolve the action offered by the game.
- [ ] Complete a purchase/auction or any payment, card, debt or jail decision
      required by that roll.
- [ ] End Player One's turn and verify Player Two becomes active.
- [ ] Roll for Player Two and complete the offered action.
- [ ] Verify balances, property ownership and active player remain consistent.
- [ ] Repeat in portrait and landscape where the device supports rotation.
- [ ] Verify panels, dialogs and buttons remain reachable and do not sit beneath
      system UI.

**Pass condition:** both players can complete their actions and hand over the
turn with all controls accessible.

### C. Offline operation

- [ ] While online, open the installed Home Screen app and wait for initial
      loading/Service Worker caching to finish.
- [ ] Start or resume the test game and make a state-changing move.
- [ ] Enable Airplane Mode; verify both Wi-Fi and cellular data are disabled.
- [ ] Return to the installed app and verify the active game remains usable.
- [ ] Force-close the app from the iOS app switcher, keeping Airplane Mode on.
- [ ] Launch it again from the Home Screen.
- [ ] Verify the cached app shell opens and local gameplay remains available.
- [ ] If Safari's offline cache behaviour differs, record exact steps, iOS version
      and whether the app was launched from Safari or Home Screen.
- [ ] Restore connectivity after the checks.

**Pass condition:** the installed app can be reopened offline after its first
successful online load, and local gameplay remains usable.

### D. Relaunch and resume the save

- [ ] With a game active, record active player, phase, balances and ownership.
- [ ] Force-close the installed app from the app switcher.
- [ ] Keep Airplane Mode enabled and launch again from the Home Screen.
- [ ] Verify the saved-game prompt appears.
- [ ] Choose **Resume game**.
- [ ] Verify the recorded player, phase, balances, property ownership and edition.
- [ ] Restore connectivity and repeat one normal close/relaunch/resume cycle.

**Pass condition:** the installed iOS web app restores the same saved game after
a real process close, including offline after the app has been cached.

### E. Automatic update

This check requires release A and release B deployed at the same origin and
application scope. Do not remove the Home Screen app or clear website data.

- [ ] Install and launch release A from the Home Screen. Record its version.
- [ ] Start a game and make a state-changing move. Leave no editor or blocking
      dialog open.
- [ ] Publish release B at the same URL and scope.
- [ ] Keep the app online; foreground the app after deployment and allow the
      Service Worker update check to run.
- [ ] Record whether Safari detects the new worker while the app is open,
      backgrounded, or only after a later relaunch.
- [ ] Apply/allow the update only after the current game has been saved.
- [ ] Verify the installed app loads release B.
- [ ] Resume the saved game and verify player, phase, balances, ownership and
      edition are unchanged.
- [ ] Force-close and relaunch once to confirm release B remains active.

**Pass condition:** the Home Screen app updates at the same scope without
discarding the saved game. If iOS delays activation until relaunch, document the
observed behaviour and treat it as a result to assess, not as an assumed pass.

### F. Language and board edition

- [ ] Switch the interface through English, Polish and Spanish.
- [ ] Verify controls and gameplay text are translated and player-entered data
      remains unchanged.
- [ ] Reload/close and reopen the app; verify the selected language persists.
- [ ] Start separate new games for USA, Europe and Poland editions.
- [ ] Verify board labels and currency formatting for each edition.
- [ ] Save and resume a game using a non-default edition; verify the same edition
      is restored.
- [ ] Verify language and edition remain independent.

**Pass condition:** language preference persists across relaunch and the saved
game restores its original board edition.

## Automated regression coverage

The Playwright suite complements, but does not replace, the physical-device
checks above:

- `e2e/pwa-install.pw.ts`: manifest, install prompt, iOS guidance and standalone
  metadata.
- `e2e/pwa-offline.pw.ts`: mobile offline reload, saved-game resume and a
  state-changing move while offline.
- `e2e/pwa-update.pw.ts`: synthetic release A-to-B Service Worker activation,
  obsolete cache cleanup and local save preservation.
- `e2e/pwa-mobile-regression.pw.ts`: USA/Europe/Poland edition persistence
  across language changes and reload/resume, plus portrait/landscape viewport
  overflow checks.
- `e2e/save-and-resume.pw.ts` and `e2e/language.pw.ts`: game-state recovery
  and translated gameplay in all supported languages.

The Service Worker update scenario uses a controlled synthetic worker, and the
iOS installation test uses browser emulation. Neither is evidence of physical
Android Chrome or iPhone Safari behaviour.

## Defect and evidence log

Add one entry per failure or blocked scenario. Include enough detail for another
tester to reproduce it.

| Device / OS / browser | Release | Scenario | Result | Reproduction / expected vs actual | Evidence / issue |
|---|---|---|---|---|---|
| _fill in_ | _fill in_ | _fill in_ | NOT RUN | _fill in_ | _link_ |

## Interpretation and limitations

- Playwright's iPhone user-agent test verifies the iOS-specific installation
  guidance, not actual Safari installation, Home Screen launch, iOS storage
  lifecycle, offline behaviour or update delivery.
- The automated offline test verifies the cached app shell in Chromium; it does
  not establish equivalent behaviour on iOS.
- The automated update test uses a controlled test Service Worker and two
  synthetic builds. It is not a physical-device test of the production Workbox
  update flow.
- The automated save/resume tests verify browser storage and game state in
  Playwright. They do not prove survival of OS eviction, storage pressure or
  browser data cleanup on a physical device.
- A manual check is complete only when performed on the named physical device
  and recorded above. Never infer PASS from an automated test.


## Execution record — 2026-12-03

**Overall status: BLOCKED / physical-device checks NOT RUN.**

The available execution environment provides repository and CI access but does
not provide a connected physical Android phone or iPhone, nor remote control of
either device. No tester-supplied device session, screenshots, recordings or
test observations were provided. Consequently, no physical-device scenario
was executed and no PASS or FAIL result can be substantiated.

| Field | Android | iPhone |
|---|---|---|
| Device / model | NOT PROVIDED — physical device unavailable | NOT PROVIDED — physical device unavailable |
| OS version | NOT VERIFIED | NOT VERIFIED |
| Browser and version | Chrome — NOT VERIFIED on device | Safari — NOT VERIFIED on device |
| App URL / deployment | Production deployment — not opened on device | Production deployment — not opened on device |
| App version / commit | NOT VERIFIED on device | NOT VERIFIED on device |
| Test date (local) | 2026-12-03 (recording of blocked status; not a test date) | 2026-12-03 (recording of blocked status; not a test date) |
| Tester | Not assigned / no device session | Not assigned / no device session |
| Result | BLOCKED — NOT RUN | BLOCKED — NOT RUN |
| Evidence / issue links | None; no physical evidence supplied | None; no physical evidence supplied |

### Scenario results

Every item below remains **NOT RUN** on both devices. These statuses are
intentionally not inferred from Playwright, Lighthouse, source inspection or
emulated browser runs.

| Scenario | Android / Chrome | iPhone / Safari |
|---|---|---|
| Install and launch from home screen / launcher | NOT RUN | NOT RUN |
| Complete a full two-player turn | NOT RUN | NOT RUN |
| Offline operation and reload | NOT RUN | NOT RUN |
| Force-close, relaunch and resume saved game | NOT RUN | NOT RUN |
| Move a game to another phone in a file | NOT RUN | NOT RUN |
| Production automatic update from release A to B | NOT RUN | NOT RUN |
| Switch language and board edition; verify persistence | NOT RUN | NOT RUN |

**Blocker and next action:** a tester must perform the checklists above using
one physical Android phone with Chrome and one physical iPhone with Safari,
against the deployed release, then replace the NOT RUN entries with observed
results and device/browser versions. The automatic-update scenario additionally
requires two deployed builds at the same origin and scope. Until that evidence
is recorded, the physical-device acceptance criterion remains unmet and Stage
33 must not be marked complete.


## Execution record — production PWA update verification (2026-12-03)

**Result: BLOCKED — production release A-to-B update NOT VERIFIED.**

The available GitHub Actions evidence for PR #117 (source commit
`e8204148a0a3c9fc1c0583ab09997532e2230ac9`) confirms that the deployment
workflow's build job completed successfully, including `npm test` and
`npm run build`. However, this run was triggered by `pull_request`: the
`upload-pages-artifact` step was skipped and the GitHub Pages `deploy` job
was also skipped by the workflow's explicit `if: github.event_name !=
'pull_request'` condition. Therefore this PR did not publish a new production
release and cannot serve as release B for an installed release A.

The automated `e2e/pwa-update.pw.ts` test is a synthetic local HTTP server
that changes a controlled Service Worker from build A to build B. It checks
same-URL worker activation, obsolete precache removal and localStorage
preservation, but it does not deploy either build to GitHub Pages and is not
evidence of the production Workbox update flow.

| Required observation | Actual result |
|---|---|
| Installed production release A and its version/commit | NOT RECORDED — no physical installed-app session |
| Publish production release B at the same origin and `/monopoly/` scope | NOT DONE — PR workflow does not deploy |
| Detect and activate B in the installed app | NOT RUN |
| Preserve an in-progress game across the production update | NOT RUN |
| Confirm B remains active after force-close/relaunch | NOT RUN |
| Physical screenshots, logs or tester evidence | None supplied |
| CI build prerequisite | PASS — `npm test` and `npm run build` completed in the PR build job |
| GitHub Pages deployment from this PR | SKIPPED — expected for `pull_request` event |

**Blocker / next action:** after PR #117 is merged through the repository's
normal checks, deploy a subsequent production version at the same origin and
scope. Use a physical installed app that still has the preceding release,
record both version identifiers, then perform the update, save/resume and
relaunch checks in the Android and iOS sections above. Do not clear site data
or reinstall between releases. Until those observations are captured, the
production automatic-update criterion remains unmet; the synthetic Playwright
test must not be reported as a production PASS.
