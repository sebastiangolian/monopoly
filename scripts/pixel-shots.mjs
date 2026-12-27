// Key screens of a game in the middle, in the real Chrome of a connected Android device (see .github/workflows/pixel.yml).
// Pictures are of the whole screen, with the bars of Android and Chrome. report.json holds what the page measured:
// sizes and cut or covered texts are only reported. The run fails on a page error, a sideways page scroll or a crash.
import { execFileSync } from 'node:child_process'
import { mkdir, writeFile } from 'node:fs/promises'
import { setTimeout as sleep } from 'node:timers/promises'
import { _android as android } from '@playwright/test'

const PORT = process.env.PORT ?? '4173'
const URL_ON_DEVICE = `http://127.0.0.1:${PORT}/monopoly/`
const OUTPUT_DIR = process.env.OUTPUT_DIR ?? 'artifacts/pixel'
const CHROME = 'com.android.chrome'
const SAVE_KEY = 'monopoly.game.save'

const adb = (...args) => execFileSync('adb', args, { maxBuffer: 64 * 1024 * 1024 })
const shell = (command) => adb('shell', command).toString().trim()
const optionalShell = (command) => { try { return shell(command) } catch (error) { return `failed: ${String(error).split('\n')[0]}` } }

const report = { device: {}, screens: [], skipped: [], failures: [] }
const fail = (text) => { report.failures.push(text); console.log(`::error::${text}`) }

// ---------------------------------------------------------------------------------------------
// In the page

/** The window as the page sees it, with the sizes for a shown (svh) and a hidden (lvh) address bar. */
function measureWindow() {
  const probe = document.createElement('div')
  probe.style.cssText = 'position:fixed;visibility:hidden;width:0;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)'
  document.body.append(probe)
  const { paddingTop, paddingRight, paddingBottom, paddingLeft } = getComputedStyle(probe)
  const safeArea = { top: paddingTop, right: paddingRight, bottom: paddingBottom, left: paddingLeft }
  probe.style.padding = '0'
  const heightOf = (value) => { probe.style.height = value; return probe.getBoundingClientRect().height }
  const heights = { svh: heightOf('100svh'), lvh: heightOf('100lvh'), dvh: heightOf('100dvh') }
  probe.style.cssText = 'position:fixed;visibility:hidden;font:16px/normal system-ui;white-space:nowrap;height:auto'
  probe.textContent = 'Ag'
  const lineOf16pxText = probe.getBoundingClientRect().height
  probe.style.fontSize = '1rem'
  const rootFontSize = getComputedStyle(probe).fontSize
  probe.remove()
  const { width, height, scale, offsetTop, offsetLeft } = window.visualViewport
  const root = document.documentElement
  return {
    innerWidth, innerHeight, devicePixelRatio,
    visualViewport: { width, height, scale, offsetTop, offsetLeft },
    safeArea, heights, rootFontSize, lineOf16pxText,
    dark: matchMedia('(prefers-color-scheme: dark)').matches,
    reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
    pageWidth: root.clientWidth, scrollWidth: Math.max(root.scrollWidth, document.body.scrollWidth), pageHeight: root.scrollHeight,
  }
}

