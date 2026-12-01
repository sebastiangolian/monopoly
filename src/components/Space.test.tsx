import * as React from 'react'
import { useState } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { SPACES } from '../board/spaces'
import { createGame } from '../game/rules'
import type { GameState, PropertyDevelopment } from '../game/state'
import Space, { handleDialogKeyDown, restoreDialogTriggerFocus } from './Space'

vi.mock('react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react')>()
  return { ...actual, useState: vi.fn(actual.useState) }
})

const propertyIndex = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
const railroadIndex = SPACES.findIndex((space) => space.type === 'railroad')
const utilityIndex = SPACES.findIndex((space) => space.type === 'utility')

function state(overrides: Partial<GameState> = {}): GameState {
  return { ...createGame(['Alice', 'Bob']), ...overrides }
}

function renderSpace(game: GameState, index = propertyIndex) {
  return renderToStaticMarkup(
    <Space
      space={SPACES[index]}
      index={index}
      side="bottom"
      style={{}}
      game={game}
    />,
  )
}

describe('Board property indicators and details', () => {
  beforeEach(() => {
    vi.mocked(useState).mockReset()
  })

  it('shows the owner colour indicator and accessible ownership name', () => {
    vi.mocked(useState).mockReturnValue([false, vi.fn()])
    const game = state({ owners: { [propertyIndex]: 0 } })
    const markup = renderSpace(game)

    expect(markup).toContain('--owner-color:#e53935')
    expect(markup).toContain('space__ownership')
    expect(markup).toContain('Owner: Alice')
    expect(markup).toContain('owned by Alice')
  })

  it.each([
    [1, '1 house', '■'],
    [2, '2 houses', '■■'],
    [3, '3 houses', '■■■'],
    [4, '4 houses', '■■■■'],
    ['hotel', 'Hotel', '★'],
  ] as const satisfies readonly (readonly [PropertyDevelopment, string, string])[])(
    'renders development %s with its matching accessible label',
    (development, label, symbol) => {
      vi.mocked(useState).mockReturnValue([false, vi.fn()])
      const markup = renderSpace(state({ buildings: { [propertyIndex]: development } }))
      expect(markup).toContain(`aria-label="${label}"`)
      expect(markup).toContain(symbol)
    },
  )

  it('marks mortgaged properties without dropping their owner indicator', () => {
    vi.mocked(useState).mockReturnValue([false, vi.fn()])
    const markup = renderSpace(state({
      owners: { [propertyIndex]: 1 },
      mortgaged: [propertyIndex],
    }))

    expect(markup).toContain('space--mortgaged')
    expect(markup).toContain('Mortgaged')
    expect(markup).toContain('Owner: Bob')
  })

  it('shows purchase, owner, mortgage, construction and rent details for a street', () => {
    vi.mocked(useState).mockReturnValue([true, vi.fn()])
    const game = state({
      owners: { [propertyIndex]: 0 },
      buildings: { [propertyIndex]: 2 },
    })
    const markup = renderSpace(game)

    expect(markup).toContain('role="dialog"')
    expect(markup).toContain('aria-modal="true"')
    expect(markup).toContain('aria-labelledby="space-dialog-title-3"')
    expect(markup).toContain('Baltic Avenue')
    expect(markup).toContain('Cena zakupu')
    expect(markup).toContain('$60')
    expect(markup).toContain('Alice')
    expect(markup).toContain('Wartość hipoteki')
    expect(markup).toContain('Koszt budowy domu')
    expect(markup).toContain('2 domy')
    expect(markup).toContain('$60')
  })

  it('shows railroad rent tiers and mortgage value', () => {
    vi.mocked(useState).mockReturnValue([true, vi.fn()])
    const markup = renderSpace(state({ owners: { [railroadIndex]: 0 } }), railroadIndex)

    expect(markup).toContain('Reading Railroad')
    expect(markup).toContain('Liczba dworców')
    expect(markup).toContain('$25')
    expect(markup).toContain('$200')
    expect(markup).toContain('$100')
  })

  it('updates utility rent when dice or ownership changes', () => {
    vi.mocked(useState).mockReturnValue([true, vi.fn()])
    const owned = state({
      owners: { [utilityIndex]: 0 },
      dice: [3, 4],
    })
    expect(renderSpace(owned, utilityIndex)).toContain('Aktualny czynsz')
    expect(renderSpace(owned, utilityIndex)).toContain('$28')

    const twoUtilities = state({
      owners: { [utilityIndex]: 0, [SPACES.findIndex((space) => space.name === 'Water Works')]: 0 },
      dice: [3, 4],
    })
    expect(renderSpace(twoUtilities, utilityIndex)).toContain('$70')

    const mortgaged = state({ owners: { [utilityIndex]: 0 }, mortgaged: [utilityIndex], dice: [3, 4] })
    expect(renderSpace(mortgaged, utilityIndex)).toContain('$0 (hipoteka)')
  })

  it('explains unavailable rent for an unowned utility and labels its dialog trigger', () => {
    vi.mocked(useState).mockReturnValue([true, vi.fn()])
    const markup = renderSpace(state(), utilityIndex)
    expect(markup).toContain('Brak (pole dostępne)')
    expect(markup).toContain('$0 (brak właściciela)')
    expect(markup).toContain('aria-haspopup="dialog"')
    expect(markup).toContain('Pokaż szczegóły: Electric Company')
  })

  it('renders the dialog close control with an accessible name', () => {
    vi.mocked(useState).mockReturnValue([true, vi.fn()])
    const markup = renderSpace(state(), propertyIndex)
    expect(markup).toContain('aria-label="Zamknij szczegóły"')
  })
})


