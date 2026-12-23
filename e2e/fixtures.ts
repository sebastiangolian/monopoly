import { test as base, expect } from '@playwright/test'
import { GameDriver } from './helpers'

export type E2EConfig = {
  dice?: number[]
  cardOrder?: {
    chance?: number[]
    communityChest?: number[]
  }
  ownedProperties?: number[]
  propertyOwners?: Record<number, number>
  playerCash?: number[]
  buildings?: Record<number, number | 'hotel'>
  mortgagedProperties?: number[]
  playerPositions?: number[]
  round?: number
}

type Fixtures = {
  game: GameDriver
  e2eConfig: E2EConfig
}

export const test = base.extend<Fixtures>({
  e2eConfig: [{}, { option: true }],
  game: async ({ page, e2eConfig }, use) => {
    await page.addInitScript((config) => {
      Object.defineProperty(window, '__MONOPOLY_E2E__', {
        configurable: false,
        enumerable: false,
        writable: false,
        value: config,
      })
    }, e2eConfig)
    await use(new GameDriver(page))
  },
})

export { expect }
