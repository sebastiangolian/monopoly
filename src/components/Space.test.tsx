import * as React from 'react'
import { useState } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { SPACES } from '../board/spaces'
import { createGame } from '../game/rules'
import { getEdition } from '../editions'
import type { GameState, PropertyDevelopment } from '../game/state'
import type { Language } from '../i18n/types'
import Space, { getNeighbourProperty, getSwipeStep, handleDialogKeyDown, PropertyDialog, restoreDialogTriggerFocus, shouldDismissDialogOnSwipe } from './Space'

vi.mock('react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react')>()
  return { ...actual, useState: vi.fn(actual.useState), useRef: vi.fn(() => ({ current: null })), useEffect: vi.fn() }
})


function findElement(
  node: React.ReactNode,
  predicate: (element: React.ReactElement<{ className?: string; onClick?: (event: never) => void; children?: React.ReactNode }>) => boolean,
): React.ReactElement<{ className?: string; onClick?: (event: never) => void; children?: React.ReactNode }> | undefined {
  let found: React.ReactElement<{ className?: string; onClick?: (event: never) => void; children?: React.ReactNode }> | undefined
  React.Children.forEach(node, (child) => {
    if (!React.isValidElement(child) || found) return
    const element = child as React.ReactElement<{ className?: string; onClick?: (event: never) => void; children?: React.ReactNode }>
    if (predicate(element)) {
      found = element
      return
    }
    found = findElement(element.props.children, predicate)
  })
  return found
}

const propertyIndex = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
const railroadIndex = SPACES.findIndex((space) => space.type === 'railroad')
const utilityIndex = SPACES.findIndex((space) => space.type === 'utility')

function state(overrides: Partial<GameState> = {}): GameState {
  return { ...createGame(['Alice', 'Bob']), ...overrides }
}

function renderSpace(game: GameState, index = propertyIndex, language: Language = 'en') {
  return renderToStaticMarkup(
    <Space
      space={SPACES[index]}
      index={index}
      side="bottom"
      style={{}}
      game={game}
      language={language}
    />,
  )
}