/** Every visible text inside the scopes: its size, and whether something cuts it off or lies on it. */
function measureTexts(scopes) {
  // Pieces on the board let taps through; here they have to be found.
  const everythingHit = document.createElement('style')
  everythingHit.textContent = '*{pointer-events:auto!important}'
  document.head.append(everythingHit)
  const nameOf = (element) => element.tagName.toLowerCase() + [...element.classList].map((name) => `.${name}`).join('')
  const paints = (element) => {
    const style = getComputedStyle(element)
    if (!element.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false
    return element instanceof SVGElement || element.tagName === 'IMG' || style.backgroundImage !== 'none' || !/^(transparent|rgba\(.*, 0\))$/.test(style.backgroundColor)
  }
  /** The backdrop of a sheet: darker, but the text behind it can still be read. */
  const letsThrough = (element) => {
    const { backgroundImage, backgroundColor } = getComputedStyle(element)
    const alpha = Number(backgroundColor.match(/[,/]\s*([\d.]+)\)$/)?.[1] ?? 1)
    return !(element instanceof SVGElement) && element.tagName !== 'IMG' && backgroundImage === 'none' && /rgba|\//.test(backgroundColor) && alpha < 0.75
  }
  const round = (value) => Math.round(value * 100) / 100
  const texts = []
  for (const scope of scopes) for (const root of document.querySelectorAll(scope)) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = node.data.replace(/\s+/g, ' ').trim()
      const element = node.parentElement
      if (!text || !element.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue
      const range = document.createRange()
      range.selectNodeContents(node)
      const lines = [...range.getClientRects()].filter((line) => line.width > 0 && line.height > 0)
      if (!lines.length) continue
      const box = {
        left: Math.min(...lines.map((line) => line.left)), right: Math.max(...lines.map((line) => line.right)),
        top: Math.min(...lines.map((line) => line.top)), bottom: Math.max(...lines.map((line) => line.bottom)),
      }
      const style = getComputedStyle(element)
      const vertical = style.writingMode.startsWith('vertical')
      let scale = element.currentCSSZoom ?? 1
      const cuts = []
      let onlyForReaders = false
      let scrolledAway = false
      for (let parent = element; parent && parent !== document.documentElement; parent = parent.parentElement) {
        const parentStyle = getComputedStyle(parent)
        if (parentStyle.transform !== 'none') { const { a, b, c, d } = new DOMMatrix(parentStyle.transform); scale *= Math.sqrt(Math.abs(a * d - b * c)) }
        const { overflowX, overflowY } = parentStyle
        if (overflowX === 'visible' && overflowY === 'visible') continue
        const outer = parent.getBoundingClientRect()
        if (outer.width <= 2 || outer.height <= 2) { onlyForReaders = true; break }
        // The box of a line is higher than its letters, so a little across the lines is not a cut.
        const slack = parseFloat(style.fontSize) * 0.25
        const [slackX, slackY] = vertical ? [slack, 1] : [1, slack]
        const x = Math.max(outer.left - box.left, box.right - outer.right)
        const y = Math.max(outer.top - box.top, box.bottom - outer.bottom)
        const cut = {
          ...(overflowX !== 'visible' && x > slackX && { x: round(x) }),
          ...(overflowY !== 'visible' && y > slackY && { y: round(y) }),
        }
        if (!cut.x && !cut.y) continue
        // The rest of a list that scrolls is not lost.
        if (/auto|scroll/.test(cut.x ? overflowX : overflowY)) { scrolledAway = true; break }
        cuts.push({ by: nameOf(parent), ...cut })
      }
      if (onlyForReaders) continue
      const covered = {}
      let dimmed = false
      if (!scrolledAway) for (const [place, share] of [['start', 0.1], ['centre', 0.5], ['end', 0.9]]) {
        const line = lines[Math.floor(lines.length * (place === 'centre' ? 0.5 : place === 'end' ? 0.999 : 0))]
        const x = line.left + line.width * (vertical ? 0.5 : share)
        const y = line.top + line.height * (vertical ? share : 0.5)
        if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) { scrolledAway = true; continue }
        for (const hit of document.elementsFromPoint(x, y)) {
          if (hit === element || hit.contains(element) || element.contains(hit)) break
          if (!paints(hit)) continue
          // Hit beside its own box: the shade a sheet draws over the rest of the screen.
          const { left, right, top, bottom } = hit.getBoundingClientRect()
          if (letsThrough(hit) || x < left || x > right || y < top || y > bottom) dimmed = true
          else { covered[place] = nameOf(hit.closest('[class]') ?? hit); break }
        }
      }
      const space = element.closest('.board > .space')
      const inline = style.display === 'inline'
      texts.push({
        text, element: nameOf(element), scope,
        ...(space && { space: [...root.children].filter((child) => child.matches('.space')).indexOf(space) }),
        fontSize: round(parseFloat(style.fontSize) * scale), fontWeight: style.fontWeight,
        lineBox: round(vertical ? lines[0].width : lines[0].height), lines: lines.length,
        ...(!inline && { client: [element.clientWidth, element.clientHeight], scroll: [element.scrollWidth, element.scrollHeight] }),
        ...(scrolledAway && { scrolledAway }),
        cut: cuts.length > 0, ...(cuts.length && { cuts }),
        covered: 'centre' in covered, ...(Object.keys(covered).length && { coveredAt: covered }), ...(dimmed && { dimmed }),
      })
    }
  }
  everythingHit.remove()
  return texts
}

/** Waits until nothing moves any more, apart from animations without an end. */
const settle = (page) => page.evaluate(async () => {
  await document.fonts.ready
  await Promise.race([
    Promise.all(document.getAnimations().filter((animation) => animation.effect?.getComputedTiming().iterations !== Infinity).map((animation) => animation.finished.catch(() => undefined))),
    new Promise((resolve) => setTimeout(resolve, 3_000)),
  ])
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
})

