import type { Page } from '@playwright/test'
import { selectors } from './selectors'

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
      await selectors.select(this.page, 'Players').selectOption(String(players.length))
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
    await selectors.button(this.page, 'Roll for doubles').click()
  }

  async buy() {
    const mobileBuy = this.page.locator('.mobile-action-bar__actions').getByRole('button', { name: /^Buy/ })
    if (await mobileBuy.isVisible()) await mobileBuy.click()
    else await selectors.button(this.page, /^Buy .+ \\(\\$\\d+\\)$/).click()
  }

  async pass() {
    await selectors.button(this.page, 'Pass').click()
  }

  async endTurn() {
    await selectors.button(this.page, 'End turn').click()
  }

  async clickButton(name: string | RegExp) {
    await selectors.button(this.page, name).click()
  }
}
