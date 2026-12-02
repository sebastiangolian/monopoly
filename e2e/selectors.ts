import type { Page } from '@playwright/test'

/** Accessible, user-facing selectors shared by the end-to-end scenarios. */
export const selectors = {
  button: (page: Page, name: string | RegExp) => page.getByRole('button', { name }),
  textbox: (page: Page, name: string) => page.getByRole('textbox', { name }),
  select: (page: Page, name: string) => page.getByLabel(name),
  turn: (page: Page) => page.locator('.panel__turn'),
  status: (page: Page) => page.getByRole('status'),
  events: (page: Page) => page.getByRole('list', { name: 'Game events in chronological order' }),
  players: (page: Page) => page.getByRole('list', { name: 'Players, cash, status and owned properties' }),
  actions: (page: Page) => page.getByRole('group', { name: 'Available actions' }),
  properties: (page: Page) => page.getByRole('region', { name: /^Manage properties/ }),
  property: (page: Page, name: string) => page.getByRole('region', { name: /^Manage properties/ }).getByRole('listitem').filter({ hasText: name }),
  auction: (page: Page) => page.getByRole('region', { name: 'Property auction' }),
  dialog: (page: Page, name: string) => page.getByRole('dialog', { name }),
  card: (page: Page, deck: 'chance' | 'communityChest') => page.locator(`.card-draw--${deck}`),
} as const
