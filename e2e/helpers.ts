import type { Locator, Page } from '@playwright/test'
import { selectors } from './selectors'

/** Changes the language: in the header, or in the Settings menu during a game on a phone. */
export async function selectLanguage(page: Page, code: 'en' | 'pl' | 'es') {
  const select = page.locator('.header__language select')
  const inMenu = !(await select.isVisible())
  if (inMenu) await page.locator('.header__settings-button').click()
  await select.selectOption(code)
  if (inMenu) await page.keyboard.press('Escape')
}

/** The speed of the computers is in the Settings menu. */
export async function selectComputerSpeed(page: Page, speed: 'slow' | 'normal' | 'fast' | 'instant') {
  await page.locator('.header__settings-button').click()
  await page.locator('.header__computer-speed select').selectOption(speed)
  await page.keyboard.press('Escape')
}

/** A click on a sheet that still slides in, or changes its height, can land beside its button. */
export async function settled(sheet: Locator) {
  await sheet.evaluate((element) => Promise.all(element.getAnimations({ subtree: true }).filter((animation) => animation.effect?.getComputedTiming().iterations !== Infinity).map((animation) => animation.finished.catch(() => undefined))))
  return sheet
}

export type GameSetup = {
  players?: string[]
}

export class GameDriver {
  constructor(readonly page: Page) {}

  /** Start through the actual setup form; no application state is injected. */
  async startGame({ players = ['Alice', 'Bob'] }: GameSetup = {}) {
    if (players.length < 2 || players.length > 4) {
      throw new RangeError('A Monopoly E2E game needs between two and four players.')
    }
    await this.page.goto('/')
    await selectors.textbox(this.page, 'Player 1 name').fill(players[0])
    await selectors.textbox(this.page, 'Player 2 name').fill(players[1])
    if (players.length > 2) {
      // Stage 59: the player count is set with Add player.
      for (let index = 2; index < players.length; index++) await selectors.button(this.page, 'Add player').click()
      for (let index = 2; index < players.length; index++) {
        await selectors.textbox(this.page, `Player ${index + 1} name`).fill(players[index])
      }
    }
    await selectors.button(this.page, 'Start game').click()
  }

  /** Trigger the visible roll control, including its ordinary turn/jail rules. */
  async roll() {
    await selectors.button(this.page, /^(Roll dice|Roll again)$/).click()
  }

  async rollForDoubles() {
    await this.page.getByRole('dialog', { name: /Jail/ }).getByRole('button', { name: 'Roll for doubles' }).click()
  }

  /** A click on a sheet that still slides in can land beside its button. */
  private async purchaseSheet() {
    const sheet = this.page.getByRole('dialog', { name: 'Buy property' })
    await sheet.evaluate((element) => Promise.all(element.getAnimations().map((animation) => animation.finished.catch(() => undefined))))
    return sheet
  }

  async buy() {
    await (await this.purchaseSheet()).getByRole('button', { name: 'Buy property' }).click()
  }

  async pass() {
    await (await this.purchaseSheet()).getByRole('button', { name: 'Pass' }).click()
  }

  async endTurn() {
    await selectors.button(this.page, 'End turn').click()
  }

  async clickButton(name: string | RegExp) {
    await selectors.button(this.page, name).click()
  }
}

/** The names of the streets and the change of the player are behind the arrow of each card. */
export async function openPlayers(page: Page) {
  const closed = page.locator('.panel__player-more[aria-expanded="false"]')
  while (await closed.count() > 0) await closed.first().click()
}