/** Shows or removes a small square in a colour the game does not use, above every dialog. */
function toggleMarker(shown) {
  document.querySelector('#pixel-marker')?.remove()
  if (!shown) return
  const marker = document.createElement('div')
  marker.id = 'pixel-marker'
  marker.popover = 'manual'
  marker.style.cssText = 'position:fixed;inset:40% auto auto 40%;width:24px;height:24px;margin:0;padding:0;border:0;background:#ff00ff'
  document.body.append(marker)
  marker.showPopover()
}

const MARKER_PIXELS = Buffer.from('ff00ffff'.repeat(24), 'hex')

/** The screen of the emulator can be seconds behind the page: waits until it has shown the marker and lost it again. */
async function screenFollows(page) {
  for (const shown of [true, false]) {
    await page.evaluate(toggleMarker, shown)
    const until = Date.now() + 20_000
    while (adb('exec-out', 'screencap').includes(MARKER_PIXELS) !== shown) {
      if (Date.now() > until) throw new Error(`The screen does not follow the page: the marker is ${shown ? 'missing' : 'still there'}.`)
      await sleep(100)
    }
  }
}

/** The fonts Chrome really drew these elements with. */
async function usedFonts(page) {
  const session = await page.context().newCDPSession(page)
  try {
    await session.send('DOM.enable')
    await session.send('CSS.enable')
    const { root } = await session.send('DOM.getDocument')
    const fonts = {}
    for (const selector of ['.space__name-phone', '.space__note', '.space__ownership-initials', '.player-hud__name-text', '.player-hud__cash', '.mobile-action-bar button']) {
      const { nodeIds } = await session.send('DOM.querySelectorAll', { nodeId: root.nodeId, selector })
      const glyphs = fonts[selector] = {}
      for (const nodeId of nodeIds) {
        for (const { familyName, postScriptName, glyphCount } of (await session.send('CSS.getPlatformFontsForNode', { nodeId })).fonts) {
          const font = `${familyName} (${postScriptName})`
          glyphs[font] = (glyphs[font] ?? 0) + glyphCount
        }
      }
    }
    return fonts
  } finally {
    await session.detach()
  }
}

// ---------------------------------------------------------------------------------------------
// The game

const OWNERS = { 1: 0, 3: 0, 5: 1, 6: 1, 8: 1, 9: 1, 11: 0, 12: 2, 13: 2, 14: 0, 15: 0, 16: 3, 18: 3, 19: 3, 21: 0, 23: 1, 24: 0, 26: 2, 27: 2, 31: 3, 35: 2, 37: 1, 39: 0 }
const MIDDLE = { current: 0, owners: OWNERS, buildings: { 1: 3, 3: 4, 6: 2, 8: 2, 9: 'hotel', 16: 1, 18: 1, 19: 2 }, mortgaged: [15, 12], dice: [3, 4], round: 9 }
const POSITIONS = [16, 24, 5, 10]
const CASH = [1285, 640, 2110, 95]
const TABLE = ['.board', '.player-hud']
const SHEET = ['[role="dialog"]']
const PANEL = ['.player-hud', '#game-panel-content']