describe('Board player token identity', () => {
  beforeEach(() => {
    vi.mocked(useState).mockReturnValue([false, vi.fn()])
  })

  it('renders distinct shape and number identities with a compact computer badge and accessible names', () => {
    const base = state()
    const game = {
      ...base,
      players: base.players.map((player, index) => ({
        ...player,
        controller: index === 1 ? 'computer' as const : 'human' as const,
      })),
    }
    const markup = renderToStaticMarkup(
      <Space
        space={SPACES[propertyIndex]}
        index={propertyIndex}
        side="bottom"
        style={{}}
        game={game}
        tokens={[game.players[0], game.players[1]]}
        activePlayerId={game.players[0].id}
      />,
    )

    expect(markup).toContain('token--shape-0')
    expect(markup).toContain('token--shape-1')
    expect(markup).toContain('token__shape')
    expect(markup).toContain('data-player-number="1"')
    expect(markup).toContain('data-player-number="1"')
    expect(markup).toContain('data-player-number="2"')
    expect(markup).toContain('aria-label="Alice&#x27;s token, player 1"')
    expect(markup).toContain('aria-label="Bob&#x27;s token, player 2, Computer"')
    expect(markup).toContain('space__token-controller')
    expect(markup).toContain('aria-hidden="true">🤖</span>')
    expect(markup).not.toContain('🤖 Computer')
  })

  it('keeps four players in the token grid and assigns dedicated jail corner layouts', () => {
    const game = createGame(['Alice', 'Bob', 'Carol', 'Dave'])
    const tokens = [...game.players]
    const propertyMarkup = renderToStaticMarkup(
      <Space space={SPACES[propertyIndex]} index={propertyIndex} side="bottom" style={{}} game={game} tokens={tokens} />,
    )
    expect(propertyMarkup.match(/class="token token--shape-/g)).toHaveLength(4)
    expect(propertyMarkup).toContain('class="space__tokens"')

    const jailIndex = SPACES.findIndex((space) => space.type === 'corner' && space.kind === 'jail')
    const goToJailIndex = SPACES.findIndex((space) => space.type === 'corner' && space.kind === 'goToJail')
    const jailMarkup = renderToStaticMarkup(
      <Space space={SPACES[jailIndex]} index={jailIndex} side="corner" style={{}} game={game} tokens={tokens} />,
    )
    const goToJailMarkup = renderToStaticMarkup(
      <Space space={SPACES[goToJailIndex]} index={goToJailIndex} side="corner" style={{}} game={game} tokens={tokens} />,
    )

    expect(jailMarkup).toContain('space--corner-jail')
    expect(goToJailMarkup).toContain('space--corner-goToJail')
  })

  it('renders four distinct player identities together, including computer badges', () => {
    const base = createGame(['Alice', 'Bob', 'Carol', 'Dave'])
    const game = {
      ...base,
      players: base.players.map((player, index) => ({
        ...player,
        controller: index === 1 || index === 3 ? 'computer' as const : 'human' as const,
      })),
    }
    const markup = renderToStaticMarkup(
      <Space space={SPACES[propertyIndex]} index={propertyIndex} side="bottom" style={{}} game={game} tokens={[...game.players]} />,
    )

    expect(markup.match(/class="token token--shape-/g)).toHaveLength(4)
    for (let number = 1; number <= 4; number++) {
      expect(markup).toContain(`data-player-number="${number}"`)
      expect(markup).toContain(`token--shape-${number - 1}`)
    }
    expect(markup.match(/space__token-controller/g)).toHaveLength(2)
    expect(markup).not.toContain('Computer</span>')
  })

  it.each(['brown', 'lightBlue', 'pink', 'orange', 'red', 'yellow', 'green', 'darkBlue'] as const)(
    'keeps token identity and ownership markers distinct on the %s colour group',
    (group) => {
      const index = SPACES.findIndex((space) => space.type === 'property' && space.group === group)
      const base = createGame(['Alice', 'Bob', 'Carol', 'Dave'])
      const game = { ...base, owners: { [index]: 2 } }
      const markup = renderToStaticMarkup(
        <Space space={SPACES[index]} index={index} side="bottom" style={{}} game={game} tokens={[...game.players]} />,
      )

      expect(markup.match(/class="token token--shape-/g)).toHaveLength(4)
      expect(markup).toContain('space__ownership--shape-2')
      expect(markup).toContain('data-owner-number="3"')
      expect(markup.indexOf('space__indicators')).toBeLessThan(markup.indexOf('space__content'))
      expect(markup.indexOf('space__content')).toBeLessThan(markup.indexOf('space__tokens'))
    },
  )

  it('includes jail status in the token accessible name', () => {
    const base = state()
    const game = { ...base, players: base.players.map((player, index) => index === 0 ? { ...player, inJail: true } : player) }
    const markup = renderToStaticMarkup(
      <Space space={SPACES[propertyIndex]} index={propertyIndex} side="bottom" style={{}} game={game} tokens={[game.players[0]]} />,
    )

    expect(markup).toContain('aria-label="Alice&#x27;s token, player 1, in Jail"')
  })
})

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
    expect(markup).toContain('space__ownership--shape-0')
    expect(markup).toContain('data-owner-number="1"')
    expect(markup).toContain('aria-hidden="true">●</span>')
    expect(markup).toContain('<span class="space__ownership-initials" aria-hidden="true">Ali</span>')
    expect(markup).toContain('Owner: Alice')
    expect(markup).toContain('Owned by Alice')
  })

  it.each([
    [1, '1 house', 1, 0],
    [2, '2 houses', 2, 0],
    [3, '3 houses', 3, 0],
    [4, '4 houses', 4, 0],
    ['hotel', 'Hotel', 0, 1],
  ] as const satisfies readonly (readonly [PropertyDevelopment, string, number, number])[])(
    'renders development %s with its matching accessible label',
    (development, label, houses, hotels) => {
      vi.mocked(useState).mockReturnValue([false, vi.fn()])
      const markup = renderSpace(state({ buildings: { [propertyIndex]: development } }))
      expect(markup).toContain(`aria-label="${label}"`)
      expect(markup.match(/building--house/g) ?? []).toHaveLength(houses)
      expect(markup.match(/building--hotel/g) ?? []).toHaveLength(hotels)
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


  it('keeps ownership, development and mortgage markers in a dedicated area and highlights the active player space', () => {
    vi.mocked(useState).mockReturnValue([false, vi.fn()])
    const game = state({
      owners: { [propertyIndex]: 0 },
      buildings: { [propertyIndex]: 2 },
      mortgaged: [propertyIndex],
    })
    const markup = renderToStaticMarkup(
      <Space
        space={SPACES[propertyIndex]}
        index={propertyIndex}
        side="bottom"
        style={{}}
        game={game}
        tokens={[game.players[0]]}
        activePlayerId={game.players[0].id}
      />,
    )
    expect(markup).toContain('space--active-player')
    expect(markup).toContain('space__indicators')
    expect(markup).toContain('space__ownership')
    expect(markup).toContain('space__buildings')
    expect(markup).toContain('space__mortgage')
    expect(markup).toContain('space__tokens')
    expect(markup).toMatch(/class="token token--shape-\d+ is-active"/)
    expect(markup.indexOf('space__indicators')).toBeLessThan(markup.indexOf('space__content'))
    expect(markup.indexOf('space__content')).toBeLessThan(markup.indexOf('space__tokens'))
  })

  it('shows purchase, owner, mortgage, construction and rent details for a street', () => {
    vi.mocked(useState).mockReturnValue([true, vi.fn()])
    const game = state({
      owners: { [propertyIndex]: 0 },
      buildings: { [propertyIndex]: 2 },
    })
    const markup = renderSpace(game, propertyIndex, 'pl')

    expect(markup).toContain('role="dialog"')
    expect(markup).toContain('aria-modal="true"')
    expect(markup).toContain('aria-labelledby="space-dialog-title-3"')
    expect(markup).toContain('Baltic Avenue')
    expect(markup).toContain('Cena zakupu')
    expect(markup).toContain('$60')
    expect(markup).toContain('Alice')
    expect(markup).toContain('Wartość hipoteki')
    expect(markup).toContain('Koszt budowy domu')
    expect(markup).toContain('$30')
    expect(markup).toContain('2 domy')
    expect(markup).toContain('$4')
    expect(markup).toContain('$20')
    expect(markup).toContain('$60')
    expect(markup).toContain('$180')
    expect(markup).toContain('$320')
    expect(markup).toContain('$450')
    expect(markup).toContain('aria-describedby="space-dialog-description-3"')
  })

  it('renders edition-provided compact labels while preserving full accessible names', () => {
    vi.mocked(useState).mockReturnValue([false, vi.fn()])
    const poland = getEdition('poland')
    const polishMarkup = renderToStaticMarkup(
      <Space space={poland.spaces[32].space} index={32} side="bottom" style={{}} game={state({ editionId: 'poland' })} />,
    )
    expect(polishMarkup).toContain('Gorzów Wielkopolski')
    expect(polishMarkup).toContain('<span class="space__name-abbreviation" aria-hidden="true">Gorzów</span>')
    for (const language of ['en', 'pl', 'es'] as const) {
      const localizedMarkup = renderToStaticMarkup(
        <Space space={poland.spaces[32].space} index={32} side="bottom" style={{}} game={state({ editionId: 'poland' })} language={language} />,
      )
      expect(localizedMarkup).toContain(`class="space__name" lang="${language}"`)
    }

    vi.mocked(useState).mockReturnValue([true, vi.fn()])
    const polishDialogMarkup = renderToStaticMarkup(
      <Space space={poland.spaces[32].space} index={32} side="bottom" style={{}} game={state({ editionId: 'poland' })} />,
    )
    expect(polishDialogMarkup).toContain('role="dialog"')
    expect(polishDialogMarkup).toContain('<h2 id="space-dialog-title-32" lang="en">Gorzów Wielkopolski</h2>')

    vi.mocked(useState).mockReturnValue([false, vi.fn()])
    const usa = getEdition('usa')
    const usaMarkup = renderToStaticMarkup(
      <Space space={usa.spaces[5].space} index={5} side="bottom" style={{}} game={state()} />,
    )
    expect(usaMarkup).toContain('Reading Railroad')
    expect(usaMarkup).toContain('Read. RR')
    expect(renderToStaticMarkup(
      <Space space={usa.spaces[15].space} index={15} side="bottom" style={{}} game={state()} />,
    )).toContain('Penn RR')

    const europe = getEdition('europe')
    const europeMarkup = renderToStaticMarkup(
      <Space space={europe.spaces[15].space} index={15} side="bottom" style={{}} game={state({ editionId: 'europe' })} />,
    )
    expect(europeMarkup).toContain('West Station')
    expect(europeMarkup).toContain('W.Stn.')
  })

  it('formats board prices using the selected edition currency', () => {
    vi.mocked(useState).mockReturnValue([false, vi.fn()])
    const edition = getEdition('poland')
    const game = state({ editionId: 'poland' })
    const markup = renderToStaticMarkup(
      <Space space={edition.spaces[1].space} index={1} side="bottom" style={{}} game={game} language="en" />,
    )
    expect(markup).toContain('Gdańsk')
    expect(markup).toContain('60\u00a0zł')
  })

  it('shows railroad rent tiers and mortgage value', () => {
    vi.mocked(useState).mockReturnValue([true, vi.fn()])
    const markup = renderSpace(state({ owners: { [railroadIndex]: 0 } }), railroadIndex, 'pl')

    expect(markup).toContain('Reading Railroad')
    expect(markup).toContain('Liczba dworców')
    expect(markup).toContain('$25')
    expect(markup).toContain('$200')
    expect(markup).toContain('$100')
  })

  it('recalculates street rent for every development level after game state changes', () => {
    vi.mocked(useState).mockReturnValue([true, vi.fn()])
    const levels = [
      [undefined, '$4'],
      [1, '$20'],
      [2, '$60'],
      [3, '$180'],
      [4, '$320'],
      ['hotel', '$450'],
    ] as const

    for (const [development, rent] of levels) {
      const game = state({
        owners: { [propertyIndex]: 0 },
        buildings: development === undefined ? {} : { [propertyIndex]: development },
      })
      expect(renderSpace(game)).toContain(rent)
    }
  })

  it('updates utility rent when dice or ownership changes', () => {
    vi.mocked(useState).mockReturnValue([true, vi.fn()])
    const owned = state({
      owners: { [utilityIndex]: 0 },
      dice: [3, 4],
    })
    expect(renderSpace(owned, utilityIndex, 'pl')).toContain('Aktualny czynsz')
    expect(renderSpace(owned, utilityIndex, 'pl')).toContain('$28')

    const twoUtilities = state({
      owners: { [utilityIndex]: 0, [SPACES.findIndex((space) => space.name === 'Water Works')]: 0 },
      dice: [3, 4],
    })
    expect(renderSpace(twoUtilities, utilityIndex, 'pl')).toContain('$70')

    const mortgaged = state({ owners: { [utilityIndex]: 0 }, mortgaged: [utilityIndex], dice: [3, 4] })
    expect(renderSpace(mortgaged, utilityIndex, 'pl')).toContain('$0 (Obciążona hipoteką)')
  })

  it('explains unavailable rent for an unowned utility and labels its dialog trigger', () => {
    vi.mocked(useState).mockReturnValue([true, vi.fn()])
    const markup = renderSpace(state(), utilityIndex, 'pl')
    expect(markup).toContain('Brak (pole dostępne)')
    expect(markup).toContain('<dt>Aktualny czynsz</dt><dd>$0</dd>')
    expect(markup).toContain('aria-haspopup="dialog"')
    expect(markup).toContain('Pokaż szczegóły: Electric Company')
  })

  it('renders the dialog close control with an accessible name', () => {
    vi.mocked(useState).mockReturnValue([true, vi.fn()])
    const markup = renderSpace(state(), propertyIndex, 'pl')
    expect(markup).toContain('aria-label="Zamknij szczegóły nieruchomości"')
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

  it('moves initial dialog focus to the first control with Tab', () => {
    const first = { focus: vi.fn() } as unknown as HTMLElement
    const last = { focus: vi.fn() } as unknown as HTMLElement
    const dialog = {
      querySelectorAll: vi.fn(() => [first, last]),
      focus: vi.fn(),
    } as unknown as HTMLElement
    const event = keyboardEvent('Tab')

    handleDialogKeyDown(event, dialog, dialog, vi.fn())

    expect(event.preventDefault).toHaveBeenCalledOnce()
    expect(first.focus).toHaveBeenCalledOnce()
  })

  it('moves initial dialog focus to the last control with Shift+Tab', () => {
    const first = { focus: vi.fn() } as unknown as HTMLElement
    const last = { focus: vi.fn() } as unknown as HTMLElement
    const dialog = {
      querySelectorAll: vi.fn(() => [first, last]),
      focus: vi.fn(),
    } as unknown as HTMLElement
    const event = keyboardEvent('Tab', true)

    handleDialogKeyDown(event, dialog, dialog, vi.fn())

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


describe('Property dialog pointer interactions', () => {
  it('opens the details dialog from the property trigger', () => {
    const setOpen = vi.fn()
    vi.mocked(useState).mockReturnValue([false, setOpen])
    const element = Space({
      space: SPACES[propertyIndex],
      index: propertyIndex,
      side: 'bottom',
      style: {},
      game: state(),
    })
    const trigger = findElement(element, (child) => child.props.className === 'space__details-trigger')

    expect(trigger).toBeDefined()
    trigger?.props.onClick?.(undefined as never)
    expect(setOpen).toHaveBeenCalledWith(true)
  })

  it('closes the dialog from its close button and backdrop', () => {
    const onClose = vi.fn()
    const dialog = PropertyDialog({
      space: SPACES[propertyIndex] as Extract<typeof SPACES[number], { type: 'property' | 'railroad' | 'utility' }>,
      index: propertyIndex,
      game: state(),
      onClose,
      dialogRef: { current: null } as React.RefObject<HTMLElement | null>,
    })
    const close = findElement(dialog, (child) => child.props.className === 'space-dialog__close')
    const backdrop = findElement(dialog, (child) => child.props.className === 'space-dialog__backdrop')

    close?.props.onClick?.(undefined as never)
    expect(onClose).toHaveBeenCalledOnce()
    backdrop?.props.onClick?.(undefined as never)
    expect(onClose).toHaveBeenCalledTimes(2)
  })
})


describe('Property dialog mobile sheet gestures', () => {
  it('moves to a neighbour on a deliberate sideways swipe only', () => {
    expect(getSwipeStep(100, 200, 110, 100)).toBe(1)
    expect(getSwipeStep(100, 100, 110, 200)).toBe(-1)
    expect(getSwipeStep(100, 100, 110, 140)).toBeNull()
    expect(getSwipeStep(100, 100, 190, 180)).toBeNull()
  })

  it('finds the nearest property in both directions and goes round the board', () => {
    const spaces = getEdition('usa').spaces.map(({ space }) => space)
    expect(getNeighbourProperty(spaces, 1, 1)).toBe(3)
    expect(getNeighbourProperty(spaces, 1, -1)).toBe(39)
    expect(getNeighbourProperty(spaces, 39, 1)).toBe(1)
    expect(getNeighbourProperty(spaces, 11, -1)).toBe(9)
  })

  it('dismisses on a deliberate downward swipe at the top of the sheet', () => {
    expect(shouldDismissDialogOnSwipe(100, 40, 210, 45, 0)).toBe(true)
  })

  it('does not dismiss on a short or predominantly horizontal gesture', () => {
    expect(shouldDismissDialogOnSwipe(100, 40, 160, 45, 0)).toBe(false)
    expect(shouldDismissDialogOnSwipe(100, 40, 220, 150, 0)).toBe(false)
  })

  it('does not dismiss while the dialog content is scrolled', () => {
    expect(shouldDismissDialogOnSwipe(100, 40, 220, 45, 12)).toBe(false)
  })

  it('renders the mobile sheet grabber without replacing the existing dialog content', () => {
    vi.mocked(useState).mockReturnValue([true, vi.fn()])
    const markup = renderSpace(state())
    expect(markup).toContain('space-dialog__grabber')
    expect(markup).toContain('space-dialog__facts')
    expect(markup).toContain('space-dialog__rent-table')
    expect(markup).toContain('space-dialog__close')
    expect(markup).toContain('aria-modal="true"')
  })
})