describe('Property dialog keyboard controls', () => {
  function keyboardEvent(key: string, shiftKey = false) {
    return { key, shiftKey, preventDefault: vi.fn() }
  }

  it('closes on Escape', () => {
    const event = keyboardEvent('Escape')
    const onClose = vi.fn()
    const dialog = { querySelectorAll: vi.fn(() => []), focus: vi.fn() } as unknown as HTMLElement

    handleDialogKeyDown(event, dialog, null, onClose)

    expect(event.preventDefault).toHaveBeenCalledOnce()
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('wraps Tab from the last focusable control to the first', () => {
    const first = { focus: vi.fn() } as unknown as HTMLElement
    const last = { focus: vi.fn() } as unknown as HTMLElement
    const dialog = {
      querySelectorAll: vi.fn(() => [first, last]),
      focus: vi.fn(),
    } as unknown as HTMLElement
    const event = keyboardEvent('Tab')

    handleDialogKeyDown(event, dialog, last, vi.fn())

    expect(event.preventDefault).toHaveBeenCalledOnce()
    expect(first.focus).toHaveBeenCalledOnce()
  })

  it('wraps Shift+Tab from the first control to the last', () => {
    const first = { focus: vi.fn() } as unknown as HTMLElement
    const last = { focus: vi.fn() } as unknown as HTMLElement
    const dialog = {
      querySelectorAll: vi.fn(() => [first, last]),
      focus: vi.fn(),
    } as unknown as HTMLElement
    const event = keyboardEvent('Tab', true)

    handleDialogKeyDown(event, dialog, first, vi.fn())

    expect(event.preventDefault).toHaveBeenCalledOnce()
    expect(last.focus).toHaveBeenCalledOnce()
  })

  it('keeps focus on the dialog when it has no focusable controls', () => {
    const dialog = {
      querySelectorAll: vi.fn(() => []),
      focus: vi.fn(),
    } as unknown as HTMLElement
    const event = keyboardEvent('Tab')

    handleDialogKeyDown(event, dialog, dialog, vi.fn())

    expect(event.preventDefault).toHaveBeenCalledOnce()
    expect(dialog.focus).toHaveBeenCalledOnce()
  })
})


describe('Dialog focus restoration', () => {
  it('returns focus to the property trigger after the dialog closes', () => {
    const trigger = { focus: vi.fn() } as unknown as HTMLElement

    restoreDialogTriggerFocus(trigger)

    expect(trigger.focus).toHaveBeenCalledOnce()
  })

  it('does nothing when the original trigger is no longer available', () => {
    expect(() => restoreDialogTriggerFocus(null)).not.toThrow()
  })
})