/** One walk through the game with the settings of the device as they are. */
async function tour(device, look, { sideways }) {
  await mkdir(`${OUTPUT_DIR}/${look}`, { recursive: true })
  // Playwright would otherwise pretend a light screen and moving pictures; the settings of the device count here.
  const context = await device.launchBrowser({ colorScheme: null, reducedMotion: null, forcedColors: null, contrast: null })
  const page = context.pages()[0] ?? await context.newPage()
  page.setDefaultTimeout(15_000)
  page.on('pageerror', (error) => fail(`${look}: page error: ${error.stack ?? error}`))
  page.on('crash', () => fail(`${look}: the page crashed`))
  report.device.chrome ??= shell(`dumpsys package ${CHROME}`).match(/versionName=(\S+)/)?.[1]
  report.device.userAgent ??= await page.evaluate(() => navigator.userAgent)

  let count = 0
  const shot = async (name, scopes = TABLE) => {
    const file = `${look}/${String(++count).padStart(2, '0')}-${name}.png`
    let size
    for (let attempt = 0; attempt < 5; attempt++) {
      await settle(page)
      const before = await page.evaluate(() => `${innerWidth}x${innerHeight}`)
      await screenFollows(page)
      await writeFile(`${OUTPUT_DIR}/${file}`, adb('exec-out', 'screencap', '-p'))
      size = await page.evaluate(measureWindow)
      if (before === `${size.innerWidth}x${size.innerHeight}`) break // the address bar or a rotation still moved
    }
    const texts = await page.evaluate(measureTexts, scopes)
    const focused = optionalShell('dumpsys window').match(/mCurrentFocus=.*/)?.[0] ?? 'unknown'
    report.screens.push({ file, focused, window: size, texts })
    if (!focused.includes(CHROME)) console.log(`::warning::${file}: Chrome is not in front: ${focused}`)
    if (size.scrollWidth > size.pageWidth) fail(`${file}: the page scrolls sideways, ${size.scrollWidth}px wide in ${size.pageWidth}px`)
    const sizes = texts.map((text) => text.fontSize)
    console.log(`${file}: ${size.innerWidth}x${size.innerHeight} @${size.devicePixelRatio}, ${texts.length} texts from ${sizes.length ? Math.min(...sizes) : '?'}px, ${texts.filter((text) => text.cut).length} cut, ${texts.filter((text) => text.covered).length} covered`)
  }
  const step = async (name, action) => {
    try { await action() } catch (error) {
      if (page.isClosed()) throw error
      const reason = String(error).split('\n').slice(0, 3).join(' ')
      report.skipped.push(`${look}: ${name}: ${reason}`)
      console.log(`::warning::${look}: ${name} skipped: ${reason}`)
      await writeFile(`${OUTPUT_DIR}/${look}/skipped-${name}.png`, adb('exec-out', 'screencap', '-p'))
    }
  }
  /** Opens a page of this address without the game, which would write its own save on the way out. */
  const outsideTheGame = async (change, value) => {
    await page.goto(`${URL_ON_DEVICE}icon.svg`)
    await page.evaluate(change, value)
    await page.goto(URL_ON_DEVICE)
  }
  let startedSave
  const load = async (game, players = {}) => {
    const save = JSON.parse(startedSave)
    Object.assign(save.game, game)
    save.game.players.forEach((player, seat) => Object.assign(player, { position: POSITIONS[seat], cash: CASH[seat] }, players[seat]))
    await outsideTheGame(([key, value]) => localStorage.setItem(key, value), [SAVE_KEY, JSON.stringify(save)])
    await page.locator('.setup--saved .setup__start').click()
    await page.locator('.board').waitFor()
  }
  const closeSheet = () => page.keyboard.press('Escape')

  await outsideTheGame(() => { localStorage.clear(); localStorage.setItem('monopoly-language', 'pl') })
  await page.locator('.setup__start').waitFor()
  await shot('new-game', ['.setup'])
  await page.locator('.setup__add-player').click()
  await page.locator('.setup__add-player').click()
  for (const [seat, controller] of [[1, 'human'], [2, 'computer'], [3, 'computer']]) {
    await page.locator(`input[name="player-controller-${seat}"][value="${controller}"]`).check({ force: true })
  }
  await page.locator('.setup__player-name').nth(0).fill('Aleksandra')
  await page.locator('.setup__player-name').nth(1).fill('Kuba')
  await page.evaluate(() => document.activeElement?.blur())
  await shot('new-game-4-players', ['.setup'])
  await step('address-bar-hidden', async () => {
    const [width, height] = shell('wm size').match(/(\d+)x(\d+)/).slice(1).map(Number)
    shell(`input swipe ${width / 2} ${Math.round(height * 0.7)} ${width / 2} ${Math.round(height * 0.3)} 400`)
    await sleep(1_000)
    await shot('new-game-scrolled', ['.setup'])
  })
  await page.locator('.setup__start').click()
  await page.locator('.board').waitFor()
  startedSave = await page.evaluate((key) => localStorage.getItem(key), SAVE_KEY)
  await shot('board-new')

  await step('roll', async () => {
    await load({ ...MIDDLE, phase: 'roll', dice: null })
    await shot('roll')
    report.device.fonts ??= await usedFonts(page)
  })
  if (sideways) await step('sideways', async () => {
    try {
      shell('settings put system user_rotation 1')
      await page.waitForFunction(() => innerWidth > innerHeight)
      await shot('roll-sideways')
    } finally {
      shell('settings put system user_rotation 0')
      await page.waitForFunction(() => innerWidth < innerHeight)
    }
  })
  await step('end-turn', async () => { await load({ ...MIDDLE, phase: 'endTurn' }); await shot('end-turn') })
  for (const tab of ['players', 'properties', 'log']) {
    await step(`tab-${tab}`, async () => { await page.locator(`#mobile-tab-${tab}`).click(); await shot(`tab-${tab}`, PANEL) })
  }
  await step('details', async () => {
    await page.locator('#mobile-tab-game').click()
    await page.locator('.board > .space').nth(3).locator('.space__details-trigger').click()
    await shot('details', SHEET)
    await closeSheet()
  })
  await step('trade', async () => {
    await page.locator('.mobile-action-bar__trade:not(.mobile-action-bar__undo)').click()
    await page.locator('.trade-form__partner').first().click()
    await shot('trade', SHEET)
    await closeSheet()
  })
  await step('settings', async () => { await page.locator('.header__settings-button').click(); await shot('settings', ['.header__settings-menu']); await closeSheet() })
  await step('purchase', async () => { await load({ ...MIDDLE, phase: 'decision' }, { 0: { position: 29 } }); await shot('purchase', [...TABLE, ...SHEET]) })
  await step('auction', async () => { await page.locator('[data-game-sheet="purchase"] .board-center-actions__secondary').click(); await shot('auction', SHEET) })
  await step('jail', async () => { await load({ ...MIDDLE, phase: 'jail', dice: null }, { 0: { position: 10, inJail: true, jailTurns: 1 } }); await shot('jail', [...TABLE, ...SHEET]) })
  await step('debt', async () => {
    await load({ ...MIDDLE, phase: 'debt', debtResumePhase: 'endTurn', debt: { debtorId: 0, creditorId: 1, amount: 550 } }, { 0: { position: 9, cash: 120 } })
    await shot('debt', SHEET)
  })
  await context.close()
}

// ---------------------------------------------------------------------------------------------
// The device

await mkdir(OUTPUT_DIR, { recursive: true })
adb('reverse', `tcp:${PORT}`, `tcp:${PORT}`)
for (const command of [
  // Chrome reads its command line on this build of Android only; no first-run screens, no questions.
  `am set-debug-app --persistent ${CHROME}`,
  `echo "chrome --disable-fre --no-default-browser-check --no-first-run" > /data/local/tmp/chrome-command-line`,
  `pm grant ${CHROME} android.permission.POST_NOTIFICATIONS`,
  // A slow emulator shows "isn't responding" over the game; a screen that turns off shows nothing.
  'settings put global hide_error_dialogs 1',
  'svc power stayon true',
  'wm dismiss-keyguard',
  // Like a Pixel out of the box: gestures instead of three buttons, a camera hole at the top.
  'cmd overlay enable-exclusive --category com.android.internal.systemui.navbar.gestural',
  'cmd overlay enable com.android.internal.display.cutout.emulation.hole',
  // Still pictures; Chrome tells the page that less motion is wanted.
  'settings put global animator_duration_scale 0',
  'settings put global transition_animation_scale 0',
  'settings put global window_animation_scale 0',
  'settings put system accelerometer_rotation 0',
  'settings put system user_rotation 0',
]) console.log(`${command.slice(0, 80)}: ${optionalShell(command) || 'ok'}`)

Object.assign(report.device, {
  model: shell('getprop ro.product.model'), api: shell('getprop ro.build.version.sdk'), build: shell('getprop ro.build.fingerprint'),
  screen: shell('wm size'), density: shell('wm density'),
})

const [device] = await android.devices()
if (!device) throw new Error('No Android device is connected.')
try {
  for (const { look, night, fontScale, sideways } of [
    { look: 'light', night: 'no', fontScale: '1.0', sideways: true },
    { look: 'dark', night: 'yes', fontScale: '1.0', sideways: true },
    { look: 'large-text', night: 'no', fontScale: '1.3', sideways: false },
  ]) {
    shell(`cmd uimode night ${night}`)
    shell(`settings put system font_scale ${fontScale}`)
    await sleep(3_000)
    await tour(device, look, { sideways })
  }
} catch (error) {
  fail(String(error?.stack ?? error))
  await writeFile(`${OUTPUT_DIR}/failed.png`, adb('exec-out', 'screencap', '-p'))
} finally {
  await writeFile(`${OUTPUT_DIR}/report.json`, JSON.stringify(report, null, 1))
  await device.close().catch(() => undefined)
}
console.log(JSON.stringify(report.device, null, 1))
process.exit(report.failures.length ? 1 : 0)
