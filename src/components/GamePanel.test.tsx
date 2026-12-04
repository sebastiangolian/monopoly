import * as React from 'react'
import { readFileSync } from 'node:fs'
import gamePanelSource from './GamePanel.tsx?raw'
import { useState } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import App from '../App'
import GamePanel from './GamePanel'
import { getDictionary } from '../i18n'
import Setup from './Setup'
import { SPACES, unmortgageCost } from '../board/spaces'
import { getEdition } from '../editions'
import { createGame, MAX_HOTELS } from '../game/rules'
import type { GameState } from '../game/state'

vi.mock('react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react')>()
  return { ...actual, useState: vi.fn((initial: unknown) => [initial, vi.fn()]), useEffect: vi.fn(), useLayoutEffect: vi.fn(), useRef: vi.fn(() => ({ current: null })) }
})

function findElement(
  node: React.ReactNode,
  predicate: (element: React.ReactElement<any>) => boolean,
): React.ReactElement<any> | undefined {
  let found: React.ReactElement<any> | undefined
  React.Children.forEach(node, (child) => {
    if (!React.isValidElement(child) || found) return
    const element = child as React.ReactElement<any>
    if (predicate(element)) {
      found = element
      return
    }
    found = findElement(element.props.children, predicate)
  })
  return found
}

function renderPanel(game: GameState, canPayDebt: boolean, isBankAuction = false, language: 'en' | 'pl' | 'es' = 'en', computerActionsPaused = false) {
  return renderToStaticMarkup(
    <GamePanel
      game={game}
      language={language}
      computerActionsPaused={computerActionsPaused}
      onToggleComputerActionsPaused={vi.fn()}
  onSkipToHumanTurn={vi.fn()}
  canSkipToHumanTurn
      spaceName={getEdition(game.editionId).spaces[game.players[game.current].position].space.name}
      isBankAuction={isBankAuction}
      canBuy={false}
      canPayBail={false}
      canPayDebt={canPayDebt}
      canUseJailCard={false}
      onRoll={vi.fn()}
      onPayBail={vi.fn()}
      onPayDebt={vi.fn()}
      onDeclareBankruptcy={vi.fn()}
      onUseJailCard={vi.fn()}
      onRollForDoubles={vi.fn()}
      onBuy={vi.fn()}
      onPass={vi.fn()}
      onAuctionBid={vi.fn()}
      onAuctionDropOut={vi.fn()}
      onEndTurn={vi.fn()}
      onMortgage={vi.fn()}
      onUnmortgage={vi.fn()}
      onBuildHouse={vi.fn()}
      onBuildHotel={vi.fn()}
      onSellBuilding={vi.fn()}
      onNewGame={vi.fn()}
      onRestart={vi.fn()}
    />,
  )
}

describe('Game log', () => {
  it('shows every recorded action in chronological order with player names and amounts, independent of active turn', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      current: 1,
      events: [
        { id: 1, turn: 1, actorId: null, type: 'gameStarted', playerIds: [0, 1] },
        { id: 2, turn: 1, actorId: 0, type: 'diceRolled', dice: [2, 3], total: 5, doubles: false, context: 'turn' },
        { id: 3, turn: 1, actorId: 0, type: 'rentPaid', propertyIndex: SPACES.findIndex((space) => space.name === 'Baltic Avenue'), debtorId: 0, creditorId: 1, amount: 50, paid: 50, unpaid: 0 },
        { id: 4, turn: 1, actorId: 1, type: 'propertyPurchased', propertyIndex: SPACES.findIndex((space) => space.name === 'Boardwalk'), price: 400 },
      ],
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('Game log')
    expect(markup).toContain('4 events')
    expect(markup).toContain('Ann rolled 2 + 3 = 5')
    expect(markup).toContain('Ann paid $50 rent to Bob for Baltic Avenue')
    expect(markup).toContain('Bob bought Boardwalk for $400')
    expect(markup.indexOf('Game started with Ann, Bob')).toBeLessThan(markup.indexOf('Ann rolled 2 + 3 = 5'))
    expect(markup.indexOf('Ann rolled 2 + 3 = 5')).toBeLessThan(markup.indexOf('Ann paid $50 rent to Bob'))
    expect(markup).toContain('Turn 1 · #4')
  })

  it('shows both dice and their total accessibly, including doubles during a Jail attempt', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      phase: 'jail',
      dice: [4, 4],
      players: base.players.map((player) => player.id === 0
        ? { ...player, inJail: true, jailAttempts: 1 }
        : player),
      events: [
        ...(base.events ?? []),
        { id: 2, turn: 1, actorId: 0, type: 'diceRolled', dice: [4, 4], total: 8, doubles: true, context: 'jail' },
        { id: 3, turn: 1, actorId: 0, type: 'jail', action: 'releasedByDoubles', reason: 'doubles', attempt: 1 },
      ],
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('aria-label="Dice rolled: 4 and 4, total 8, doubles"')
    expect(markup).toContain('aria-hidden="true">4')
    expect(markup).toContain('aria-hidden="true">4')
    expect(markup).toContain('= 8 (doubles)')
    expect(markup).toContain('Ann rolled 4 + 4 = 8 (doubles) (In Jail).')
  })

  it('shows an empty state for legacy games without event history', () => {
    const game = { ...createGame(['Ann', 'Bob']) }
    delete (game as { events?: GameState['events'] }).events
    expect(renderPanel(game, false)).toContain('No recorded actions yet.')
  })
})

describe('computer action pause controls', () => {
  it('exposes an accessible pause action and a resumable paused status without changing game state', () => {
    const game = createGame(['Ann', 'Bob'])
    const active = renderPanel(game, false)
    expect(active).toContain('Pause computer</button>')
    expect(active).toContain('aria-pressed="false"')

    const paused = renderPanel(game, false, false, 'en', true)
    expect(paused).toContain('Resume computer</button>')
    expect(paused).toContain('aria-pressed="true"')
    expect(paused).toContain('Computer actions are paused. Resume to continue.')
  })
})

describe('skip to human turn control', () => {
  it('shows the skip action when a computer actor is active', () => {
    const markup = renderPanel(createGame(['Ann', 'Bob']), false)
    expect(markup).toContain('Skip to my turn</button>')
  })
})

describe('mobile computer turn controls', () => {
  it('keeps speed, pause and skip controls reachable in the fixed phone action bar', () => {
    const base = createGame(['Bot', 'Ann'])
    const game: GameState = {
      ...base,
      players: base.players.map((player) => player.id === 0
        ? { ...player, controller: 'computer' as const }
        : player),
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('class="mobile-action-bar mobile-action-bar--computer"')
    expect(markup).toContain('id="mobile-computer-turn-speed"')
    expect(markup).toContain('aria-label="Computer turn speed"')
    expect(markup).toContain('Pause computer</button>')
    expect(markup).toContain('Skip to my turn</button>')
  })
})

describe('mobile game panel navigation', () => {
  it('exposes Game, Players, Properties and Log tabs while keeping turn actions available', () => {
    const markup = renderPanel(createGame(['Ann', 'Bob']), false)

    expect(markup).toContain('role="tablist"')
    expect(markup).toContain('id="mobile-tab-game"')
    expect(markup).toContain('id="mobile-tab-players"')
    expect(markup).toContain('id="mobile-tab-properties"')
    expect(markup).toContain('id="mobile-tab-log"')
    expect(markup).toContain('aria-selected="true"')
    expect(markup).toContain('aria-controls="mobile-players-panel"')
    expect(markup).toContain('aria-controls="mobile-properties-panel"')
    expect(markup).toContain('aria-controls="mobile-log-panel"')
    expect(markup).toContain('id="mobile-players-panel" role="tabpanel"')
    expect(markup).toContain('id="mobile-properties-panel" role="tabpanel"')
    expect(markup).toContain('id="mobile-log-panel" role="tabpanel"')
    expect(markup).toContain('class="mobile-action-bar"')
    expect(markup).toContain('Roll dice</button>')
  })
})


describe('Stage 41 shared game navigation', () => {
  it('exposes accessible Game, Players, Properties and Log panels on desktop and phones', () => {
    const markup = renderPanel(createGame(['Ann', 'Bob']), false)
    expect(markup).toContain('id="mobile-game-panel" role="tabpanel"')
    expect(markup).toContain('aria-controls="mobile-game-panel"')
    expect(markup).toContain('aria-controls="mobile-players-panel"')
    expect(markup).toContain('aria-controls="mobile-properties-panel"')
    expect(markup).toContain('aria-controls="mobile-log-panel"')
    expect(markup).toContain('class="panel__navigation-actions"')
    expect(markup).toContain('role="tablist"')
  })

  it('shows Trade only for an active human proposer and exposes Restart', () => {
    const humanMarkup = renderPanel(createGame(['Ann', 'Bob']), false)
    expect(humanMarkup).toContain('class="panel__navigation-trade"')
    expect(humanMarkup).toContain('>Restart</button>')

    const base = createGame(['Ann', 'Bot'])
    const computerGame: GameState = {
      ...base,
      players: base.players.map((player) => player.id === 0 ? { ...player, controller: 'computer' as const } : player),
    }
    const computerMarkup = renderPanel(computerGame, false)
    expect(computerMarkup).not.toContain('class="panel__navigation-trade"')
  })

  it('offers New game from navigation after the game is over', () => {
    const game: GameState = { ...createGame(['Ann', 'Bob']), phase: 'gameOver', winnerId: 0 }
    const markup = renderPanel(game, false)
    expect(markup).toContain('>New game</button>')
    expect(markup).not.toContain('>Restart</button>')
  })
})

describe('mobile tab interaction and accessibility regressions', () => {
  it('updates the selected tab when a player chooses Players, Properties or Log', () => {
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    const setTab = vi.fn()
    vi.mocked(useState).mockImplementation(((initial: unknown) => [
      initial === 'game' ? 'game' : initial,
      setTab,
    ]) as unknown as typeof useState)
    try {
      const tree = GamePanel({
        game: createGame(['Ann', 'Bob']), spaceName: 'GO', canBuy: false,
        canPayBail: false, canPayDebt: false, canUseJailCard: false,
        onRoll: vi.fn(), onPayBail: vi.fn(), onPayDebt: vi.fn(), onDeclareBankruptcy: vi.fn(),
        onUseJailCard: vi.fn(), onRollForDoubles: vi.fn(), onBuy: vi.fn(), onPass: vi.fn(),
        onAuctionBid: vi.fn(), onAuctionDropOut: vi.fn(), onEndTurn: vi.fn(),
        onMortgage: vi.fn(), onUnmortgage: vi.fn(), onBuildHouse: vi.fn(), onBuildHotel: vi.fn(),
        onSellBuilding: vi.fn(), onNewGame: vi.fn(), onRestart: vi.fn(),
      })
      for (const [id, tab] of [
        ['mobile-tab-players', 'players'],
        ['mobile-tab-properties', 'properties'],
        ['mobile-tab-log', 'log'],
      ] as const) {
        const button = findElement(tree, (element) => element.type === 'button' && element.props.id === id)
        expect(button).toBeDefined()
        button?.props.onClick()
        expect(setTab).toHaveBeenLastCalledWith(tab)
      }
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('supports ArrowLeft, ArrowRight, Home and End with roving tab focus', () => {
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    const setTab = vi.fn()
    vi.mocked(useState).mockImplementation(((initial: unknown) => [initial, setTab]) as unknown as typeof useState)
    const tabIds = ['mobile-tab-game', 'mobile-tab-players', 'mobile-tab-properties', 'mobile-tab-log']
    const focused: string[] = []
    const tabs = tabIds.map((id) => ({ id, focus: () => focused.push(id) }))
    const preventDefault = vi.fn()
    try {
      const tree = GamePanel({
        game: createGame(['Ann', 'Bob']), spaceName: 'GO', canBuy: false,
        canPayBail: false, canPayDebt: false, canUseJailCard: false,
        onRoll: vi.fn(), onPayBail: vi.fn(), onPayDebt: vi.fn(), onDeclareBankruptcy: vi.fn(),
        onUseJailCard: vi.fn(), onRollForDoubles: vi.fn(), onBuy: vi.fn(), onPass: vi.fn(),
        onAuctionBid: vi.fn(), onAuctionDropOut: vi.fn(), onEndTurn: vi.fn(),
        onMortgage: vi.fn(), onUnmortgage: vi.fn(), onBuildHouse: vi.fn(), onBuildHotel: vi.fn(),
        onSellBuilding: vi.fn(), onNewGame: vi.fn(), onRestart: vi.fn(),
      })
      const nav = findElement(tree, (element) => element.type === 'nav' && element.props.role === 'tablist')
      expect(nav).toBeDefined()
      for (const [key, index, value] of [
        ['ArrowRight', 1, 'players'],
        ['ArrowLeft', 3, 'log'],
        ['Home', 0, 'game'],
        ['End', 3, 'log'],
      ] as const) {
        nav?.props.onKeyDown({
          key, target: tabs[0],
          currentTarget: { querySelectorAll: () => tabs },
          preventDefault,
        })
        expect(setTab).toHaveBeenLastCalledWith(value)
        expect(focused.at(-1)).toBe(tabIds[index])
      }
      expect(preventDefault).toHaveBeenCalledTimes(4)
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('keeps tab panels explicitly labelled and exposes only one selected tab in the default state', () => {
    const tree = GamePanel({
      game: createGame(['Ann', 'Bob']), spaceName: 'GO', canBuy: false,
      canPayBail: false, canPayDebt: false, canUseJailCard: false,
      onRoll: vi.fn(), onPayBail: vi.fn(), onPayDebt: vi.fn(), onDeclareBankruptcy: vi.fn(),
      onUseJailCard: vi.fn(), onRollForDoubles: vi.fn(), onBuy: vi.fn(), onPass: vi.fn(),
      onAuctionBid: vi.fn(), onAuctionDropOut: vi.fn(), onEndTurn: vi.fn(),
      onMortgage: vi.fn(), onUnmortgage: vi.fn(), onBuildHouse: vi.fn(), onBuildHotel: vi.fn(),
      onSellBuilding: vi.fn(), onNewGame: vi.fn(), onRestart: vi.fn(),
    })
    const tabs: React.ReactElement<any>[] = []
    React.Children.forEach(findElement(tree, (element) => element.type === 'nav')?.props.children,
      (child) => { if (React.isValidElement(child)) tabs.push(child as React.ReactElement<any>) })
    expect(tabs.filter((tab) => tab.props['aria-selected'] === true)).toHaveLength(1)
    expect(tabs.filter((tab) => tab.props.tabIndex === 0)).toHaveLength(1)
    for (const id of ['mobile-players-panel', 'mobile-properties-panel', 'mobile-log-panel']) {
      const panel = findElement(tree, (element) => element.props.id === id)
      expect(panel?.props.role).toBe('tabpanel')
      expect(panel?.props.tabIndex).toBe(0)
      expect(panel?.props['aria-labelledby']).toBe(id.replace('-panel', '').replace('mobile-', 'mobile-tab-'))
    }
  })
})



describe('mobile modal focus management regressions', () => {
  const component = gamePanelSource

  it('contains keyboard and programmatic focus, and restores focus only after a dialog closes', () => {
    expect(component).toContain("querySelector<HTMLElement>('[data-dialog-initial-focus]')")
    expect(component).toContain('focusable()[0] ?? activeDialog')
    expect(component).toContain("document.addEventListener('focusin', handleFocusIn)")
    expect(component).toContain("document.removeEventListener('focusin', handleFocusIn)")
    expect(component).toContain("if (event.key !== 'Tab') return")
    expect(component).toContain('event.shiftKey && document.activeElement === first')
    expect(component).toContain('!event.shiftKey && document.activeElement === last')
    expect(component).toContain("event.stopPropagation()")
    expect(component).toContain("document.addEventListener('keydown', handleKeyDown)")
    expect(component).toContain("document.removeEventListener('keydown', handleKeyDown)")
    expect(component).toContain('const dialogWasDismissed = !activeDialog.isConnected')
    expect(component).toContain('if (trigger?.isConnected) trigger.focus()')
    expect(component).toContain('else if (panelRef.current?.isConnected) panelRef.current.focus()')
  })
})

describe('mobile gameplay action regression', () => {
  it('keeps the active turn action wired when switching to the Players tab', () => {
    const onRoll = vi.fn()
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    vi.mocked(useState).mockImplementation(((initial: unknown) => [initial, vi.fn()]) as unknown as typeof useState)
    try {
      const tree = GamePanel({
        game: createGame(['Ann', 'Bob']), spaceName: 'GO', canBuy: false,
        canPayBail: false, canPayDebt: false, canUseJailCard: false,
        onRoll, onPayBail: vi.fn(), onPayDebt: vi.fn(), onDeclareBankruptcy: vi.fn(),
        onUseJailCard: vi.fn(), onRollForDoubles: vi.fn(), onBuy: vi.fn(), onPass: vi.fn(),
        onAuctionBid: vi.fn(), onAuctionDropOut: vi.fn(), onEndTurn: vi.fn(),
        onMortgage: vi.fn(), onUnmortgage: vi.fn(), onBuildHouse: vi.fn(), onBuildHotel: vi.fn(),
        onSellBuilding: vi.fn(), onNewGame: vi.fn(), onRestart: vi.fn(),
      })
      const roll = findElement(tree, (element) =>
        element.type === 'button' && element.props.children === 'Roll dice',
      )
      expect(roll).toBeDefined()
      roll?.props.onClick()
      expect(onRoll).toHaveBeenCalledOnce()
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })
})

describe('responsive gameplay layout regressions', () => {
  const css = readFileSync(new URL('../index.css', import.meta.url), 'utf8')

  it('preserves the portrait phone stack, four-tab navigation and fixed action bar', () => {
    expect(css).toMatch(/@media \(max-width: 599px\)\s*\{[\s\S]*?\.game-layout\s*\{[\s\S]*?flex-direction: column/)
    expect(css).toMatch(/\.mobile-panel-tabs\s*\{[\s\S]*?display: grid/)
    expect(css).toMatch(/\.mobile-action-bar\s*\{[\s\S]*?display: none/)
    expect(css).toMatch(/@media \(max-width: 599px\)\s*\{[\s\S]*?\.mobile-action-bar\s*\{[\s\S]*?position: fixed/)
    expect(css).toContain(".panel[data-mobile-tab-active='game'] > [data-mobile-tab='players']")
    expect(css).toContain(".panel[data-mobile-tab-active='players'] > :not(.mobile-panel-tabs):not([data-mobile-tab='players']):not(.mobile-action-bar)")
    expect(css).toContain(".panel[data-mobile-tab-active='properties'] > :not(.mobile-panel-tabs):not([data-mobile-tab='properties']):not(.mobile-action-bar)")
    expect(css).toContain(".panel[data-mobile-tab-active='log'] > :not(.mobile-panel-tabs):not([data-mobile-tab='log']):not(.mobile-action-bar)")
  })

  it('places board left and panel right in landscape and constrains document scrolling', () => {
    expect(css).toContain('@media (orientation: landscape) and (min-width: 480px) and (max-width: 1024px) and (max-height: 900px)')
    expect(css).toMatch(/\.game-layout\s*\{[\s\S]*?grid-template-columns: minmax\(0, min\(68dvh, 52vw\)\) minmax\(0, 1fr\)/)
    expect(css).toMatch(/html,\s*body,\s*#root\s*\{[\s\S]*?height: 100%;[\s\S]*?overflow: hidden/)
    expect(css).toMatch(/\.game-layout__panel\s*\{[\s\S]*?overflow-x: hidden;[\s\S]*?overflow-y: auto/)
    expect(css).toMatch(/\.board-viewport__stage\s*\{[\s\S]*?min-height: 0/)
  })

  it('keeps a compact action bar on short landscape phones while avoiding document scroll', () => {
    expect(css).toContain('@media (orientation: landscape) and (min-width: 480px) and (max-width: 599px) and (max-height: 450px)')
    expect(css).toMatch(/\.mobile-action-bar\s*\{[\s\S]*?display: grid !important/)
    expect(css).toMatch(/\.mobile-action-bar__actions\s*\{[\s\S]*?flex-wrap: wrap/)
  })
})

describe('Manage properties panel', () => {
  it('lists owned properties with prices, mortgage values, status and actions', () => {
    const base = createGame(['Ann', 'Bob'])
    const property = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const railroad = SPACES.findIndex((space) => space.type === 'railroad')
    const game: GameState = { ...base, owners: { [property]: 0, [railroad]: 0 }, mortgaged: [railroad] }
    const markup = renderPanel(game, false)
    expect(markup).toContain('Manage properties — Ann')
    expect(markup).toContain('Baltic Avenue')
    expect(markup).toContain('<dt>Purchase price:</dt><dd>$60</dd>')
    expect(markup).toContain('<dt>Mortgage value:</dt><dd>$30</dd>')
    expect(markup).toContain('Status: 0 of 4 houses')
    expect(markup).toContain('Mortgaged')
  })

  it('offers selling developed streets to the debtor during debt resolution', () => {
    const base = createGame(['Ann', 'Bob'])
    const baltic = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const oriental = SPACES.findIndex((space) => space.name === 'Oriental Avenue')
    const game: GameState = {
      ...base,
      current: 1,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 100 },
      owners: { [baltic]: 0, [oriental]: 0 },
      buildings: { [baltic]: 2, [oriental]: 2 },
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 0 } : player),
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('Sell building — $25')
    expect(markup).toContain('Mortgage')
    expect(markup).toContain('Settle debt — $100')
  })

  it('does not offer a sale action for undeveloped properties during debt resolution', () => {
    const base = createGame(['Ann', 'Bob'])
    const baltic = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const game: GameState = {
      ...base,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 100 },
      owners: { [baltic]: 0 },
    }
    expect(renderPanel(game, false)).not.toContain('Sell building')
  })

  it('shows the debtor properties during debt resolution, not the interrupted active player', () => {
    const base = createGame(['Ann', 'Bob'])
    const baltic = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const oriental = SPACES.findIndex((space) => space.name === 'Oriental Avenue')
    const game: GameState = {
      ...base,
      current: 1,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 25 },
      owners: { [baltic]: 0, [oriental]: 1 },
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 0 } : player),
    }
    const markup = renderPanel(game, false)
    const propertiesPanel = markup.slice(markup.indexOf('Manage properties — Ann'), markup.indexOf('</section>', markup.indexOf('Manage properties — Ann')))
    expect(propertiesPanel).toContain('Baltic Avenue')
    expect(propertiesPanel).not.toContain('Oriental Avenue')
    expect(propertiesPanel).toContain('Mortgage</button>')
  })
})


describe('Manage properties house-building actions', () => {
  const baltic = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
  const mediterranean = SPACES.findIndex((space) => space.name === 'Mediterranean Avenue')

  function ownedBrownGroup() {
    const base = createGame(['Ann', 'Bob'])
    return {
      ...base,
      owners: { [baltic]: 0, [mediterranean]: 0 },
    } satisfies GameState
  }

  it('shows bank supply, current development and the next house cost', () => {
    const base = ownedBrownGroup()
    const game: GameState = {
      ...base,
      buildings: { [Math.min(baltic, mediterranean)]: 1 },
    }

    const markup = renderPanel(game, false)

    expect(markup).toContain('Bank house supply: 31 of 32 available')
    expect(markup).toContain('<dt>Development:</dt><dd>1 of 4 houses</dd>')
    expect(markup).toContain('<dt>Development:</dt><dd>0 of 4 houses</dd>')
    expect(markup).toContain('<dt>House cost:</dt><dd>$50</dd>')
    expect(markup).toContain('Build house — $50')
  })

  it('shows hotel bank supply, hotel development and the upgrade cost', () => {
    const base = ownedBrownGroup()
    const game: GameState = {
      ...base,
      buildings: { [baltic]: 4, [mediterranean]: 'hotel' },
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain(`Bank hotel supply: ${MAX_HOTELS - 1} of ${MAX_HOTELS} available`)
    expect(markup).toContain('<dt>Development:</dt><dd>4 of 4 houses</dd>')
    expect(markup).toContain('<dt>Development:</dt><dd>Hotel</dd>')
    expect(markup).toContain('<dt>Hotel upgrade cost:</dt><dd>$50</dd>')
    expect(markup).toContain('Build hotel — $50')
  })

  it('enables hotel upgrades only for a fully developed owned group with cash and hotel supply', () => {
    const base = ownedBrownGroup()
    const fullyDeveloped = renderPanel({
      ...base,
      buildings: { [baltic]: 4, [mediterranean]: 4 },
    }, false)
    const button = fullyDeveloped.match(/<button[^>]*>Build hotel — \$50<\/button>/)?.[0]
    expect(button).toBeDefined()
    expect(button).not.toContain('disabled')

    const noCash = renderPanel({
      ...base,
      buildings: { [baltic]: 4, [mediterranean]: 4 },
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 0 } : player),
    }, false)
    const noSupply = renderPanel({
      ...base,
      buildings: {
        [baltic]: 4,
        [mediterranean]: 4,
        ...Object.fromEntries(SPACES.map((space, index) => ({ space, index }))
          .filter(({ space, index }) => space.type === 'property' && index !== baltic && index !== mediterranean)
          .slice(0, MAX_HOTELS)
          .map(({ index }) => [index, 'hotel'])),
      },
    }, false)
    const incomplete = renderPanel(base, false)
    const mortgaged = renderPanel({
      ...base,
      buildings: { [baltic]: 4, [mediterranean]: 4 },
      mortgaged: [mediterranean],
    }, false)
    const wrongPhase = renderPanel({
      ...base,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 25 },
      buildings: { [baltic]: 4, [mediterranean]: 4 },
    }, false)
    expect(noCash).toContain('Not enough cash to build a hotel')
    expect(noSupply).toContain('The bank has no hotels available')
    expect(noSupply).toContain('Bank hotel supply: 0 of 12 available')
    expect(incomplete).toContain('Every street in the colour group must have four houses or a hotel')
    expect(mortgaged).toContain('You must own every property in the colour group and none may be mortgaged')
    expect(wrongPhase).toContain('Hotels can only be built during your own turn')
  })

  it('enables building for a complete unmortgaged group on the active player turn', () => {
    const markup = renderPanel(ownedBrownGroup(), false)
    const button = markup.match(/<button[^>]*>Build house — \$50<\/button>/)?.[0]

    expect(button).toBeDefined()
    expect(button).not.toContain('disabled')
  })

  it('disables building when the group is incomplete or contains a mortgage', () => {
    const base = ownedBrownGroup()
    const incomplete = renderPanel({
      ...base,
      owners: { [baltic]: 0 },
    }, false)
    const mortgaged = renderPanel({
      ...base,
      mortgaged: [mediterranean],
    }, false)

    expect(incomplete.match(/<button[^>]*>Build house — \$50<\/button>/)?.[0]).toContain('disabled')
    expect(mortgaged.match(/<button[^>]*>Build house — \$50<\/button>/)?.[0]).toContain('disabled')
  })

  it('disables building when cash, even-building or bank supply rules prevent it', () => {
    const base = ownedBrownGroup()
    const noCash = renderPanel({
      ...base,
      players: base.players.map((player, index) => index === 0 ? { ...player, cash: 0 } : player),
    }, false)
    const uneven = renderPanel({
      ...base,
      buildings: { [Math.min(baltic, mediterranean)]: 1 },
    }, false)
    const noSupply = renderPanel({
      ...base,
      buildings: Object.fromEntries(
        SPACES.map((space, index) => ({ space, index }))
          .filter(({ space, index }) => space.type === 'property' && index !== baltic && index !== mediterranean)
          .slice(0, 8)
          .map(({ index }) => [index, 4]),
      ),
    }, false)

    expect(noCash).toContain('Not enough cash to build a house')
    expect(uneven).toContain('Build evenly across the colour group')
    expect(noSupply).toContain('The bank has no houses available')
    expect(noSupply).toContain('Bank house supply: 0 of 32 available')
  })

  it('disables building during another player\'s debt phase', () => {
    const base = ownedBrownGroup()
    const game: GameState = {
      ...base,
      phase: 'debt',
      current: 1,
      debt: { debtorId: 0, creditorId: 1, amount: 25 },
    }
    const markup = renderPanel(game, false)
    const button = markup.match(/<button[^>]*>Build house — \$50<\/button>/)?.[0]

    expect(button).toContain('disabled')
  })

  it('disables hotel upgrades for an existing hotel and an off-turn owner', () => {
    const base = ownedBrownGroup()
    const alreadyHotel = renderPanel({
      ...base,
      buildings: { [baltic]: 'hotel', [mediterranean]: 4 },
    }, false)
    const offTurn = renderPanel({
      ...base,
      current: 1,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 25 },
      buildings: { [baltic]: 4, [mediterranean]: 4 },
    }, false)
    expect(alreadyHotel).toContain('This property already has a hotel')
    expect(offTurn).toContain('Hotels can only be built during your own turn')
  })

  it('calls the hotel upgrade action with the selected property index', () => {
    const game: GameState = {
      ...ownedBrownGroup(),
      buildings: { [baltic]: 4, [mediterranean]: 4 },
    }
    const onBuildHotel = vi.fn()
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    vi.mocked(useState).mockImplementation(((initial: unknown) => [initial, vi.fn()]) as unknown as typeof useState)
    try {
      const tree = GamePanel({
        game,
        spaceName: 'GO',
        canBuy: false,
        canPayBail: false,
        canPayDebt: false,
        canUseJailCard: false,
        onRoll: vi.fn(),
        onPayBail: vi.fn(),
        onPayDebt: vi.fn(),
        onDeclareBankruptcy: vi.fn(),
        onUseJailCard: vi.fn(),
        onRollForDoubles: vi.fn(),
        onBuy: vi.fn(),
        onPass: vi.fn(),
        onAuctionBid: vi.fn(),
        onAuctionDropOut: vi.fn(),
        onEndTurn: vi.fn(),
        onMortgage: vi.fn(),
        onUnmortgage: vi.fn(),
        onBuildHouse: vi.fn(),
        onBuildHotel,
        onSellBuilding: vi.fn(),
        onNewGame: vi.fn(),
        onRestart: vi.fn(),
      })
      const button = findElement(tree, (element) =>
        element.type === 'button' &&
        React.Children.toArray(element.props.children).join('').trim() === 'Build hotel — $50',
      )
      expect(button).toBeDefined()
      expect(button?.props.disabled).toBe(false)
      button?.props.onClick?.()
      expect(onBuildHotel).toHaveBeenCalledOnce()
      expect(onBuildHotel).toHaveBeenCalledWith(Math.min(baltic, mediterranean))
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('calls the build action with the selected property index', () => {
    const game = ownedBrownGroup()
    const onBuildHouse = vi.fn()
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    vi.mocked(useState).mockImplementation(((initial: unknown) => [initial, vi.fn()]) as unknown as typeof useState)
    try {
      const tree = GamePanel({
        game,
        spaceName: 'GO',
        canBuy: false,
        canPayBail: false,
        canPayDebt: false,
        canUseJailCard: false,
        onRoll: vi.fn(),
        onPayBail: vi.fn(),
        onPayDebt: vi.fn(),
        onDeclareBankruptcy: vi.fn(),
        onUseJailCard: vi.fn(),
        onRollForDoubles: vi.fn(),
        onBuy: vi.fn(),
        onPass: vi.fn(),
        onAuctionBid: vi.fn(),
        onAuctionDropOut: vi.fn(),
        onEndTurn: vi.fn(),
        onMortgage: vi.fn(),
        onUnmortgage: vi.fn(),
        onBuildHouse,
      onBuildHotel: vi.fn(),
      onSellBuilding: vi.fn(),
        onNewGame: vi.fn(),
        onRestart: vi.fn(),
      })
      const button = findElement(tree, (element) =>
        element.type === 'button' &&
        React.Children.toArray(element.props.children).join('').trim() === 'Build house — $50',
      )

      expect(button).toBeDefined()
      expect(button?.props.disabled).toBe(false)
      button?.props.onClick?.()
      expect(onBuildHouse).toHaveBeenCalledOnce()
      expect(onBuildHouse).toHaveBeenCalledWith(Math.min(baltic, mediterranean))
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })
})

describe('Manage properties mortgage actions', () => {
  it('calls the mortgage action with the selected owned space', () => {
    const base = createGame(['Ann', 'Bob'])
    const index = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const game: GameState = { ...base, owners: { [index]: 0 } }
    const onMortgage = vi.fn()
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    const state: boolean[] = []
    let stateIndex = 0
    vi.mocked(useState).mockImplementation(((initial: unknown) => {
      const currentIndex = stateIndex++
      state[currentIndex] ??= initial as boolean
      return [
        state[currentIndex],
        (next: boolean | ((previous: boolean) => boolean)) => {
          state[currentIndex] = typeof next === 'function' ? next(state[currentIndex]) : next
        },
      ]
    }) as unknown as typeof useState)
    try {
      stateIndex = 0
      const tree = GamePanel({
        game,
        spaceName: 'GO',
        canBuy: false,
        canPayBail: false,
        canPayDebt: false,
        canUseJailCard: false,
        onRoll: vi.fn(),
        onPayBail: vi.fn(),
        onPayDebt: vi.fn(),
        onDeclareBankruptcy: vi.fn(),
        onUseJailCard: vi.fn(),
        onRollForDoubles: vi.fn(),
        onBuy: vi.fn(),
        onPass: vi.fn(),
        onAuctionBid: vi.fn(),
        onAuctionDropOut: vi.fn(),
        onEndTurn: vi.fn(),
        onMortgage,
        onUnmortgage: vi.fn(),
        onBuildHouse: vi.fn(),
        onBuildHotel: vi.fn(),
        onSellBuilding: vi.fn(),
        onNewGame: vi.fn(),
        onRestart: vi.fn(),
      })
      const mortgageButton = findElement(
        tree,
        (element) => element.type === 'button' && element.props.children === 'Mortgage',
      )
      expect(mortgageButton).toBeDefined()
      mortgageButton?.props.onClick?.()
      expect(onMortgage).toHaveBeenCalledOnce()
      expect(onMortgage).toHaveBeenCalledWith(index)
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('does not show property management during phases where mortgaging is forbidden', () => {
    const base = createGame(['Ann', 'Bob'])
    const index = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const game: GameState = { ...base, phase: 'decision', owners: { [index]: 0 } }
    const markup = renderPanel(game, false)
    expect(markup).toContain('Manage properties — Ann')
    expect(markup).toMatch(/<button type="button" disabled=""[^>]*>Mortgage<\/button>/)
  })

  it('shows an empty state when the active player owns no purchasable spaces', () => {
    const markup = renderPanel(createGame(['Ann', 'Bob']), false)
    expect(markup).toContain('Manage properties — Ann')
    expect(markup).toContain('No purchasable properties owned.')
  })
})

describe('GamePanel payment queue', () => {
  it('identifies the off-turn debtor, creditor, interrupted turn and ordered obligations', () => {
    const base = createGame(['Ann', 'Bob', 'Cara', 'Dan'])
    const game: GameState = {
      ...base,
      current: 0,
      phase: 'debt',
      debt: { debtorId: 2, creditorId: 0, amount: 25 },
      pendingPayments: [
        { debtorId: 3, creditorId: 0, amount: 40 },
        { debtorId: 1, creditorId: 0, amount: 15 },
      ],
      players: base.players.map((player) => player.id === 2 ? { ...player, cash: 0 } : player),
    }

    const markup = renderPanel(game, false)

    expect(markup).toContain('Next player required to act:')
    expect(markup).toContain('Cara</strong> must resolve')
    expect(markup).toContain('Interrupted turn:</strong> Ann')
    expect(markup).toContain('Debtor:</strong> Cara')
    expect(markup).toContain('Creditor:</strong> Ann')
    expect(markup).toContain('Outstanding amount:</strong> $25')
    expect(markup.indexOf('Cara</strong> pays Ann — $25')).toBeLessThan(
      markup.indexOf('Dan</strong> pays Ann — $40'),
    )
    expect(markup.indexOf('Dan</strong> pays Ann — $40')).toBeLessThan(
      markup.indexOf('Bob</strong> pays Ann — $15'),
    )
  })

  it('enables settlement only when the current debtor can cover the outstanding amount', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      phase: 'debt',
      debt: { debtorId: 1, creditorId: 0, amount: 50 },
      players: base.players.map((player) => player.id === 1 ? { ...player, cash: 50 } : player),
    }

    const markup = renderPanel(game, true)
    const settleButton = markup.match(/<button[^>]*>Settle debt — \$50<\/button>/)?.[0]

    expect(settleButton).toBeDefined()
    expect(settleButton).not.toContain('disabled')
    expect(markup).not.toContain('Declare bankruptcy…')
  })

  it('opens the restart confirmation dialog when Restart is clicked', () => {
    const game = createGame(['Ann', 'Bob'])
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    const state: boolean[] = []
    let stateIndex = 0
    vi.mocked(useState).mockImplementation(((initial: unknown) => {
      const index = stateIndex++
      state[index] ??= initial as boolean
      return [
        state[index],
        (next: boolean | ((previous: boolean) => boolean)) => {
          state[index] = typeof next === 'function' ? next(state[index]) : next
        },
      ]
    }) as unknown as typeof useState)

    const render = () => {
      stateIndex = 0
      return GamePanel({
        game,
        spaceName: 'GO',
        canBuy: false,
        canPayBail: false,
        canPayDebt: false,
        canUseJailCard: false,
        onRoll: vi.fn(),
        onPayBail: vi.fn(),
        onPayDebt: vi.fn(),
        onDeclareBankruptcy: vi.fn(),
        onUseJailCard: vi.fn(),
        onRollForDoubles: vi.fn(),
        onBuy: vi.fn(),
        onPass: vi.fn(),
        onAuctionBid: vi.fn(),
        onAuctionDropOut: vi.fn(),
        onEndTurn: vi.fn(),
        onMortgage: vi.fn(),
        onUnmortgage: vi.fn(),
        onBuildHouse: vi.fn(),
      onBuildHotel: vi.fn(),
      onSellBuilding: vi.fn(),
        onNewGame: vi.fn(),
        onRestart: vi.fn(),
      })
    }

    try {
      const initialTree = render()
      const restartButton = findElement(
        initialTree,
        (element) => element.type === 'button' && element.props.children === 'Restart',
      )

      expect(restartButton).toBeDefined()
      restartButton?.props.onClick?.()

      const updatedTree = render()
      const dialog = findElement(
        updatedTree,
        (element) => element.type === 'section' && element.props.role === 'alertdialog',
      )

      expect(dialog).toBeDefined()
      expect(renderToStaticMarkup(updatedTree)).toContain('Confirm restart')
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('closes restart confirmation on Cancel without changing the current game', () => {
    const game = createGame(['Ann', 'Bob'])
    const originalGame = structuredClone(game)
    const onRestart = vi.fn()
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    const state: boolean[] = []
    let stateIndex = 0
    vi.mocked(useState).mockImplementation(((initial: unknown) => {
      const index = stateIndex++
      state[index] ??= initial as boolean
      return [
        state[index],
        (next: boolean | ((previous: boolean) => boolean)) => {
          state[index] = typeof next === 'function' ? next(state[index]) : next
        },
      ]
    }) as unknown as typeof useState)

    const render = () => {
      stateIndex = 0
      return GamePanel({
        game,
        spaceName: 'GO',
        canBuy: false,
        canPayBail: false,
        canPayDebt: false,
        canUseJailCard: false,
        onRoll: vi.fn(),
        onPayBail: vi.fn(),
        onPayDebt: vi.fn(),
        onDeclareBankruptcy: vi.fn(),
        onUseJailCard: vi.fn(),
        onRollForDoubles: vi.fn(),
        onBuy: vi.fn(),
        onMortgage: vi.fn(),
        onUnmortgage: vi.fn(),
        onBuildHouse: vi.fn(),
      onBuildHotel: vi.fn(),
      onSellBuilding: vi.fn(),
        onPass: vi.fn(),
        onAuctionBid: vi.fn(),
        onAuctionDropOut: vi.fn(),
        onEndTurn: vi.fn(),
        onNewGame: vi.fn(),
        onRestart,
      })
    }

    try {
      const initialTree = render()
      const restartButton = findElement(
        initialTree,
        (element) => element.type === 'button' && element.props.children === 'Restart',
      )

      expect(restartButton).toBeDefined()
      restartButton?.props.onClick?.()

      const confirmationTree = render()
      const cancelButton = findElement(
        confirmationTree,
        (element) => element.type === 'button' && element.props.children === 'Cancel',
      )

      expect(cancelButton).toBeDefined()
      expect(findElement(
        confirmationTree,
        (element) => element.type === 'section' && element.props.role === 'alertdialog',
      )).toBeDefined()

      cancelButton?.props.onClick?.()

      const cancelledTree = render()
      const cancelledMarkup = renderToStaticMarkup(cancelledTree)

      expect(findElement(
        cancelledTree,
        (element) => element.type === 'section' && element.props.role === 'alertdialog',
      )).toBeUndefined()
      expect(cancelledMarkup).toContain('>Restart</button>')
      expect(cancelledMarkup).toContain("Ann")
      expect(game).toEqual(originalGame)
      expect(onRestart).not.toHaveBeenCalled()
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('confirms restart and returns to a clean setup with default player names', () => {
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    const state: unknown[] = [
      'en',
      'normal',
      false,
      { status: 'missing' },
      createGame(['Ann', 'Bob']),
      null,
      { names: ['Ann', 'Bob'], controllers: [], difficulties: [], count: 2, editionId: 'usa' },
    ]
    let stateIndex = 0
    vi.mocked(useState).mockImplementation(((initial: unknown) => {
      const index = stateIndex++
      state[index] ??= typeof initial === 'function'
        ? (initial as () => unknown)()
        : initial
      return [
        state[index],
        (next: unknown) => {
          state[index] = typeof next === 'function'
            ? (next as (previous: unknown) => unknown)(state[index])
            : next
        },
      ]
    }) as unknown as typeof useState)

    try {
      const renderApp = () => {
        stateIndex = 0
        return App()
      }

      const activeGameTree = renderApp()
      const gamePanel = findElement(
        activeGameTree,
        (element) => element.type === GamePanel,
      ) as React.ReactElement<{ onRestart: () => void }> | undefined

      expect(gamePanel).toBeDefined()
      gamePanel?.props.onRestart()

      const setupTree = renderApp()
      const setupElement = findElement(
        setupTree,
        (element) => element.type === Setup,
      ) as React.ReactElement<{ initialNames?: string[]; initialCount?: number }> | undefined

      expect(setupElement).toBeDefined()
      expect(setupElement?.props.initialNames).toEqual([])
      expect(setupElement?.props.initialCount).toBe(2)

      state.length = 0
      stateIndex = 0
      const setupMarkup = renderToStaticMarkup(
        Setup({
          initialNames: setupElement?.props.initialNames,
          initialCount: setupElement?.props.initialCount,
          onStart: vi.fn(),
        }),
      )

      expect(setupMarkup).toContain('value="Player 1 name"')
      expect(setupMarkup).toContain('value="Player 2 name"')
      expect(setupMarkup).toContain('<option value="2" selected="">2</option>')
      expect(setupMarkup).not.toContain('value="Ann"')
      expect(setupMarkup).not.toContain('value="Bob"')
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('offers a new game action after displaying final standings', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = { ...base, phase: 'gameOver', winnerId: 0 }
    const onNewGame = vi.fn()
    const markup = renderToStaticMarkup(
      <GamePanel
        game={game}
        spaceName="GO"
        canBuy={false}
        canPayBail={false}
        canPayDebt={false}
        canUseJailCard={false}
        onRoll={vi.fn()}
        onPayBail={vi.fn()}
        onPayDebt={vi.fn()}
        onDeclareBankruptcy={vi.fn()}
        onUseJailCard={vi.fn()}
        onRollForDoubles={vi.fn()}
        onBuy={vi.fn()}
        onPass={vi.fn()}
        onAuctionBid={vi.fn()}
        onAuctionDropOut={vi.fn()}
        onEndTurn={vi.fn()}
        onMortgage={vi.fn()}
        onUnmortgage={vi.fn()}
        onBuildHouse={vi.fn()}
        onBuildHotel={vi.fn()}
        onSellBuilding={vi.fn()}
        onNewGame={onNewGame}
        onRestart={vi.fn()}
      />,
    )
    expect(markup).toContain('New game')
  })

  it('renders the winner supplied by the game-over transition', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      phase: 'gameOver',
      winnerId: 1,
    }

    const markup = renderPanel(game, false)

    expect(markup).toContain('Game over')
    expect(markup).toContain('Bob wins!')
  })

  it('renders complete final standings with winner first and bankrupt players in reverse elimination order', () => {
    const base = createGame(['Ann', 'Bob', 'Cara'])
    const game: GameState = {
      ...base,
      phase: 'gameOver',
      winnerId: 0,
      bankruptcyOrder: [1, 2],
      owners: { 1: 0, 3: 1 },
      players: base.players.map((player) => player.id === 0
        ? { ...player, cash: 725 }
        : { ...player, cash: 0, bankrupt: true }),
    }

    const markup = renderPanel(game, false)
    const winnerRow = markup.indexOf('<th scope="row">Ann</th>')
    const caraRow = markup.indexOf('<th scope="row">Cara</th>')
    const bobRow = markup.indexOf('<th scope="row">Bob</th>')
    const mediterraneanPrice = SPACES[1].type === 'property' ? SPACES[1].price : 0
    const balticPrice = SPACES[3].type === 'property' ? SPACES[3].price : 0

    expect(markup).toContain('Ann wins!')
    expect(markup).toContain('Final standings')
    expect(markup).toContain('Player</th>')
    expect(markup).toContain('Status</th>')
    expect(markup).toContain('Cash</th>')
    expect(markup).toContain('Property value</th>')
    expect(markup).toContain('Net worth</th>')
    expect(winnerRow).toBeLessThan(caraRow)
    expect(caraRow).toBeLessThan(bobRow)
    expect(markup).toContain('<td>Winner</td>')
    expect(markup).toContain('<td>Bankrupt</td>')
    expect(markup).toContain('<td>$725</td>')
    expect(markup).toContain(`<td>$${mediterraneanPrice.toLocaleString()}</td>`)
    expect(markup).toContain(`<td><strong>$${(725 + mediterraneanPrice).toLocaleString()}</strong></td>`)
    expect(markup).toContain(`<td>$${balticPrice.toLocaleString()}</td>`)
  })
})

describe('Manage properties unmortgage actions', () => {
  it('shows the full unmortgage cost and disables the action when cash is insufficient', () => {
    const base = createGame(['Ann', 'Bob'])
    const index = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const game: GameState = {
      ...base,
      owners: { [index]: 0 },
      mortgaged: [index],
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 32 } : player),
    }
    const markup = renderPanel(game, false)
    const cost = unmortgageCost(SPACES[index] as Extract<typeof SPACES[number], { price: number }>)
    expect(markup).toContain('Status: Mortgaged')
    expect(markup).toContain('<dt>Unmortgage cost:</dt><dd>
  })

  it('enables unmortgaging when the player has exactly the required cash', () => {
    const base = createGame(['Ann', 'Bob'])
    const index = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const cost = unmortgageCost(SPACES[index] as Extract<typeof SPACES[number], { price: number }>)
    const game: GameState = {
      ...base,
      owners: { [index]: 0 },
      mortgaged: [index],
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: cost } : player),
    }
    const markup = renderPanel(game, false)
    const label = 'Unmortgage — $' + cost
    const labelIndex = markup.indexOf(label)
    const buttonStart = markup.lastIndexOf('<button', labelIndex)
    const buttonEnd = markup.indexOf('</button>', labelIndex) + '</button>'.length
    const buttonMarkup = markup.slice(buttonStart, buttonEnd)

    expect(buttonMarkup).toContain(label)
    expect(buttonMarkup).not.toContain('disabled')
  })
  it('calls the unmortgage action for the selected mortgaged property', () => {
    const base = createGame(['Ann', 'Bob'])
    const index = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const game: GameState = {
      ...base,
      owners: { [index]: 0 },
      mortgaged: [index],
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 100 } : player),
    }
    const onUnmortgage = vi.fn()
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    vi.mocked(useState).mockImplementation(((initial: unknown) => [initial, vi.fn()]) as unknown as typeof useState)
    try {
      const tree = GamePanel({
        game,
        spaceName: 'GO',
        canBuy: false,
        canPayBail: false,
        canPayDebt: false,
        canUseJailCard: false,
        onRoll: vi.fn(),
        onPayBail: vi.fn(),
        onPayDebt: vi.fn(),
        onDeclareBankruptcy: vi.fn(),
        onUseJailCard: vi.fn(),
        onRollForDoubles: vi.fn(),
        onBuy: vi.fn(),
        onPass: vi.fn(),
        onAuctionBid: vi.fn(),
        onAuctionDropOut: vi.fn(),
        onEndTurn: vi.fn(),
        onMortgage: vi.fn(),
        onUnmortgage,
        onBuildHouse: vi.fn(),
      onBuildHotel: vi.fn(),
      onSellBuilding: vi.fn(),
        onNewGame: vi.fn(),
        onRestart: vi.fn(),
      })
      const button = findElement(tree, (element) =>
        element.type === 'button' &&
        renderToStaticMarkup(element).includes('Unmortgage —'),
      )
      expect(button).toBeDefined()
      expect(button?.props.disabled).toBe(false)
      button?.props.onClick?.()
      expect(onUnmortgage).toHaveBeenCalledWith(index)
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('explains the immediate interest when mortgaged property is transferred', () => {
    const base = createGame(['Ann', 'Bob', 'Cara'])
    const index = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const game: GameState = {
      ...base,
      phase: 'endTurn',
      owners: { [index]: 0 },
      mortgaged: [index],
      bankruptcySummary: {
        debtorName: 'Bob',
        creditorName: 'Ann',
        cash: 0,
        properties: ['Baltic Avenue'],
        buildingProceeds: 0,
        jailFreeCards: [],
      },
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('immediately charged $3 in 10% mortgage interest')
    expect(markup).toContain('remain mortgaged')
  })
})


describe('Debt building sale controls', () => {
  it('enables selling an eligible building while the debtor resolves an obligation', () => {
    const base = createGame(['Ann', 'Bob'])
    const baltic = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const oriental = SPACES.findIndex((space) => space.name === 'Mediterranean Avenue')
    const game: GameState = {
      ...base,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 100 },
      owners: { [baltic]: 0, [oriental]: 0 },
      buildings: { [baltic]: 1 },
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 0 } : player),
    }
    const markup = renderPanel(game, false)
    const saleLabelIndex = markup.indexOf('Sell building — $25')
    const saleButtonStart = markup.lastIndexOf('<button', saleLabelIndex)
    const saleButtonEnd = markup.indexOf('</button>', saleLabelIndex) + '</button>'.length
    const saleButton = markup.slice(saleButtonStart, saleButtonEnd)
    expect(saleButton).toBeDefined()
    expect(saleButton).not.toContain("disabled")
    expect(markup).toContain('Mortgage</button>')
    expect(markup).toContain('Settle debt — $100')
  })
})

describe('Debt building sale actions', () => {
  it('shows an enabled sale action for the debtor during another player’s turn', () => {
    const base = createGame(['Ann', 'Bob'])
    const baltic = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const mediterranean = SPACES.findIndex((space) => space.name === 'Mediterranean Avenue')
    const game: GameState = {
      ...base,
      current: 1,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 100 },
      owners: { [baltic]: 0, [mediterranean]: 0 },
      buildings: { [baltic]: 1 },
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 0 } : player),
    }
    const markup = renderPanel(game, false)
    const label = 'Sell building — $25'
    const labelIndex = markup.indexOf(label)
    expect(labelIndex).toBeGreaterThanOrEqual(0)
    const buttonStart = markup.lastIndexOf('<button', labelIndex)
    const buttonEnd = markup.indexOf('</button>', labelIndex)
    expect(markup.slice(buttonStart, buttonEnd)).not.toContain('disabled')
  })
})


describe('Visible dice results', () => {
  it('shows both individual dice and their total after a normal roll', () => {
    const game = { ...createGame(['Ann', 'Bob']), dice: [2, 5] as const }
    const markup = renderPanel(game, false)
    expect(markup).toContain('aria-label="Dice rolled: 2 and 5, total 7"')
    expect(markup).toContain('aria-hidden="true">5')
    expect(markup).toContain('= 7')
  })

  it('shows both dice for a failed Jail attempt', () => {
    const game = {
      ...createGame(['Ann', 'Bob']),
      phase: 'jail' as const,
      dice: [1, 4] as const,
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('aria-label="Dice rolled: 1 and 4, total 5"')
    expect(markup).toContain('aria-hidden="true">4')
    expect(markup).toContain('= 5')
  })
})

describe('GamePanel property auction', () => {
  const auctionGame = (currentBidderId: number | null = 0, currentBid = 0): GameState => {
    const base = createGame(['Ann', 'Bob', 'Cara'])
    return {
      ...base,
      phase: 'auction',
      auction: {
        propertyIndex: SPACES.findIndex((space) => space.name === 'Baltic Avenue'),
        participants: [
          { playerId: 0, status: 'active' },
          { playerId: 1, status: 'active' },
          { playerId: 2, status: 'dropped' },
        ],
        turnOrder: [0, 1, 2],
        currentBidderId,
        currentBid,
        highestBidderId: currentBid > 0 ? 1 : null,
      },
      players: base.players.map((player) => player.id === 1
        ? { ...player, cash: 1200 }
        : player.id === 2 ? { ...player, cash: 900 } : player),
    }
  }

  it('presents the property, offer, leader, next bidder, cash and participant statuses', () => {
    const markup = renderPanel(auctionGame(0, 75), false)

    expect(markup).toContain('Property auction')
    expect(markup).toContain('Baltic Avenue')
    expect(markup).toContain('Current offer</dt><dd>$75')
    expect(markup).toContain('Leading bidder</dt><dd>Bob')
    expect(markup).toContain('Current participant</dt><dd>Ann')
    expect(markup).toContain('Available cash</dt><dd>$1,500')
    expect(markup).toContain('Withdrawn')
    expect(markup).toContain('Pass the device to Ann')
  })


  it('identifies a bankruptcy auction, mortgage interest, remaining queue and next participant', () => {
    const base = auctionGame(0, 75)
    const propertyIndex = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const game: GameState = {
      ...base,
      bankAuctionQueue: { propertyIndices: [SPACES.findIndex((space) => space.name === 'Park Place')], resumePhase: 'roll' },
      mortgaged: [propertyIndex],
    }

    const markup = renderPanel(game, false, true)

    expect(markup).toContain('Bankruptcy property auction')
    expect(markup).toContain('Bank auction — more properties will be auctioned after this one (1 remaining)')
    expect(markup).toContain('Mortgage retained on transfer. Winner must immediately pay $3 interest to the bank.')
    expect(markup).toContain('Current participant</dt><dd>Ann')
    expect(markup).toContain('Next participant</dt><dd>Bob')
    expect(markup).toContain('data-auction-kind="bankruptcy"')
  })

  it('shows the final bank auction in the queue without claiming more properties remain', () => {
    const game: GameState = {
      ...auctionGame(0, 0),
      bankAuctionQueue: { propertyIndices: [], resumePhase: 'endTurn' },
    }

    const markup = renderPanel(game, false, true)

    expect(markup).toContain('Bankruptcy property auction')
    expect(markup).toContain('Bank auction — final property in this queue')
    expect(markup).not.toContain('remaining)')
  })

  it('provides labelled, mobile-friendly numeric bidding controls and disables invalid offers', () => {
    const markup = renderPanel(auctionGame(0, 100), false)

    expect(markup).toContain('for="auction-bid"')
    expect(markup).toContain('inputMode="numeric"')
    expect(markup).toContain('min="101"')
    expect(markup).toContain('max="1500"')
    expect(markup).toContain('disabled="">Raise offer</button>')
    expect(markup).toContain('Drop out')
  })

  it('blocks invalid submissions and sends a valid bid for the acting participant', () => {
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    const values: unknown[] = []
    let stateIndex = 0
    vi.mocked(useState).mockImplementation(((initial: unknown) => {
      const index = stateIndex++
      values[index] ??= initial
      return [
        values[index],
        (next: unknown) => { values[index] = typeof next === 'function' ? next(values[index]) : next },
      ]
    }) as unknown as typeof useState)

    const onAuctionBid = vi.fn()
    const onAuctionDropOut = vi.fn()
    const render = () => {
      stateIndex = 0
      return GamePanel({
        game: auctionGame(1, 75),
        spaceName: 'Baltic Avenue',
        canBuy: false,
        canPayBail: false,
        canPayDebt: false,
        canUseJailCard: false,
        onRoll: vi.fn(),
        onPayBail: vi.fn(),
        onPayDebt: vi.fn(),
        onDeclareBankruptcy: vi.fn(),
        onUseJailCard: vi.fn(),
        onRollForDoubles: vi.fn(),
        onBuy: vi.fn(),
        onPass: vi.fn(),
        onAuctionBid,
        onAuctionDropOut,
        onEndTurn: vi.fn(),
        onMortgage: vi.fn(),
        onUnmortgage: vi.fn(),
        onBuildHouse: vi.fn(),
        onBuildHotel: vi.fn(),
        onSellBuilding: vi.fn(),
        onNewGame: vi.fn(),
        onRestart: vi.fn(),
      })
    }

    try {
      const tree = render()
      const bidInput = findElement(tree, (element) => element.type === 'input' && element.props.id === 'auction-bid')
      const form = findElement(tree, (element) => element.type === 'form')
      expect(bidInput).toBeDefined()
      expect(form).toBeDefined()

      bidInput?.props.onChange?.({ target: { value: '75' } } as never)
      findElement(render(), (element) => element.type === 'form')?.props.onSubmit?.({ preventDefault: vi.fn() } as never)
      expect(onAuctionBid).not.toHaveBeenCalled()

      findElement(render(), (element) => element.type === 'input' && element.props.id === 'auction-bid')
        ?.props.onChange?.({ target: { value: '1201' } } as never)
      findElement(render(), (element) => element.type === 'form')?.props.onSubmit?.({ preventDefault: vi.fn() } as never)
      expect(onAuctionBid).not.toHaveBeenCalled()

      findElement(render(), (element) => element.type === 'input' && element.props.id === 'auction-bid')
        ?.props.onChange?.({ target: { value: '120' } } as never)
      findElement(render(), (element) => element.type === 'form')?.props.onSubmit?.({ preventDefault: vi.fn() } as never)
      expect(onAuctionBid).toHaveBeenCalledWith(1, 120)
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('routes drop-out to the current bidder and changes the displayed participant when state advances', () => {
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    vi.mocked(useState).mockImplementation(((initial: unknown) => [initial, vi.fn()]) as unknown as typeof useState)
    const onAuctionBid = vi.fn()
    const onAuctionDropOut = vi.fn()
    const game = auctionGame(1, 75)
    try {
      const tree = GamePanel({
      game,
      spaceName: 'Baltic Avenue',
      canBuy: false,
      canPayBail: false,
      canPayDebt: false,
      canUseJailCard: false,
      onRoll: vi.fn(),
      onPayBail: vi.fn(),
      onPayDebt: vi.fn(),
      onDeclareBankruptcy: vi.fn(),
      onUseJailCard: vi.fn(),
      onRollForDoubles: vi.fn(),
      onBuy: vi.fn(),
      onPass: vi.fn(),
      onAuctionBid,
      onAuctionDropOut,
      onEndTurn: vi.fn(),
      onMortgage: vi.fn(),
      onUnmortgage: vi.fn(),
      onBuildHouse: vi.fn(),
      onBuildHotel: vi.fn(),
      onSellBuilding: vi.fn(),
      onNewGame: vi.fn(),
      onRestart: vi.fn(),
    })
    const dropButton = findElement(tree, (element) =>
      element.type === 'button' && element.props.children === 'Drop out',
    )

      dropButton?.props.onClick?.()
      expect(onAuctionDropOut).toHaveBeenCalledWith(1)
      expect(renderPanel(auctionGame(0, 75), false)).toContain('Current participant</dt><dd>Ann')
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('announces when no bidder action remains instead of showing active controls', () => {
    const markup = renderPanel(auctionGame(null, 50), false)

    expect(markup).toContain('The auction has no remaining bidder actions.')
    expect(markup).not.toContain('Raise offer')
    expect(markup).not.toContain('Drop out')
  })
})


describe('mobile gameplay sheets', () => {
  it('exposes auction and debt as labelled modal workflows with their primary actions', () => {
    const base = createGame(['Ann', 'Bob'])
    const auction: GameState = {
      ...base,
      phase: 'auction',
      auction: {
        propertyIndex: SPACES.findIndex((space) => space.name === 'Baltic Avenue'),
        participants: [{ playerId: 0, status: 'active' }, { playerId: 1, status: 'active' }],
        turnOrder: [0, 1], currentBidderId: 0, currentBid: 0, highestBidderId: null,
      },
    }
    const auctionMarkup = renderPanel(auction, false)
    expect(auctionMarkup).toContain('data-game-sheet="auction"')
    expect(auctionMarkup).toContain('role="dialog" aria-modal="true"')
    expect(auctionMarkup).toContain('tabindex="-1" data-game-sheet="auction"')
    expect(auctionMarkup).toContain('Raise offer')

    const debt: GameState = {
      ...base,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 100 },
    }
    const debtMarkup = renderPanel(debt, false)
    expect(debtMarkup).toContain('data-game-sheet="debt"')
    expect(debtMarkup).toContain('role="dialog" aria-modal="true"')
    expect(debtMarkup).toContain('tabindex="-1" data-game-sheet="debt"')
    expect(debtMarkup).toContain('Settle debt — $100')
    expect(debtMarkup).toContain('Declare bankruptcy')
  })

  it('keeps the trade form available on desktop and provides an explicit mobile sheet trigger', () => {
    const markup = renderPanel(createGame(['Ann', 'Bob']), false)
    expect(markup).toContain('class="panel__trade-launch"')
    expect(markup).toContain('data-game-sheet="trade-create"')
    expect(markup).toContain('data-sheet-open="false"')
    expect(markup).toContain('Review and send offer')
  })

  it('shows a private handover gate before exposing trade details or actions', () => {
    const game = {
      ...createGame(['Ann', 'Bob']),
      phase: 'trade' as const,
      trade: {
        proposerId: 0, recipientId: 1,
        offer: { cash: 125, properties: [], jailFreeCards: [] },
        request: { cash: 75, properties: [], jailFreeCards: [] },
        resumePhase: 'roll' as const,
      },
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('data-game-sheet="trade-confirmation"')
    expect(markup).toContain('role="dialog" aria-modal="true"')
    expect(markup).toContain('tabindex="-1" data-game-sheet="trade-confirmation"')
    expect(markup).toContain('data-dialog-initial-focus')
    expect(markup).toContain('data-trade-private="true"')
    expect(markup).toContain('Bob — Continue')
    expect(markup).not.toContain('Cash: $125')
    expect(markup).not.toContain('Cash: $75')
    expect(markup).not.toContain('Accept trade')
    expect(markup).not.toContain('Reject trade')
  })
})

describe('player trade interface', () => {
  const baltic = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
  const boardwalk = SPACES.findIndex((space) => space.name === 'Boardwalk')

  function pendingTrade(phase: 'trade' | 'debt' = 'trade'): GameState {
    const base = createGame(['Ann', 'Bob'])
    return {
      ...base,
      phase,
      trade: phase === 'trade' ? {
        proposerId: 0,
        recipientId: 1,
        offer: { cash: 125, properties: [baltic], jailFreeCards: ['chance'] },
        request: { cash: 75, properties: [boardwalk], jailFreeCards: ['communityChest'] },
        resumePhase: 'roll',
      } : null,
      owners: { [baltic]: 0, [boardwalk]: 1 },
      players: base.players.map((player) => player.id === 0
        ? { ...player, jailFreeCards: ['chance'] as const }
        : { ...player, jailFreeCards: ['communityChest'] as const }),
      debt: phase === 'debt' ? { debtorId: 0, creditorId: 1, amount: 200 } : null,
    }
  }

  it('keeps a pending human trade proposal out of the persistent log until handover', () => {
    const base = pendingTrade()
    const proposal = {
      id: 2,
      turn: 1,
      actorId: 0,
      type: 'trade',
      action: 'proposed',
      proposerId: 0,
      recipientId: 1,
      offer: { cash: 125, properties: [baltic], jailFreeCards: ['chance'] },
      request: { cash: 75, properties: [boardwalk], jailFreeCards: ['communityChest'] },
    } as unknown as NonNullable<GameState['events']>[number]
    const markup = renderPanel({ ...base, events: [...(base.events ?? []), proposal] }, false)
    expect(markup).toContain('Game log')
    expect(markup).not.toContain('proposed')
    expect(markup).not.toContain('Cash: $125')
    expect(markup).not.toContain('Cash: $75')
    expect(markup).not.toContain('Baltic Avenue')
    expect(markup).not.toContain('Boardwalk')
  })

  it('keeps offer values, properties and cards out of the DOM until the recipient takes control', () => {
    const markup = renderPanel(pendingTrade(), false)
    expect(markup).toContain('Trade offer — pass the device')
    expect(markup).toContain('Give the device to <strong>Bob</strong>')
    expect(markup).toContain('data-trade-private="true"')
    expect(markup).not.toContain('Ann gives')
    expect(markup).not.toContain('Bob gives')
    expect(markup).not.toContain('Cash: $125')
    expect(markup).not.toContain('Baltic Avenue')
    expect(markup).not.toContain('Chance')
    expect(markup).not.toContain('Cash: $75')
    expect(markup).not.toContain('Boardwalk')
    expect(markup).not.toContain('Community Chest')
  })

  it('skips the private handover gate when the receiving player is computer-controlled', () => {
    const baseGame = pendingTrade()
    const game = { ...baseGame, players: baseGame.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const } : player) }
    const markup = renderPanel(game, false)
    expect(markup).not.toContain('data-trade-private="true"')
    expect(markup).not.toContain('Give the device to')
    expect(markup).toContain('Ann gives')
    expect(markup).toContain('Bob gives')
    expect(markup).toContain('Cash: $125')
    expect(markup).toContain('Cash: $75')
    expect(markup).toContain('The computer is evaluating the offer')
    expect(markup).not.toContain('Accept trade')
    expect(markup).not.toContain('Reject trade')
  })

  it('keeps bot-originated offers private until the human recipient takes the device', () => {
    const baseGame = pendingTrade()
    const game = {
      ...baseGame,
      players: baseGame.players.map((player) => player.id === 0
        ? { ...player, controller: 'computer' as const }
        : player),
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('Trade offer — pass the device')
    expect(markup).toContain('Give the device to <strong>Bob</strong>')
    expect(markup).toContain('data-trade-private="true"')
    expect(markup).not.toContain('Cash: $125')
    expect(markup).not.toContain('Accept trade')
  })

  it('renders both sides only after the recipient handover state is revealed', () => {
    const game = pendingTrade()
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    vi.mocked(useState).mockImplementation(((initial: unknown) => [
      initial === null ? game.trade : initial,
      vi.fn(),
    ]) as unknown as typeof useState)
    try {
      const props = {
        game, spaceName: 'GO', canBuy: false, canPayBail: false, canPayDebt: false, canUseJailCard: false,
        onRoll: vi.fn(), onPayBail: vi.fn(), onPayDebt: vi.fn(), onDeclareBankruptcy: vi.fn(),
        onUseJailCard: vi.fn(), onRollForDoubles: vi.fn(), onBuy: vi.fn(), onPass: vi.fn(),
        onAuctionBid: vi.fn(), onAuctionDropOut: vi.fn(), onEndTurn: vi.fn(),
        onMortgage: vi.fn(), onUnmortgage: vi.fn(), onBuildHouse: vi.fn(), onBuildHotel: vi.fn(),
        onSellBuilding: vi.fn(), onAcceptTrade: vi.fn(), onRejectTrade: vi.fn(), onNewGame: vi.fn(), onRestart: vi.fn(),
      }
      const revealedMarkup = renderToStaticMarkup(React.createElement(GamePanel, props))
      expect(revealedMarkup).toContain('Ann gives')
      expect(revealedMarkup).toContain('Bob gives')
      expect(revealedMarkup).toContain('Cash: $125')
      expect(revealedMarkup).toContain('Baltic Avenue')
      expect(revealedMarkup).toContain('Chance')
      expect(revealedMarkup).toContain('Cash: $75')
      expect(revealedMarkup).toContain('Boardwalk')
      expect(revealedMarkup).toContain('Community Chest')
      expect(revealedMarkup).toContain('Accept trade')
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('provides labelled accept and decline actions for keyboard and assistive technology', () => {
    const game = pendingTrade()
    const onAcceptTrade = vi.fn()
    const onRejectTrade = vi.fn()
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    vi.mocked(useState).mockImplementation(((initial: unknown) => [initial === null ? game.trade : initial, vi.fn()]) as unknown as typeof useState)
    try {
      const tree = GamePanel({
      game, spaceName: 'GO', canBuy: false, canPayBail: false, canPayDebt: false, canUseJailCard: false,
      onRoll: vi.fn(), onPayBail: vi.fn(), onPayDebt: vi.fn(), onDeclareBankruptcy: vi.fn(),
      onUseJailCard: vi.fn(), onRollForDoubles: vi.fn(), onBuy: vi.fn(), onPass: vi.fn(),
      onAuctionBid: vi.fn(), onAuctionDropOut: vi.fn(), onEndTurn: vi.fn(),
      onMortgage: vi.fn(), onUnmortgage: vi.fn(), onBuildHouse: vi.fn(), onBuildHotel: vi.fn(),
        onSellBuilding: vi.fn(), onAcceptTrade, onRejectTrade, onNewGame: vi.fn(), onRestart: vi.fn(),
      })
    const dialog = findElement(tree, (element) => element.type === 'section' && element.props.role === 'dialog')
    expect(dialog?.props['aria-modal']).toBe('true')
    const accept = findElement(tree, (element) => element.type === 'button' && element.props.children === 'Accept trade')
    const decline = findElement(tree, (element) => element.type === 'button' && element.props.children === 'Reject trade')
    expect(accept).toBeDefined()
    expect(decline).toBeDefined()
    accept?.props.onClick()
    decline?.props.onClick()
      expect(onAcceptTrade).toHaveBeenCalledOnce()
      expect(onRejectTrade).toHaveBeenCalledOnce()
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('offers trade creation during debt and identifies the debtor assets', () => {
    const markup = renderPanel(pendingTrade('debt'), false)
    expect(markup).toContain('Propose trade')
    expect(markup).toContain('Choose a player')
    expect(markup).toContain('Cash (available: $1,500)')
    expect(markup).toContain('Baltic Avenue')
    expect(markup).not.toContain('Boardwalk</label>')
  })

  it('renders an accessible, responsive offer form with both asset directions', () => {
    const markup = renderPanel(createGame(['Ann', 'Bob']), false)
    expect(markup).toContain('aria-labelledby="trade-create-heading"')
    expect(markup).toContain('for="trade-recipient"')
    expect(markup).toContain('for="trade-offer-cash"')
    expect(markup).toContain('for="trade-request-cash"')
    expect(markup).toContain('You give')
    expect(markup).toContain('You receive')
    expect(markup).toContain('Review and send offer')
  })
})


describe('edition-aware currency in GamePanel controls and panels', () => {
  it.each([
    { editionId: 'usa', cash: '$1,234', price: '$60', mortgage: '$30', house: '$50' },
    { editionId: 'europe', cash: '1.234 €', price: '60 €', mortgage: '30 €', house: '50 €' },
    { editionId: 'poland', cash: '1 234 zł', price: '60 zł', mortgage: '30 zł', house: '50 zł' },
  ])('formats player balances and property action amounts for the $editionId edition without duplicate symbols', ({
    editionId, cash, price, mortgage, house,
  }) => {
    const base = createGame(['Ann', 'Bob'], { editionId })
    const game: GameState = {
      ...base,
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 1234 } : player),
      owners: { 1: 0, 3: 0 },
    }

    const markup = renderPanel(game, false)

    expect(markup).toContain(`<strong>Ann</strong> — ${cash}`)
    expect(markup).toContain(`<dt>Purchase price:</dt><dd>${price}</dd>`)
    expect(markup).toContain(`<dt>Mortgage value:</dt><dd>${mortgage}</dd>`)
    expect(markup).toContain(`Build house — ${house}`)
    expect(markup).not.toContain(`${cash.replace(/[0-9., ]/g, '')}${cash}`)
  })
})


describe('mobile action bar phase coverage', () => {
  it.each([
    ['roll', 'Roll dice'],
    ['jail', ''],
    ['decision', ''],
    ['endTurn', 'End turn'],
    ['auction', 'Raise offer'],
    ['debt', 'Settle debt'],
    ['trade', ''],
    ['gameOver', ''],
  ] as const)('renders the primary mobile action for the %s phase', (phase, expectedAction) => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      phase,
      debt: phase === 'debt' ? { debtorId: 0, creditorId: 1, amount: 100 } : null,
      auction: phase === 'auction' ? {
        propertyIndex: 1,
        participants: [{ playerId: 0, status: 'active' }, { playerId: 1, status: 'active' }],
        turnOrder: [0, 1], currentBidderId: 1, currentBid: 0, highestBidderId: null,
      } : null,
      trade: phase === 'trade' ? {
        proposerId: 0, recipientId: 1,
        offer: { cash: 0, properties: [], jailFreeCards: [] },
        request: { cash: 0, properties: [], jailFreeCards: [] },
        resumePhase: 'roll',
      } : null,
    }
    const markup = renderPanel(game, false)
    const actionBar = markup.slice(markup.indexOf('class="mobile-action-bar"'), markup.indexOf('<div class="panel__actions"'))
    expect(actionBar).toContain('role="region"')
    if (expectedAction) {
      expect(actionBar).toContain(expectedAction)
    } else {
      expect(actionBar).not.toContain('<button')
    }
  })
})

describe('computer player presentation', () => {
  it.each([
    ['en', 'Computer', 'Normal'],
    ['pl', 'Komputer', 'Normalny'],
    ['es', 'Ordenador', 'Normal'],
  ] as const)('labels computer players and their difficulty in the Players panel in %s', (language, label, difficulty) => {
    const baseGame = createGame(['Human', 'Bot'])
    const game = { ...baseGame, players: baseGame.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const, difficulty: 'normal' as const } : player) }
    const markup = renderPanel(game, false, false, language)
    expect(markup).toContain(label)
    expect(markup).toContain('🤖')
    expect(markup).toContain('aria-label=')
    expect(markup).toContain('Bot')
    expect(markup).toContain(difficulty)
  })

  it.each([
    ['en', 'Easy', 'Normal', 'Hard'],
    ['pl', 'Łatwy', 'Normalny', 'Trudny'],
    ['es', 'Fácil', 'Normal', 'Difícil'],
  ] as const)('shows every computer difficulty in the Players panel in %s', (language, easy, normal, hard) => {
    for (const [difficulty, label] of [['easy', easy], ['normal', normal], ['hard', hard]] as const) {
      const baseGame = createGame(['Human', 'Bot'])
      const game = {
        ...baseGame,
        players: baseGame.players.map((player) => player.id === 1
          ? { ...player, controller: 'computer' as const, difficulty }
          : player),
      }
      expect(renderPanel(game, false, false, language)).toContain(label)
    }
  })

  it.each(['usa', 'europe', 'poland'] as const)('shows computer status in the Players panel on the %s edition', (editionId) => {
    for (const [language, label] of [['en', 'Computer'], ['pl', 'Komputer'], ['es', 'Ordenador']] as const) {
      const baseGame = createGame(['Human', 'Bot'], { editionId })
      const game = { ...baseGame, players: baseGame.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const } : player) }
      const markup = renderPanel(game, false, false, language)
      expect(markup).toContain('🤖')
      expect(markup).toContain(label)
      expect(markup).toContain('Bot')
    }
  })
})


describe('Stage 41 navigation state and panel content', () => {
  it('marks the correct active player after a turn change without hiding secondary panels', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      current: 1,
      phase: 'roll',
      owners: { 1: 0, 3: 1 },
    }
    const tree = GamePanel({
      game, spaceName: 'Mediterranean Avenue', canBuy: false,
      canPayBail: false, canPayDebt: false, canUseJailCard: false,
      onRoll: vi.fn(), onPayBail: vi.fn(), onPayDebt: vi.fn(), onDeclareBankruptcy: vi.fn(),
      onUseJailCard: vi.fn(), onRollForDoubles: vi.fn(), onBuy: vi.fn(), onPass: vi.fn(),
      onAuctionBid: vi.fn(), onAuctionDropOut: vi.fn(), onEndTurn: vi.fn(),
      onMortgage: vi.fn(), onUnmortgage: vi.fn(), onBuildHouse: vi.fn(), onBuildHotel: vi.fn(),
      onSellBuilding: vi.fn(), onNewGame: vi.fn(), onRestart: vi.fn(),
    })
    const players = findElement(tree, (element) => element.props.id === 'mobile-players-panel')
    const properties = findElement(tree, (element) => element.props.id === 'mobile-properties-panel')
    const log = findElement(tree, (element) => element.props.id === 'mobile-log-panel')
    const activePlayer = findElement(players, (element) =>
      element.type === 'li' && element.props['aria-current'] === 'true',
    )
    expect(activePlayer).toBeDefined()
    expect(activePlayer?.props.children).toEqual(expect.anything())
    expect(findElement(activePlayer, (element) => element.type === 'strong')?.props.children).toBe('Bob')
    expect(findElement(properties, (element) => element.type === 'strong' && element.props.children === 'Mediterranean Avenue')).toBeUndefined()
    expect(findElement(properties, (element) => element.type === 'strong' && element.props.children === 'Baltic Avenue')).toBeDefined()
    expect(log).toBeDefined()
  })

  it('keeps the existing player list, owned-property summary and event history available through navigation', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      owners: { 1: 0 },
      events: [
        ...(base.events ?? []),
        { id: 2, turn: 1, actorId: 0, type: 'propertyPurchased', propertyIndex: 1, price: 60 },
      ],
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('id="mobile-players-panel"')
    expect(markup).toContain('Ann')
    expect(markup).toContain('Mediterranean Avenue')
    expect(markup).toContain('id="mobile-properties-panel"')
    expect(markup).toContain('id="mobile-log-panel"')
    expect(markup).toContain('Ann bought Mediterranean Avenue for $60')
  })
})


describe('Stage 41 mandatory contextual decisions', () => {
  it('presents property purchase and pass as a focused mandatory dialog', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      phase: 'decision',
      players: base.players.map((player) => player.id === 0 ? { ...player, position: 5 } : player),
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('data-game-sheet="purchase"')
    expect(markup).toContain('role="dialog"')
    expect(markup).toContain('aria-modal="true"')
    expect(markup).toContain('Reading Railroad')
    expect(markup).toContain('Buy property')
    expect(markup).toContain('Pass')
    expect(markup).not.toContain('class="panel__message"')
  })

  it('presents jail choices as a mandatory dialog and removes duplicate inline actions', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      phase: 'jail',
      players: base.players.map((player) => player.id === 0 ? { ...player, inJail: true } : player),
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('data-game-sheet="jail"')
    expect(markup).toContain('role="dialog"')
    expect(markup).toContain('aria-modal="true"')
    expect(markup).toContain('Pay bail')
    expect(markup).toContain('Roll for doubles')
    expect(markup.match(/Pay bail/g)?.length).toBe(1)
  })

  it('presents final standings and New game inside a focused game-over dialog', () => {
    const game: GameState = { ...createGame(['Ann', 'Bob']), phase: 'gameOver', winnerId: 0 }
    const markup = renderPanel(game, false)
    expect(markup).toContain('class="panel__game-over contextual-decision mobile-game-sheet"')
    expect(markup).toContain('role="dialog"')
    expect(markup).toContain('aria-modal="true"')
    expect(markup).toContain('Final standings')
    expect(markup).toContain('New game')
  })

  it('keeps auction, debt and trade as modal decisions with dialog semantics', () => {
    const base = createGame(['Ann', 'Bob'])
    const auction: GameState = {
      ...base,
      phase: 'auction',
      auction: {
        propertyIndex: 1,
        participants: [{ playerId: 0, status: 'active' }, { playerId: 1, status: 'active' }],
        turnOrder: [0, 1],
        currentBidderId: 0,
        currentBid: 0,
        highestBidderId: null,
      },
    }
    expect(renderPanel(auction, false)).toContain('data-game-sheet="auction"')
    expect(renderPanel(auction, false)).toContain('aria-modal="true"')

    const debt: GameState = {
      ...base,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 100 },
    }
    expect(renderPanel(debt, false)).toContain('data-game-sheet="debt"')
    expect(renderPanel(debt, false)).toContain('aria-modal="true"')

    const trade: GameState = {
      ...base,
      phase: 'trade',
      trade: {
        proposerId: 0, recipientId: 1,
        offer: { cash: 0, properties: [], jailFreeCards: [] },
        request: { cash: 0, properties: [], jailFreeCards: [] },
        resumePhase: 'roll',
      },
    }
    expect(renderPanel(trade, false)).toContain('data-game-sheet="trade-confirmation"')
    expect(renderPanel(trade, false)).toContain('aria-modal="true"')
    expect(renderPanel(trade, false)).toContain('data-trade-private="true"')
  })
})


  it('does not open human decision dialogs for computer-controlled turns', () => {
    const base = createGame(['Ann', 'Bot'])
    const computer = {
      ...base,
      current: 1,
      players: base.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const } : player),
    }
    expect(renderPanel({ ...computer, phase: 'decision' }, false)).not.toContain('data-game-sheet="purchase"')
    expect(renderPanel({ ...computer, phase: 'jail' }, false)).not.toContain('data-game-sheet="jail"')
  })


describe('Stage 41 localized navigation semantics', () => {
  it.each([
    ['en', 'Game panel navigation', 'Game'],
    ['pl', 'Nawigacja panelu gry', 'Gra'],
    ['es', 'Navegación del panel de juego', 'Juego'],
  ] as const)('renders translated tab names and accessible relationships in %s', (language, navigationLabel, gameLabel) => {
    const dictionary = getDictionary(language)
    const markup = renderPanel(createGame(['Ann', 'Bob']), false, false, language)

    expect(markup).toContain(`aria-label="${navigationLabel}"`)
    expect(markup).toContain(`>${gameLabel}</button>`)
    expect(markup).toContain(`>${dictionary.common.players}</button>`)
    expect(markup).toContain(`>${dictionary.common.properties}</button>`)
    expect(markup).toContain(`>${dictionary.log.title}</button>`)
    expect(markup).toContain('aria-controls="mobile-game-panel"')
    expect(markup).toContain('aria-controls="mobile-players-panel"')
    expect(markup).toContain('aria-controls="mobile-properties-panel"')
    expect(markup).toContain('aria-controls="mobile-log-panel"')
  })
})


describe('Debt building sale controls', () => {
  it('enables selling an eligible building while the debtor resolves an obligation', () => {
    const base = createGame(['Ann', 'Bob'])
    const baltic = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const oriental = SPACES.findIndex((space) => space.name === 'Mediterranean Avenue')
    const game: GameState = {
      ...base,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 100 },
      owners: { [baltic]: 0, [oriental]: 0 },
      buildings: { [baltic]: 1 },
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 0 } : player),
    }
    const markup = renderPanel(game, false)
    const saleLabelIndex = markup.indexOf('Sell building — $25')
    const saleButtonStart = markup.lastIndexOf('<button', saleLabelIndex)
    const saleButtonEnd = markup.indexOf('</button>', saleLabelIndex) + '</button>'.length
    const saleButton = markup.slice(saleButtonStart, saleButtonEnd)
    expect(saleButton).toBeDefined()
    expect(saleButton).not.toContain("disabled")
    expect(markup).toContain('Mortgage</button>')
    expect(markup).toContain('Settle debt — $100')
  })
})

describe('Debt building sale actions', () => {
  it('shows an enabled sale action for the debtor during another player’s turn', () => {
    const base = createGame(['Ann', 'Bob'])
    const baltic = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const mediterranean = SPACES.findIndex((space) => space.name === 'Mediterranean Avenue')
    const game: GameState = {
      ...base,
      current: 1,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 100 },
      owners: { [baltic]: 0, [mediterranean]: 0 },
      buildings: { [baltic]: 1 },
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 0 } : player),
    }
    const markup = renderPanel(game, false)
    const label = 'Sell building — $25'
    const labelIndex = markup.indexOf(label)
    expect(labelIndex).toBeGreaterThanOrEqual(0)
    const buttonStart = markup.lastIndexOf('<button', labelIndex)
    const buttonEnd = markup.indexOf('</button>', labelIndex)
    expect(markup.slice(buttonStart, buttonEnd)).not.toContain('disabled')
  })
})


describe('Visible dice results', () => {
  it('shows both individual dice and their total after a normal roll', () => {
    const game = { ...createGame(['Ann', 'Bob']), dice: [2, 5] as const }
    const markup = renderPanel(game, false)
    expect(markup).toContain('aria-label="Dice rolled: 2 and 5, total 7"')
    expect(markup).toContain('aria-hidden="true">5')
    expect(markup).toContain('= 7')
  })

  it('shows both dice for a failed Jail attempt', () => {
    const game = {
      ...createGame(['Ann', 'Bob']),
      phase: 'jail' as const,
      dice: [1, 4] as const,
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('aria-label="Dice rolled: 1 and 4, total 5"')
    expect(markup).toContain('aria-hidden="true">4')
    expect(markup).toContain('= 5')
  })
})

describe('GamePanel property auction', () => {
  const auctionGame = (currentBidderId: number | null = 0, currentBid = 0): GameState => {
    const base = createGame(['Ann', 'Bob', 'Cara'])
    return {
      ...base,
      phase: 'auction',
      auction: {
        propertyIndex: SPACES.findIndex((space) => space.name === 'Baltic Avenue'),
        participants: [
          { playerId: 0, status: 'active' },
          { playerId: 1, status: 'active' },
          { playerId: 2, status: 'dropped' },
        ],
        turnOrder: [0, 1, 2],
        currentBidderId,
        currentBid,
        highestBidderId: currentBid > 0 ? 1 : null,
      },
      players: base.players.map((player) => player.id === 1
        ? { ...player, cash: 1200 }
        : player.id === 2 ? { ...player, cash: 900 } : player),
    }
  }

  it('presents the property, offer, leader, next bidder, cash and participant statuses', () => {
    const markup = renderPanel(auctionGame(0, 75), false)

    expect(markup).toContain('Property auction')
    expect(markup).toContain('Baltic Avenue')
    expect(markup).toContain('Current offer</dt><dd>$75')
    expect(markup).toContain('Leading bidder</dt><dd>Bob')
    expect(markup).toContain('Current participant</dt><dd>Ann')
    expect(markup).toContain('Available cash</dt><dd>$1,500')
    expect(markup).toContain('Withdrawn')
    expect(markup).toContain('Pass the device to Ann')
  })


  it('identifies a bankruptcy auction, mortgage interest, remaining queue and next participant', () => {
    const base = auctionGame(0, 75)
    const propertyIndex = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const game: GameState = {
      ...base,
      bankAuctionQueue: { propertyIndices: [SPACES.findIndex((space) => space.name === 'Park Place')], resumePhase: 'roll' },
      mortgaged: [propertyIndex],
    }

    const markup = renderPanel(game, false, true)

    expect(markup).toContain('Bankruptcy property auction')
    expect(markup).toContain('Bank auction — more properties will be auctioned after this one (1 remaining)')
    expect(markup).toContain('Mortgage retained on transfer. Winner must immediately pay $3 interest to the bank.')
    expect(markup).toContain('Current participant</dt><dd>Ann')
    expect(markup).toContain('Next participant</dt><dd>Bob')
    expect(markup).toContain('data-auction-kind="bankruptcy"')
  })

  it('shows the final bank auction in the queue without claiming more properties remain', () => {
    const game: GameState = {
      ...auctionGame(0, 0),
      bankAuctionQueue: { propertyIndices: [], resumePhase: 'endTurn' },
    }

    const markup = renderPanel(game, false, true)

    expect(markup).toContain('Bankruptcy property auction')
    expect(markup).toContain('Bank auction — final property in this queue')
    expect(markup).not.toContain('remaining)')
  })

  it('provides labelled, mobile-friendly numeric bidding controls and disables invalid offers', () => {
    const markup = renderPanel(auctionGame(0, 100), false)

    expect(markup).toContain('for="auction-bid"')
    expect(markup).toContain('inputMode="numeric"')
    expect(markup).toContain('min="101"')
    expect(markup).toContain('max="1500"')
    expect(markup).toContain('disabled="">Raise offer</button>')
    expect(markup).toContain('Drop out')
  })

  it('blocks invalid submissions and sends a valid bid for the acting participant', () => {
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    const values: unknown[] = []
    let stateIndex = 0
    vi.mocked(useState).mockImplementation(((initial: unknown) => {
      const index = stateIndex++
      values[index] ??= initial
      return [
        values[index],
        (next: unknown) => { values[index] = typeof next === 'function' ? next(values[index]) : next },
      ]
    }) as unknown as typeof useState)

    const onAuctionBid = vi.fn()
    const onAuctionDropOut = vi.fn()
    const render = () => {
      stateIndex = 0
      return GamePanel({
        game: auctionGame(1, 75),
        spaceName: 'Baltic Avenue',
        canBuy: false,
        canPayBail: false,
        canPayDebt: false,
        canUseJailCard: false,
        onRoll: vi.fn(),
        onPayBail: vi.fn(),
        onPayDebt: vi.fn(),
        onDeclareBankruptcy: vi.fn(),
        onUseJailCard: vi.fn(),
        onRollForDoubles: vi.fn(),
        onBuy: vi.fn(),
        onPass: vi.fn(),
        onAuctionBid,
        onAuctionDropOut,
        onEndTurn: vi.fn(),
        onMortgage: vi.fn(),
        onUnmortgage: vi.fn(),
        onBuildHouse: vi.fn(),
        onBuildHotel: vi.fn(),
        onSellBuilding: vi.fn(),
        onNewGame: vi.fn(),
        onRestart: vi.fn(),
      })
    }

    try {
      const tree = render()
      const bidInput = findElement(tree, (element) => element.type === 'input' && element.props.id === 'auction-bid')
      const form = findElement(tree, (element) => element.type === 'form')
      expect(bidInput).toBeDefined()
      expect(form).toBeDefined()

      bidInput?.props.onChange?.({ target: { value: '75' } } as never)
      findElement(render(), (element) => element.type === 'form')?.props.onSubmit?.({ preventDefault: vi.fn() } as never)
      expect(onAuctionBid).not.toHaveBeenCalled()

      findElement(render(), (element) => element.type === 'input' && element.props.id === 'auction-bid')
        ?.props.onChange?.({ target: { value: '1201' } } as never)
      findElement(render(), (element) => element.type === 'form')?.props.onSubmit?.({ preventDefault: vi.fn() } as never)
      expect(onAuctionBid).not.toHaveBeenCalled()

      findElement(render(), (element) => element.type === 'input' && element.props.id === 'auction-bid')
        ?.props.onChange?.({ target: { value: '120' } } as never)
      findElement(render(), (element) => element.type === 'form')?.props.onSubmit?.({ preventDefault: vi.fn() } as never)
      expect(onAuctionBid).toHaveBeenCalledWith(1, 120)
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('routes drop-out to the current bidder and changes the displayed participant when state advances', () => {
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    vi.mocked(useState).mockImplementation(((initial: unknown) => [initial, vi.fn()]) as unknown as typeof useState)
    const onAuctionBid = vi.fn()
    const onAuctionDropOut = vi.fn()
    const game = auctionGame(1, 75)
    try {
      const tree = GamePanel({
      game,
      spaceName: 'Baltic Avenue',
      canBuy: false,
      canPayBail: false,
      canPayDebt: false,
      canUseJailCard: false,
      onRoll: vi.fn(),
      onPayBail: vi.fn(),
      onPayDebt: vi.fn(),
      onDeclareBankruptcy: vi.fn(),
      onUseJailCard: vi.fn(),
      onRollForDoubles: vi.fn(),
      onBuy: vi.fn(),
      onPass: vi.fn(),
      onAuctionBid,
      onAuctionDropOut,
      onEndTurn: vi.fn(),
      onMortgage: vi.fn(),
      onUnmortgage: vi.fn(),
      onBuildHouse: vi.fn(),
      onBuildHotel: vi.fn(),
      onSellBuilding: vi.fn(),
      onNewGame: vi.fn(),
      onRestart: vi.fn(),
    })
    const dropButton = findElement(tree, (element) =>
      element.type === 'button' && element.props.children === 'Drop out',
    )

      dropButton?.props.onClick?.()
      expect(onAuctionDropOut).toHaveBeenCalledWith(1)
      expect(renderPanel(auctionGame(0, 75), false)).toContain('Current participant</dt><dd>Ann')
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('announces when no bidder action remains instead of showing active controls', () => {
    const markup = renderPanel(auctionGame(null, 50), false)

    expect(markup).toContain('The auction has no remaining bidder actions.')
    expect(markup).not.toContain('Raise offer')
    expect(markup).not.toContain('Drop out')
  })
})


describe('mobile gameplay sheets', () => {
  it('exposes auction and debt as labelled modal workflows with their primary actions', () => {
    const base = createGame(['Ann', 'Bob'])
    const auction: GameState = {
      ...base,
      phase: 'auction',
      auction: {
        propertyIndex: SPACES.findIndex((space) => space.name === 'Baltic Avenue'),
        participants: [{ playerId: 0, status: 'active' }, { playerId: 1, status: 'active' }],
        turnOrder: [0, 1], currentBidderId: 0, currentBid: 0, highestBidderId: null,
      },
    }
    const auctionMarkup = renderPanel(auction, false)
    expect(auctionMarkup).toContain('data-game-sheet="auction"')
    expect(auctionMarkup).toContain('role="dialog" aria-modal="true"')
    expect(auctionMarkup).toContain('tabindex="-1" data-game-sheet="auction"')
    expect(auctionMarkup).toContain('Raise offer')

    const debt: GameState = {
      ...base,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 100 },
    }
    const debtMarkup = renderPanel(debt, false)
    expect(debtMarkup).toContain('data-game-sheet="debt"')
    expect(debtMarkup).toContain('role="dialog" aria-modal="true"')
    expect(debtMarkup).toContain('tabindex="-1" data-game-sheet="debt"')
    expect(debtMarkup).toContain('Settle debt — $100')
    expect(debtMarkup).toContain('Declare bankruptcy')
  })

  it('keeps the trade form available on desktop and provides an explicit mobile sheet trigger', () => {
    const markup = renderPanel(createGame(['Ann', 'Bob']), false)
    expect(markup).toContain('class="panel__trade-launch"')
    expect(markup).toContain('data-game-sheet="trade-create"')
    expect(markup).toContain('data-sheet-open="false"')
    expect(markup).toContain('Review and send offer')
  })

  it('shows a private handover gate before exposing trade details or actions', () => {
    const game = {
      ...createGame(['Ann', 'Bob']),
      phase: 'trade' as const,
      trade: {
        proposerId: 0, recipientId: 1,
        offer: { cash: 125, properties: [], jailFreeCards: [] },
        request: { cash: 75, properties: [], jailFreeCards: [] },
        resumePhase: 'roll' as const,
      },
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('data-game-sheet="trade-confirmation"')
    expect(markup).toContain('role="dialog" aria-modal="true"')
    expect(markup).toContain('tabindex="-1" data-game-sheet="trade-confirmation"')
    expect(markup).toContain('data-dialog-initial-focus')
    expect(markup).toContain('data-trade-private="true"')
    expect(markup).toContain('Bob — Continue')
    expect(markup).not.toContain('Cash: $125')
    expect(markup).not.toContain('Cash: $75')
    expect(markup).not.toContain('Accept trade')
    expect(markup).not.toContain('Reject trade')
  })
})

describe('player trade interface', () => {
  const baltic = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
  const boardwalk = SPACES.findIndex((space) => space.name === 'Boardwalk')

  function pendingTrade(phase: 'trade' | 'debt' = 'trade'): GameState {
    const base = createGame(['Ann', 'Bob'])
    return {
      ...base,
      phase,
      trade: phase === 'trade' ? {
        proposerId: 0,
        recipientId: 1,
        offer: { cash: 125, properties: [baltic], jailFreeCards: ['chance'] },
        request: { cash: 75, properties: [boardwalk], jailFreeCards: ['communityChest'] },
        resumePhase: 'roll',
      } : null,
      owners: { [baltic]: 0, [boardwalk]: 1 },
      players: base.players.map((player) => player.id === 0
        ? { ...player, jailFreeCards: ['chance'] as const }
        : { ...player, jailFreeCards: ['communityChest'] as const }),
      debt: phase === 'debt' ? { debtorId: 0, creditorId: 1, amount: 200 } : null,
    }
  }

  it('keeps a pending human trade proposal out of the persistent log until handover', () => {
    const base = pendingTrade()
    const proposal = {
      id: 2,
      turn: 1,
      actorId: 0,
      type: 'trade',
      action: 'proposed',
      proposerId: 0,
      recipientId: 1,
      offer: { cash: 125, properties: [baltic], jailFreeCards: ['chance'] },
      request: { cash: 75, properties: [boardwalk], jailFreeCards: ['communityChest'] },
    } as unknown as NonNullable<GameState['events']>[number]
    const markup = renderPanel({ ...base, events: [...(base.events ?? []), proposal] }, false)
    expect(markup).toContain('Game log')
    expect(markup).not.toContain('proposed')
    expect(markup).not.toContain('Cash: $125')
    expect(markup).not.toContain('Cash: $75')
    expect(markup).not.toContain('Baltic Avenue')
    expect(markup).not.toContain('Boardwalk')
  })

  it('keeps offer values, properties and cards out of the DOM until the recipient takes control', () => {
    const markup = renderPanel(pendingTrade(), false)
    expect(markup).toContain('Trade offer — pass the device')
    expect(markup).toContain('Give the device to <strong>Bob</strong>')
    expect(markup).toContain('data-trade-private="true"')
    expect(markup).not.toContain('Ann gives')
    expect(markup).not.toContain('Bob gives')
    expect(markup).not.toContain('Cash: $125')
    expect(markup).not.toContain('Baltic Avenue')
    expect(markup).not.toContain('Chance')
    expect(markup).not.toContain('Cash: $75')
    expect(markup).not.toContain('Boardwalk')
    expect(markup).not.toContain('Community Chest')
  })

  it('skips the private handover gate when the receiving player is computer-controlled', () => {
    const baseGame = pendingTrade()
    const game = { ...baseGame, players: baseGame.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const } : player) }
    const markup = renderPanel(game, false)
    expect(markup).not.toContain('data-trade-private="true"')
    expect(markup).not.toContain('Give the device to')
    expect(markup).toContain('Ann gives')
    expect(markup).toContain('Bob gives')
    expect(markup).toContain('Cash: $125')
    expect(markup).toContain('Cash: $75')
    expect(markup).toContain('The computer is evaluating the offer')
    expect(markup).not.toContain('Accept trade')
    expect(markup).not.toContain('Reject trade')
  })

  it('keeps bot-originated offers private until the human recipient takes the device', () => {
    const baseGame = pendingTrade()
    const game = {
      ...baseGame,
      players: baseGame.players.map((player) => player.id === 0
        ? { ...player, controller: 'computer' as const }
        : player),
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('Trade offer — pass the device')
    expect(markup).toContain('Give the device to <strong>Bob</strong>')
    expect(markup).toContain('data-trade-private="true"')
    expect(markup).not.toContain('Cash: $125')
    expect(markup).not.toContain('Accept trade')
  })

  it('renders both sides only after the recipient handover state is revealed', () => {
    const game = pendingTrade()
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    vi.mocked(useState).mockImplementation(((initial: unknown) => [
      initial === null ? game.trade : initial,
      vi.fn(),
    ]) as unknown as typeof useState)
    try {
      const props = {
        game, spaceName: 'GO', canBuy: false, canPayBail: false, canPayDebt: false, canUseJailCard: false,
        onRoll: vi.fn(), onPayBail: vi.fn(), onPayDebt: vi.fn(), onDeclareBankruptcy: vi.fn(),
        onUseJailCard: vi.fn(), onRollForDoubles: vi.fn(), onBuy: vi.fn(), onPass: vi.fn(),
        onAuctionBid: vi.fn(), onAuctionDropOut: vi.fn(), onEndTurn: vi.fn(),
        onMortgage: vi.fn(), onUnmortgage: vi.fn(), onBuildHouse: vi.fn(), onBuildHotel: vi.fn(),
        onSellBuilding: vi.fn(), onAcceptTrade: vi.fn(), onRejectTrade: vi.fn(), onNewGame: vi.fn(), onRestart: vi.fn(),
      }
      const revealedMarkup = renderToStaticMarkup(React.createElement(GamePanel, props))
      expect(revealedMarkup).toContain('Ann gives')
      expect(revealedMarkup).toContain('Bob gives')
      expect(revealedMarkup).toContain('Cash: $125')
      expect(revealedMarkup).toContain('Baltic Avenue')
      expect(revealedMarkup).toContain('Chance')
      expect(revealedMarkup).toContain('Cash: $75')
      expect(revealedMarkup).toContain('Boardwalk')
      expect(revealedMarkup).toContain('Community Chest')
      expect(revealedMarkup).toContain('Accept trade')
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('provides labelled accept and decline actions for keyboard and assistive technology', () => {
    const game = pendingTrade()
    const onAcceptTrade = vi.fn()
    const onRejectTrade = vi.fn()
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    vi.mocked(useState).mockImplementation(((initial: unknown) => [initial === null ? game.trade : initial, vi.fn()]) as unknown as typeof useState)
    try {
      const tree = GamePanel({
      game, spaceName: 'GO', canBuy: false, canPayBail: false, canPayDebt: false, canUseJailCard: false,
      onRoll: vi.fn(), onPayBail: vi.fn(), onPayDebt: vi.fn(), onDeclareBankruptcy: vi.fn(),
      onUseJailCard: vi.fn(), onRollForDoubles: vi.fn(), onBuy: vi.fn(), onPass: vi.fn(),
      onAuctionBid: vi.fn(), onAuctionDropOut: vi.fn(), onEndTurn: vi.fn(),
      onMortgage: vi.fn(), onUnmortgage: vi.fn(), onBuildHouse: vi.fn(), onBuildHotel: vi.fn(),
        onSellBuilding: vi.fn(), onAcceptTrade, onRejectTrade, onNewGame: vi.fn(), onRestart: vi.fn(),
      })
    const dialog = findElement(tree, (element) => element.type === 'section' && element.props.role === 'dialog')
    expect(dialog?.props['aria-modal']).toBe('true')
    const accept = findElement(tree, (element) => element.type === 'button' && element.props.children === 'Accept trade')
    const decline = findElement(tree, (element) => element.type === 'button' && element.props.children === 'Reject trade')
    expect(accept).toBeDefined()
    expect(decline).toBeDefined()
    accept?.props.onClick()
    decline?.props.onClick()
      expect(onAcceptTrade).toHaveBeenCalledOnce()
      expect(onRejectTrade).toHaveBeenCalledOnce()
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('offers trade creation during debt and identifies the debtor assets', () => {
    const markup = renderPanel(pendingTrade('debt'), false)
    expect(markup).toContain('Propose trade')
    expect(markup).toContain('Choose a player')
    expect(markup).toContain('Cash (available: $1,500)')
    expect(markup).toContain('Baltic Avenue')
    expect(markup).not.toContain('Boardwalk</label>')
  })

  it('renders an accessible, responsive offer form with both asset directions', () => {
    const markup = renderPanel(createGame(['Ann', 'Bob']), false)
    expect(markup).toContain('aria-labelledby="trade-create-heading"')
    expect(markup).toContain('for="trade-recipient"')
    expect(markup).toContain('for="trade-offer-cash"')
    expect(markup).toContain('for="trade-request-cash"')
    expect(markup).toContain('You give')
    expect(markup).toContain('You receive')
    expect(markup).toContain('Review and send offer')
  })
})


describe('edition-aware currency in GamePanel controls and panels', () => {
  it.each([
    { editionId: 'usa', cash: '$1,234', price: '$60', mortgage: '$30', house: '$50' },
    { editionId: 'europe', cash: '1.234 €', price: '60 €', mortgage: '30 €', house: '50 €' },
    { editionId: 'poland', cash: '1 234 zł', price: '60 zł', mortgage: '30 zł', house: '50 zł' },
  ])('formats player balances and property action amounts for the $editionId edition without duplicate symbols', ({
    editionId, cash, price, mortgage, house,
  }) => {
    const base = createGame(['Ann', 'Bob'], { editionId })
    const game: GameState = {
      ...base,
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 1234 } : player),
      owners: { 1: 0, 3: 0 },
    }

    const markup = renderPanel(game, false)

    expect(markup).toContain(`<strong>Ann</strong> — ${cash}`)
    expect(markup).toContain(`<dt>Purchase price:</dt><dd>${price}</dd>`)
    expect(markup).toContain(`<dt>Mortgage value:</dt><dd>${mortgage}</dd>`)
    expect(markup).toContain(`Build house — ${house}`)
    expect(markup).not.toContain(`${cash.replace(/[0-9., ]/g, '')}${cash}`)
  })
})


describe('mobile action bar phase coverage', () => {
  it.each([
    ['roll', 'Roll dice'],
    ['jail', ''],
    ['decision', ''],
    ['endTurn', 'End turn'],
    ['auction', 'Raise offer'],
    ['debt', 'Settle debt'],
    ['trade', ''],
    ['gameOver', ''],
  ] as const)('renders the primary mobile action for the %s phase', (phase, expectedAction) => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      phase,
      debt: phase === 'debt' ? { debtorId: 0, creditorId: 1, amount: 100 } : null,
      auction: phase === 'auction' ? {
        propertyIndex: 1,
        participants: [{ playerId: 0, status: 'active' }, { playerId: 1, status: 'active' }],
        turnOrder: [0, 1], currentBidderId: 1, currentBid: 0, highestBidderId: null,
      } : null,
      trade: phase === 'trade' ? {
        proposerId: 0, recipientId: 1,
        offer: { cash: 0, properties: [], jailFreeCards: [] },
        request: { cash: 0, properties: [], jailFreeCards: [] },
        resumePhase: 'roll',
      } : null,
    }
    const markup = renderPanel(game, false)
    const actionBar = markup.slice(markup.indexOf('class="mobile-action-bar"'), markup.indexOf('<div class="panel__actions"'))
    expect(actionBar).toContain('role="region"')
    if (expectedAction) {
      expect(actionBar).toContain(expectedAction)
    } else {
      expect(actionBar).not.toContain('<button')
    }
  })
})

describe('computer player presentation', () => {
  it.each([
    ['en', 'Computer', 'Normal'],
    ['pl', 'Komputer', 'Normalny'],
    ['es', 'Ordenador', 'Normal'],
  ] as const)('labels computer players and their difficulty in the Players panel in %s', (language, label, difficulty) => {
    const baseGame = createGame(['Human', 'Bot'])
    const game = { ...baseGame, players: baseGame.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const, difficulty: 'normal' as const } : player) }
    const markup = renderPanel(game, false, false, language)
    expect(markup).toContain(label)
    expect(markup).toContain('🤖')
    expect(markup).toContain('aria-label=')
    expect(markup).toContain('Bot')
    expect(markup).toContain(difficulty)
  })

  it.each([
    ['en', 'Easy', 'Normal', 'Hard'],
    ['pl', 'Łatwy', 'Normalny', 'Trudny'],
    ['es', 'Fácil', 'Normal', 'Difícil'],
  ] as const)('shows every computer difficulty in the Players panel in %s', (language, easy, normal, hard) => {
    for (const [difficulty, label] of [['easy', easy], ['normal', normal], ['hard', hard]] as const) {
      const baseGame = createGame(['Human', 'Bot'])
      const game = {
        ...baseGame,
        players: baseGame.players.map((player) => player.id === 1
          ? { ...player, controller: 'computer' as const, difficulty }
          : player),
      }
      expect(renderPanel(game, false, false, language)).toContain(label)
    }
  })

  it.each(['usa', 'europe', 'poland'] as const)('shows computer status in the Players panel on the %s edition', (editionId) => {
    for (const [language, label] of [['en', 'Computer'], ['pl', 'Komputer'], ['es', 'Ordenador']] as const) {
      const baseGame = createGame(['Human', 'Bot'], { editionId })
      const game = { ...baseGame, players: baseGame.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const } : player) }
      const markup = renderPanel(game, false, false, language)
      expect(markup).toContain('🤖')
      expect(markup).toContain(label)
      expect(markup).toContain('Bot')
    }
  })
})


describe('Stage 41 navigation state and panel content', () => {
  it('marks the correct active player after a turn change without hiding secondary panels', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      current: 1,
      phase: 'roll',
      owners: { 1: 0, 3: 1 },
    }
    const tree = GamePanel({
      game, spaceName: 'Mediterranean Avenue', canBuy: false,
      canPayBail: false, canPayDebt: false, canUseJailCard: false,
      onRoll: vi.fn(), onPayBail: vi.fn(), onPayDebt: vi.fn(), onDeclareBankruptcy: vi.fn(),
      onUseJailCard: vi.fn(), onRollForDoubles: vi.fn(), onBuy: vi.fn(), onPass: vi.fn(),
      onAuctionBid: vi.fn(), onAuctionDropOut: vi.fn(), onEndTurn: vi.fn(),
      onMortgage: vi.fn(), onUnmortgage: vi.fn(), onBuildHouse: vi.fn(), onBuildHotel: vi.fn(),
      onSellBuilding: vi.fn(), onNewGame: vi.fn(), onRestart: vi.fn(),
    })
    const players = findElement(tree, (element) => element.props.id === 'mobile-players-panel')
    const properties = findElement(tree, (element) => element.props.id === 'mobile-properties-panel')
    const log = findElement(tree, (element) => element.props.id === 'mobile-log-panel')
    const activePlayer = findElement(players, (element) =>
      element.type === 'li' && element.props['aria-current'] === 'true',
    )
    expect(activePlayer).toBeDefined()
    expect(activePlayer?.props.children).toEqual(expect.anything())
    expect(findElement(activePlayer, (element) => element.type === 'strong')?.props.children).toBe('Bob')
    expect(findElement(properties, (element) => element.type === 'strong' && element.props.children === 'Mediterranean Avenue')).toBeUndefined()
    expect(findElement(properties, (element) => element.type === 'strong' && element.props.children === 'Baltic Avenue')).toBeDefined()
    expect(log).toBeDefined()
  })

  it('keeps the existing player list, owned-property summary and event history available through navigation', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      owners: { 1: 0 },
      events: [
        ...(base.events ?? []),
        { id: 2, turn: 1, actorId: 0, type: 'propertyPurchased', propertyIndex: 1, price: 60 },
      ],
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('id="mobile-players-panel"')
    expect(markup).toContain('Ann')
    expect(markup).toContain('Mediterranean Avenue')
    expect(markup).toContain('id="mobile-properties-panel"')
    expect(markup).toContain('id="mobile-log-panel"')
    expect(markup).toContain('Ann bought Mediterranean Avenue for $60')
  })
})


describe('Stage 41 mandatory contextual decisions', () => {
  it('presents property purchase and pass as a focused mandatory dialog', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      phase: 'decision',
      players: base.players.map((player) => player.id === 0 ? { ...player, position: 5 } : player),
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('data-game-sheet="purchase"')
    expect(markup).toContain('role="dialog"')
    expect(markup).toContain('aria-modal="true"')
    expect(markup).toContain('Reading Railroad')
    expect(markup).toContain('Buy property')
    expect(markup).toContain('Pass')
    expect(markup).not.toContain('class="panel__message"')
  })

  it('presents jail choices as a mandatory dialog and removes duplicate inline actions', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      phase: 'jail',
      players: base.players.map((player) => player.id === 0 ? { ...player, inJail: true } : player),
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('data-game-sheet="jail"')
    expect(markup).toContain('role="dialog"')
    expect(markup).toContain('aria-modal="true"')
    expect(markup).toContain('Pay bail')
    expect(markup).toContain('Roll for doubles')
    expect(markup.match(/Pay bail/g)?.length).toBe(1)
  })

  it('presents final standings and New game inside a focused game-over dialog', () => {
    const game: GameState = { ...createGame(['Ann', 'Bob']), phase: 'gameOver', winnerId: 0 }
    const markup = renderPanel(game, false)
    expect(markup).toContain('class="panel__game-over contextual-decision mobile-game-sheet"')
    expect(markup).toContain('role="dialog"')
    expect(markup).toContain('aria-modal="true"')
    expect(markup).toContain('Final standings')
    expect(markup).toContain('New game')
  })

  it('keeps auction, debt and trade as modal decisions with dialog semantics', () => {
    const base = createGame(['Ann', 'Bob'])
    const auction: GameState = {
      ...base,
      phase: 'auction',
      auction: {
        propertyIndex: 1,
        participants: [{ playerId: 0, status: 'active' }, { playerId: 1, status: 'active' }],
        turnOrder: [0, 1],
        currentBidderId: 0,
        currentBid: 0,
        highestBidderId: null,
      },
    }
    expect(renderPanel(auction, false)).toContain('data-game-sheet="auction"')
    expect(renderPanel(auction, false)).toContain('aria-modal="true"')

    const debt: GameState = {
      ...base,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 100 },
    }
    expect(renderPanel(debt, false)).toContain('data-game-sheet="debt"')
    expect(renderPanel(debt, false)).toContain('aria-modal="true"')

    const trade: GameState = {
      ...base,
      phase: 'trade',
      trade: {
        proposerId: 0, recipientId: 1,
        offer: { cash: 0, properties: [], jailFreeCards: [] },
        request: { cash: 0, properties: [], jailFreeCards: [] },
        resumePhase: 'roll',
      },
    }
    expect(renderPanel(trade, false)).toContain('data-game-sheet="trade-confirmation"')
    expect(renderPanel(trade, false)).toContain('aria-modal="true"')
    expect(renderPanel(trade, false)).toContain('data-trade-private="true"')
  })
})


  it('does not open human decision dialogs for computer-controlled turns', () => {
    const base = createGame(['Ann', 'Bot'])
    const computer = {
      ...base,
      current: 1,
      players: base.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const } : player),
    }
    expect(renderPanel({ ...computer, phase: 'decision' }, false)).not.toContain('data-game-sheet="purchase"')
    expect(renderPanel({ ...computer, phase: 'jail' }, false)).not.toContain('data-game-sheet="jail"')
  })


describe('Stage 41 localized navigation semantics', () => {
  it.each([
    ['en', 'Game panel navigation', 'Game'],
    ['pl', 'Nawigacja panelu gry', 'Gra'],
    ['es', 'Navegación del panel de juego', 'Juego'],
  ] as const)('renders translated tab names and accessible relationships in %s', (language, navigationLabel, gameLabel) => {
    const dictionary = getDictionary(language)
    const markup = renderPanel(createGame(['Ann', 'Bob']), false, false, language)

    expect(markup).toContain(`aria-label="${navigationLabel}"`)
    expect(markup).toContain(`>${gameLabel}</button>`)
    expect(markup).toContain(`>${dictionary.common.players}</button>`)
    expect(markup).toContain(`>${dictionary.common.properties}</button>`)
    expect(markup).toContain(`>${dictionary.log.title}</button>`)
    expect(markup).toContain('aria-controls="mobile-game-panel"')
    expect(markup).toContain('aria-controls="mobile-players-panel"')
    expect(markup).toContain('aria-controls="mobile-properties-panel"')
    expect(markup).toContain('aria-controls="mobile-log-panel"')
  })
})
 + cost + '</dd>')
    expect(markup).toContain('Unmortgage — 
    expect(markup).toContain('disabled=""')
  })

  it('enables unmortgaging when the player has exactly the required cash', () => {
    const base = createGame(['Ann', 'Bob'])
    const index = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const cost = unmortgageCost(SPACES[index] as Extract<typeof SPACES[number], { price: number }>)
    const game: GameState = {
      ...base,
      owners: { [index]: 0 },
      mortgaged: [index],
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: cost } : player),
    }
    const markup = renderPanel(game, false)
    const label = 'Unmortgage — $' + cost
    const labelIndex = markup.indexOf(label)
    const buttonStart = markup.lastIndexOf('<button', labelIndex)
    const buttonEnd = markup.indexOf('</button>', labelIndex) + '</button>'.length
    const buttonMarkup = markup.slice(buttonStart, buttonEnd)

    expect(buttonMarkup).toContain(label)
    expect(buttonMarkup).not.toContain('disabled')
  })
  it('calls the unmortgage action for the selected mortgaged property', () => {
    const base = createGame(['Ann', 'Bob'])
    const index = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const game: GameState = {
      ...base,
      owners: { [index]: 0 },
      mortgaged: [index],
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 100 } : player),
    }
    const onUnmortgage = vi.fn()
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    vi.mocked(useState).mockImplementation(((initial: unknown) => [initial, vi.fn()]) as unknown as typeof useState)
    try {
      const tree = GamePanel({
        game,
        spaceName: 'GO',
        canBuy: false,
        canPayBail: false,
        canPayDebt: false,
        canUseJailCard: false,
        onRoll: vi.fn(),
        onPayBail: vi.fn(),
        onPayDebt: vi.fn(),
        onDeclareBankruptcy: vi.fn(),
        onUseJailCard: vi.fn(),
        onRollForDoubles: vi.fn(),
        onBuy: vi.fn(),
        onPass: vi.fn(),
        onAuctionBid: vi.fn(),
        onAuctionDropOut: vi.fn(),
        onEndTurn: vi.fn(),
        onMortgage: vi.fn(),
        onUnmortgage,
        onBuildHouse: vi.fn(),
      onBuildHotel: vi.fn(),
      onSellBuilding: vi.fn(),
        onNewGame: vi.fn(),
        onRestart: vi.fn(),
      })
      const button = findElement(tree, (element) =>
        element.type === 'button' &&
        renderToStaticMarkup(element).includes('Unmortgage —'),
      )
      expect(button).toBeDefined()
      expect(button?.props.disabled).toBe(false)
      button?.props.onClick?.()
      expect(onUnmortgage).toHaveBeenCalledWith(index)
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('explains the immediate interest when mortgaged property is transferred', () => {
    const base = createGame(['Ann', 'Bob', 'Cara'])
    const index = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const game: GameState = {
      ...base,
      phase: 'endTurn',
      owners: { [index]: 0 },
      mortgaged: [index],
      bankruptcySummary: {
        debtorName: 'Bob',
        creditorName: 'Ann',
        cash: 0,
        properties: ['Baltic Avenue'],
        buildingProceeds: 0,
        jailFreeCards: [],
      },
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('immediately charged $3 in 10% mortgage interest')
    expect(markup).toContain('remain mortgaged')
  })
})


describe('Debt building sale controls', () => {
  it('enables selling an eligible building while the debtor resolves an obligation', () => {
    const base = createGame(['Ann', 'Bob'])
    const baltic = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const oriental = SPACES.findIndex((space) => space.name === 'Mediterranean Avenue')
    const game: GameState = {
      ...base,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 100 },
      owners: { [baltic]: 0, [oriental]: 0 },
      buildings: { [baltic]: 1 },
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 0 } : player),
    }
    const markup = renderPanel(game, false)
    const saleLabelIndex = markup.indexOf('Sell building — $25')
    const saleButtonStart = markup.lastIndexOf('<button', saleLabelIndex)
    const saleButtonEnd = markup.indexOf('</button>', saleLabelIndex) + '</button>'.length
    const saleButton = markup.slice(saleButtonStart, saleButtonEnd)
    expect(saleButton).toBeDefined()
    expect(saleButton).not.toContain("disabled")
    expect(markup).toContain('Mortgage</button>')
    expect(markup).toContain('Settle debt — $100')
  })
})

describe('Debt building sale actions', () => {
  it('shows an enabled sale action for the debtor during another player’s turn', () => {
    const base = createGame(['Ann', 'Bob'])
    const baltic = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const mediterranean = SPACES.findIndex((space) => space.name === 'Mediterranean Avenue')
    const game: GameState = {
      ...base,
      current: 1,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 100 },
      owners: { [baltic]: 0, [mediterranean]: 0 },
      buildings: { [baltic]: 1 },
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 0 } : player),
    }
    const markup = renderPanel(game, false)
    const label = 'Sell building — $25'
    const labelIndex = markup.indexOf(label)
    expect(labelIndex).toBeGreaterThanOrEqual(0)
    const buttonStart = markup.lastIndexOf('<button', labelIndex)
    const buttonEnd = markup.indexOf('</button>', labelIndex)
    expect(markup.slice(buttonStart, buttonEnd)).not.toContain('disabled')
  })
})


describe('Visible dice results', () => {
  it('shows both individual dice and their total after a normal roll', () => {
    const game = { ...createGame(['Ann', 'Bob']), dice: [2, 5] as const }
    const markup = renderPanel(game, false)
    expect(markup).toContain('aria-label="Dice rolled: 2 and 5, total 7"')
    expect(markup).toContain('aria-hidden="true">5')
    expect(markup).toContain('= 7')
  })

  it('shows both dice for a failed Jail attempt', () => {
    const game = {
      ...createGame(['Ann', 'Bob']),
      phase: 'jail' as const,
      dice: [1, 4] as const,
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('aria-label="Dice rolled: 1 and 4, total 5"')
    expect(markup).toContain('aria-hidden="true">4')
    expect(markup).toContain('= 5')
  })
})

describe('GamePanel property auction', () => {
  const auctionGame = (currentBidderId: number | null = 0, currentBid = 0): GameState => {
    const base = createGame(['Ann', 'Bob', 'Cara'])
    return {
      ...base,
      phase: 'auction',
      auction: {
        propertyIndex: SPACES.findIndex((space) => space.name === 'Baltic Avenue'),
        participants: [
          { playerId: 0, status: 'active' },
          { playerId: 1, status: 'active' },
          { playerId: 2, status: 'dropped' },
        ],
        turnOrder: [0, 1, 2],
        currentBidderId,
        currentBid,
        highestBidderId: currentBid > 0 ? 1 : null,
      },
      players: base.players.map((player) => player.id === 1
        ? { ...player, cash: 1200 }
        : player.id === 2 ? { ...player, cash: 900 } : player),
    }
  }

  it('presents the property, offer, leader, next bidder, cash and participant statuses', () => {
    const markup = renderPanel(auctionGame(0, 75), false)

    expect(markup).toContain('Property auction')
    expect(markup).toContain('Baltic Avenue')
    expect(markup).toContain('Current offer</dt><dd>$75')
    expect(markup).toContain('Leading bidder</dt><dd>Bob')
    expect(markup).toContain('Current participant</dt><dd>Ann')
    expect(markup).toContain('Available cash</dt><dd>$1,500')
    expect(markup).toContain('Withdrawn')
    expect(markup).toContain('Pass the device to Ann')
  })


  it('identifies a bankruptcy auction, mortgage interest, remaining queue and next participant', () => {
    const base = auctionGame(0, 75)
    const propertyIndex = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const game: GameState = {
      ...base,
      bankAuctionQueue: { propertyIndices: [SPACES.findIndex((space) => space.name === 'Park Place')], resumePhase: 'roll' },
      mortgaged: [propertyIndex],
    }

    const markup = renderPanel(game, false, true)

    expect(markup).toContain('Bankruptcy property auction')
    expect(markup).toContain('Bank auction — more properties will be auctioned after this one (1 remaining)')
    expect(markup).toContain('Mortgage retained on transfer. Winner must immediately pay $3 interest to the bank.')
    expect(markup).toContain('Current participant</dt><dd>Ann')
    expect(markup).toContain('Next participant</dt><dd>Bob')
    expect(markup).toContain('data-auction-kind="bankruptcy"')
  })

  it('shows the final bank auction in the queue without claiming more properties remain', () => {
    const game: GameState = {
      ...auctionGame(0, 0),
      bankAuctionQueue: { propertyIndices: [], resumePhase: 'endTurn' },
    }

    const markup = renderPanel(game, false, true)

    expect(markup).toContain('Bankruptcy property auction')
    expect(markup).toContain('Bank auction — final property in this queue')
    expect(markup).not.toContain('remaining)')
  })

  it('provides labelled, mobile-friendly numeric bidding controls and disables invalid offers', () => {
    const markup = renderPanel(auctionGame(0, 100), false)

    expect(markup).toContain('for="auction-bid"')
    expect(markup).toContain('inputMode="numeric"')
    expect(markup).toContain('min="101"')
    expect(markup).toContain('max="1500"')
    expect(markup).toContain('disabled="">Raise offer</button>')
    expect(markup).toContain('Drop out')
  })

  it('blocks invalid submissions and sends a valid bid for the acting participant', () => {
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    const values: unknown[] = []
    let stateIndex = 0
    vi.mocked(useState).mockImplementation(((initial: unknown) => {
      const index = stateIndex++
      values[index] ??= initial
      return [
        values[index],
        (next: unknown) => { values[index] = typeof next === 'function' ? next(values[index]) : next },
      ]
    }) as unknown as typeof useState)

    const onAuctionBid = vi.fn()
    const onAuctionDropOut = vi.fn()
    const render = () => {
      stateIndex = 0
      return GamePanel({
        game: auctionGame(1, 75),
        spaceName: 'Baltic Avenue',
        canBuy: false,
        canPayBail: false,
        canPayDebt: false,
        canUseJailCard: false,
        onRoll: vi.fn(),
        onPayBail: vi.fn(),
        onPayDebt: vi.fn(),
        onDeclareBankruptcy: vi.fn(),
        onUseJailCard: vi.fn(),
        onRollForDoubles: vi.fn(),
        onBuy: vi.fn(),
        onPass: vi.fn(),
        onAuctionBid,
        onAuctionDropOut,
        onEndTurn: vi.fn(),
        onMortgage: vi.fn(),
        onUnmortgage: vi.fn(),
        onBuildHouse: vi.fn(),
        onBuildHotel: vi.fn(),
        onSellBuilding: vi.fn(),
        onNewGame: vi.fn(),
        onRestart: vi.fn(),
      })
    }

    try {
      const tree = render()
      const bidInput = findElement(tree, (element) => element.type === 'input' && element.props.id === 'auction-bid')
      const form = findElement(tree, (element) => element.type === 'form')
      expect(bidInput).toBeDefined()
      expect(form).toBeDefined()

      bidInput?.props.onChange?.({ target: { value: '75' } } as never)
      findElement(render(), (element) => element.type === 'form')?.props.onSubmit?.({ preventDefault: vi.fn() } as never)
      expect(onAuctionBid).not.toHaveBeenCalled()

      findElement(render(), (element) => element.type === 'input' && element.props.id === 'auction-bid')
        ?.props.onChange?.({ target: { value: '1201' } } as never)
      findElement(render(), (element) => element.type === 'form')?.props.onSubmit?.({ preventDefault: vi.fn() } as never)
      expect(onAuctionBid).not.toHaveBeenCalled()

      findElement(render(), (element) => element.type === 'input' && element.props.id === 'auction-bid')
        ?.props.onChange?.({ target: { value: '120' } } as never)
      findElement(render(), (element) => element.type === 'form')?.props.onSubmit?.({ preventDefault: vi.fn() } as never)
      expect(onAuctionBid).toHaveBeenCalledWith(1, 120)
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('routes drop-out to the current bidder and changes the displayed participant when state advances', () => {
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    vi.mocked(useState).mockImplementation(((initial: unknown) => [initial, vi.fn()]) as unknown as typeof useState)
    const onAuctionBid = vi.fn()
    const onAuctionDropOut = vi.fn()
    const game = auctionGame(1, 75)
    try {
      const tree = GamePanel({
      game,
      spaceName: 'Baltic Avenue',
      canBuy: false,
      canPayBail: false,
      canPayDebt: false,
      canUseJailCard: false,
      onRoll: vi.fn(),
      onPayBail: vi.fn(),
      onPayDebt: vi.fn(),
      onDeclareBankruptcy: vi.fn(),
      onUseJailCard: vi.fn(),
      onRollForDoubles: vi.fn(),
      onBuy: vi.fn(),
      onPass: vi.fn(),
      onAuctionBid,
      onAuctionDropOut,
      onEndTurn: vi.fn(),
      onMortgage: vi.fn(),
      onUnmortgage: vi.fn(),
      onBuildHouse: vi.fn(),
      onBuildHotel: vi.fn(),
      onSellBuilding: vi.fn(),
      onNewGame: vi.fn(),
      onRestart: vi.fn(),
    })
    const dropButton = findElement(tree, (element) =>
      element.type === 'button' && element.props.children === 'Drop out',
    )

      dropButton?.props.onClick?.()
      expect(onAuctionDropOut).toHaveBeenCalledWith(1)
      expect(renderPanel(auctionGame(0, 75), false)).toContain('Current participant</dt><dd>Ann')
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('announces when no bidder action remains instead of showing active controls', () => {
    const markup = renderPanel(auctionGame(null, 50), false)

    expect(markup).toContain('The auction has no remaining bidder actions.')
    expect(markup).not.toContain('Raise offer')
    expect(markup).not.toContain('Drop out')
  })
})


describe('mobile gameplay sheets', () => {
  it('exposes auction and debt as labelled modal workflows with their primary actions', () => {
    const base = createGame(['Ann', 'Bob'])
    const auction: GameState = {
      ...base,
      phase: 'auction',
      auction: {
        propertyIndex: SPACES.findIndex((space) => space.name === 'Baltic Avenue'),
        participants: [{ playerId: 0, status: 'active' }, { playerId: 1, status: 'active' }],
        turnOrder: [0, 1], currentBidderId: 0, currentBid: 0, highestBidderId: null,
      },
    }
    const auctionMarkup = renderPanel(auction, false)
    expect(auctionMarkup).toContain('data-game-sheet="auction"')
    expect(auctionMarkup).toContain('role="dialog" aria-modal="true"')
    expect(auctionMarkup).toContain('tabindex="-1" data-game-sheet="auction"')
    expect(auctionMarkup).toContain('Raise offer')

    const debt: GameState = {
      ...base,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 100 },
    }
    const debtMarkup = renderPanel(debt, false)
    expect(debtMarkup).toContain('data-game-sheet="debt"')
    expect(debtMarkup).toContain('role="dialog" aria-modal="true"')
    expect(debtMarkup).toContain('tabindex="-1" data-game-sheet="debt"')
    expect(debtMarkup).toContain('Settle debt — $100')
    expect(debtMarkup).toContain('Declare bankruptcy')
  })

  it('keeps the trade form available on desktop and provides an explicit mobile sheet trigger', () => {
    const markup = renderPanel(createGame(['Ann', 'Bob']), false)
    expect(markup).toContain('class="panel__trade-launch"')
    expect(markup).toContain('data-game-sheet="trade-create"')
    expect(markup).toContain('data-sheet-open="false"')
    expect(markup).toContain('Review and send offer')
  })

  it('shows a private handover gate before exposing trade details or actions', () => {
    const game = {
      ...createGame(['Ann', 'Bob']),
      phase: 'trade' as const,
      trade: {
        proposerId: 0, recipientId: 1,
        offer: { cash: 125, properties: [], jailFreeCards: [] },
        request: { cash: 75, properties: [], jailFreeCards: [] },
        resumePhase: 'roll' as const,
      },
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('data-game-sheet="trade-confirmation"')
    expect(markup).toContain('role="dialog" aria-modal="true"')
    expect(markup).toContain('tabindex="-1" data-game-sheet="trade-confirmation"')
    expect(markup).toContain('data-dialog-initial-focus')
    expect(markup).toContain('data-trade-private="true"')
    expect(markup).toContain('Bob — Continue')
    expect(markup).not.toContain('Cash: $125')
    expect(markup).not.toContain('Cash: $75')
    expect(markup).not.toContain('Accept trade')
    expect(markup).not.toContain('Reject trade')
  })
})

describe('player trade interface', () => {
  const baltic = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
  const boardwalk = SPACES.findIndex((space) => space.name === 'Boardwalk')

  function pendingTrade(phase: 'trade' | 'debt' = 'trade'): GameState {
    const base = createGame(['Ann', 'Bob'])
    return {
      ...base,
      phase,
      trade: phase === 'trade' ? {
        proposerId: 0,
        recipientId: 1,
        offer: { cash: 125, properties: [baltic], jailFreeCards: ['chance'] },
        request: { cash: 75, properties: [boardwalk], jailFreeCards: ['communityChest'] },
        resumePhase: 'roll',
      } : null,
      owners: { [baltic]: 0, [boardwalk]: 1 },
      players: base.players.map((player) => player.id === 0
        ? { ...player, jailFreeCards: ['chance'] as const }
        : { ...player, jailFreeCards: ['communityChest'] as const }),
      debt: phase === 'debt' ? { debtorId: 0, creditorId: 1, amount: 200 } : null,
    }
  }

  it('keeps a pending human trade proposal out of the persistent log until handover', () => {
    const base = pendingTrade()
    const proposal = {
      id: 2,
      turn: 1,
      actorId: 0,
      type: 'trade',
      action: 'proposed',
      proposerId: 0,
      recipientId: 1,
      offer: { cash: 125, properties: [baltic], jailFreeCards: ['chance'] },
      request: { cash: 75, properties: [boardwalk], jailFreeCards: ['communityChest'] },
    } as unknown as NonNullable<GameState['events']>[number]
    const markup = renderPanel({ ...base, events: [...(base.events ?? []), proposal] }, false)
    expect(markup).toContain('Game log')
    expect(markup).not.toContain('proposed')
    expect(markup).not.toContain('Cash: $125')
    expect(markup).not.toContain('Cash: $75')
    expect(markup).not.toContain('Baltic Avenue')
    expect(markup).not.toContain('Boardwalk')
  })

  it('keeps offer values, properties and cards out of the DOM until the recipient takes control', () => {
    const markup = renderPanel(pendingTrade(), false)
    expect(markup).toContain('Trade offer — pass the device')
    expect(markup).toContain('Give the device to <strong>Bob</strong>')
    expect(markup).toContain('data-trade-private="true"')
    expect(markup).not.toContain('Ann gives')
    expect(markup).not.toContain('Bob gives')
    expect(markup).not.toContain('Cash: $125')
    expect(markup).not.toContain('Baltic Avenue')
    expect(markup).not.toContain('Chance')
    expect(markup).not.toContain('Cash: $75')
    expect(markup).not.toContain('Boardwalk')
    expect(markup).not.toContain('Community Chest')
  })

  it('skips the private handover gate when the receiving player is computer-controlled', () => {
    const baseGame = pendingTrade()
    const game = { ...baseGame, players: baseGame.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const } : player) }
    const markup = renderPanel(game, false)
    expect(markup).not.toContain('data-trade-private="true"')
    expect(markup).not.toContain('Give the device to')
    expect(markup).toContain('Ann gives')
    expect(markup).toContain('Bob gives')
    expect(markup).toContain('Cash: $125')
    expect(markup).toContain('Cash: $75')
    expect(markup).toContain('The computer is evaluating the offer')
    expect(markup).not.toContain('Accept trade')
    expect(markup).not.toContain('Reject trade')
  })

  it('keeps bot-originated offers private until the human recipient takes the device', () => {
    const baseGame = pendingTrade()
    const game = {
      ...baseGame,
      players: baseGame.players.map((player) => player.id === 0
        ? { ...player, controller: 'computer' as const }
        : player),
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('Trade offer — pass the device')
    expect(markup).toContain('Give the device to <strong>Bob</strong>')
    expect(markup).toContain('data-trade-private="true"')
    expect(markup).not.toContain('Cash: $125')
    expect(markup).not.toContain('Accept trade')
  })

  it('renders both sides only after the recipient handover state is revealed', () => {
    const game = pendingTrade()
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    vi.mocked(useState).mockImplementation(((initial: unknown) => [
      initial === null ? game.trade : initial,
      vi.fn(),
    ]) as unknown as typeof useState)
    try {
      const props = {
        game, spaceName: 'GO', canBuy: false, canPayBail: false, canPayDebt: false, canUseJailCard: false,
        onRoll: vi.fn(), onPayBail: vi.fn(), onPayDebt: vi.fn(), onDeclareBankruptcy: vi.fn(),
        onUseJailCard: vi.fn(), onRollForDoubles: vi.fn(), onBuy: vi.fn(), onPass: vi.fn(),
        onAuctionBid: vi.fn(), onAuctionDropOut: vi.fn(), onEndTurn: vi.fn(),
        onMortgage: vi.fn(), onUnmortgage: vi.fn(), onBuildHouse: vi.fn(), onBuildHotel: vi.fn(),
        onSellBuilding: vi.fn(), onAcceptTrade: vi.fn(), onRejectTrade: vi.fn(), onNewGame: vi.fn(), onRestart: vi.fn(),
      }
      const revealedMarkup = renderToStaticMarkup(React.createElement(GamePanel, props))
      expect(revealedMarkup).toContain('Ann gives')
      expect(revealedMarkup).toContain('Bob gives')
      expect(revealedMarkup).toContain('Cash: $125')
      expect(revealedMarkup).toContain('Baltic Avenue')
      expect(revealedMarkup).toContain('Chance')
      expect(revealedMarkup).toContain('Cash: $75')
      expect(revealedMarkup).toContain('Boardwalk')
      expect(revealedMarkup).toContain('Community Chest')
      expect(revealedMarkup).toContain('Accept trade')
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('provides labelled accept and decline actions for keyboard and assistive technology', () => {
    const game = pendingTrade()
    const onAcceptTrade = vi.fn()
    const onRejectTrade = vi.fn()
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    vi.mocked(useState).mockImplementation(((initial: unknown) => [initial === null ? game.trade : initial, vi.fn()]) as unknown as typeof useState)
    try {
      const tree = GamePanel({
      game, spaceName: 'GO', canBuy: false, canPayBail: false, canPayDebt: false, canUseJailCard: false,
      onRoll: vi.fn(), onPayBail: vi.fn(), onPayDebt: vi.fn(), onDeclareBankruptcy: vi.fn(),
      onUseJailCard: vi.fn(), onRollForDoubles: vi.fn(), onBuy: vi.fn(), onPass: vi.fn(),
      onAuctionBid: vi.fn(), onAuctionDropOut: vi.fn(), onEndTurn: vi.fn(),
      onMortgage: vi.fn(), onUnmortgage: vi.fn(), onBuildHouse: vi.fn(), onBuildHotel: vi.fn(),
        onSellBuilding: vi.fn(), onAcceptTrade, onRejectTrade, onNewGame: vi.fn(), onRestart: vi.fn(),
      })
    const dialog = findElement(tree, (element) => element.type === 'section' && element.props.role === 'dialog')
    expect(dialog?.props['aria-modal']).toBe('true')
    const accept = findElement(tree, (element) => element.type === 'button' && element.props.children === 'Accept trade')
    const decline = findElement(tree, (element) => element.type === 'button' && element.props.children === 'Reject trade')
    expect(accept).toBeDefined()
    expect(decline).toBeDefined()
    accept?.props.onClick()
    decline?.props.onClick()
      expect(onAcceptTrade).toHaveBeenCalledOnce()
      expect(onRejectTrade).toHaveBeenCalledOnce()
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('offers trade creation during debt and identifies the debtor assets', () => {
    const markup = renderPanel(pendingTrade('debt'), false)
    expect(markup).toContain('Propose trade')
    expect(markup).toContain('Choose a player')
    expect(markup).toContain('Cash (available: $1,500)')
    expect(markup).toContain('Baltic Avenue')
    expect(markup).not.toContain('Boardwalk</label>')
  })

  it('renders an accessible, responsive offer form with both asset directions', () => {
    const markup = renderPanel(createGame(['Ann', 'Bob']), false)
    expect(markup).toContain('aria-labelledby="trade-create-heading"')
    expect(markup).toContain('for="trade-recipient"')
    expect(markup).toContain('for="trade-offer-cash"')
    expect(markup).toContain('for="trade-request-cash"')
    expect(markup).toContain('You give')
    expect(markup).toContain('You receive')
    expect(markup).toContain('Review and send offer')
  })
})


describe('edition-aware currency in GamePanel controls and panels', () => {
  it.each([
    { editionId: 'usa', cash: '$1,234', price: '$60', mortgage: '$30', house: '$50' },
    { editionId: 'europe', cash: '1.234 €', price: '60 €', mortgage: '30 €', house: '50 €' },
    { editionId: 'poland', cash: '1 234 zł', price: '60 zł', mortgage: '30 zł', house: '50 zł' },
  ])('formats player balances and property action amounts for the $editionId edition without duplicate symbols', ({
    editionId, cash, price, mortgage, house,
  }) => {
    const base = createGame(['Ann', 'Bob'], { editionId })
    const game: GameState = {
      ...base,
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 1234 } : player),
      owners: { 1: 0, 3: 0 },
    }

    const markup = renderPanel(game, false)

    expect(markup).toContain(`<strong>Ann</strong> — ${cash}`)
    expect(markup).toContain(`<dt>Purchase price:</dt><dd>${price}</dd>`)
    expect(markup).toContain(`<dt>Mortgage value:</dt><dd>${mortgage}</dd>`)
    expect(markup).toContain(`Build house — ${house}`)
    expect(markup).not.toContain(`${cash.replace(/[0-9., ]/g, '')}${cash}`)
  })
})


describe('mobile action bar phase coverage', () => {
  it.each([
    ['roll', 'Roll dice'],
    ['jail', ''],
    ['decision', ''],
    ['endTurn', 'End turn'],
    ['auction', 'Raise offer'],
    ['debt', 'Settle debt'],
    ['trade', ''],
    ['gameOver', ''],
  ] as const)('renders the primary mobile action for the %s phase', (phase, expectedAction) => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      phase,
      debt: phase === 'debt' ? { debtorId: 0, creditorId: 1, amount: 100 } : null,
      auction: phase === 'auction' ? {
        propertyIndex: 1,
        participants: [{ playerId: 0, status: 'active' }, { playerId: 1, status: 'active' }],
        turnOrder: [0, 1], currentBidderId: 1, currentBid: 0, highestBidderId: null,
      } : null,
      trade: phase === 'trade' ? {
        proposerId: 0, recipientId: 1,
        offer: { cash: 0, properties: [], jailFreeCards: [] },
        request: { cash: 0, properties: [], jailFreeCards: [] },
        resumePhase: 'roll',
      } : null,
    }
    const markup = renderPanel(game, false)
    const actionBar = markup.slice(markup.indexOf('class="mobile-action-bar"'), markup.indexOf('<div class="panel__actions"'))
    expect(actionBar).toContain('role="region"')
    if (expectedAction) {
      expect(actionBar).toContain(expectedAction)
    } else {
      expect(actionBar).not.toContain('<button')
    }
  })
})

describe('computer player presentation', () => {
  it.each([
    ['en', 'Computer', 'Normal'],
    ['pl', 'Komputer', 'Normalny'],
    ['es', 'Ordenador', 'Normal'],
  ] as const)('labels computer players and their difficulty in the Players panel in %s', (language, label, difficulty) => {
    const baseGame = createGame(['Human', 'Bot'])
    const game = { ...baseGame, players: baseGame.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const, difficulty: 'normal' as const } : player) }
    const markup = renderPanel(game, false, false, language)
    expect(markup).toContain(label)
    expect(markup).toContain('🤖')
    expect(markup).toContain('aria-label=')
    expect(markup).toContain('Bot')
    expect(markup).toContain(difficulty)
  })

  it.each([
    ['en', 'Easy', 'Normal', 'Hard'],
    ['pl', 'Łatwy', 'Normalny', 'Trudny'],
    ['es', 'Fácil', 'Normal', 'Difícil'],
  ] as const)('shows every computer difficulty in the Players panel in %s', (language, easy, normal, hard) => {
    for (const [difficulty, label] of [['easy', easy], ['normal', normal], ['hard', hard]] as const) {
      const baseGame = createGame(['Human', 'Bot'])
      const game = {
        ...baseGame,
        players: baseGame.players.map((player) => player.id === 1
          ? { ...player, controller: 'computer' as const, difficulty }
          : player),
      }
      expect(renderPanel(game, false, false, language)).toContain(label)
    }
  })

  it.each(['usa', 'europe', 'poland'] as const)('shows computer status in the Players panel on the %s edition', (editionId) => {
    for (const [language, label] of [['en', 'Computer'], ['pl', 'Komputer'], ['es', 'Ordenador']] as const) {
      const baseGame = createGame(['Human', 'Bot'], { editionId })
      const game = { ...baseGame, players: baseGame.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const } : player) }
      const markup = renderPanel(game, false, false, language)
      expect(markup).toContain('🤖')
      expect(markup).toContain(label)
      expect(markup).toContain('Bot')
    }
  })
})


describe('Stage 41 navigation state and panel content', () => {
  it('marks the correct active player after a turn change without hiding secondary panels', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      current: 1,
      phase: 'roll',
      owners: { 1: 0, 3: 1 },
    }
    const tree = GamePanel({
      game, spaceName: 'Mediterranean Avenue', canBuy: false,
      canPayBail: false, canPayDebt: false, canUseJailCard: false,
      onRoll: vi.fn(), onPayBail: vi.fn(), onPayDebt: vi.fn(), onDeclareBankruptcy: vi.fn(),
      onUseJailCard: vi.fn(), onRollForDoubles: vi.fn(), onBuy: vi.fn(), onPass: vi.fn(),
      onAuctionBid: vi.fn(), onAuctionDropOut: vi.fn(), onEndTurn: vi.fn(),
      onMortgage: vi.fn(), onUnmortgage: vi.fn(), onBuildHouse: vi.fn(), onBuildHotel: vi.fn(),
      onSellBuilding: vi.fn(), onNewGame: vi.fn(), onRestart: vi.fn(),
    })
    const players = findElement(tree, (element) => element.props.id === 'mobile-players-panel')
    const properties = findElement(tree, (element) => element.props.id === 'mobile-properties-panel')
    const log = findElement(tree, (element) => element.props.id === 'mobile-log-panel')
    const activePlayer = findElement(players, (element) =>
      element.type === 'li' && element.props['aria-current'] === 'true',
    )
    expect(activePlayer).toBeDefined()
    expect(activePlayer?.props.children).toEqual(expect.anything())
    expect(findElement(activePlayer, (element) => element.type === 'strong')?.props.children).toBe('Bob')
    expect(findElement(properties, (element) => element.type === 'strong' && element.props.children === 'Mediterranean Avenue')).toBeUndefined()
    expect(findElement(properties, (element) => element.type === 'strong' && element.props.children === 'Baltic Avenue')).toBeDefined()
    expect(log).toBeDefined()
  })

  it('keeps the existing player list, owned-property summary and event history available through navigation', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      owners: { 1: 0 },
      events: [
        ...(base.events ?? []),
        { id: 2, turn: 1, actorId: 0, type: 'propertyPurchased', propertyIndex: 1, price: 60 },
      ],
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('id="mobile-players-panel"')
    expect(markup).toContain('Ann')
    expect(markup).toContain('Mediterranean Avenue')
    expect(markup).toContain('id="mobile-properties-panel"')
    expect(markup).toContain('id="mobile-log-panel"')
    expect(markup).toContain('Ann bought Mediterranean Avenue for $60')
  })
})


describe('Stage 41 mandatory contextual decisions', () => {
  it('presents property purchase and pass as a focused mandatory dialog', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      phase: 'decision',
      players: base.players.map((player) => player.id === 0 ? { ...player, position: 5 } : player),
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('data-game-sheet="purchase"')
    expect(markup).toContain('role="dialog"')
    expect(markup).toContain('aria-modal="true"')
    expect(markup).toContain('Reading Railroad')
    expect(markup).toContain('Buy property')
    expect(markup).toContain('Pass')
    expect(markup).not.toContain('class="panel__message"')
  })

  it('presents jail choices as a mandatory dialog and removes duplicate inline actions', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      phase: 'jail',
      players: base.players.map((player) => player.id === 0 ? { ...player, inJail: true } : player),
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('data-game-sheet="jail"')
    expect(markup).toContain('role="dialog"')
    expect(markup).toContain('aria-modal="true"')
    expect(markup).toContain('Pay bail')
    expect(markup).toContain('Roll for doubles')
    expect(markup.match(/Pay bail/g)?.length).toBe(1)
  })

  it('presents final standings and New game inside a focused game-over dialog', () => {
    const game: GameState = { ...createGame(['Ann', 'Bob']), phase: 'gameOver', winnerId: 0 }
    const markup = renderPanel(game, false)
    expect(markup).toContain('class="panel__game-over contextual-decision mobile-game-sheet"')
    expect(markup).toContain('role="dialog"')
    expect(markup).toContain('aria-modal="true"')
    expect(markup).toContain('Final standings')
    expect(markup).toContain('New game')
  })

  it('keeps auction, debt and trade as modal decisions with dialog semantics', () => {
    const base = createGame(['Ann', 'Bob'])
    const auction: GameState = {
      ...base,
      phase: 'auction',
      auction: {
        propertyIndex: 1,
        participants: [{ playerId: 0, status: 'active' }, { playerId: 1, status: 'active' }],
        turnOrder: [0, 1],
        currentBidderId: 0,
        currentBid: 0,
        highestBidderId: null,
      },
    }
    expect(renderPanel(auction, false)).toContain('data-game-sheet="auction"')
    expect(renderPanel(auction, false)).toContain('aria-modal="true"')

    const debt: GameState = {
      ...base,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 100 },
    }
    expect(renderPanel(debt, false)).toContain('data-game-sheet="debt"')
    expect(renderPanel(debt, false)).toContain('aria-modal="true"')

    const trade: GameState = {
      ...base,
      phase: 'trade',
      trade: {
        proposerId: 0, recipientId: 1,
        offer: { cash: 0, properties: [], jailFreeCards: [] },
        request: { cash: 0, properties: [], jailFreeCards: [] },
        resumePhase: 'roll',
      },
    }
    expect(renderPanel(trade, false)).toContain('data-game-sheet="trade-confirmation"')
    expect(renderPanel(trade, false)).toContain('aria-modal="true"')
    expect(renderPanel(trade, false)).toContain('data-trade-private="true"')
  })
})


  it('does not open human decision dialogs for computer-controlled turns', () => {
    const base = createGame(['Ann', 'Bot'])
    const computer = {
      ...base,
      current: 1,
      players: base.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const } : player),
    }
    expect(renderPanel({ ...computer, phase: 'decision' }, false)).not.toContain('data-game-sheet="purchase"')
    expect(renderPanel({ ...computer, phase: 'jail' }, false)).not.toContain('data-game-sheet="jail"')
  })


describe('Stage 41 localized navigation semantics', () => {
  it.each([
    ['en', 'Game panel navigation', 'Game'],
    ['pl', 'Nawigacja panelu gry', 'Gra'],
    ['es', 'Navegación del panel de juego', 'Juego'],
  ] as const)('renders translated tab names and accessible relationships in %s', (language, navigationLabel, gameLabel) => {
    const dictionary = getDictionary(language)
    const markup = renderPanel(createGame(['Ann', 'Bob']), false, false, language)

    expect(markup).toContain(`aria-label="${navigationLabel}"`)
    expect(markup).toContain(`>${gameLabel}</button>`)
    expect(markup).toContain(`>${dictionary.common.players}</button>`)
    expect(markup).toContain(`>${dictionary.common.properties}</button>`)
    expect(markup).toContain(`>${dictionary.log.title}</button>`)
    expect(markup).toContain('aria-controls="mobile-game-panel"')
    expect(markup).toContain('aria-controls="mobile-players-panel"')
    expect(markup).toContain('aria-controls="mobile-properties-panel"')
    expect(markup).toContain('aria-controls="mobile-log-panel"')
  })
})
 + cost + '</dd>')
    expect(markup).toContain('Unmortgage — $' + cost)
    expect(markup).toContain('disabled=""')
  })

  it('enables unmortgaging when the player has exactly the required cash', () => {
    const base = createGame(['Ann', 'Bob'])
    const index = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const cost = unmortgageCost(SPACES[index] as Extract<typeof SPACES[number], { price: number }>)
    const game: GameState = {
      ...base,
      owners: { [index]: 0 },
      mortgaged: [index],
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: cost } : player),
    }
    const markup = renderPanel(game, false)
    const label = 'Unmortgage — $' + cost
    const labelIndex = markup.indexOf(label)
    const buttonStart = markup.lastIndexOf('<button', labelIndex)
    const buttonEnd = markup.indexOf('</button>', labelIndex) + '</button>'.length
    const buttonMarkup = markup.slice(buttonStart, buttonEnd)

    expect(buttonMarkup).toContain(label)
    expect(buttonMarkup).not.toContain('disabled')
  })
  it('calls the unmortgage action for the selected mortgaged property', () => {
    const base = createGame(['Ann', 'Bob'])
    const index = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const game: GameState = {
      ...base,
      owners: { [index]: 0 },
      mortgaged: [index],
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 100 } : player),
    }
    const onUnmortgage = vi.fn()
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    vi.mocked(useState).mockImplementation(((initial: unknown) => [initial, vi.fn()]) as unknown as typeof useState)
    try {
      const tree = GamePanel({
        game,
        spaceName: 'GO',
        canBuy: false,
        canPayBail: false,
        canPayDebt: false,
        canUseJailCard: false,
        onRoll: vi.fn(),
        onPayBail: vi.fn(),
        onPayDebt: vi.fn(),
        onDeclareBankruptcy: vi.fn(),
        onUseJailCard: vi.fn(),
        onRollForDoubles: vi.fn(),
        onBuy: vi.fn(),
        onPass: vi.fn(),
        onAuctionBid: vi.fn(),
        onAuctionDropOut: vi.fn(),
        onEndTurn: vi.fn(),
        onMortgage: vi.fn(),
        onUnmortgage,
        onBuildHouse: vi.fn(),
      onBuildHotel: vi.fn(),
      onSellBuilding: vi.fn(),
        onNewGame: vi.fn(),
        onRestart: vi.fn(),
      })
      const button = findElement(tree, (element) =>
        element.type === 'button' &&
        renderToStaticMarkup(element).includes('Unmortgage —'),
      )
      expect(button).toBeDefined()
      expect(button?.props.disabled).toBe(false)
      button?.props.onClick?.()
      expect(onUnmortgage).toHaveBeenCalledWith(index)
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('explains the immediate interest when mortgaged property is transferred', () => {
    const base = createGame(['Ann', 'Bob', 'Cara'])
    const index = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const game: GameState = {
      ...base,
      phase: 'endTurn',
      owners: { [index]: 0 },
      mortgaged: [index],
      bankruptcySummary: {
        debtorName: 'Bob',
        creditorName: 'Ann',
        cash: 0,
        properties: ['Baltic Avenue'],
        buildingProceeds: 0,
        jailFreeCards: [],
      },
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('immediately charged $3 in 10% mortgage interest')
    expect(markup).toContain('remain mortgaged')
  })
})


describe('Debt building sale controls', () => {
  it('enables selling an eligible building while the debtor resolves an obligation', () => {
    const base = createGame(['Ann', 'Bob'])
    const baltic = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const oriental = SPACES.findIndex((space) => space.name === 'Mediterranean Avenue')
    const game: GameState = {
      ...base,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 100 },
      owners: { [baltic]: 0, [oriental]: 0 },
      buildings: { [baltic]: 1 },
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 0 } : player),
    }
    const markup = renderPanel(game, false)
    const saleLabelIndex = markup.indexOf('Sell building — $25')
    const saleButtonStart = markup.lastIndexOf('<button', saleLabelIndex)
    const saleButtonEnd = markup.indexOf('</button>', saleLabelIndex) + '</button>'.length
    const saleButton = markup.slice(saleButtonStart, saleButtonEnd)
    expect(saleButton).toBeDefined()
    expect(saleButton).not.toContain("disabled")
    expect(markup).toContain('Mortgage</button>')
    expect(markup).toContain('Settle debt — $100')
  })
})

describe('Debt building sale actions', () => {
  it('shows an enabled sale action for the debtor during another player’s turn', () => {
    const base = createGame(['Ann', 'Bob'])
    const baltic = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const mediterranean = SPACES.findIndex((space) => space.name === 'Mediterranean Avenue')
    const game: GameState = {
      ...base,
      current: 1,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 100 },
      owners: { [baltic]: 0, [mediterranean]: 0 },
      buildings: { [baltic]: 1 },
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 0 } : player),
    }
    const markup = renderPanel(game, false)
    const label = 'Sell building — $25'
    const labelIndex = markup.indexOf(label)
    expect(labelIndex).toBeGreaterThanOrEqual(0)
    const buttonStart = markup.lastIndexOf('<button', labelIndex)
    const buttonEnd = markup.indexOf('</button>', labelIndex)
    expect(markup.slice(buttonStart, buttonEnd)).not.toContain('disabled')
  })
})


describe('Visible dice results', () => {
  it('shows both individual dice and their total after a normal roll', () => {
    const game = { ...createGame(['Ann', 'Bob']), dice: [2, 5] as const }
    const markup = renderPanel(game, false)
    expect(markup).toContain('aria-label="Dice rolled: 2 and 5, total 7"')
    expect(markup).toContain('aria-hidden="true">5')
    expect(markup).toContain('= 7')
  })

  it('shows both dice for a failed Jail attempt', () => {
    const game = {
      ...createGame(['Ann', 'Bob']),
      phase: 'jail' as const,
      dice: [1, 4] as const,
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('aria-label="Dice rolled: 1 and 4, total 5"')
    expect(markup).toContain('aria-hidden="true">4')
    expect(markup).toContain('= 5')
  })
})

describe('GamePanel property auction', () => {
  const auctionGame = (currentBidderId: number | null = 0, currentBid = 0): GameState => {
    const base = createGame(['Ann', 'Bob', 'Cara'])
    return {
      ...base,
      phase: 'auction',
      auction: {
        propertyIndex: SPACES.findIndex((space) => space.name === 'Baltic Avenue'),
        participants: [
          { playerId: 0, status: 'active' },
          { playerId: 1, status: 'active' },
          { playerId: 2, status: 'dropped' },
        ],
        turnOrder: [0, 1, 2],
        currentBidderId,
        currentBid,
        highestBidderId: currentBid > 0 ? 1 : null,
      },
      players: base.players.map((player) => player.id === 1
        ? { ...player, cash: 1200 }
        : player.id === 2 ? { ...player, cash: 900 } : player),
    }
  }

  it('presents the property, offer, leader, next bidder, cash and participant statuses', () => {
    const markup = renderPanel(auctionGame(0, 75), false)

    expect(markup).toContain('Property auction')
    expect(markup).toContain('Baltic Avenue')
    expect(markup).toContain('Current offer</dt><dd>$75')
    expect(markup).toContain('Leading bidder</dt><dd>Bob')
    expect(markup).toContain('Current participant</dt><dd>Ann')
    expect(markup).toContain('Available cash</dt><dd>$1,500')
    expect(markup).toContain('Withdrawn')
    expect(markup).toContain('Pass the device to Ann')
  })


  it('identifies a bankruptcy auction, mortgage interest, remaining queue and next participant', () => {
    const base = auctionGame(0, 75)
    const propertyIndex = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const game: GameState = {
      ...base,
      bankAuctionQueue: { propertyIndices: [SPACES.findIndex((space) => space.name === 'Park Place')], resumePhase: 'roll' },
      mortgaged: [propertyIndex],
    }

    const markup = renderPanel(game, false, true)

    expect(markup).toContain('Bankruptcy property auction')
    expect(markup).toContain('Bank auction — more properties will be auctioned after this one (1 remaining)')
    expect(markup).toContain('Mortgage retained on transfer. Winner must immediately pay $3 interest to the bank.')
    expect(markup).toContain('Current participant</dt><dd>Ann')
    expect(markup).toContain('Next participant</dt><dd>Bob')
    expect(markup).toContain('data-auction-kind="bankruptcy"')
  })

  it('shows the final bank auction in the queue without claiming more properties remain', () => {
    const game: GameState = {
      ...auctionGame(0, 0),
      bankAuctionQueue: { propertyIndices: [], resumePhase: 'endTurn' },
    }

    const markup = renderPanel(game, false, true)

    expect(markup).toContain('Bankruptcy property auction')
    expect(markup).toContain('Bank auction — final property in this queue')
    expect(markup).not.toContain('remaining)')
  })

  it('provides labelled, mobile-friendly numeric bidding controls and disables invalid offers', () => {
    const markup = renderPanel(auctionGame(0, 100), false)

    expect(markup).toContain('for="auction-bid"')
    expect(markup).toContain('inputMode="numeric"')
    expect(markup).toContain('min="101"')
    expect(markup).toContain('max="1500"')
    expect(markup).toContain('disabled="">Raise offer</button>')
    expect(markup).toContain('Drop out')
  })

  it('blocks invalid submissions and sends a valid bid for the acting participant', () => {
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    const values: unknown[] = []
    let stateIndex = 0
    vi.mocked(useState).mockImplementation(((initial: unknown) => {
      const index = stateIndex++
      values[index] ??= initial
      return [
        values[index],
        (next: unknown) => { values[index] = typeof next === 'function' ? next(values[index]) : next },
      ]
    }) as unknown as typeof useState)

    const onAuctionBid = vi.fn()
    const onAuctionDropOut = vi.fn()
    const render = () => {
      stateIndex = 0
      return GamePanel({
        game: auctionGame(1, 75),
        spaceName: 'Baltic Avenue',
        canBuy: false,
        canPayBail: false,
        canPayDebt: false,
        canUseJailCard: false,
        onRoll: vi.fn(),
        onPayBail: vi.fn(),
        onPayDebt: vi.fn(),
        onDeclareBankruptcy: vi.fn(),
        onUseJailCard: vi.fn(),
        onRollForDoubles: vi.fn(),
        onBuy: vi.fn(),
        onPass: vi.fn(),
        onAuctionBid,
        onAuctionDropOut,
        onEndTurn: vi.fn(),
        onMortgage: vi.fn(),
        onUnmortgage: vi.fn(),
        onBuildHouse: vi.fn(),
        onBuildHotel: vi.fn(),
        onSellBuilding: vi.fn(),
        onNewGame: vi.fn(),
        onRestart: vi.fn(),
      })
    }

    try {
      const tree = render()
      const bidInput = findElement(tree, (element) => element.type === 'input' && element.props.id === 'auction-bid')
      const form = findElement(tree, (element) => element.type === 'form')
      expect(bidInput).toBeDefined()
      expect(form).toBeDefined()

      bidInput?.props.onChange?.({ target: { value: '75' } } as never)
      findElement(render(), (element) => element.type === 'form')?.props.onSubmit?.({ preventDefault: vi.fn() } as never)
      expect(onAuctionBid).not.toHaveBeenCalled()

      findElement(render(), (element) => element.type === 'input' && element.props.id === 'auction-bid')
        ?.props.onChange?.({ target: { value: '1201' } } as never)
      findElement(render(), (element) => element.type === 'form')?.props.onSubmit?.({ preventDefault: vi.fn() } as never)
      expect(onAuctionBid).not.toHaveBeenCalled()

      findElement(render(), (element) => element.type === 'input' && element.props.id === 'auction-bid')
        ?.props.onChange?.({ target: { value: '120' } } as never)
      findElement(render(), (element) => element.type === 'form')?.props.onSubmit?.({ preventDefault: vi.fn() } as never)
      expect(onAuctionBid).toHaveBeenCalledWith(1, 120)
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('routes drop-out to the current bidder and changes the displayed participant when state advances', () => {
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    vi.mocked(useState).mockImplementation(((initial: unknown) => [initial, vi.fn()]) as unknown as typeof useState)
    const onAuctionBid = vi.fn()
    const onAuctionDropOut = vi.fn()
    const game = auctionGame(1, 75)
    try {
      const tree = GamePanel({
      game,
      spaceName: 'Baltic Avenue',
      canBuy: false,
      canPayBail: false,
      canPayDebt: false,
      canUseJailCard: false,
      onRoll: vi.fn(),
      onPayBail: vi.fn(),
      onPayDebt: vi.fn(),
      onDeclareBankruptcy: vi.fn(),
      onUseJailCard: vi.fn(),
      onRollForDoubles: vi.fn(),
      onBuy: vi.fn(),
      onPass: vi.fn(),
      onAuctionBid,
      onAuctionDropOut,
      onEndTurn: vi.fn(),
      onMortgage: vi.fn(),
      onUnmortgage: vi.fn(),
      onBuildHouse: vi.fn(),
      onBuildHotel: vi.fn(),
      onSellBuilding: vi.fn(),
      onNewGame: vi.fn(),
      onRestart: vi.fn(),
    })
    const dropButton = findElement(tree, (element) =>
      element.type === 'button' && element.props.children === 'Drop out',
    )

      dropButton?.props.onClick?.()
      expect(onAuctionDropOut).toHaveBeenCalledWith(1)
      expect(renderPanel(auctionGame(0, 75), false)).toContain('Current participant</dt><dd>Ann')
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('announces when no bidder action remains instead of showing active controls', () => {
    const markup = renderPanel(auctionGame(null, 50), false)

    expect(markup).toContain('The auction has no remaining bidder actions.')
    expect(markup).not.toContain('Raise offer')
    expect(markup).not.toContain('Drop out')
  })
})


describe('mobile gameplay sheets', () => {
  it('exposes auction and debt as labelled modal workflows with their primary actions', () => {
    const base = createGame(['Ann', 'Bob'])
    const auction: GameState = {
      ...base,
      phase: 'auction',
      auction: {
        propertyIndex: SPACES.findIndex((space) => space.name === 'Baltic Avenue'),
        participants: [{ playerId: 0, status: 'active' }, { playerId: 1, status: 'active' }],
        turnOrder: [0, 1], currentBidderId: 0, currentBid: 0, highestBidderId: null,
      },
    }
    const auctionMarkup = renderPanel(auction, false)
    expect(auctionMarkup).toContain('data-game-sheet="auction"')
    expect(auctionMarkup).toContain('role="dialog" aria-modal="true"')
    expect(auctionMarkup).toContain('tabindex="-1" data-game-sheet="auction"')
    expect(auctionMarkup).toContain('Raise offer')

    const debt: GameState = {
      ...base,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 100 },
    }
    const debtMarkup = renderPanel(debt, false)
    expect(debtMarkup).toContain('data-game-sheet="debt"')
    expect(debtMarkup).toContain('role="dialog" aria-modal="true"')
    expect(debtMarkup).toContain('tabindex="-1" data-game-sheet="debt"')
    expect(debtMarkup).toContain('Settle debt — $100')
    expect(debtMarkup).toContain('Declare bankruptcy')
  })

  it('keeps the trade form available on desktop and provides an explicit mobile sheet trigger', () => {
    const markup = renderPanel(createGame(['Ann', 'Bob']), false)
    expect(markup).toContain('class="panel__trade-launch"')
    expect(markup).toContain('data-game-sheet="trade-create"')
    expect(markup).toContain('data-sheet-open="false"')
    expect(markup).toContain('Review and send offer')
  })

  it('shows a private handover gate before exposing trade details or actions', () => {
    const game = {
      ...createGame(['Ann', 'Bob']),
      phase: 'trade' as const,
      trade: {
        proposerId: 0, recipientId: 1,
        offer: { cash: 125, properties: [], jailFreeCards: [] },
        request: { cash: 75, properties: [], jailFreeCards: [] },
        resumePhase: 'roll' as const,
      },
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('data-game-sheet="trade-confirmation"')
    expect(markup).toContain('role="dialog" aria-modal="true"')
    expect(markup).toContain('tabindex="-1" data-game-sheet="trade-confirmation"')
    expect(markup).toContain('data-dialog-initial-focus')
    expect(markup).toContain('data-trade-private="true"')
    expect(markup).toContain('Bob — Continue')
    expect(markup).not.toContain('Cash: $125')
    expect(markup).not.toContain('Cash: $75')
    expect(markup).not.toContain('Accept trade')
    expect(markup).not.toContain('Reject trade')
  })
})

describe('player trade interface', () => {
  const baltic = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
  const boardwalk = SPACES.findIndex((space) => space.name === 'Boardwalk')

  function pendingTrade(phase: 'trade' | 'debt' = 'trade'): GameState {
    const base = createGame(['Ann', 'Bob'])
    return {
      ...base,
      phase,
      trade: phase === 'trade' ? {
        proposerId: 0,
        recipientId: 1,
        offer: { cash: 125, properties: [baltic], jailFreeCards: ['chance'] },
        request: { cash: 75, properties: [boardwalk], jailFreeCards: ['communityChest'] },
        resumePhase: 'roll',
      } : null,
      owners: { [baltic]: 0, [boardwalk]: 1 },
      players: base.players.map((player) => player.id === 0
        ? { ...player, jailFreeCards: ['chance'] as const }
        : { ...player, jailFreeCards: ['communityChest'] as const }),
      debt: phase === 'debt' ? { debtorId: 0, creditorId: 1, amount: 200 } : null,
    }
  }

  it('keeps a pending human trade proposal out of the persistent log until handover', () => {
    const base = pendingTrade()
    const proposal = {
      id: 2,
      turn: 1,
      actorId: 0,
      type: 'trade',
      action: 'proposed',
      proposerId: 0,
      recipientId: 1,
      offer: { cash: 125, properties: [baltic], jailFreeCards: ['chance'] },
      request: { cash: 75, properties: [boardwalk], jailFreeCards: ['communityChest'] },
    } as unknown as NonNullable<GameState['events']>[number]
    const markup = renderPanel({ ...base, events: [...(base.events ?? []), proposal] }, false)
    expect(markup).toContain('Game log')
    expect(markup).not.toContain('proposed')
    expect(markup).not.toContain('Cash: $125')
    expect(markup).not.toContain('Cash: $75')
    expect(markup).not.toContain('Baltic Avenue')
    expect(markup).not.toContain('Boardwalk')
  })

  it('keeps offer values, properties and cards out of the DOM until the recipient takes control', () => {
    const markup = renderPanel(pendingTrade(), false)
    expect(markup).toContain('Trade offer — pass the device')
    expect(markup).toContain('Give the device to <strong>Bob</strong>')
    expect(markup).toContain('data-trade-private="true"')
    expect(markup).not.toContain('Ann gives')
    expect(markup).not.toContain('Bob gives')
    expect(markup).not.toContain('Cash: $125')
    expect(markup).not.toContain('Baltic Avenue')
    expect(markup).not.toContain('Chance')
    expect(markup).not.toContain('Cash: $75')
    expect(markup).not.toContain('Boardwalk')
    expect(markup).not.toContain('Community Chest')
  })

  it('skips the private handover gate when the receiving player is computer-controlled', () => {
    const baseGame = pendingTrade()
    const game = { ...baseGame, players: baseGame.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const } : player) }
    const markup = renderPanel(game, false)
    expect(markup).not.toContain('data-trade-private="true"')
    expect(markup).not.toContain('Give the device to')
    expect(markup).toContain('Ann gives')
    expect(markup).toContain('Bob gives')
    expect(markup).toContain('Cash: $125')
    expect(markup).toContain('Cash: $75')
    expect(markup).toContain('The computer is evaluating the offer')
    expect(markup).not.toContain('Accept trade')
    expect(markup).not.toContain('Reject trade')
  })

  it('keeps bot-originated offers private until the human recipient takes the device', () => {
    const baseGame = pendingTrade()
    const game = {
      ...baseGame,
      players: baseGame.players.map((player) => player.id === 0
        ? { ...player, controller: 'computer' as const }
        : player),
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('Trade offer — pass the device')
    expect(markup).toContain('Give the device to <strong>Bob</strong>')
    expect(markup).toContain('data-trade-private="true"')
    expect(markup).not.toContain('Cash: $125')
    expect(markup).not.toContain('Accept trade')
  })

  it('renders both sides only after the recipient handover state is revealed', () => {
    const game = pendingTrade()
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    vi.mocked(useState).mockImplementation(((initial: unknown) => [
      initial === null ? game.trade : initial,
      vi.fn(),
    ]) as unknown as typeof useState)
    try {
      const props = {
        game, spaceName: 'GO', canBuy: false, canPayBail: false, canPayDebt: false, canUseJailCard: false,
        onRoll: vi.fn(), onPayBail: vi.fn(), onPayDebt: vi.fn(), onDeclareBankruptcy: vi.fn(),
        onUseJailCard: vi.fn(), onRollForDoubles: vi.fn(), onBuy: vi.fn(), onPass: vi.fn(),
        onAuctionBid: vi.fn(), onAuctionDropOut: vi.fn(), onEndTurn: vi.fn(),
        onMortgage: vi.fn(), onUnmortgage: vi.fn(), onBuildHouse: vi.fn(), onBuildHotel: vi.fn(),
        onSellBuilding: vi.fn(), onAcceptTrade: vi.fn(), onRejectTrade: vi.fn(), onNewGame: vi.fn(), onRestart: vi.fn(),
      }
      const revealedMarkup = renderToStaticMarkup(React.createElement(GamePanel, props))
      expect(revealedMarkup).toContain('Ann gives')
      expect(revealedMarkup).toContain('Bob gives')
      expect(revealedMarkup).toContain('Cash: $125')
      expect(revealedMarkup).toContain('Baltic Avenue')
      expect(revealedMarkup).toContain('Chance')
      expect(revealedMarkup).toContain('Cash: $75')
      expect(revealedMarkup).toContain('Boardwalk')
      expect(revealedMarkup).toContain('Community Chest')
      expect(revealedMarkup).toContain('Accept trade')
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('provides labelled accept and decline actions for keyboard and assistive technology', () => {
    const game = pendingTrade()
    const onAcceptTrade = vi.fn()
    const onRejectTrade = vi.fn()
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    vi.mocked(useState).mockImplementation(((initial: unknown) => [initial === null ? game.trade : initial, vi.fn()]) as unknown as typeof useState)
    try {
      const tree = GamePanel({
      game, spaceName: 'GO', canBuy: false, canPayBail: false, canPayDebt: false, canUseJailCard: false,
      onRoll: vi.fn(), onPayBail: vi.fn(), onPayDebt: vi.fn(), onDeclareBankruptcy: vi.fn(),
      onUseJailCard: vi.fn(), onRollForDoubles: vi.fn(), onBuy: vi.fn(), onPass: vi.fn(),
      onAuctionBid: vi.fn(), onAuctionDropOut: vi.fn(), onEndTurn: vi.fn(),
      onMortgage: vi.fn(), onUnmortgage: vi.fn(), onBuildHouse: vi.fn(), onBuildHotel: vi.fn(),
        onSellBuilding: vi.fn(), onAcceptTrade, onRejectTrade, onNewGame: vi.fn(), onRestart: vi.fn(),
      })
    const dialog = findElement(tree, (element) => element.type === 'section' && element.props.role === 'dialog')
    expect(dialog?.props['aria-modal']).toBe('true')
    const accept = findElement(tree, (element) => element.type === 'button' && element.props.children === 'Accept trade')
    const decline = findElement(tree, (element) => element.type === 'button' && element.props.children === 'Reject trade')
    expect(accept).toBeDefined()
    expect(decline).toBeDefined()
    accept?.props.onClick()
    decline?.props.onClick()
      expect(onAcceptTrade).toHaveBeenCalledOnce()
      expect(onRejectTrade).toHaveBeenCalledOnce()
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('offers trade creation during debt and identifies the debtor assets', () => {
    const markup = renderPanel(pendingTrade('debt'), false)
    expect(markup).toContain('Propose trade')
    expect(markup).toContain('Choose a player')
    expect(markup).toContain('Cash (available: $1,500)')
    expect(markup).toContain('Baltic Avenue')
    expect(markup).not.toContain('Boardwalk</label>')
  })

  it('renders an accessible, responsive offer form with both asset directions', () => {
    const markup = renderPanel(createGame(['Ann', 'Bob']), false)
    expect(markup).toContain('aria-labelledby="trade-create-heading"')
    expect(markup).toContain('for="trade-recipient"')
    expect(markup).toContain('for="trade-offer-cash"')
    expect(markup).toContain('for="trade-request-cash"')
    expect(markup).toContain('You give')
    expect(markup).toContain('You receive')
    expect(markup).toContain('Review and send offer')
  })
})


describe('edition-aware currency in GamePanel controls and panels', () => {
  it.each([
    { editionId: 'usa', cash: '$1,234', price: '$60', mortgage: '$30', house: '$50' },
    { editionId: 'europe', cash: '1.234 €', price: '60 €', mortgage: '30 €', house: '50 €' },
    { editionId: 'poland', cash: '1 234 zł', price: '60 zł', mortgage: '30 zł', house: '50 zł' },
  ])('formats player balances and property action amounts for the $editionId edition without duplicate symbols', ({
    editionId, cash, price, mortgage, house,
  }) => {
    const base = createGame(['Ann', 'Bob'], { editionId })
    const game: GameState = {
      ...base,
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 1234 } : player),
      owners: { 1: 0, 3: 0 },
    }

    const markup = renderPanel(game, false)

    expect(markup).toContain(`<strong>Ann</strong> — ${cash}`)
    expect(markup).toContain(`<dt>Purchase price:</dt><dd>${price}</dd>`)
    expect(markup).toContain(`<dt>Mortgage value:</dt><dd>${mortgage}</dd>`)
    expect(markup).toContain(`Build house — ${house}`)
    expect(markup).not.toContain(`${cash.replace(/[0-9., ]/g, '')}${cash}`)
  })
})


describe('mobile action bar phase coverage', () => {
  it.each([
    ['roll', 'Roll dice'],
    ['jail', ''],
    ['decision', ''],
    ['endTurn', 'End turn'],
    ['auction', 'Raise offer'],
    ['debt', 'Settle debt'],
    ['trade', ''],
    ['gameOver', ''],
  ] as const)('renders the primary mobile action for the %s phase', (phase, expectedAction) => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      phase,
      debt: phase === 'debt' ? { debtorId: 0, creditorId: 1, amount: 100 } : null,
      auction: phase === 'auction' ? {
        propertyIndex: 1,
        participants: [{ playerId: 0, status: 'active' }, { playerId: 1, status: 'active' }],
        turnOrder: [0, 1], currentBidderId: 1, currentBid: 0, highestBidderId: null,
      } : null,
      trade: phase === 'trade' ? {
        proposerId: 0, recipientId: 1,
        offer: { cash: 0, properties: [], jailFreeCards: [] },
        request: { cash: 0, properties: [], jailFreeCards: [] },
        resumePhase: 'roll',
      } : null,
    }
    const markup = renderPanel(game, false)
    const actionBar = markup.slice(markup.indexOf('class="mobile-action-bar"'), markup.indexOf('<div class="panel__actions"'))
    expect(actionBar).toContain('role="region"')
    if (expectedAction) {
      expect(actionBar).toContain(expectedAction)
    } else {
      expect(actionBar).not.toContain('<button')
    }
  })
})

describe('computer player presentation', () => {
  it.each([
    ['en', 'Computer', 'Normal'],
    ['pl', 'Komputer', 'Normalny'],
    ['es', 'Ordenador', 'Normal'],
  ] as const)('labels computer players and their difficulty in the Players panel in %s', (language, label, difficulty) => {
    const baseGame = createGame(['Human', 'Bot'])
    const game = { ...baseGame, players: baseGame.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const, difficulty: 'normal' as const } : player) }
    const markup = renderPanel(game, false, false, language)
    expect(markup).toContain(label)
    expect(markup).toContain('🤖')
    expect(markup).toContain('aria-label=')
    expect(markup).toContain('Bot')
    expect(markup).toContain(difficulty)
  })

  it.each([
    ['en', 'Easy', 'Normal', 'Hard'],
    ['pl', 'Łatwy', 'Normalny', 'Trudny'],
    ['es', 'Fácil', 'Normal', 'Difícil'],
  ] as const)('shows every computer difficulty in the Players panel in %s', (language, easy, normal, hard) => {
    for (const [difficulty, label] of [['easy', easy], ['normal', normal], ['hard', hard]] as const) {
      const baseGame = createGame(['Human', 'Bot'])
      const game = {
        ...baseGame,
        players: baseGame.players.map((player) => player.id === 1
          ? { ...player, controller: 'computer' as const, difficulty }
          : player),
      }
      expect(renderPanel(game, false, false, language)).toContain(label)
    }
  })

  it.each(['usa', 'europe', 'poland'] as const)('shows computer status in the Players panel on the %s edition', (editionId) => {
    for (const [language, label] of [['en', 'Computer'], ['pl', 'Komputer'], ['es', 'Ordenador']] as const) {
      const baseGame = createGame(['Human', 'Bot'], { editionId })
      const game = { ...baseGame, players: baseGame.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const } : player) }
      const markup = renderPanel(game, false, false, language)
      expect(markup).toContain('🤖')
      expect(markup).toContain(label)
      expect(markup).toContain('Bot')
    }
  })
})


describe('Stage 41 navigation state and panel content', () => {
  it('marks the correct active player after a turn change without hiding secondary panels', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      current: 1,
      phase: 'roll',
      owners: { 1: 0, 3: 1 },
    }
    const tree = GamePanel({
      game, spaceName: 'Mediterranean Avenue', canBuy: false,
      canPayBail: false, canPayDebt: false, canUseJailCard: false,
      onRoll: vi.fn(), onPayBail: vi.fn(), onPayDebt: vi.fn(), onDeclareBankruptcy: vi.fn(),
      onUseJailCard: vi.fn(), onRollForDoubles: vi.fn(), onBuy: vi.fn(), onPass: vi.fn(),
      onAuctionBid: vi.fn(), onAuctionDropOut: vi.fn(), onEndTurn: vi.fn(),
      onMortgage: vi.fn(), onUnmortgage: vi.fn(), onBuildHouse: vi.fn(), onBuildHotel: vi.fn(),
      onSellBuilding: vi.fn(), onNewGame: vi.fn(), onRestart: vi.fn(),
    })
    const players = findElement(tree, (element) => element.props.id === 'mobile-players-panel')
    const properties = findElement(tree, (element) => element.props.id === 'mobile-properties-panel')
    const log = findElement(tree, (element) => element.props.id === 'mobile-log-panel')
    const activePlayer = findElement(players, (element) =>
      element.type === 'li' && element.props['aria-current'] === 'true',
    )
    expect(activePlayer).toBeDefined()
    expect(activePlayer?.props.children).toEqual(expect.anything())
    expect(findElement(activePlayer, (element) => element.type === 'strong')?.props.children).toBe('Bob')
    expect(findElement(properties, (element) => element.type === 'strong' && element.props.children === 'Mediterranean Avenue')).toBeUndefined()
    expect(findElement(properties, (element) => element.type === 'strong' && element.props.children === 'Baltic Avenue')).toBeDefined()
    expect(log).toBeDefined()
  })

  it('keeps the existing player list, owned-property summary and event history available through navigation', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      owners: { 1: 0 },
      events: [
        ...(base.events ?? []),
        { id: 2, turn: 1, actorId: 0, type: 'propertyPurchased', propertyIndex: 1, price: 60 },
      ],
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('id="mobile-players-panel"')
    expect(markup).toContain('Ann')
    expect(markup).toContain('Mediterranean Avenue')
    expect(markup).toContain('id="mobile-properties-panel"')
    expect(markup).toContain('id="mobile-log-panel"')
    expect(markup).toContain('Ann bought Mediterranean Avenue for $60')
  })
})


describe('Stage 41 mandatory contextual decisions', () => {
  it('presents property purchase and pass as a focused mandatory dialog', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      phase: 'decision',
      players: base.players.map((player) => player.id === 0 ? { ...player, position: 5 } : player),
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('data-game-sheet="purchase"')
    expect(markup).toContain('role="dialog"')
    expect(markup).toContain('aria-modal="true"')
    expect(markup).toContain('Reading Railroad')
    expect(markup).toContain('Buy property')
    expect(markup).toContain('Pass')
    expect(markup).not.toContain('class="panel__message"')
  })

  it('presents jail choices as a mandatory dialog and removes duplicate inline actions', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      phase: 'jail',
      players: base.players.map((player) => player.id === 0 ? { ...player, inJail: true } : player),
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('data-game-sheet="jail"')
    expect(markup).toContain('role="dialog"')
    expect(markup).toContain('aria-modal="true"')
    expect(markup).toContain('Pay bail')
    expect(markup).toContain('Roll for doubles')
    expect(markup.match(/Pay bail/g)?.length).toBe(1)
  })

  it('presents final standings and New game inside a focused game-over dialog', () => {
    const game: GameState = { ...createGame(['Ann', 'Bob']), phase: 'gameOver', winnerId: 0 }
    const markup = renderPanel(game, false)
    expect(markup).toContain('class="panel__game-over contextual-decision mobile-game-sheet"')
    expect(markup).toContain('role="dialog"')
    expect(markup).toContain('aria-modal="true"')
    expect(markup).toContain('Final standings')
    expect(markup).toContain('New game')
  })

  it('keeps auction, debt and trade as modal decisions with dialog semantics', () => {
    const base = createGame(['Ann', 'Bob'])
    const auction: GameState = {
      ...base,
      phase: 'auction',
      auction: {
        propertyIndex: 1,
        participants: [{ playerId: 0, status: 'active' }, { playerId: 1, status: 'active' }],
        turnOrder: [0, 1],
        currentBidderId: 0,
        currentBid: 0,
        highestBidderId: null,
      },
    }
    expect(renderPanel(auction, false)).toContain('data-game-sheet="auction"')
    expect(renderPanel(auction, false)).toContain('aria-modal="true"')

    const debt: GameState = {
      ...base,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 100 },
    }
    expect(renderPanel(debt, false)).toContain('data-game-sheet="debt"')
    expect(renderPanel(debt, false)).toContain('aria-modal="true"')

    const trade: GameState = {
      ...base,
      phase: 'trade',
      trade: {
        proposerId: 0, recipientId: 1,
        offer: { cash: 0, properties: [], jailFreeCards: [] },
        request: { cash: 0, properties: [], jailFreeCards: [] },
        resumePhase: 'roll',
      },
    }
    expect(renderPanel(trade, false)).toContain('data-game-sheet="trade-confirmation"')
    expect(renderPanel(trade, false)).toContain('aria-modal="true"')
    expect(renderPanel(trade, false)).toContain('data-trade-private="true"')
  })
})


  it('does not open human decision dialogs for computer-controlled turns', () => {
    const base = createGame(['Ann', 'Bot'])
    const computer = {
      ...base,
      current: 1,
      players: base.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const } : player),
    }
    expect(renderPanel({ ...computer, phase: 'decision' }, false)).not.toContain('data-game-sheet="purchase"')
    expect(renderPanel({ ...computer, phase: 'jail' }, false)).not.toContain('data-game-sheet="jail"')
  })


describe('Stage 41 localized navigation semantics', () => {
  it.each([
    ['en', 'Game panel navigation', 'Game'],
    ['pl', 'Nawigacja panelu gry', 'Gra'],
    ['es', 'Navegación del panel de juego', 'Juego'],
  ] as const)('renders translated tab names and accessible relationships in %s', (language, navigationLabel, gameLabel) => {
    const dictionary = getDictionary(language)
    const markup = renderPanel(createGame(['Ann', 'Bob']), false, false, language)

    expect(markup).toContain(`aria-label="${navigationLabel}"`)
    expect(markup).toContain(`>${gameLabel}</button>`)
    expect(markup).toContain(`>${dictionary.common.players}</button>`)
    expect(markup).toContain(`>${dictionary.common.properties}</button>`)
    expect(markup).toContain(`>${dictionary.log.title}</button>`)
    expect(markup).toContain('aria-controls="mobile-game-panel"')
    expect(markup).toContain('aria-controls="mobile-players-panel"')
    expect(markup).toContain('aria-controls="mobile-properties-panel"')
    expect(markup).toContain('aria-controls="mobile-log-panel"')
  })
})
 + cost)
    expect(markup).toContain('disabled=""')
  })

  it('enables unmortgaging when the player has exactly the required cash', () => {
    const base = createGame(['Ann', 'Bob'])
    const index = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const cost = unmortgageCost(SPACES[index] as Extract<typeof SPACES[number], { price: number }>)
    const game: GameState = {
      ...base,
      owners: { [index]: 0 },
      mortgaged: [index],
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: cost } : player),
    }
    const markup = renderPanel(game, false)
    const label = 'Unmortgage — $' + cost
    const labelIndex = markup.indexOf(label)
    const buttonStart = markup.lastIndexOf('<button', labelIndex)
    const buttonEnd = markup.indexOf('</button>', labelIndex) + '</button>'.length
    const buttonMarkup = markup.slice(buttonStart, buttonEnd)

    expect(buttonMarkup).toContain(label)
    expect(buttonMarkup).not.toContain('disabled')
  })
  it('calls the unmortgage action for the selected mortgaged property', () => {
    const base = createGame(['Ann', 'Bob'])
    const index = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const game: GameState = {
      ...base,
      owners: { [index]: 0 },
      mortgaged: [index],
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 100 } : player),
    }
    const onUnmortgage = vi.fn()
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    vi.mocked(useState).mockImplementation(((initial: unknown) => [initial, vi.fn()]) as unknown as typeof useState)
    try {
      const tree = GamePanel({
        game,
        spaceName: 'GO',
        canBuy: false,
        canPayBail: false,
        canPayDebt: false,
        canUseJailCard: false,
        onRoll: vi.fn(),
        onPayBail: vi.fn(),
        onPayDebt: vi.fn(),
        onDeclareBankruptcy: vi.fn(),
        onUseJailCard: vi.fn(),
        onRollForDoubles: vi.fn(),
        onBuy: vi.fn(),
        onPass: vi.fn(),
        onAuctionBid: vi.fn(),
        onAuctionDropOut: vi.fn(),
        onEndTurn: vi.fn(),
        onMortgage: vi.fn(),
        onUnmortgage,
        onBuildHouse: vi.fn(),
      onBuildHotel: vi.fn(),
      onSellBuilding: vi.fn(),
        onNewGame: vi.fn(),
        onRestart: vi.fn(),
      })
      const button = findElement(tree, (element) =>
        element.type === 'button' &&
        renderToStaticMarkup(element).includes('Unmortgage —'),
      )
      expect(button).toBeDefined()
      expect(button?.props.disabled).toBe(false)
      button?.props.onClick?.()
      expect(onUnmortgage).toHaveBeenCalledWith(index)
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('explains the immediate interest when mortgaged property is transferred', () => {
    const base = createGame(['Ann', 'Bob', 'Cara'])
    const index = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const game: GameState = {
      ...base,
      phase: 'endTurn',
      owners: { [index]: 0 },
      mortgaged: [index],
      bankruptcySummary: {
        debtorName: 'Bob',
        creditorName: 'Ann',
        cash: 0,
        properties: ['Baltic Avenue'],
        buildingProceeds: 0,
        jailFreeCards: [],
      },
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('immediately charged $3 in 10% mortgage interest')
    expect(markup).toContain('remain mortgaged')
  })
})


describe('Debt building sale controls', () => {
  it('enables selling an eligible building while the debtor resolves an obligation', () => {
    const base = createGame(['Ann', 'Bob'])
    const baltic = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const oriental = SPACES.findIndex((space) => space.name === 'Mediterranean Avenue')
    const game: GameState = {
      ...base,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 100 },
      owners: { [baltic]: 0, [oriental]: 0 },
      buildings: { [baltic]: 1 },
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 0 } : player),
    }
    const markup = renderPanel(game, false)
    const saleLabelIndex = markup.indexOf('Sell building — $25')
    const saleButtonStart = markup.lastIndexOf('<button', saleLabelIndex)
    const saleButtonEnd = markup.indexOf('</button>', saleLabelIndex) + '</button>'.length
    const saleButton = markup.slice(saleButtonStart, saleButtonEnd)
    expect(saleButton).toBeDefined()
    expect(saleButton).not.toContain("disabled")
    expect(markup).toContain('Mortgage</button>')
    expect(markup).toContain('Settle debt — $100')
  })
})

describe('Debt building sale actions', () => {
  it('shows an enabled sale action for the debtor during another player’s turn', () => {
    const base = createGame(['Ann', 'Bob'])
    const baltic = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const mediterranean = SPACES.findIndex((space) => space.name === 'Mediterranean Avenue')
    const game: GameState = {
      ...base,
      current: 1,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 100 },
      owners: { [baltic]: 0, [mediterranean]: 0 },
      buildings: { [baltic]: 1 },
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 0 } : player),
    }
    const markup = renderPanel(game, false)
    const label = 'Sell building — $25'
    const labelIndex = markup.indexOf(label)
    expect(labelIndex).toBeGreaterThanOrEqual(0)
    const buttonStart = markup.lastIndexOf('<button', labelIndex)
    const buttonEnd = markup.indexOf('</button>', labelIndex)
    expect(markup.slice(buttonStart, buttonEnd)).not.toContain('disabled')
  })
})


describe('Visible dice results', () => {
  it('shows both individual dice and their total after a normal roll', () => {
    const game = { ...createGame(['Ann', 'Bob']), dice: [2, 5] as const }
    const markup = renderPanel(game, false)
    expect(markup).toContain('aria-label="Dice rolled: 2 and 5, total 7"')
    expect(markup).toContain('aria-hidden="true">5')
    expect(markup).toContain('= 7')
  })

  it('shows both dice for a failed Jail attempt', () => {
    const game = {
      ...createGame(['Ann', 'Bob']),
      phase: 'jail' as const,
      dice: [1, 4] as const,
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('aria-label="Dice rolled: 1 and 4, total 5"')
    expect(markup).toContain('aria-hidden="true">4')
    expect(markup).toContain('= 5')
  })
})

describe('GamePanel property auction', () => {
  const auctionGame = (currentBidderId: number | null = 0, currentBid = 0): GameState => {
    const base = createGame(['Ann', 'Bob', 'Cara'])
    return {
      ...base,
      phase: 'auction',
      auction: {
        propertyIndex: SPACES.findIndex((space) => space.name === 'Baltic Avenue'),
        participants: [
          { playerId: 0, status: 'active' },
          { playerId: 1, status: 'active' },
          { playerId: 2, status: 'dropped' },
        ],
        turnOrder: [0, 1, 2],
        currentBidderId,
        currentBid,
        highestBidderId: currentBid > 0 ? 1 : null,
      },
      players: base.players.map((player) => player.id === 1
        ? { ...player, cash: 1200 }
        : player.id === 2 ? { ...player, cash: 900 } : player),
    }
  }

  it('presents the property, offer, leader, next bidder, cash and participant statuses', () => {
    const markup = renderPanel(auctionGame(0, 75), false)

    expect(markup).toContain('Property auction')
    expect(markup).toContain('Baltic Avenue')
    expect(markup).toContain('Current offer</dt><dd>$75')
    expect(markup).toContain('Leading bidder</dt><dd>Bob')
    expect(markup).toContain('Current participant</dt><dd>Ann')
    expect(markup).toContain('Available cash</dt><dd>$1,500')
    expect(markup).toContain('Withdrawn')
    expect(markup).toContain('Pass the device to Ann')
  })


  it('identifies a bankruptcy auction, mortgage interest, remaining queue and next participant', () => {
    const base = auctionGame(0, 75)
    const propertyIndex = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const game: GameState = {
      ...base,
      bankAuctionQueue: { propertyIndices: [SPACES.findIndex((space) => space.name === 'Park Place')], resumePhase: 'roll' },
      mortgaged: [propertyIndex],
    }

    const markup = renderPanel(game, false, true)

    expect(markup).toContain('Bankruptcy property auction')
    expect(markup).toContain('Bank auction — more properties will be auctioned after this one (1 remaining)')
    expect(markup).toContain('Mortgage retained on transfer. Winner must immediately pay $3 interest to the bank.')
    expect(markup).toContain('Current participant</dt><dd>Ann')
    expect(markup).toContain('Next participant</dt><dd>Bob')
    expect(markup).toContain('data-auction-kind="bankruptcy"')
  })

  it('shows the final bank auction in the queue without claiming more properties remain', () => {
    const game: GameState = {
      ...auctionGame(0, 0),
      bankAuctionQueue: { propertyIndices: [], resumePhase: 'endTurn' },
    }

    const markup = renderPanel(game, false, true)

    expect(markup).toContain('Bankruptcy property auction')
    expect(markup).toContain('Bank auction — final property in this queue')
    expect(markup).not.toContain('remaining)')
  })

  it('provides labelled, mobile-friendly numeric bidding controls and disables invalid offers', () => {
    const markup = renderPanel(auctionGame(0, 100), false)

    expect(markup).toContain('for="auction-bid"')
    expect(markup).toContain('inputMode="numeric"')
    expect(markup).toContain('min="101"')
    expect(markup).toContain('max="1500"')
    expect(markup).toContain('disabled="">Raise offer</button>')
    expect(markup).toContain('Drop out')
  })

  it('blocks invalid submissions and sends a valid bid for the acting participant', () => {
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    const values: unknown[] = []
    let stateIndex = 0
    vi.mocked(useState).mockImplementation(((initial: unknown) => {
      const index = stateIndex++
      values[index] ??= initial
      return [
        values[index],
        (next: unknown) => { values[index] = typeof next === 'function' ? next(values[index]) : next },
      ]
    }) as unknown as typeof useState)

    const onAuctionBid = vi.fn()
    const onAuctionDropOut = vi.fn()
    const render = () => {
      stateIndex = 0
      return GamePanel({
        game: auctionGame(1, 75),
        spaceName: 'Baltic Avenue',
        canBuy: false,
        canPayBail: false,
        canPayDebt: false,
        canUseJailCard: false,
        onRoll: vi.fn(),
        onPayBail: vi.fn(),
        onPayDebt: vi.fn(),
        onDeclareBankruptcy: vi.fn(),
        onUseJailCard: vi.fn(),
        onRollForDoubles: vi.fn(),
        onBuy: vi.fn(),
        onPass: vi.fn(),
        onAuctionBid,
        onAuctionDropOut,
        onEndTurn: vi.fn(),
        onMortgage: vi.fn(),
        onUnmortgage: vi.fn(),
        onBuildHouse: vi.fn(),
        onBuildHotel: vi.fn(),
        onSellBuilding: vi.fn(),
        onNewGame: vi.fn(),
        onRestart: vi.fn(),
      })
    }

    try {
      const tree = render()
      const bidInput = findElement(tree, (element) => element.type === 'input' && element.props.id === 'auction-bid')
      const form = findElement(tree, (element) => element.type === 'form')
      expect(bidInput).toBeDefined()
      expect(form).toBeDefined()

      bidInput?.props.onChange?.({ target: { value: '75' } } as never)
      findElement(render(), (element) => element.type === 'form')?.props.onSubmit?.({ preventDefault: vi.fn() } as never)
      expect(onAuctionBid).not.toHaveBeenCalled()

      findElement(render(), (element) => element.type === 'input' && element.props.id === 'auction-bid')
        ?.props.onChange?.({ target: { value: '1201' } } as never)
      findElement(render(), (element) => element.type === 'form')?.props.onSubmit?.({ preventDefault: vi.fn() } as never)
      expect(onAuctionBid).not.toHaveBeenCalled()

      findElement(render(), (element) => element.type === 'input' && element.props.id === 'auction-bid')
        ?.props.onChange?.({ target: { value: '120' } } as never)
      findElement(render(), (element) => element.type === 'form')?.props.onSubmit?.({ preventDefault: vi.fn() } as never)
      expect(onAuctionBid).toHaveBeenCalledWith(1, 120)
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('routes drop-out to the current bidder and changes the displayed participant when state advances', () => {
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    vi.mocked(useState).mockImplementation(((initial: unknown) => [initial, vi.fn()]) as unknown as typeof useState)
    const onAuctionBid = vi.fn()
    const onAuctionDropOut = vi.fn()
    const game = auctionGame(1, 75)
    try {
      const tree = GamePanel({
      game,
      spaceName: 'Baltic Avenue',
      canBuy: false,
      canPayBail: false,
      canPayDebt: false,
      canUseJailCard: false,
      onRoll: vi.fn(),
      onPayBail: vi.fn(),
      onPayDebt: vi.fn(),
      onDeclareBankruptcy: vi.fn(),
      onUseJailCard: vi.fn(),
      onRollForDoubles: vi.fn(),
      onBuy: vi.fn(),
      onPass: vi.fn(),
      onAuctionBid,
      onAuctionDropOut,
      onEndTurn: vi.fn(),
      onMortgage: vi.fn(),
      onUnmortgage: vi.fn(),
      onBuildHouse: vi.fn(),
      onBuildHotel: vi.fn(),
      onSellBuilding: vi.fn(),
      onNewGame: vi.fn(),
      onRestart: vi.fn(),
    })
    const dropButton = findElement(tree, (element) =>
      element.type === 'button' && element.props.children === 'Drop out',
    )

      dropButton?.props.onClick?.()
      expect(onAuctionDropOut).toHaveBeenCalledWith(1)
      expect(renderPanel(auctionGame(0, 75), false)).toContain('Current participant</dt><dd>Ann')
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('announces when no bidder action remains instead of showing active controls', () => {
    const markup = renderPanel(auctionGame(null, 50), false)

    expect(markup).toContain('The auction has no remaining bidder actions.')
    expect(markup).not.toContain('Raise offer')
    expect(markup).not.toContain('Drop out')
  })
})


describe('mobile gameplay sheets', () => {
  it('exposes auction and debt as labelled modal workflows with their primary actions', () => {
    const base = createGame(['Ann', 'Bob'])
    const auction: GameState = {
      ...base,
      phase: 'auction',
      auction: {
        propertyIndex: SPACES.findIndex((space) => space.name === 'Baltic Avenue'),
        participants: [{ playerId: 0, status: 'active' }, { playerId: 1, status: 'active' }],
        turnOrder: [0, 1], currentBidderId: 0, currentBid: 0, highestBidderId: null,
      },
    }
    const auctionMarkup = renderPanel(auction, false)
    expect(auctionMarkup).toContain('data-game-sheet="auction"')
    expect(auctionMarkup).toContain('role="dialog" aria-modal="true"')
    expect(auctionMarkup).toContain('tabindex="-1" data-game-sheet="auction"')
    expect(auctionMarkup).toContain('Raise offer')

    const debt: GameState = {
      ...base,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 100 },
    }
    const debtMarkup = renderPanel(debt, false)
    expect(debtMarkup).toContain('data-game-sheet="debt"')
    expect(debtMarkup).toContain('role="dialog" aria-modal="true"')
    expect(debtMarkup).toContain('tabindex="-1" data-game-sheet="debt"')
    expect(debtMarkup).toContain('Settle debt — $100')
    expect(debtMarkup).toContain('Declare bankruptcy')
  })

  it('keeps the trade form available on desktop and provides an explicit mobile sheet trigger', () => {
    const markup = renderPanel(createGame(['Ann', 'Bob']), false)
    expect(markup).toContain('class="panel__trade-launch"')
    expect(markup).toContain('data-game-sheet="trade-create"')
    expect(markup).toContain('data-sheet-open="false"')
    expect(markup).toContain('Review and send offer')
  })

  it('shows a private handover gate before exposing trade details or actions', () => {
    const game = {
      ...createGame(['Ann', 'Bob']),
      phase: 'trade' as const,
      trade: {
        proposerId: 0, recipientId: 1,
        offer: { cash: 125, properties: [], jailFreeCards: [] },
        request: { cash: 75, properties: [], jailFreeCards: [] },
        resumePhase: 'roll' as const,
      },
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('data-game-sheet="trade-confirmation"')
    expect(markup).toContain('role="dialog" aria-modal="true"')
    expect(markup).toContain('tabindex="-1" data-game-sheet="trade-confirmation"')
    expect(markup).toContain('data-dialog-initial-focus')
    expect(markup).toContain('data-trade-private="true"')
    expect(markup).toContain('Bob — Continue')
    expect(markup).not.toContain('Cash: $125')
    expect(markup).not.toContain('Cash: $75')
    expect(markup).not.toContain('Accept trade')
    expect(markup).not.toContain('Reject trade')
  })
})

describe('player trade interface', () => {
  const baltic = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
  const boardwalk = SPACES.findIndex((space) => space.name === 'Boardwalk')

  function pendingTrade(phase: 'trade' | 'debt' = 'trade'): GameState {
    const base = createGame(['Ann', 'Bob'])
    return {
      ...base,
      phase,
      trade: phase === 'trade' ? {
        proposerId: 0,
        recipientId: 1,
        offer: { cash: 125, properties: [baltic], jailFreeCards: ['chance'] },
        request: { cash: 75, properties: [boardwalk], jailFreeCards: ['communityChest'] },
        resumePhase: 'roll',
      } : null,
      owners: { [baltic]: 0, [boardwalk]: 1 },
      players: base.players.map((player) => player.id === 0
        ? { ...player, jailFreeCards: ['chance'] as const }
        : { ...player, jailFreeCards: ['communityChest'] as const }),
      debt: phase === 'debt' ? { debtorId: 0, creditorId: 1, amount: 200 } : null,
    }
  }

  it('keeps a pending human trade proposal out of the persistent log until handover', () => {
    const base = pendingTrade()
    const proposal = {
      id: 2,
      turn: 1,
      actorId: 0,
      type: 'trade',
      action: 'proposed',
      proposerId: 0,
      recipientId: 1,
      offer: { cash: 125, properties: [baltic], jailFreeCards: ['chance'] },
      request: { cash: 75, properties: [boardwalk], jailFreeCards: ['communityChest'] },
    } as unknown as NonNullable<GameState['events']>[number]
    const markup = renderPanel({ ...base, events: [...(base.events ?? []), proposal] }, false)
    expect(markup).toContain('Game log')
    expect(markup).not.toContain('proposed')
    expect(markup).not.toContain('Cash: $125')
    expect(markup).not.toContain('Cash: $75')
    expect(markup).not.toContain('Baltic Avenue')
    expect(markup).not.toContain('Boardwalk')
  })

  it('keeps offer values, properties and cards out of the DOM until the recipient takes control', () => {
    const markup = renderPanel(pendingTrade(), false)
    expect(markup).toContain('Trade offer — pass the device')
    expect(markup).toContain('Give the device to <strong>Bob</strong>')
    expect(markup).toContain('data-trade-private="true"')
    expect(markup).not.toContain('Ann gives')
    expect(markup).not.toContain('Bob gives')
    expect(markup).not.toContain('Cash: $125')
    expect(markup).not.toContain('Baltic Avenue')
    expect(markup).not.toContain('Chance')
    expect(markup).not.toContain('Cash: $75')
    expect(markup).not.toContain('Boardwalk')
    expect(markup).not.toContain('Community Chest')
  })

  it('skips the private handover gate when the receiving player is computer-controlled', () => {
    const baseGame = pendingTrade()
    const game = { ...baseGame, players: baseGame.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const } : player) }
    const markup = renderPanel(game, false)
    expect(markup).not.toContain('data-trade-private="true"')
    expect(markup).not.toContain('Give the device to')
    expect(markup).toContain('Ann gives')
    expect(markup).toContain('Bob gives')
    expect(markup).toContain('Cash: $125')
    expect(markup).toContain('Cash: $75')
    expect(markup).toContain('The computer is evaluating the offer')
    expect(markup).not.toContain('Accept trade')
    expect(markup).not.toContain('Reject trade')
  })

  it('keeps bot-originated offers private until the human recipient takes the device', () => {
    const baseGame = pendingTrade()
    const game = {
      ...baseGame,
      players: baseGame.players.map((player) => player.id === 0
        ? { ...player, controller: 'computer' as const }
        : player),
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('Trade offer — pass the device')
    expect(markup).toContain('Give the device to <strong>Bob</strong>')
    expect(markup).toContain('data-trade-private="true"')
    expect(markup).not.toContain('Cash: $125')
    expect(markup).not.toContain('Accept trade')
  })

  it('renders both sides only after the recipient handover state is revealed', () => {
    const game = pendingTrade()
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    vi.mocked(useState).mockImplementation(((initial: unknown) => [
      initial === null ? game.trade : initial,
      vi.fn(),
    ]) as unknown as typeof useState)
    try {
      const props = {
        game, spaceName: 'GO', canBuy: false, canPayBail: false, canPayDebt: false, canUseJailCard: false,
        onRoll: vi.fn(), onPayBail: vi.fn(), onPayDebt: vi.fn(), onDeclareBankruptcy: vi.fn(),
        onUseJailCard: vi.fn(), onRollForDoubles: vi.fn(), onBuy: vi.fn(), onPass: vi.fn(),
        onAuctionBid: vi.fn(), onAuctionDropOut: vi.fn(), onEndTurn: vi.fn(),
        onMortgage: vi.fn(), onUnmortgage: vi.fn(), onBuildHouse: vi.fn(), onBuildHotel: vi.fn(),
        onSellBuilding: vi.fn(), onAcceptTrade: vi.fn(), onRejectTrade: vi.fn(), onNewGame: vi.fn(), onRestart: vi.fn(),
      }
      const revealedMarkup = renderToStaticMarkup(React.createElement(GamePanel, props))
      expect(revealedMarkup).toContain('Ann gives')
      expect(revealedMarkup).toContain('Bob gives')
      expect(revealedMarkup).toContain('Cash: $125')
      expect(revealedMarkup).toContain('Baltic Avenue')
      expect(revealedMarkup).toContain('Chance')
      expect(revealedMarkup).toContain('Cash: $75')
      expect(revealedMarkup).toContain('Boardwalk')
      expect(revealedMarkup).toContain('Community Chest')
      expect(revealedMarkup).toContain('Accept trade')
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('provides labelled accept and decline actions for keyboard and assistive technology', () => {
    const game = pendingTrade()
    const onAcceptTrade = vi.fn()
    const onRejectTrade = vi.fn()
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    vi.mocked(useState).mockImplementation(((initial: unknown) => [initial === null ? game.trade : initial, vi.fn()]) as unknown as typeof useState)
    try {
      const tree = GamePanel({
      game, spaceName: 'GO', canBuy: false, canPayBail: false, canPayDebt: false, canUseJailCard: false,
      onRoll: vi.fn(), onPayBail: vi.fn(), onPayDebt: vi.fn(), onDeclareBankruptcy: vi.fn(),
      onUseJailCard: vi.fn(), onRollForDoubles: vi.fn(), onBuy: vi.fn(), onPass: vi.fn(),
      onAuctionBid: vi.fn(), onAuctionDropOut: vi.fn(), onEndTurn: vi.fn(),
      onMortgage: vi.fn(), onUnmortgage: vi.fn(), onBuildHouse: vi.fn(), onBuildHotel: vi.fn(),
        onSellBuilding: vi.fn(), onAcceptTrade, onRejectTrade, onNewGame: vi.fn(), onRestart: vi.fn(),
      })
    const dialog = findElement(tree, (element) => element.type === 'section' && element.props.role === 'dialog')
    expect(dialog?.props['aria-modal']).toBe('true')
    const accept = findElement(tree, (element) => element.type === 'button' && element.props.children === 'Accept trade')
    const decline = findElement(tree, (element) => element.type === 'button' && element.props.children === 'Reject trade')
    expect(accept).toBeDefined()
    expect(decline).toBeDefined()
    accept?.props.onClick()
    decline?.props.onClick()
      expect(onAcceptTrade).toHaveBeenCalledOnce()
      expect(onRejectTrade).toHaveBeenCalledOnce()
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('offers trade creation during debt and identifies the debtor assets', () => {
    const markup = renderPanel(pendingTrade('debt'), false)
    expect(markup).toContain('Propose trade')
    expect(markup).toContain('Choose a player')
    expect(markup).toContain('Cash (available: $1,500)')
    expect(markup).toContain('Baltic Avenue')
    expect(markup).not.toContain('Boardwalk</label>')
  })

  it('renders an accessible, responsive offer form with both asset directions', () => {
    const markup = renderPanel(createGame(['Ann', 'Bob']), false)
    expect(markup).toContain('aria-labelledby="trade-create-heading"')
    expect(markup).toContain('for="trade-recipient"')
    expect(markup).toContain('for="trade-offer-cash"')
    expect(markup).toContain('for="trade-request-cash"')
    expect(markup).toContain('You give')
    expect(markup).toContain('You receive')
    expect(markup).toContain('Review and send offer')
  })
})


describe('edition-aware currency in GamePanel controls and panels', () => {
  it.each([
    { editionId: 'usa', cash: '$1,234', price: '$60', mortgage: '$30', house: '$50' },
    { editionId: 'europe', cash: '1.234 €', price: '60 €', mortgage: '30 €', house: '50 €' },
    { editionId: 'poland', cash: '1 234 zł', price: '60 zł', mortgage: '30 zł', house: '50 zł' },
  ])('formats player balances and property action amounts for the $editionId edition without duplicate symbols', ({
    editionId, cash, price, mortgage, house,
  }) => {
    const base = createGame(['Ann', 'Bob'], { editionId })
    const game: GameState = {
      ...base,
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 1234 } : player),
      owners: { 1: 0, 3: 0 },
    }

    const markup = renderPanel(game, false)

    expect(markup).toContain(`<strong>Ann</strong> — ${cash}`)
    expect(markup).toContain(`<dt>Purchase price:</dt><dd>${price}</dd>`)
    expect(markup).toContain(`<dt>Mortgage value:</dt><dd>${mortgage}</dd>`)
    expect(markup).toContain(`Build house — ${house}`)
    expect(markup).not.toContain(`${cash.replace(/[0-9., ]/g, '')}${cash}`)
  })
})


describe('mobile action bar phase coverage', () => {
  it.each([
    ['roll', 'Roll dice'],
    ['jail', ''],
    ['decision', ''],
    ['endTurn', 'End turn'],
    ['auction', 'Raise offer'],
    ['debt', 'Settle debt'],
    ['trade', ''],
    ['gameOver', ''],
  ] as const)('renders the primary mobile action for the %s phase', (phase, expectedAction) => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      phase,
      debt: phase === 'debt' ? { debtorId: 0, creditorId: 1, amount: 100 } : null,
      auction: phase === 'auction' ? {
        propertyIndex: 1,
        participants: [{ playerId: 0, status: 'active' }, { playerId: 1, status: 'active' }],
        turnOrder: [0, 1], currentBidderId: 1, currentBid: 0, highestBidderId: null,
      } : null,
      trade: phase === 'trade' ? {
        proposerId: 0, recipientId: 1,
        offer: { cash: 0, properties: [], jailFreeCards: [] },
        request: { cash: 0, properties: [], jailFreeCards: [] },
        resumePhase: 'roll',
      } : null,
    }
    const markup = renderPanel(game, false)
    const actionBar = markup.slice(markup.indexOf('class="mobile-action-bar"'), markup.indexOf('<div class="panel__actions"'))
    expect(actionBar).toContain('role="region"')
    if (expectedAction) {
      expect(actionBar).toContain(expectedAction)
    } else {
      expect(actionBar).not.toContain('<button')
    }
  })
})

describe('computer player presentation', () => {
  it.each([
    ['en', 'Computer', 'Normal'],
    ['pl', 'Komputer', 'Normalny'],
    ['es', 'Ordenador', 'Normal'],
  ] as const)('labels computer players and their difficulty in the Players panel in %s', (language, label, difficulty) => {
    const baseGame = createGame(['Human', 'Bot'])
    const game = { ...baseGame, players: baseGame.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const, difficulty: 'normal' as const } : player) }
    const markup = renderPanel(game, false, false, language)
    expect(markup).toContain(label)
    expect(markup).toContain('🤖')
    expect(markup).toContain('aria-label=')
    expect(markup).toContain('Bot')
    expect(markup).toContain(difficulty)
  })

  it.each([
    ['en', 'Easy', 'Normal', 'Hard'],
    ['pl', 'Łatwy', 'Normalny', 'Trudny'],
    ['es', 'Fácil', 'Normal', 'Difícil'],
  ] as const)('shows every computer difficulty in the Players panel in %s', (language, easy, normal, hard) => {
    for (const [difficulty, label] of [['easy', easy], ['normal', normal], ['hard', hard]] as const) {
      const baseGame = createGame(['Human', 'Bot'])
      const game = {
        ...baseGame,
        players: baseGame.players.map((player) => player.id === 1
          ? { ...player, controller: 'computer' as const, difficulty }
          : player),
      }
      expect(renderPanel(game, false, false, language)).toContain(label)
    }
  })

  it.each(['usa', 'europe', 'poland'] as const)('shows computer status in the Players panel on the %s edition', (editionId) => {
    for (const [language, label] of [['en', 'Computer'], ['pl', 'Komputer'], ['es', 'Ordenador']] as const) {
      const baseGame = createGame(['Human', 'Bot'], { editionId })
      const game = { ...baseGame, players: baseGame.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const } : player) }
      const markup = renderPanel(game, false, false, language)
      expect(markup).toContain('🤖')
      expect(markup).toContain(label)
      expect(markup).toContain('Bot')
    }
  })
})


describe('Stage 41 navigation state and panel content', () => {
  it('marks the correct active player after a turn change without hiding secondary panels', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      current: 1,
      phase: 'roll',
      owners: { 1: 0, 3: 1 },
    }
    const tree = GamePanel({
      game, spaceName: 'Mediterranean Avenue', canBuy: false,
      canPayBail: false, canPayDebt: false, canUseJailCard: false,
      onRoll: vi.fn(), onPayBail: vi.fn(), onPayDebt: vi.fn(), onDeclareBankruptcy: vi.fn(),
      onUseJailCard: vi.fn(), onRollForDoubles: vi.fn(), onBuy: vi.fn(), onPass: vi.fn(),
      onAuctionBid: vi.fn(), onAuctionDropOut: vi.fn(), onEndTurn: vi.fn(),
      onMortgage: vi.fn(), onUnmortgage: vi.fn(), onBuildHouse: vi.fn(), onBuildHotel: vi.fn(),
      onSellBuilding: vi.fn(), onNewGame: vi.fn(), onRestart: vi.fn(),
    })
    const players = findElement(tree, (element) => element.props.id === 'mobile-players-panel')
    const properties = findElement(tree, (element) => element.props.id === 'mobile-properties-panel')
    const log = findElement(tree, (element) => element.props.id === 'mobile-log-panel')
    const activePlayer = findElement(players, (element) =>
      element.type === 'li' && element.props['aria-current'] === 'true',
    )
    expect(activePlayer).toBeDefined()
    expect(activePlayer?.props.children).toEqual(expect.anything())
    expect(findElement(activePlayer, (element) => element.type === 'strong')?.props.children).toBe('Bob')
    expect(findElement(properties, (element) => element.type === 'strong' && element.props.children === 'Mediterranean Avenue')).toBeUndefined()
    expect(findElement(properties, (element) => element.type === 'strong' && element.props.children === 'Baltic Avenue')).toBeDefined()
    expect(log).toBeDefined()
  })

  it('keeps the existing player list, owned-property summary and event history available through navigation', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      owners: { 1: 0 },
      events: [
        ...(base.events ?? []),
        { id: 2, turn: 1, actorId: 0, type: 'propertyPurchased', propertyIndex: 1, price: 60 },
      ],
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('id="mobile-players-panel"')
    expect(markup).toContain('Ann')
    expect(markup).toContain('Mediterranean Avenue')
    expect(markup).toContain('id="mobile-properties-panel"')
    expect(markup).toContain('id="mobile-log-panel"')
    expect(markup).toContain('Ann bought Mediterranean Avenue for $60')
  })
})


describe('Stage 41 mandatory contextual decisions', () => {
  it('presents property purchase and pass as a focused mandatory dialog', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      phase: 'decision',
      players: base.players.map((player) => player.id === 0 ? { ...player, position: 5 } : player),
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('data-game-sheet="purchase"')
    expect(markup).toContain('role="dialog"')
    expect(markup).toContain('aria-modal="true"')
    expect(markup).toContain('Reading Railroad')
    expect(markup).toContain('Buy property')
    expect(markup).toContain('Pass')
    expect(markup).not.toContain('class="panel__message"')
  })

  it('presents jail choices as a mandatory dialog and removes duplicate inline actions', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      phase: 'jail',
      players: base.players.map((player) => player.id === 0 ? { ...player, inJail: true } : player),
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('data-game-sheet="jail"')
    expect(markup).toContain('role="dialog"')
    expect(markup).toContain('aria-modal="true"')
    expect(markup).toContain('Pay bail')
    expect(markup).toContain('Roll for doubles')
    expect(markup.match(/Pay bail/g)?.length).toBe(1)
  })

  it('presents final standings and New game inside a focused game-over dialog', () => {
    const game: GameState = { ...createGame(['Ann', 'Bob']), phase: 'gameOver', winnerId: 0 }
    const markup = renderPanel(game, false)
    expect(markup).toContain('class="panel__game-over contextual-decision mobile-game-sheet"')
    expect(markup).toContain('role="dialog"')
    expect(markup).toContain('aria-modal="true"')
    expect(markup).toContain('Final standings')
    expect(markup).toContain('New game')
  })

  it('keeps auction, debt and trade as modal decisions with dialog semantics', () => {
    const base = createGame(['Ann', 'Bob'])
    const auction: GameState = {
      ...base,
      phase: 'auction',
      auction: {
        propertyIndex: 1,
        participants: [{ playerId: 0, status: 'active' }, { playerId: 1, status: 'active' }],
        turnOrder: [0, 1],
        currentBidderId: 0,
        currentBid: 0,
        highestBidderId: null,
      },
    }
    expect(renderPanel(auction, false)).toContain('data-game-sheet="auction"')
    expect(renderPanel(auction, false)).toContain('aria-modal="true"')

    const debt: GameState = {
      ...base,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 100 },
    }
    expect(renderPanel(debt, false)).toContain('data-game-sheet="debt"')
    expect(renderPanel(debt, false)).toContain('aria-modal="true"')

    const trade: GameState = {
      ...base,
      phase: 'trade',
      trade: {
        proposerId: 0, recipientId: 1,
        offer: { cash: 0, properties: [], jailFreeCards: [] },
        request: { cash: 0, properties: [], jailFreeCards: [] },
        resumePhase: 'roll',
      },
    }
    expect(renderPanel(trade, false)).toContain('data-game-sheet="trade-confirmation"')
    expect(renderPanel(trade, false)).toContain('aria-modal="true"')
    expect(renderPanel(trade, false)).toContain('data-trade-private="true"')
  })
})


  it('does not open human decision dialogs for computer-controlled turns', () => {
    const base = createGame(['Ann', 'Bot'])
    const computer = {
      ...base,
      current: 1,
      players: base.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const } : player),
    }
    expect(renderPanel({ ...computer, phase: 'decision' }, false)).not.toContain('data-game-sheet="purchase"')
    expect(renderPanel({ ...computer, phase: 'jail' }, false)).not.toContain('data-game-sheet="jail"')
  })


describe('Stage 41 localized navigation semantics', () => {
  it.each([
    ['en', 'Game panel navigation', 'Game'],
    ['pl', 'Nawigacja panelu gry', 'Gra'],
    ['es', 'Navegación del panel de juego', 'Juego'],
  ] as const)('renders translated tab names and accessible relationships in %s', (language, navigationLabel, gameLabel) => {
    const dictionary = getDictionary(language)
    const markup = renderPanel(createGame(['Ann', 'Bob']), false, false, language)

    expect(markup).toContain(`aria-label="${navigationLabel}"`)
    expect(markup).toContain(`>${gameLabel}</button>`)
    expect(markup).toContain(`>${dictionary.common.players}</button>`)
    expect(markup).toContain(`>${dictionary.common.properties}</button>`)
    expect(markup).toContain(`>${dictionary.log.title}</button>`)
    expect(markup).toContain('aria-controls="mobile-game-panel"')
    expect(markup).toContain('aria-controls="mobile-players-panel"')
    expect(markup).toContain('aria-controls="mobile-properties-panel"')
    expect(markup).toContain('aria-controls="mobile-log-panel"')
  })
})
 + cost + '</dd>')
    expect(markup).toContain('Unmortgage — $' + cost)
    expect(markup).toContain('disabled=""')
  })

  it('enables unmortgaging when the player has exactly the required cash', () => {
    const base = createGame(['Ann', 'Bob'])
    const index = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const cost = unmortgageCost(SPACES[index] as Extract<typeof SPACES[number], { price: number }>)
    const game: GameState = {
      ...base,
      owners: { [index]: 0 },
      mortgaged: [index],
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: cost } : player),
    }
    const markup = renderPanel(game, false)
    const label = 'Unmortgage — $' + cost
    const labelIndex = markup.indexOf(label)
    const buttonStart = markup.lastIndexOf('<button', labelIndex)
    const buttonEnd = markup.indexOf('</button>', labelIndex) + '</button>'.length
    const buttonMarkup = markup.slice(buttonStart, buttonEnd)

    expect(buttonMarkup).toContain(label)
    expect(buttonMarkup).not.toContain('disabled')
  })
  it('calls the unmortgage action for the selected mortgaged property', () => {
    const base = createGame(['Ann', 'Bob'])
    const index = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const game: GameState = {
      ...base,
      owners: { [index]: 0 },
      mortgaged: [index],
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 100 } : player),
    }
    const onUnmortgage = vi.fn()
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    vi.mocked(useState).mockImplementation(((initial: unknown) => [initial, vi.fn()]) as unknown as typeof useState)
    try {
      const tree = GamePanel({
        game,
        spaceName: 'GO',
        canBuy: false,
        canPayBail: false,
        canPayDebt: false,
        canUseJailCard: false,
        onRoll: vi.fn(),
        onPayBail: vi.fn(),
        onPayDebt: vi.fn(),
        onDeclareBankruptcy: vi.fn(),
        onUseJailCard: vi.fn(),
        onRollForDoubles: vi.fn(),
        onBuy: vi.fn(),
        onPass: vi.fn(),
        onAuctionBid: vi.fn(),
        onAuctionDropOut: vi.fn(),
        onEndTurn: vi.fn(),
        onMortgage: vi.fn(),
        onUnmortgage,
        onBuildHouse: vi.fn(),
      onBuildHotel: vi.fn(),
      onSellBuilding: vi.fn(),
        onNewGame: vi.fn(),
        onRestart: vi.fn(),
      })
      const button = findElement(tree, (element) =>
        element.type === 'button' &&
        renderToStaticMarkup(element).includes('Unmortgage —'),
      )
      expect(button).toBeDefined()
      expect(button?.props.disabled).toBe(false)
      button?.props.onClick?.()
      expect(onUnmortgage).toHaveBeenCalledWith(index)
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('explains the immediate interest when mortgaged property is transferred', () => {
    const base = createGame(['Ann', 'Bob', 'Cara'])
    const index = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const game: GameState = {
      ...base,
      phase: 'endTurn',
      owners: { [index]: 0 },
      mortgaged: [index],
      bankruptcySummary: {
        debtorName: 'Bob',
        creditorName: 'Ann',
        cash: 0,
        properties: ['Baltic Avenue'],
        buildingProceeds: 0,
        jailFreeCards: [],
      },
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('immediately charged $3 in 10% mortgage interest')
    expect(markup).toContain('remain mortgaged')
  })
})


describe('Debt building sale controls', () => {
  it('enables selling an eligible building while the debtor resolves an obligation', () => {
    const base = createGame(['Ann', 'Bob'])
    const baltic = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const oriental = SPACES.findIndex((space) => space.name === 'Mediterranean Avenue')
    const game: GameState = {
      ...base,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 100 },
      owners: { [baltic]: 0, [oriental]: 0 },
      buildings: { [baltic]: 1 },
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 0 } : player),
    }
    const markup = renderPanel(game, false)
    const saleLabelIndex = markup.indexOf('Sell building — $25')
    const saleButtonStart = markup.lastIndexOf('<button', saleLabelIndex)
    const saleButtonEnd = markup.indexOf('</button>', saleLabelIndex) + '</button>'.length
    const saleButton = markup.slice(saleButtonStart, saleButtonEnd)
    expect(saleButton).toBeDefined()
    expect(saleButton).not.toContain("disabled")
    expect(markup).toContain('Mortgage</button>')
    expect(markup).toContain('Settle debt — $100')
  })
})

describe('Debt building sale actions', () => {
  it('shows an enabled sale action for the debtor during another player’s turn', () => {
    const base = createGame(['Ann', 'Bob'])
    const baltic = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const mediterranean = SPACES.findIndex((space) => space.name === 'Mediterranean Avenue')
    const game: GameState = {
      ...base,
      current: 1,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 100 },
      owners: { [baltic]: 0, [mediterranean]: 0 },
      buildings: { [baltic]: 1 },
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 0 } : player),
    }
    const markup = renderPanel(game, false)
    const label = 'Sell building — $25'
    const labelIndex = markup.indexOf(label)
    expect(labelIndex).toBeGreaterThanOrEqual(0)
    const buttonStart = markup.lastIndexOf('<button', labelIndex)
    const buttonEnd = markup.indexOf('</button>', labelIndex)
    expect(markup.slice(buttonStart, buttonEnd)).not.toContain('disabled')
  })
})


describe('Visible dice results', () => {
  it('shows both individual dice and their total after a normal roll', () => {
    const game = { ...createGame(['Ann', 'Bob']), dice: [2, 5] as const }
    const markup = renderPanel(game, false)
    expect(markup).toContain('aria-label="Dice rolled: 2 and 5, total 7"')
    expect(markup).toContain('aria-hidden="true">5')
    expect(markup).toContain('= 7')
  })

  it('shows both dice for a failed Jail attempt', () => {
    const game = {
      ...createGame(['Ann', 'Bob']),
      phase: 'jail' as const,
      dice: [1, 4] as const,
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('aria-label="Dice rolled: 1 and 4, total 5"')
    expect(markup).toContain('aria-hidden="true">4')
    expect(markup).toContain('= 5')
  })
})

describe('GamePanel property auction', () => {
  const auctionGame = (currentBidderId: number | null = 0, currentBid = 0): GameState => {
    const base = createGame(['Ann', 'Bob', 'Cara'])
    return {
      ...base,
      phase: 'auction',
      auction: {
        propertyIndex: SPACES.findIndex((space) => space.name === 'Baltic Avenue'),
        participants: [
          { playerId: 0, status: 'active' },
          { playerId: 1, status: 'active' },
          { playerId: 2, status: 'dropped' },
        ],
        turnOrder: [0, 1, 2],
        currentBidderId,
        currentBid,
        highestBidderId: currentBid > 0 ? 1 : null,
      },
      players: base.players.map((player) => player.id === 1
        ? { ...player, cash: 1200 }
        : player.id === 2 ? { ...player, cash: 900 } : player),
    }
  }

  it('presents the property, offer, leader, next bidder, cash and participant statuses', () => {
    const markup = renderPanel(auctionGame(0, 75), false)

    expect(markup).toContain('Property auction')
    expect(markup).toContain('Baltic Avenue')
    expect(markup).toContain('Current offer</dt><dd>$75')
    expect(markup).toContain('Leading bidder</dt><dd>Bob')
    expect(markup).toContain('Current participant</dt><dd>Ann')
    expect(markup).toContain('Available cash</dt><dd>$1,500')
    expect(markup).toContain('Withdrawn')
    expect(markup).toContain('Pass the device to Ann')
  })


  it('identifies a bankruptcy auction, mortgage interest, remaining queue and next participant', () => {
    const base = auctionGame(0, 75)
    const propertyIndex = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const game: GameState = {
      ...base,
      bankAuctionQueue: { propertyIndices: [SPACES.findIndex((space) => space.name === 'Park Place')], resumePhase: 'roll' },
      mortgaged: [propertyIndex],
    }

    const markup = renderPanel(game, false, true)

    expect(markup).toContain('Bankruptcy property auction')
    expect(markup).toContain('Bank auction — more properties will be auctioned after this one (1 remaining)')
    expect(markup).toContain('Mortgage retained on transfer. Winner must immediately pay $3 interest to the bank.')
    expect(markup).toContain('Current participant</dt><dd>Ann')
    expect(markup).toContain('Next participant</dt><dd>Bob')
    expect(markup).toContain('data-auction-kind="bankruptcy"')
  })

  it('shows the final bank auction in the queue without claiming more properties remain', () => {
    const game: GameState = {
      ...auctionGame(0, 0),
      bankAuctionQueue: { propertyIndices: [], resumePhase: 'endTurn' },
    }

    const markup = renderPanel(game, false, true)

    expect(markup).toContain('Bankruptcy property auction')
    expect(markup).toContain('Bank auction — final property in this queue')
    expect(markup).not.toContain('remaining)')
  })

  it('provides labelled, mobile-friendly numeric bidding controls and disables invalid offers', () => {
    const markup = renderPanel(auctionGame(0, 100), false)

    expect(markup).toContain('for="auction-bid"')
    expect(markup).toContain('inputMode="numeric"')
    expect(markup).toContain('min="101"')
    expect(markup).toContain('max="1500"')
    expect(markup).toContain('disabled="">Raise offer</button>')
    expect(markup).toContain('Drop out')
  })

  it('blocks invalid submissions and sends a valid bid for the acting participant', () => {
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    const values: unknown[] = []
    let stateIndex = 0
    vi.mocked(useState).mockImplementation(((initial: unknown) => {
      const index = stateIndex++
      values[index] ??= initial
      return [
        values[index],
        (next: unknown) => { values[index] = typeof next === 'function' ? next(values[index]) : next },
      ]
    }) as unknown as typeof useState)

    const onAuctionBid = vi.fn()
    const onAuctionDropOut = vi.fn()
    const render = () => {
      stateIndex = 0
      return GamePanel({
        game: auctionGame(1, 75),
        spaceName: 'Baltic Avenue',
        canBuy: false,
        canPayBail: false,
        canPayDebt: false,
        canUseJailCard: false,
        onRoll: vi.fn(),
        onPayBail: vi.fn(),
        onPayDebt: vi.fn(),
        onDeclareBankruptcy: vi.fn(),
        onUseJailCard: vi.fn(),
        onRollForDoubles: vi.fn(),
        onBuy: vi.fn(),
        onPass: vi.fn(),
        onAuctionBid,
        onAuctionDropOut,
        onEndTurn: vi.fn(),
        onMortgage: vi.fn(),
        onUnmortgage: vi.fn(),
        onBuildHouse: vi.fn(),
        onBuildHotel: vi.fn(),
        onSellBuilding: vi.fn(),
        onNewGame: vi.fn(),
        onRestart: vi.fn(),
      })
    }

    try {
      const tree = render()
      const bidInput = findElement(tree, (element) => element.type === 'input' && element.props.id === 'auction-bid')
      const form = findElement(tree, (element) => element.type === 'form')
      expect(bidInput).toBeDefined()
      expect(form).toBeDefined()

      bidInput?.props.onChange?.({ target: { value: '75' } } as never)
      findElement(render(), (element) => element.type === 'form')?.props.onSubmit?.({ preventDefault: vi.fn() } as never)
      expect(onAuctionBid).not.toHaveBeenCalled()

      findElement(render(), (element) => element.type === 'input' && element.props.id === 'auction-bid')
        ?.props.onChange?.({ target: { value: '1201' } } as never)
      findElement(render(), (element) => element.type === 'form')?.props.onSubmit?.({ preventDefault: vi.fn() } as never)
      expect(onAuctionBid).not.toHaveBeenCalled()

      findElement(render(), (element) => element.type === 'input' && element.props.id === 'auction-bid')
        ?.props.onChange?.({ target: { value: '120' } } as never)
      findElement(render(), (element) => element.type === 'form')?.props.onSubmit?.({ preventDefault: vi.fn() } as never)
      expect(onAuctionBid).toHaveBeenCalledWith(1, 120)
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('routes drop-out to the current bidder and changes the displayed participant when state advances', () => {
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    vi.mocked(useState).mockImplementation(((initial: unknown) => [initial, vi.fn()]) as unknown as typeof useState)
    const onAuctionBid = vi.fn()
    const onAuctionDropOut = vi.fn()
    const game = auctionGame(1, 75)
    try {
      const tree = GamePanel({
      game,
      spaceName: 'Baltic Avenue',
      canBuy: false,
      canPayBail: false,
      canPayDebt: false,
      canUseJailCard: false,
      onRoll: vi.fn(),
      onPayBail: vi.fn(),
      onPayDebt: vi.fn(),
      onDeclareBankruptcy: vi.fn(),
      onUseJailCard: vi.fn(),
      onRollForDoubles: vi.fn(),
      onBuy: vi.fn(),
      onPass: vi.fn(),
      onAuctionBid,
      onAuctionDropOut,
      onEndTurn: vi.fn(),
      onMortgage: vi.fn(),
      onUnmortgage: vi.fn(),
      onBuildHouse: vi.fn(),
      onBuildHotel: vi.fn(),
      onSellBuilding: vi.fn(),
      onNewGame: vi.fn(),
      onRestart: vi.fn(),
    })
    const dropButton = findElement(tree, (element) =>
      element.type === 'button' && element.props.children === 'Drop out',
    )

      dropButton?.props.onClick?.()
      expect(onAuctionDropOut).toHaveBeenCalledWith(1)
      expect(renderPanel(auctionGame(0, 75), false)).toContain('Current participant</dt><dd>Ann')
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('announces when no bidder action remains instead of showing active controls', () => {
    const markup = renderPanel(auctionGame(null, 50), false)

    expect(markup).toContain('The auction has no remaining bidder actions.')
    expect(markup).not.toContain('Raise offer')
    expect(markup).not.toContain('Drop out')
  })
})


describe('mobile gameplay sheets', () => {
  it('exposes auction and debt as labelled modal workflows with their primary actions', () => {
    const base = createGame(['Ann', 'Bob'])
    const auction: GameState = {
      ...base,
      phase: 'auction',
      auction: {
        propertyIndex: SPACES.findIndex((space) => space.name === 'Baltic Avenue'),
        participants: [{ playerId: 0, status: 'active' }, { playerId: 1, status: 'active' }],
        turnOrder: [0, 1], currentBidderId: 0, currentBid: 0, highestBidderId: null,
      },
    }
    const auctionMarkup = renderPanel(auction, false)
    expect(auctionMarkup).toContain('data-game-sheet="auction"')
    expect(auctionMarkup).toContain('role="dialog" aria-modal="true"')
    expect(auctionMarkup).toContain('tabindex="-1" data-game-sheet="auction"')
    expect(auctionMarkup).toContain('Raise offer')

    const debt: GameState = {
      ...base,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 100 },
    }
    const debtMarkup = renderPanel(debt, false)
    expect(debtMarkup).toContain('data-game-sheet="debt"')
    expect(debtMarkup).toContain('role="dialog" aria-modal="true"')
    expect(debtMarkup).toContain('tabindex="-1" data-game-sheet="debt"')
    expect(debtMarkup).toContain('Settle debt — $100')
    expect(debtMarkup).toContain('Declare bankruptcy')
  })

  it('keeps the trade form available on desktop and provides an explicit mobile sheet trigger', () => {
    const markup = renderPanel(createGame(['Ann', 'Bob']), false)
    expect(markup).toContain('class="panel__trade-launch"')
    expect(markup).toContain('data-game-sheet="trade-create"')
    expect(markup).toContain('data-sheet-open="false"')
    expect(markup).toContain('Review and send offer')
  })

  it('shows a private handover gate before exposing trade details or actions', () => {
    const game = {
      ...createGame(['Ann', 'Bob']),
      phase: 'trade' as const,
      trade: {
        proposerId: 0, recipientId: 1,
        offer: { cash: 125, properties: [], jailFreeCards: [] },
        request: { cash: 75, properties: [], jailFreeCards: [] },
        resumePhase: 'roll' as const,
      },
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('data-game-sheet="trade-confirmation"')
    expect(markup).toContain('role="dialog" aria-modal="true"')
    expect(markup).toContain('tabindex="-1" data-game-sheet="trade-confirmation"')
    expect(markup).toContain('data-dialog-initial-focus')
    expect(markup).toContain('data-trade-private="true"')
    expect(markup).toContain('Bob — Continue')
    expect(markup).not.toContain('Cash: $125')
    expect(markup).not.toContain('Cash: $75')
    expect(markup).not.toContain('Accept trade')
    expect(markup).not.toContain('Reject trade')
  })
})

describe('player trade interface', () => {
  const baltic = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
  const boardwalk = SPACES.findIndex((space) => space.name === 'Boardwalk')

  function pendingTrade(phase: 'trade' | 'debt' = 'trade'): GameState {
    const base = createGame(['Ann', 'Bob'])
    return {
      ...base,
      phase,
      trade: phase === 'trade' ? {
        proposerId: 0,
        recipientId: 1,
        offer: { cash: 125, properties: [baltic], jailFreeCards: ['chance'] },
        request: { cash: 75, properties: [boardwalk], jailFreeCards: ['communityChest'] },
        resumePhase: 'roll',
      } : null,
      owners: { [baltic]: 0, [boardwalk]: 1 },
      players: base.players.map((player) => player.id === 0
        ? { ...player, jailFreeCards: ['chance'] as const }
        : { ...player, jailFreeCards: ['communityChest'] as const }),
      debt: phase === 'debt' ? { debtorId: 0, creditorId: 1, amount: 200 } : null,
    }
  }

  it('keeps a pending human trade proposal out of the persistent log until handover', () => {
    const base = pendingTrade()
    const proposal = {
      id: 2,
      turn: 1,
      actorId: 0,
      type: 'trade',
      action: 'proposed',
      proposerId: 0,
      recipientId: 1,
      offer: { cash: 125, properties: [baltic], jailFreeCards: ['chance'] },
      request: { cash: 75, properties: [boardwalk], jailFreeCards: ['communityChest'] },
    } as unknown as NonNullable<GameState['events']>[number]
    const markup = renderPanel({ ...base, events: [...(base.events ?? []), proposal] }, false)
    expect(markup).toContain('Game log')
    expect(markup).not.toContain('proposed')
    expect(markup).not.toContain('Cash: $125')
    expect(markup).not.toContain('Cash: $75')
    expect(markup).not.toContain('Baltic Avenue')
    expect(markup).not.toContain('Boardwalk')
  })

  it('keeps offer values, properties and cards out of the DOM until the recipient takes control', () => {
    const markup = renderPanel(pendingTrade(), false)
    expect(markup).toContain('Trade offer — pass the device')
    expect(markup).toContain('Give the device to <strong>Bob</strong>')
    expect(markup).toContain('data-trade-private="true"')
    expect(markup).not.toContain('Ann gives')
    expect(markup).not.toContain('Bob gives')
    expect(markup).not.toContain('Cash: $125')
    expect(markup).not.toContain('Baltic Avenue')
    expect(markup).not.toContain('Chance')
    expect(markup).not.toContain('Cash: $75')
    expect(markup).not.toContain('Boardwalk')
    expect(markup).not.toContain('Community Chest')
  })

  it('skips the private handover gate when the receiving player is computer-controlled', () => {
    const baseGame = pendingTrade()
    const game = { ...baseGame, players: baseGame.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const } : player) }
    const markup = renderPanel(game, false)
    expect(markup).not.toContain('data-trade-private="true"')
    expect(markup).not.toContain('Give the device to')
    expect(markup).toContain('Ann gives')
    expect(markup).toContain('Bob gives')
    expect(markup).toContain('Cash: $125')
    expect(markup).toContain('Cash: $75')
    expect(markup).toContain('The computer is evaluating the offer')
    expect(markup).not.toContain('Accept trade')
    expect(markup).not.toContain('Reject trade')
  })

  it('keeps bot-originated offers private until the human recipient takes the device', () => {
    const baseGame = pendingTrade()
    const game = {
      ...baseGame,
      players: baseGame.players.map((player) => player.id === 0
        ? { ...player, controller: 'computer' as const }
        : player),
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('Trade offer — pass the device')
    expect(markup).toContain('Give the device to <strong>Bob</strong>')
    expect(markup).toContain('data-trade-private="true"')
    expect(markup).not.toContain('Cash: $125')
    expect(markup).not.toContain('Accept trade')
  })

  it('renders both sides only after the recipient handover state is revealed', () => {
    const game = pendingTrade()
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    vi.mocked(useState).mockImplementation(((initial: unknown) => [
      initial === null ? game.trade : initial,
      vi.fn(),
    ]) as unknown as typeof useState)
    try {
      const props = {
        game, spaceName: 'GO', canBuy: false, canPayBail: false, canPayDebt: false, canUseJailCard: false,
        onRoll: vi.fn(), onPayBail: vi.fn(), onPayDebt: vi.fn(), onDeclareBankruptcy: vi.fn(),
        onUseJailCard: vi.fn(), onRollForDoubles: vi.fn(), onBuy: vi.fn(), onPass: vi.fn(),
        onAuctionBid: vi.fn(), onAuctionDropOut: vi.fn(), onEndTurn: vi.fn(),
        onMortgage: vi.fn(), onUnmortgage: vi.fn(), onBuildHouse: vi.fn(), onBuildHotel: vi.fn(),
        onSellBuilding: vi.fn(), onAcceptTrade: vi.fn(), onRejectTrade: vi.fn(), onNewGame: vi.fn(), onRestart: vi.fn(),
      }
      const revealedMarkup = renderToStaticMarkup(React.createElement(GamePanel, props))
      expect(revealedMarkup).toContain('Ann gives')
      expect(revealedMarkup).toContain('Bob gives')
      expect(revealedMarkup).toContain('Cash: $125')
      expect(revealedMarkup).toContain('Baltic Avenue')
      expect(revealedMarkup).toContain('Chance')
      expect(revealedMarkup).toContain('Cash: $75')
      expect(revealedMarkup).toContain('Boardwalk')
      expect(revealedMarkup).toContain('Community Chest')
      expect(revealedMarkup).toContain('Accept trade')
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('provides labelled accept and decline actions for keyboard and assistive technology', () => {
    const game = pendingTrade()
    const onAcceptTrade = vi.fn()
    const onRejectTrade = vi.fn()
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    vi.mocked(useState).mockImplementation(((initial: unknown) => [initial === null ? game.trade : initial, vi.fn()]) as unknown as typeof useState)
    try {
      const tree = GamePanel({
      game, spaceName: 'GO', canBuy: false, canPayBail: false, canPayDebt: false, canUseJailCard: false,
      onRoll: vi.fn(), onPayBail: vi.fn(), onPayDebt: vi.fn(), onDeclareBankruptcy: vi.fn(),
      onUseJailCard: vi.fn(), onRollForDoubles: vi.fn(), onBuy: vi.fn(), onPass: vi.fn(),
      onAuctionBid: vi.fn(), onAuctionDropOut: vi.fn(), onEndTurn: vi.fn(),
      onMortgage: vi.fn(), onUnmortgage: vi.fn(), onBuildHouse: vi.fn(), onBuildHotel: vi.fn(),
        onSellBuilding: vi.fn(), onAcceptTrade, onRejectTrade, onNewGame: vi.fn(), onRestart: vi.fn(),
      })
    const dialog = findElement(tree, (element) => element.type === 'section' && element.props.role === 'dialog')
    expect(dialog?.props['aria-modal']).toBe('true')
    const accept = findElement(tree, (element) => element.type === 'button' && element.props.children === 'Accept trade')
    const decline = findElement(tree, (element) => element.type === 'button' && element.props.children === 'Reject trade')
    expect(accept).toBeDefined()
    expect(decline).toBeDefined()
    accept?.props.onClick()
    decline?.props.onClick()
      expect(onAcceptTrade).toHaveBeenCalledOnce()
      expect(onRejectTrade).toHaveBeenCalledOnce()
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('offers trade creation during debt and identifies the debtor assets', () => {
    const markup = renderPanel(pendingTrade('debt'), false)
    expect(markup).toContain('Propose trade')
    expect(markup).toContain('Choose a player')
    expect(markup).toContain('Cash (available: $1,500)')
    expect(markup).toContain('Baltic Avenue')
    expect(markup).not.toContain('Boardwalk</label>')
  })

  it('renders an accessible, responsive offer form with both asset directions', () => {
    const markup = renderPanel(createGame(['Ann', 'Bob']), false)
    expect(markup).toContain('aria-labelledby="trade-create-heading"')
    expect(markup).toContain('for="trade-recipient"')
    expect(markup).toContain('for="trade-offer-cash"')
    expect(markup).toContain('for="trade-request-cash"')
    expect(markup).toContain('You give')
    expect(markup).toContain('You receive')
    expect(markup).toContain('Review and send offer')
  })
})


describe('edition-aware currency in GamePanel controls and panels', () => {
  it.each([
    { editionId: 'usa', cash: '$1,234', price: '$60', mortgage: '$30', house: '$50' },
    { editionId: 'europe', cash: '1.234 €', price: '60 €', mortgage: '30 €', house: '50 €' },
    { editionId: 'poland', cash: '1 234 zł', price: '60 zł', mortgage: '30 zł', house: '50 zł' },
  ])('formats player balances and property action amounts for the $editionId edition without duplicate symbols', ({
    editionId, cash, price, mortgage, house,
  }) => {
    const base = createGame(['Ann', 'Bob'], { editionId })
    const game: GameState = {
      ...base,
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 1234 } : player),
      owners: { 1: 0, 3: 0 },
    }

    const markup = renderPanel(game, false)

    expect(markup).toContain(`<strong>Ann</strong> — ${cash}`)
    expect(markup).toContain(`<dt>Purchase price:</dt><dd>${price}</dd>`)
    expect(markup).toContain(`<dt>Mortgage value:</dt><dd>${mortgage}</dd>`)
    expect(markup).toContain(`Build house — ${house}`)
    expect(markup).not.toContain(`${cash.replace(/[0-9., ]/g, '')}${cash}`)
  })
})


describe('mobile action bar phase coverage', () => {
  it.each([
    ['roll', 'Roll dice'],
    ['jail', ''],
    ['decision', ''],
    ['endTurn', 'End turn'],
    ['auction', 'Raise offer'],
    ['debt', 'Settle debt'],
    ['trade', ''],
    ['gameOver', ''],
  ] as const)('renders the primary mobile action for the %s phase', (phase, expectedAction) => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      phase,
      debt: phase === 'debt' ? { debtorId: 0, creditorId: 1, amount: 100 } : null,
      auction: phase === 'auction' ? {
        propertyIndex: 1,
        participants: [{ playerId: 0, status: 'active' }, { playerId: 1, status: 'active' }],
        turnOrder: [0, 1], currentBidderId: 1, currentBid: 0, highestBidderId: null,
      } : null,
      trade: phase === 'trade' ? {
        proposerId: 0, recipientId: 1,
        offer: { cash: 0, properties: [], jailFreeCards: [] },
        request: { cash: 0, properties: [], jailFreeCards: [] },
        resumePhase: 'roll',
      } : null,
    }
    const markup = renderPanel(game, false)
    const actionBar = markup.slice(markup.indexOf('class="mobile-action-bar"'), markup.indexOf('<div class="panel__actions"'))
    expect(actionBar).toContain('role="region"')
    if (expectedAction) {
      expect(actionBar).toContain(expectedAction)
    } else {
      expect(actionBar).not.toContain('<button')
    }
  })
})

describe('computer player presentation', () => {
  it.each([
    ['en', 'Computer', 'Normal'],
    ['pl', 'Komputer', 'Normalny'],
    ['es', 'Ordenador', 'Normal'],
  ] as const)('labels computer players and their difficulty in the Players panel in %s', (language, label, difficulty) => {
    const baseGame = createGame(['Human', 'Bot'])
    const game = { ...baseGame, players: baseGame.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const, difficulty: 'normal' as const } : player) }
    const markup = renderPanel(game, false, false, language)
    expect(markup).toContain(label)
    expect(markup).toContain('🤖')
    expect(markup).toContain('aria-label=')
    expect(markup).toContain('Bot')
    expect(markup).toContain(difficulty)
  })

  it.each([
    ['en', 'Easy', 'Normal', 'Hard'],
    ['pl', 'Łatwy', 'Normalny', 'Trudny'],
    ['es', 'Fácil', 'Normal', 'Difícil'],
  ] as const)('shows every computer difficulty in the Players panel in %s', (language, easy, normal, hard) => {
    for (const [difficulty, label] of [['easy', easy], ['normal', normal], ['hard', hard]] as const) {
      const baseGame = createGame(['Human', 'Bot'])
      const game = {
        ...baseGame,
        players: baseGame.players.map((player) => player.id === 1
          ? { ...player, controller: 'computer' as const, difficulty }
          : player),
      }
      expect(renderPanel(game, false, false, language)).toContain(label)
    }
  })

  it.each(['usa', 'europe', 'poland'] as const)('shows computer status in the Players panel on the %s edition', (editionId) => {
    for (const [language, label] of [['en', 'Computer'], ['pl', 'Komputer'], ['es', 'Ordenador']] as const) {
      const baseGame = createGame(['Human', 'Bot'], { editionId })
      const game = { ...baseGame, players: baseGame.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const } : player) }
      const markup = renderPanel(game, false, false, language)
      expect(markup).toContain('🤖')
      expect(markup).toContain(label)
      expect(markup).toContain('Bot')
    }
  })
})


describe('Stage 41 navigation state and panel content', () => {
  it('marks the correct active player after a turn change without hiding secondary panels', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      current: 1,
      phase: 'roll',
      owners: { 1: 0, 3: 1 },
    }
    const tree = GamePanel({
      game, spaceName: 'Mediterranean Avenue', canBuy: false,
      canPayBail: false, canPayDebt: false, canUseJailCard: false,
      onRoll: vi.fn(), onPayBail: vi.fn(), onPayDebt: vi.fn(), onDeclareBankruptcy: vi.fn(),
      onUseJailCard: vi.fn(), onRollForDoubles: vi.fn(), onBuy: vi.fn(), onPass: vi.fn(),
      onAuctionBid: vi.fn(), onAuctionDropOut: vi.fn(), onEndTurn: vi.fn(),
      onMortgage: vi.fn(), onUnmortgage: vi.fn(), onBuildHouse: vi.fn(), onBuildHotel: vi.fn(),
      onSellBuilding: vi.fn(), onNewGame: vi.fn(), onRestart: vi.fn(),
    })
    const players = findElement(tree, (element) => element.props.id === 'mobile-players-panel')
    const properties = findElement(tree, (element) => element.props.id === 'mobile-properties-panel')
    const log = findElement(tree, (element) => element.props.id === 'mobile-log-panel')
    const activePlayer = findElement(players, (element) =>
      element.type === 'li' && element.props['aria-current'] === 'true',
    )
    expect(activePlayer).toBeDefined()
    expect(activePlayer?.props.children).toEqual(expect.anything())
    expect(findElement(activePlayer, (element) => element.type === 'strong')?.props.children).toBe('Bob')
    expect(findElement(properties, (element) => element.type === 'strong' && element.props.children === 'Mediterranean Avenue')).toBeUndefined()
    expect(findElement(properties, (element) => element.type === 'strong' && element.props.children === 'Baltic Avenue')).toBeDefined()
    expect(log).toBeDefined()
  })

  it('keeps the existing player list, owned-property summary and event history available through navigation', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      owners: { 1: 0 },
      events: [
        ...(base.events ?? []),
        { id: 2, turn: 1, actorId: 0, type: 'propertyPurchased', propertyIndex: 1, price: 60 },
      ],
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('id="mobile-players-panel"')
    expect(markup).toContain('Ann')
    expect(markup).toContain('Mediterranean Avenue')
    expect(markup).toContain('id="mobile-properties-panel"')
    expect(markup).toContain('id="mobile-log-panel"')
    expect(markup).toContain('Ann bought Mediterranean Avenue for $60')
  })
})


describe('Stage 41 mandatory contextual decisions', () => {
  it('presents property purchase and pass as a focused mandatory dialog', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      phase: 'decision',
      players: base.players.map((player) => player.id === 0 ? { ...player, position: 5 } : player),
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('data-game-sheet="purchase"')
    expect(markup).toContain('role="dialog"')
    expect(markup).toContain('aria-modal="true"')
    expect(markup).toContain('Reading Railroad')
    expect(markup).toContain('Buy property')
    expect(markup).toContain('Pass')
    expect(markup).not.toContain('class="panel__message"')
  })

  it('presents jail choices as a mandatory dialog and removes duplicate inline actions', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      phase: 'jail',
      players: base.players.map((player) => player.id === 0 ? { ...player, inJail: true } : player),
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('data-game-sheet="jail"')
    expect(markup).toContain('role="dialog"')
    expect(markup).toContain('aria-modal="true"')
    expect(markup).toContain('Pay bail')
    expect(markup).toContain('Roll for doubles')
    expect(markup.match(/Pay bail/g)?.length).toBe(1)
  })

  it('presents final standings and New game inside a focused game-over dialog', () => {
    const game: GameState = { ...createGame(['Ann', 'Bob']), phase: 'gameOver', winnerId: 0 }
    const markup = renderPanel(game, false)
    expect(markup).toContain('class="panel__game-over contextual-decision mobile-game-sheet"')
    expect(markup).toContain('role="dialog"')
    expect(markup).toContain('aria-modal="true"')
    expect(markup).toContain('Final standings')
    expect(markup).toContain('New game')
  })

  it('keeps auction, debt and trade as modal decisions with dialog semantics', () => {
    const base = createGame(['Ann', 'Bob'])
    const auction: GameState = {
      ...base,
      phase: 'auction',
      auction: {
        propertyIndex: 1,
        participants: [{ playerId: 0, status: 'active' }, { playerId: 1, status: 'active' }],
        turnOrder: [0, 1],
        currentBidderId: 0,
        currentBid: 0,
        highestBidderId: null,
      },
    }
    expect(renderPanel(auction, false)).toContain('data-game-sheet="auction"')
    expect(renderPanel(auction, false)).toContain('aria-modal="true"')

    const debt: GameState = {
      ...base,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 100 },
    }
    expect(renderPanel(debt, false)).toContain('data-game-sheet="debt"')
    expect(renderPanel(debt, false)).toContain('aria-modal="true"')

    const trade: GameState = {
      ...base,
      phase: 'trade',
      trade: {
        proposerId: 0, recipientId: 1,
        offer: { cash: 0, properties: [], jailFreeCards: [] },
        request: { cash: 0, properties: [], jailFreeCards: [] },
        resumePhase: 'roll',
      },
    }
    expect(renderPanel(trade, false)).toContain('data-game-sheet="trade-confirmation"')
    expect(renderPanel(trade, false)).toContain('aria-modal="true"')
    expect(renderPanel(trade, false)).toContain('data-trade-private="true"')
  })
})


  it('does not open human decision dialogs for computer-controlled turns', () => {
    const base = createGame(['Ann', 'Bot'])
    const computer = {
      ...base,
      current: 1,
      players: base.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const } : player),
    }
    expect(renderPanel({ ...computer, phase: 'decision' }, false)).not.toContain('data-game-sheet="purchase"')
    expect(renderPanel({ ...computer, phase: 'jail' }, false)).not.toContain('data-game-sheet="jail"')
  })


describe('Stage 41 localized navigation semantics', () => {
  it.each([
    ['en', 'Game panel navigation', 'Game'],
    ['pl', 'Nawigacja panelu gry', 'Gra'],
    ['es', 'Navegación del panel de juego', 'Juego'],
  ] as const)('renders translated tab names and accessible relationships in %s', (language, navigationLabel, gameLabel) => {
    const dictionary = getDictionary(language)
    const markup = renderPanel(createGame(['Ann', 'Bob']), false, false, language)

    expect(markup).toContain(`aria-label="${navigationLabel}"`)
    expect(markup).toContain(`>${gameLabel}</button>`)
    expect(markup).toContain(`>${dictionary.common.players}</button>`)
    expect(markup).toContain(`>${dictionary.common.properties}</button>`)
    expect(markup).toContain(`>${dictionary.log.title}</button>`)
    expect(markup).toContain('aria-controls="mobile-game-panel"')
    expect(markup).toContain('aria-controls="mobile-players-panel"')
    expect(markup).toContain('aria-controls="mobile-properties-panel"')
    expect(markup).toContain('aria-controls="mobile-log-panel"')
  })
})
 + cost + '</dd>')
    expect(markup).toContain('Unmortgage — 
  })

  it('enables unmortgaging when the player has exactly the required cash', () => {
    const base = createGame(['Ann', 'Bob'])
    const index = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const cost = unmortgageCost(SPACES[index] as Extract<typeof SPACES[number], { price: number }>)
    const game: GameState = {
      ...base,
      owners: { [index]: 0 },
      mortgaged: [index],
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: cost } : player),
    }
    const markup = renderPanel(game, false)
    const label = 'Unmortgage — $' + cost
    const labelIndex = markup.indexOf(label)
    const buttonStart = markup.lastIndexOf('<button', labelIndex)
    const buttonEnd = markup.indexOf('</button>', labelIndex) + '</button>'.length
    const buttonMarkup = markup.slice(buttonStart, buttonEnd)

    expect(buttonMarkup).toContain(label)
    expect(buttonMarkup).not.toContain('disabled')
  })
  it('calls the unmortgage action for the selected mortgaged property', () => {
    const base = createGame(['Ann', 'Bob'])
    const index = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const game: GameState = {
      ...base,
      owners: { [index]: 0 },
      mortgaged: [index],
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 100 } : player),
    }
    const onUnmortgage = vi.fn()
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    vi.mocked(useState).mockImplementation(((initial: unknown) => [initial, vi.fn()]) as unknown as typeof useState)
    try {
      const tree = GamePanel({
        game,
        spaceName: 'GO',
        canBuy: false,
        canPayBail: false,
        canPayDebt: false,
        canUseJailCard: false,
        onRoll: vi.fn(),
        onPayBail: vi.fn(),
        onPayDebt: vi.fn(),
        onDeclareBankruptcy: vi.fn(),
        onUseJailCard: vi.fn(),
        onRollForDoubles: vi.fn(),
        onBuy: vi.fn(),
        onPass: vi.fn(),
        onAuctionBid: vi.fn(),
        onAuctionDropOut: vi.fn(),
        onEndTurn: vi.fn(),
        onMortgage: vi.fn(),
        onUnmortgage,
        onBuildHouse: vi.fn(),
      onBuildHotel: vi.fn(),
      onSellBuilding: vi.fn(),
        onNewGame: vi.fn(),
        onRestart: vi.fn(),
      })
      const button = findElement(tree, (element) =>
        element.type === 'button' &&
        renderToStaticMarkup(element).includes('Unmortgage —'),
      )
      expect(button).toBeDefined()
      expect(button?.props.disabled).toBe(false)
      button?.props.onClick?.()
      expect(onUnmortgage).toHaveBeenCalledWith(index)
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('explains the immediate interest when mortgaged property is transferred', () => {
    const base = createGame(['Ann', 'Bob', 'Cara'])
    const index = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const game: GameState = {
      ...base,
      phase: 'endTurn',
      owners: { [index]: 0 },
      mortgaged: [index],
      bankruptcySummary: {
        debtorName: 'Bob',
        creditorName: 'Ann',
        cash: 0,
        properties: ['Baltic Avenue'],
        buildingProceeds: 0,
        jailFreeCards: [],
      },
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('immediately charged $3 in 10% mortgage interest')
    expect(markup).toContain('remain mortgaged')
  })
})


describe('Debt building sale controls', () => {
  it('enables selling an eligible building while the debtor resolves an obligation', () => {
    const base = createGame(['Ann', 'Bob'])
    const baltic = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const oriental = SPACES.findIndex((space) => space.name === 'Mediterranean Avenue')
    const game: GameState = {
      ...base,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 100 },
      owners: { [baltic]: 0, [oriental]: 0 },
      buildings: { [baltic]: 1 },
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 0 } : player),
    }
    const markup = renderPanel(game, false)
    const saleLabelIndex = markup.indexOf('Sell building — $25')
    const saleButtonStart = markup.lastIndexOf('<button', saleLabelIndex)
    const saleButtonEnd = markup.indexOf('</button>', saleLabelIndex) + '</button>'.length
    const saleButton = markup.slice(saleButtonStart, saleButtonEnd)
    expect(saleButton).toBeDefined()
    expect(saleButton).not.toContain("disabled")
    expect(markup).toContain('Mortgage</button>')
    expect(markup).toContain('Settle debt — $100')
  })
})

describe('Debt building sale actions', () => {
  it('shows an enabled sale action for the debtor during another player’s turn', () => {
    const base = createGame(['Ann', 'Bob'])
    const baltic = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const mediterranean = SPACES.findIndex((space) => space.name === 'Mediterranean Avenue')
    const game: GameState = {
      ...base,
      current: 1,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 100 },
      owners: { [baltic]: 0, [mediterranean]: 0 },
      buildings: { [baltic]: 1 },
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 0 } : player),
    }
    const markup = renderPanel(game, false)
    const label = 'Sell building — $25'
    const labelIndex = markup.indexOf(label)
    expect(labelIndex).toBeGreaterThanOrEqual(0)
    const buttonStart = markup.lastIndexOf('<button', labelIndex)
    const buttonEnd = markup.indexOf('</button>', labelIndex)
    expect(markup.slice(buttonStart, buttonEnd)).not.toContain('disabled')
  })
})


describe('Visible dice results', () => {
  it('shows both individual dice and their total after a normal roll', () => {
    const game = { ...createGame(['Ann', 'Bob']), dice: [2, 5] as const }
    const markup = renderPanel(game, false)
    expect(markup).toContain('aria-label="Dice rolled: 2 and 5, total 7"')
    expect(markup).toContain('aria-hidden="true">5')
    expect(markup).toContain('= 7')
  })

  it('shows both dice for a failed Jail attempt', () => {
    const game = {
      ...createGame(['Ann', 'Bob']),
      phase: 'jail' as const,
      dice: [1, 4] as const,
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('aria-label="Dice rolled: 1 and 4, total 5"')
    expect(markup).toContain('aria-hidden="true">4')
    expect(markup).toContain('= 5')
  })
})

describe('GamePanel property auction', () => {
  const auctionGame = (currentBidderId: number | null = 0, currentBid = 0): GameState => {
    const base = createGame(['Ann', 'Bob', 'Cara'])
    return {
      ...base,
      phase: 'auction',
      auction: {
        propertyIndex: SPACES.findIndex((space) => space.name === 'Baltic Avenue'),
        participants: [
          { playerId: 0, status: 'active' },
          { playerId: 1, status: 'active' },
          { playerId: 2, status: 'dropped' },
        ],
        turnOrder: [0, 1, 2],
        currentBidderId,
        currentBid,
        highestBidderId: currentBid > 0 ? 1 : null,
      },
      players: base.players.map((player) => player.id === 1
        ? { ...player, cash: 1200 }
        : player.id === 2 ? { ...player, cash: 900 } : player),
    }
  }

  it('presents the property, offer, leader, next bidder, cash and participant statuses', () => {
    const markup = renderPanel(auctionGame(0, 75), false)

    expect(markup).toContain('Property auction')
    expect(markup).toContain('Baltic Avenue')
    expect(markup).toContain('Current offer</dt><dd>$75')
    expect(markup).toContain('Leading bidder</dt><dd>Bob')
    expect(markup).toContain('Current participant</dt><dd>Ann')
    expect(markup).toContain('Available cash</dt><dd>$1,500')
    expect(markup).toContain('Withdrawn')
    expect(markup).toContain('Pass the device to Ann')
  })


  it('identifies a bankruptcy auction, mortgage interest, remaining queue and next participant', () => {
    const base = auctionGame(0, 75)
    const propertyIndex = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const game: GameState = {
      ...base,
      bankAuctionQueue: { propertyIndices: [SPACES.findIndex((space) => space.name === 'Park Place')], resumePhase: 'roll' },
      mortgaged: [propertyIndex],
    }

    const markup = renderPanel(game, false, true)

    expect(markup).toContain('Bankruptcy property auction')
    expect(markup).toContain('Bank auction — more properties will be auctioned after this one (1 remaining)')
    expect(markup).toContain('Mortgage retained on transfer. Winner must immediately pay $3 interest to the bank.')
    expect(markup).toContain('Current participant</dt><dd>Ann')
    expect(markup).toContain('Next participant</dt><dd>Bob')
    expect(markup).toContain('data-auction-kind="bankruptcy"')
  })

  it('shows the final bank auction in the queue without claiming more properties remain', () => {
    const game: GameState = {
      ...auctionGame(0, 0),
      bankAuctionQueue: { propertyIndices: [], resumePhase: 'endTurn' },
    }

    const markup = renderPanel(game, false, true)

    expect(markup).toContain('Bankruptcy property auction')
    expect(markup).toContain('Bank auction — final property in this queue')
    expect(markup).not.toContain('remaining)')
  })

  it('provides labelled, mobile-friendly numeric bidding controls and disables invalid offers', () => {
    const markup = renderPanel(auctionGame(0, 100), false)

    expect(markup).toContain('for="auction-bid"')
    expect(markup).toContain('inputMode="numeric"')
    expect(markup).toContain('min="101"')
    expect(markup).toContain('max="1500"')
    expect(markup).toContain('disabled="">Raise offer</button>')
    expect(markup).toContain('Drop out')
  })

  it('blocks invalid submissions and sends a valid bid for the acting participant', () => {
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    const values: unknown[] = []
    let stateIndex = 0
    vi.mocked(useState).mockImplementation(((initial: unknown) => {
      const index = stateIndex++
      values[index] ??= initial
      return [
        values[index],
        (next: unknown) => { values[index] = typeof next === 'function' ? next(values[index]) : next },
      ]
    }) as unknown as typeof useState)

    const onAuctionBid = vi.fn()
    const onAuctionDropOut = vi.fn()
    const render = () => {
      stateIndex = 0
      return GamePanel({
        game: auctionGame(1, 75),
        spaceName: 'Baltic Avenue',
        canBuy: false,
        canPayBail: false,
        canPayDebt: false,
        canUseJailCard: false,
        onRoll: vi.fn(),
        onPayBail: vi.fn(),
        onPayDebt: vi.fn(),
        onDeclareBankruptcy: vi.fn(),
        onUseJailCard: vi.fn(),
        onRollForDoubles: vi.fn(),
        onBuy: vi.fn(),
        onPass: vi.fn(),
        onAuctionBid,
        onAuctionDropOut,
        onEndTurn: vi.fn(),
        onMortgage: vi.fn(),
        onUnmortgage: vi.fn(),
        onBuildHouse: vi.fn(),
        onBuildHotel: vi.fn(),
        onSellBuilding: vi.fn(),
        onNewGame: vi.fn(),
        onRestart: vi.fn(),
      })
    }

    try {
      const tree = render()
      const bidInput = findElement(tree, (element) => element.type === 'input' && element.props.id === 'auction-bid')
      const form = findElement(tree, (element) => element.type === 'form')
      expect(bidInput).toBeDefined()
      expect(form).toBeDefined()

      bidInput?.props.onChange?.({ target: { value: '75' } } as never)
      findElement(render(), (element) => element.type === 'form')?.props.onSubmit?.({ preventDefault: vi.fn() } as never)
      expect(onAuctionBid).not.toHaveBeenCalled()

      findElement(render(), (element) => element.type === 'input' && element.props.id === 'auction-bid')
        ?.props.onChange?.({ target: { value: '1201' } } as never)
      findElement(render(), (element) => element.type === 'form')?.props.onSubmit?.({ preventDefault: vi.fn() } as never)
      expect(onAuctionBid).not.toHaveBeenCalled()

      findElement(render(), (element) => element.type === 'input' && element.props.id === 'auction-bid')
        ?.props.onChange?.({ target: { value: '120' } } as never)
      findElement(render(), (element) => element.type === 'form')?.props.onSubmit?.({ preventDefault: vi.fn() } as never)
      expect(onAuctionBid).toHaveBeenCalledWith(1, 120)
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('routes drop-out to the current bidder and changes the displayed participant when state advances', () => {
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    vi.mocked(useState).mockImplementation(((initial: unknown) => [initial, vi.fn()]) as unknown as typeof useState)
    const onAuctionBid = vi.fn()
    const onAuctionDropOut = vi.fn()
    const game = auctionGame(1, 75)
    try {
      const tree = GamePanel({
      game,
      spaceName: 'Baltic Avenue',
      canBuy: false,
      canPayBail: false,
      canPayDebt: false,
      canUseJailCard: false,
      onRoll: vi.fn(),
      onPayBail: vi.fn(),
      onPayDebt: vi.fn(),
      onDeclareBankruptcy: vi.fn(),
      onUseJailCard: vi.fn(),
      onRollForDoubles: vi.fn(),
      onBuy: vi.fn(),
      onPass: vi.fn(),
      onAuctionBid,
      onAuctionDropOut,
      onEndTurn: vi.fn(),
      onMortgage: vi.fn(),
      onUnmortgage: vi.fn(),
      onBuildHouse: vi.fn(),
      onBuildHotel: vi.fn(),
      onSellBuilding: vi.fn(),
      onNewGame: vi.fn(),
      onRestart: vi.fn(),
    })
    const dropButton = findElement(tree, (element) =>
      element.type === 'button' && element.props.children === 'Drop out',
    )

      dropButton?.props.onClick?.()
      expect(onAuctionDropOut).toHaveBeenCalledWith(1)
      expect(renderPanel(auctionGame(0, 75), false)).toContain('Current participant</dt><dd>Ann')
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('announces when no bidder action remains instead of showing active controls', () => {
    const markup = renderPanel(auctionGame(null, 50), false)

    expect(markup).toContain('The auction has no remaining bidder actions.')
    expect(markup).not.toContain('Raise offer')
    expect(markup).not.toContain('Drop out')
  })
})


describe('mobile gameplay sheets', () => {
  it('exposes auction and debt as labelled modal workflows with their primary actions', () => {
    const base = createGame(['Ann', 'Bob'])
    const auction: GameState = {
      ...base,
      phase: 'auction',
      auction: {
        propertyIndex: SPACES.findIndex((space) => space.name === 'Baltic Avenue'),
        participants: [{ playerId: 0, status: 'active' }, { playerId: 1, status: 'active' }],
        turnOrder: [0, 1], currentBidderId: 0, currentBid: 0, highestBidderId: null,
      },
    }
    const auctionMarkup = renderPanel(auction, false)
    expect(auctionMarkup).toContain('data-game-sheet="auction"')
    expect(auctionMarkup).toContain('role="dialog" aria-modal="true"')
    expect(auctionMarkup).toContain('tabindex="-1" data-game-sheet="auction"')
    expect(auctionMarkup).toContain('Raise offer')

    const debt: GameState = {
      ...base,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 100 },
    }
    const debtMarkup = renderPanel(debt, false)
    expect(debtMarkup).toContain('data-game-sheet="debt"')
    expect(debtMarkup).toContain('role="dialog" aria-modal="true"')
    expect(debtMarkup).toContain('tabindex="-1" data-game-sheet="debt"')
    expect(debtMarkup).toContain('Settle debt — $100')
    expect(debtMarkup).toContain('Declare bankruptcy')
  })

  it('keeps the trade form available on desktop and provides an explicit mobile sheet trigger', () => {
    const markup = renderPanel(createGame(['Ann', 'Bob']), false)
    expect(markup).toContain('class="panel__trade-launch"')
    expect(markup).toContain('data-game-sheet="trade-create"')
    expect(markup).toContain('data-sheet-open="false"')
    expect(markup).toContain('Review and send offer')
  })

  it('shows a private handover gate before exposing trade details or actions', () => {
    const game = {
      ...createGame(['Ann', 'Bob']),
      phase: 'trade' as const,
      trade: {
        proposerId: 0, recipientId: 1,
        offer: { cash: 125, properties: [], jailFreeCards: [] },
        request: { cash: 75, properties: [], jailFreeCards: [] },
        resumePhase: 'roll' as const,
      },
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('data-game-sheet="trade-confirmation"')
    expect(markup).toContain('role="dialog" aria-modal="true"')
    expect(markup).toContain('tabindex="-1" data-game-sheet="trade-confirmation"')
    expect(markup).toContain('data-dialog-initial-focus')
    expect(markup).toContain('data-trade-private="true"')
    expect(markup).toContain('Bob — Continue')
    expect(markup).not.toContain('Cash: $125')
    expect(markup).not.toContain('Cash: $75')
    expect(markup).not.toContain('Accept trade')
    expect(markup).not.toContain('Reject trade')
  })
})

describe('player trade interface', () => {
  const baltic = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
  const boardwalk = SPACES.findIndex((space) => space.name === 'Boardwalk')

  function pendingTrade(phase: 'trade' | 'debt' = 'trade'): GameState {
    const base = createGame(['Ann', 'Bob'])
    return {
      ...base,
      phase,
      trade: phase === 'trade' ? {
        proposerId: 0,
        recipientId: 1,
        offer: { cash: 125, properties: [baltic], jailFreeCards: ['chance'] },
        request: { cash: 75, properties: [boardwalk], jailFreeCards: ['communityChest'] },
        resumePhase: 'roll',
      } : null,
      owners: { [baltic]: 0, [boardwalk]: 1 },
      players: base.players.map((player) => player.id === 0
        ? { ...player, jailFreeCards: ['chance'] as const }
        : { ...player, jailFreeCards: ['communityChest'] as const }),
      debt: phase === 'debt' ? { debtorId: 0, creditorId: 1, amount: 200 } : null,
    }
  }

  it('keeps a pending human trade proposal out of the persistent log until handover', () => {
    const base = pendingTrade()
    const proposal = {
      id: 2,
      turn: 1,
      actorId: 0,
      type: 'trade',
      action: 'proposed',
      proposerId: 0,
      recipientId: 1,
      offer: { cash: 125, properties: [baltic], jailFreeCards: ['chance'] },
      request: { cash: 75, properties: [boardwalk], jailFreeCards: ['communityChest'] },
    } as unknown as NonNullable<GameState['events']>[number]
    const markup = renderPanel({ ...base, events: [...(base.events ?? []), proposal] }, false)
    expect(markup).toContain('Game log')
    expect(markup).not.toContain('proposed')
    expect(markup).not.toContain('Cash: $125')
    expect(markup).not.toContain('Cash: $75')
    expect(markup).not.toContain('Baltic Avenue')
    expect(markup).not.toContain('Boardwalk')
  })

  it('keeps offer values, properties and cards out of the DOM until the recipient takes control', () => {
    const markup = renderPanel(pendingTrade(), false)
    expect(markup).toContain('Trade offer — pass the device')
    expect(markup).toContain('Give the device to <strong>Bob</strong>')
    expect(markup).toContain('data-trade-private="true"')
    expect(markup).not.toContain('Ann gives')
    expect(markup).not.toContain('Bob gives')
    expect(markup).not.toContain('Cash: $125')
    expect(markup).not.toContain('Baltic Avenue')
    expect(markup).not.toContain('Chance')
    expect(markup).not.toContain('Cash: $75')
    expect(markup).not.toContain('Boardwalk')
    expect(markup).not.toContain('Community Chest')
  })

  it('skips the private handover gate when the receiving player is computer-controlled', () => {
    const baseGame = pendingTrade()
    const game = { ...baseGame, players: baseGame.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const } : player) }
    const markup = renderPanel(game, false)
    expect(markup).not.toContain('data-trade-private="true"')
    expect(markup).not.toContain('Give the device to')
    expect(markup).toContain('Ann gives')
    expect(markup).toContain('Bob gives')
    expect(markup).toContain('Cash: $125')
    expect(markup).toContain('Cash: $75')
    expect(markup).toContain('The computer is evaluating the offer')
    expect(markup).not.toContain('Accept trade')
    expect(markup).not.toContain('Reject trade')
  })

  it('keeps bot-originated offers private until the human recipient takes the device', () => {
    const baseGame = pendingTrade()
    const game = {
      ...baseGame,
      players: baseGame.players.map((player) => player.id === 0
        ? { ...player, controller: 'computer' as const }
        : player),
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('Trade offer — pass the device')
    expect(markup).toContain('Give the device to <strong>Bob</strong>')
    expect(markup).toContain('data-trade-private="true"')
    expect(markup).not.toContain('Cash: $125')
    expect(markup).not.toContain('Accept trade')
  })

  it('renders both sides only after the recipient handover state is revealed', () => {
    const game = pendingTrade()
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    vi.mocked(useState).mockImplementation(((initial: unknown) => [
      initial === null ? game.trade : initial,
      vi.fn(),
    ]) as unknown as typeof useState)
    try {
      const props = {
        game, spaceName: 'GO', canBuy: false, canPayBail: false, canPayDebt: false, canUseJailCard: false,
        onRoll: vi.fn(), onPayBail: vi.fn(), onPayDebt: vi.fn(), onDeclareBankruptcy: vi.fn(),
        onUseJailCard: vi.fn(), onRollForDoubles: vi.fn(), onBuy: vi.fn(), onPass: vi.fn(),
        onAuctionBid: vi.fn(), onAuctionDropOut: vi.fn(), onEndTurn: vi.fn(),
        onMortgage: vi.fn(), onUnmortgage: vi.fn(), onBuildHouse: vi.fn(), onBuildHotel: vi.fn(),
        onSellBuilding: vi.fn(), onAcceptTrade: vi.fn(), onRejectTrade: vi.fn(), onNewGame: vi.fn(), onRestart: vi.fn(),
      }
      const revealedMarkup = renderToStaticMarkup(React.createElement(GamePanel, props))
      expect(revealedMarkup).toContain('Ann gives')
      expect(revealedMarkup).toContain('Bob gives')
      expect(revealedMarkup).toContain('Cash: $125')
      expect(revealedMarkup).toContain('Baltic Avenue')
      expect(revealedMarkup).toContain('Chance')
      expect(revealedMarkup).toContain('Cash: $75')
      expect(revealedMarkup).toContain('Boardwalk')
      expect(revealedMarkup).toContain('Community Chest')
      expect(revealedMarkup).toContain('Accept trade')
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('provides labelled accept and decline actions for keyboard and assistive technology', () => {
    const game = pendingTrade()
    const onAcceptTrade = vi.fn()
    const onRejectTrade = vi.fn()
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    vi.mocked(useState).mockImplementation(((initial: unknown) => [initial === null ? game.trade : initial, vi.fn()]) as unknown as typeof useState)
    try {
      const tree = GamePanel({
      game, spaceName: 'GO', canBuy: false, canPayBail: false, canPayDebt: false, canUseJailCard: false,
      onRoll: vi.fn(), onPayBail: vi.fn(), onPayDebt: vi.fn(), onDeclareBankruptcy: vi.fn(),
      onUseJailCard: vi.fn(), onRollForDoubles: vi.fn(), onBuy: vi.fn(), onPass: vi.fn(),
      onAuctionBid: vi.fn(), onAuctionDropOut: vi.fn(), onEndTurn: vi.fn(),
      onMortgage: vi.fn(), onUnmortgage: vi.fn(), onBuildHouse: vi.fn(), onBuildHotel: vi.fn(),
        onSellBuilding: vi.fn(), onAcceptTrade, onRejectTrade, onNewGame: vi.fn(), onRestart: vi.fn(),
      })
    const dialog = findElement(tree, (element) => element.type === 'section' && element.props.role === 'dialog')
    expect(dialog?.props['aria-modal']).toBe('true')
    const accept = findElement(tree, (element) => element.type === 'button' && element.props.children === 'Accept trade')
    const decline = findElement(tree, (element) => element.type === 'button' && element.props.children === 'Reject trade')
    expect(accept).toBeDefined()
    expect(decline).toBeDefined()
    accept?.props.onClick()
    decline?.props.onClick()
      expect(onAcceptTrade).toHaveBeenCalledOnce()
      expect(onRejectTrade).toHaveBeenCalledOnce()
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('offers trade creation during debt and identifies the debtor assets', () => {
    const markup = renderPanel(pendingTrade('debt'), false)
    expect(markup).toContain('Propose trade')
    expect(markup).toContain('Choose a player')
    expect(markup).toContain('Cash (available: $1,500)')
    expect(markup).toContain('Baltic Avenue')
    expect(markup).not.toContain('Boardwalk</label>')
  })

  it('renders an accessible, responsive offer form with both asset directions', () => {
    const markup = renderPanel(createGame(['Ann', 'Bob']), false)
    expect(markup).toContain('aria-labelledby="trade-create-heading"')
    expect(markup).toContain('for="trade-recipient"')
    expect(markup).toContain('for="trade-offer-cash"')
    expect(markup).toContain('for="trade-request-cash"')
    expect(markup).toContain('You give')
    expect(markup).toContain('You receive')
    expect(markup).toContain('Review and send offer')
  })
})


describe('edition-aware currency in GamePanel controls and panels', () => {
  it.each([
    { editionId: 'usa', cash: '$1,234', price: '$60', mortgage: '$30', house: '$50' },
    { editionId: 'europe', cash: '1.234 €', price: '60 €', mortgage: '30 €', house: '50 €' },
    { editionId: 'poland', cash: '1 234 zł', price: '60 zł', mortgage: '30 zł', house: '50 zł' },
  ])('formats player balances and property action amounts for the $editionId edition without duplicate symbols', ({
    editionId, cash, price, mortgage, house,
  }) => {
    const base = createGame(['Ann', 'Bob'], { editionId })
    const game: GameState = {
      ...base,
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 1234 } : player),
      owners: { 1: 0, 3: 0 },
    }

    const markup = renderPanel(game, false)

    expect(markup).toContain(`<strong>Ann</strong> — ${cash}`)
    expect(markup).toContain(`<dt>Purchase price:</dt><dd>${price}</dd>`)
    expect(markup).toContain(`<dt>Mortgage value:</dt><dd>${mortgage}</dd>`)
    expect(markup).toContain(`Build house — ${house}`)
    expect(markup).not.toContain(`${cash.replace(/[0-9., ]/g, '')}${cash}`)
  })
})


describe('mobile action bar phase coverage', () => {
  it.each([
    ['roll', 'Roll dice'],
    ['jail', ''],
    ['decision', ''],
    ['endTurn', 'End turn'],
    ['auction', 'Raise offer'],
    ['debt', 'Settle debt'],
    ['trade', ''],
    ['gameOver', ''],
  ] as const)('renders the primary mobile action for the %s phase', (phase, expectedAction) => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      phase,
      debt: phase === 'debt' ? { debtorId: 0, creditorId: 1, amount: 100 } : null,
      auction: phase === 'auction' ? {
        propertyIndex: 1,
        participants: [{ playerId: 0, status: 'active' }, { playerId: 1, status: 'active' }],
        turnOrder: [0, 1], currentBidderId: 1, currentBid: 0, highestBidderId: null,
      } : null,
      trade: phase === 'trade' ? {
        proposerId: 0, recipientId: 1,
        offer: { cash: 0, properties: [], jailFreeCards: [] },
        request: { cash: 0, properties: [], jailFreeCards: [] },
        resumePhase: 'roll',
      } : null,
    }
    const markup = renderPanel(game, false)
    const actionBar = markup.slice(markup.indexOf('class="mobile-action-bar"'), markup.indexOf('<div class="panel__actions"'))
    expect(actionBar).toContain('role="region"')
    if (expectedAction) {
      expect(actionBar).toContain(expectedAction)
    } else {
      expect(actionBar).not.toContain('<button')
    }
  })
})

describe('computer player presentation', () => {
  it.each([
    ['en', 'Computer', 'Normal'],
    ['pl', 'Komputer', 'Normalny'],
    ['es', 'Ordenador', 'Normal'],
  ] as const)('labels computer players and their difficulty in the Players panel in %s', (language, label, difficulty) => {
    const baseGame = createGame(['Human', 'Bot'])
    const game = { ...baseGame, players: baseGame.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const, difficulty: 'normal' as const } : player) }
    const markup = renderPanel(game, false, false, language)
    expect(markup).toContain(label)
    expect(markup).toContain('🤖')
    expect(markup).toContain('aria-label=')
    expect(markup).toContain('Bot')
    expect(markup).toContain(difficulty)
  })

  it.each([
    ['en', 'Easy', 'Normal', 'Hard'],
    ['pl', 'Łatwy', 'Normalny', 'Trudny'],
    ['es', 'Fácil', 'Normal', 'Difícil'],
  ] as const)('shows every computer difficulty in the Players panel in %s', (language, easy, normal, hard) => {
    for (const [difficulty, label] of [['easy', easy], ['normal', normal], ['hard', hard]] as const) {
      const baseGame = createGame(['Human', 'Bot'])
      const game = {
        ...baseGame,
        players: baseGame.players.map((player) => player.id === 1
          ? { ...player, controller: 'computer' as const, difficulty }
          : player),
      }
      expect(renderPanel(game, false, false, language)).toContain(label)
    }
  })

  it.each(['usa', 'europe', 'poland'] as const)('shows computer status in the Players panel on the %s edition', (editionId) => {
    for (const [language, label] of [['en', 'Computer'], ['pl', 'Komputer'], ['es', 'Ordenador']] as const) {
      const baseGame = createGame(['Human', 'Bot'], { editionId })
      const game = { ...baseGame, players: baseGame.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const } : player) }
      const markup = renderPanel(game, false, false, language)
      expect(markup).toContain('🤖')
      expect(markup).toContain(label)
      expect(markup).toContain('Bot')
    }
  })
})


describe('Stage 41 navigation state and panel content', () => {
  it('marks the correct active player after a turn change without hiding secondary panels', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      current: 1,
      phase: 'roll',
      owners: { 1: 0, 3: 1 },
    }
    const tree = GamePanel({
      game, spaceName: 'Mediterranean Avenue', canBuy: false,
      canPayBail: false, canPayDebt: false, canUseJailCard: false,
      onRoll: vi.fn(), onPayBail: vi.fn(), onPayDebt: vi.fn(), onDeclareBankruptcy: vi.fn(),
      onUseJailCard: vi.fn(), onRollForDoubles: vi.fn(), onBuy: vi.fn(), onPass: vi.fn(),
      onAuctionBid: vi.fn(), onAuctionDropOut: vi.fn(), onEndTurn: vi.fn(),
      onMortgage: vi.fn(), onUnmortgage: vi.fn(), onBuildHouse: vi.fn(), onBuildHotel: vi.fn(),
      onSellBuilding: vi.fn(), onNewGame: vi.fn(), onRestart: vi.fn(),
    })
    const players = findElement(tree, (element) => element.props.id === 'mobile-players-panel')
    const properties = findElement(tree, (element) => element.props.id === 'mobile-properties-panel')
    const log = findElement(tree, (element) => element.props.id === 'mobile-log-panel')
    const activePlayer = findElement(players, (element) =>
      element.type === 'li' && element.props['aria-current'] === 'true',
    )
    expect(activePlayer).toBeDefined()
    expect(activePlayer?.props.children).toEqual(expect.anything())
    expect(findElement(activePlayer, (element) => element.type === 'strong')?.props.children).toBe('Bob')
    expect(findElement(properties, (element) => element.type === 'strong' && element.props.children === 'Mediterranean Avenue')).toBeUndefined()
    expect(findElement(properties, (element) => element.type === 'strong' && element.props.children === 'Baltic Avenue')).toBeDefined()
    expect(log).toBeDefined()
  })

  it('keeps the existing player list, owned-property summary and event history available through navigation', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      owners: { 1: 0 },
      events: [
        ...(base.events ?? []),
        { id: 2, turn: 1, actorId: 0, type: 'propertyPurchased', propertyIndex: 1, price: 60 },
      ],
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('id="mobile-players-panel"')
    expect(markup).toContain('Ann')
    expect(markup).toContain('Mediterranean Avenue')
    expect(markup).toContain('id="mobile-properties-panel"')
    expect(markup).toContain('id="mobile-log-panel"')
    expect(markup).toContain('Ann bought Mediterranean Avenue for $60')
  })
})


describe('Stage 41 mandatory contextual decisions', () => {
  it('presents property purchase and pass as a focused mandatory dialog', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      phase: 'decision',
      players: base.players.map((player) => player.id === 0 ? { ...player, position: 5 } : player),
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('data-game-sheet="purchase"')
    expect(markup).toContain('role="dialog"')
    expect(markup).toContain('aria-modal="true"')
    expect(markup).toContain('Reading Railroad')
    expect(markup).toContain('Buy property')
    expect(markup).toContain('Pass')
    expect(markup).not.toContain('class="panel__message"')
  })

  it('presents jail choices as a mandatory dialog and removes duplicate inline actions', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      phase: 'jail',
      players: base.players.map((player) => player.id === 0 ? { ...player, inJail: true } : player),
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('data-game-sheet="jail"')
    expect(markup).toContain('role="dialog"')
    expect(markup).toContain('aria-modal="true"')
    expect(markup).toContain('Pay bail')
    expect(markup).toContain('Roll for doubles')
    expect(markup.match(/Pay bail/g)?.length).toBe(1)
  })

  it('presents final standings and New game inside a focused game-over dialog', () => {
    const game: GameState = { ...createGame(['Ann', 'Bob']), phase: 'gameOver', winnerId: 0 }
    const markup = renderPanel(game, false)
    expect(markup).toContain('class="panel__game-over contextual-decision mobile-game-sheet"')
    expect(markup).toContain('role="dialog"')
    expect(markup).toContain('aria-modal="true"')
    expect(markup).toContain('Final standings')
    expect(markup).toContain('New game')
  })

  it('keeps auction, debt and trade as modal decisions with dialog semantics', () => {
    const base = createGame(['Ann', 'Bob'])
    const auction: GameState = {
      ...base,
      phase: 'auction',
      auction: {
        propertyIndex: 1,
        participants: [{ playerId: 0, status: 'active' }, { playerId: 1, status: 'active' }],
        turnOrder: [0, 1],
        currentBidderId: 0,
        currentBid: 0,
        highestBidderId: null,
      },
    }
    expect(renderPanel(auction, false)).toContain('data-game-sheet="auction"')
    expect(renderPanel(auction, false)).toContain('aria-modal="true"')

    const debt: GameState = {
      ...base,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 100 },
    }
    expect(renderPanel(debt, false)).toContain('data-game-sheet="debt"')
    expect(renderPanel(debt, false)).toContain('aria-modal="true"')

    const trade: GameState = {
      ...base,
      phase: 'trade',
      trade: {
        proposerId: 0, recipientId: 1,
        offer: { cash: 0, properties: [], jailFreeCards: [] },
        request: { cash: 0, properties: [], jailFreeCards: [] },
        resumePhase: 'roll',
      },
    }
    expect(renderPanel(trade, false)).toContain('data-game-sheet="trade-confirmation"')
    expect(renderPanel(trade, false)).toContain('aria-modal="true"')
    expect(renderPanel(trade, false)).toContain('data-trade-private="true"')
  })
})


  it('does not open human decision dialogs for computer-controlled turns', () => {
    const base = createGame(['Ann', 'Bot'])
    const computer = {
      ...base,
      current: 1,
      players: base.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const } : player),
    }
    expect(renderPanel({ ...computer, phase: 'decision' }, false)).not.toContain('data-game-sheet="purchase"')
    expect(renderPanel({ ...computer, phase: 'jail' }, false)).not.toContain('data-game-sheet="jail"')
  })


describe('Stage 41 localized navigation semantics', () => {
  it.each([
    ['en', 'Game panel navigation', 'Game'],
    ['pl', 'Nawigacja panelu gry', 'Gra'],
    ['es', 'Navegación del panel de juego', 'Juego'],
  ] as const)('renders translated tab names and accessible relationships in %s', (language, navigationLabel, gameLabel) => {
    const dictionary = getDictionary(language)
    const markup = renderPanel(createGame(['Ann', 'Bob']), false, false, language)

    expect(markup).toContain(`aria-label="${navigationLabel}"`)
    expect(markup).toContain(`>${gameLabel}</button>`)
    expect(markup).toContain(`>${dictionary.common.players}</button>`)
    expect(markup).toContain(`>${dictionary.common.properties}</button>`)
    expect(markup).toContain(`>${dictionary.log.title}</button>`)
    expect(markup).toContain('aria-controls="mobile-game-panel"')
    expect(markup).toContain('aria-controls="mobile-players-panel"')
    expect(markup).toContain('aria-controls="mobile-properties-panel"')
    expect(markup).toContain('aria-controls="mobile-log-panel"')
  })
})


describe('Debt building sale controls', () => {
  it('enables selling an eligible building while the debtor resolves an obligation', () => {
    const base = createGame(['Ann', 'Bob'])
    const baltic = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const oriental = SPACES.findIndex((space) => space.name === 'Mediterranean Avenue')
    const game: GameState = {
      ...base,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 100 },
      owners: { [baltic]: 0, [oriental]: 0 },
      buildings: { [baltic]: 1 },
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 0 } : player),
    }
    const markup = renderPanel(game, false)
    const saleLabelIndex = markup.indexOf('Sell building — $25')
    const saleButtonStart = markup.lastIndexOf('<button', saleLabelIndex)
    const saleButtonEnd = markup.indexOf('</button>', saleLabelIndex) + '</button>'.length
    const saleButton = markup.slice(saleButtonStart, saleButtonEnd)
    expect(saleButton).toBeDefined()
    expect(saleButton).not.toContain("disabled")
    expect(markup).toContain('Mortgage</button>')
    expect(markup).toContain('Settle debt — $100')
  })
})

describe('Debt building sale actions', () => {
  it('shows an enabled sale action for the debtor during another player’s turn', () => {
    const base = createGame(['Ann', 'Bob'])
    const baltic = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const mediterranean = SPACES.findIndex((space) => space.name === 'Mediterranean Avenue')
    const game: GameState = {
      ...base,
      current: 1,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 100 },
      owners: { [baltic]: 0, [mediterranean]: 0 },
      buildings: { [baltic]: 1 },
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 0 } : player),
    }
    const markup = renderPanel(game, false)
    const label = 'Sell building — $25'
    const labelIndex = markup.indexOf(label)
    expect(labelIndex).toBeGreaterThanOrEqual(0)
    const buttonStart = markup.lastIndexOf('<button', labelIndex)
    const buttonEnd = markup.indexOf('</button>', labelIndex)
    expect(markup.slice(buttonStart, buttonEnd)).not.toContain('disabled')
  })
})


describe('Visible dice results', () => {
  it('shows both individual dice and their total after a normal roll', () => {
    const game = { ...createGame(['Ann', 'Bob']), dice: [2, 5] as const }
    const markup = renderPanel(game, false)
    expect(markup).toContain('aria-label="Dice rolled: 2 and 5, total 7"')
    expect(markup).toContain('aria-hidden="true">5')
    expect(markup).toContain('= 7')
  })

  it('shows both dice for a failed Jail attempt', () => {
    const game = {
      ...createGame(['Ann', 'Bob']),
      phase: 'jail' as const,
      dice: [1, 4] as const,
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('aria-label="Dice rolled: 1 and 4, total 5"')
    expect(markup).toContain('aria-hidden="true">4')
    expect(markup).toContain('= 5')
  })
})

describe('GamePanel property auction', () => {
  const auctionGame = (currentBidderId: number | null = 0, currentBid = 0): GameState => {
    const base = createGame(['Ann', 'Bob', 'Cara'])
    return {
      ...base,
      phase: 'auction',
      auction: {
        propertyIndex: SPACES.findIndex((space) => space.name === 'Baltic Avenue'),
        participants: [
          { playerId: 0, status: 'active' },
          { playerId: 1, status: 'active' },
          { playerId: 2, status: 'dropped' },
        ],
        turnOrder: [0, 1, 2],
        currentBidderId,
        currentBid,
        highestBidderId: currentBid > 0 ? 1 : null,
      },
      players: base.players.map((player) => player.id === 1
        ? { ...player, cash: 1200 }
        : player.id === 2 ? { ...player, cash: 900 } : player),
    }
  }

  it('presents the property, offer, leader, next bidder, cash and participant statuses', () => {
    const markup = renderPanel(auctionGame(0, 75), false)

    expect(markup).toContain('Property auction')
    expect(markup).toContain('Baltic Avenue')
    expect(markup).toContain('Current offer</dt><dd>$75')
    expect(markup).toContain('Leading bidder</dt><dd>Bob')
    expect(markup).toContain('Current participant</dt><dd>Ann')
    expect(markup).toContain('Available cash</dt><dd>$1,500')
    expect(markup).toContain('Withdrawn')
    expect(markup).toContain('Pass the device to Ann')
  })


  it('identifies a bankruptcy auction, mortgage interest, remaining queue and next participant', () => {
    const base = auctionGame(0, 75)
    const propertyIndex = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const game: GameState = {
      ...base,
      bankAuctionQueue: { propertyIndices: [SPACES.findIndex((space) => space.name === 'Park Place')], resumePhase: 'roll' },
      mortgaged: [propertyIndex],
    }

    const markup = renderPanel(game, false, true)

    expect(markup).toContain('Bankruptcy property auction')
    expect(markup).toContain('Bank auction — more properties will be auctioned after this one (1 remaining)')
    expect(markup).toContain('Mortgage retained on transfer. Winner must immediately pay $3 interest to the bank.')
    expect(markup).toContain('Current participant</dt><dd>Ann')
    expect(markup).toContain('Next participant</dt><dd>Bob')
    expect(markup).toContain('data-auction-kind="bankruptcy"')
  })

  it('shows the final bank auction in the queue without claiming more properties remain', () => {
    const game: GameState = {
      ...auctionGame(0, 0),
      bankAuctionQueue: { propertyIndices: [], resumePhase: 'endTurn' },
    }

    const markup = renderPanel(game, false, true)

    expect(markup).toContain('Bankruptcy property auction')
    expect(markup).toContain('Bank auction — final property in this queue')
    expect(markup).not.toContain('remaining)')
  })

  it('provides labelled, mobile-friendly numeric bidding controls and disables invalid offers', () => {
    const markup = renderPanel(auctionGame(0, 100), false)

    expect(markup).toContain('for="auction-bid"')
    expect(markup).toContain('inputMode="numeric"')
    expect(markup).toContain('min="101"')
    expect(markup).toContain('max="1500"')
    expect(markup).toContain('disabled="">Raise offer</button>')
    expect(markup).toContain('Drop out')
  })

  it('blocks invalid submissions and sends a valid bid for the acting participant', () => {
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    const values: unknown[] = []
    let stateIndex = 0
    vi.mocked(useState).mockImplementation(((initial: unknown) => {
      const index = stateIndex++
      values[index] ??= initial
      return [
        values[index],
        (next: unknown) => { values[index] = typeof next === 'function' ? next(values[index]) : next },
      ]
    }) as unknown as typeof useState)

    const onAuctionBid = vi.fn()
    const onAuctionDropOut = vi.fn()
    const render = () => {
      stateIndex = 0
      return GamePanel({
        game: auctionGame(1, 75),
        spaceName: 'Baltic Avenue',
        canBuy: false,
        canPayBail: false,
        canPayDebt: false,
        canUseJailCard: false,
        onRoll: vi.fn(),
        onPayBail: vi.fn(),
        onPayDebt: vi.fn(),
        onDeclareBankruptcy: vi.fn(),
        onUseJailCard: vi.fn(),
        onRollForDoubles: vi.fn(),
        onBuy: vi.fn(),
        onPass: vi.fn(),
        onAuctionBid,
        onAuctionDropOut,
        onEndTurn: vi.fn(),
        onMortgage: vi.fn(),
        onUnmortgage: vi.fn(),
        onBuildHouse: vi.fn(),
        onBuildHotel: vi.fn(),
        onSellBuilding: vi.fn(),
        onNewGame: vi.fn(),
        onRestart: vi.fn(),
      })
    }

    try {
      const tree = render()
      const bidInput = findElement(tree, (element) => element.type === 'input' && element.props.id === 'auction-bid')
      const form = findElement(tree, (element) => element.type === 'form')
      expect(bidInput).toBeDefined()
      expect(form).toBeDefined()

      bidInput?.props.onChange?.({ target: { value: '75' } } as never)
      findElement(render(), (element) => element.type === 'form')?.props.onSubmit?.({ preventDefault: vi.fn() } as never)
      expect(onAuctionBid).not.toHaveBeenCalled()

      findElement(render(), (element) => element.type === 'input' && element.props.id === 'auction-bid')
        ?.props.onChange?.({ target: { value: '1201' } } as never)
      findElement(render(), (element) => element.type === 'form')?.props.onSubmit?.({ preventDefault: vi.fn() } as never)
      expect(onAuctionBid).not.toHaveBeenCalled()

      findElement(render(), (element) => element.type === 'input' && element.props.id === 'auction-bid')
        ?.props.onChange?.({ target: { value: '120' } } as never)
      findElement(render(), (element) => element.type === 'form')?.props.onSubmit?.({ preventDefault: vi.fn() } as never)
      expect(onAuctionBid).toHaveBeenCalledWith(1, 120)
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('routes drop-out to the current bidder and changes the displayed participant when state advances', () => {
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    vi.mocked(useState).mockImplementation(((initial: unknown) => [initial, vi.fn()]) as unknown as typeof useState)
    const onAuctionBid = vi.fn()
    const onAuctionDropOut = vi.fn()
    const game = auctionGame(1, 75)
    try {
      const tree = GamePanel({
      game,
      spaceName: 'Baltic Avenue',
      canBuy: false,
      canPayBail: false,
      canPayDebt: false,
      canUseJailCard: false,
      onRoll: vi.fn(),
      onPayBail: vi.fn(),
      onPayDebt: vi.fn(),
      onDeclareBankruptcy: vi.fn(),
      onUseJailCard: vi.fn(),
      onRollForDoubles: vi.fn(),
      onBuy: vi.fn(),
      onPass: vi.fn(),
      onAuctionBid,
      onAuctionDropOut,
      onEndTurn: vi.fn(),
      onMortgage: vi.fn(),
      onUnmortgage: vi.fn(),
      onBuildHouse: vi.fn(),
      onBuildHotel: vi.fn(),
      onSellBuilding: vi.fn(),
      onNewGame: vi.fn(),
      onRestart: vi.fn(),
    })
    const dropButton = findElement(tree, (element) =>
      element.type === 'button' && element.props.children === 'Drop out',
    )

      dropButton?.props.onClick?.()
      expect(onAuctionDropOut).toHaveBeenCalledWith(1)
      expect(renderPanel(auctionGame(0, 75), false)).toContain('Current participant</dt><dd>Ann')
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('announces when no bidder action remains instead of showing active controls', () => {
    const markup = renderPanel(auctionGame(null, 50), false)

    expect(markup).toContain('The auction has no remaining bidder actions.')
    expect(markup).not.toContain('Raise offer')
    expect(markup).not.toContain('Drop out')
  })
})


describe('mobile gameplay sheets', () => {
  it('exposes auction and debt as labelled modal workflows with their primary actions', () => {
    const base = createGame(['Ann', 'Bob'])
    const auction: GameState = {
      ...base,
      phase: 'auction',
      auction: {
        propertyIndex: SPACES.findIndex((space) => space.name === 'Baltic Avenue'),
        participants: [{ playerId: 0, status: 'active' }, { playerId: 1, status: 'active' }],
        turnOrder: [0, 1], currentBidderId: 0, currentBid: 0, highestBidderId: null,
      },
    }
    const auctionMarkup = renderPanel(auction, false)
    expect(auctionMarkup).toContain('data-game-sheet="auction"')
    expect(auctionMarkup).toContain('role="dialog" aria-modal="true"')
    expect(auctionMarkup).toContain('tabindex="-1" data-game-sheet="auction"')
    expect(auctionMarkup).toContain('Raise offer')

    const debt: GameState = {
      ...base,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 100 },
    }
    const debtMarkup = renderPanel(debt, false)
    expect(debtMarkup).toContain('data-game-sheet="debt"')
    expect(debtMarkup).toContain('role="dialog" aria-modal="true"')
    expect(debtMarkup).toContain('tabindex="-1" data-game-sheet="debt"')
    expect(debtMarkup).toContain('Settle debt — $100')
    expect(debtMarkup).toContain('Declare bankruptcy')
  })

  it('keeps the trade form available on desktop and provides an explicit mobile sheet trigger', () => {
    const markup = renderPanel(createGame(['Ann', 'Bob']), false)
    expect(markup).toContain('class="panel__trade-launch"')
    expect(markup).toContain('data-game-sheet="trade-create"')
    expect(markup).toContain('data-sheet-open="false"')
    expect(markup).toContain('Review and send offer')
  })

  it('shows a private handover gate before exposing trade details or actions', () => {
    const game = {
      ...createGame(['Ann', 'Bob']),
      phase: 'trade' as const,
      trade: {
        proposerId: 0, recipientId: 1,
        offer: { cash: 125, properties: [], jailFreeCards: [] },
        request: { cash: 75, properties: [], jailFreeCards: [] },
        resumePhase: 'roll' as const,
      },
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('data-game-sheet="trade-confirmation"')
    expect(markup).toContain('role="dialog" aria-modal="true"')
    expect(markup).toContain('tabindex="-1" data-game-sheet="trade-confirmation"')
    expect(markup).toContain('data-dialog-initial-focus')
    expect(markup).toContain('data-trade-private="true"')
    expect(markup).toContain('Bob — Continue')
    expect(markup).not.toContain('Cash: $125')
    expect(markup).not.toContain('Cash: $75')
    expect(markup).not.toContain('Accept trade')
    expect(markup).not.toContain('Reject trade')
  })
})

describe('player trade interface', () => {
  const baltic = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
  const boardwalk = SPACES.findIndex((space) => space.name === 'Boardwalk')

  function pendingTrade(phase: 'trade' | 'debt' = 'trade'): GameState {
    const base = createGame(['Ann', 'Bob'])
    return {
      ...base,
      phase,
      trade: phase === 'trade' ? {
        proposerId: 0,
        recipientId: 1,
        offer: { cash: 125, properties: [baltic], jailFreeCards: ['chance'] },
        request: { cash: 75, properties: [boardwalk], jailFreeCards: ['communityChest'] },
        resumePhase: 'roll',
      } : null,
      owners: { [baltic]: 0, [boardwalk]: 1 },
      players: base.players.map((player) => player.id === 0
        ? { ...player, jailFreeCards: ['chance'] as const }
        : { ...player, jailFreeCards: ['communityChest'] as const }),
      debt: phase === 'debt' ? { debtorId: 0, creditorId: 1, amount: 200 } : null,
    }
  }

  it('keeps a pending human trade proposal out of the persistent log until handover', () => {
    const base = pendingTrade()
    const proposal = {
      id: 2,
      turn: 1,
      actorId: 0,
      type: 'trade',
      action: 'proposed',
      proposerId: 0,
      recipientId: 1,
      offer: { cash: 125, properties: [baltic], jailFreeCards: ['chance'] },
      request: { cash: 75, properties: [boardwalk], jailFreeCards: ['communityChest'] },
    } as unknown as NonNullable<GameState['events']>[number]
    const markup = renderPanel({ ...base, events: [...(base.events ?? []), proposal] }, false)
    expect(markup).toContain('Game log')
    expect(markup).not.toContain('proposed')
    expect(markup).not.toContain('Cash: $125')
    expect(markup).not.toContain('Cash: $75')
    expect(markup).not.toContain('Baltic Avenue')
    expect(markup).not.toContain('Boardwalk')
  })

  it('keeps offer values, properties and cards out of the DOM until the recipient takes control', () => {
    const markup = renderPanel(pendingTrade(), false)
    expect(markup).toContain('Trade offer — pass the device')
    expect(markup).toContain('Give the device to <strong>Bob</strong>')
    expect(markup).toContain('data-trade-private="true"')
    expect(markup).not.toContain('Ann gives')
    expect(markup).not.toContain('Bob gives')
    expect(markup).not.toContain('Cash: $125')
    expect(markup).not.toContain('Baltic Avenue')
    expect(markup).not.toContain('Chance')
    expect(markup).not.toContain('Cash: $75')
    expect(markup).not.toContain('Boardwalk')
    expect(markup).not.toContain('Community Chest')
  })

  it('skips the private handover gate when the receiving player is computer-controlled', () => {
    const baseGame = pendingTrade()
    const game = { ...baseGame, players: baseGame.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const } : player) }
    const markup = renderPanel(game, false)
    expect(markup).not.toContain('data-trade-private="true"')
    expect(markup).not.toContain('Give the device to')
    expect(markup).toContain('Ann gives')
    expect(markup).toContain('Bob gives')
    expect(markup).toContain('Cash: $125')
    expect(markup).toContain('Cash: $75')
    expect(markup).toContain('The computer is evaluating the offer')
    expect(markup).not.toContain('Accept trade')
    expect(markup).not.toContain('Reject trade')
  })

  it('keeps bot-originated offers private until the human recipient takes the device', () => {
    const baseGame = pendingTrade()
    const game = {
      ...baseGame,
      players: baseGame.players.map((player) => player.id === 0
        ? { ...player, controller: 'computer' as const }
        : player),
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('Trade offer — pass the device')
    expect(markup).toContain('Give the device to <strong>Bob</strong>')
    expect(markup).toContain('data-trade-private="true"')
    expect(markup).not.toContain('Cash: $125')
    expect(markup).not.toContain('Accept trade')
  })

  it('renders both sides only after the recipient handover state is revealed', () => {
    const game = pendingTrade()
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    vi.mocked(useState).mockImplementation(((initial: unknown) => [
      initial === null ? game.trade : initial,
      vi.fn(),
    ]) as unknown as typeof useState)
    try {
      const props = {
        game, spaceName: 'GO', canBuy: false, canPayBail: false, canPayDebt: false, canUseJailCard: false,
        onRoll: vi.fn(), onPayBail: vi.fn(), onPayDebt: vi.fn(), onDeclareBankruptcy: vi.fn(),
        onUseJailCard: vi.fn(), onRollForDoubles: vi.fn(), onBuy: vi.fn(), onPass: vi.fn(),
        onAuctionBid: vi.fn(), onAuctionDropOut: vi.fn(), onEndTurn: vi.fn(),
        onMortgage: vi.fn(), onUnmortgage: vi.fn(), onBuildHouse: vi.fn(), onBuildHotel: vi.fn(),
        onSellBuilding: vi.fn(), onAcceptTrade: vi.fn(), onRejectTrade: vi.fn(), onNewGame: vi.fn(), onRestart: vi.fn(),
      }
      const revealedMarkup = renderToStaticMarkup(React.createElement(GamePanel, props))
      expect(revealedMarkup).toContain('Ann gives')
      expect(revealedMarkup).toContain('Bob gives')
      expect(revealedMarkup).toContain('Cash: $125')
      expect(revealedMarkup).toContain('Baltic Avenue')
      expect(revealedMarkup).toContain('Chance')
      expect(revealedMarkup).toContain('Cash: $75')
      expect(revealedMarkup).toContain('Boardwalk')
      expect(revealedMarkup).toContain('Community Chest')
      expect(revealedMarkup).toContain('Accept trade')
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('provides labelled accept and decline actions for keyboard and assistive technology', () => {
    const game = pendingTrade()
    const onAcceptTrade = vi.fn()
    const onRejectTrade = vi.fn()
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    vi.mocked(useState).mockImplementation(((initial: unknown) => [initial === null ? game.trade : initial, vi.fn()]) as unknown as typeof useState)
    try {
      const tree = GamePanel({
      game, spaceName: 'GO', canBuy: false, canPayBail: false, canPayDebt: false, canUseJailCard: false,
      onRoll: vi.fn(), onPayBail: vi.fn(), onPayDebt: vi.fn(), onDeclareBankruptcy: vi.fn(),
      onUseJailCard: vi.fn(), onRollForDoubles: vi.fn(), onBuy: vi.fn(), onPass: vi.fn(),
      onAuctionBid: vi.fn(), onAuctionDropOut: vi.fn(), onEndTurn: vi.fn(),
      onMortgage: vi.fn(), onUnmortgage: vi.fn(), onBuildHouse: vi.fn(), onBuildHotel: vi.fn(),
        onSellBuilding: vi.fn(), onAcceptTrade, onRejectTrade, onNewGame: vi.fn(), onRestart: vi.fn(),
      })
    const dialog = findElement(tree, (element) => element.type === 'section' && element.props.role === 'dialog')
    expect(dialog?.props['aria-modal']).toBe('true')
    const accept = findElement(tree, (element) => element.type === 'button' && element.props.children === 'Accept trade')
    const decline = findElement(tree, (element) => element.type === 'button' && element.props.children === 'Reject trade')
    expect(accept).toBeDefined()
    expect(decline).toBeDefined()
    accept?.props.onClick()
    decline?.props.onClick()
      expect(onAcceptTrade).toHaveBeenCalledOnce()
      expect(onRejectTrade).toHaveBeenCalledOnce()
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('offers trade creation during debt and identifies the debtor assets', () => {
    const markup = renderPanel(pendingTrade('debt'), false)
    expect(markup).toContain('Propose trade')
    expect(markup).toContain('Choose a player')
    expect(markup).toContain('Cash (available: $1,500)')
    expect(markup).toContain('Baltic Avenue')
    expect(markup).not.toContain('Boardwalk</label>')
  })

  it('renders an accessible, responsive offer form with both asset directions', () => {
    const markup = renderPanel(createGame(['Ann', 'Bob']), false)
    expect(markup).toContain('aria-labelledby="trade-create-heading"')
    expect(markup).toContain('for="trade-recipient"')
    expect(markup).toContain('for="trade-offer-cash"')
    expect(markup).toContain('for="trade-request-cash"')
    expect(markup).toContain('You give')
    expect(markup).toContain('You receive')
    expect(markup).toContain('Review and send offer')
  })
})


describe('edition-aware currency in GamePanel controls and panels', () => {
  it.each([
    { editionId: 'usa', cash: '$1,234', price: '$60', mortgage: '$30', house: '$50' },
    { editionId: 'europe', cash: '1.234 €', price: '60 €', mortgage: '30 €', house: '50 €' },
    { editionId: 'poland', cash: '1 234 zł', price: '60 zł', mortgage: '30 zł', house: '50 zł' },
  ])('formats player balances and property action amounts for the $editionId edition without duplicate symbols', ({
    editionId, cash, price, mortgage, house,
  }) => {
    const base = createGame(['Ann', 'Bob'], { editionId })
    const game: GameState = {
      ...base,
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 1234 } : player),
      owners: { 1: 0, 3: 0 },
    }

    const markup = renderPanel(game, false)

    expect(markup).toContain(`<strong>Ann</strong> — ${cash}`)
    expect(markup).toContain(`<dt>Purchase price:</dt><dd>${price}</dd>`)
    expect(markup).toContain(`<dt>Mortgage value:</dt><dd>${mortgage}</dd>`)
    expect(markup).toContain(`Build house — ${house}`)
    expect(markup).not.toContain(`${cash.replace(/[0-9., ]/g, '')}${cash}`)
  })
})


describe('mobile action bar phase coverage', () => {
  it.each([
    ['roll', 'Roll dice'],
    ['jail', ''],
    ['decision', ''],
    ['endTurn', 'End turn'],
    ['auction', 'Raise offer'],
    ['debt', 'Settle debt'],
    ['trade', ''],
    ['gameOver', ''],
  ] as const)('renders the primary mobile action for the %s phase', (phase, expectedAction) => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      phase,
      debt: phase === 'debt' ? { debtorId: 0, creditorId: 1, amount: 100 } : null,
      auction: phase === 'auction' ? {
        propertyIndex: 1,
        participants: [{ playerId: 0, status: 'active' }, { playerId: 1, status: 'active' }],
        turnOrder: [0, 1], currentBidderId: 1, currentBid: 0, highestBidderId: null,
      } : null,
      trade: phase === 'trade' ? {
        proposerId: 0, recipientId: 1,
        offer: { cash: 0, properties: [], jailFreeCards: [] },
        request: { cash: 0, properties: [], jailFreeCards: [] },
        resumePhase: 'roll',
      } : null,
    }
    const markup = renderPanel(game, false)
    const actionBar = markup.slice(markup.indexOf('class="mobile-action-bar"'), markup.indexOf('<div class="panel__actions"'))
    expect(actionBar).toContain('role="region"')
    if (expectedAction) {
      expect(actionBar).toContain(expectedAction)
    } else {
      expect(actionBar).not.toContain('<button')
    }
  })
})

describe('computer player presentation', () => {
  it.each([
    ['en', 'Computer', 'Normal'],
    ['pl', 'Komputer', 'Normalny'],
    ['es', 'Ordenador', 'Normal'],
  ] as const)('labels computer players and their difficulty in the Players panel in %s', (language, label, difficulty) => {
    const baseGame = createGame(['Human', 'Bot'])
    const game = { ...baseGame, players: baseGame.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const, difficulty: 'normal' as const } : player) }
    const markup = renderPanel(game, false, false, language)
    expect(markup).toContain(label)
    expect(markup).toContain('🤖')
    expect(markup).toContain('aria-label=')
    expect(markup).toContain('Bot')
    expect(markup).toContain(difficulty)
  })

  it.each([
    ['en', 'Easy', 'Normal', 'Hard'],
    ['pl', 'Łatwy', 'Normalny', 'Trudny'],
    ['es', 'Fácil', 'Normal', 'Difícil'],
  ] as const)('shows every computer difficulty in the Players panel in %s', (language, easy, normal, hard) => {
    for (const [difficulty, label] of [['easy', easy], ['normal', normal], ['hard', hard]] as const) {
      const baseGame = createGame(['Human', 'Bot'])
      const game = {
        ...baseGame,
        players: baseGame.players.map((player) => player.id === 1
          ? { ...player, controller: 'computer' as const, difficulty }
          : player),
      }
      expect(renderPanel(game, false, false, language)).toContain(label)
    }
  })

  it.each(['usa', 'europe', 'poland'] as const)('shows computer status in the Players panel on the %s edition', (editionId) => {
    for (const [language, label] of [['en', 'Computer'], ['pl', 'Komputer'], ['es', 'Ordenador']] as const) {
      const baseGame = createGame(['Human', 'Bot'], { editionId })
      const game = { ...baseGame, players: baseGame.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const } : player) }
      const markup = renderPanel(game, false, false, language)
      expect(markup).toContain('🤖')
      expect(markup).toContain(label)
      expect(markup).toContain('Bot')
    }
  })
})


describe('Stage 41 navigation state and panel content', () => {
  it('marks the correct active player after a turn change without hiding secondary panels', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      current: 1,
      phase: 'roll',
      owners: { 1: 0, 3: 1 },
    }
    const tree = GamePanel({
      game, spaceName: 'Mediterranean Avenue', canBuy: false,
      canPayBail: false, canPayDebt: false, canUseJailCard: false,
      onRoll: vi.fn(), onPayBail: vi.fn(), onPayDebt: vi.fn(), onDeclareBankruptcy: vi.fn(),
      onUseJailCard: vi.fn(), onRollForDoubles: vi.fn(), onBuy: vi.fn(), onPass: vi.fn(),
      onAuctionBid: vi.fn(), onAuctionDropOut: vi.fn(), onEndTurn: vi.fn(),
      onMortgage: vi.fn(), onUnmortgage: vi.fn(), onBuildHouse: vi.fn(), onBuildHotel: vi.fn(),
      onSellBuilding: vi.fn(), onNewGame: vi.fn(), onRestart: vi.fn(),
    })
    const players = findElement(tree, (element) => element.props.id === 'mobile-players-panel')
    const properties = findElement(tree, (element) => element.props.id === 'mobile-properties-panel')
    const log = findElement(tree, (element) => element.props.id === 'mobile-log-panel')
    const activePlayer = findElement(players, (element) =>
      element.type === 'li' && element.props['aria-current'] === 'true',
    )
    expect(activePlayer).toBeDefined()
    expect(activePlayer?.props.children).toEqual(expect.anything())
    expect(findElement(activePlayer, (element) => element.type === 'strong')?.props.children).toBe('Bob')
    expect(findElement(properties, (element) => element.type === 'strong' && element.props.children === 'Mediterranean Avenue')).toBeUndefined()
    expect(findElement(properties, (element) => element.type === 'strong' && element.props.children === 'Baltic Avenue')).toBeDefined()
    expect(log).toBeDefined()
  })

  it('keeps the existing player list, owned-property summary and event history available through navigation', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      owners: { 1: 0 },
      events: [
        ...(base.events ?? []),
        { id: 2, turn: 1, actorId: 0, type: 'propertyPurchased', propertyIndex: 1, price: 60 },
      ],
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('id="mobile-players-panel"')
    expect(markup).toContain('Ann')
    expect(markup).toContain('Mediterranean Avenue')
    expect(markup).toContain('id="mobile-properties-panel"')
    expect(markup).toContain('id="mobile-log-panel"')
    expect(markup).toContain('Ann bought Mediterranean Avenue for $60')
  })
})


describe('Stage 41 mandatory contextual decisions', () => {
  it('presents property purchase and pass as a focused mandatory dialog', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      phase: 'decision',
      players: base.players.map((player) => player.id === 0 ? { ...player, position: 5 } : player),
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('data-game-sheet="purchase"')
    expect(markup).toContain('role="dialog"')
    expect(markup).toContain('aria-modal="true"')
    expect(markup).toContain('Reading Railroad')
    expect(markup).toContain('Buy property')
    expect(markup).toContain('Pass')
    expect(markup).not.toContain('class="panel__message"')
  })

  it('presents jail choices as a mandatory dialog and removes duplicate inline actions', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      phase: 'jail',
      players: base.players.map((player) => player.id === 0 ? { ...player, inJail: true } : player),
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('data-game-sheet="jail"')
    expect(markup).toContain('role="dialog"')
    expect(markup).toContain('aria-modal="true"')
    expect(markup).toContain('Pay bail')
    expect(markup).toContain('Roll for doubles')
    expect(markup.match(/Pay bail/g)?.length).toBe(1)
  })

  it('presents final standings and New game inside a focused game-over dialog', () => {
    const game: GameState = { ...createGame(['Ann', 'Bob']), phase: 'gameOver', winnerId: 0 }
    const markup = renderPanel(game, false)
    expect(markup).toContain('class="panel__game-over contextual-decision mobile-game-sheet"')
    expect(markup).toContain('role="dialog"')
    expect(markup).toContain('aria-modal="true"')
    expect(markup).toContain('Final standings')
    expect(markup).toContain('New game')
  })

  it('keeps auction, debt and trade as modal decisions with dialog semantics', () => {
    const base = createGame(['Ann', 'Bob'])
    const auction: GameState = {
      ...base,
      phase: 'auction',
      auction: {
        propertyIndex: 1,
        participants: [{ playerId: 0, status: 'active' }, { playerId: 1, status: 'active' }],
        turnOrder: [0, 1],
        currentBidderId: 0,
        currentBid: 0,
        highestBidderId: null,
      },
    }
    expect(renderPanel(auction, false)).toContain('data-game-sheet="auction"')
    expect(renderPanel(auction, false)).toContain('aria-modal="true"')

    const debt: GameState = {
      ...base,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 100 },
    }
    expect(renderPanel(debt, false)).toContain('data-game-sheet="debt"')
    expect(renderPanel(debt, false)).toContain('aria-modal="true"')

    const trade: GameState = {
      ...base,
      phase: 'trade',
      trade: {
        proposerId: 0, recipientId: 1,
        offer: { cash: 0, properties: [], jailFreeCards: [] },
        request: { cash: 0, properties: [], jailFreeCards: [] },
        resumePhase: 'roll',
      },
    }
    expect(renderPanel(trade, false)).toContain('data-game-sheet="trade-confirmation"')
    expect(renderPanel(trade, false)).toContain('aria-modal="true"')
    expect(renderPanel(trade, false)).toContain('data-trade-private="true"')
  })
})


  it('does not open human decision dialogs for computer-controlled turns', () => {
    const base = createGame(['Ann', 'Bot'])
    const computer = {
      ...base,
      current: 1,
      players: base.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const } : player),
    }
    expect(renderPanel({ ...computer, phase: 'decision' }, false)).not.toContain('data-game-sheet="purchase"')
    expect(renderPanel({ ...computer, phase: 'jail' }, false)).not.toContain('data-game-sheet="jail"')
  })


describe('Stage 41 localized navigation semantics', () => {
  it.each([
    ['en', 'Game panel navigation', 'Game'],
    ['pl', 'Nawigacja panelu gry', 'Gra'],
    ['es', 'Navegación del panel de juego', 'Juego'],
  ] as const)('renders translated tab names and accessible relationships in %s', (language, navigationLabel, gameLabel) => {
    const dictionary = getDictionary(language)
    const markup = renderPanel(createGame(['Ann', 'Bob']), false, false, language)

    expect(markup).toContain(`aria-label="${navigationLabel}"`)
    expect(markup).toContain(`>${gameLabel}</button>`)
    expect(markup).toContain(`>${dictionary.common.players}</button>`)
    expect(markup).toContain(`>${dictionary.common.properties}</button>`)
    expect(markup).toContain(`>${dictionary.log.title}</button>`)
    expect(markup).toContain('aria-controls="mobile-game-panel"')
    expect(markup).toContain('aria-controls="mobile-players-panel"')
    expect(markup).toContain('aria-controls="mobile-properties-panel"')
    expect(markup).toContain('aria-controls="mobile-log-panel"')
  })
})
 + cost + '</dd>')
    expect(markup).toContain('Unmortgage — 
    expect(markup).toContain('disabled=""')
  })

  it('enables unmortgaging when the player has exactly the required cash', () => {
    const base = createGame(['Ann', 'Bob'])
    const index = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const cost = unmortgageCost(SPACES[index] as Extract<typeof SPACES[number], { price: number }>)
    const game: GameState = {
      ...base,
      owners: { [index]: 0 },
      mortgaged: [index],
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: cost } : player),
    }
    const markup = renderPanel(game, false)
    const label = 'Unmortgage — $' + cost
    const labelIndex = markup.indexOf(label)
    const buttonStart = markup.lastIndexOf('<button', labelIndex)
    const buttonEnd = markup.indexOf('</button>', labelIndex) + '</button>'.length
    const buttonMarkup = markup.slice(buttonStart, buttonEnd)

    expect(buttonMarkup).toContain(label)
    expect(buttonMarkup).not.toContain('disabled')
  })
  it('calls the unmortgage action for the selected mortgaged property', () => {
    const base = createGame(['Ann', 'Bob'])
    const index = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const game: GameState = {
      ...base,
      owners: { [index]: 0 },
      mortgaged: [index],
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 100 } : player),
    }
    const onUnmortgage = vi.fn()
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    vi.mocked(useState).mockImplementation(((initial: unknown) => [initial, vi.fn()]) as unknown as typeof useState)
    try {
      const tree = GamePanel({
        game,
        spaceName: 'GO',
        canBuy: false,
        canPayBail: false,
        canPayDebt: false,
        canUseJailCard: false,
        onRoll: vi.fn(),
        onPayBail: vi.fn(),
        onPayDebt: vi.fn(),
        onDeclareBankruptcy: vi.fn(),
        onUseJailCard: vi.fn(),
        onRollForDoubles: vi.fn(),
        onBuy: vi.fn(),
        onPass: vi.fn(),
        onAuctionBid: vi.fn(),
        onAuctionDropOut: vi.fn(),
        onEndTurn: vi.fn(),
        onMortgage: vi.fn(),
        onUnmortgage,
        onBuildHouse: vi.fn(),
      onBuildHotel: vi.fn(),
      onSellBuilding: vi.fn(),
        onNewGame: vi.fn(),
        onRestart: vi.fn(),
      })
      const button = findElement(tree, (element) =>
        element.type === 'button' &&
        renderToStaticMarkup(element).includes('Unmortgage —'),
      )
      expect(button).toBeDefined()
      expect(button?.props.disabled).toBe(false)
      button?.props.onClick?.()
      expect(onUnmortgage).toHaveBeenCalledWith(index)
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('explains the immediate interest when mortgaged property is transferred', () => {
    const base = createGame(['Ann', 'Bob', 'Cara'])
    const index = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const game: GameState = {
      ...base,
      phase: 'endTurn',
      owners: { [index]: 0 },
      mortgaged: [index],
      bankruptcySummary: {
        debtorName: 'Bob',
        creditorName: 'Ann',
        cash: 0,
        properties: ['Baltic Avenue'],
        buildingProceeds: 0,
        jailFreeCards: [],
      },
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('immediately charged $3 in 10% mortgage interest')
    expect(markup).toContain('remain mortgaged')
  })
})


describe('Debt building sale controls', () => {
  it('enables selling an eligible building while the debtor resolves an obligation', () => {
    const base = createGame(['Ann', 'Bob'])
    const baltic = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const oriental = SPACES.findIndex((space) => space.name === 'Mediterranean Avenue')
    const game: GameState = {
      ...base,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 100 },
      owners: { [baltic]: 0, [oriental]: 0 },
      buildings: { [baltic]: 1 },
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 0 } : player),
    }
    const markup = renderPanel(game, false)
    const saleLabelIndex = markup.indexOf('Sell building — $25')
    const saleButtonStart = markup.lastIndexOf('<button', saleLabelIndex)
    const saleButtonEnd = markup.indexOf('</button>', saleLabelIndex) + '</button>'.length
    const saleButton = markup.slice(saleButtonStart, saleButtonEnd)
    expect(saleButton).toBeDefined()
    expect(saleButton).not.toContain("disabled")
    expect(markup).toContain('Mortgage</button>')
    expect(markup).toContain('Settle debt — $100')
  })
})

describe('Debt building sale actions', () => {
  it('shows an enabled sale action for the debtor during another player’s turn', () => {
    const base = createGame(['Ann', 'Bob'])
    const baltic = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const mediterranean = SPACES.findIndex((space) => space.name === 'Mediterranean Avenue')
    const game: GameState = {
      ...base,
      current: 1,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 100 },
      owners: { [baltic]: 0, [mediterranean]: 0 },
      buildings: { [baltic]: 1 },
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 0 } : player),
    }
    const markup = renderPanel(game, false)
    const label = 'Sell building — $25'
    const labelIndex = markup.indexOf(label)
    expect(labelIndex).toBeGreaterThanOrEqual(0)
    const buttonStart = markup.lastIndexOf('<button', labelIndex)
    const buttonEnd = markup.indexOf('</button>', labelIndex)
    expect(markup.slice(buttonStart, buttonEnd)).not.toContain('disabled')
  })
})


describe('Visible dice results', () => {
  it('shows both individual dice and their total after a normal roll', () => {
    const game = { ...createGame(['Ann', 'Bob']), dice: [2, 5] as const }
    const markup = renderPanel(game, false)
    expect(markup).toContain('aria-label="Dice rolled: 2 and 5, total 7"')
    expect(markup).toContain('aria-hidden="true">5')
    expect(markup).toContain('= 7')
  })

  it('shows both dice for a failed Jail attempt', () => {
    const game = {
      ...createGame(['Ann', 'Bob']),
      phase: 'jail' as const,
      dice: [1, 4] as const,
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('aria-label="Dice rolled: 1 and 4, total 5"')
    expect(markup).toContain('aria-hidden="true">4')
    expect(markup).toContain('= 5')
  })
})

describe('GamePanel property auction', () => {
  const auctionGame = (currentBidderId: number | null = 0, currentBid = 0): GameState => {
    const base = createGame(['Ann', 'Bob', 'Cara'])
    return {
      ...base,
      phase: 'auction',
      auction: {
        propertyIndex: SPACES.findIndex((space) => space.name === 'Baltic Avenue'),
        participants: [
          { playerId: 0, status: 'active' },
          { playerId: 1, status: 'active' },
          { playerId: 2, status: 'dropped' },
        ],
        turnOrder: [0, 1, 2],
        currentBidderId,
        currentBid,
        highestBidderId: currentBid > 0 ? 1 : null,
      },
      players: base.players.map((player) => player.id === 1
        ? { ...player, cash: 1200 }
        : player.id === 2 ? { ...player, cash: 900 } : player),
    }
  }

  it('presents the property, offer, leader, next bidder, cash and participant statuses', () => {
    const markup = renderPanel(auctionGame(0, 75), false)

    expect(markup).toContain('Property auction')
    expect(markup).toContain('Baltic Avenue')
    expect(markup).toContain('Current offer</dt><dd>$75')
    expect(markup).toContain('Leading bidder</dt><dd>Bob')
    expect(markup).toContain('Current participant</dt><dd>Ann')
    expect(markup).toContain('Available cash</dt><dd>$1,500')
    expect(markup).toContain('Withdrawn')
    expect(markup).toContain('Pass the device to Ann')
  })


  it('identifies a bankruptcy auction, mortgage interest, remaining queue and next participant', () => {
    const base = auctionGame(0, 75)
    const propertyIndex = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const game: GameState = {
      ...base,
      bankAuctionQueue: { propertyIndices: [SPACES.findIndex((space) => space.name === 'Park Place')], resumePhase: 'roll' },
      mortgaged: [propertyIndex],
    }

    const markup = renderPanel(game, false, true)

    expect(markup).toContain('Bankruptcy property auction')
    expect(markup).toContain('Bank auction — more properties will be auctioned after this one (1 remaining)')
    expect(markup).toContain('Mortgage retained on transfer. Winner must immediately pay $3 interest to the bank.')
    expect(markup).toContain('Current participant</dt><dd>Ann')
    expect(markup).toContain('Next participant</dt><dd>Bob')
    expect(markup).toContain('data-auction-kind="bankruptcy"')
  })

  it('shows the final bank auction in the queue without claiming more properties remain', () => {
    const game: GameState = {
      ...auctionGame(0, 0),
      bankAuctionQueue: { propertyIndices: [], resumePhase: 'endTurn' },
    }

    const markup = renderPanel(game, false, true)

    expect(markup).toContain('Bankruptcy property auction')
    expect(markup).toContain('Bank auction — final property in this queue')
    expect(markup).not.toContain('remaining)')
  })

  it('provides labelled, mobile-friendly numeric bidding controls and disables invalid offers', () => {
    const markup = renderPanel(auctionGame(0, 100), false)

    expect(markup).toContain('for="auction-bid"')
    expect(markup).toContain('inputMode="numeric"')
    expect(markup).toContain('min="101"')
    expect(markup).toContain('max="1500"')
    expect(markup).toContain('disabled="">Raise offer</button>')
    expect(markup).toContain('Drop out')
  })

  it('blocks invalid submissions and sends a valid bid for the acting participant', () => {
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    const values: unknown[] = []
    let stateIndex = 0
    vi.mocked(useState).mockImplementation(((initial: unknown) => {
      const index = stateIndex++
      values[index] ??= initial
      return [
        values[index],
        (next: unknown) => { values[index] = typeof next === 'function' ? next(values[index]) : next },
      ]
    }) as unknown as typeof useState)

    const onAuctionBid = vi.fn()
    const onAuctionDropOut = vi.fn()
    const render = () => {
      stateIndex = 0
      return GamePanel({
        game: auctionGame(1, 75),
        spaceName: 'Baltic Avenue',
        canBuy: false,
        canPayBail: false,
        canPayDebt: false,
        canUseJailCard: false,
        onRoll: vi.fn(),
        onPayBail: vi.fn(),
        onPayDebt: vi.fn(),
        onDeclareBankruptcy: vi.fn(),
        onUseJailCard: vi.fn(),
        onRollForDoubles: vi.fn(),
        onBuy: vi.fn(),
        onPass: vi.fn(),
        onAuctionBid,
        onAuctionDropOut,
        onEndTurn: vi.fn(),
        onMortgage: vi.fn(),
        onUnmortgage: vi.fn(),
        onBuildHouse: vi.fn(),
        onBuildHotel: vi.fn(),
        onSellBuilding: vi.fn(),
        onNewGame: vi.fn(),
        onRestart: vi.fn(),
      })
    }

    try {
      const tree = render()
      const bidInput = findElement(tree, (element) => element.type === 'input' && element.props.id === 'auction-bid')
      const form = findElement(tree, (element) => element.type === 'form')
      expect(bidInput).toBeDefined()
      expect(form).toBeDefined()

      bidInput?.props.onChange?.({ target: { value: '75' } } as never)
      findElement(render(), (element) => element.type === 'form')?.props.onSubmit?.({ preventDefault: vi.fn() } as never)
      expect(onAuctionBid).not.toHaveBeenCalled()

      findElement(render(), (element) => element.type === 'input' && element.props.id === 'auction-bid')
        ?.props.onChange?.({ target: { value: '1201' } } as never)
      findElement(render(), (element) => element.type === 'form')?.props.onSubmit?.({ preventDefault: vi.fn() } as never)
      expect(onAuctionBid).not.toHaveBeenCalled()

      findElement(render(), (element) => element.type === 'input' && element.props.id === 'auction-bid')
        ?.props.onChange?.({ target: { value: '120' } } as never)
      findElement(render(), (element) => element.type === 'form')?.props.onSubmit?.({ preventDefault: vi.fn() } as never)
      expect(onAuctionBid).toHaveBeenCalledWith(1, 120)
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('routes drop-out to the current bidder and changes the displayed participant when state advances', () => {
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    vi.mocked(useState).mockImplementation(((initial: unknown) => [initial, vi.fn()]) as unknown as typeof useState)
    const onAuctionBid = vi.fn()
    const onAuctionDropOut = vi.fn()
    const game = auctionGame(1, 75)
    try {
      const tree = GamePanel({
      game,
      spaceName: 'Baltic Avenue',
      canBuy: false,
      canPayBail: false,
      canPayDebt: false,
      canUseJailCard: false,
      onRoll: vi.fn(),
      onPayBail: vi.fn(),
      onPayDebt: vi.fn(),
      onDeclareBankruptcy: vi.fn(),
      onUseJailCard: vi.fn(),
      onRollForDoubles: vi.fn(),
      onBuy: vi.fn(),
      onPass: vi.fn(),
      onAuctionBid,
      onAuctionDropOut,
      onEndTurn: vi.fn(),
      onMortgage: vi.fn(),
      onUnmortgage: vi.fn(),
      onBuildHouse: vi.fn(),
      onBuildHotel: vi.fn(),
      onSellBuilding: vi.fn(),
      onNewGame: vi.fn(),
      onRestart: vi.fn(),
    })
    const dropButton = findElement(tree, (element) =>
      element.type === 'button' && element.props.children === 'Drop out',
    )

      dropButton?.props.onClick?.()
      expect(onAuctionDropOut).toHaveBeenCalledWith(1)
      expect(renderPanel(auctionGame(0, 75), false)).toContain('Current participant</dt><dd>Ann')
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('announces when no bidder action remains instead of showing active controls', () => {
    const markup = renderPanel(auctionGame(null, 50), false)

    expect(markup).toContain('The auction has no remaining bidder actions.')
    expect(markup).not.toContain('Raise offer')
    expect(markup).not.toContain('Drop out')
  })
})


describe('mobile gameplay sheets', () => {
  it('exposes auction and debt as labelled modal workflows with their primary actions', () => {
    const base = createGame(['Ann', 'Bob'])
    const auction: GameState = {
      ...base,
      phase: 'auction',
      auction: {
        propertyIndex: SPACES.findIndex((space) => space.name === 'Baltic Avenue'),
        participants: [{ playerId: 0, status: 'active' }, { playerId: 1, status: 'active' }],
        turnOrder: [0, 1], currentBidderId: 0, currentBid: 0, highestBidderId: null,
      },
    }
    const auctionMarkup = renderPanel(auction, false)
    expect(auctionMarkup).toContain('data-game-sheet="auction"')
    expect(auctionMarkup).toContain('role="dialog" aria-modal="true"')
    expect(auctionMarkup).toContain('tabindex="-1" data-game-sheet="auction"')
    expect(auctionMarkup).toContain('Raise offer')

    const debt: GameState = {
      ...base,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 100 },
    }
    const debtMarkup = renderPanel(debt, false)
    expect(debtMarkup).toContain('data-game-sheet="debt"')
    expect(debtMarkup).toContain('role="dialog" aria-modal="true"')
    expect(debtMarkup).toContain('tabindex="-1" data-game-sheet="debt"')
    expect(debtMarkup).toContain('Settle debt — $100')
    expect(debtMarkup).toContain('Declare bankruptcy')
  })

  it('keeps the trade form available on desktop and provides an explicit mobile sheet trigger', () => {
    const markup = renderPanel(createGame(['Ann', 'Bob']), false)
    expect(markup).toContain('class="panel__trade-launch"')
    expect(markup).toContain('data-game-sheet="trade-create"')
    expect(markup).toContain('data-sheet-open="false"')
    expect(markup).toContain('Review and send offer')
  })

  it('shows a private handover gate before exposing trade details or actions', () => {
    const game = {
      ...createGame(['Ann', 'Bob']),
      phase: 'trade' as const,
      trade: {
        proposerId: 0, recipientId: 1,
        offer: { cash: 125, properties: [], jailFreeCards: [] },
        request: { cash: 75, properties: [], jailFreeCards: [] },
        resumePhase: 'roll' as const,
      },
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('data-game-sheet="trade-confirmation"')
    expect(markup).toContain('role="dialog" aria-modal="true"')
    expect(markup).toContain('tabindex="-1" data-game-sheet="trade-confirmation"')
    expect(markup).toContain('data-dialog-initial-focus')
    expect(markup).toContain('data-trade-private="true"')
    expect(markup).toContain('Bob — Continue')
    expect(markup).not.toContain('Cash: $125')
    expect(markup).not.toContain('Cash: $75')
    expect(markup).not.toContain('Accept trade')
    expect(markup).not.toContain('Reject trade')
  })
})

describe('player trade interface', () => {
  const baltic = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
  const boardwalk = SPACES.findIndex((space) => space.name === 'Boardwalk')

  function pendingTrade(phase: 'trade' | 'debt' = 'trade'): GameState {
    const base = createGame(['Ann', 'Bob'])
    return {
      ...base,
      phase,
      trade: phase === 'trade' ? {
        proposerId: 0,
        recipientId: 1,
        offer: { cash: 125, properties: [baltic], jailFreeCards: ['chance'] },
        request: { cash: 75, properties: [boardwalk], jailFreeCards: ['communityChest'] },
        resumePhase: 'roll',
      } : null,
      owners: { [baltic]: 0, [boardwalk]: 1 },
      players: base.players.map((player) => player.id === 0
        ? { ...player, jailFreeCards: ['chance'] as const }
        : { ...player, jailFreeCards: ['communityChest'] as const }),
      debt: phase === 'debt' ? { debtorId: 0, creditorId: 1, amount: 200 } : null,
    }
  }

  it('keeps a pending human trade proposal out of the persistent log until handover', () => {
    const base = pendingTrade()
    const proposal = {
      id: 2,
      turn: 1,
      actorId: 0,
      type: 'trade',
      action: 'proposed',
      proposerId: 0,
      recipientId: 1,
      offer: { cash: 125, properties: [baltic], jailFreeCards: ['chance'] },
      request: { cash: 75, properties: [boardwalk], jailFreeCards: ['communityChest'] },
    } as unknown as NonNullable<GameState['events']>[number]
    const markup = renderPanel({ ...base, events: [...(base.events ?? []), proposal] }, false)
    expect(markup).toContain('Game log')
    expect(markup).not.toContain('proposed')
    expect(markup).not.toContain('Cash: $125')
    expect(markup).not.toContain('Cash: $75')
    expect(markup).not.toContain('Baltic Avenue')
    expect(markup).not.toContain('Boardwalk')
  })

  it('keeps offer values, properties and cards out of the DOM until the recipient takes control', () => {
    const markup = renderPanel(pendingTrade(), false)
    expect(markup).toContain('Trade offer — pass the device')
    expect(markup).toContain('Give the device to <strong>Bob</strong>')
    expect(markup).toContain('data-trade-private="true"')
    expect(markup).not.toContain('Ann gives')
    expect(markup).not.toContain('Bob gives')
    expect(markup).not.toContain('Cash: $125')
    expect(markup).not.toContain('Baltic Avenue')
    expect(markup).not.toContain('Chance')
    expect(markup).not.toContain('Cash: $75')
    expect(markup).not.toContain('Boardwalk')
    expect(markup).not.toContain('Community Chest')
  })

  it('skips the private handover gate when the receiving player is computer-controlled', () => {
    const baseGame = pendingTrade()
    const game = { ...baseGame, players: baseGame.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const } : player) }
    const markup = renderPanel(game, false)
    expect(markup).not.toContain('data-trade-private="true"')
    expect(markup).not.toContain('Give the device to')
    expect(markup).toContain('Ann gives')
    expect(markup).toContain('Bob gives')
    expect(markup).toContain('Cash: $125')
    expect(markup).toContain('Cash: $75')
    expect(markup).toContain('The computer is evaluating the offer')
    expect(markup).not.toContain('Accept trade')
    expect(markup).not.toContain('Reject trade')
  })

  it('keeps bot-originated offers private until the human recipient takes the device', () => {
    const baseGame = pendingTrade()
    const game = {
      ...baseGame,
      players: baseGame.players.map((player) => player.id === 0
        ? { ...player, controller: 'computer' as const }
        : player),
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('Trade offer — pass the device')
    expect(markup).toContain('Give the device to <strong>Bob</strong>')
    expect(markup).toContain('data-trade-private="true"')
    expect(markup).not.toContain('Cash: $125')
    expect(markup).not.toContain('Accept trade')
  })

  it('renders both sides only after the recipient handover state is revealed', () => {
    const game = pendingTrade()
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    vi.mocked(useState).mockImplementation(((initial: unknown) => [
      initial === null ? game.trade : initial,
      vi.fn(),
    ]) as unknown as typeof useState)
    try {
      const props = {
        game, spaceName: 'GO', canBuy: false, canPayBail: false, canPayDebt: false, canUseJailCard: false,
        onRoll: vi.fn(), onPayBail: vi.fn(), onPayDebt: vi.fn(), onDeclareBankruptcy: vi.fn(),
        onUseJailCard: vi.fn(), onRollForDoubles: vi.fn(), onBuy: vi.fn(), onPass: vi.fn(),
        onAuctionBid: vi.fn(), onAuctionDropOut: vi.fn(), onEndTurn: vi.fn(),
        onMortgage: vi.fn(), onUnmortgage: vi.fn(), onBuildHouse: vi.fn(), onBuildHotel: vi.fn(),
        onSellBuilding: vi.fn(), onAcceptTrade: vi.fn(), onRejectTrade: vi.fn(), onNewGame: vi.fn(), onRestart: vi.fn(),
      }
      const revealedMarkup = renderToStaticMarkup(React.createElement(GamePanel, props))
      expect(revealedMarkup).toContain('Ann gives')
      expect(revealedMarkup).toContain('Bob gives')
      expect(revealedMarkup).toContain('Cash: $125')
      expect(revealedMarkup).toContain('Baltic Avenue')
      expect(revealedMarkup).toContain('Chance')
      expect(revealedMarkup).toContain('Cash: $75')
      expect(revealedMarkup).toContain('Boardwalk')
      expect(revealedMarkup).toContain('Community Chest')
      expect(revealedMarkup).toContain('Accept trade')
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('provides labelled accept and decline actions for keyboard and assistive technology', () => {
    const game = pendingTrade()
    const onAcceptTrade = vi.fn()
    const onRejectTrade = vi.fn()
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    vi.mocked(useState).mockImplementation(((initial: unknown) => [initial === null ? game.trade : initial, vi.fn()]) as unknown as typeof useState)
    try {
      const tree = GamePanel({
      game, spaceName: 'GO', canBuy: false, canPayBail: false, canPayDebt: false, canUseJailCard: false,
      onRoll: vi.fn(), onPayBail: vi.fn(), onPayDebt: vi.fn(), onDeclareBankruptcy: vi.fn(),
      onUseJailCard: vi.fn(), onRollForDoubles: vi.fn(), onBuy: vi.fn(), onPass: vi.fn(),
      onAuctionBid: vi.fn(), onAuctionDropOut: vi.fn(), onEndTurn: vi.fn(),
      onMortgage: vi.fn(), onUnmortgage: vi.fn(), onBuildHouse: vi.fn(), onBuildHotel: vi.fn(),
        onSellBuilding: vi.fn(), onAcceptTrade, onRejectTrade, onNewGame: vi.fn(), onRestart: vi.fn(),
      })
    const dialog = findElement(tree, (element) => element.type === 'section' && element.props.role === 'dialog')
    expect(dialog?.props['aria-modal']).toBe('true')
    const accept = findElement(tree, (element) => element.type === 'button' && element.props.children === 'Accept trade')
    const decline = findElement(tree, (element) => element.type === 'button' && element.props.children === 'Reject trade')
    expect(accept).toBeDefined()
    expect(decline).toBeDefined()
    accept?.props.onClick()
    decline?.props.onClick()
      expect(onAcceptTrade).toHaveBeenCalledOnce()
      expect(onRejectTrade).toHaveBeenCalledOnce()
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('offers trade creation during debt and identifies the debtor assets', () => {
    const markup = renderPanel(pendingTrade('debt'), false)
    expect(markup).toContain('Propose trade')
    expect(markup).toContain('Choose a player')
    expect(markup).toContain('Cash (available: $1,500)')
    expect(markup).toContain('Baltic Avenue')
    expect(markup).not.toContain('Boardwalk</label>')
  })

  it('renders an accessible, responsive offer form with both asset directions', () => {
    const markup = renderPanel(createGame(['Ann', 'Bob']), false)
    expect(markup).toContain('aria-labelledby="trade-create-heading"')
    expect(markup).toContain('for="trade-recipient"')
    expect(markup).toContain('for="trade-offer-cash"')
    expect(markup).toContain('for="trade-request-cash"')
    expect(markup).toContain('You give')
    expect(markup).toContain('You receive')
    expect(markup).toContain('Review and send offer')
  })
})


describe('edition-aware currency in GamePanel controls and panels', () => {
  it.each([
    { editionId: 'usa', cash: '$1,234', price: '$60', mortgage: '$30', house: '$50' },
    { editionId: 'europe', cash: '1.234 €', price: '60 €', mortgage: '30 €', house: '50 €' },
    { editionId: 'poland', cash: '1 234 zł', price: '60 zł', mortgage: '30 zł', house: '50 zł' },
  ])('formats player balances and property action amounts for the $editionId edition without duplicate symbols', ({
    editionId, cash, price, mortgage, house,
  }) => {
    const base = createGame(['Ann', 'Bob'], { editionId })
    const game: GameState = {
      ...base,
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 1234 } : player),
      owners: { 1: 0, 3: 0 },
    }

    const markup = renderPanel(game, false)

    expect(markup).toContain(`<strong>Ann</strong> — ${cash}`)
    expect(markup).toContain(`<dt>Purchase price:</dt><dd>${price}</dd>`)
    expect(markup).toContain(`<dt>Mortgage value:</dt><dd>${mortgage}</dd>`)
    expect(markup).toContain(`Build house — ${house}`)
    expect(markup).not.toContain(`${cash.replace(/[0-9., ]/g, '')}${cash}`)
  })
})


describe('mobile action bar phase coverage', () => {
  it.each([
    ['roll', 'Roll dice'],
    ['jail', ''],
    ['decision', ''],
    ['endTurn', 'End turn'],
    ['auction', 'Raise offer'],
    ['debt', 'Settle debt'],
    ['trade', ''],
    ['gameOver', ''],
  ] as const)('renders the primary mobile action for the %s phase', (phase, expectedAction) => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      phase,
      debt: phase === 'debt' ? { debtorId: 0, creditorId: 1, amount: 100 } : null,
      auction: phase === 'auction' ? {
        propertyIndex: 1,
        participants: [{ playerId: 0, status: 'active' }, { playerId: 1, status: 'active' }],
        turnOrder: [0, 1], currentBidderId: 1, currentBid: 0, highestBidderId: null,
      } : null,
      trade: phase === 'trade' ? {
        proposerId: 0, recipientId: 1,
        offer: { cash: 0, properties: [], jailFreeCards: [] },
        request: { cash: 0, properties: [], jailFreeCards: [] },
        resumePhase: 'roll',
      } : null,
    }
    const markup = renderPanel(game, false)
    const actionBar = markup.slice(markup.indexOf('class="mobile-action-bar"'), markup.indexOf('<div class="panel__actions"'))
    expect(actionBar).toContain('role="region"')
    if (expectedAction) {
      expect(actionBar).toContain(expectedAction)
    } else {
      expect(actionBar).not.toContain('<button')
    }
  })
})

describe('computer player presentation', () => {
  it.each([
    ['en', 'Computer', 'Normal'],
    ['pl', 'Komputer', 'Normalny'],
    ['es', 'Ordenador', 'Normal'],
  ] as const)('labels computer players and their difficulty in the Players panel in %s', (language, label, difficulty) => {
    const baseGame = createGame(['Human', 'Bot'])
    const game = { ...baseGame, players: baseGame.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const, difficulty: 'normal' as const } : player) }
    const markup = renderPanel(game, false, false, language)
    expect(markup).toContain(label)
    expect(markup).toContain('🤖')
    expect(markup).toContain('aria-label=')
    expect(markup).toContain('Bot')
    expect(markup).toContain(difficulty)
  })

  it.each([
    ['en', 'Easy', 'Normal', 'Hard'],
    ['pl', 'Łatwy', 'Normalny', 'Trudny'],
    ['es', 'Fácil', 'Normal', 'Difícil'],
  ] as const)('shows every computer difficulty in the Players panel in %s', (language, easy, normal, hard) => {
    for (const [difficulty, label] of [['easy', easy], ['normal', normal], ['hard', hard]] as const) {
      const baseGame = createGame(['Human', 'Bot'])
      const game = {
        ...baseGame,
        players: baseGame.players.map((player) => player.id === 1
          ? { ...player, controller: 'computer' as const, difficulty }
          : player),
      }
      expect(renderPanel(game, false, false, language)).toContain(label)
    }
  })

  it.each(['usa', 'europe', 'poland'] as const)('shows computer status in the Players panel on the %s edition', (editionId) => {
    for (const [language, label] of [['en', 'Computer'], ['pl', 'Komputer'], ['es', 'Ordenador']] as const) {
      const baseGame = createGame(['Human', 'Bot'], { editionId })
      const game = { ...baseGame, players: baseGame.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const } : player) }
      const markup = renderPanel(game, false, false, language)
      expect(markup).toContain('🤖')
      expect(markup).toContain(label)
      expect(markup).toContain('Bot')
    }
  })
})


describe('Stage 41 navigation state and panel content', () => {
  it('marks the correct active player after a turn change without hiding secondary panels', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      current: 1,
      phase: 'roll',
      owners: { 1: 0, 3: 1 },
    }
    const tree = GamePanel({
      game, spaceName: 'Mediterranean Avenue', canBuy: false,
      canPayBail: false, canPayDebt: false, canUseJailCard: false,
      onRoll: vi.fn(), onPayBail: vi.fn(), onPayDebt: vi.fn(), onDeclareBankruptcy: vi.fn(),
      onUseJailCard: vi.fn(), onRollForDoubles: vi.fn(), onBuy: vi.fn(), onPass: vi.fn(),
      onAuctionBid: vi.fn(), onAuctionDropOut: vi.fn(), onEndTurn: vi.fn(),
      onMortgage: vi.fn(), onUnmortgage: vi.fn(), onBuildHouse: vi.fn(), onBuildHotel: vi.fn(),
      onSellBuilding: vi.fn(), onNewGame: vi.fn(), onRestart: vi.fn(),
    })
    const players = findElement(tree, (element) => element.props.id === 'mobile-players-panel')
    const properties = findElement(tree, (element) => element.props.id === 'mobile-properties-panel')
    const log = findElement(tree, (element) => element.props.id === 'mobile-log-panel')
    const activePlayer = findElement(players, (element) =>
      element.type === 'li' && element.props['aria-current'] === 'true',
    )
    expect(activePlayer).toBeDefined()
    expect(activePlayer?.props.children).toEqual(expect.anything())
    expect(findElement(activePlayer, (element) => element.type === 'strong')?.props.children).toBe('Bob')
    expect(findElement(properties, (element) => element.type === 'strong' && element.props.children === 'Mediterranean Avenue')).toBeUndefined()
    expect(findElement(properties, (element) => element.type === 'strong' && element.props.children === 'Baltic Avenue')).toBeDefined()
    expect(log).toBeDefined()
  })

  it('keeps the existing player list, owned-property summary and event history available through navigation', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      owners: { 1: 0 },
      events: [
        ...(base.events ?? []),
        { id: 2, turn: 1, actorId: 0, type: 'propertyPurchased', propertyIndex: 1, price: 60 },
      ],
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('id="mobile-players-panel"')
    expect(markup).toContain('Ann')
    expect(markup).toContain('Mediterranean Avenue')
    expect(markup).toContain('id="mobile-properties-panel"')
    expect(markup).toContain('id="mobile-log-panel"')
    expect(markup).toContain('Ann bought Mediterranean Avenue for $60')
  })
})


describe('Stage 41 mandatory contextual decisions', () => {
  it('presents property purchase and pass as a focused mandatory dialog', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      phase: 'decision',
      players: base.players.map((player) => player.id === 0 ? { ...player, position: 5 } : player),
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('data-game-sheet="purchase"')
    expect(markup).toContain('role="dialog"')
    expect(markup).toContain('aria-modal="true"')
    expect(markup).toContain('Reading Railroad')
    expect(markup).toContain('Buy property')
    expect(markup).toContain('Pass')
    expect(markup).not.toContain('class="panel__message"')
  })

  it('presents jail choices as a mandatory dialog and removes duplicate inline actions', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      phase: 'jail',
      players: base.players.map((player) => player.id === 0 ? { ...player, inJail: true } : player),
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('data-game-sheet="jail"')
    expect(markup).toContain('role="dialog"')
    expect(markup).toContain('aria-modal="true"')
    expect(markup).toContain('Pay bail')
    expect(markup).toContain('Roll for doubles')
    expect(markup.match(/Pay bail/g)?.length).toBe(1)
  })

  it('presents final standings and New game inside a focused game-over dialog', () => {
    const game: GameState = { ...createGame(['Ann', 'Bob']), phase: 'gameOver', winnerId: 0 }
    const markup = renderPanel(game, false)
    expect(markup).toContain('class="panel__game-over contextual-decision mobile-game-sheet"')
    expect(markup).toContain('role="dialog"')
    expect(markup).toContain('aria-modal="true"')
    expect(markup).toContain('Final standings')
    expect(markup).toContain('New game')
  })

  it('keeps auction, debt and trade as modal decisions with dialog semantics', () => {
    const base = createGame(['Ann', 'Bob'])
    const auction: GameState = {
      ...base,
      phase: 'auction',
      auction: {
        propertyIndex: 1,
        participants: [{ playerId: 0, status: 'active' }, { playerId: 1, status: 'active' }],
        turnOrder: [0, 1],
        currentBidderId: 0,
        currentBid: 0,
        highestBidderId: null,
      },
    }
    expect(renderPanel(auction, false)).toContain('data-game-sheet="auction"')
    expect(renderPanel(auction, false)).toContain('aria-modal="true"')

    const debt: GameState = {
      ...base,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 100 },
    }
    expect(renderPanel(debt, false)).toContain('data-game-sheet="debt"')
    expect(renderPanel(debt, false)).toContain('aria-modal="true"')

    const trade: GameState = {
      ...base,
      phase: 'trade',
      trade: {
        proposerId: 0, recipientId: 1,
        offer: { cash: 0, properties: [], jailFreeCards: [] },
        request: { cash: 0, properties: [], jailFreeCards: [] },
        resumePhase: 'roll',
      },
    }
    expect(renderPanel(trade, false)).toContain('data-game-sheet="trade-confirmation"')
    expect(renderPanel(trade, false)).toContain('aria-modal="true"')
    expect(renderPanel(trade, false)).toContain('data-trade-private="true"')
  })
})


  it('does not open human decision dialogs for computer-controlled turns', () => {
    const base = createGame(['Ann', 'Bot'])
    const computer = {
      ...base,
      current: 1,
      players: base.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const } : player),
    }
    expect(renderPanel({ ...computer, phase: 'decision' }, false)).not.toContain('data-game-sheet="purchase"')
    expect(renderPanel({ ...computer, phase: 'jail' }, false)).not.toContain('data-game-sheet="jail"')
  })


describe('Stage 41 localized navigation semantics', () => {
  it.each([
    ['en', 'Game panel navigation', 'Game'],
    ['pl', 'Nawigacja panelu gry', 'Gra'],
    ['es', 'Navegación del panel de juego', 'Juego'],
  ] as const)('renders translated tab names and accessible relationships in %s', (language, navigationLabel, gameLabel) => {
    const dictionary = getDictionary(language)
    const markup = renderPanel(createGame(['Ann', 'Bob']), false, false, language)

    expect(markup).toContain(`aria-label="${navigationLabel}"`)
    expect(markup).toContain(`>${gameLabel}</button>`)
    expect(markup).toContain(`>${dictionary.common.players}</button>`)
    expect(markup).toContain(`>${dictionary.common.properties}</button>`)
    expect(markup).toContain(`>${dictionary.log.title}</button>`)
    expect(markup).toContain('aria-controls="mobile-game-panel"')
    expect(markup).toContain('aria-controls="mobile-players-panel"')
    expect(markup).toContain('aria-controls="mobile-properties-panel"')
    expect(markup).toContain('aria-controls="mobile-log-panel"')
  })
})
 + cost + '</dd>')
    expect(markup).toContain('Unmortgage — $' + cost)
    expect(markup).toContain('disabled=""')
  })

  it('enables unmortgaging when the player has exactly the required cash', () => {
    const base = createGame(['Ann', 'Bob'])
    const index = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const cost = unmortgageCost(SPACES[index] as Extract<typeof SPACES[number], { price: number }>)
    const game: GameState = {
      ...base,
      owners: { [index]: 0 },
      mortgaged: [index],
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: cost } : player),
    }
    const markup = renderPanel(game, false)
    const label = 'Unmortgage — $' + cost
    const labelIndex = markup.indexOf(label)
    const buttonStart = markup.lastIndexOf('<button', labelIndex)
    const buttonEnd = markup.indexOf('</button>', labelIndex) + '</button>'.length
    const buttonMarkup = markup.slice(buttonStart, buttonEnd)

    expect(buttonMarkup).toContain(label)
    expect(buttonMarkup).not.toContain('disabled')
  })
  it('calls the unmortgage action for the selected mortgaged property', () => {
    const base = createGame(['Ann', 'Bob'])
    const index = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const game: GameState = {
      ...base,
      owners: { [index]: 0 },
      mortgaged: [index],
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 100 } : player),
    }
    const onUnmortgage = vi.fn()
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    vi.mocked(useState).mockImplementation(((initial: unknown) => [initial, vi.fn()]) as unknown as typeof useState)
    try {
      const tree = GamePanel({
        game,
        spaceName: 'GO',
        canBuy: false,
        canPayBail: false,
        canPayDebt: false,
        canUseJailCard: false,
        onRoll: vi.fn(),
        onPayBail: vi.fn(),
        onPayDebt: vi.fn(),
        onDeclareBankruptcy: vi.fn(),
        onUseJailCard: vi.fn(),
        onRollForDoubles: vi.fn(),
        onBuy: vi.fn(),
        onPass: vi.fn(),
        onAuctionBid: vi.fn(),
        onAuctionDropOut: vi.fn(),
        onEndTurn: vi.fn(),
        onMortgage: vi.fn(),
        onUnmortgage,
        onBuildHouse: vi.fn(),
      onBuildHotel: vi.fn(),
      onSellBuilding: vi.fn(),
        onNewGame: vi.fn(),
        onRestart: vi.fn(),
      })
      const button = findElement(tree, (element) =>
        element.type === 'button' &&
        renderToStaticMarkup(element).includes('Unmortgage —'),
      )
      expect(button).toBeDefined()
      expect(button?.props.disabled).toBe(false)
      button?.props.onClick?.()
      expect(onUnmortgage).toHaveBeenCalledWith(index)
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('explains the immediate interest when mortgaged property is transferred', () => {
    const base = createGame(['Ann', 'Bob', 'Cara'])
    const index = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const game: GameState = {
      ...base,
      phase: 'endTurn',
      owners: { [index]: 0 },
      mortgaged: [index],
      bankruptcySummary: {
        debtorName: 'Bob',
        creditorName: 'Ann',
        cash: 0,
        properties: ['Baltic Avenue'],
        buildingProceeds: 0,
        jailFreeCards: [],
      },
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('immediately charged $3 in 10% mortgage interest')
    expect(markup).toContain('remain mortgaged')
  })
})


describe('Debt building sale controls', () => {
  it('enables selling an eligible building while the debtor resolves an obligation', () => {
    const base = createGame(['Ann', 'Bob'])
    const baltic = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const oriental = SPACES.findIndex((space) => space.name === 'Mediterranean Avenue')
    const game: GameState = {
      ...base,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 100 },
      owners: { [baltic]: 0, [oriental]: 0 },
      buildings: { [baltic]: 1 },
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 0 } : player),
    }
    const markup = renderPanel(game, false)
    const saleLabelIndex = markup.indexOf('Sell building — $25')
    const saleButtonStart = markup.lastIndexOf('<button', saleLabelIndex)
    const saleButtonEnd = markup.indexOf('</button>', saleLabelIndex) + '</button>'.length
    const saleButton = markup.slice(saleButtonStart, saleButtonEnd)
    expect(saleButton).toBeDefined()
    expect(saleButton).not.toContain("disabled")
    expect(markup).toContain('Mortgage</button>')
    expect(markup).toContain('Settle debt — $100')
  })
})

describe('Debt building sale actions', () => {
  it('shows an enabled sale action for the debtor during another player’s turn', () => {
    const base = createGame(['Ann', 'Bob'])
    const baltic = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const mediterranean = SPACES.findIndex((space) => space.name === 'Mediterranean Avenue')
    const game: GameState = {
      ...base,
      current: 1,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 100 },
      owners: { [baltic]: 0, [mediterranean]: 0 },
      buildings: { [baltic]: 1 },
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 0 } : player),
    }
    const markup = renderPanel(game, false)
    const label = 'Sell building — $25'
    const labelIndex = markup.indexOf(label)
    expect(labelIndex).toBeGreaterThanOrEqual(0)
    const buttonStart = markup.lastIndexOf('<button', labelIndex)
    const buttonEnd = markup.indexOf('</button>', labelIndex)
    expect(markup.slice(buttonStart, buttonEnd)).not.toContain('disabled')
  })
})


describe('Visible dice results', () => {
  it('shows both individual dice and their total after a normal roll', () => {
    const game = { ...createGame(['Ann', 'Bob']), dice: [2, 5] as const }
    const markup = renderPanel(game, false)
    expect(markup).toContain('aria-label="Dice rolled: 2 and 5, total 7"')
    expect(markup).toContain('aria-hidden="true">5')
    expect(markup).toContain('= 7')
  })

  it('shows both dice for a failed Jail attempt', () => {
    const game = {
      ...createGame(['Ann', 'Bob']),
      phase: 'jail' as const,
      dice: [1, 4] as const,
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('aria-label="Dice rolled: 1 and 4, total 5"')
    expect(markup).toContain('aria-hidden="true">4')
    expect(markup).toContain('= 5')
  })
})

describe('GamePanel property auction', () => {
  const auctionGame = (currentBidderId: number | null = 0, currentBid = 0): GameState => {
    const base = createGame(['Ann', 'Bob', 'Cara'])
    return {
      ...base,
      phase: 'auction',
      auction: {
        propertyIndex: SPACES.findIndex((space) => space.name === 'Baltic Avenue'),
        participants: [
          { playerId: 0, status: 'active' },
          { playerId: 1, status: 'active' },
          { playerId: 2, status: 'dropped' },
        ],
        turnOrder: [0, 1, 2],
        currentBidderId,
        currentBid,
        highestBidderId: currentBid > 0 ? 1 : null,
      },
      players: base.players.map((player) => player.id === 1
        ? { ...player, cash: 1200 }
        : player.id === 2 ? { ...player, cash: 900 } : player),
    }
  }

  it('presents the property, offer, leader, next bidder, cash and participant statuses', () => {
    const markup = renderPanel(auctionGame(0, 75), false)

    expect(markup).toContain('Property auction')
    expect(markup).toContain('Baltic Avenue')
    expect(markup).toContain('Current offer</dt><dd>$75')
    expect(markup).toContain('Leading bidder</dt><dd>Bob')
    expect(markup).toContain('Current participant</dt><dd>Ann')
    expect(markup).toContain('Available cash</dt><dd>$1,500')
    expect(markup).toContain('Withdrawn')
    expect(markup).toContain('Pass the device to Ann')
  })


  it('identifies a bankruptcy auction, mortgage interest, remaining queue and next participant', () => {
    const base = auctionGame(0, 75)
    const propertyIndex = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const game: GameState = {
      ...base,
      bankAuctionQueue: { propertyIndices: [SPACES.findIndex((space) => space.name === 'Park Place')], resumePhase: 'roll' },
      mortgaged: [propertyIndex],
    }

    const markup = renderPanel(game, false, true)

    expect(markup).toContain('Bankruptcy property auction')
    expect(markup).toContain('Bank auction — more properties will be auctioned after this one (1 remaining)')
    expect(markup).toContain('Mortgage retained on transfer. Winner must immediately pay $3 interest to the bank.')
    expect(markup).toContain('Current participant</dt><dd>Ann')
    expect(markup).toContain('Next participant</dt><dd>Bob')
    expect(markup).toContain('data-auction-kind="bankruptcy"')
  })

  it('shows the final bank auction in the queue without claiming more properties remain', () => {
    const game: GameState = {
      ...auctionGame(0, 0),
      bankAuctionQueue: { propertyIndices: [], resumePhase: 'endTurn' },
    }

    const markup = renderPanel(game, false, true)

    expect(markup).toContain('Bankruptcy property auction')
    expect(markup).toContain('Bank auction — final property in this queue')
    expect(markup).not.toContain('remaining)')
  })

  it('provides labelled, mobile-friendly numeric bidding controls and disables invalid offers', () => {
    const markup = renderPanel(auctionGame(0, 100), false)

    expect(markup).toContain('for="auction-bid"')
    expect(markup).toContain('inputMode="numeric"')
    expect(markup).toContain('min="101"')
    expect(markup).toContain('max="1500"')
    expect(markup).toContain('disabled="">Raise offer</button>')
    expect(markup).toContain('Drop out')
  })

  it('blocks invalid submissions and sends a valid bid for the acting participant', () => {
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    const values: unknown[] = []
    let stateIndex = 0
    vi.mocked(useState).mockImplementation(((initial: unknown) => {
      const index = stateIndex++
      values[index] ??= initial
      return [
        values[index],
        (next: unknown) => { values[index] = typeof next === 'function' ? next(values[index]) : next },
      ]
    }) as unknown as typeof useState)

    const onAuctionBid = vi.fn()
    const onAuctionDropOut = vi.fn()
    const render = () => {
      stateIndex = 0
      return GamePanel({
        game: auctionGame(1, 75),
        spaceName: 'Baltic Avenue',
        canBuy: false,
        canPayBail: false,
        canPayDebt: false,
        canUseJailCard: false,
        onRoll: vi.fn(),
        onPayBail: vi.fn(),
        onPayDebt: vi.fn(),
        onDeclareBankruptcy: vi.fn(),
        onUseJailCard: vi.fn(),
        onRollForDoubles: vi.fn(),
        onBuy: vi.fn(),
        onPass: vi.fn(),
        onAuctionBid,
        onAuctionDropOut,
        onEndTurn: vi.fn(),
        onMortgage: vi.fn(),
        onUnmortgage: vi.fn(),
        onBuildHouse: vi.fn(),
        onBuildHotel: vi.fn(),
        onSellBuilding: vi.fn(),
        onNewGame: vi.fn(),
        onRestart: vi.fn(),
      })
    }

    try {
      const tree = render()
      const bidInput = findElement(tree, (element) => element.type === 'input' && element.props.id === 'auction-bid')
      const form = findElement(tree, (element) => element.type === 'form')
      expect(bidInput).toBeDefined()
      expect(form).toBeDefined()

      bidInput?.props.onChange?.({ target: { value: '75' } } as never)
      findElement(render(), (element) => element.type === 'form')?.props.onSubmit?.({ preventDefault: vi.fn() } as never)
      expect(onAuctionBid).not.toHaveBeenCalled()

      findElement(render(), (element) => element.type === 'input' && element.props.id === 'auction-bid')
        ?.props.onChange?.({ target: { value: '1201' } } as never)
      findElement(render(), (element) => element.type === 'form')?.props.onSubmit?.({ preventDefault: vi.fn() } as never)
      expect(onAuctionBid).not.toHaveBeenCalled()

      findElement(render(), (element) => element.type === 'input' && element.props.id === 'auction-bid')
        ?.props.onChange?.({ target: { value: '120' } } as never)
      findElement(render(), (element) => element.type === 'form')?.props.onSubmit?.({ preventDefault: vi.fn() } as never)
      expect(onAuctionBid).toHaveBeenCalledWith(1, 120)
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('routes drop-out to the current bidder and changes the displayed participant when state advances', () => {
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    vi.mocked(useState).mockImplementation(((initial: unknown) => [initial, vi.fn()]) as unknown as typeof useState)
    const onAuctionBid = vi.fn()
    const onAuctionDropOut = vi.fn()
    const game = auctionGame(1, 75)
    try {
      const tree = GamePanel({
      game,
      spaceName: 'Baltic Avenue',
      canBuy: false,
      canPayBail: false,
      canPayDebt: false,
      canUseJailCard: false,
      onRoll: vi.fn(),
      onPayBail: vi.fn(),
      onPayDebt: vi.fn(),
      onDeclareBankruptcy: vi.fn(),
      onUseJailCard: vi.fn(),
      onRollForDoubles: vi.fn(),
      onBuy: vi.fn(),
      onPass: vi.fn(),
      onAuctionBid,
      onAuctionDropOut,
      onEndTurn: vi.fn(),
      onMortgage: vi.fn(),
      onUnmortgage: vi.fn(),
      onBuildHouse: vi.fn(),
      onBuildHotel: vi.fn(),
      onSellBuilding: vi.fn(),
      onNewGame: vi.fn(),
      onRestart: vi.fn(),
    })
    const dropButton = findElement(tree, (element) =>
      element.type === 'button' && element.props.children === 'Drop out',
    )

      dropButton?.props.onClick?.()
      expect(onAuctionDropOut).toHaveBeenCalledWith(1)
      expect(renderPanel(auctionGame(0, 75), false)).toContain('Current participant</dt><dd>Ann')
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('announces when no bidder action remains instead of showing active controls', () => {
    const markup = renderPanel(auctionGame(null, 50), false)

    expect(markup).toContain('The auction has no remaining bidder actions.')
    expect(markup).not.toContain('Raise offer')
    expect(markup).not.toContain('Drop out')
  })
})


describe('mobile gameplay sheets', () => {
  it('exposes auction and debt as labelled modal workflows with their primary actions', () => {
    const base = createGame(['Ann', 'Bob'])
    const auction: GameState = {
      ...base,
      phase: 'auction',
      auction: {
        propertyIndex: SPACES.findIndex((space) => space.name === 'Baltic Avenue'),
        participants: [{ playerId: 0, status: 'active' }, { playerId: 1, status: 'active' }],
        turnOrder: [0, 1], currentBidderId: 0, currentBid: 0, highestBidderId: null,
      },
    }
    const auctionMarkup = renderPanel(auction, false)
    expect(auctionMarkup).toContain('data-game-sheet="auction"')
    expect(auctionMarkup).toContain('role="dialog" aria-modal="true"')
    expect(auctionMarkup).toContain('tabindex="-1" data-game-sheet="auction"')
    expect(auctionMarkup).toContain('Raise offer')

    const debt: GameState = {
      ...base,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 100 },
    }
    const debtMarkup = renderPanel(debt, false)
    expect(debtMarkup).toContain('data-game-sheet="debt"')
    expect(debtMarkup).toContain('role="dialog" aria-modal="true"')
    expect(debtMarkup).toContain('tabindex="-1" data-game-sheet="debt"')
    expect(debtMarkup).toContain('Settle debt — $100')
    expect(debtMarkup).toContain('Declare bankruptcy')
  })

  it('keeps the trade form available on desktop and provides an explicit mobile sheet trigger', () => {
    const markup = renderPanel(createGame(['Ann', 'Bob']), false)
    expect(markup).toContain('class="panel__trade-launch"')
    expect(markup).toContain('data-game-sheet="trade-create"')
    expect(markup).toContain('data-sheet-open="false"')
    expect(markup).toContain('Review and send offer')
  })

  it('shows a private handover gate before exposing trade details or actions', () => {
    const game = {
      ...createGame(['Ann', 'Bob']),
      phase: 'trade' as const,
      trade: {
        proposerId: 0, recipientId: 1,
        offer: { cash: 125, properties: [], jailFreeCards: [] },
        request: { cash: 75, properties: [], jailFreeCards: [] },
        resumePhase: 'roll' as const,
      },
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('data-game-sheet="trade-confirmation"')
    expect(markup).toContain('role="dialog" aria-modal="true"')
    expect(markup).toContain('tabindex="-1" data-game-sheet="trade-confirmation"')
    expect(markup).toContain('data-dialog-initial-focus')
    expect(markup).toContain('data-trade-private="true"')
    expect(markup).toContain('Bob — Continue')
    expect(markup).not.toContain('Cash: $125')
    expect(markup).not.toContain('Cash: $75')
    expect(markup).not.toContain('Accept trade')
    expect(markup).not.toContain('Reject trade')
  })
})

describe('player trade interface', () => {
  const baltic = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
  const boardwalk = SPACES.findIndex((space) => space.name === 'Boardwalk')

  function pendingTrade(phase: 'trade' | 'debt' = 'trade'): GameState {
    const base = createGame(['Ann', 'Bob'])
    return {
      ...base,
      phase,
      trade: phase === 'trade' ? {
        proposerId: 0,
        recipientId: 1,
        offer: { cash: 125, properties: [baltic], jailFreeCards: ['chance'] },
        request: { cash: 75, properties: [boardwalk], jailFreeCards: ['communityChest'] },
        resumePhase: 'roll',
      } : null,
      owners: { [baltic]: 0, [boardwalk]: 1 },
      players: base.players.map((player) => player.id === 0
        ? { ...player, jailFreeCards: ['chance'] as const }
        : { ...player, jailFreeCards: ['communityChest'] as const }),
      debt: phase === 'debt' ? { debtorId: 0, creditorId: 1, amount: 200 } : null,
    }
  }

  it('keeps a pending human trade proposal out of the persistent log until handover', () => {
    const base = pendingTrade()
    const proposal = {
      id: 2,
      turn: 1,
      actorId: 0,
      type: 'trade',
      action: 'proposed',
      proposerId: 0,
      recipientId: 1,
      offer: { cash: 125, properties: [baltic], jailFreeCards: ['chance'] },
      request: { cash: 75, properties: [boardwalk], jailFreeCards: ['communityChest'] },
    } as unknown as NonNullable<GameState['events']>[number]
    const markup = renderPanel({ ...base, events: [...(base.events ?? []), proposal] }, false)
    expect(markup).toContain('Game log')
    expect(markup).not.toContain('proposed')
    expect(markup).not.toContain('Cash: $125')
    expect(markup).not.toContain('Cash: $75')
    expect(markup).not.toContain('Baltic Avenue')
    expect(markup).not.toContain('Boardwalk')
  })

  it('keeps offer values, properties and cards out of the DOM until the recipient takes control', () => {
    const markup = renderPanel(pendingTrade(), false)
    expect(markup).toContain('Trade offer — pass the device')
    expect(markup).toContain('Give the device to <strong>Bob</strong>')
    expect(markup).toContain('data-trade-private="true"')
    expect(markup).not.toContain('Ann gives')
    expect(markup).not.toContain('Bob gives')
    expect(markup).not.toContain('Cash: $125')
    expect(markup).not.toContain('Baltic Avenue')
    expect(markup).not.toContain('Chance')
    expect(markup).not.toContain('Cash: $75')
    expect(markup).not.toContain('Boardwalk')
    expect(markup).not.toContain('Community Chest')
  })

  it('skips the private handover gate when the receiving player is computer-controlled', () => {
    const baseGame = pendingTrade()
    const game = { ...baseGame, players: baseGame.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const } : player) }
    const markup = renderPanel(game, false)
    expect(markup).not.toContain('data-trade-private="true"')
    expect(markup).not.toContain('Give the device to')
    expect(markup).toContain('Ann gives')
    expect(markup).toContain('Bob gives')
    expect(markup).toContain('Cash: $125')
    expect(markup).toContain('Cash: $75')
    expect(markup).toContain('The computer is evaluating the offer')
    expect(markup).not.toContain('Accept trade')
    expect(markup).not.toContain('Reject trade')
  })

  it('keeps bot-originated offers private until the human recipient takes the device', () => {
    const baseGame = pendingTrade()
    const game = {
      ...baseGame,
      players: baseGame.players.map((player) => player.id === 0
        ? { ...player, controller: 'computer' as const }
        : player),
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('Trade offer — pass the device')
    expect(markup).toContain('Give the device to <strong>Bob</strong>')
    expect(markup).toContain('data-trade-private="true"')
    expect(markup).not.toContain('Cash: $125')
    expect(markup).not.toContain('Accept trade')
  })

  it('renders both sides only after the recipient handover state is revealed', () => {
    const game = pendingTrade()
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    vi.mocked(useState).mockImplementation(((initial: unknown) => [
      initial === null ? game.trade : initial,
      vi.fn(),
    ]) as unknown as typeof useState)
    try {
      const props = {
        game, spaceName: 'GO', canBuy: false, canPayBail: false, canPayDebt: false, canUseJailCard: false,
        onRoll: vi.fn(), onPayBail: vi.fn(), onPayDebt: vi.fn(), onDeclareBankruptcy: vi.fn(),
        onUseJailCard: vi.fn(), onRollForDoubles: vi.fn(), onBuy: vi.fn(), onPass: vi.fn(),
        onAuctionBid: vi.fn(), onAuctionDropOut: vi.fn(), onEndTurn: vi.fn(),
        onMortgage: vi.fn(), onUnmortgage: vi.fn(), onBuildHouse: vi.fn(), onBuildHotel: vi.fn(),
        onSellBuilding: vi.fn(), onAcceptTrade: vi.fn(), onRejectTrade: vi.fn(), onNewGame: vi.fn(), onRestart: vi.fn(),
      }
      const revealedMarkup = renderToStaticMarkup(React.createElement(GamePanel, props))
      expect(revealedMarkup).toContain('Ann gives')
      expect(revealedMarkup).toContain('Bob gives')
      expect(revealedMarkup).toContain('Cash: $125')
      expect(revealedMarkup).toContain('Baltic Avenue')
      expect(revealedMarkup).toContain('Chance')
      expect(revealedMarkup).toContain('Cash: $75')
      expect(revealedMarkup).toContain('Boardwalk')
      expect(revealedMarkup).toContain('Community Chest')
      expect(revealedMarkup).toContain('Accept trade')
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('provides labelled accept and decline actions for keyboard and assistive technology', () => {
    const game = pendingTrade()
    const onAcceptTrade = vi.fn()
    const onRejectTrade = vi.fn()
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    vi.mocked(useState).mockImplementation(((initial: unknown) => [initial === null ? game.trade : initial, vi.fn()]) as unknown as typeof useState)
    try {
      const tree = GamePanel({
      game, spaceName: 'GO', canBuy: false, canPayBail: false, canPayDebt: false, canUseJailCard: false,
      onRoll: vi.fn(), onPayBail: vi.fn(), onPayDebt: vi.fn(), onDeclareBankruptcy: vi.fn(),
      onUseJailCard: vi.fn(), onRollForDoubles: vi.fn(), onBuy: vi.fn(), onPass: vi.fn(),
      onAuctionBid: vi.fn(), onAuctionDropOut: vi.fn(), onEndTurn: vi.fn(),
      onMortgage: vi.fn(), onUnmortgage: vi.fn(), onBuildHouse: vi.fn(), onBuildHotel: vi.fn(),
        onSellBuilding: vi.fn(), onAcceptTrade, onRejectTrade, onNewGame: vi.fn(), onRestart: vi.fn(),
      })
    const dialog = findElement(tree, (element) => element.type === 'section' && element.props.role === 'dialog')
    expect(dialog?.props['aria-modal']).toBe('true')
    const accept = findElement(tree, (element) => element.type === 'button' && element.props.children === 'Accept trade')
    const decline = findElement(tree, (element) => element.type === 'button' && element.props.children === 'Reject trade')
    expect(accept).toBeDefined()
    expect(decline).toBeDefined()
    accept?.props.onClick()
    decline?.props.onClick()
      expect(onAcceptTrade).toHaveBeenCalledOnce()
      expect(onRejectTrade).toHaveBeenCalledOnce()
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('offers trade creation during debt and identifies the debtor assets', () => {
    const markup = renderPanel(pendingTrade('debt'), false)
    expect(markup).toContain('Propose trade')
    expect(markup).toContain('Choose a player')
    expect(markup).toContain('Cash (available: $1,500)')
    expect(markup).toContain('Baltic Avenue')
    expect(markup).not.toContain('Boardwalk</label>')
  })

  it('renders an accessible, responsive offer form with both asset directions', () => {
    const markup = renderPanel(createGame(['Ann', 'Bob']), false)
    expect(markup).toContain('aria-labelledby="trade-create-heading"')
    expect(markup).toContain('for="trade-recipient"')
    expect(markup).toContain('for="trade-offer-cash"')
    expect(markup).toContain('for="trade-request-cash"')
    expect(markup).toContain('You give')
    expect(markup).toContain('You receive')
    expect(markup).toContain('Review and send offer')
  })
})


describe('edition-aware currency in GamePanel controls and panels', () => {
  it.each([
    { editionId: 'usa', cash: '$1,234', price: '$60', mortgage: '$30', house: '$50' },
    { editionId: 'europe', cash: '1.234 €', price: '60 €', mortgage: '30 €', house: '50 €' },
    { editionId: 'poland', cash: '1 234 zł', price: '60 zł', mortgage: '30 zł', house: '50 zł' },
  ])('formats player balances and property action amounts for the $editionId edition without duplicate symbols', ({
    editionId, cash, price, mortgage, house,
  }) => {
    const base = createGame(['Ann', 'Bob'], { editionId })
    const game: GameState = {
      ...base,
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 1234 } : player),
      owners: { 1: 0, 3: 0 },
    }

    const markup = renderPanel(game, false)

    expect(markup).toContain(`<strong>Ann</strong> — ${cash}`)
    expect(markup).toContain(`<dt>Purchase price:</dt><dd>${price}</dd>`)
    expect(markup).toContain(`<dt>Mortgage value:</dt><dd>${mortgage}</dd>`)
    expect(markup).toContain(`Build house — ${house}`)
    expect(markup).not.toContain(`${cash.replace(/[0-9., ]/g, '')}${cash}`)
  })
})


describe('mobile action bar phase coverage', () => {
  it.each([
    ['roll', 'Roll dice'],
    ['jail', ''],
    ['decision', ''],
    ['endTurn', 'End turn'],
    ['auction', 'Raise offer'],
    ['debt', 'Settle debt'],
    ['trade', ''],
    ['gameOver', ''],
  ] as const)('renders the primary mobile action for the %s phase', (phase, expectedAction) => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      phase,
      debt: phase === 'debt' ? { debtorId: 0, creditorId: 1, amount: 100 } : null,
      auction: phase === 'auction' ? {
        propertyIndex: 1,
        participants: [{ playerId: 0, status: 'active' }, { playerId: 1, status: 'active' }],
        turnOrder: [0, 1], currentBidderId: 1, currentBid: 0, highestBidderId: null,
      } : null,
      trade: phase === 'trade' ? {
        proposerId: 0, recipientId: 1,
        offer: { cash: 0, properties: [], jailFreeCards: [] },
        request: { cash: 0, properties: [], jailFreeCards: [] },
        resumePhase: 'roll',
      } : null,
    }
    const markup = renderPanel(game, false)
    const actionBar = markup.slice(markup.indexOf('class="mobile-action-bar"'), markup.indexOf('<div class="panel__actions"'))
    expect(actionBar).toContain('role="region"')
    if (expectedAction) {
      expect(actionBar).toContain(expectedAction)
    } else {
      expect(actionBar).not.toContain('<button')
    }
  })
})

describe('computer player presentation', () => {
  it.each([
    ['en', 'Computer', 'Normal'],
    ['pl', 'Komputer', 'Normalny'],
    ['es', 'Ordenador', 'Normal'],
  ] as const)('labels computer players and their difficulty in the Players panel in %s', (language, label, difficulty) => {
    const baseGame = createGame(['Human', 'Bot'])
    const game = { ...baseGame, players: baseGame.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const, difficulty: 'normal' as const } : player) }
    const markup = renderPanel(game, false, false, language)
    expect(markup).toContain(label)
    expect(markup).toContain('🤖')
    expect(markup).toContain('aria-label=')
    expect(markup).toContain('Bot')
    expect(markup).toContain(difficulty)
  })

  it.each([
    ['en', 'Easy', 'Normal', 'Hard'],
    ['pl', 'Łatwy', 'Normalny', 'Trudny'],
    ['es', 'Fácil', 'Normal', 'Difícil'],
  ] as const)('shows every computer difficulty in the Players panel in %s', (language, easy, normal, hard) => {
    for (const [difficulty, label] of [['easy', easy], ['normal', normal], ['hard', hard]] as const) {
      const baseGame = createGame(['Human', 'Bot'])
      const game = {
        ...baseGame,
        players: baseGame.players.map((player) => player.id === 1
          ? { ...player, controller: 'computer' as const, difficulty }
          : player),
      }
      expect(renderPanel(game, false, false, language)).toContain(label)
    }
  })

  it.each(['usa', 'europe', 'poland'] as const)('shows computer status in the Players panel on the %s edition', (editionId) => {
    for (const [language, label] of [['en', 'Computer'], ['pl', 'Komputer'], ['es', 'Ordenador']] as const) {
      const baseGame = createGame(['Human', 'Bot'], { editionId })
      const game = { ...baseGame, players: baseGame.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const } : player) }
      const markup = renderPanel(game, false, false, language)
      expect(markup).toContain('🤖')
      expect(markup).toContain(label)
      expect(markup).toContain('Bot')
    }
  })
})


describe('Stage 41 navigation state and panel content', () => {
  it('marks the correct active player after a turn change without hiding secondary panels', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      current: 1,
      phase: 'roll',
      owners: { 1: 0, 3: 1 },
    }
    const tree = GamePanel({
      game, spaceName: 'Mediterranean Avenue', canBuy: false,
      canPayBail: false, canPayDebt: false, canUseJailCard: false,
      onRoll: vi.fn(), onPayBail: vi.fn(), onPayDebt: vi.fn(), onDeclareBankruptcy: vi.fn(),
      onUseJailCard: vi.fn(), onRollForDoubles: vi.fn(), onBuy: vi.fn(), onPass: vi.fn(),
      onAuctionBid: vi.fn(), onAuctionDropOut: vi.fn(), onEndTurn: vi.fn(),
      onMortgage: vi.fn(), onUnmortgage: vi.fn(), onBuildHouse: vi.fn(), onBuildHotel: vi.fn(),
      onSellBuilding: vi.fn(), onNewGame: vi.fn(), onRestart: vi.fn(),
    })
    const players = findElement(tree, (element) => element.props.id === 'mobile-players-panel')
    const properties = findElement(tree, (element) => element.props.id === 'mobile-properties-panel')
    const log = findElement(tree, (element) => element.props.id === 'mobile-log-panel')
    const activePlayer = findElement(players, (element) =>
      element.type === 'li' && element.props['aria-current'] === 'true',
    )
    expect(activePlayer).toBeDefined()
    expect(activePlayer?.props.children).toEqual(expect.anything())
    expect(findElement(activePlayer, (element) => element.type === 'strong')?.props.children).toBe('Bob')
    expect(findElement(properties, (element) => element.type === 'strong' && element.props.children === 'Mediterranean Avenue')).toBeUndefined()
    expect(findElement(properties, (element) => element.type === 'strong' && element.props.children === 'Baltic Avenue')).toBeDefined()
    expect(log).toBeDefined()
  })

  it('keeps the existing player list, owned-property summary and event history available through navigation', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      owners: { 1: 0 },
      events: [
        ...(base.events ?? []),
        { id: 2, turn: 1, actorId: 0, type: 'propertyPurchased', propertyIndex: 1, price: 60 },
      ],
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('id="mobile-players-panel"')
    expect(markup).toContain('Ann')
    expect(markup).toContain('Mediterranean Avenue')
    expect(markup).toContain('id="mobile-properties-panel"')
    expect(markup).toContain('id="mobile-log-panel"')
    expect(markup).toContain('Ann bought Mediterranean Avenue for $60')
  })
})


describe('Stage 41 mandatory contextual decisions', () => {
  it('presents property purchase and pass as a focused mandatory dialog', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      phase: 'decision',
      players: base.players.map((player) => player.id === 0 ? { ...player, position: 5 } : player),
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('data-game-sheet="purchase"')
    expect(markup).toContain('role="dialog"')
    expect(markup).toContain('aria-modal="true"')
    expect(markup).toContain('Reading Railroad')
    expect(markup).toContain('Buy property')
    expect(markup).toContain('Pass')
    expect(markup).not.toContain('class="panel__message"')
  })

  it('presents jail choices as a mandatory dialog and removes duplicate inline actions', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      phase: 'jail',
      players: base.players.map((player) => player.id === 0 ? { ...player, inJail: true } : player),
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('data-game-sheet="jail"')
    expect(markup).toContain('role="dialog"')
    expect(markup).toContain('aria-modal="true"')
    expect(markup).toContain('Pay bail')
    expect(markup).toContain('Roll for doubles')
    expect(markup.match(/Pay bail/g)?.length).toBe(1)
  })

  it('presents final standings and New game inside a focused game-over dialog', () => {
    const game: GameState = { ...createGame(['Ann', 'Bob']), phase: 'gameOver', winnerId: 0 }
    const markup = renderPanel(game, false)
    expect(markup).toContain('class="panel__game-over contextual-decision mobile-game-sheet"')
    expect(markup).toContain('role="dialog"')
    expect(markup).toContain('aria-modal="true"')
    expect(markup).toContain('Final standings')
    expect(markup).toContain('New game')
  })

  it('keeps auction, debt and trade as modal decisions with dialog semantics', () => {
    const base = createGame(['Ann', 'Bob'])
    const auction: GameState = {
      ...base,
      phase: 'auction',
      auction: {
        propertyIndex: 1,
        participants: [{ playerId: 0, status: 'active' }, { playerId: 1, status: 'active' }],
        turnOrder: [0, 1],
        currentBidderId: 0,
        currentBid: 0,
        highestBidderId: null,
      },
    }
    expect(renderPanel(auction, false)).toContain('data-game-sheet="auction"')
    expect(renderPanel(auction, false)).toContain('aria-modal="true"')

    const debt: GameState = {
      ...base,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 100 },
    }
    expect(renderPanel(debt, false)).toContain('data-game-sheet="debt"')
    expect(renderPanel(debt, false)).toContain('aria-modal="true"')

    const trade: GameState = {
      ...base,
      phase: 'trade',
      trade: {
        proposerId: 0, recipientId: 1,
        offer: { cash: 0, properties: [], jailFreeCards: [] },
        request: { cash: 0, properties: [], jailFreeCards: [] },
        resumePhase: 'roll',
      },
    }
    expect(renderPanel(trade, false)).toContain('data-game-sheet="trade-confirmation"')
    expect(renderPanel(trade, false)).toContain('aria-modal="true"')
    expect(renderPanel(trade, false)).toContain('data-trade-private="true"')
  })
})


  it('does not open human decision dialogs for computer-controlled turns', () => {
    const base = createGame(['Ann', 'Bot'])
    const computer = {
      ...base,
      current: 1,
      players: base.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const } : player),
    }
    expect(renderPanel({ ...computer, phase: 'decision' }, false)).not.toContain('data-game-sheet="purchase"')
    expect(renderPanel({ ...computer, phase: 'jail' }, false)).not.toContain('data-game-sheet="jail"')
  })


describe('Stage 41 localized navigation semantics', () => {
  it.each([
    ['en', 'Game panel navigation', 'Game'],
    ['pl', 'Nawigacja panelu gry', 'Gra'],
    ['es', 'Navegación del panel de juego', 'Juego'],
  ] as const)('renders translated tab names and accessible relationships in %s', (language, navigationLabel, gameLabel) => {
    const dictionary = getDictionary(language)
    const markup = renderPanel(createGame(['Ann', 'Bob']), false, false, language)

    expect(markup).toContain(`aria-label="${navigationLabel}"`)
    expect(markup).toContain(`>${gameLabel}</button>`)
    expect(markup).toContain(`>${dictionary.common.players}</button>`)
    expect(markup).toContain(`>${dictionary.common.properties}</button>`)
    expect(markup).toContain(`>${dictionary.log.title}</button>`)
    expect(markup).toContain('aria-controls="mobile-game-panel"')
    expect(markup).toContain('aria-controls="mobile-players-panel"')
    expect(markup).toContain('aria-controls="mobile-properties-panel"')
    expect(markup).toContain('aria-controls="mobile-log-panel"')
  })
})
 + cost)
    expect(markup).toContain('disabled=""')
  })

  it('enables unmortgaging when the player has exactly the required cash', () => {
    const base = createGame(['Ann', 'Bob'])
    const index = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const cost = unmortgageCost(SPACES[index] as Extract<typeof SPACES[number], { price: number }>)
    const game: GameState = {
      ...base,
      owners: { [index]: 0 },
      mortgaged: [index],
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: cost } : player),
    }
    const markup = renderPanel(game, false)
    const label = 'Unmortgage — $' + cost
    const labelIndex = markup.indexOf(label)
    const buttonStart = markup.lastIndexOf('<button', labelIndex)
    const buttonEnd = markup.indexOf('</button>', labelIndex) + '</button>'.length
    const buttonMarkup = markup.slice(buttonStart, buttonEnd)

    expect(buttonMarkup).toContain(label)
    expect(buttonMarkup).not.toContain('disabled')
  })
  it('calls the unmortgage action for the selected mortgaged property', () => {
    const base = createGame(['Ann', 'Bob'])
    const index = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const game: GameState = {
      ...base,
      owners: { [index]: 0 },
      mortgaged: [index],
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 100 } : player),
    }
    const onUnmortgage = vi.fn()
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    vi.mocked(useState).mockImplementation(((initial: unknown) => [initial, vi.fn()]) as unknown as typeof useState)
    try {
      const tree = GamePanel({
        game,
        spaceName: 'GO',
        canBuy: false,
        canPayBail: false,
        canPayDebt: false,
        canUseJailCard: false,
        onRoll: vi.fn(),
        onPayBail: vi.fn(),
        onPayDebt: vi.fn(),
        onDeclareBankruptcy: vi.fn(),
        onUseJailCard: vi.fn(),
        onRollForDoubles: vi.fn(),
        onBuy: vi.fn(),
        onPass: vi.fn(),
        onAuctionBid: vi.fn(),
        onAuctionDropOut: vi.fn(),
        onEndTurn: vi.fn(),
        onMortgage: vi.fn(),
        onUnmortgage,
        onBuildHouse: vi.fn(),
      onBuildHotel: vi.fn(),
      onSellBuilding: vi.fn(),
        onNewGame: vi.fn(),
        onRestart: vi.fn(),
      })
      const button = findElement(tree, (element) =>
        element.type === 'button' &&
        renderToStaticMarkup(element).includes('Unmortgage —'),
      )
      expect(button).toBeDefined()
      expect(button?.props.disabled).toBe(false)
      button?.props.onClick?.()
      expect(onUnmortgage).toHaveBeenCalledWith(index)
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('explains the immediate interest when mortgaged property is transferred', () => {
    const base = createGame(['Ann', 'Bob', 'Cara'])
    const index = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const game: GameState = {
      ...base,
      phase: 'endTurn',
      owners: { [index]: 0 },
      mortgaged: [index],
      bankruptcySummary: {
        debtorName: 'Bob',
        creditorName: 'Ann',
        cash: 0,
        properties: ['Baltic Avenue'],
        buildingProceeds: 0,
        jailFreeCards: [],
      },
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('immediately charged $3 in 10% mortgage interest')
    expect(markup).toContain('remain mortgaged')
  })
})


describe('Debt building sale controls', () => {
  it('enables selling an eligible building while the debtor resolves an obligation', () => {
    const base = createGame(['Ann', 'Bob'])
    const baltic = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const oriental = SPACES.findIndex((space) => space.name === 'Mediterranean Avenue')
    const game: GameState = {
      ...base,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 100 },
      owners: { [baltic]: 0, [oriental]: 0 },
      buildings: { [baltic]: 1 },
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 0 } : player),
    }
    const markup = renderPanel(game, false)
    const saleLabelIndex = markup.indexOf('Sell building — $25')
    const saleButtonStart = markup.lastIndexOf('<button', saleLabelIndex)
    const saleButtonEnd = markup.indexOf('</button>', saleLabelIndex) + '</button>'.length
    const saleButton = markup.slice(saleButtonStart, saleButtonEnd)
    expect(saleButton).toBeDefined()
    expect(saleButton).not.toContain("disabled")
    expect(markup).toContain('Mortgage</button>')
    expect(markup).toContain('Settle debt — $100')
  })
})

describe('Debt building sale actions', () => {
  it('shows an enabled sale action for the debtor during another player’s turn', () => {
    const base = createGame(['Ann', 'Bob'])
    const baltic = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const mediterranean = SPACES.findIndex((space) => space.name === 'Mediterranean Avenue')
    const game: GameState = {
      ...base,
      current: 1,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 100 },
      owners: { [baltic]: 0, [mediterranean]: 0 },
      buildings: { [baltic]: 1 },
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 0 } : player),
    }
    const markup = renderPanel(game, false)
    const label = 'Sell building — $25'
    const labelIndex = markup.indexOf(label)
    expect(labelIndex).toBeGreaterThanOrEqual(0)
    const buttonStart = markup.lastIndexOf('<button', labelIndex)
    const buttonEnd = markup.indexOf('</button>', labelIndex)
    expect(markup.slice(buttonStart, buttonEnd)).not.toContain('disabled')
  })
})


describe('Visible dice results', () => {
  it('shows both individual dice and their total after a normal roll', () => {
    const game = { ...createGame(['Ann', 'Bob']), dice: [2, 5] as const }
    const markup = renderPanel(game, false)
    expect(markup).toContain('aria-label="Dice rolled: 2 and 5, total 7"')
    expect(markup).toContain('aria-hidden="true">5')
    expect(markup).toContain('= 7')
  })

  it('shows both dice for a failed Jail attempt', () => {
    const game = {
      ...createGame(['Ann', 'Bob']),
      phase: 'jail' as const,
      dice: [1, 4] as const,
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('aria-label="Dice rolled: 1 and 4, total 5"')
    expect(markup).toContain('aria-hidden="true">4')
    expect(markup).toContain('= 5')
  })
})

describe('GamePanel property auction', () => {
  const auctionGame = (currentBidderId: number | null = 0, currentBid = 0): GameState => {
    const base = createGame(['Ann', 'Bob', 'Cara'])
    return {
      ...base,
      phase: 'auction',
      auction: {
        propertyIndex: SPACES.findIndex((space) => space.name === 'Baltic Avenue'),
        participants: [
          { playerId: 0, status: 'active' },
          { playerId: 1, status: 'active' },
          { playerId: 2, status: 'dropped' },
        ],
        turnOrder: [0, 1, 2],
        currentBidderId,
        currentBid,
        highestBidderId: currentBid > 0 ? 1 : null,
      },
      players: base.players.map((player) => player.id === 1
        ? { ...player, cash: 1200 }
        : player.id === 2 ? { ...player, cash: 900 } : player),
    }
  }

  it('presents the property, offer, leader, next bidder, cash and participant statuses', () => {
    const markup = renderPanel(auctionGame(0, 75), false)

    expect(markup).toContain('Property auction')
    expect(markup).toContain('Baltic Avenue')
    expect(markup).toContain('Current offer</dt><dd>$75')
    expect(markup).toContain('Leading bidder</dt><dd>Bob')
    expect(markup).toContain('Current participant</dt><dd>Ann')
    expect(markup).toContain('Available cash</dt><dd>$1,500')
    expect(markup).toContain('Withdrawn')
    expect(markup).toContain('Pass the device to Ann')
  })


  it('identifies a bankruptcy auction, mortgage interest, remaining queue and next participant', () => {
    const base = auctionGame(0, 75)
    const propertyIndex = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const game: GameState = {
      ...base,
      bankAuctionQueue: { propertyIndices: [SPACES.findIndex((space) => space.name === 'Park Place')], resumePhase: 'roll' },
      mortgaged: [propertyIndex],
    }

    const markup = renderPanel(game, false, true)

    expect(markup).toContain('Bankruptcy property auction')
    expect(markup).toContain('Bank auction — more properties will be auctioned after this one (1 remaining)')
    expect(markup).toContain('Mortgage retained on transfer. Winner must immediately pay $3 interest to the bank.')
    expect(markup).toContain('Current participant</dt><dd>Ann')
    expect(markup).toContain('Next participant</dt><dd>Bob')
    expect(markup).toContain('data-auction-kind="bankruptcy"')
  })

  it('shows the final bank auction in the queue without claiming more properties remain', () => {
    const game: GameState = {
      ...auctionGame(0, 0),
      bankAuctionQueue: { propertyIndices: [], resumePhase: 'endTurn' },
    }

    const markup = renderPanel(game, false, true)

    expect(markup).toContain('Bankruptcy property auction')
    expect(markup).toContain('Bank auction — final property in this queue')
    expect(markup).not.toContain('remaining)')
  })

  it('provides labelled, mobile-friendly numeric bidding controls and disables invalid offers', () => {
    const markup = renderPanel(auctionGame(0, 100), false)

    expect(markup).toContain('for="auction-bid"')
    expect(markup).toContain('inputMode="numeric"')
    expect(markup).toContain('min="101"')
    expect(markup).toContain('max="1500"')
    expect(markup).toContain('disabled="">Raise offer</button>')
    expect(markup).toContain('Drop out')
  })

  it('blocks invalid submissions and sends a valid bid for the acting participant', () => {
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    const values: unknown[] = []
    let stateIndex = 0
    vi.mocked(useState).mockImplementation(((initial: unknown) => {
      const index = stateIndex++
      values[index] ??= initial
      return [
        values[index],
        (next: unknown) => { values[index] = typeof next === 'function' ? next(values[index]) : next },
      ]
    }) as unknown as typeof useState)

    const onAuctionBid = vi.fn()
    const onAuctionDropOut = vi.fn()
    const render = () => {
      stateIndex = 0
      return GamePanel({
        game: auctionGame(1, 75),
        spaceName: 'Baltic Avenue',
        canBuy: false,
        canPayBail: false,
        canPayDebt: false,
        canUseJailCard: false,
        onRoll: vi.fn(),
        onPayBail: vi.fn(),
        onPayDebt: vi.fn(),
        onDeclareBankruptcy: vi.fn(),
        onUseJailCard: vi.fn(),
        onRollForDoubles: vi.fn(),
        onBuy: vi.fn(),
        onPass: vi.fn(),
        onAuctionBid,
        onAuctionDropOut,
        onEndTurn: vi.fn(),
        onMortgage: vi.fn(),
        onUnmortgage: vi.fn(),
        onBuildHouse: vi.fn(),
        onBuildHotel: vi.fn(),
        onSellBuilding: vi.fn(),
        onNewGame: vi.fn(),
        onRestart: vi.fn(),
      })
    }

    try {
      const tree = render()
      const bidInput = findElement(tree, (element) => element.type === 'input' && element.props.id === 'auction-bid')
      const form = findElement(tree, (element) => element.type === 'form')
      expect(bidInput).toBeDefined()
      expect(form).toBeDefined()

      bidInput?.props.onChange?.({ target: { value: '75' } } as never)
      findElement(render(), (element) => element.type === 'form')?.props.onSubmit?.({ preventDefault: vi.fn() } as never)
      expect(onAuctionBid).not.toHaveBeenCalled()

      findElement(render(), (element) => element.type === 'input' && element.props.id === 'auction-bid')
        ?.props.onChange?.({ target: { value: '1201' } } as never)
      findElement(render(), (element) => element.type === 'form')?.props.onSubmit?.({ preventDefault: vi.fn() } as never)
      expect(onAuctionBid).not.toHaveBeenCalled()

      findElement(render(), (element) => element.type === 'input' && element.props.id === 'auction-bid')
        ?.props.onChange?.({ target: { value: '120' } } as never)
      findElement(render(), (element) => element.type === 'form')?.props.onSubmit?.({ preventDefault: vi.fn() } as never)
      expect(onAuctionBid).toHaveBeenCalledWith(1, 120)
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('routes drop-out to the current bidder and changes the displayed participant when state advances', () => {
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    vi.mocked(useState).mockImplementation(((initial: unknown) => [initial, vi.fn()]) as unknown as typeof useState)
    const onAuctionBid = vi.fn()
    const onAuctionDropOut = vi.fn()
    const game = auctionGame(1, 75)
    try {
      const tree = GamePanel({
      game,
      spaceName: 'Baltic Avenue',
      canBuy: false,
      canPayBail: false,
      canPayDebt: false,
      canUseJailCard: false,
      onRoll: vi.fn(),
      onPayBail: vi.fn(),
      onPayDebt: vi.fn(),
      onDeclareBankruptcy: vi.fn(),
      onUseJailCard: vi.fn(),
      onRollForDoubles: vi.fn(),
      onBuy: vi.fn(),
      onPass: vi.fn(),
      onAuctionBid,
      onAuctionDropOut,
      onEndTurn: vi.fn(),
      onMortgage: vi.fn(),
      onUnmortgage: vi.fn(),
      onBuildHouse: vi.fn(),
      onBuildHotel: vi.fn(),
      onSellBuilding: vi.fn(),
      onNewGame: vi.fn(),
      onRestart: vi.fn(),
    })
    const dropButton = findElement(tree, (element) =>
      element.type === 'button' && element.props.children === 'Drop out',
    )

      dropButton?.props.onClick?.()
      expect(onAuctionDropOut).toHaveBeenCalledWith(1)
      expect(renderPanel(auctionGame(0, 75), false)).toContain('Current participant</dt><dd>Ann')
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('announces when no bidder action remains instead of showing active controls', () => {
    const markup = renderPanel(auctionGame(null, 50), false)

    expect(markup).toContain('The auction has no remaining bidder actions.')
    expect(markup).not.toContain('Raise offer')
    expect(markup).not.toContain('Drop out')
  })
})


describe('mobile gameplay sheets', () => {
  it('exposes auction and debt as labelled modal workflows with their primary actions', () => {
    const base = createGame(['Ann', 'Bob'])
    const auction: GameState = {
      ...base,
      phase: 'auction',
      auction: {
        propertyIndex: SPACES.findIndex((space) => space.name === 'Baltic Avenue'),
        participants: [{ playerId: 0, status: 'active' }, { playerId: 1, status: 'active' }],
        turnOrder: [0, 1], currentBidderId: 0, currentBid: 0, highestBidderId: null,
      },
    }
    const auctionMarkup = renderPanel(auction, false)
    expect(auctionMarkup).toContain('data-game-sheet="auction"')
    expect(auctionMarkup).toContain('role="dialog" aria-modal="true"')
    expect(auctionMarkup).toContain('tabindex="-1" data-game-sheet="auction"')
    expect(auctionMarkup).toContain('Raise offer')

    const debt: GameState = {
      ...base,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 100 },
    }
    const debtMarkup = renderPanel(debt, false)
    expect(debtMarkup).toContain('data-game-sheet="debt"')
    expect(debtMarkup).toContain('role="dialog" aria-modal="true"')
    expect(debtMarkup).toContain('tabindex="-1" data-game-sheet="debt"')
    expect(debtMarkup).toContain('Settle debt — $100')
    expect(debtMarkup).toContain('Declare bankruptcy')
  })

  it('keeps the trade form available on desktop and provides an explicit mobile sheet trigger', () => {
    const markup = renderPanel(createGame(['Ann', 'Bob']), false)
    expect(markup).toContain('class="panel__trade-launch"')
    expect(markup).toContain('data-game-sheet="trade-create"')
    expect(markup).toContain('data-sheet-open="false"')
    expect(markup).toContain('Review and send offer')
  })

  it('shows a private handover gate before exposing trade details or actions', () => {
    const game = {
      ...createGame(['Ann', 'Bob']),
      phase: 'trade' as const,
      trade: {
        proposerId: 0, recipientId: 1,
        offer: { cash: 125, properties: [], jailFreeCards: [] },
        request: { cash: 75, properties: [], jailFreeCards: [] },
        resumePhase: 'roll' as const,
      },
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('data-game-sheet="trade-confirmation"')
    expect(markup).toContain('role="dialog" aria-modal="true"')
    expect(markup).toContain('tabindex="-1" data-game-sheet="trade-confirmation"')
    expect(markup).toContain('data-dialog-initial-focus')
    expect(markup).toContain('data-trade-private="true"')
    expect(markup).toContain('Bob — Continue')
    expect(markup).not.toContain('Cash: $125')
    expect(markup).not.toContain('Cash: $75')
    expect(markup).not.toContain('Accept trade')
    expect(markup).not.toContain('Reject trade')
  })
})

describe('player trade interface', () => {
  const baltic = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
  const boardwalk = SPACES.findIndex((space) => space.name === 'Boardwalk')

  function pendingTrade(phase: 'trade' | 'debt' = 'trade'): GameState {
    const base = createGame(['Ann', 'Bob'])
    return {
      ...base,
      phase,
      trade: phase === 'trade' ? {
        proposerId: 0,
        recipientId: 1,
        offer: { cash: 125, properties: [baltic], jailFreeCards: ['chance'] },
        request: { cash: 75, properties: [boardwalk], jailFreeCards: ['communityChest'] },
        resumePhase: 'roll',
      } : null,
      owners: { [baltic]: 0, [boardwalk]: 1 },
      players: base.players.map((player) => player.id === 0
        ? { ...player, jailFreeCards: ['chance'] as const }
        : { ...player, jailFreeCards: ['communityChest'] as const }),
      debt: phase === 'debt' ? { debtorId: 0, creditorId: 1, amount: 200 } : null,
    }
  }

  it('keeps a pending human trade proposal out of the persistent log until handover', () => {
    const base = pendingTrade()
    const proposal = {
      id: 2,
      turn: 1,
      actorId: 0,
      type: 'trade',
      action: 'proposed',
      proposerId: 0,
      recipientId: 1,
      offer: { cash: 125, properties: [baltic], jailFreeCards: ['chance'] },
      request: { cash: 75, properties: [boardwalk], jailFreeCards: ['communityChest'] },
    } as unknown as NonNullable<GameState['events']>[number]
    const markup = renderPanel({ ...base, events: [...(base.events ?? []), proposal] }, false)
    expect(markup).toContain('Game log')
    expect(markup).not.toContain('proposed')
    expect(markup).not.toContain('Cash: $125')
    expect(markup).not.toContain('Cash: $75')
    expect(markup).not.toContain('Baltic Avenue')
    expect(markup).not.toContain('Boardwalk')
  })

  it('keeps offer values, properties and cards out of the DOM until the recipient takes control', () => {
    const markup = renderPanel(pendingTrade(), false)
    expect(markup).toContain('Trade offer — pass the device')
    expect(markup).toContain('Give the device to <strong>Bob</strong>')
    expect(markup).toContain('data-trade-private="true"')
    expect(markup).not.toContain('Ann gives')
    expect(markup).not.toContain('Bob gives')
    expect(markup).not.toContain('Cash: $125')
    expect(markup).not.toContain('Baltic Avenue')
    expect(markup).not.toContain('Chance')
    expect(markup).not.toContain('Cash: $75')
    expect(markup).not.toContain('Boardwalk')
    expect(markup).not.toContain('Community Chest')
  })

  it('skips the private handover gate when the receiving player is computer-controlled', () => {
    const baseGame = pendingTrade()
    const game = { ...baseGame, players: baseGame.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const } : player) }
    const markup = renderPanel(game, false)
    expect(markup).not.toContain('data-trade-private="true"')
    expect(markup).not.toContain('Give the device to')
    expect(markup).toContain('Ann gives')
    expect(markup).toContain('Bob gives')
    expect(markup).toContain('Cash: $125')
    expect(markup).toContain('Cash: $75')
    expect(markup).toContain('The computer is evaluating the offer')
    expect(markup).not.toContain('Accept trade')
    expect(markup).not.toContain('Reject trade')
  })

  it('keeps bot-originated offers private until the human recipient takes the device', () => {
    const baseGame = pendingTrade()
    const game = {
      ...baseGame,
      players: baseGame.players.map((player) => player.id === 0
        ? { ...player, controller: 'computer' as const }
        : player),
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('Trade offer — pass the device')
    expect(markup).toContain('Give the device to <strong>Bob</strong>')
    expect(markup).toContain('data-trade-private="true"')
    expect(markup).not.toContain('Cash: $125')
    expect(markup).not.toContain('Accept trade')
  })

  it('renders both sides only after the recipient handover state is revealed', () => {
    const game = pendingTrade()
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    vi.mocked(useState).mockImplementation(((initial: unknown) => [
      initial === null ? game.trade : initial,
      vi.fn(),
    ]) as unknown as typeof useState)
    try {
      const props = {
        game, spaceName: 'GO', canBuy: false, canPayBail: false, canPayDebt: false, canUseJailCard: false,
        onRoll: vi.fn(), onPayBail: vi.fn(), onPayDebt: vi.fn(), onDeclareBankruptcy: vi.fn(),
        onUseJailCard: vi.fn(), onRollForDoubles: vi.fn(), onBuy: vi.fn(), onPass: vi.fn(),
        onAuctionBid: vi.fn(), onAuctionDropOut: vi.fn(), onEndTurn: vi.fn(),
        onMortgage: vi.fn(), onUnmortgage: vi.fn(), onBuildHouse: vi.fn(), onBuildHotel: vi.fn(),
        onSellBuilding: vi.fn(), onAcceptTrade: vi.fn(), onRejectTrade: vi.fn(), onNewGame: vi.fn(), onRestart: vi.fn(),
      }
      const revealedMarkup = renderToStaticMarkup(React.createElement(GamePanel, props))
      expect(revealedMarkup).toContain('Ann gives')
      expect(revealedMarkup).toContain('Bob gives')
      expect(revealedMarkup).toContain('Cash: $125')
      expect(revealedMarkup).toContain('Baltic Avenue')
      expect(revealedMarkup).toContain('Chance')
      expect(revealedMarkup).toContain('Cash: $75')
      expect(revealedMarkup).toContain('Boardwalk')
      expect(revealedMarkup).toContain('Community Chest')
      expect(revealedMarkup).toContain('Accept trade')
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('provides labelled accept and decline actions for keyboard and assistive technology', () => {
    const game = pendingTrade()
    const onAcceptTrade = vi.fn()
    const onRejectTrade = vi.fn()
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    vi.mocked(useState).mockImplementation(((initial: unknown) => [initial === null ? game.trade : initial, vi.fn()]) as unknown as typeof useState)
    try {
      const tree = GamePanel({
      game, spaceName: 'GO', canBuy: false, canPayBail: false, canPayDebt: false, canUseJailCard: false,
      onRoll: vi.fn(), onPayBail: vi.fn(), onPayDebt: vi.fn(), onDeclareBankruptcy: vi.fn(),
      onUseJailCard: vi.fn(), onRollForDoubles: vi.fn(), onBuy: vi.fn(), onPass: vi.fn(),
      onAuctionBid: vi.fn(), onAuctionDropOut: vi.fn(), onEndTurn: vi.fn(),
      onMortgage: vi.fn(), onUnmortgage: vi.fn(), onBuildHouse: vi.fn(), onBuildHotel: vi.fn(),
        onSellBuilding: vi.fn(), onAcceptTrade, onRejectTrade, onNewGame: vi.fn(), onRestart: vi.fn(),
      })
    const dialog = findElement(tree, (element) => element.type === 'section' && element.props.role === 'dialog')
    expect(dialog?.props['aria-modal']).toBe('true')
    const accept = findElement(tree, (element) => element.type === 'button' && element.props.children === 'Accept trade')
    const decline = findElement(tree, (element) => element.type === 'button' && element.props.children === 'Reject trade')
    expect(accept).toBeDefined()
    expect(decline).toBeDefined()
    accept?.props.onClick()
    decline?.props.onClick()
      expect(onAcceptTrade).toHaveBeenCalledOnce()
      expect(onRejectTrade).toHaveBeenCalledOnce()
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('offers trade creation during debt and identifies the debtor assets', () => {
    const markup = renderPanel(pendingTrade('debt'), false)
    expect(markup).toContain('Propose trade')
    expect(markup).toContain('Choose a player')
    expect(markup).toContain('Cash (available: $1,500)')
    expect(markup).toContain('Baltic Avenue')
    expect(markup).not.toContain('Boardwalk</label>')
  })

  it('renders an accessible, responsive offer form with both asset directions', () => {
    const markup = renderPanel(createGame(['Ann', 'Bob']), false)
    expect(markup).toContain('aria-labelledby="trade-create-heading"')
    expect(markup).toContain('for="trade-recipient"')
    expect(markup).toContain('for="trade-offer-cash"')
    expect(markup).toContain('for="trade-request-cash"')
    expect(markup).toContain('You give')
    expect(markup).toContain('You receive')
    expect(markup).toContain('Review and send offer')
  })
})


describe('edition-aware currency in GamePanel controls and panels', () => {
  it.each([
    { editionId: 'usa', cash: '$1,234', price: '$60', mortgage: '$30', house: '$50' },
    { editionId: 'europe', cash: '1.234 €', price: '60 €', mortgage: '30 €', house: '50 €' },
    { editionId: 'poland', cash: '1 234 zł', price: '60 zł', mortgage: '30 zł', house: '50 zł' },
  ])('formats player balances and property action amounts for the $editionId edition without duplicate symbols', ({
    editionId, cash, price, mortgage, house,
  }) => {
    const base = createGame(['Ann', 'Bob'], { editionId })
    const game: GameState = {
      ...base,
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 1234 } : player),
      owners: { 1: 0, 3: 0 },
    }

    const markup = renderPanel(game, false)

    expect(markup).toContain(`<strong>Ann</strong> — ${cash}`)
    expect(markup).toContain(`<dt>Purchase price:</dt><dd>${price}</dd>`)
    expect(markup).toContain(`<dt>Mortgage value:</dt><dd>${mortgage}</dd>`)
    expect(markup).toContain(`Build house — ${house}`)
    expect(markup).not.toContain(`${cash.replace(/[0-9., ]/g, '')}${cash}`)
  })
})


describe('mobile action bar phase coverage', () => {
  it.each([
    ['roll', 'Roll dice'],
    ['jail', ''],
    ['decision', ''],
    ['endTurn', 'End turn'],
    ['auction', 'Raise offer'],
    ['debt', 'Settle debt'],
    ['trade', ''],
    ['gameOver', ''],
  ] as const)('renders the primary mobile action for the %s phase', (phase, expectedAction) => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      phase,
      debt: phase === 'debt' ? { debtorId: 0, creditorId: 1, amount: 100 } : null,
      auction: phase === 'auction' ? {
        propertyIndex: 1,
        participants: [{ playerId: 0, status: 'active' }, { playerId: 1, status: 'active' }],
        turnOrder: [0, 1], currentBidderId: 1, currentBid: 0, highestBidderId: null,
      } : null,
      trade: phase === 'trade' ? {
        proposerId: 0, recipientId: 1,
        offer: { cash: 0, properties: [], jailFreeCards: [] },
        request: { cash: 0, properties: [], jailFreeCards: [] },
        resumePhase: 'roll',
      } : null,
    }
    const markup = renderPanel(game, false)
    const actionBar = markup.slice(markup.indexOf('class="mobile-action-bar"'), markup.indexOf('<div class="panel__actions"'))
    expect(actionBar).toContain('role="region"')
    if (expectedAction) {
      expect(actionBar).toContain(expectedAction)
    } else {
      expect(actionBar).not.toContain('<button')
    }
  })
})

describe('computer player presentation', () => {
  it.each([
    ['en', 'Computer', 'Normal'],
    ['pl', 'Komputer', 'Normalny'],
    ['es', 'Ordenador', 'Normal'],
  ] as const)('labels computer players and their difficulty in the Players panel in %s', (language, label, difficulty) => {
    const baseGame = createGame(['Human', 'Bot'])
    const game = { ...baseGame, players: baseGame.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const, difficulty: 'normal' as const } : player) }
    const markup = renderPanel(game, false, false, language)
    expect(markup).toContain(label)
    expect(markup).toContain('🤖')
    expect(markup).toContain('aria-label=')
    expect(markup).toContain('Bot')
    expect(markup).toContain(difficulty)
  })

  it.each([
    ['en', 'Easy', 'Normal', 'Hard'],
    ['pl', 'Łatwy', 'Normalny', 'Trudny'],
    ['es', 'Fácil', 'Normal', 'Difícil'],
  ] as const)('shows every computer difficulty in the Players panel in %s', (language, easy, normal, hard) => {
    for (const [difficulty, label] of [['easy', easy], ['normal', normal], ['hard', hard]] as const) {
      const baseGame = createGame(['Human', 'Bot'])
      const game = {
        ...baseGame,
        players: baseGame.players.map((player) => player.id === 1
          ? { ...player, controller: 'computer' as const, difficulty }
          : player),
      }
      expect(renderPanel(game, false, false, language)).toContain(label)
    }
  })

  it.each(['usa', 'europe', 'poland'] as const)('shows computer status in the Players panel on the %s edition', (editionId) => {
    for (const [language, label] of [['en', 'Computer'], ['pl', 'Komputer'], ['es', 'Ordenador']] as const) {
      const baseGame = createGame(['Human', 'Bot'], { editionId })
      const game = { ...baseGame, players: baseGame.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const } : player) }
      const markup = renderPanel(game, false, false, language)
      expect(markup).toContain('🤖')
      expect(markup).toContain(label)
      expect(markup).toContain('Bot')
    }
  })
})


describe('Stage 41 navigation state and panel content', () => {
  it('marks the correct active player after a turn change without hiding secondary panels', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      current: 1,
      phase: 'roll',
      owners: { 1: 0, 3: 1 },
    }
    const tree = GamePanel({
      game, spaceName: 'Mediterranean Avenue', canBuy: false,
      canPayBail: false, canPayDebt: false, canUseJailCard: false,
      onRoll: vi.fn(), onPayBail: vi.fn(), onPayDebt: vi.fn(), onDeclareBankruptcy: vi.fn(),
      onUseJailCard: vi.fn(), onRollForDoubles: vi.fn(), onBuy: vi.fn(), onPass: vi.fn(),
      onAuctionBid: vi.fn(), onAuctionDropOut: vi.fn(), onEndTurn: vi.fn(),
      onMortgage: vi.fn(), onUnmortgage: vi.fn(), onBuildHouse: vi.fn(), onBuildHotel: vi.fn(),
      onSellBuilding: vi.fn(), onNewGame: vi.fn(), onRestart: vi.fn(),
    })
    const players = findElement(tree, (element) => element.props.id === 'mobile-players-panel')
    const properties = findElement(tree, (element) => element.props.id === 'mobile-properties-panel')
    const log = findElement(tree, (element) => element.props.id === 'mobile-log-panel')
    const activePlayer = findElement(players, (element) =>
      element.type === 'li' && element.props['aria-current'] === 'true',
    )
    expect(activePlayer).toBeDefined()
    expect(activePlayer?.props.children).toEqual(expect.anything())
    expect(findElement(activePlayer, (element) => element.type === 'strong')?.props.children).toBe('Bob')
    expect(findElement(properties, (element) => element.type === 'strong' && element.props.children === 'Mediterranean Avenue')).toBeUndefined()
    expect(findElement(properties, (element) => element.type === 'strong' && element.props.children === 'Baltic Avenue')).toBeDefined()
    expect(log).toBeDefined()
  })

  it('keeps the existing player list, owned-property summary and event history available through navigation', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      owners: { 1: 0 },
      events: [
        ...(base.events ?? []),
        { id: 2, turn: 1, actorId: 0, type: 'propertyPurchased', propertyIndex: 1, price: 60 },
      ],
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('id="mobile-players-panel"')
    expect(markup).toContain('Ann')
    expect(markup).toContain('Mediterranean Avenue')
    expect(markup).toContain('id="mobile-properties-panel"')
    expect(markup).toContain('id="mobile-log-panel"')
    expect(markup).toContain('Ann bought Mediterranean Avenue for $60')
  })
})


describe('Stage 41 mandatory contextual decisions', () => {
  it('presents property purchase and pass as a focused mandatory dialog', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      phase: 'decision',
      players: base.players.map((player) => player.id === 0 ? { ...player, position: 5 } : player),
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('data-game-sheet="purchase"')
    expect(markup).toContain('role="dialog"')
    expect(markup).toContain('aria-modal="true"')
    expect(markup).toContain('Reading Railroad')
    expect(markup).toContain('Buy property')
    expect(markup).toContain('Pass')
    expect(markup).not.toContain('class="panel__message"')
  })

  it('presents jail choices as a mandatory dialog and removes duplicate inline actions', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      phase: 'jail',
      players: base.players.map((player) => player.id === 0 ? { ...player, inJail: true } : player),
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('data-game-sheet="jail"')
    expect(markup).toContain('role="dialog"')
    expect(markup).toContain('aria-modal="true"')
    expect(markup).toContain('Pay bail')
    expect(markup).toContain('Roll for doubles')
    expect(markup.match(/Pay bail/g)?.length).toBe(1)
  })

  it('presents final standings and New game inside a focused game-over dialog', () => {
    const game: GameState = { ...createGame(['Ann', 'Bob']), phase: 'gameOver', winnerId: 0 }
    const markup = renderPanel(game, false)
    expect(markup).toContain('class="panel__game-over contextual-decision mobile-game-sheet"')
    expect(markup).toContain('role="dialog"')
    expect(markup).toContain('aria-modal="true"')
    expect(markup).toContain('Final standings')
    expect(markup).toContain('New game')
  })

  it('keeps auction, debt and trade as modal decisions with dialog semantics', () => {
    const base = createGame(['Ann', 'Bob'])
    const auction: GameState = {
      ...base,
      phase: 'auction',
      auction: {
        propertyIndex: 1,
        participants: [{ playerId: 0, status: 'active' }, { playerId: 1, status: 'active' }],
        turnOrder: [0, 1],
        currentBidderId: 0,
        currentBid: 0,
        highestBidderId: null,
      },
    }
    expect(renderPanel(auction, false)).toContain('data-game-sheet="auction"')
    expect(renderPanel(auction, false)).toContain('aria-modal="true"')

    const debt: GameState = {
      ...base,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 100 },
    }
    expect(renderPanel(debt, false)).toContain('data-game-sheet="debt"')
    expect(renderPanel(debt, false)).toContain('aria-modal="true"')

    const trade: GameState = {
      ...base,
      phase: 'trade',
      trade: {
        proposerId: 0, recipientId: 1,
        offer: { cash: 0, properties: [], jailFreeCards: [] },
        request: { cash: 0, properties: [], jailFreeCards: [] },
        resumePhase: 'roll',
      },
    }
    expect(renderPanel(trade, false)).toContain('data-game-sheet="trade-confirmation"')
    expect(renderPanel(trade, false)).toContain('aria-modal="true"')
    expect(renderPanel(trade, false)).toContain('data-trade-private="true"')
  })
})


  it('does not open human decision dialogs for computer-controlled turns', () => {
    const base = createGame(['Ann', 'Bot'])
    const computer = {
      ...base,
      current: 1,
      players: base.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const } : player),
    }
    expect(renderPanel({ ...computer, phase: 'decision' }, false)).not.toContain('data-game-sheet="purchase"')
    expect(renderPanel({ ...computer, phase: 'jail' }, false)).not.toContain('data-game-sheet="jail"')
  })


describe('Stage 41 localized navigation semantics', () => {
  it.each([
    ['en', 'Game panel navigation', 'Game'],
    ['pl', 'Nawigacja panelu gry', 'Gra'],
    ['es', 'Navegación del panel de juego', 'Juego'],
  ] as const)('renders translated tab names and accessible relationships in %s', (language, navigationLabel, gameLabel) => {
    const dictionary = getDictionary(language)
    const markup = renderPanel(createGame(['Ann', 'Bob']), false, false, language)

    expect(markup).toContain(`aria-label="${navigationLabel}"`)
    expect(markup).toContain(`>${gameLabel}</button>`)
    expect(markup).toContain(`>${dictionary.common.players}</button>`)
    expect(markup).toContain(`>${dictionary.common.properties}</button>`)
    expect(markup).toContain(`>${dictionary.log.title}</button>`)
    expect(markup).toContain('aria-controls="mobile-game-panel"')
    expect(markup).toContain('aria-controls="mobile-players-panel"')
    expect(markup).toContain('aria-controls="mobile-properties-panel"')
    expect(markup).toContain('aria-controls="mobile-log-panel"')
  })
})
 + cost + '</dd>')
    expect(markup).toContain('Unmortgage — $' + cost)
    expect(markup).toContain('disabled=""')
  })

  it('enables unmortgaging when the player has exactly the required cash', () => {
    const base = createGame(['Ann', 'Bob'])
    const index = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const cost = unmortgageCost(SPACES[index] as Extract<typeof SPACES[number], { price: number }>)
    const game: GameState = {
      ...base,
      owners: { [index]: 0 },
      mortgaged: [index],
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: cost } : player),
    }
    const markup = renderPanel(game, false)
    const label = 'Unmortgage — $' + cost
    const labelIndex = markup.indexOf(label)
    const buttonStart = markup.lastIndexOf('<button', labelIndex)
    const buttonEnd = markup.indexOf('</button>', labelIndex) + '</button>'.length
    const buttonMarkup = markup.slice(buttonStart, buttonEnd)

    expect(buttonMarkup).toContain(label)
    expect(buttonMarkup).not.toContain('disabled')
  })
  it('calls the unmortgage action for the selected mortgaged property', () => {
    const base = createGame(['Ann', 'Bob'])
    const index = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const game: GameState = {
      ...base,
      owners: { [index]: 0 },
      mortgaged: [index],
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 100 } : player),
    }
    const onUnmortgage = vi.fn()
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    vi.mocked(useState).mockImplementation(((initial: unknown) => [initial, vi.fn()]) as unknown as typeof useState)
    try {
      const tree = GamePanel({
        game,
        spaceName: 'GO',
        canBuy: false,
        canPayBail: false,
        canPayDebt: false,
        canUseJailCard: false,
        onRoll: vi.fn(),
        onPayBail: vi.fn(),
        onPayDebt: vi.fn(),
        onDeclareBankruptcy: vi.fn(),
        onUseJailCard: vi.fn(),
        onRollForDoubles: vi.fn(),
        onBuy: vi.fn(),
        onPass: vi.fn(),
        onAuctionBid: vi.fn(),
        onAuctionDropOut: vi.fn(),
        onEndTurn: vi.fn(),
        onMortgage: vi.fn(),
        onUnmortgage,
        onBuildHouse: vi.fn(),
      onBuildHotel: vi.fn(),
      onSellBuilding: vi.fn(),
        onNewGame: vi.fn(),
        onRestart: vi.fn(),
      })
      const button = findElement(tree, (element) =>
        element.type === 'button' &&
        renderToStaticMarkup(element).includes('Unmortgage —'),
      )
      expect(button).toBeDefined()
      expect(button?.props.disabled).toBe(false)
      button?.props.onClick?.()
      expect(onUnmortgage).toHaveBeenCalledWith(index)
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('explains the immediate interest when mortgaged property is transferred', () => {
    const base = createGame(['Ann', 'Bob', 'Cara'])
    const index = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const game: GameState = {
      ...base,
      phase: 'endTurn',
      owners: { [index]: 0 },
      mortgaged: [index],
      bankruptcySummary: {
        debtorName: 'Bob',
        creditorName: 'Ann',
        cash: 0,
        properties: ['Baltic Avenue'],
        buildingProceeds: 0,
        jailFreeCards: [],
      },
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('immediately charged $3 in 10% mortgage interest')
    expect(markup).toContain('remain mortgaged')
  })
})


describe('Debt building sale controls', () => {
  it('enables selling an eligible building while the debtor resolves an obligation', () => {
    const base = createGame(['Ann', 'Bob'])
    const baltic = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const oriental = SPACES.findIndex((space) => space.name === 'Mediterranean Avenue')
    const game: GameState = {
      ...base,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 100 },
      owners: { [baltic]: 0, [oriental]: 0 },
      buildings: { [baltic]: 1 },
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 0 } : player),
    }
    const markup = renderPanel(game, false)
    const saleLabelIndex = markup.indexOf('Sell building — $25')
    const saleButtonStart = markup.lastIndexOf('<button', saleLabelIndex)
    const saleButtonEnd = markup.indexOf('</button>', saleLabelIndex) + '</button>'.length
    const saleButton = markup.slice(saleButtonStart, saleButtonEnd)
    expect(saleButton).toBeDefined()
    expect(saleButton).not.toContain("disabled")
    expect(markup).toContain('Mortgage</button>')
    expect(markup).toContain('Settle debt — $100')
  })
})

describe('Debt building sale actions', () => {
  it('shows an enabled sale action for the debtor during another player’s turn', () => {
    const base = createGame(['Ann', 'Bob'])
    const baltic = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const mediterranean = SPACES.findIndex((space) => space.name === 'Mediterranean Avenue')
    const game: GameState = {
      ...base,
      current: 1,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 100 },
      owners: { [baltic]: 0, [mediterranean]: 0 },
      buildings: { [baltic]: 1 },
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 0 } : player),
    }
    const markup = renderPanel(game, false)
    const label = 'Sell building — $25'
    const labelIndex = markup.indexOf(label)
    expect(labelIndex).toBeGreaterThanOrEqual(0)
    const buttonStart = markup.lastIndexOf('<button', labelIndex)
    const buttonEnd = markup.indexOf('</button>', labelIndex)
    expect(markup.slice(buttonStart, buttonEnd)).not.toContain('disabled')
  })
})


describe('Visible dice results', () => {
  it('shows both individual dice and their total after a normal roll', () => {
    const game = { ...createGame(['Ann', 'Bob']), dice: [2, 5] as const }
    const markup = renderPanel(game, false)
    expect(markup).toContain('aria-label="Dice rolled: 2 and 5, total 7"')
    expect(markup).toContain('aria-hidden="true">5')
    expect(markup).toContain('= 7')
  })

  it('shows both dice for a failed Jail attempt', () => {
    const game = {
      ...createGame(['Ann', 'Bob']),
      phase: 'jail' as const,
      dice: [1, 4] as const,
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('aria-label="Dice rolled: 1 and 4, total 5"')
    expect(markup).toContain('aria-hidden="true">4')
    expect(markup).toContain('= 5')
  })
})

describe('GamePanel property auction', () => {
  const auctionGame = (currentBidderId: number | null = 0, currentBid = 0): GameState => {
    const base = createGame(['Ann', 'Bob', 'Cara'])
    return {
      ...base,
      phase: 'auction',
      auction: {
        propertyIndex: SPACES.findIndex((space) => space.name === 'Baltic Avenue'),
        participants: [
          { playerId: 0, status: 'active' },
          { playerId: 1, status: 'active' },
          { playerId: 2, status: 'dropped' },
        ],
        turnOrder: [0, 1, 2],
        currentBidderId,
        currentBid,
        highestBidderId: currentBid > 0 ? 1 : null,
      },
      players: base.players.map((player) => player.id === 1
        ? { ...player, cash: 1200 }
        : player.id === 2 ? { ...player, cash: 900 } : player),
    }
  }

  it('presents the property, offer, leader, next bidder, cash and participant statuses', () => {
    const markup = renderPanel(auctionGame(0, 75), false)

    expect(markup).toContain('Property auction')
    expect(markup).toContain('Baltic Avenue')
    expect(markup).toContain('Current offer</dt><dd>$75')
    expect(markup).toContain('Leading bidder</dt><dd>Bob')
    expect(markup).toContain('Current participant</dt><dd>Ann')
    expect(markup).toContain('Available cash</dt><dd>$1,500')
    expect(markup).toContain('Withdrawn')
    expect(markup).toContain('Pass the device to Ann')
  })


  it('identifies a bankruptcy auction, mortgage interest, remaining queue and next participant', () => {
    const base = auctionGame(0, 75)
    const propertyIndex = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const game: GameState = {
      ...base,
      bankAuctionQueue: { propertyIndices: [SPACES.findIndex((space) => space.name === 'Park Place')], resumePhase: 'roll' },
      mortgaged: [propertyIndex],
    }

    const markup = renderPanel(game, false, true)

    expect(markup).toContain('Bankruptcy property auction')
    expect(markup).toContain('Bank auction — more properties will be auctioned after this one (1 remaining)')
    expect(markup).toContain('Mortgage retained on transfer. Winner must immediately pay $3 interest to the bank.')
    expect(markup).toContain('Current participant</dt><dd>Ann')
    expect(markup).toContain('Next participant</dt><dd>Bob')
    expect(markup).toContain('data-auction-kind="bankruptcy"')
  })

  it('shows the final bank auction in the queue without claiming more properties remain', () => {
    const game: GameState = {
      ...auctionGame(0, 0),
      bankAuctionQueue: { propertyIndices: [], resumePhase: 'endTurn' },
    }

    const markup = renderPanel(game, false, true)

    expect(markup).toContain('Bankruptcy property auction')
    expect(markup).toContain('Bank auction — final property in this queue')
    expect(markup).not.toContain('remaining)')
  })

  it('provides labelled, mobile-friendly numeric bidding controls and disables invalid offers', () => {
    const markup = renderPanel(auctionGame(0, 100), false)

    expect(markup).toContain('for="auction-bid"')
    expect(markup).toContain('inputMode="numeric"')
    expect(markup).toContain('min="101"')
    expect(markup).toContain('max="1500"')
    expect(markup).toContain('disabled="">Raise offer</button>')
    expect(markup).toContain('Drop out')
  })

  it('blocks invalid submissions and sends a valid bid for the acting participant', () => {
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    const values: unknown[] = []
    let stateIndex = 0
    vi.mocked(useState).mockImplementation(((initial: unknown) => {
      const index = stateIndex++
      values[index] ??= initial
      return [
        values[index],
        (next: unknown) => { values[index] = typeof next === 'function' ? next(values[index]) : next },
      ]
    }) as unknown as typeof useState)

    const onAuctionBid = vi.fn()
    const onAuctionDropOut = vi.fn()
    const render = () => {
      stateIndex = 0
      return GamePanel({
        game: auctionGame(1, 75),
        spaceName: 'Baltic Avenue',
        canBuy: false,
        canPayBail: false,
        canPayDebt: false,
        canUseJailCard: false,
        onRoll: vi.fn(),
        onPayBail: vi.fn(),
        onPayDebt: vi.fn(),
        onDeclareBankruptcy: vi.fn(),
        onUseJailCard: vi.fn(),
        onRollForDoubles: vi.fn(),
        onBuy: vi.fn(),
        onPass: vi.fn(),
        onAuctionBid,
        onAuctionDropOut,
        onEndTurn: vi.fn(),
        onMortgage: vi.fn(),
        onUnmortgage: vi.fn(),
        onBuildHouse: vi.fn(),
        onBuildHotel: vi.fn(),
        onSellBuilding: vi.fn(),
        onNewGame: vi.fn(),
        onRestart: vi.fn(),
      })
    }

    try {
      const tree = render()
      const bidInput = findElement(tree, (element) => element.type === 'input' && element.props.id === 'auction-bid')
      const form = findElement(tree, (element) => element.type === 'form')
      expect(bidInput).toBeDefined()
      expect(form).toBeDefined()

      bidInput?.props.onChange?.({ target: { value: '75' } } as never)
      findElement(render(), (element) => element.type === 'form')?.props.onSubmit?.({ preventDefault: vi.fn() } as never)
      expect(onAuctionBid).not.toHaveBeenCalled()

      findElement(render(), (element) => element.type === 'input' && element.props.id === 'auction-bid')
        ?.props.onChange?.({ target: { value: '1201' } } as never)
      findElement(render(), (element) => element.type === 'form')?.props.onSubmit?.({ preventDefault: vi.fn() } as never)
      expect(onAuctionBid).not.toHaveBeenCalled()

      findElement(render(), (element) => element.type === 'input' && element.props.id === 'auction-bid')
        ?.props.onChange?.({ target: { value: '120' } } as never)
      findElement(render(), (element) => element.type === 'form')?.props.onSubmit?.({ preventDefault: vi.fn() } as never)
      expect(onAuctionBid).toHaveBeenCalledWith(1, 120)
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('routes drop-out to the current bidder and changes the displayed participant when state advances', () => {
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    vi.mocked(useState).mockImplementation(((initial: unknown) => [initial, vi.fn()]) as unknown as typeof useState)
    const onAuctionBid = vi.fn()
    const onAuctionDropOut = vi.fn()
    const game = auctionGame(1, 75)
    try {
      const tree = GamePanel({
      game,
      spaceName: 'Baltic Avenue',
      canBuy: false,
      canPayBail: false,
      canPayDebt: false,
      canUseJailCard: false,
      onRoll: vi.fn(),
      onPayBail: vi.fn(),
      onPayDebt: vi.fn(),
      onDeclareBankruptcy: vi.fn(),
      onUseJailCard: vi.fn(),
      onRollForDoubles: vi.fn(),
      onBuy: vi.fn(),
      onPass: vi.fn(),
      onAuctionBid,
      onAuctionDropOut,
      onEndTurn: vi.fn(),
      onMortgage: vi.fn(),
      onUnmortgage: vi.fn(),
      onBuildHouse: vi.fn(),
      onBuildHotel: vi.fn(),
      onSellBuilding: vi.fn(),
      onNewGame: vi.fn(),
      onRestart: vi.fn(),
    })
    const dropButton = findElement(tree, (element) =>
      element.type === 'button' && element.props.children === 'Drop out',
    )

      dropButton?.props.onClick?.()
      expect(onAuctionDropOut).toHaveBeenCalledWith(1)
      expect(renderPanel(auctionGame(0, 75), false)).toContain('Current participant</dt><dd>Ann')
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('announces when no bidder action remains instead of showing active controls', () => {
    const markup = renderPanel(auctionGame(null, 50), false)

    expect(markup).toContain('The auction has no remaining bidder actions.')
    expect(markup).not.toContain('Raise offer')
    expect(markup).not.toContain('Drop out')
  })
})


describe('mobile gameplay sheets', () => {
  it('exposes auction and debt as labelled modal workflows with their primary actions', () => {
    const base = createGame(['Ann', 'Bob'])
    const auction: GameState = {
      ...base,
      phase: 'auction',
      auction: {
        propertyIndex: SPACES.findIndex((space) => space.name === 'Baltic Avenue'),
        participants: [{ playerId: 0, status: 'active' }, { playerId: 1, status: 'active' }],
        turnOrder: [0, 1], currentBidderId: 0, currentBid: 0, highestBidderId: null,
      },
    }
    const auctionMarkup = renderPanel(auction, false)
    expect(auctionMarkup).toContain('data-game-sheet="auction"')
    expect(auctionMarkup).toContain('role="dialog" aria-modal="true"')
    expect(auctionMarkup).toContain('tabindex="-1" data-game-sheet="auction"')
    expect(auctionMarkup).toContain('Raise offer')

    const debt: GameState = {
      ...base,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 100 },
    }
    const debtMarkup = renderPanel(debt, false)
    expect(debtMarkup).toContain('data-game-sheet="debt"')
    expect(debtMarkup).toContain('role="dialog" aria-modal="true"')
    expect(debtMarkup).toContain('tabindex="-1" data-game-sheet="debt"')
    expect(debtMarkup).toContain('Settle debt — $100')
    expect(debtMarkup).toContain('Declare bankruptcy')
  })

  it('keeps the trade form available on desktop and provides an explicit mobile sheet trigger', () => {
    const markup = renderPanel(createGame(['Ann', 'Bob']), false)
    expect(markup).toContain('class="panel__trade-launch"')
    expect(markup).toContain('data-game-sheet="trade-create"')
    expect(markup).toContain('data-sheet-open="false"')
    expect(markup).toContain('Review and send offer')
  })

  it('shows a private handover gate before exposing trade details or actions', () => {
    const game = {
      ...createGame(['Ann', 'Bob']),
      phase: 'trade' as const,
      trade: {
        proposerId: 0, recipientId: 1,
        offer: { cash: 125, properties: [], jailFreeCards: [] },
        request: { cash: 75, properties: [], jailFreeCards: [] },
        resumePhase: 'roll' as const,
      },
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('data-game-sheet="trade-confirmation"')
    expect(markup).toContain('role="dialog" aria-modal="true"')
    expect(markup).toContain('tabindex="-1" data-game-sheet="trade-confirmation"')
    expect(markup).toContain('data-dialog-initial-focus')
    expect(markup).toContain('data-trade-private="true"')
    expect(markup).toContain('Bob — Continue')
    expect(markup).not.toContain('Cash: $125')
    expect(markup).not.toContain('Cash: $75')
    expect(markup).not.toContain('Accept trade')
    expect(markup).not.toContain('Reject trade')
  })
})

describe('player trade interface', () => {
  const baltic = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
  const boardwalk = SPACES.findIndex((space) => space.name === 'Boardwalk')

  function pendingTrade(phase: 'trade' | 'debt' = 'trade'): GameState {
    const base = createGame(['Ann', 'Bob'])
    return {
      ...base,
      phase,
      trade: phase === 'trade' ? {
        proposerId: 0,
        recipientId: 1,
        offer: { cash: 125, properties: [baltic], jailFreeCards: ['chance'] },
        request: { cash: 75, properties: [boardwalk], jailFreeCards: ['communityChest'] },
        resumePhase: 'roll',
      } : null,
      owners: { [baltic]: 0, [boardwalk]: 1 },
      players: base.players.map((player) => player.id === 0
        ? { ...player, jailFreeCards: ['chance'] as const }
        : { ...player, jailFreeCards: ['communityChest'] as const }),
      debt: phase === 'debt' ? { debtorId: 0, creditorId: 1, amount: 200 } : null,
    }
  }

  it('keeps a pending human trade proposal out of the persistent log until handover', () => {
    const base = pendingTrade()
    const proposal = {
      id: 2,
      turn: 1,
      actorId: 0,
      type: 'trade',
      action: 'proposed',
      proposerId: 0,
      recipientId: 1,
      offer: { cash: 125, properties: [baltic], jailFreeCards: ['chance'] },
      request: { cash: 75, properties: [boardwalk], jailFreeCards: ['communityChest'] },
    } as unknown as NonNullable<GameState['events']>[number]
    const markup = renderPanel({ ...base, events: [...(base.events ?? []), proposal] }, false)
    expect(markup).toContain('Game log')
    expect(markup).not.toContain('proposed')
    expect(markup).not.toContain('Cash: $125')
    expect(markup).not.toContain('Cash: $75')
    expect(markup).not.toContain('Baltic Avenue')
    expect(markup).not.toContain('Boardwalk')
  })

  it('keeps offer values, properties and cards out of the DOM until the recipient takes control', () => {
    const markup = renderPanel(pendingTrade(), false)
    expect(markup).toContain('Trade offer — pass the device')
    expect(markup).toContain('Give the device to <strong>Bob</strong>')
    expect(markup).toContain('data-trade-private="true"')
    expect(markup).not.toContain('Ann gives')
    expect(markup).not.toContain('Bob gives')
    expect(markup).not.toContain('Cash: $125')
    expect(markup).not.toContain('Baltic Avenue')
    expect(markup).not.toContain('Chance')
    expect(markup).not.toContain('Cash: $75')
    expect(markup).not.toContain('Boardwalk')
    expect(markup).not.toContain('Community Chest')
  })

  it('skips the private handover gate when the receiving player is computer-controlled', () => {
    const baseGame = pendingTrade()
    const game = { ...baseGame, players: baseGame.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const } : player) }
    const markup = renderPanel(game, false)
    expect(markup).not.toContain('data-trade-private="true"')
    expect(markup).not.toContain('Give the device to')
    expect(markup).toContain('Ann gives')
    expect(markup).toContain('Bob gives')
    expect(markup).toContain('Cash: $125')
    expect(markup).toContain('Cash: $75')
    expect(markup).toContain('The computer is evaluating the offer')
    expect(markup).not.toContain('Accept trade')
    expect(markup).not.toContain('Reject trade')
  })

  it('keeps bot-originated offers private until the human recipient takes the device', () => {
    const baseGame = pendingTrade()
    const game = {
      ...baseGame,
      players: baseGame.players.map((player) => player.id === 0
        ? { ...player, controller: 'computer' as const }
        : player),
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('Trade offer — pass the device')
    expect(markup).toContain('Give the device to <strong>Bob</strong>')
    expect(markup).toContain('data-trade-private="true"')
    expect(markup).not.toContain('Cash: $125')
    expect(markup).not.toContain('Accept trade')
  })

  it('renders both sides only after the recipient handover state is revealed', () => {
    const game = pendingTrade()
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    vi.mocked(useState).mockImplementation(((initial: unknown) => [
      initial === null ? game.trade : initial,
      vi.fn(),
    ]) as unknown as typeof useState)
    try {
      const props = {
        game, spaceName: 'GO', canBuy: false, canPayBail: false, canPayDebt: false, canUseJailCard: false,
        onRoll: vi.fn(), onPayBail: vi.fn(), onPayDebt: vi.fn(), onDeclareBankruptcy: vi.fn(),
        onUseJailCard: vi.fn(), onRollForDoubles: vi.fn(), onBuy: vi.fn(), onPass: vi.fn(),
        onAuctionBid: vi.fn(), onAuctionDropOut: vi.fn(), onEndTurn: vi.fn(),
        onMortgage: vi.fn(), onUnmortgage: vi.fn(), onBuildHouse: vi.fn(), onBuildHotel: vi.fn(),
        onSellBuilding: vi.fn(), onAcceptTrade: vi.fn(), onRejectTrade: vi.fn(), onNewGame: vi.fn(), onRestart: vi.fn(),
      }
      const revealedMarkup = renderToStaticMarkup(React.createElement(GamePanel, props))
      expect(revealedMarkup).toContain('Ann gives')
      expect(revealedMarkup).toContain('Bob gives')
      expect(revealedMarkup).toContain('Cash: $125')
      expect(revealedMarkup).toContain('Baltic Avenue')
      expect(revealedMarkup).toContain('Chance')
      expect(revealedMarkup).toContain('Cash: $75')
      expect(revealedMarkup).toContain('Boardwalk')
      expect(revealedMarkup).toContain('Community Chest')
      expect(revealedMarkup).toContain('Accept trade')
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('provides labelled accept and decline actions for keyboard and assistive technology', () => {
    const game = pendingTrade()
    const onAcceptTrade = vi.fn()
    const onRejectTrade = vi.fn()
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    vi.mocked(useState).mockImplementation(((initial: unknown) => [initial === null ? game.trade : initial, vi.fn()]) as unknown as typeof useState)
    try {
      const tree = GamePanel({
      game, spaceName: 'GO', canBuy: false, canPayBail: false, canPayDebt: false, canUseJailCard: false,
      onRoll: vi.fn(), onPayBail: vi.fn(), onPayDebt: vi.fn(), onDeclareBankruptcy: vi.fn(),
      onUseJailCard: vi.fn(), onRollForDoubles: vi.fn(), onBuy: vi.fn(), onPass: vi.fn(),
      onAuctionBid: vi.fn(), onAuctionDropOut: vi.fn(), onEndTurn: vi.fn(),
      onMortgage: vi.fn(), onUnmortgage: vi.fn(), onBuildHouse: vi.fn(), onBuildHotel: vi.fn(),
        onSellBuilding: vi.fn(), onAcceptTrade, onRejectTrade, onNewGame: vi.fn(), onRestart: vi.fn(),
      })
    const dialog = findElement(tree, (element) => element.type === 'section' && element.props.role === 'dialog')
    expect(dialog?.props['aria-modal']).toBe('true')
    const accept = findElement(tree, (element) => element.type === 'button' && element.props.children === 'Accept trade')
    const decline = findElement(tree, (element) => element.type === 'button' && element.props.children === 'Reject trade')
    expect(accept).toBeDefined()
    expect(decline).toBeDefined()
    accept?.props.onClick()
    decline?.props.onClick()
      expect(onAcceptTrade).toHaveBeenCalledOnce()
      expect(onRejectTrade).toHaveBeenCalledOnce()
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('offers trade creation during debt and identifies the debtor assets', () => {
    const markup = renderPanel(pendingTrade('debt'), false)
    expect(markup).toContain('Propose trade')
    expect(markup).toContain('Choose a player')
    expect(markup).toContain('Cash (available: $1,500)')
    expect(markup).toContain('Baltic Avenue')
    expect(markup).not.toContain('Boardwalk</label>')
  })

  it('renders an accessible, responsive offer form with both asset directions', () => {
    const markup = renderPanel(createGame(['Ann', 'Bob']), false)
    expect(markup).toContain('aria-labelledby="trade-create-heading"')
    expect(markup).toContain('for="trade-recipient"')
    expect(markup).toContain('for="trade-offer-cash"')
    expect(markup).toContain('for="trade-request-cash"')
    expect(markup).toContain('You give')
    expect(markup).toContain('You receive')
    expect(markup).toContain('Review and send offer')
  })
})


describe('edition-aware currency in GamePanel controls and panels', () => {
  it.each([
    { editionId: 'usa', cash: '$1,234', price: '$60', mortgage: '$30', house: '$50' },
    { editionId: 'europe', cash: '1.234 €', price: '60 €', mortgage: '30 €', house: '50 €' },
    { editionId: 'poland', cash: '1 234 zł', price: '60 zł', mortgage: '30 zł', house: '50 zł' },
  ])('formats player balances and property action amounts for the $editionId edition without duplicate symbols', ({
    editionId, cash, price, mortgage, house,
  }) => {
    const base = createGame(['Ann', 'Bob'], { editionId })
    const game: GameState = {
      ...base,
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 1234 } : player),
      owners: { 1: 0, 3: 0 },
    }

    const markup = renderPanel(game, false)

    expect(markup).toContain(`<strong>Ann</strong> — ${cash}`)
    expect(markup).toContain(`<dt>Purchase price:</dt><dd>${price}</dd>`)
    expect(markup).toContain(`<dt>Mortgage value:</dt><dd>${mortgage}</dd>`)
    expect(markup).toContain(`Build house — ${house}`)
    expect(markup).not.toContain(`${cash.replace(/[0-9., ]/g, '')}${cash}`)
  })
})


describe('mobile action bar phase coverage', () => {
  it.each([
    ['roll', 'Roll dice'],
    ['jail', ''],
    ['decision', ''],
    ['endTurn', 'End turn'],
    ['auction', 'Raise offer'],
    ['debt', 'Settle debt'],
    ['trade', ''],
    ['gameOver', ''],
  ] as const)('renders the primary mobile action for the %s phase', (phase, expectedAction) => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      phase,
      debt: phase === 'debt' ? { debtorId: 0, creditorId: 1, amount: 100 } : null,
      auction: phase === 'auction' ? {
        propertyIndex: 1,
        participants: [{ playerId: 0, status: 'active' }, { playerId: 1, status: 'active' }],
        turnOrder: [0, 1], currentBidderId: 1, currentBid: 0, highestBidderId: null,
      } : null,
      trade: phase === 'trade' ? {
        proposerId: 0, recipientId: 1,
        offer: { cash: 0, properties: [], jailFreeCards: [] },
        request: { cash: 0, properties: [], jailFreeCards: [] },
        resumePhase: 'roll',
      } : null,
    }
    const markup = renderPanel(game, false)
    const actionBar = markup.slice(markup.indexOf('class="mobile-action-bar"'), markup.indexOf('<div class="panel__actions"'))
    expect(actionBar).toContain('role="region"')
    if (expectedAction) {
      expect(actionBar).toContain(expectedAction)
    } else {
      expect(actionBar).not.toContain('<button')
    }
  })
})

describe('computer player presentation', () => {
  it.each([
    ['en', 'Computer', 'Normal'],
    ['pl', 'Komputer', 'Normalny'],
    ['es', 'Ordenador', 'Normal'],
  ] as const)('labels computer players and their difficulty in the Players panel in %s', (language, label, difficulty) => {
    const baseGame = createGame(['Human', 'Bot'])
    const game = { ...baseGame, players: baseGame.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const, difficulty: 'normal' as const } : player) }
    const markup = renderPanel(game, false, false, language)
    expect(markup).toContain(label)
    expect(markup).toContain('🤖')
    expect(markup).toContain('aria-label=')
    expect(markup).toContain('Bot')
    expect(markup).toContain(difficulty)
  })

  it.each([
    ['en', 'Easy', 'Normal', 'Hard'],
    ['pl', 'Łatwy', 'Normalny', 'Trudny'],
    ['es', 'Fácil', 'Normal', 'Difícil'],
  ] as const)('shows every computer difficulty in the Players panel in %s', (language, easy, normal, hard) => {
    for (const [difficulty, label] of [['easy', easy], ['normal', normal], ['hard', hard]] as const) {
      const baseGame = createGame(['Human', 'Bot'])
      const game = {
        ...baseGame,
        players: baseGame.players.map((player) => player.id === 1
          ? { ...player, controller: 'computer' as const, difficulty }
          : player),
      }
      expect(renderPanel(game, false, false, language)).toContain(label)
    }
  })

  it.each(['usa', 'europe', 'poland'] as const)('shows computer status in the Players panel on the %s edition', (editionId) => {
    for (const [language, label] of [['en', 'Computer'], ['pl', 'Komputer'], ['es', 'Ordenador']] as const) {
      const baseGame = createGame(['Human', 'Bot'], { editionId })
      const game = { ...baseGame, players: baseGame.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const } : player) }
      const markup = renderPanel(game, false, false, language)
      expect(markup).toContain('🤖')
      expect(markup).toContain(label)
      expect(markup).toContain('Bot')
    }
  })
})


describe('Stage 41 navigation state and panel content', () => {
  it('marks the correct active player after a turn change without hiding secondary panels', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      current: 1,
      phase: 'roll',
      owners: { 1: 0, 3: 1 },
    }
    const tree = GamePanel({
      game, spaceName: 'Mediterranean Avenue', canBuy: false,
      canPayBail: false, canPayDebt: false, canUseJailCard: false,
      onRoll: vi.fn(), onPayBail: vi.fn(), onPayDebt: vi.fn(), onDeclareBankruptcy: vi.fn(),
      onUseJailCard: vi.fn(), onRollForDoubles: vi.fn(), onBuy: vi.fn(), onPass: vi.fn(),
      onAuctionBid: vi.fn(), onAuctionDropOut: vi.fn(), onEndTurn: vi.fn(),
      onMortgage: vi.fn(), onUnmortgage: vi.fn(), onBuildHouse: vi.fn(), onBuildHotel: vi.fn(),
      onSellBuilding: vi.fn(), onNewGame: vi.fn(), onRestart: vi.fn(),
    })
    const players = findElement(tree, (element) => element.props.id === 'mobile-players-panel')
    const properties = findElement(tree, (element) => element.props.id === 'mobile-properties-panel')
    const log = findElement(tree, (element) => element.props.id === 'mobile-log-panel')
    const activePlayer = findElement(players, (element) =>
      element.type === 'li' && element.props['aria-current'] === 'true',
    )
    expect(activePlayer).toBeDefined()
    expect(activePlayer?.props.children).toEqual(expect.anything())
    expect(findElement(activePlayer, (element) => element.type === 'strong')?.props.children).toBe('Bob')
    expect(findElement(properties, (element) => element.type === 'strong' && element.props.children === 'Mediterranean Avenue')).toBeUndefined()
    expect(findElement(properties, (element) => element.type === 'strong' && element.props.children === 'Baltic Avenue')).toBeDefined()
    expect(log).toBeDefined()
  })

  it('keeps the existing player list, owned-property summary and event history available through navigation', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      owners: { 1: 0 },
      events: [
        ...(base.events ?? []),
        { id: 2, turn: 1, actorId: 0, type: 'propertyPurchased', propertyIndex: 1, price: 60 },
      ],
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('id="mobile-players-panel"')
    expect(markup).toContain('Ann')
    expect(markup).toContain('Mediterranean Avenue')
    expect(markup).toContain('id="mobile-properties-panel"')
    expect(markup).toContain('id="mobile-log-panel"')
    expect(markup).toContain('Ann bought Mediterranean Avenue for $60')
  })
})


describe('Stage 41 mandatory contextual decisions', () => {
  it('presents property purchase and pass as a focused mandatory dialog', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      phase: 'decision',
      players: base.players.map((player) => player.id === 0 ? { ...player, position: 5 } : player),
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('data-game-sheet="purchase"')
    expect(markup).toContain('role="dialog"')
    expect(markup).toContain('aria-modal="true"')
    expect(markup).toContain('Reading Railroad')
    expect(markup).toContain('Buy property')
    expect(markup).toContain('Pass')
    expect(markup).not.toContain('class="panel__message"')
  })

  it('presents jail choices as a mandatory dialog and removes duplicate inline actions', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      phase: 'jail',
      players: base.players.map((player) => player.id === 0 ? { ...player, inJail: true } : player),
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('data-game-sheet="jail"')
    expect(markup).toContain('role="dialog"')
    expect(markup).toContain('aria-modal="true"')
    expect(markup).toContain('Pay bail')
    expect(markup).toContain('Roll for doubles')
    expect(markup.match(/Pay bail/g)?.length).toBe(1)
  })

  it('presents final standings and New game inside a focused game-over dialog', () => {
    const game: GameState = { ...createGame(['Ann', 'Bob']), phase: 'gameOver', winnerId: 0 }
    const markup = renderPanel(game, false)
    expect(markup).toContain('class="panel__game-over contextual-decision mobile-game-sheet"')
    expect(markup).toContain('role="dialog"')
    expect(markup).toContain('aria-modal="true"')
    expect(markup).toContain('Final standings')
    expect(markup).toContain('New game')
  })

  it('keeps auction, debt and trade as modal decisions with dialog semantics', () => {
    const base = createGame(['Ann', 'Bob'])
    const auction: GameState = {
      ...base,
      phase: 'auction',
      auction: {
        propertyIndex: 1,
        participants: [{ playerId: 0, status: 'active' }, { playerId: 1, status: 'active' }],
        turnOrder: [0, 1],
        currentBidderId: 0,
        currentBid: 0,
        highestBidderId: null,
      },
    }
    expect(renderPanel(auction, false)).toContain('data-game-sheet="auction"')
    expect(renderPanel(auction, false)).toContain('aria-modal="true"')

    const debt: GameState = {
      ...base,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 100 },
    }
    expect(renderPanel(debt, false)).toContain('data-game-sheet="debt"')
    expect(renderPanel(debt, false)).toContain('aria-modal="true"')

    const trade: GameState = {
      ...base,
      phase: 'trade',
      trade: {
        proposerId: 0, recipientId: 1,
        offer: { cash: 0, properties: [], jailFreeCards: [] },
        request: { cash: 0, properties: [], jailFreeCards: [] },
        resumePhase: 'roll',
      },
    }
    expect(renderPanel(trade, false)).toContain('data-game-sheet="trade-confirmation"')
    expect(renderPanel(trade, false)).toContain('aria-modal="true"')
    expect(renderPanel(trade, false)).toContain('data-trade-private="true"')
  })
})


  it('does not open human decision dialogs for computer-controlled turns', () => {
    const base = createGame(['Ann', 'Bot'])
    const computer = {
      ...base,
      current: 1,
      players: base.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const } : player),
    }
    expect(renderPanel({ ...computer, phase: 'decision' }, false)).not.toContain('data-game-sheet="purchase"')
    expect(renderPanel({ ...computer, phase: 'jail' }, false)).not.toContain('data-game-sheet="jail"')
  })


describe('Stage 41 localized navigation semantics', () => {
  it.each([
    ['en', 'Game panel navigation', 'Game'],
    ['pl', 'Nawigacja panelu gry', 'Gra'],
    ['es', 'Navegación del panel de juego', 'Juego'],
  ] as const)('renders translated tab names and accessible relationships in %s', (language, navigationLabel, gameLabel) => {
    const dictionary = getDictionary(language)
    const markup = renderPanel(createGame(['Ann', 'Bob']), false, false, language)

    expect(markup).toContain(`aria-label="${navigationLabel}"`)
    expect(markup).toContain(`>${gameLabel}</button>`)
    expect(markup).toContain(`>${dictionary.common.players}</button>`)
    expect(markup).toContain(`>${dictionary.common.properties}</button>`)
    expect(markup).toContain(`>${dictionary.log.title}</button>`)
    expect(markup).toContain('aria-controls="mobile-game-panel"')
    expect(markup).toContain('aria-controls="mobile-players-panel"')
    expect(markup).toContain('aria-controls="mobile-properties-panel"')
    expect(markup).toContain('aria-controls="mobile-log-panel"')
  })
})
 + cost)
    expect(markup).toContain('disabled=""')
  })

  it('enables unmortgaging when the player has exactly the required cash', () => {
    const base = createGame(['Ann', 'Bob'])
    const index = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const cost = unmortgageCost(SPACES[index] as Extract<typeof SPACES[number], { price: number }>)
    const game: GameState = {
      ...base,
      owners: { [index]: 0 },
      mortgaged: [index],
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: cost } : player),
    }
    const markup = renderPanel(game, false)
    const label = 'Unmortgage — $' + cost
    const labelIndex = markup.indexOf(label)
    const buttonStart = markup.lastIndexOf('<button', labelIndex)
    const buttonEnd = markup.indexOf('</button>', labelIndex) + '</button>'.length
    const buttonMarkup = markup.slice(buttonStart, buttonEnd)

    expect(buttonMarkup).toContain(label)
    expect(buttonMarkup).not.toContain('disabled')
  })
  it('calls the unmortgage action for the selected mortgaged property', () => {
    const base = createGame(['Ann', 'Bob'])
    const index = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const game: GameState = {
      ...base,
      owners: { [index]: 0 },
      mortgaged: [index],
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 100 } : player),
    }
    const onUnmortgage = vi.fn()
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    vi.mocked(useState).mockImplementation(((initial: unknown) => [initial, vi.fn()]) as unknown as typeof useState)
    try {
      const tree = GamePanel({
        game,
        spaceName: 'GO',
        canBuy: false,
        canPayBail: false,
        canPayDebt: false,
        canUseJailCard: false,
        onRoll: vi.fn(),
        onPayBail: vi.fn(),
        onPayDebt: vi.fn(),
        onDeclareBankruptcy: vi.fn(),
        onUseJailCard: vi.fn(),
        onRollForDoubles: vi.fn(),
        onBuy: vi.fn(),
        onPass: vi.fn(),
        onAuctionBid: vi.fn(),
        onAuctionDropOut: vi.fn(),
        onEndTurn: vi.fn(),
        onMortgage: vi.fn(),
        onUnmortgage,
        onBuildHouse: vi.fn(),
      onBuildHotel: vi.fn(),
      onSellBuilding: vi.fn(),
        onNewGame: vi.fn(),
        onRestart: vi.fn(),
      })
      const button = findElement(tree, (element) =>
        element.type === 'button' &&
        renderToStaticMarkup(element).includes('Unmortgage —'),
      )
      expect(button).toBeDefined()
      expect(button?.props.disabled).toBe(false)
      button?.props.onClick?.()
      expect(onUnmortgage).toHaveBeenCalledWith(index)
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('explains the immediate interest when mortgaged property is transferred', () => {
    const base = createGame(['Ann', 'Bob', 'Cara'])
    const index = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const game: GameState = {
      ...base,
      phase: 'endTurn',
      owners: { [index]: 0 },
      mortgaged: [index],
      bankruptcySummary: {
        debtorName: 'Bob',
        creditorName: 'Ann',
        cash: 0,
        properties: ['Baltic Avenue'],
        buildingProceeds: 0,
        jailFreeCards: [],
      },
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('immediately charged $3 in 10% mortgage interest')
    expect(markup).toContain('remain mortgaged')
  })
})


describe('Debt building sale controls', () => {
  it('enables selling an eligible building while the debtor resolves an obligation', () => {
    const base = createGame(['Ann', 'Bob'])
    const baltic = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const oriental = SPACES.findIndex((space) => space.name === 'Mediterranean Avenue')
    const game: GameState = {
      ...base,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 100 },
      owners: { [baltic]: 0, [oriental]: 0 },
      buildings: { [baltic]: 1 },
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 0 } : player),
    }
    const markup = renderPanel(game, false)
    const saleLabelIndex = markup.indexOf('Sell building — $25')
    const saleButtonStart = markup.lastIndexOf('<button', saleLabelIndex)
    const saleButtonEnd = markup.indexOf('</button>', saleLabelIndex) + '</button>'.length
    const saleButton = markup.slice(saleButtonStart, saleButtonEnd)
    expect(saleButton).toBeDefined()
    expect(saleButton).not.toContain("disabled")
    expect(markup).toContain('Mortgage</button>')
    expect(markup).toContain('Settle debt — $100')
  })
})

describe('Debt building sale actions', () => {
  it('shows an enabled sale action for the debtor during another player’s turn', () => {
    const base = createGame(['Ann', 'Bob'])
    const baltic = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const mediterranean = SPACES.findIndex((space) => space.name === 'Mediterranean Avenue')
    const game: GameState = {
      ...base,
      current: 1,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 100 },
      owners: { [baltic]: 0, [mediterranean]: 0 },
      buildings: { [baltic]: 1 },
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 0 } : player),
    }
    const markup = renderPanel(game, false)
    const label = 'Sell building — $25'
    const labelIndex = markup.indexOf(label)
    expect(labelIndex).toBeGreaterThanOrEqual(0)
    const buttonStart = markup.lastIndexOf('<button', labelIndex)
    const buttonEnd = markup.indexOf('</button>', labelIndex)
    expect(markup.slice(buttonStart, buttonEnd)).not.toContain('disabled')
  })
})


describe('Visible dice results', () => {
  it('shows both individual dice and their total after a normal roll', () => {
    const game = { ...createGame(['Ann', 'Bob']), dice: [2, 5] as const }
    const markup = renderPanel(game, false)
    expect(markup).toContain('aria-label="Dice rolled: 2 and 5, total 7"')
    expect(markup).toContain('aria-hidden="true">5')
    expect(markup).toContain('= 7')
  })

  it('shows both dice for a failed Jail attempt', () => {
    const game = {
      ...createGame(['Ann', 'Bob']),
      phase: 'jail' as const,
      dice: [1, 4] as const,
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('aria-label="Dice rolled: 1 and 4, total 5"')
    expect(markup).toContain('aria-hidden="true">4')
    expect(markup).toContain('= 5')
  })
})

describe('GamePanel property auction', () => {
  const auctionGame = (currentBidderId: number | null = 0, currentBid = 0): GameState => {
    const base = createGame(['Ann', 'Bob', 'Cara'])
    return {
      ...base,
      phase: 'auction',
      auction: {
        propertyIndex: SPACES.findIndex((space) => space.name === 'Baltic Avenue'),
        participants: [
          { playerId: 0, status: 'active' },
          { playerId: 1, status: 'active' },
          { playerId: 2, status: 'dropped' },
        ],
        turnOrder: [0, 1, 2],
        currentBidderId,
        currentBid,
        highestBidderId: currentBid > 0 ? 1 : null,
      },
      players: base.players.map((player) => player.id === 1
        ? { ...player, cash: 1200 }
        : player.id === 2 ? { ...player, cash: 900 } : player),
    }
  }

  it('presents the property, offer, leader, next bidder, cash and participant statuses', () => {
    const markup = renderPanel(auctionGame(0, 75), false)

    expect(markup).toContain('Property auction')
    expect(markup).toContain('Baltic Avenue')
    expect(markup).toContain('Current offer</dt><dd>$75')
    expect(markup).toContain('Leading bidder</dt><dd>Bob')
    expect(markup).toContain('Current participant</dt><dd>Ann')
    expect(markup).toContain('Available cash</dt><dd>$1,500')
    expect(markup).toContain('Withdrawn')
    expect(markup).toContain('Pass the device to Ann')
  })


  it('identifies a bankruptcy auction, mortgage interest, remaining queue and next participant', () => {
    const base = auctionGame(0, 75)
    const propertyIndex = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const game: GameState = {
      ...base,
      bankAuctionQueue: { propertyIndices: [SPACES.findIndex((space) => space.name === 'Park Place')], resumePhase: 'roll' },
      mortgaged: [propertyIndex],
    }

    const markup = renderPanel(game, false, true)

    expect(markup).toContain('Bankruptcy property auction')
    expect(markup).toContain('Bank auction — more properties will be auctioned after this one (1 remaining)')
    expect(markup).toContain('Mortgage retained on transfer. Winner must immediately pay $3 interest to the bank.')
    expect(markup).toContain('Current participant</dt><dd>Ann')
    expect(markup).toContain('Next participant</dt><dd>Bob')
    expect(markup).toContain('data-auction-kind="bankruptcy"')
  })

  it('shows the final bank auction in the queue without claiming more properties remain', () => {
    const game: GameState = {
      ...auctionGame(0, 0),
      bankAuctionQueue: { propertyIndices: [], resumePhase: 'endTurn' },
    }

    const markup = renderPanel(game, false, true)

    expect(markup).toContain('Bankruptcy property auction')
    expect(markup).toContain('Bank auction — final property in this queue')
    expect(markup).not.toContain('remaining)')
  })

  it('provides labelled, mobile-friendly numeric bidding controls and disables invalid offers', () => {
    const markup = renderPanel(auctionGame(0, 100), false)

    expect(markup).toContain('for="auction-bid"')
    expect(markup).toContain('inputMode="numeric"')
    expect(markup).toContain('min="101"')
    expect(markup).toContain('max="1500"')
    expect(markup).toContain('disabled="">Raise offer</button>')
    expect(markup).toContain('Drop out')
  })

  it('blocks invalid submissions and sends a valid bid for the acting participant', () => {
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    const values: unknown[] = []
    let stateIndex = 0
    vi.mocked(useState).mockImplementation(((initial: unknown) => {
      const index = stateIndex++
      values[index] ??= initial
      return [
        values[index],
        (next: unknown) => { values[index] = typeof next === 'function' ? next(values[index]) : next },
      ]
    }) as unknown as typeof useState)

    const onAuctionBid = vi.fn()
    const onAuctionDropOut = vi.fn()
    const render = () => {
      stateIndex = 0
      return GamePanel({
        game: auctionGame(1, 75),
        spaceName: 'Baltic Avenue',
        canBuy: false,
        canPayBail: false,
        canPayDebt: false,
        canUseJailCard: false,
        onRoll: vi.fn(),
        onPayBail: vi.fn(),
        onPayDebt: vi.fn(),
        onDeclareBankruptcy: vi.fn(),
        onUseJailCard: vi.fn(),
        onRollForDoubles: vi.fn(),
        onBuy: vi.fn(),
        onPass: vi.fn(),
        onAuctionBid,
        onAuctionDropOut,
        onEndTurn: vi.fn(),
        onMortgage: vi.fn(),
        onUnmortgage: vi.fn(),
        onBuildHouse: vi.fn(),
        onBuildHotel: vi.fn(),
        onSellBuilding: vi.fn(),
        onNewGame: vi.fn(),
        onRestart: vi.fn(),
      })
    }

    try {
      const tree = render()
      const bidInput = findElement(tree, (element) => element.type === 'input' && element.props.id === 'auction-bid')
      const form = findElement(tree, (element) => element.type === 'form')
      expect(bidInput).toBeDefined()
      expect(form).toBeDefined()

      bidInput?.props.onChange?.({ target: { value: '75' } } as never)
      findElement(render(), (element) => element.type === 'form')?.props.onSubmit?.({ preventDefault: vi.fn() } as never)
      expect(onAuctionBid).not.toHaveBeenCalled()

      findElement(render(), (element) => element.type === 'input' && element.props.id === 'auction-bid')
        ?.props.onChange?.({ target: { value: '1201' } } as never)
      findElement(render(), (element) => element.type === 'form')?.props.onSubmit?.({ preventDefault: vi.fn() } as never)
      expect(onAuctionBid).not.toHaveBeenCalled()

      findElement(render(), (element) => element.type === 'input' && element.props.id === 'auction-bid')
        ?.props.onChange?.({ target: { value: '120' } } as never)
      findElement(render(), (element) => element.type === 'form')?.props.onSubmit?.({ preventDefault: vi.fn() } as never)
      expect(onAuctionBid).toHaveBeenCalledWith(1, 120)
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('routes drop-out to the current bidder and changes the displayed participant when state advances', () => {
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    vi.mocked(useState).mockImplementation(((initial: unknown) => [initial, vi.fn()]) as unknown as typeof useState)
    const onAuctionBid = vi.fn()
    const onAuctionDropOut = vi.fn()
    const game = auctionGame(1, 75)
    try {
      const tree = GamePanel({
      game,
      spaceName: 'Baltic Avenue',
      canBuy: false,
      canPayBail: false,
      canPayDebt: false,
      canUseJailCard: false,
      onRoll: vi.fn(),
      onPayBail: vi.fn(),
      onPayDebt: vi.fn(),
      onDeclareBankruptcy: vi.fn(),
      onUseJailCard: vi.fn(),
      onRollForDoubles: vi.fn(),
      onBuy: vi.fn(),
      onPass: vi.fn(),
      onAuctionBid,
      onAuctionDropOut,
      onEndTurn: vi.fn(),
      onMortgage: vi.fn(),
      onUnmortgage: vi.fn(),
      onBuildHouse: vi.fn(),
      onBuildHotel: vi.fn(),
      onSellBuilding: vi.fn(),
      onNewGame: vi.fn(),
      onRestart: vi.fn(),
    })
    const dropButton = findElement(tree, (element) =>
      element.type === 'button' && element.props.children === 'Drop out',
    )

      dropButton?.props.onClick?.()
      expect(onAuctionDropOut).toHaveBeenCalledWith(1)
      expect(renderPanel(auctionGame(0, 75), false)).toContain('Current participant</dt><dd>Ann')
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('announces when no bidder action remains instead of showing active controls', () => {
    const markup = renderPanel(auctionGame(null, 50), false)

    expect(markup).toContain('The auction has no remaining bidder actions.')
    expect(markup).not.toContain('Raise offer')
    expect(markup).not.toContain('Drop out')
  })
})


describe('mobile gameplay sheets', () => {
  it('exposes auction and debt as labelled modal workflows with their primary actions', () => {
    const base = createGame(['Ann', 'Bob'])
    const auction: GameState = {
      ...base,
      phase: 'auction',
      auction: {
        propertyIndex: SPACES.findIndex((space) => space.name === 'Baltic Avenue'),
        participants: [{ playerId: 0, status: 'active' }, { playerId: 1, status: 'active' }],
        turnOrder: [0, 1], currentBidderId: 0, currentBid: 0, highestBidderId: null,
      },
    }
    const auctionMarkup = renderPanel(auction, false)
    expect(auctionMarkup).toContain('data-game-sheet="auction"')
    expect(auctionMarkup).toContain('role="dialog" aria-modal="true"')
    expect(auctionMarkup).toContain('tabindex="-1" data-game-sheet="auction"')
    expect(auctionMarkup).toContain('Raise offer')

    const debt: GameState = {
      ...base,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 100 },
    }
    const debtMarkup = renderPanel(debt, false)
    expect(debtMarkup).toContain('data-game-sheet="debt"')
    expect(debtMarkup).toContain('role="dialog" aria-modal="true"')
    expect(debtMarkup).toContain('tabindex="-1" data-game-sheet="debt"')
    expect(debtMarkup).toContain('Settle debt — $100')
    expect(debtMarkup).toContain('Declare bankruptcy')
  })

  it('keeps the trade form available on desktop and provides an explicit mobile sheet trigger', () => {
    const markup = renderPanel(createGame(['Ann', 'Bob']), false)
    expect(markup).toContain('class="panel__trade-launch"')
    expect(markup).toContain('data-game-sheet="trade-create"')
    expect(markup).toContain('data-sheet-open="false"')
    expect(markup).toContain('Review and send offer')
  })

  it('shows a private handover gate before exposing trade details or actions', () => {
    const game = {
      ...createGame(['Ann', 'Bob']),
      phase: 'trade' as const,
      trade: {
        proposerId: 0, recipientId: 1,
        offer: { cash: 125, properties: [], jailFreeCards: [] },
        request: { cash: 75, properties: [], jailFreeCards: [] },
        resumePhase: 'roll' as const,
      },
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('data-game-sheet="trade-confirmation"')
    expect(markup).toContain('role="dialog" aria-modal="true"')
    expect(markup).toContain('tabindex="-1" data-game-sheet="trade-confirmation"')
    expect(markup).toContain('data-dialog-initial-focus')
    expect(markup).toContain('data-trade-private="true"')
    expect(markup).toContain('Bob — Continue')
    expect(markup).not.toContain('Cash: $125')
    expect(markup).not.toContain('Cash: $75')
    expect(markup).not.toContain('Accept trade')
    expect(markup).not.toContain('Reject trade')
  })
})

describe('player trade interface', () => {
  const baltic = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
  const boardwalk = SPACES.findIndex((space) => space.name === 'Boardwalk')

  function pendingTrade(phase: 'trade' | 'debt' = 'trade'): GameState {
    const base = createGame(['Ann', 'Bob'])
    return {
      ...base,
      phase,
      trade: phase === 'trade' ? {
        proposerId: 0,
        recipientId: 1,
        offer: { cash: 125, properties: [baltic], jailFreeCards: ['chance'] },
        request: { cash: 75, properties: [boardwalk], jailFreeCards: ['communityChest'] },
        resumePhase: 'roll',
      } : null,
      owners: { [baltic]: 0, [boardwalk]: 1 },
      players: base.players.map((player) => player.id === 0
        ? { ...player, jailFreeCards: ['chance'] as const }
        : { ...player, jailFreeCards: ['communityChest'] as const }),
      debt: phase === 'debt' ? { debtorId: 0, creditorId: 1, amount: 200 } : null,
    }
  }

  it('keeps a pending human trade proposal out of the persistent log until handover', () => {
    const base = pendingTrade()
    const proposal = {
      id: 2,
      turn: 1,
      actorId: 0,
      type: 'trade',
      action: 'proposed',
      proposerId: 0,
      recipientId: 1,
      offer: { cash: 125, properties: [baltic], jailFreeCards: ['chance'] },
      request: { cash: 75, properties: [boardwalk], jailFreeCards: ['communityChest'] },
    } as unknown as NonNullable<GameState['events']>[number]
    const markup = renderPanel({ ...base, events: [...(base.events ?? []), proposal] }, false)
    expect(markup).toContain('Game log')
    expect(markup).not.toContain('proposed')
    expect(markup).not.toContain('Cash: $125')
    expect(markup).not.toContain('Cash: $75')
    expect(markup).not.toContain('Baltic Avenue')
    expect(markup).not.toContain('Boardwalk')
  })

  it('keeps offer values, properties and cards out of the DOM until the recipient takes control', () => {
    const markup = renderPanel(pendingTrade(), false)
    expect(markup).toContain('Trade offer — pass the device')
    expect(markup).toContain('Give the device to <strong>Bob</strong>')
    expect(markup).toContain('data-trade-private="true"')
    expect(markup).not.toContain('Ann gives')
    expect(markup).not.toContain('Bob gives')
    expect(markup).not.toContain('Cash: $125')
    expect(markup).not.toContain('Baltic Avenue')
    expect(markup).not.toContain('Chance')
    expect(markup).not.toContain('Cash: $75')
    expect(markup).not.toContain('Boardwalk')
    expect(markup).not.toContain('Community Chest')
  })

  it('skips the private handover gate when the receiving player is computer-controlled', () => {
    const baseGame = pendingTrade()
    const game = { ...baseGame, players: baseGame.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const } : player) }
    const markup = renderPanel(game, false)
    expect(markup).not.toContain('data-trade-private="true"')
    expect(markup).not.toContain('Give the device to')
    expect(markup).toContain('Ann gives')
    expect(markup).toContain('Bob gives')
    expect(markup).toContain('Cash: $125')
    expect(markup).toContain('Cash: $75')
    expect(markup).toContain('The computer is evaluating the offer')
    expect(markup).not.toContain('Accept trade')
    expect(markup).not.toContain('Reject trade')
  })

  it('keeps bot-originated offers private until the human recipient takes the device', () => {
    const baseGame = pendingTrade()
    const game = {
      ...baseGame,
      players: baseGame.players.map((player) => player.id === 0
        ? { ...player, controller: 'computer' as const }
        : player),
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('Trade offer — pass the device')
    expect(markup).toContain('Give the device to <strong>Bob</strong>')
    expect(markup).toContain('data-trade-private="true"')
    expect(markup).not.toContain('Cash: $125')
    expect(markup).not.toContain('Accept trade')
  })

  it('renders both sides only after the recipient handover state is revealed', () => {
    const game = pendingTrade()
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    vi.mocked(useState).mockImplementation(((initial: unknown) => [
      initial === null ? game.trade : initial,
      vi.fn(),
    ]) as unknown as typeof useState)
    try {
      const props = {
        game, spaceName: 'GO', canBuy: false, canPayBail: false, canPayDebt: false, canUseJailCard: false,
        onRoll: vi.fn(), onPayBail: vi.fn(), onPayDebt: vi.fn(), onDeclareBankruptcy: vi.fn(),
        onUseJailCard: vi.fn(), onRollForDoubles: vi.fn(), onBuy: vi.fn(), onPass: vi.fn(),
        onAuctionBid: vi.fn(), onAuctionDropOut: vi.fn(), onEndTurn: vi.fn(),
        onMortgage: vi.fn(), onUnmortgage: vi.fn(), onBuildHouse: vi.fn(), onBuildHotel: vi.fn(),
        onSellBuilding: vi.fn(), onAcceptTrade: vi.fn(), onRejectTrade: vi.fn(), onNewGame: vi.fn(), onRestart: vi.fn(),
      }
      const revealedMarkup = renderToStaticMarkup(React.createElement(GamePanel, props))
      expect(revealedMarkup).toContain('Ann gives')
      expect(revealedMarkup).toContain('Bob gives')
      expect(revealedMarkup).toContain('Cash: $125')
      expect(revealedMarkup).toContain('Baltic Avenue')
      expect(revealedMarkup).toContain('Chance')
      expect(revealedMarkup).toContain('Cash: $75')
      expect(revealedMarkup).toContain('Boardwalk')
      expect(revealedMarkup).toContain('Community Chest')
      expect(revealedMarkup).toContain('Accept trade')
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('provides labelled accept and decline actions for keyboard and assistive technology', () => {
    const game = pendingTrade()
    const onAcceptTrade = vi.fn()
    const onRejectTrade = vi.fn()
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    vi.mocked(useState).mockImplementation(((initial: unknown) => [initial === null ? game.trade : initial, vi.fn()]) as unknown as typeof useState)
    try {
      const tree = GamePanel({
      game, spaceName: 'GO', canBuy: false, canPayBail: false, canPayDebt: false, canUseJailCard: false,
      onRoll: vi.fn(), onPayBail: vi.fn(), onPayDebt: vi.fn(), onDeclareBankruptcy: vi.fn(),
      onUseJailCard: vi.fn(), onRollForDoubles: vi.fn(), onBuy: vi.fn(), onPass: vi.fn(),
      onAuctionBid: vi.fn(), onAuctionDropOut: vi.fn(), onEndTurn: vi.fn(),
      onMortgage: vi.fn(), onUnmortgage: vi.fn(), onBuildHouse: vi.fn(), onBuildHotel: vi.fn(),
        onSellBuilding: vi.fn(), onAcceptTrade, onRejectTrade, onNewGame: vi.fn(), onRestart: vi.fn(),
      })
    const dialog = findElement(tree, (element) => element.type === 'section' && element.props.role === 'dialog')
    expect(dialog?.props['aria-modal']).toBe('true')
    const accept = findElement(tree, (element) => element.type === 'button' && element.props.children === 'Accept trade')
    const decline = findElement(tree, (element) => element.type === 'button' && element.props.children === 'Reject trade')
    expect(accept).toBeDefined()
    expect(decline).toBeDefined()
    accept?.props.onClick()
    decline?.props.onClick()
      expect(onAcceptTrade).toHaveBeenCalledOnce()
      expect(onRejectTrade).toHaveBeenCalledOnce()
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('offers trade creation during debt and identifies the debtor assets', () => {
    const markup = renderPanel(pendingTrade('debt'), false)
    expect(markup).toContain('Propose trade')
    expect(markup).toContain('Choose a player')
    expect(markup).toContain('Cash (available: $1,500)')
    expect(markup).toContain('Baltic Avenue')
    expect(markup).not.toContain('Boardwalk</label>')
  })

  it('renders an accessible, responsive offer form with both asset directions', () => {
    const markup = renderPanel(createGame(['Ann', 'Bob']), false)
    expect(markup).toContain('aria-labelledby="trade-create-heading"')
    expect(markup).toContain('for="trade-recipient"')
    expect(markup).toContain('for="trade-offer-cash"')
    expect(markup).toContain('for="trade-request-cash"')
    expect(markup).toContain('You give')
    expect(markup).toContain('You receive')
    expect(markup).toContain('Review and send offer')
  })
})


describe('edition-aware currency in GamePanel controls and panels', () => {
  it.each([
    { editionId: 'usa', cash: '$1,234', price: '$60', mortgage: '$30', house: '$50' },
    { editionId: 'europe', cash: '1.234 €', price: '60 €', mortgage: '30 €', house: '50 €' },
    { editionId: 'poland', cash: '1 234 zł', price: '60 zł', mortgage: '30 zł', house: '50 zł' },
  ])('formats player balances and property action amounts for the $editionId edition without duplicate symbols', ({
    editionId, cash, price, mortgage, house,
  }) => {
    const base = createGame(['Ann', 'Bob'], { editionId })
    const game: GameState = {
      ...base,
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 1234 } : player),
      owners: { 1: 0, 3: 0 },
    }

    const markup = renderPanel(game, false)

    expect(markup).toContain(`<strong>Ann</strong> — ${cash}`)
    expect(markup).toContain(`<dt>Purchase price:</dt><dd>${price}</dd>`)
    expect(markup).toContain(`<dt>Mortgage value:</dt><dd>${mortgage}</dd>`)
    expect(markup).toContain(`Build house — ${house}`)
    expect(markup).not.toContain(`${cash.replace(/[0-9., ]/g, '')}${cash}`)
  })
})


describe('mobile action bar phase coverage', () => {
  it.each([
    ['roll', 'Roll dice'],
    ['jail', ''],
    ['decision', ''],
    ['endTurn', 'End turn'],
    ['auction', 'Raise offer'],
    ['debt', 'Settle debt'],
    ['trade', ''],
    ['gameOver', ''],
  ] as const)('renders the primary mobile action for the %s phase', (phase, expectedAction) => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      phase,
      debt: phase === 'debt' ? { debtorId: 0, creditorId: 1, amount: 100 } : null,
      auction: phase === 'auction' ? {
        propertyIndex: 1,
        participants: [{ playerId: 0, status: 'active' }, { playerId: 1, status: 'active' }],
        turnOrder: [0, 1], currentBidderId: 1, currentBid: 0, highestBidderId: null,
      } : null,
      trade: phase === 'trade' ? {
        proposerId: 0, recipientId: 1,
        offer: { cash: 0, properties: [], jailFreeCards: [] },
        request: { cash: 0, properties: [], jailFreeCards: [] },
        resumePhase: 'roll',
      } : null,
    }
    const markup = renderPanel(game, false)
    const actionBar = markup.slice(markup.indexOf('class="mobile-action-bar"'), markup.indexOf('<div class="panel__actions"'))
    expect(actionBar).toContain('role="region"')
    if (expectedAction) {
      expect(actionBar).toContain(expectedAction)
    } else {
      expect(actionBar).not.toContain('<button')
    }
  })
})

describe('computer player presentation', () => {
  it.each([
    ['en', 'Computer', 'Normal'],
    ['pl', 'Komputer', 'Normalny'],
    ['es', 'Ordenador', 'Normal'],
  ] as const)('labels computer players and their difficulty in the Players panel in %s', (language, label, difficulty) => {
    const baseGame = createGame(['Human', 'Bot'])
    const game = { ...baseGame, players: baseGame.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const, difficulty: 'normal' as const } : player) }
    const markup = renderPanel(game, false, false, language)
    expect(markup).toContain(label)
    expect(markup).toContain('🤖')
    expect(markup).toContain('aria-label=')
    expect(markup).toContain('Bot')
    expect(markup).toContain(difficulty)
  })

  it.each([
    ['en', 'Easy', 'Normal', 'Hard'],
    ['pl', 'Łatwy', 'Normalny', 'Trudny'],
    ['es', 'Fácil', 'Normal', 'Difícil'],
  ] as const)('shows every computer difficulty in the Players panel in %s', (language, easy, normal, hard) => {
    for (const [difficulty, label] of [['easy', easy], ['normal', normal], ['hard', hard]] as const) {
      const baseGame = createGame(['Human', 'Bot'])
      const game = {
        ...baseGame,
        players: baseGame.players.map((player) => player.id === 1
          ? { ...player, controller: 'computer' as const, difficulty }
          : player),
      }
      expect(renderPanel(game, false, false, language)).toContain(label)
    }
  })

  it.each(['usa', 'europe', 'poland'] as const)('shows computer status in the Players panel on the %s edition', (editionId) => {
    for (const [language, label] of [['en', 'Computer'], ['pl', 'Komputer'], ['es', 'Ordenador']] as const) {
      const baseGame = createGame(['Human', 'Bot'], { editionId })
      const game = { ...baseGame, players: baseGame.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const } : player) }
      const markup = renderPanel(game, false, false, language)
      expect(markup).toContain('🤖')
      expect(markup).toContain(label)
      expect(markup).toContain('Bot')
    }
  })
})


describe('Stage 41 navigation state and panel content', () => {
  it('marks the correct active player after a turn change without hiding secondary panels', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      current: 1,
      phase: 'roll',
      owners: { 1: 0, 3: 1 },
    }
    const tree = GamePanel({
      game, spaceName: 'Mediterranean Avenue', canBuy: false,
      canPayBail: false, canPayDebt: false, canUseJailCard: false,
      onRoll: vi.fn(), onPayBail: vi.fn(), onPayDebt: vi.fn(), onDeclareBankruptcy: vi.fn(),
      onUseJailCard: vi.fn(), onRollForDoubles: vi.fn(), onBuy: vi.fn(), onPass: vi.fn(),
      onAuctionBid: vi.fn(), onAuctionDropOut: vi.fn(), onEndTurn: vi.fn(),
      onMortgage: vi.fn(), onUnmortgage: vi.fn(), onBuildHouse: vi.fn(), onBuildHotel: vi.fn(),
      onSellBuilding: vi.fn(), onNewGame: vi.fn(), onRestart: vi.fn(),
    })
    const players = findElement(tree, (element) => element.props.id === 'mobile-players-panel')
    const properties = findElement(tree, (element) => element.props.id === 'mobile-properties-panel')
    const log = findElement(tree, (element) => element.props.id === 'mobile-log-panel')
    const activePlayer = findElement(players, (element) =>
      element.type === 'li' && element.props['aria-current'] === 'true',
    )
    expect(activePlayer).toBeDefined()
    expect(activePlayer?.props.children).toEqual(expect.anything())
    expect(findElement(activePlayer, (element) => element.type === 'strong')?.props.children).toBe('Bob')
    expect(findElement(properties, (element) => element.type === 'strong' && element.props.children === 'Mediterranean Avenue')).toBeUndefined()
    expect(findElement(properties, (element) => element.type === 'strong' && element.props.children === 'Baltic Avenue')).toBeDefined()
    expect(log).toBeDefined()
  })

  it('keeps the existing player list, owned-property summary and event history available through navigation', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      owners: { 1: 0 },
      events: [
        ...(base.events ?? []),
        { id: 2, turn: 1, actorId: 0, type: 'propertyPurchased', propertyIndex: 1, price: 60 },
      ],
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('id="mobile-players-panel"')
    expect(markup).toContain('Ann')
    expect(markup).toContain('Mediterranean Avenue')
    expect(markup).toContain('id="mobile-properties-panel"')
    expect(markup).toContain('id="mobile-log-panel"')
    expect(markup).toContain('Ann bought Mediterranean Avenue for $60')
  })
})


describe('Stage 41 mandatory contextual decisions', () => {
  it('presents property purchase and pass as a focused mandatory dialog', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      phase: 'decision',
      players: base.players.map((player) => player.id === 0 ? { ...player, position: 5 } : player),
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('data-game-sheet="purchase"')
    expect(markup).toContain('role="dialog"')
    expect(markup).toContain('aria-modal="true"')
    expect(markup).toContain('Reading Railroad')
    expect(markup).toContain('Buy property')
    expect(markup).toContain('Pass')
    expect(markup).not.toContain('class="panel__message"')
  })

  it('presents jail choices as a mandatory dialog and removes duplicate inline actions', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      phase: 'jail',
      players: base.players.map((player) => player.id === 0 ? { ...player, inJail: true } : player),
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('data-game-sheet="jail"')
    expect(markup).toContain('role="dialog"')
    expect(markup).toContain('aria-modal="true"')
    expect(markup).toContain('Pay bail')
    expect(markup).toContain('Roll for doubles')
    expect(markup.match(/Pay bail/g)?.length).toBe(1)
  })

  it('presents final standings and New game inside a focused game-over dialog', () => {
    const game: GameState = { ...createGame(['Ann', 'Bob']), phase: 'gameOver', winnerId: 0 }
    const markup = renderPanel(game, false)
    expect(markup).toContain('class="panel__game-over contextual-decision mobile-game-sheet"')
    expect(markup).toContain('role="dialog"')
    expect(markup).toContain('aria-modal="true"')
    expect(markup).toContain('Final standings')
    expect(markup).toContain('New game')
  })

  it('keeps auction, debt and trade as modal decisions with dialog semantics', () => {
    const base = createGame(['Ann', 'Bob'])
    const auction: GameState = {
      ...base,
      phase: 'auction',
      auction: {
        propertyIndex: 1,
        participants: [{ playerId: 0, status: 'active' }, { playerId: 1, status: 'active' }],
        turnOrder: [0, 1],
        currentBidderId: 0,
        currentBid: 0,
        highestBidderId: null,
      },
    }
    expect(renderPanel(auction, false)).toContain('data-game-sheet="auction"')
    expect(renderPanel(auction, false)).toContain('aria-modal="true"')

    const debt: GameState = {
      ...base,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 100 },
    }
    expect(renderPanel(debt, false)).toContain('data-game-sheet="debt"')
    expect(renderPanel(debt, false)).toContain('aria-modal="true"')

    const trade: GameState = {
      ...base,
      phase: 'trade',
      trade: {
        proposerId: 0, recipientId: 1,
        offer: { cash: 0, properties: [], jailFreeCards: [] },
        request: { cash: 0, properties: [], jailFreeCards: [] },
        resumePhase: 'roll',
      },
    }
    expect(renderPanel(trade, false)).toContain('data-game-sheet="trade-confirmation"')
    expect(renderPanel(trade, false)).toContain('aria-modal="true"')
    expect(renderPanel(trade, false)).toContain('data-trade-private="true"')
  })
})


  it('does not open human decision dialogs for computer-controlled turns', () => {
    const base = createGame(['Ann', 'Bot'])
    const computer = {
      ...base,
      current: 1,
      players: base.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const } : player),
    }
    expect(renderPanel({ ...computer, phase: 'decision' }, false)).not.toContain('data-game-sheet="purchase"')
    expect(renderPanel({ ...computer, phase: 'jail' }, false)).not.toContain('data-game-sheet="jail"')
  })


describe('Stage 41 localized navigation semantics', () => {
  it.each([
    ['en', 'Game panel navigation', 'Game'],
    ['pl', 'Nawigacja panelu gry', 'Gra'],
    ['es', 'Navegación del panel de juego', 'Juego'],
  ] as const)('renders translated tab names and accessible relationships in %s', (language, navigationLabel, gameLabel) => {
    const dictionary = getDictionary(language)
    const markup = renderPanel(createGame(['Ann', 'Bob']), false, false, language)

    expect(markup).toContain(`aria-label="${navigationLabel}"`)
    expect(markup).toContain(`>${gameLabel}</button>`)
    expect(markup).toContain(`>${dictionary.common.players}</button>`)
    expect(markup).toContain(`>${dictionary.common.properties}</button>`)
    expect(markup).toContain(`>${dictionary.log.title}</button>`)
    expect(markup).toContain('aria-controls="mobile-game-panel"')
    expect(markup).toContain('aria-controls="mobile-players-panel"')
    expect(markup).toContain('aria-controls="mobile-properties-panel"')
    expect(markup).toContain('aria-controls="mobile-log-panel"')
  })
})


describe('Debt building sale controls', () => {
  it('enables selling an eligible building while the debtor resolves an obligation', () => {
    const base = createGame(['Ann', 'Bob'])
    const baltic = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const oriental = SPACES.findIndex((space) => space.name === 'Mediterranean Avenue')
    const game: GameState = {
      ...base,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 100 },
      owners: { [baltic]: 0, [oriental]: 0 },
      buildings: { [baltic]: 1 },
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 0 } : player),
    }
    const markup = renderPanel(game, false)
    const saleLabelIndex = markup.indexOf('Sell building — $25')
    const saleButtonStart = markup.lastIndexOf('<button', saleLabelIndex)
    const saleButtonEnd = markup.indexOf('</button>', saleLabelIndex) + '</button>'.length
    const saleButton = markup.slice(saleButtonStart, saleButtonEnd)
    expect(saleButton).toBeDefined()
    expect(saleButton).not.toContain("disabled")
    expect(markup).toContain('Mortgage</button>')
    expect(markup).toContain('Settle debt — $100')
  })
})

describe('Debt building sale actions', () => {
  it('shows an enabled sale action for the debtor during another player’s turn', () => {
    const base = createGame(['Ann', 'Bob'])
    const baltic = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const mediterranean = SPACES.findIndex((space) => space.name === 'Mediterranean Avenue')
    const game: GameState = {
      ...base,
      current: 1,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 100 },
      owners: { [baltic]: 0, [mediterranean]: 0 },
      buildings: { [baltic]: 1 },
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 0 } : player),
    }
    const markup = renderPanel(game, false)
    const label = 'Sell building — $25'
    const labelIndex = markup.indexOf(label)
    expect(labelIndex).toBeGreaterThanOrEqual(0)
    const buttonStart = markup.lastIndexOf('<button', labelIndex)
    const buttonEnd = markup.indexOf('</button>', labelIndex)
    expect(markup.slice(buttonStart, buttonEnd)).not.toContain('disabled')
  })
})


describe('Visible dice results', () => {
  it('shows both individual dice and their total after a normal roll', () => {
    const game = { ...createGame(['Ann', 'Bob']), dice: [2, 5] as const }
    const markup = renderPanel(game, false)
    expect(markup).toContain('aria-label="Dice rolled: 2 and 5, total 7"')
    expect(markup).toContain('aria-hidden="true">5')
    expect(markup).toContain('= 7')
  })

  it('shows both dice for a failed Jail attempt', () => {
    const game = {
      ...createGame(['Ann', 'Bob']),
      phase: 'jail' as const,
      dice: [1, 4] as const,
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('aria-label="Dice rolled: 1 and 4, total 5"')
    expect(markup).toContain('aria-hidden="true">4')
    expect(markup).toContain('= 5')
  })
})

describe('GamePanel property auction', () => {
  const auctionGame = (currentBidderId: number | null = 0, currentBid = 0): GameState => {
    const base = createGame(['Ann', 'Bob', 'Cara'])
    return {
      ...base,
      phase: 'auction',
      auction: {
        propertyIndex: SPACES.findIndex((space) => space.name === 'Baltic Avenue'),
        participants: [
          { playerId: 0, status: 'active' },
          { playerId: 1, status: 'active' },
          { playerId: 2, status: 'dropped' },
        ],
        turnOrder: [0, 1, 2],
        currentBidderId,
        currentBid,
        highestBidderId: currentBid > 0 ? 1 : null,
      },
      players: base.players.map((player) => player.id === 1
        ? { ...player, cash: 1200 }
        : player.id === 2 ? { ...player, cash: 900 } : player),
    }
  }

  it('presents the property, offer, leader, next bidder, cash and participant statuses', () => {
    const markup = renderPanel(auctionGame(0, 75), false)

    expect(markup).toContain('Property auction')
    expect(markup).toContain('Baltic Avenue')
    expect(markup).toContain('Current offer</dt><dd>$75')
    expect(markup).toContain('Leading bidder</dt><dd>Bob')
    expect(markup).toContain('Current participant</dt><dd>Ann')
    expect(markup).toContain('Available cash</dt><dd>$1,500')
    expect(markup).toContain('Withdrawn')
    expect(markup).toContain('Pass the device to Ann')
  })


  it('identifies a bankruptcy auction, mortgage interest, remaining queue and next participant', () => {
    const base = auctionGame(0, 75)
    const propertyIndex = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const game: GameState = {
      ...base,
      bankAuctionQueue: { propertyIndices: [SPACES.findIndex((space) => space.name === 'Park Place')], resumePhase: 'roll' },
      mortgaged: [propertyIndex],
    }

    const markup = renderPanel(game, false, true)

    expect(markup).toContain('Bankruptcy property auction')
    expect(markup).toContain('Bank auction — more properties will be auctioned after this one (1 remaining)')
    expect(markup).toContain('Mortgage retained on transfer. Winner must immediately pay $3 interest to the bank.')
    expect(markup).toContain('Current participant</dt><dd>Ann')
    expect(markup).toContain('Next participant</dt><dd>Bob')
    expect(markup).toContain('data-auction-kind="bankruptcy"')
  })

  it('shows the final bank auction in the queue without claiming more properties remain', () => {
    const game: GameState = {
      ...auctionGame(0, 0),
      bankAuctionQueue: { propertyIndices: [], resumePhase: 'endTurn' },
    }

    const markup = renderPanel(game, false, true)

    expect(markup).toContain('Bankruptcy property auction')
    expect(markup).toContain('Bank auction — final property in this queue')
    expect(markup).not.toContain('remaining)')
  })

  it('provides labelled, mobile-friendly numeric bidding controls and disables invalid offers', () => {
    const markup = renderPanel(auctionGame(0, 100), false)

    expect(markup).toContain('for="auction-bid"')
    expect(markup).toContain('inputMode="numeric"')
    expect(markup).toContain('min="101"')
    expect(markup).toContain('max="1500"')
    expect(markup).toContain('disabled="">Raise offer</button>')
    expect(markup).toContain('Drop out')
  })

  it('blocks invalid submissions and sends a valid bid for the acting participant', () => {
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    const values: unknown[] = []
    let stateIndex = 0
    vi.mocked(useState).mockImplementation(((initial: unknown) => {
      const index = stateIndex++
      values[index] ??= initial
      return [
        values[index],
        (next: unknown) => { values[index] = typeof next === 'function' ? next(values[index]) : next },
      ]
    }) as unknown as typeof useState)

    const onAuctionBid = vi.fn()
    const onAuctionDropOut = vi.fn()
    const render = () => {
      stateIndex = 0
      return GamePanel({
        game: auctionGame(1, 75),
        spaceName: 'Baltic Avenue',
        canBuy: false,
        canPayBail: false,
        canPayDebt: false,
        canUseJailCard: false,
        onRoll: vi.fn(),
        onPayBail: vi.fn(),
        onPayDebt: vi.fn(),
        onDeclareBankruptcy: vi.fn(),
        onUseJailCard: vi.fn(),
        onRollForDoubles: vi.fn(),
        onBuy: vi.fn(),
        onPass: vi.fn(),
        onAuctionBid,
        onAuctionDropOut,
        onEndTurn: vi.fn(),
        onMortgage: vi.fn(),
        onUnmortgage: vi.fn(),
        onBuildHouse: vi.fn(),
        onBuildHotel: vi.fn(),
        onSellBuilding: vi.fn(),
        onNewGame: vi.fn(),
        onRestart: vi.fn(),
      })
    }

    try {
      const tree = render()
      const bidInput = findElement(tree, (element) => element.type === 'input' && element.props.id === 'auction-bid')
      const form = findElement(tree, (element) => element.type === 'form')
      expect(bidInput).toBeDefined()
      expect(form).toBeDefined()

      bidInput?.props.onChange?.({ target: { value: '75' } } as never)
      findElement(render(), (element) => element.type === 'form')?.props.onSubmit?.({ preventDefault: vi.fn() } as never)
      expect(onAuctionBid).not.toHaveBeenCalled()

      findElement(render(), (element) => element.type === 'input' && element.props.id === 'auction-bid')
        ?.props.onChange?.({ target: { value: '1201' } } as never)
      findElement(render(), (element) => element.type === 'form')?.props.onSubmit?.({ preventDefault: vi.fn() } as never)
      expect(onAuctionBid).not.toHaveBeenCalled()

      findElement(render(), (element) => element.type === 'input' && element.props.id === 'auction-bid')
        ?.props.onChange?.({ target: { value: '120' } } as never)
      findElement(render(), (element) => element.type === 'form')?.props.onSubmit?.({ preventDefault: vi.fn() } as never)
      expect(onAuctionBid).toHaveBeenCalledWith(1, 120)
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('routes drop-out to the current bidder and changes the displayed participant when state advances', () => {
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    vi.mocked(useState).mockImplementation(((initial: unknown) => [initial, vi.fn()]) as unknown as typeof useState)
    const onAuctionBid = vi.fn()
    const onAuctionDropOut = vi.fn()
    const game = auctionGame(1, 75)
    try {
      const tree = GamePanel({
      game,
      spaceName: 'Baltic Avenue',
      canBuy: false,
      canPayBail: false,
      canPayDebt: false,
      canUseJailCard: false,
      onRoll: vi.fn(),
      onPayBail: vi.fn(),
      onPayDebt: vi.fn(),
      onDeclareBankruptcy: vi.fn(),
      onUseJailCard: vi.fn(),
      onRollForDoubles: vi.fn(),
      onBuy: vi.fn(),
      onPass: vi.fn(),
      onAuctionBid,
      onAuctionDropOut,
      onEndTurn: vi.fn(),
      onMortgage: vi.fn(),
      onUnmortgage: vi.fn(),
      onBuildHouse: vi.fn(),
      onBuildHotel: vi.fn(),
      onSellBuilding: vi.fn(),
      onNewGame: vi.fn(),
      onRestart: vi.fn(),
    })
    const dropButton = findElement(tree, (element) =>
      element.type === 'button' && element.props.children === 'Drop out',
    )

      dropButton?.props.onClick?.()
      expect(onAuctionDropOut).toHaveBeenCalledWith(1)
      expect(renderPanel(auctionGame(0, 75), false)).toContain('Current participant</dt><dd>Ann')
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('announces when no bidder action remains instead of showing active controls', () => {
    const markup = renderPanel(auctionGame(null, 50), false)

    expect(markup).toContain('The auction has no remaining bidder actions.')
    expect(markup).not.toContain('Raise offer')
    expect(markup).not.toContain('Drop out')
  })
})


describe('mobile gameplay sheets', () => {
  it('exposes auction and debt as labelled modal workflows with their primary actions', () => {
    const base = createGame(['Ann', 'Bob'])
    const auction: GameState = {
      ...base,
      phase: 'auction',
      auction: {
        propertyIndex: SPACES.findIndex((space) => space.name === 'Baltic Avenue'),
        participants: [{ playerId: 0, status: 'active' }, { playerId: 1, status: 'active' }],
        turnOrder: [0, 1], currentBidderId: 0, currentBid: 0, highestBidderId: null,
      },
    }
    const auctionMarkup = renderPanel(auction, false)
    expect(auctionMarkup).toContain('data-game-sheet="auction"')
    expect(auctionMarkup).toContain('role="dialog" aria-modal="true"')
    expect(auctionMarkup).toContain('tabindex="-1" data-game-sheet="auction"')
    expect(auctionMarkup).toContain('Raise offer')

    const debt: GameState = {
      ...base,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 100 },
    }
    const debtMarkup = renderPanel(debt, false)
    expect(debtMarkup).toContain('data-game-sheet="debt"')
    expect(debtMarkup).toContain('role="dialog" aria-modal="true"')
    expect(debtMarkup).toContain('tabindex="-1" data-game-sheet="debt"')
    expect(debtMarkup).toContain('Settle debt — $100')
    expect(debtMarkup).toContain('Declare bankruptcy')
  })

  it('keeps the trade form available on desktop and provides an explicit mobile sheet trigger', () => {
    const markup = renderPanel(createGame(['Ann', 'Bob']), false)
    expect(markup).toContain('class="panel__trade-launch"')
    expect(markup).toContain('data-game-sheet="trade-create"')
    expect(markup).toContain('data-sheet-open="false"')
    expect(markup).toContain('Review and send offer')
  })

  it('shows a private handover gate before exposing trade details or actions', () => {
    const game = {
      ...createGame(['Ann', 'Bob']),
      phase: 'trade' as const,
      trade: {
        proposerId: 0, recipientId: 1,
        offer: { cash: 125, properties: [], jailFreeCards: [] },
        request: { cash: 75, properties: [], jailFreeCards: [] },
        resumePhase: 'roll' as const,
      },
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('data-game-sheet="trade-confirmation"')
    expect(markup).toContain('role="dialog" aria-modal="true"')
    expect(markup).toContain('tabindex="-1" data-game-sheet="trade-confirmation"')
    expect(markup).toContain('data-dialog-initial-focus')
    expect(markup).toContain('data-trade-private="true"')
    expect(markup).toContain('Bob — Continue')
    expect(markup).not.toContain('Cash: $125')
    expect(markup).not.toContain('Cash: $75')
    expect(markup).not.toContain('Accept trade')
    expect(markup).not.toContain('Reject trade')
  })
})

describe('player trade interface', () => {
  const baltic = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
  const boardwalk = SPACES.findIndex((space) => space.name === 'Boardwalk')

  function pendingTrade(phase: 'trade' | 'debt' = 'trade'): GameState {
    const base = createGame(['Ann', 'Bob'])
    return {
      ...base,
      phase,
      trade: phase === 'trade' ? {
        proposerId: 0,
        recipientId: 1,
        offer: { cash: 125, properties: [baltic], jailFreeCards: ['chance'] },
        request: { cash: 75, properties: [boardwalk], jailFreeCards: ['communityChest'] },
        resumePhase: 'roll',
      } : null,
      owners: { [baltic]: 0, [boardwalk]: 1 },
      players: base.players.map((player) => player.id === 0
        ? { ...player, jailFreeCards: ['chance'] as const }
        : { ...player, jailFreeCards: ['communityChest'] as const }),
      debt: phase === 'debt' ? { debtorId: 0, creditorId: 1, amount: 200 } : null,
    }
  }

  it('keeps a pending human trade proposal out of the persistent log until handover', () => {
    const base = pendingTrade()
    const proposal = {
      id: 2,
      turn: 1,
      actorId: 0,
      type: 'trade',
      action: 'proposed',
      proposerId: 0,
      recipientId: 1,
      offer: { cash: 125, properties: [baltic], jailFreeCards: ['chance'] },
      request: { cash: 75, properties: [boardwalk], jailFreeCards: ['communityChest'] },
    } as unknown as NonNullable<GameState['events']>[number]
    const markup = renderPanel({ ...base, events: [...(base.events ?? []), proposal] }, false)
    expect(markup).toContain('Game log')
    expect(markup).not.toContain('proposed')
    expect(markup).not.toContain('Cash: $125')
    expect(markup).not.toContain('Cash: $75')
    expect(markup).not.toContain('Baltic Avenue')
    expect(markup).not.toContain('Boardwalk')
  })

  it('keeps offer values, properties and cards out of the DOM until the recipient takes control', () => {
    const markup = renderPanel(pendingTrade(), false)
    expect(markup).toContain('Trade offer — pass the device')
    expect(markup).toContain('Give the device to <strong>Bob</strong>')
    expect(markup).toContain('data-trade-private="true"')
    expect(markup).not.toContain('Ann gives')
    expect(markup).not.toContain('Bob gives')
    expect(markup).not.toContain('Cash: $125')
    expect(markup).not.toContain('Baltic Avenue')
    expect(markup).not.toContain('Chance')
    expect(markup).not.toContain('Cash: $75')
    expect(markup).not.toContain('Boardwalk')
    expect(markup).not.toContain('Community Chest')
  })

  it('skips the private handover gate when the receiving player is computer-controlled', () => {
    const baseGame = pendingTrade()
    const game = { ...baseGame, players: baseGame.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const } : player) }
    const markup = renderPanel(game, false)
    expect(markup).not.toContain('data-trade-private="true"')
    expect(markup).not.toContain('Give the device to')
    expect(markup).toContain('Ann gives')
    expect(markup).toContain('Bob gives')
    expect(markup).toContain('Cash: $125')
    expect(markup).toContain('Cash: $75')
    expect(markup).toContain('The computer is evaluating the offer')
    expect(markup).not.toContain('Accept trade')
    expect(markup).not.toContain('Reject trade')
  })

  it('keeps bot-originated offers private until the human recipient takes the device', () => {
    const baseGame = pendingTrade()
    const game = {
      ...baseGame,
      players: baseGame.players.map((player) => player.id === 0
        ? { ...player, controller: 'computer' as const }
        : player),
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('Trade offer — pass the device')
    expect(markup).toContain('Give the device to <strong>Bob</strong>')
    expect(markup).toContain('data-trade-private="true"')
    expect(markup).not.toContain('Cash: $125')
    expect(markup).not.toContain('Accept trade')
  })

  it('renders both sides only after the recipient handover state is revealed', () => {
    const game = pendingTrade()
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    vi.mocked(useState).mockImplementation(((initial: unknown) => [
      initial === null ? game.trade : initial,
      vi.fn(),
    ]) as unknown as typeof useState)
    try {
      const props = {
        game, spaceName: 'GO', canBuy: false, canPayBail: false, canPayDebt: false, canUseJailCard: false,
        onRoll: vi.fn(), onPayBail: vi.fn(), onPayDebt: vi.fn(), onDeclareBankruptcy: vi.fn(),
        onUseJailCard: vi.fn(), onRollForDoubles: vi.fn(), onBuy: vi.fn(), onPass: vi.fn(),
        onAuctionBid: vi.fn(), onAuctionDropOut: vi.fn(), onEndTurn: vi.fn(),
        onMortgage: vi.fn(), onUnmortgage: vi.fn(), onBuildHouse: vi.fn(), onBuildHotel: vi.fn(),
        onSellBuilding: vi.fn(), onAcceptTrade: vi.fn(), onRejectTrade: vi.fn(), onNewGame: vi.fn(), onRestart: vi.fn(),
      }
      const revealedMarkup = renderToStaticMarkup(React.createElement(GamePanel, props))
      expect(revealedMarkup).toContain('Ann gives')
      expect(revealedMarkup).toContain('Bob gives')
      expect(revealedMarkup).toContain('Cash: $125')
      expect(revealedMarkup).toContain('Baltic Avenue')
      expect(revealedMarkup).toContain('Chance')
      expect(revealedMarkup).toContain('Cash: $75')
      expect(revealedMarkup).toContain('Boardwalk')
      expect(revealedMarkup).toContain('Community Chest')
      expect(revealedMarkup).toContain('Accept trade')
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('provides labelled accept and decline actions for keyboard and assistive technology', () => {
    const game = pendingTrade()
    const onAcceptTrade = vi.fn()
    const onRejectTrade = vi.fn()
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    vi.mocked(useState).mockImplementation(((initial: unknown) => [initial === null ? game.trade : initial, vi.fn()]) as unknown as typeof useState)
    try {
      const tree = GamePanel({
      game, spaceName: 'GO', canBuy: false, canPayBail: false, canPayDebt: false, canUseJailCard: false,
      onRoll: vi.fn(), onPayBail: vi.fn(), onPayDebt: vi.fn(), onDeclareBankruptcy: vi.fn(),
      onUseJailCard: vi.fn(), onRollForDoubles: vi.fn(), onBuy: vi.fn(), onPass: vi.fn(),
      onAuctionBid: vi.fn(), onAuctionDropOut: vi.fn(), onEndTurn: vi.fn(),
      onMortgage: vi.fn(), onUnmortgage: vi.fn(), onBuildHouse: vi.fn(), onBuildHotel: vi.fn(),
        onSellBuilding: vi.fn(), onAcceptTrade, onRejectTrade, onNewGame: vi.fn(), onRestart: vi.fn(),
      })
    const dialog = findElement(tree, (element) => element.type === 'section' && element.props.role === 'dialog')
    expect(dialog?.props['aria-modal']).toBe('true')
    const accept = findElement(tree, (element) => element.type === 'button' && element.props.children === 'Accept trade')
    const decline = findElement(tree, (element) => element.type === 'button' && element.props.children === 'Reject trade')
    expect(accept).toBeDefined()
    expect(decline).toBeDefined()
    accept?.props.onClick()
    decline?.props.onClick()
      expect(onAcceptTrade).toHaveBeenCalledOnce()
      expect(onRejectTrade).toHaveBeenCalledOnce()
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('offers trade creation during debt and identifies the debtor assets', () => {
    const markup = renderPanel(pendingTrade('debt'), false)
    expect(markup).toContain('Propose trade')
    expect(markup).toContain('Choose a player')
    expect(markup).toContain('Cash (available: $1,500)')
    expect(markup).toContain('Baltic Avenue')
    expect(markup).not.toContain('Boardwalk</label>')
  })

  it('renders an accessible, responsive offer form with both asset directions', () => {
    const markup = renderPanel(createGame(['Ann', 'Bob']), false)
    expect(markup).toContain('aria-labelledby="trade-create-heading"')
    expect(markup).toContain('for="trade-recipient"')
    expect(markup).toContain('for="trade-offer-cash"')
    expect(markup).toContain('for="trade-request-cash"')
    expect(markup).toContain('You give')
    expect(markup).toContain('You receive')
    expect(markup).toContain('Review and send offer')
  })
})


describe('edition-aware currency in GamePanel controls and panels', () => {
  it.each([
    { editionId: 'usa', cash: '$1,234', price: '$60', mortgage: '$30', house: '$50' },
    { editionId: 'europe', cash: '1.234 €', price: '60 €', mortgage: '30 €', house: '50 €' },
    { editionId: 'poland', cash: '1 234 zł', price: '60 zł', mortgage: '30 zł', house: '50 zł' },
  ])('formats player balances and property action amounts for the $editionId edition without duplicate symbols', ({
    editionId, cash, price, mortgage, house,
  }) => {
    const base = createGame(['Ann', 'Bob'], { editionId })
    const game: GameState = {
      ...base,
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 1234 } : player),
      owners: { 1: 0, 3: 0 },
    }

    const markup = renderPanel(game, false)

    expect(markup).toContain(`<strong>Ann</strong> — ${cash}`)
    expect(markup).toContain(`<dt>Purchase price:</dt><dd>${price}</dd>`)
    expect(markup).toContain(`<dt>Mortgage value:</dt><dd>${mortgage}</dd>`)
    expect(markup).toContain(`Build house — ${house}`)
    expect(markup).not.toContain(`${cash.replace(/[0-9., ]/g, '')}${cash}`)
  })
})


describe('mobile action bar phase coverage', () => {
  it.each([
    ['roll', 'Roll dice'],
    ['jail', ''],
    ['decision', ''],
    ['endTurn', 'End turn'],
    ['auction', 'Raise offer'],
    ['debt', 'Settle debt'],
    ['trade', ''],
    ['gameOver', ''],
  ] as const)('renders the primary mobile action for the %s phase', (phase, expectedAction) => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      phase,
      debt: phase === 'debt' ? { debtorId: 0, creditorId: 1, amount: 100 } : null,
      auction: phase === 'auction' ? {
        propertyIndex: 1,
        participants: [{ playerId: 0, status: 'active' }, { playerId: 1, status: 'active' }],
        turnOrder: [0, 1], currentBidderId: 1, currentBid: 0, highestBidderId: null,
      } : null,
      trade: phase === 'trade' ? {
        proposerId: 0, recipientId: 1,
        offer: { cash: 0, properties: [], jailFreeCards: [] },
        request: { cash: 0, properties: [], jailFreeCards: [] },
        resumePhase: 'roll',
      } : null,
    }
    const markup = renderPanel(game, false)
    const actionBar = markup.slice(markup.indexOf('class="mobile-action-bar"'), markup.indexOf('<div class="panel__actions"'))
    expect(actionBar).toContain('role="region"')
    if (expectedAction) {
      expect(actionBar).toContain(expectedAction)
    } else {
      expect(actionBar).not.toContain('<button')
    }
  })
})

describe('computer player presentation', () => {
  it.each([
    ['en', 'Computer', 'Normal'],
    ['pl', 'Komputer', 'Normalny'],
    ['es', 'Ordenador', 'Normal'],
  ] as const)('labels computer players and their difficulty in the Players panel in %s', (language, label, difficulty) => {
    const baseGame = createGame(['Human', 'Bot'])
    const game = { ...baseGame, players: baseGame.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const, difficulty: 'normal' as const } : player) }
    const markup = renderPanel(game, false, false, language)
    expect(markup).toContain(label)
    expect(markup).toContain('🤖')
    expect(markup).toContain('aria-label=')
    expect(markup).toContain('Bot')
    expect(markup).toContain(difficulty)
  })

  it.each([
    ['en', 'Easy', 'Normal', 'Hard'],
    ['pl', 'Łatwy', 'Normalny', 'Trudny'],
    ['es', 'Fácil', 'Normal', 'Difícil'],
  ] as const)('shows every computer difficulty in the Players panel in %s', (language, easy, normal, hard) => {
    for (const [difficulty, label] of [['easy', easy], ['normal', normal], ['hard', hard]] as const) {
      const baseGame = createGame(['Human', 'Bot'])
      const game = {
        ...baseGame,
        players: baseGame.players.map((player) => player.id === 1
          ? { ...player, controller: 'computer' as const, difficulty }
          : player),
      }
      expect(renderPanel(game, false, false, language)).toContain(label)
    }
  })

  it.each(['usa', 'europe', 'poland'] as const)('shows computer status in the Players panel on the %s edition', (editionId) => {
    for (const [language, label] of [['en', 'Computer'], ['pl', 'Komputer'], ['es', 'Ordenador']] as const) {
      const baseGame = createGame(['Human', 'Bot'], { editionId })
      const game = { ...baseGame, players: baseGame.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const } : player) }
      const markup = renderPanel(game, false, false, language)
      expect(markup).toContain('🤖')
      expect(markup).toContain(label)
      expect(markup).toContain('Bot')
    }
  })
})


describe('Stage 41 navigation state and panel content', () => {
  it('marks the correct active player after a turn change without hiding secondary panels', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      current: 1,
      phase: 'roll',
      owners: { 1: 0, 3: 1 },
    }
    const tree = GamePanel({
      game, spaceName: 'Mediterranean Avenue', canBuy: false,
      canPayBail: false, canPayDebt: false, canUseJailCard: false,
      onRoll: vi.fn(), onPayBail: vi.fn(), onPayDebt: vi.fn(), onDeclareBankruptcy: vi.fn(),
      onUseJailCard: vi.fn(), onRollForDoubles: vi.fn(), onBuy: vi.fn(), onPass: vi.fn(),
      onAuctionBid: vi.fn(), onAuctionDropOut: vi.fn(), onEndTurn: vi.fn(),
      onMortgage: vi.fn(), onUnmortgage: vi.fn(), onBuildHouse: vi.fn(), onBuildHotel: vi.fn(),
      onSellBuilding: vi.fn(), onNewGame: vi.fn(), onRestart: vi.fn(),
    })
    const players = findElement(tree, (element) => element.props.id === 'mobile-players-panel')
    const properties = findElement(tree, (element) => element.props.id === 'mobile-properties-panel')
    const log = findElement(tree, (element) => element.props.id === 'mobile-log-panel')
    const activePlayer = findElement(players, (element) =>
      element.type === 'li' && element.props['aria-current'] === 'true',
    )
    expect(activePlayer).toBeDefined()
    expect(activePlayer?.props.children).toEqual(expect.anything())
    expect(findElement(activePlayer, (element) => element.type === 'strong')?.props.children).toBe('Bob')
    expect(findElement(properties, (element) => element.type === 'strong' && element.props.children === 'Mediterranean Avenue')).toBeUndefined()
    expect(findElement(properties, (element) => element.type === 'strong' && element.props.children === 'Baltic Avenue')).toBeDefined()
    expect(log).toBeDefined()
  })

  it('keeps the existing player list, owned-property summary and event history available through navigation', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      owners: { 1: 0 },
      events: [
        ...(base.events ?? []),
        { id: 2, turn: 1, actorId: 0, type: 'propertyPurchased', propertyIndex: 1, price: 60 },
      ],
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('id="mobile-players-panel"')
    expect(markup).toContain('Ann')
    expect(markup).toContain('Mediterranean Avenue')
    expect(markup).toContain('id="mobile-properties-panel"')
    expect(markup).toContain('id="mobile-log-panel"')
    expect(markup).toContain('Ann bought Mediterranean Avenue for $60')
  })
})


describe('Stage 41 mandatory contextual decisions', () => {
  it('presents property purchase and pass as a focused mandatory dialog', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      phase: 'decision',
      players: base.players.map((player) => player.id === 0 ? { ...player, position: 5 } : player),
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('data-game-sheet="purchase"')
    expect(markup).toContain('role="dialog"')
    expect(markup).toContain('aria-modal="true"')
    expect(markup).toContain('Reading Railroad')
    expect(markup).toContain('Buy property')
    expect(markup).toContain('Pass')
    expect(markup).not.toContain('class="panel__message"')
  })

  it('presents jail choices as a mandatory dialog and removes duplicate inline actions', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      phase: 'jail',
      players: base.players.map((player) => player.id === 0 ? { ...player, inJail: true } : player),
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('data-game-sheet="jail"')
    expect(markup).toContain('role="dialog"')
    expect(markup).toContain('aria-modal="true"')
    expect(markup).toContain('Pay bail')
    expect(markup).toContain('Roll for doubles')
    expect(markup.match(/Pay bail/g)?.length).toBe(1)
  })

  it('presents final standings and New game inside a focused game-over dialog', () => {
    const game: GameState = { ...createGame(['Ann', 'Bob']), phase: 'gameOver', winnerId: 0 }
    const markup = renderPanel(game, false)
    expect(markup).toContain('class="panel__game-over contextual-decision mobile-game-sheet"')
    expect(markup).toContain('role="dialog"')
    expect(markup).toContain('aria-modal="true"')
    expect(markup).toContain('Final standings')
    expect(markup).toContain('New game')
  })

  it('keeps auction, debt and trade as modal decisions with dialog semantics', () => {
    const base = createGame(['Ann', 'Bob'])
    const auction: GameState = {
      ...base,
      phase: 'auction',
      auction: {
        propertyIndex: 1,
        participants: [{ playerId: 0, status: 'active' }, { playerId: 1, status: 'active' }],
        turnOrder: [0, 1],
        currentBidderId: 0,
        currentBid: 0,
        highestBidderId: null,
      },
    }
    expect(renderPanel(auction, false)).toContain('data-game-sheet="auction"')
    expect(renderPanel(auction, false)).toContain('aria-modal="true"')

    const debt: GameState = {
      ...base,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 100 },
    }
    expect(renderPanel(debt, false)).toContain('data-game-sheet="debt"')
    expect(renderPanel(debt, false)).toContain('aria-modal="true"')

    const trade: GameState = {
      ...base,
      phase: 'trade',
      trade: {
        proposerId: 0, recipientId: 1,
        offer: { cash: 0, properties: [], jailFreeCards: [] },
        request: { cash: 0, properties: [], jailFreeCards: [] },
        resumePhase: 'roll',
      },
    }
    expect(renderPanel(trade, false)).toContain('data-game-sheet="trade-confirmation"')
    expect(renderPanel(trade, false)).toContain('aria-modal="true"')
    expect(renderPanel(trade, false)).toContain('data-trade-private="true"')
  })
})


  it('does not open human decision dialogs for computer-controlled turns', () => {
    const base = createGame(['Ann', 'Bot'])
    const computer = {
      ...base,
      current: 1,
      players: base.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const } : player),
    }
    expect(renderPanel({ ...computer, phase: 'decision' }, false)).not.toContain('data-game-sheet="purchase"')
    expect(renderPanel({ ...computer, phase: 'jail' }, false)).not.toContain('data-game-sheet="jail"')
  })


describe('Stage 41 localized navigation semantics', () => {
  it.each([
    ['en', 'Game panel navigation', 'Game'],
    ['pl', 'Nawigacja panelu gry', 'Gra'],
    ['es', 'Navegación del panel de juego', 'Juego'],
  ] as const)('renders translated tab names and accessible relationships in %s', (language, navigationLabel, gameLabel) => {
    const dictionary = getDictionary(language)
    const markup = renderPanel(createGame(['Ann', 'Bob']), false, false, language)

    expect(markup).toContain(`aria-label="${navigationLabel}"`)
    expect(markup).toContain(`>${gameLabel}</button>`)
    expect(markup).toContain(`>${dictionary.common.players}</button>`)
    expect(markup).toContain(`>${dictionary.common.properties}</button>`)
    expect(markup).toContain(`>${dictionary.log.title}</button>`)
    expect(markup).toContain('aria-controls="mobile-game-panel"')
    expect(markup).toContain('aria-controls="mobile-players-panel"')
    expect(markup).toContain('aria-controls="mobile-properties-panel"')
    expect(markup).toContain('aria-controls="mobile-log-panel"')
  })
})
 + cost + '</dd>')
    expect(markup).toContain('Unmortgage — 
    expect(markup).toContain('disabled=""')
  })

  it('enables unmortgaging when the player has exactly the required cash', () => {
    const base = createGame(['Ann', 'Bob'])
    const index = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const cost = unmortgageCost(SPACES[index] as Extract<typeof SPACES[number], { price: number }>)
    const game: GameState = {
      ...base,
      owners: { [index]: 0 },
      mortgaged: [index],
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: cost } : player),
    }
    const markup = renderPanel(game, false)
    const label = 'Unmortgage — $' + cost
    const labelIndex = markup.indexOf(label)
    const buttonStart = markup.lastIndexOf('<button', labelIndex)
    const buttonEnd = markup.indexOf('</button>', labelIndex) + '</button>'.length
    const buttonMarkup = markup.slice(buttonStart, buttonEnd)

    expect(buttonMarkup).toContain(label)
    expect(buttonMarkup).not.toContain('disabled')
  })
  it('calls the unmortgage action for the selected mortgaged property', () => {
    const base = createGame(['Ann', 'Bob'])
    const index = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const game: GameState = {
      ...base,
      owners: { [index]: 0 },
      mortgaged: [index],
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 100 } : player),
    }
    const onUnmortgage = vi.fn()
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    vi.mocked(useState).mockImplementation(((initial: unknown) => [initial, vi.fn()]) as unknown as typeof useState)
    try {
      const tree = GamePanel({
        game,
        spaceName: 'GO',
        canBuy: false,
        canPayBail: false,
        canPayDebt: false,
        canUseJailCard: false,
        onRoll: vi.fn(),
        onPayBail: vi.fn(),
        onPayDebt: vi.fn(),
        onDeclareBankruptcy: vi.fn(),
        onUseJailCard: vi.fn(),
        onRollForDoubles: vi.fn(),
        onBuy: vi.fn(),
        onPass: vi.fn(),
        onAuctionBid: vi.fn(),
        onAuctionDropOut: vi.fn(),
        onEndTurn: vi.fn(),
        onMortgage: vi.fn(),
        onUnmortgage,
        onBuildHouse: vi.fn(),
      onBuildHotel: vi.fn(),
      onSellBuilding: vi.fn(),
        onNewGame: vi.fn(),
        onRestart: vi.fn(),
      })
      const button = findElement(tree, (element) =>
        element.type === 'button' &&
        renderToStaticMarkup(element).includes('Unmortgage —'),
      )
      expect(button).toBeDefined()
      expect(button?.props.disabled).toBe(false)
      button?.props.onClick?.()
      expect(onUnmortgage).toHaveBeenCalledWith(index)
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('explains the immediate interest when mortgaged property is transferred', () => {
    const base = createGame(['Ann', 'Bob', 'Cara'])
    const index = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const game: GameState = {
      ...base,
      phase: 'endTurn',
      owners: { [index]: 0 },
      mortgaged: [index],
      bankruptcySummary: {
        debtorName: 'Bob',
        creditorName: 'Ann',
        cash: 0,
        properties: ['Baltic Avenue'],
        buildingProceeds: 0,
        jailFreeCards: [],
      },
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('immediately charged $3 in 10% mortgage interest')
    expect(markup).toContain('remain mortgaged')
  })
})


describe('Debt building sale controls', () => {
  it('enables selling an eligible building while the debtor resolves an obligation', () => {
    const base = createGame(['Ann', 'Bob'])
    const baltic = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const oriental = SPACES.findIndex((space) => space.name === 'Mediterranean Avenue')
    const game: GameState = {
      ...base,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 100 },
      owners: { [baltic]: 0, [oriental]: 0 },
      buildings: { [baltic]: 1 },
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 0 } : player),
    }
    const markup = renderPanel(game, false)
    const saleLabelIndex = markup.indexOf('Sell building — $25')
    const saleButtonStart = markup.lastIndexOf('<button', saleLabelIndex)
    const saleButtonEnd = markup.indexOf('</button>', saleLabelIndex) + '</button>'.length
    const saleButton = markup.slice(saleButtonStart, saleButtonEnd)
    expect(saleButton).toBeDefined()
    expect(saleButton).not.toContain("disabled")
    expect(markup).toContain('Mortgage</button>')
    expect(markup).toContain('Settle debt — $100')
  })
})

describe('Debt building sale actions', () => {
  it('shows an enabled sale action for the debtor during another player’s turn', () => {
    const base = createGame(['Ann', 'Bob'])
    const baltic = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const mediterranean = SPACES.findIndex((space) => space.name === 'Mediterranean Avenue')
    const game: GameState = {
      ...base,
      current: 1,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 100 },
      owners: { [baltic]: 0, [mediterranean]: 0 },
      buildings: { [baltic]: 1 },
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 0 } : player),
    }
    const markup = renderPanel(game, false)
    const label = 'Sell building — $25'
    const labelIndex = markup.indexOf(label)
    expect(labelIndex).toBeGreaterThanOrEqual(0)
    const buttonStart = markup.lastIndexOf('<button', labelIndex)
    const buttonEnd = markup.indexOf('</button>', labelIndex)
    expect(markup.slice(buttonStart, buttonEnd)).not.toContain('disabled')
  })
})


describe('Visible dice results', () => {
  it('shows both individual dice and their total after a normal roll', () => {
    const game = { ...createGame(['Ann', 'Bob']), dice: [2, 5] as const }
    const markup = renderPanel(game, false)
    expect(markup).toContain('aria-label="Dice rolled: 2 and 5, total 7"')
    expect(markup).toContain('aria-hidden="true">5')
    expect(markup).toContain('= 7')
  })

  it('shows both dice for a failed Jail attempt', () => {
    const game = {
      ...createGame(['Ann', 'Bob']),
      phase: 'jail' as const,
      dice: [1, 4] as const,
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('aria-label="Dice rolled: 1 and 4, total 5"')
    expect(markup).toContain('aria-hidden="true">4')
    expect(markup).toContain('= 5')
  })
})

describe('GamePanel property auction', () => {
  const auctionGame = (currentBidderId: number | null = 0, currentBid = 0): GameState => {
    const base = createGame(['Ann', 'Bob', 'Cara'])
    return {
      ...base,
      phase: 'auction',
      auction: {
        propertyIndex: SPACES.findIndex((space) => space.name === 'Baltic Avenue'),
        participants: [
          { playerId: 0, status: 'active' },
          { playerId: 1, status: 'active' },
          { playerId: 2, status: 'dropped' },
        ],
        turnOrder: [0, 1, 2],
        currentBidderId,
        currentBid,
        highestBidderId: currentBid > 0 ? 1 : null,
      },
      players: base.players.map((player) => player.id === 1
        ? { ...player, cash: 1200 }
        : player.id === 2 ? { ...player, cash: 900 } : player),
    }
  }

  it('presents the property, offer, leader, next bidder, cash and participant statuses', () => {
    const markup = renderPanel(auctionGame(0, 75), false)

    expect(markup).toContain('Property auction')
    expect(markup).toContain('Baltic Avenue')
    expect(markup).toContain('Current offer</dt><dd>$75')
    expect(markup).toContain('Leading bidder</dt><dd>Bob')
    expect(markup).toContain('Current participant</dt><dd>Ann')
    expect(markup).toContain('Available cash</dt><dd>$1,500')
    expect(markup).toContain('Withdrawn')
    expect(markup).toContain('Pass the device to Ann')
  })


  it('identifies a bankruptcy auction, mortgage interest, remaining queue and next participant', () => {
    const base = auctionGame(0, 75)
    const propertyIndex = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const game: GameState = {
      ...base,
      bankAuctionQueue: { propertyIndices: [SPACES.findIndex((space) => space.name === 'Park Place')], resumePhase: 'roll' },
      mortgaged: [propertyIndex],
    }

    const markup = renderPanel(game, false, true)

    expect(markup).toContain('Bankruptcy property auction')
    expect(markup).toContain('Bank auction — more properties will be auctioned after this one (1 remaining)')
    expect(markup).toContain('Mortgage retained on transfer. Winner must immediately pay $3 interest to the bank.')
    expect(markup).toContain('Current participant</dt><dd>Ann')
    expect(markup).toContain('Next participant</dt><dd>Bob')
    expect(markup).toContain('data-auction-kind="bankruptcy"')
  })

  it('shows the final bank auction in the queue without claiming more properties remain', () => {
    const game: GameState = {
      ...auctionGame(0, 0),
      bankAuctionQueue: { propertyIndices: [], resumePhase: 'endTurn' },
    }

    const markup = renderPanel(game, false, true)

    expect(markup).toContain('Bankruptcy property auction')
    expect(markup).toContain('Bank auction — final property in this queue')
    expect(markup).not.toContain('remaining)')
  })

  it('provides labelled, mobile-friendly numeric bidding controls and disables invalid offers', () => {
    const markup = renderPanel(auctionGame(0, 100), false)

    expect(markup).toContain('for="auction-bid"')
    expect(markup).toContain('inputMode="numeric"')
    expect(markup).toContain('min="101"')
    expect(markup).toContain('max="1500"')
    expect(markup).toContain('disabled="">Raise offer</button>')
    expect(markup).toContain('Drop out')
  })

  it('blocks invalid submissions and sends a valid bid for the acting participant', () => {
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    const values: unknown[] = []
    let stateIndex = 0
    vi.mocked(useState).mockImplementation(((initial: unknown) => {
      const index = stateIndex++
      values[index] ??= initial
      return [
        values[index],
        (next: unknown) => { values[index] = typeof next === 'function' ? next(values[index]) : next },
      ]
    }) as unknown as typeof useState)

    const onAuctionBid = vi.fn()
    const onAuctionDropOut = vi.fn()
    const render = () => {
      stateIndex = 0
      return GamePanel({
        game: auctionGame(1, 75),
        spaceName: 'Baltic Avenue',
        canBuy: false,
        canPayBail: false,
        canPayDebt: false,
        canUseJailCard: false,
        onRoll: vi.fn(),
        onPayBail: vi.fn(),
        onPayDebt: vi.fn(),
        onDeclareBankruptcy: vi.fn(),
        onUseJailCard: vi.fn(),
        onRollForDoubles: vi.fn(),
        onBuy: vi.fn(),
        onPass: vi.fn(),
        onAuctionBid,
        onAuctionDropOut,
        onEndTurn: vi.fn(),
        onMortgage: vi.fn(),
        onUnmortgage: vi.fn(),
        onBuildHouse: vi.fn(),
        onBuildHotel: vi.fn(),
        onSellBuilding: vi.fn(),
        onNewGame: vi.fn(),
        onRestart: vi.fn(),
      })
    }

    try {
      const tree = render()
      const bidInput = findElement(tree, (element) => element.type === 'input' && element.props.id === 'auction-bid')
      const form = findElement(tree, (element) => element.type === 'form')
      expect(bidInput).toBeDefined()
      expect(form).toBeDefined()

      bidInput?.props.onChange?.({ target: { value: '75' } } as never)
      findElement(render(), (element) => element.type === 'form')?.props.onSubmit?.({ preventDefault: vi.fn() } as never)
      expect(onAuctionBid).not.toHaveBeenCalled()

      findElement(render(), (element) => element.type === 'input' && element.props.id === 'auction-bid')
        ?.props.onChange?.({ target: { value: '1201' } } as never)
      findElement(render(), (element) => element.type === 'form')?.props.onSubmit?.({ preventDefault: vi.fn() } as never)
      expect(onAuctionBid).not.toHaveBeenCalled()

      findElement(render(), (element) => element.type === 'input' && element.props.id === 'auction-bid')
        ?.props.onChange?.({ target: { value: '120' } } as never)
      findElement(render(), (element) => element.type === 'form')?.props.onSubmit?.({ preventDefault: vi.fn() } as never)
      expect(onAuctionBid).toHaveBeenCalledWith(1, 120)
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('routes drop-out to the current bidder and changes the displayed participant when state advances', () => {
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    vi.mocked(useState).mockImplementation(((initial: unknown) => [initial, vi.fn()]) as unknown as typeof useState)
    const onAuctionBid = vi.fn()
    const onAuctionDropOut = vi.fn()
    const game = auctionGame(1, 75)
    try {
      const tree = GamePanel({
      game,
      spaceName: 'Baltic Avenue',
      canBuy: false,
      canPayBail: false,
      canPayDebt: false,
      canUseJailCard: false,
      onRoll: vi.fn(),
      onPayBail: vi.fn(),
      onPayDebt: vi.fn(),
      onDeclareBankruptcy: vi.fn(),
      onUseJailCard: vi.fn(),
      onRollForDoubles: vi.fn(),
      onBuy: vi.fn(),
      onPass: vi.fn(),
      onAuctionBid,
      onAuctionDropOut,
      onEndTurn: vi.fn(),
      onMortgage: vi.fn(),
      onUnmortgage: vi.fn(),
      onBuildHouse: vi.fn(),
      onBuildHotel: vi.fn(),
      onSellBuilding: vi.fn(),
      onNewGame: vi.fn(),
      onRestart: vi.fn(),
    })
    const dropButton = findElement(tree, (element) =>
      element.type === 'button' && element.props.children === 'Drop out',
    )

      dropButton?.props.onClick?.()
      expect(onAuctionDropOut).toHaveBeenCalledWith(1)
      expect(renderPanel(auctionGame(0, 75), false)).toContain('Current participant</dt><dd>Ann')
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('announces when no bidder action remains instead of showing active controls', () => {
    const markup = renderPanel(auctionGame(null, 50), false)

    expect(markup).toContain('The auction has no remaining bidder actions.')
    expect(markup).not.toContain('Raise offer')
    expect(markup).not.toContain('Drop out')
  })
})


describe('mobile gameplay sheets', () => {
  it('exposes auction and debt as labelled modal workflows with their primary actions', () => {
    const base = createGame(['Ann', 'Bob'])
    const auction: GameState = {
      ...base,
      phase: 'auction',
      auction: {
        propertyIndex: SPACES.findIndex((space) => space.name === 'Baltic Avenue'),
        participants: [{ playerId: 0, status: 'active' }, { playerId: 1, status: 'active' }],
        turnOrder: [0, 1], currentBidderId: 0, currentBid: 0, highestBidderId: null,
      },
    }
    const auctionMarkup = renderPanel(auction, false)
    expect(auctionMarkup).toContain('data-game-sheet="auction"')
    expect(auctionMarkup).toContain('role="dialog" aria-modal="true"')
    expect(auctionMarkup).toContain('tabindex="-1" data-game-sheet="auction"')
    expect(auctionMarkup).toContain('Raise offer')

    const debt: GameState = {
      ...base,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 100 },
    }
    const debtMarkup = renderPanel(debt, false)
    expect(debtMarkup).toContain('data-game-sheet="debt"')
    expect(debtMarkup).toContain('role="dialog" aria-modal="true"')
    expect(debtMarkup).toContain('tabindex="-1" data-game-sheet="debt"')
    expect(debtMarkup).toContain('Settle debt — $100')
    expect(debtMarkup).toContain('Declare bankruptcy')
  })

  it('keeps the trade form available on desktop and provides an explicit mobile sheet trigger', () => {
    const markup = renderPanel(createGame(['Ann', 'Bob']), false)
    expect(markup).toContain('class="panel__trade-launch"')
    expect(markup).toContain('data-game-sheet="trade-create"')
    expect(markup).toContain('data-sheet-open="false"')
    expect(markup).toContain('Review and send offer')
  })

  it('shows a private handover gate before exposing trade details or actions', () => {
    const game = {
      ...createGame(['Ann', 'Bob']),
      phase: 'trade' as const,
      trade: {
        proposerId: 0, recipientId: 1,
        offer: { cash: 125, properties: [], jailFreeCards: [] },
        request: { cash: 75, properties: [], jailFreeCards: [] },
        resumePhase: 'roll' as const,
      },
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('data-game-sheet="trade-confirmation"')
    expect(markup).toContain('role="dialog" aria-modal="true"')
    expect(markup).toContain('tabindex="-1" data-game-sheet="trade-confirmation"')
    expect(markup).toContain('data-dialog-initial-focus')
    expect(markup).toContain('data-trade-private="true"')
    expect(markup).toContain('Bob — Continue')
    expect(markup).not.toContain('Cash: $125')
    expect(markup).not.toContain('Cash: $75')
    expect(markup).not.toContain('Accept trade')
    expect(markup).not.toContain('Reject trade')
  })
})

describe('player trade interface', () => {
  const baltic = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
  const boardwalk = SPACES.findIndex((space) => space.name === 'Boardwalk')

  function pendingTrade(phase: 'trade' | 'debt' = 'trade'): GameState {
    const base = createGame(['Ann', 'Bob'])
    return {
      ...base,
      phase,
      trade: phase === 'trade' ? {
        proposerId: 0,
        recipientId: 1,
        offer: { cash: 125, properties: [baltic], jailFreeCards: ['chance'] },
        request: { cash: 75, properties: [boardwalk], jailFreeCards: ['communityChest'] },
        resumePhase: 'roll',
      } : null,
      owners: { [baltic]: 0, [boardwalk]: 1 },
      players: base.players.map((player) => player.id === 0
        ? { ...player, jailFreeCards: ['chance'] as const }
        : { ...player, jailFreeCards: ['communityChest'] as const }),
      debt: phase === 'debt' ? { debtorId: 0, creditorId: 1, amount: 200 } : null,
    }
  }

  it('keeps a pending human trade proposal out of the persistent log until handover', () => {
    const base = pendingTrade()
    const proposal = {
      id: 2,
      turn: 1,
      actorId: 0,
      type: 'trade',
      action: 'proposed',
      proposerId: 0,
      recipientId: 1,
      offer: { cash: 125, properties: [baltic], jailFreeCards: ['chance'] },
      request: { cash: 75, properties: [boardwalk], jailFreeCards: ['communityChest'] },
    } as unknown as NonNullable<GameState['events']>[number]
    const markup = renderPanel({ ...base, events: [...(base.events ?? []), proposal] }, false)
    expect(markup).toContain('Game log')
    expect(markup).not.toContain('proposed')
    expect(markup).not.toContain('Cash: $125')
    expect(markup).not.toContain('Cash: $75')
    expect(markup).not.toContain('Baltic Avenue')
    expect(markup).not.toContain('Boardwalk')
  })

  it('keeps offer values, properties and cards out of the DOM until the recipient takes control', () => {
    const markup = renderPanel(pendingTrade(), false)
    expect(markup).toContain('Trade offer — pass the device')
    expect(markup).toContain('Give the device to <strong>Bob</strong>')
    expect(markup).toContain('data-trade-private="true"')
    expect(markup).not.toContain('Ann gives')
    expect(markup).not.toContain('Bob gives')
    expect(markup).not.toContain('Cash: $125')
    expect(markup).not.toContain('Baltic Avenue')
    expect(markup).not.toContain('Chance')
    expect(markup).not.toContain('Cash: $75')
    expect(markup).not.toContain('Boardwalk')
    expect(markup).not.toContain('Community Chest')
  })

  it('skips the private handover gate when the receiving player is computer-controlled', () => {
    const baseGame = pendingTrade()
    const game = { ...baseGame, players: baseGame.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const } : player) }
    const markup = renderPanel(game, false)
    expect(markup).not.toContain('data-trade-private="true"')
    expect(markup).not.toContain('Give the device to')
    expect(markup).toContain('Ann gives')
    expect(markup).toContain('Bob gives')
    expect(markup).toContain('Cash: $125')
    expect(markup).toContain('Cash: $75')
    expect(markup).toContain('The computer is evaluating the offer')
    expect(markup).not.toContain('Accept trade')
    expect(markup).not.toContain('Reject trade')
  })

  it('keeps bot-originated offers private until the human recipient takes the device', () => {
    const baseGame = pendingTrade()
    const game = {
      ...baseGame,
      players: baseGame.players.map((player) => player.id === 0
        ? { ...player, controller: 'computer' as const }
        : player),
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('Trade offer — pass the device')
    expect(markup).toContain('Give the device to <strong>Bob</strong>')
    expect(markup).toContain('data-trade-private="true"')
    expect(markup).not.toContain('Cash: $125')
    expect(markup).not.toContain('Accept trade')
  })

  it('renders both sides only after the recipient handover state is revealed', () => {
    const game = pendingTrade()
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    vi.mocked(useState).mockImplementation(((initial: unknown) => [
      initial === null ? game.trade : initial,
      vi.fn(),
    ]) as unknown as typeof useState)
    try {
      const props = {
        game, spaceName: 'GO', canBuy: false, canPayBail: false, canPayDebt: false, canUseJailCard: false,
        onRoll: vi.fn(), onPayBail: vi.fn(), onPayDebt: vi.fn(), onDeclareBankruptcy: vi.fn(),
        onUseJailCard: vi.fn(), onRollForDoubles: vi.fn(), onBuy: vi.fn(), onPass: vi.fn(),
        onAuctionBid: vi.fn(), onAuctionDropOut: vi.fn(), onEndTurn: vi.fn(),
        onMortgage: vi.fn(), onUnmortgage: vi.fn(), onBuildHouse: vi.fn(), onBuildHotel: vi.fn(),
        onSellBuilding: vi.fn(), onAcceptTrade: vi.fn(), onRejectTrade: vi.fn(), onNewGame: vi.fn(), onRestart: vi.fn(),
      }
      const revealedMarkup = renderToStaticMarkup(React.createElement(GamePanel, props))
      expect(revealedMarkup).toContain('Ann gives')
      expect(revealedMarkup).toContain('Bob gives')
      expect(revealedMarkup).toContain('Cash: $125')
      expect(revealedMarkup).toContain('Baltic Avenue')
      expect(revealedMarkup).toContain('Chance')
      expect(revealedMarkup).toContain('Cash: $75')
      expect(revealedMarkup).toContain('Boardwalk')
      expect(revealedMarkup).toContain('Community Chest')
      expect(revealedMarkup).toContain('Accept trade')
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('provides labelled accept and decline actions for keyboard and assistive technology', () => {
    const game = pendingTrade()
    const onAcceptTrade = vi.fn()
    const onRejectTrade = vi.fn()
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    vi.mocked(useState).mockImplementation(((initial: unknown) => [initial === null ? game.trade : initial, vi.fn()]) as unknown as typeof useState)
    try {
      const tree = GamePanel({
      game, spaceName: 'GO', canBuy: false, canPayBail: false, canPayDebt: false, canUseJailCard: false,
      onRoll: vi.fn(), onPayBail: vi.fn(), onPayDebt: vi.fn(), onDeclareBankruptcy: vi.fn(),
      onUseJailCard: vi.fn(), onRollForDoubles: vi.fn(), onBuy: vi.fn(), onPass: vi.fn(),
      onAuctionBid: vi.fn(), onAuctionDropOut: vi.fn(), onEndTurn: vi.fn(),
      onMortgage: vi.fn(), onUnmortgage: vi.fn(), onBuildHouse: vi.fn(), onBuildHotel: vi.fn(),
        onSellBuilding: vi.fn(), onAcceptTrade, onRejectTrade, onNewGame: vi.fn(), onRestart: vi.fn(),
      })
    const dialog = findElement(tree, (element) => element.type === 'section' && element.props.role === 'dialog')
    expect(dialog?.props['aria-modal']).toBe('true')
    const accept = findElement(tree, (element) => element.type === 'button' && element.props.children === 'Accept trade')
    const decline = findElement(tree, (element) => element.type === 'button' && element.props.children === 'Reject trade')
    expect(accept).toBeDefined()
    expect(decline).toBeDefined()
    accept?.props.onClick()
    decline?.props.onClick()
      expect(onAcceptTrade).toHaveBeenCalledOnce()
      expect(onRejectTrade).toHaveBeenCalledOnce()
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('offers trade creation during debt and identifies the debtor assets', () => {
    const markup = renderPanel(pendingTrade('debt'), false)
    expect(markup).toContain('Propose trade')
    expect(markup).toContain('Choose a player')
    expect(markup).toContain('Cash (available: $1,500)')
    expect(markup).toContain('Baltic Avenue')
    expect(markup).not.toContain('Boardwalk</label>')
  })

  it('renders an accessible, responsive offer form with both asset directions', () => {
    const markup = renderPanel(createGame(['Ann', 'Bob']), false)
    expect(markup).toContain('aria-labelledby="trade-create-heading"')
    expect(markup).toContain('for="trade-recipient"')
    expect(markup).toContain('for="trade-offer-cash"')
    expect(markup).toContain('for="trade-request-cash"')
    expect(markup).toContain('You give')
    expect(markup).toContain('You receive')
    expect(markup).toContain('Review and send offer')
  })
})


describe('edition-aware currency in GamePanel controls and panels', () => {
  it.each([
    { editionId: 'usa', cash: '$1,234', price: '$60', mortgage: '$30', house: '$50' },
    { editionId: 'europe', cash: '1.234 €', price: '60 €', mortgage: '30 €', house: '50 €' },
    { editionId: 'poland', cash: '1 234 zł', price: '60 zł', mortgage: '30 zł', house: '50 zł' },
  ])('formats player balances and property action amounts for the $editionId edition without duplicate symbols', ({
    editionId, cash, price, mortgage, house,
  }) => {
    const base = createGame(['Ann', 'Bob'], { editionId })
    const game: GameState = {
      ...base,
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 1234 } : player),
      owners: { 1: 0, 3: 0 },
    }

    const markup = renderPanel(game, false)

    expect(markup).toContain(`<strong>Ann</strong> — ${cash}`)
    expect(markup).toContain(`<dt>Purchase price:</dt><dd>${price}</dd>`)
    expect(markup).toContain(`<dt>Mortgage value:</dt><dd>${mortgage}</dd>`)
    expect(markup).toContain(`Build house — ${house}`)
    expect(markup).not.toContain(`${cash.replace(/[0-9., ]/g, '')}${cash}`)
  })
})


describe('mobile action bar phase coverage', () => {
  it.each([
    ['roll', 'Roll dice'],
    ['jail', ''],
    ['decision', ''],
    ['endTurn', 'End turn'],
    ['auction', 'Raise offer'],
    ['debt', 'Settle debt'],
    ['trade', ''],
    ['gameOver', ''],
  ] as const)('renders the primary mobile action for the %s phase', (phase, expectedAction) => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      phase,
      debt: phase === 'debt' ? { debtorId: 0, creditorId: 1, amount: 100 } : null,
      auction: phase === 'auction' ? {
        propertyIndex: 1,
        participants: [{ playerId: 0, status: 'active' }, { playerId: 1, status: 'active' }],
        turnOrder: [0, 1], currentBidderId: 1, currentBid: 0, highestBidderId: null,
      } : null,
      trade: phase === 'trade' ? {
        proposerId: 0, recipientId: 1,
        offer: { cash: 0, properties: [], jailFreeCards: [] },
        request: { cash: 0, properties: [], jailFreeCards: [] },
        resumePhase: 'roll',
      } : null,
    }
    const markup = renderPanel(game, false)
    const actionBar = markup.slice(markup.indexOf('class="mobile-action-bar"'), markup.indexOf('<div class="panel__actions"'))
    expect(actionBar).toContain('role="region"')
    if (expectedAction) {
      expect(actionBar).toContain(expectedAction)
    } else {
      expect(actionBar).not.toContain('<button')
    }
  })
})

describe('computer player presentation', () => {
  it.each([
    ['en', 'Computer', 'Normal'],
    ['pl', 'Komputer', 'Normalny'],
    ['es', 'Ordenador', 'Normal'],
  ] as const)('labels computer players and their difficulty in the Players panel in %s', (language, label, difficulty) => {
    const baseGame = createGame(['Human', 'Bot'])
    const game = { ...baseGame, players: baseGame.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const, difficulty: 'normal' as const } : player) }
    const markup = renderPanel(game, false, false, language)
    expect(markup).toContain(label)
    expect(markup).toContain('🤖')
    expect(markup).toContain('aria-label=')
    expect(markup).toContain('Bot')
    expect(markup).toContain(difficulty)
  })

  it.each([
    ['en', 'Easy', 'Normal', 'Hard'],
    ['pl', 'Łatwy', 'Normalny', 'Trudny'],
    ['es', 'Fácil', 'Normal', 'Difícil'],
  ] as const)('shows every computer difficulty in the Players panel in %s', (language, easy, normal, hard) => {
    for (const [difficulty, label] of [['easy', easy], ['normal', normal], ['hard', hard]] as const) {
      const baseGame = createGame(['Human', 'Bot'])
      const game = {
        ...baseGame,
        players: baseGame.players.map((player) => player.id === 1
          ? { ...player, controller: 'computer' as const, difficulty }
          : player),
      }
      expect(renderPanel(game, false, false, language)).toContain(label)
    }
  })

  it.each(['usa', 'europe', 'poland'] as const)('shows computer status in the Players panel on the %s edition', (editionId) => {
    for (const [language, label] of [['en', 'Computer'], ['pl', 'Komputer'], ['es', 'Ordenador']] as const) {
      const baseGame = createGame(['Human', 'Bot'], { editionId })
      const game = { ...baseGame, players: baseGame.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const } : player) }
      const markup = renderPanel(game, false, false, language)
      expect(markup).toContain('🤖')
      expect(markup).toContain(label)
      expect(markup).toContain('Bot')
    }
  })
})


describe('Stage 41 navigation state and panel content', () => {
  it('marks the correct active player after a turn change without hiding secondary panels', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      current: 1,
      phase: 'roll',
      owners: { 1: 0, 3: 1 },
    }
    const tree = GamePanel({
      game, spaceName: 'Mediterranean Avenue', canBuy: false,
      canPayBail: false, canPayDebt: false, canUseJailCard: false,
      onRoll: vi.fn(), onPayBail: vi.fn(), onPayDebt: vi.fn(), onDeclareBankruptcy: vi.fn(),
      onUseJailCard: vi.fn(), onRollForDoubles: vi.fn(), onBuy: vi.fn(), onPass: vi.fn(),
      onAuctionBid: vi.fn(), onAuctionDropOut: vi.fn(), onEndTurn: vi.fn(),
      onMortgage: vi.fn(), onUnmortgage: vi.fn(), onBuildHouse: vi.fn(), onBuildHotel: vi.fn(),
      onSellBuilding: vi.fn(), onNewGame: vi.fn(), onRestart: vi.fn(),
    })
    const players = findElement(tree, (element) => element.props.id === 'mobile-players-panel')
    const properties = findElement(tree, (element) => element.props.id === 'mobile-properties-panel')
    const log = findElement(tree, (element) => element.props.id === 'mobile-log-panel')
    const activePlayer = findElement(players, (element) =>
      element.type === 'li' && element.props['aria-current'] === 'true',
    )
    expect(activePlayer).toBeDefined()
    expect(activePlayer?.props.children).toEqual(expect.anything())
    expect(findElement(activePlayer, (element) => element.type === 'strong')?.props.children).toBe('Bob')
    expect(findElement(properties, (element) => element.type === 'strong' && element.props.children === 'Mediterranean Avenue')).toBeUndefined()
    expect(findElement(properties, (element) => element.type === 'strong' && element.props.children === 'Baltic Avenue')).toBeDefined()
    expect(log).toBeDefined()
  })

  it('keeps the existing player list, owned-property summary and event history available through navigation', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      owners: { 1: 0 },
      events: [
        ...(base.events ?? []),
        { id: 2, turn: 1, actorId: 0, type: 'propertyPurchased', propertyIndex: 1, price: 60 },
      ],
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('id="mobile-players-panel"')
    expect(markup).toContain('Ann')
    expect(markup).toContain('Mediterranean Avenue')
    expect(markup).toContain('id="mobile-properties-panel"')
    expect(markup).toContain('id="mobile-log-panel"')
    expect(markup).toContain('Ann bought Mediterranean Avenue for $60')
  })
})


describe('Stage 41 mandatory contextual decisions', () => {
  it('presents property purchase and pass as a focused mandatory dialog', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      phase: 'decision',
      players: base.players.map((player) => player.id === 0 ? { ...player, position: 5 } : player),
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('data-game-sheet="purchase"')
    expect(markup).toContain('role="dialog"')
    expect(markup).toContain('aria-modal="true"')
    expect(markup).toContain('Reading Railroad')
    expect(markup).toContain('Buy property')
    expect(markup).toContain('Pass')
    expect(markup).not.toContain('class="panel__message"')
  })

  it('presents jail choices as a mandatory dialog and removes duplicate inline actions', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      phase: 'jail',
      players: base.players.map((player) => player.id === 0 ? { ...player, inJail: true } : player),
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('data-game-sheet="jail"')
    expect(markup).toContain('role="dialog"')
    expect(markup).toContain('aria-modal="true"')
    expect(markup).toContain('Pay bail')
    expect(markup).toContain('Roll for doubles')
    expect(markup.match(/Pay bail/g)?.length).toBe(1)
  })

  it('presents final standings and New game inside a focused game-over dialog', () => {
    const game: GameState = { ...createGame(['Ann', 'Bob']), phase: 'gameOver', winnerId: 0 }
    const markup = renderPanel(game, false)
    expect(markup).toContain('class="panel__game-over contextual-decision mobile-game-sheet"')
    expect(markup).toContain('role="dialog"')
    expect(markup).toContain('aria-modal="true"')
    expect(markup).toContain('Final standings')
    expect(markup).toContain('New game')
  })

  it('keeps auction, debt and trade as modal decisions with dialog semantics', () => {
    const base = createGame(['Ann', 'Bob'])
    const auction: GameState = {
      ...base,
      phase: 'auction',
      auction: {
        propertyIndex: 1,
        participants: [{ playerId: 0, status: 'active' }, { playerId: 1, status: 'active' }],
        turnOrder: [0, 1],
        currentBidderId: 0,
        currentBid: 0,
        highestBidderId: null,
      },
    }
    expect(renderPanel(auction, false)).toContain('data-game-sheet="auction"')
    expect(renderPanel(auction, false)).toContain('aria-modal="true"')

    const debt: GameState = {
      ...base,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 100 },
    }
    expect(renderPanel(debt, false)).toContain('data-game-sheet="debt"')
    expect(renderPanel(debt, false)).toContain('aria-modal="true"')

    const trade: GameState = {
      ...base,
      phase: 'trade',
      trade: {
        proposerId: 0, recipientId: 1,
        offer: { cash: 0, properties: [], jailFreeCards: [] },
        request: { cash: 0, properties: [], jailFreeCards: [] },
        resumePhase: 'roll',
      },
    }
    expect(renderPanel(trade, false)).toContain('data-game-sheet="trade-confirmation"')
    expect(renderPanel(trade, false)).toContain('aria-modal="true"')
    expect(renderPanel(trade, false)).toContain('data-trade-private="true"')
  })
})


  it('does not open human decision dialogs for computer-controlled turns', () => {
    const base = createGame(['Ann', 'Bot'])
    const computer = {
      ...base,
      current: 1,
      players: base.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const } : player),
    }
    expect(renderPanel({ ...computer, phase: 'decision' }, false)).not.toContain('data-game-sheet="purchase"')
    expect(renderPanel({ ...computer, phase: 'jail' }, false)).not.toContain('data-game-sheet="jail"')
  })


describe('Stage 41 localized navigation semantics', () => {
  it.each([
    ['en', 'Game panel navigation', 'Game'],
    ['pl', 'Nawigacja panelu gry', 'Gra'],
    ['es', 'Navegación del panel de juego', 'Juego'],
  ] as const)('renders translated tab names and accessible relationships in %s', (language, navigationLabel, gameLabel) => {
    const dictionary = getDictionary(language)
    const markup = renderPanel(createGame(['Ann', 'Bob']), false, false, language)

    expect(markup).toContain(`aria-label="${navigationLabel}"`)
    expect(markup).toContain(`>${gameLabel}</button>`)
    expect(markup).toContain(`>${dictionary.common.players}</button>`)
    expect(markup).toContain(`>${dictionary.common.properties}</button>`)
    expect(markup).toContain(`>${dictionary.log.title}</button>`)
    expect(markup).toContain('aria-controls="mobile-game-panel"')
    expect(markup).toContain('aria-controls="mobile-players-panel"')
    expect(markup).toContain('aria-controls="mobile-properties-panel"')
    expect(markup).toContain('aria-controls="mobile-log-panel"')
  })
})
 + cost + '</dd>')
    expect(markup).toContain('Unmortgage — $' + cost)
    expect(markup).toContain('disabled=""')
  })

  it('enables unmortgaging when the player has exactly the required cash', () => {
    const base = createGame(['Ann', 'Bob'])
    const index = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const cost = unmortgageCost(SPACES[index] as Extract<typeof SPACES[number], { price: number }>)
    const game: GameState = {
      ...base,
      owners: { [index]: 0 },
      mortgaged: [index],
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: cost } : player),
    }
    const markup = renderPanel(game, false)
    const label = 'Unmortgage — $' + cost
    const labelIndex = markup.indexOf(label)
    const buttonStart = markup.lastIndexOf('<button', labelIndex)
    const buttonEnd = markup.indexOf('</button>', labelIndex) + '</button>'.length
    const buttonMarkup = markup.slice(buttonStart, buttonEnd)

    expect(buttonMarkup).toContain(label)
    expect(buttonMarkup).not.toContain('disabled')
  })
  it('calls the unmortgage action for the selected mortgaged property', () => {
    const base = createGame(['Ann', 'Bob'])
    const index = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const game: GameState = {
      ...base,
      owners: { [index]: 0 },
      mortgaged: [index],
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 100 } : player),
    }
    const onUnmortgage = vi.fn()
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    vi.mocked(useState).mockImplementation(((initial: unknown) => [initial, vi.fn()]) as unknown as typeof useState)
    try {
      const tree = GamePanel({
        game,
        spaceName: 'GO',
        canBuy: false,
        canPayBail: false,
        canPayDebt: false,
        canUseJailCard: false,
        onRoll: vi.fn(),
        onPayBail: vi.fn(),
        onPayDebt: vi.fn(),
        onDeclareBankruptcy: vi.fn(),
        onUseJailCard: vi.fn(),
        onRollForDoubles: vi.fn(),
        onBuy: vi.fn(),
        onPass: vi.fn(),
        onAuctionBid: vi.fn(),
        onAuctionDropOut: vi.fn(),
        onEndTurn: vi.fn(),
        onMortgage: vi.fn(),
        onUnmortgage,
        onBuildHouse: vi.fn(),
      onBuildHotel: vi.fn(),
      onSellBuilding: vi.fn(),
        onNewGame: vi.fn(),
        onRestart: vi.fn(),
      })
      const button = findElement(tree, (element) =>
        element.type === 'button' &&
        renderToStaticMarkup(element).includes('Unmortgage —'),
      )
      expect(button).toBeDefined()
      expect(button?.props.disabled).toBe(false)
      button?.props.onClick?.()
      expect(onUnmortgage).toHaveBeenCalledWith(index)
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('explains the immediate interest when mortgaged property is transferred', () => {
    const base = createGame(['Ann', 'Bob', 'Cara'])
    const index = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const game: GameState = {
      ...base,
      phase: 'endTurn',
      owners: { [index]: 0 },
      mortgaged: [index],
      bankruptcySummary: {
        debtorName: 'Bob',
        creditorName: 'Ann',
        cash: 0,
        properties: ['Baltic Avenue'],
        buildingProceeds: 0,
        jailFreeCards: [],
      },
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('immediately charged $3 in 10% mortgage interest')
    expect(markup).toContain('remain mortgaged')
  })
})


describe('Debt building sale controls', () => {
  it('enables selling an eligible building while the debtor resolves an obligation', () => {
    const base = createGame(['Ann', 'Bob'])
    const baltic = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const oriental = SPACES.findIndex((space) => space.name === 'Mediterranean Avenue')
    const game: GameState = {
      ...base,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 100 },
      owners: { [baltic]: 0, [oriental]: 0 },
      buildings: { [baltic]: 1 },
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 0 } : player),
    }
    const markup = renderPanel(game, false)
    const saleLabelIndex = markup.indexOf('Sell building — $25')
    const saleButtonStart = markup.lastIndexOf('<button', saleLabelIndex)
    const saleButtonEnd = markup.indexOf('</button>', saleLabelIndex) + '</button>'.length
    const saleButton = markup.slice(saleButtonStart, saleButtonEnd)
    expect(saleButton).toBeDefined()
    expect(saleButton).not.toContain("disabled")
    expect(markup).toContain('Mortgage</button>')
    expect(markup).toContain('Settle debt — $100')
  })
})

describe('Debt building sale actions', () => {
  it('shows an enabled sale action for the debtor during another player’s turn', () => {
    const base = createGame(['Ann', 'Bob'])
    const baltic = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const mediterranean = SPACES.findIndex((space) => space.name === 'Mediterranean Avenue')
    const game: GameState = {
      ...base,
      current: 1,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 100 },
      owners: { [baltic]: 0, [mediterranean]: 0 },
      buildings: { [baltic]: 1 },
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 0 } : player),
    }
    const markup = renderPanel(game, false)
    const label = 'Sell building — $25'
    const labelIndex = markup.indexOf(label)
    expect(labelIndex).toBeGreaterThanOrEqual(0)
    const buttonStart = markup.lastIndexOf('<button', labelIndex)
    const buttonEnd = markup.indexOf('</button>', labelIndex)
    expect(markup.slice(buttonStart, buttonEnd)).not.toContain('disabled')
  })
})


describe('Visible dice results', () => {
  it('shows both individual dice and their total after a normal roll', () => {
    const game = { ...createGame(['Ann', 'Bob']), dice: [2, 5] as const }
    const markup = renderPanel(game, false)
    expect(markup).toContain('aria-label="Dice rolled: 2 and 5, total 7"')
    expect(markup).toContain('aria-hidden="true">5')
    expect(markup).toContain('= 7')
  })

  it('shows both dice for a failed Jail attempt', () => {
    const game = {
      ...createGame(['Ann', 'Bob']),
      phase: 'jail' as const,
      dice: [1, 4] as const,
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('aria-label="Dice rolled: 1 and 4, total 5"')
    expect(markup).toContain('aria-hidden="true">4')
    expect(markup).toContain('= 5')
  })
})

describe('GamePanel property auction', () => {
  const auctionGame = (currentBidderId: number | null = 0, currentBid = 0): GameState => {
    const base = createGame(['Ann', 'Bob', 'Cara'])
    return {
      ...base,
      phase: 'auction',
      auction: {
        propertyIndex: SPACES.findIndex((space) => space.name === 'Baltic Avenue'),
        participants: [
          { playerId: 0, status: 'active' },
          { playerId: 1, status: 'active' },
          { playerId: 2, status: 'dropped' },
        ],
        turnOrder: [0, 1, 2],
        currentBidderId,
        currentBid,
        highestBidderId: currentBid > 0 ? 1 : null,
      },
      players: base.players.map((player) => player.id === 1
        ? { ...player, cash: 1200 }
        : player.id === 2 ? { ...player, cash: 900 } : player),
    }
  }

  it('presents the property, offer, leader, next bidder, cash and participant statuses', () => {
    const markup = renderPanel(auctionGame(0, 75), false)

    expect(markup).toContain('Property auction')
    expect(markup).toContain('Baltic Avenue')
    expect(markup).toContain('Current offer</dt><dd>$75')
    expect(markup).toContain('Leading bidder</dt><dd>Bob')
    expect(markup).toContain('Current participant</dt><dd>Ann')
    expect(markup).toContain('Available cash</dt><dd>$1,500')
    expect(markup).toContain('Withdrawn')
    expect(markup).toContain('Pass the device to Ann')
  })


  it('identifies a bankruptcy auction, mortgage interest, remaining queue and next participant', () => {
    const base = auctionGame(0, 75)
    const propertyIndex = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const game: GameState = {
      ...base,
      bankAuctionQueue: { propertyIndices: [SPACES.findIndex((space) => space.name === 'Park Place')], resumePhase: 'roll' },
      mortgaged: [propertyIndex],
    }

    const markup = renderPanel(game, false, true)

    expect(markup).toContain('Bankruptcy property auction')
    expect(markup).toContain('Bank auction — more properties will be auctioned after this one (1 remaining)')
    expect(markup).toContain('Mortgage retained on transfer. Winner must immediately pay $3 interest to the bank.')
    expect(markup).toContain('Current participant</dt><dd>Ann')
    expect(markup).toContain('Next participant</dt><dd>Bob')
    expect(markup).toContain('data-auction-kind="bankruptcy"')
  })

  it('shows the final bank auction in the queue without claiming more properties remain', () => {
    const game: GameState = {
      ...auctionGame(0, 0),
      bankAuctionQueue: { propertyIndices: [], resumePhase: 'endTurn' },
    }

    const markup = renderPanel(game, false, true)

    expect(markup).toContain('Bankruptcy property auction')
    expect(markup).toContain('Bank auction — final property in this queue')
    expect(markup).not.toContain('remaining)')
  })

  it('provides labelled, mobile-friendly numeric bidding controls and disables invalid offers', () => {
    const markup = renderPanel(auctionGame(0, 100), false)

    expect(markup).toContain('for="auction-bid"')
    expect(markup).toContain('inputMode="numeric"')
    expect(markup).toContain('min="101"')
    expect(markup).toContain('max="1500"')
    expect(markup).toContain('disabled="">Raise offer</button>')
    expect(markup).toContain('Drop out')
  })

  it('blocks invalid submissions and sends a valid bid for the acting participant', () => {
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    const values: unknown[] = []
    let stateIndex = 0
    vi.mocked(useState).mockImplementation(((initial: unknown) => {
      const index = stateIndex++
      values[index] ??= initial
      return [
        values[index],
        (next: unknown) => { values[index] = typeof next === 'function' ? next(values[index]) : next },
      ]
    }) as unknown as typeof useState)

    const onAuctionBid = vi.fn()
    const onAuctionDropOut = vi.fn()
    const render = () => {
      stateIndex = 0
      return GamePanel({
        game: auctionGame(1, 75),
        spaceName: 'Baltic Avenue',
        canBuy: false,
        canPayBail: false,
        canPayDebt: false,
        canUseJailCard: false,
        onRoll: vi.fn(),
        onPayBail: vi.fn(),
        onPayDebt: vi.fn(),
        onDeclareBankruptcy: vi.fn(),
        onUseJailCard: vi.fn(),
        onRollForDoubles: vi.fn(),
        onBuy: vi.fn(),
        onPass: vi.fn(),
        onAuctionBid,
        onAuctionDropOut,
        onEndTurn: vi.fn(),
        onMortgage: vi.fn(),
        onUnmortgage: vi.fn(),
        onBuildHouse: vi.fn(),
        onBuildHotel: vi.fn(),
        onSellBuilding: vi.fn(),
        onNewGame: vi.fn(),
        onRestart: vi.fn(),
      })
    }

    try {
      const tree = render()
      const bidInput = findElement(tree, (element) => element.type === 'input' && element.props.id === 'auction-bid')
      const form = findElement(tree, (element) => element.type === 'form')
      expect(bidInput).toBeDefined()
      expect(form).toBeDefined()

      bidInput?.props.onChange?.({ target: { value: '75' } } as never)
      findElement(render(), (element) => element.type === 'form')?.props.onSubmit?.({ preventDefault: vi.fn() } as never)
      expect(onAuctionBid).not.toHaveBeenCalled()

      findElement(render(), (element) => element.type === 'input' && element.props.id === 'auction-bid')
        ?.props.onChange?.({ target: { value: '1201' } } as never)
      findElement(render(), (element) => element.type === 'form')?.props.onSubmit?.({ preventDefault: vi.fn() } as never)
      expect(onAuctionBid).not.toHaveBeenCalled()

      findElement(render(), (element) => element.type === 'input' && element.props.id === 'auction-bid')
        ?.props.onChange?.({ target: { value: '120' } } as never)
      findElement(render(), (element) => element.type === 'form')?.props.onSubmit?.({ preventDefault: vi.fn() } as never)
      expect(onAuctionBid).toHaveBeenCalledWith(1, 120)
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('routes drop-out to the current bidder and changes the displayed participant when state advances', () => {
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    vi.mocked(useState).mockImplementation(((initial: unknown) => [initial, vi.fn()]) as unknown as typeof useState)
    const onAuctionBid = vi.fn()
    const onAuctionDropOut = vi.fn()
    const game = auctionGame(1, 75)
    try {
      const tree = GamePanel({
      game,
      spaceName: 'Baltic Avenue',
      canBuy: false,
      canPayBail: false,
      canPayDebt: false,
      canUseJailCard: false,
      onRoll: vi.fn(),
      onPayBail: vi.fn(),
      onPayDebt: vi.fn(),
      onDeclareBankruptcy: vi.fn(),
      onUseJailCard: vi.fn(),
      onRollForDoubles: vi.fn(),
      onBuy: vi.fn(),
      onPass: vi.fn(),
      onAuctionBid,
      onAuctionDropOut,
      onEndTurn: vi.fn(),
      onMortgage: vi.fn(),
      onUnmortgage: vi.fn(),
      onBuildHouse: vi.fn(),
      onBuildHotel: vi.fn(),
      onSellBuilding: vi.fn(),
      onNewGame: vi.fn(),
      onRestart: vi.fn(),
    })
    const dropButton = findElement(tree, (element) =>
      element.type === 'button' && element.props.children === 'Drop out',
    )

      dropButton?.props.onClick?.()
      expect(onAuctionDropOut).toHaveBeenCalledWith(1)
      expect(renderPanel(auctionGame(0, 75), false)).toContain('Current participant</dt><dd>Ann')
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('announces when no bidder action remains instead of showing active controls', () => {
    const markup = renderPanel(auctionGame(null, 50), false)

    expect(markup).toContain('The auction has no remaining bidder actions.')
    expect(markup).not.toContain('Raise offer')
    expect(markup).not.toContain('Drop out')
  })
})


describe('mobile gameplay sheets', () => {
  it('exposes auction and debt as labelled modal workflows with their primary actions', () => {
    const base = createGame(['Ann', 'Bob'])
    const auction: GameState = {
      ...base,
      phase: 'auction',
      auction: {
        propertyIndex: SPACES.findIndex((space) => space.name === 'Baltic Avenue'),
        participants: [{ playerId: 0, status: 'active' }, { playerId: 1, status: 'active' }],
        turnOrder: [0, 1], currentBidderId: 0, currentBid: 0, highestBidderId: null,
      },
    }
    const auctionMarkup = renderPanel(auction, false)
    expect(auctionMarkup).toContain('data-game-sheet="auction"')
    expect(auctionMarkup).toContain('role="dialog" aria-modal="true"')
    expect(auctionMarkup).toContain('tabindex="-1" data-game-sheet="auction"')
    expect(auctionMarkup).toContain('Raise offer')

    const debt: GameState = {
      ...base,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 100 },
    }
    const debtMarkup = renderPanel(debt, false)
    expect(debtMarkup).toContain('data-game-sheet="debt"')
    expect(debtMarkup).toContain('role="dialog" aria-modal="true"')
    expect(debtMarkup).toContain('tabindex="-1" data-game-sheet="debt"')
    expect(debtMarkup).toContain('Settle debt — $100')
    expect(debtMarkup).toContain('Declare bankruptcy')
  })

  it('keeps the trade form available on desktop and provides an explicit mobile sheet trigger', () => {
    const markup = renderPanel(createGame(['Ann', 'Bob']), false)
    expect(markup).toContain('class="panel__trade-launch"')
    expect(markup).toContain('data-game-sheet="trade-create"')
    expect(markup).toContain('data-sheet-open="false"')
    expect(markup).toContain('Review and send offer')
  })

  it('shows a private handover gate before exposing trade details or actions', () => {
    const game = {
      ...createGame(['Ann', 'Bob']),
      phase: 'trade' as const,
      trade: {
        proposerId: 0, recipientId: 1,
        offer: { cash: 125, properties: [], jailFreeCards: [] },
        request: { cash: 75, properties: [], jailFreeCards: [] },
        resumePhase: 'roll' as const,
      },
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('data-game-sheet="trade-confirmation"')
    expect(markup).toContain('role="dialog" aria-modal="true"')
    expect(markup).toContain('tabindex="-1" data-game-sheet="trade-confirmation"')
    expect(markup).toContain('data-dialog-initial-focus')
    expect(markup).toContain('data-trade-private="true"')
    expect(markup).toContain('Bob — Continue')
    expect(markup).not.toContain('Cash: $125')
    expect(markup).not.toContain('Cash: $75')
    expect(markup).not.toContain('Accept trade')
    expect(markup).not.toContain('Reject trade')
  })
})

describe('player trade interface', () => {
  const baltic = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
  const boardwalk = SPACES.findIndex((space) => space.name === 'Boardwalk')

  function pendingTrade(phase: 'trade' | 'debt' = 'trade'): GameState {
    const base = createGame(['Ann', 'Bob'])
    return {
      ...base,
      phase,
      trade: phase === 'trade' ? {
        proposerId: 0,
        recipientId: 1,
        offer: { cash: 125, properties: [baltic], jailFreeCards: ['chance'] },
        request: { cash: 75, properties: [boardwalk], jailFreeCards: ['communityChest'] },
        resumePhase: 'roll',
      } : null,
      owners: { [baltic]: 0, [boardwalk]: 1 },
      players: base.players.map((player) => player.id === 0
        ? { ...player, jailFreeCards: ['chance'] as const }
        : { ...player, jailFreeCards: ['communityChest'] as const }),
      debt: phase === 'debt' ? { debtorId: 0, creditorId: 1, amount: 200 } : null,
    }
  }

  it('keeps a pending human trade proposal out of the persistent log until handover', () => {
    const base = pendingTrade()
    const proposal = {
      id: 2,
      turn: 1,
      actorId: 0,
      type: 'trade',
      action: 'proposed',
      proposerId: 0,
      recipientId: 1,
      offer: { cash: 125, properties: [baltic], jailFreeCards: ['chance'] },
      request: { cash: 75, properties: [boardwalk], jailFreeCards: ['communityChest'] },
    } as unknown as NonNullable<GameState['events']>[number]
    const markup = renderPanel({ ...base, events: [...(base.events ?? []), proposal] }, false)
    expect(markup).toContain('Game log')
    expect(markup).not.toContain('proposed')
    expect(markup).not.toContain('Cash: $125')
    expect(markup).not.toContain('Cash: $75')
    expect(markup).not.toContain('Baltic Avenue')
    expect(markup).not.toContain('Boardwalk')
  })

  it('keeps offer values, properties and cards out of the DOM until the recipient takes control', () => {
    const markup = renderPanel(pendingTrade(), false)
    expect(markup).toContain('Trade offer — pass the device')
    expect(markup).toContain('Give the device to <strong>Bob</strong>')
    expect(markup).toContain('data-trade-private="true"')
    expect(markup).not.toContain('Ann gives')
    expect(markup).not.toContain('Bob gives')
    expect(markup).not.toContain('Cash: $125')
    expect(markup).not.toContain('Baltic Avenue')
    expect(markup).not.toContain('Chance')
    expect(markup).not.toContain('Cash: $75')
    expect(markup).not.toContain('Boardwalk')
    expect(markup).not.toContain('Community Chest')
  })

  it('skips the private handover gate when the receiving player is computer-controlled', () => {
    const baseGame = pendingTrade()
    const game = { ...baseGame, players: baseGame.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const } : player) }
    const markup = renderPanel(game, false)
    expect(markup).not.toContain('data-trade-private="true"')
    expect(markup).not.toContain('Give the device to')
    expect(markup).toContain('Ann gives')
    expect(markup).toContain('Bob gives')
    expect(markup).toContain('Cash: $125')
    expect(markup).toContain('Cash: $75')
    expect(markup).toContain('The computer is evaluating the offer')
    expect(markup).not.toContain('Accept trade')
    expect(markup).not.toContain('Reject trade')
  })

  it('keeps bot-originated offers private until the human recipient takes the device', () => {
    const baseGame = pendingTrade()
    const game = {
      ...baseGame,
      players: baseGame.players.map((player) => player.id === 0
        ? { ...player, controller: 'computer' as const }
        : player),
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('Trade offer — pass the device')
    expect(markup).toContain('Give the device to <strong>Bob</strong>')
    expect(markup).toContain('data-trade-private="true"')
    expect(markup).not.toContain('Cash: $125')
    expect(markup).not.toContain('Accept trade')
  })

  it('renders both sides only after the recipient handover state is revealed', () => {
    const game = pendingTrade()
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    vi.mocked(useState).mockImplementation(((initial: unknown) => [
      initial === null ? game.trade : initial,
      vi.fn(),
    ]) as unknown as typeof useState)
    try {
      const props = {
        game, spaceName: 'GO', canBuy: false, canPayBail: false, canPayDebt: false, canUseJailCard: false,
        onRoll: vi.fn(), onPayBail: vi.fn(), onPayDebt: vi.fn(), onDeclareBankruptcy: vi.fn(),
        onUseJailCard: vi.fn(), onRollForDoubles: vi.fn(), onBuy: vi.fn(), onPass: vi.fn(),
        onAuctionBid: vi.fn(), onAuctionDropOut: vi.fn(), onEndTurn: vi.fn(),
        onMortgage: vi.fn(), onUnmortgage: vi.fn(), onBuildHouse: vi.fn(), onBuildHotel: vi.fn(),
        onSellBuilding: vi.fn(), onAcceptTrade: vi.fn(), onRejectTrade: vi.fn(), onNewGame: vi.fn(), onRestart: vi.fn(),
      }
      const revealedMarkup = renderToStaticMarkup(React.createElement(GamePanel, props))
      expect(revealedMarkup).toContain('Ann gives')
      expect(revealedMarkup).toContain('Bob gives')
      expect(revealedMarkup).toContain('Cash: $125')
      expect(revealedMarkup).toContain('Baltic Avenue')
      expect(revealedMarkup).toContain('Chance')
      expect(revealedMarkup).toContain('Cash: $75')
      expect(revealedMarkup).toContain('Boardwalk')
      expect(revealedMarkup).toContain('Community Chest')
      expect(revealedMarkup).toContain('Accept trade')
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('provides labelled accept and decline actions for keyboard and assistive technology', () => {
    const game = pendingTrade()
    const onAcceptTrade = vi.fn()
    const onRejectTrade = vi.fn()
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    vi.mocked(useState).mockImplementation(((initial: unknown) => [initial === null ? game.trade : initial, vi.fn()]) as unknown as typeof useState)
    try {
      const tree = GamePanel({
      game, spaceName: 'GO', canBuy: false, canPayBail: false, canPayDebt: false, canUseJailCard: false,
      onRoll: vi.fn(), onPayBail: vi.fn(), onPayDebt: vi.fn(), onDeclareBankruptcy: vi.fn(),
      onUseJailCard: vi.fn(), onRollForDoubles: vi.fn(), onBuy: vi.fn(), onPass: vi.fn(),
      onAuctionBid: vi.fn(), onAuctionDropOut: vi.fn(), onEndTurn: vi.fn(),
      onMortgage: vi.fn(), onUnmortgage: vi.fn(), onBuildHouse: vi.fn(), onBuildHotel: vi.fn(),
        onSellBuilding: vi.fn(), onAcceptTrade, onRejectTrade, onNewGame: vi.fn(), onRestart: vi.fn(),
      })
    const dialog = findElement(tree, (element) => element.type === 'section' && element.props.role === 'dialog')
    expect(dialog?.props['aria-modal']).toBe('true')
    const accept = findElement(tree, (element) => element.type === 'button' && element.props.children === 'Accept trade')
    const decline = findElement(tree, (element) => element.type === 'button' && element.props.children === 'Reject trade')
    expect(accept).toBeDefined()
    expect(decline).toBeDefined()
    accept?.props.onClick()
    decline?.props.onClick()
      expect(onAcceptTrade).toHaveBeenCalledOnce()
      expect(onRejectTrade).toHaveBeenCalledOnce()
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('offers trade creation during debt and identifies the debtor assets', () => {
    const markup = renderPanel(pendingTrade('debt'), false)
    expect(markup).toContain('Propose trade')
    expect(markup).toContain('Choose a player')
    expect(markup).toContain('Cash (available: $1,500)')
    expect(markup).toContain('Baltic Avenue')
    expect(markup).not.toContain('Boardwalk</label>')
  })

  it('renders an accessible, responsive offer form with both asset directions', () => {
    const markup = renderPanel(createGame(['Ann', 'Bob']), false)
    expect(markup).toContain('aria-labelledby="trade-create-heading"')
    expect(markup).toContain('for="trade-recipient"')
    expect(markup).toContain('for="trade-offer-cash"')
    expect(markup).toContain('for="trade-request-cash"')
    expect(markup).toContain('You give')
    expect(markup).toContain('You receive')
    expect(markup).toContain('Review and send offer')
  })
})


describe('edition-aware currency in GamePanel controls and panels', () => {
  it.each([
    { editionId: 'usa', cash: '$1,234', price: '$60', mortgage: '$30', house: '$50' },
    { editionId: 'europe', cash: '1.234 €', price: '60 €', mortgage: '30 €', house: '50 €' },
    { editionId: 'poland', cash: '1 234 zł', price: '60 zł', mortgage: '30 zł', house: '50 zł' },
  ])('formats player balances and property action amounts for the $editionId edition without duplicate symbols', ({
    editionId, cash, price, mortgage, house,
  }) => {
    const base = createGame(['Ann', 'Bob'], { editionId })
    const game: GameState = {
      ...base,
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 1234 } : player),
      owners: { 1: 0, 3: 0 },
    }

    const markup = renderPanel(game, false)

    expect(markup).toContain(`<strong>Ann</strong> — ${cash}`)
    expect(markup).toContain(`<dt>Purchase price:</dt><dd>${price}</dd>`)
    expect(markup).toContain(`<dt>Mortgage value:</dt><dd>${mortgage}</dd>`)
    expect(markup).toContain(`Build house — ${house}`)
    expect(markup).not.toContain(`${cash.replace(/[0-9., ]/g, '')}${cash}`)
  })
})


describe('mobile action bar phase coverage', () => {
  it.each([
    ['roll', 'Roll dice'],
    ['jail', ''],
    ['decision', ''],
    ['endTurn', 'End turn'],
    ['auction', 'Raise offer'],
    ['debt', 'Settle debt'],
    ['trade', ''],
    ['gameOver', ''],
  ] as const)('renders the primary mobile action for the %s phase', (phase, expectedAction) => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      phase,
      debt: phase === 'debt' ? { debtorId: 0, creditorId: 1, amount: 100 } : null,
      auction: phase === 'auction' ? {
        propertyIndex: 1,
        participants: [{ playerId: 0, status: 'active' }, { playerId: 1, status: 'active' }],
        turnOrder: [0, 1], currentBidderId: 1, currentBid: 0, highestBidderId: null,
      } : null,
      trade: phase === 'trade' ? {
        proposerId: 0, recipientId: 1,
        offer: { cash: 0, properties: [], jailFreeCards: [] },
        request: { cash: 0, properties: [], jailFreeCards: [] },
        resumePhase: 'roll',
      } : null,
    }
    const markup = renderPanel(game, false)
    const actionBar = markup.slice(markup.indexOf('class="mobile-action-bar"'), markup.indexOf('<div class="panel__actions"'))
    expect(actionBar).toContain('role="region"')
    if (expectedAction) {
      expect(actionBar).toContain(expectedAction)
    } else {
      expect(actionBar).not.toContain('<button')
    }
  })
})

describe('computer player presentation', () => {
  it.each([
    ['en', 'Computer', 'Normal'],
    ['pl', 'Komputer', 'Normalny'],
    ['es', 'Ordenador', 'Normal'],
  ] as const)('labels computer players and their difficulty in the Players panel in %s', (language, label, difficulty) => {
    const baseGame = createGame(['Human', 'Bot'])
    const game = { ...baseGame, players: baseGame.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const, difficulty: 'normal' as const } : player) }
    const markup = renderPanel(game, false, false, language)
    expect(markup).toContain(label)
    expect(markup).toContain('🤖')
    expect(markup).toContain('aria-label=')
    expect(markup).toContain('Bot')
    expect(markup).toContain(difficulty)
  })

  it.each([
    ['en', 'Easy', 'Normal', 'Hard'],
    ['pl', 'Łatwy', 'Normalny', 'Trudny'],
    ['es', 'Fácil', 'Normal', 'Difícil'],
  ] as const)('shows every computer difficulty in the Players panel in %s', (language, easy, normal, hard) => {
    for (const [difficulty, label] of [['easy', easy], ['normal', normal], ['hard', hard]] as const) {
      const baseGame = createGame(['Human', 'Bot'])
      const game = {
        ...baseGame,
        players: baseGame.players.map((player) => player.id === 1
          ? { ...player, controller: 'computer' as const, difficulty }
          : player),
      }
      expect(renderPanel(game, false, false, language)).toContain(label)
    }
  })

  it.each(['usa', 'europe', 'poland'] as const)('shows computer status in the Players panel on the %s edition', (editionId) => {
    for (const [language, label] of [['en', 'Computer'], ['pl', 'Komputer'], ['es', 'Ordenador']] as const) {
      const baseGame = createGame(['Human', 'Bot'], { editionId })
      const game = { ...baseGame, players: baseGame.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const } : player) }
      const markup = renderPanel(game, false, false, language)
      expect(markup).toContain('🤖')
      expect(markup).toContain(label)
      expect(markup).toContain('Bot')
    }
  })
})


describe('Stage 41 navigation state and panel content', () => {
  it('marks the correct active player after a turn change without hiding secondary panels', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      current: 1,
      phase: 'roll',
      owners: { 1: 0, 3: 1 },
    }
    const tree = GamePanel({
      game, spaceName: 'Mediterranean Avenue', canBuy: false,
      canPayBail: false, canPayDebt: false, canUseJailCard: false,
      onRoll: vi.fn(), onPayBail: vi.fn(), onPayDebt: vi.fn(), onDeclareBankruptcy: vi.fn(),
      onUseJailCard: vi.fn(), onRollForDoubles: vi.fn(), onBuy: vi.fn(), onPass: vi.fn(),
      onAuctionBid: vi.fn(), onAuctionDropOut: vi.fn(), onEndTurn: vi.fn(),
      onMortgage: vi.fn(), onUnmortgage: vi.fn(), onBuildHouse: vi.fn(), onBuildHotel: vi.fn(),
      onSellBuilding: vi.fn(), onNewGame: vi.fn(), onRestart: vi.fn(),
    })
    const players = findElement(tree, (element) => element.props.id === 'mobile-players-panel')
    const properties = findElement(tree, (element) => element.props.id === 'mobile-properties-panel')
    const log = findElement(tree, (element) => element.props.id === 'mobile-log-panel')
    const activePlayer = findElement(players, (element) =>
      element.type === 'li' && element.props['aria-current'] === 'true',
    )
    expect(activePlayer).toBeDefined()
    expect(activePlayer?.props.children).toEqual(expect.anything())
    expect(findElement(activePlayer, (element) => element.type === 'strong')?.props.children).toBe('Bob')
    expect(findElement(properties, (element) => element.type === 'strong' && element.props.children === 'Mediterranean Avenue')).toBeUndefined()
    expect(findElement(properties, (element) => element.type === 'strong' && element.props.children === 'Baltic Avenue')).toBeDefined()
    expect(log).toBeDefined()
  })

  it('keeps the existing player list, owned-property summary and event history available through navigation', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      owners: { 1: 0 },
      events: [
        ...(base.events ?? []),
        { id: 2, turn: 1, actorId: 0, type: 'propertyPurchased', propertyIndex: 1, price: 60 },
      ],
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('id="mobile-players-panel"')
    expect(markup).toContain('Ann')
    expect(markup).toContain('Mediterranean Avenue')
    expect(markup).toContain('id="mobile-properties-panel"')
    expect(markup).toContain('id="mobile-log-panel"')
    expect(markup).toContain('Ann bought Mediterranean Avenue for $60')
  })
})


describe('Stage 41 mandatory contextual decisions', () => {
  it('presents property purchase and pass as a focused mandatory dialog', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      phase: 'decision',
      players: base.players.map((player) => player.id === 0 ? { ...player, position: 5 } : player),
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('data-game-sheet="purchase"')
    expect(markup).toContain('role="dialog"')
    expect(markup).toContain('aria-modal="true"')
    expect(markup).toContain('Reading Railroad')
    expect(markup).toContain('Buy property')
    expect(markup).toContain('Pass')
    expect(markup).not.toContain('class="panel__message"')
  })

  it('presents jail choices as a mandatory dialog and removes duplicate inline actions', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      phase: 'jail',
      players: base.players.map((player) => player.id === 0 ? { ...player, inJail: true } : player),
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('data-game-sheet="jail"')
    expect(markup).toContain('role="dialog"')
    expect(markup).toContain('aria-modal="true"')
    expect(markup).toContain('Pay bail')
    expect(markup).toContain('Roll for doubles')
    expect(markup.match(/Pay bail/g)?.length).toBe(1)
  })

  it('presents final standings and New game inside a focused game-over dialog', () => {
    const game: GameState = { ...createGame(['Ann', 'Bob']), phase: 'gameOver', winnerId: 0 }
    const markup = renderPanel(game, false)
    expect(markup).toContain('class="panel__game-over contextual-decision mobile-game-sheet"')
    expect(markup).toContain('role="dialog"')
    expect(markup).toContain('aria-modal="true"')
    expect(markup).toContain('Final standings')
    expect(markup).toContain('New game')
  })

  it('keeps auction, debt and trade as modal decisions with dialog semantics', () => {
    const base = createGame(['Ann', 'Bob'])
    const auction: GameState = {
      ...base,
      phase: 'auction',
      auction: {
        propertyIndex: 1,
        participants: [{ playerId: 0, status: 'active' }, { playerId: 1, status: 'active' }],
        turnOrder: [0, 1],
        currentBidderId: 0,
        currentBid: 0,
        highestBidderId: null,
      },
    }
    expect(renderPanel(auction, false)).toContain('data-game-sheet="auction"')
    expect(renderPanel(auction, false)).toContain('aria-modal="true"')

    const debt: GameState = {
      ...base,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 100 },
    }
    expect(renderPanel(debt, false)).toContain('data-game-sheet="debt"')
    expect(renderPanel(debt, false)).toContain('aria-modal="true"')

    const trade: GameState = {
      ...base,
      phase: 'trade',
      trade: {
        proposerId: 0, recipientId: 1,
        offer: { cash: 0, properties: [], jailFreeCards: [] },
        request: { cash: 0, properties: [], jailFreeCards: [] },
        resumePhase: 'roll',
      },
    }
    expect(renderPanel(trade, false)).toContain('data-game-sheet="trade-confirmation"')
    expect(renderPanel(trade, false)).toContain('aria-modal="true"')
    expect(renderPanel(trade, false)).toContain('data-trade-private="true"')
  })
})


  it('does not open human decision dialogs for computer-controlled turns', () => {
    const base = createGame(['Ann', 'Bot'])
    const computer = {
      ...base,
      current: 1,
      players: base.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const } : player),
    }
    expect(renderPanel({ ...computer, phase: 'decision' }, false)).not.toContain('data-game-sheet="purchase"')
    expect(renderPanel({ ...computer, phase: 'jail' }, false)).not.toContain('data-game-sheet="jail"')
  })


describe('Stage 41 localized navigation semantics', () => {
  it.each([
    ['en', 'Game panel navigation', 'Game'],
    ['pl', 'Nawigacja panelu gry', 'Gra'],
    ['es', 'Navegación del panel de juego', 'Juego'],
  ] as const)('renders translated tab names and accessible relationships in %s', (language, navigationLabel, gameLabel) => {
    const dictionary = getDictionary(language)
    const markup = renderPanel(createGame(['Ann', 'Bob']), false, false, language)

    expect(markup).toContain(`aria-label="${navigationLabel}"`)
    expect(markup).toContain(`>${gameLabel}</button>`)
    expect(markup).toContain(`>${dictionary.common.players}</button>`)
    expect(markup).toContain(`>${dictionary.common.properties}</button>`)
    expect(markup).toContain(`>${dictionary.log.title}</button>`)
    expect(markup).toContain('aria-controls="mobile-game-panel"')
    expect(markup).toContain('aria-controls="mobile-players-panel"')
    expect(markup).toContain('aria-controls="mobile-properties-panel"')
    expect(markup).toContain('aria-controls="mobile-log-panel"')
  })
})
 + cost)
    expect(markup).toContain('disabled=""')
  })

  it('enables unmortgaging when the player has exactly the required cash', () => {
    const base = createGame(['Ann', 'Bob'])
    const index = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const cost = unmortgageCost(SPACES[index] as Extract<typeof SPACES[number], { price: number }>)
    const game: GameState = {
      ...base,
      owners: { [index]: 0 },
      mortgaged: [index],
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: cost } : player),
    }
    const markup = renderPanel(game, false)
    const label = 'Unmortgage — $' + cost
    const labelIndex = markup.indexOf(label)
    const buttonStart = markup.lastIndexOf('<button', labelIndex)
    const buttonEnd = markup.indexOf('</button>', labelIndex) + '</button>'.length
    const buttonMarkup = markup.slice(buttonStart, buttonEnd)

    expect(buttonMarkup).toContain(label)
    expect(buttonMarkup).not.toContain('disabled')
  })
  it('calls the unmortgage action for the selected mortgaged property', () => {
    const base = createGame(['Ann', 'Bob'])
    const index = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const game: GameState = {
      ...base,
      owners: { [index]: 0 },
      mortgaged: [index],
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 100 } : player),
    }
    const onUnmortgage = vi.fn()
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    vi.mocked(useState).mockImplementation(((initial: unknown) => [initial, vi.fn()]) as unknown as typeof useState)
    try {
      const tree = GamePanel({
        game,
        spaceName: 'GO',
        canBuy: false,
        canPayBail: false,
        canPayDebt: false,
        canUseJailCard: false,
        onRoll: vi.fn(),
        onPayBail: vi.fn(),
        onPayDebt: vi.fn(),
        onDeclareBankruptcy: vi.fn(),
        onUseJailCard: vi.fn(),
        onRollForDoubles: vi.fn(),
        onBuy: vi.fn(),
        onPass: vi.fn(),
        onAuctionBid: vi.fn(),
        onAuctionDropOut: vi.fn(),
        onEndTurn: vi.fn(),
        onMortgage: vi.fn(),
        onUnmortgage,
        onBuildHouse: vi.fn(),
      onBuildHotel: vi.fn(),
      onSellBuilding: vi.fn(),
        onNewGame: vi.fn(),
        onRestart: vi.fn(),
      })
      const button = findElement(tree, (element) =>
        element.type === 'button' &&
        renderToStaticMarkup(element).includes('Unmortgage —'),
      )
      expect(button).toBeDefined()
      expect(button?.props.disabled).toBe(false)
      button?.props.onClick?.()
      expect(onUnmortgage).toHaveBeenCalledWith(index)
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('explains the immediate interest when mortgaged property is transferred', () => {
    const base = createGame(['Ann', 'Bob', 'Cara'])
    const index = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const game: GameState = {
      ...base,
      phase: 'endTurn',
      owners: { [index]: 0 },
      mortgaged: [index],
      bankruptcySummary: {
        debtorName: 'Bob',
        creditorName: 'Ann',
        cash: 0,
        properties: ['Baltic Avenue'],
        buildingProceeds: 0,
        jailFreeCards: [],
      },
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('immediately charged $3 in 10% mortgage interest')
    expect(markup).toContain('remain mortgaged')
  })
})


describe('Debt building sale controls', () => {
  it('enables selling an eligible building while the debtor resolves an obligation', () => {
    const base = createGame(['Ann', 'Bob'])
    const baltic = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const oriental = SPACES.findIndex((space) => space.name === 'Mediterranean Avenue')
    const game: GameState = {
      ...base,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 100 },
      owners: { [baltic]: 0, [oriental]: 0 },
      buildings: { [baltic]: 1 },
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 0 } : player),
    }
    const markup = renderPanel(game, false)
    const saleLabelIndex = markup.indexOf('Sell building — $25')
    const saleButtonStart = markup.lastIndexOf('<button', saleLabelIndex)
    const saleButtonEnd = markup.indexOf('</button>', saleLabelIndex) + '</button>'.length
    const saleButton = markup.slice(saleButtonStart, saleButtonEnd)
    expect(saleButton).toBeDefined()
    expect(saleButton).not.toContain("disabled")
    expect(markup).toContain('Mortgage</button>')
    expect(markup).toContain('Settle debt — $100')
  })
})

describe('Debt building sale actions', () => {
  it('shows an enabled sale action for the debtor during another player’s turn', () => {
    const base = createGame(['Ann', 'Bob'])
    const baltic = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const mediterranean = SPACES.findIndex((space) => space.name === 'Mediterranean Avenue')
    const game: GameState = {
      ...base,
      current: 1,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 100 },
      owners: { [baltic]: 0, [mediterranean]: 0 },
      buildings: { [baltic]: 1 },
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 0 } : player),
    }
    const markup = renderPanel(game, false)
    const label = 'Sell building — $25'
    const labelIndex = markup.indexOf(label)
    expect(labelIndex).toBeGreaterThanOrEqual(0)
    const buttonStart = markup.lastIndexOf('<button', labelIndex)
    const buttonEnd = markup.indexOf('</button>', labelIndex)
    expect(markup.slice(buttonStart, buttonEnd)).not.toContain('disabled')
  })
})


describe('Visible dice results', () => {
  it('shows both individual dice and their total after a normal roll', () => {
    const game = { ...createGame(['Ann', 'Bob']), dice: [2, 5] as const }
    const markup = renderPanel(game, false)
    expect(markup).toContain('aria-label="Dice rolled: 2 and 5, total 7"')
    expect(markup).toContain('aria-hidden="true">5')
    expect(markup).toContain('= 7')
  })

  it('shows both dice for a failed Jail attempt', () => {
    const game = {
      ...createGame(['Ann', 'Bob']),
      phase: 'jail' as const,
      dice: [1, 4] as const,
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('aria-label="Dice rolled: 1 and 4, total 5"')
    expect(markup).toContain('aria-hidden="true">4')
    expect(markup).toContain('= 5')
  })
})

describe('GamePanel property auction', () => {
  const auctionGame = (currentBidderId: number | null = 0, currentBid = 0): GameState => {
    const base = createGame(['Ann', 'Bob', 'Cara'])
    return {
      ...base,
      phase: 'auction',
      auction: {
        propertyIndex: SPACES.findIndex((space) => space.name === 'Baltic Avenue'),
        participants: [
          { playerId: 0, status: 'active' },
          { playerId: 1, status: 'active' },
          { playerId: 2, status: 'dropped' },
        ],
        turnOrder: [0, 1, 2],
        currentBidderId,
        currentBid,
        highestBidderId: currentBid > 0 ? 1 : null,
      },
      players: base.players.map((player) => player.id === 1
        ? { ...player, cash: 1200 }
        : player.id === 2 ? { ...player, cash: 900 } : player),
    }
  }

  it('presents the property, offer, leader, next bidder, cash and participant statuses', () => {
    const markup = renderPanel(auctionGame(0, 75), false)

    expect(markup).toContain('Property auction')
    expect(markup).toContain('Baltic Avenue')
    expect(markup).toContain('Current offer</dt><dd>$75')
    expect(markup).toContain('Leading bidder</dt><dd>Bob')
    expect(markup).toContain('Current participant</dt><dd>Ann')
    expect(markup).toContain('Available cash</dt><dd>$1,500')
    expect(markup).toContain('Withdrawn')
    expect(markup).toContain('Pass the device to Ann')
  })


  it('identifies a bankruptcy auction, mortgage interest, remaining queue and next participant', () => {
    const base = auctionGame(0, 75)
    const propertyIndex = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const game: GameState = {
      ...base,
      bankAuctionQueue: { propertyIndices: [SPACES.findIndex((space) => space.name === 'Park Place')], resumePhase: 'roll' },
      mortgaged: [propertyIndex],
    }

    const markup = renderPanel(game, false, true)

    expect(markup).toContain('Bankruptcy property auction')
    expect(markup).toContain('Bank auction — more properties will be auctioned after this one (1 remaining)')
    expect(markup).toContain('Mortgage retained on transfer. Winner must immediately pay $3 interest to the bank.')
    expect(markup).toContain('Current participant</dt><dd>Ann')
    expect(markup).toContain('Next participant</dt><dd>Bob')
    expect(markup).toContain('data-auction-kind="bankruptcy"')
  })

  it('shows the final bank auction in the queue without claiming more properties remain', () => {
    const game: GameState = {
      ...auctionGame(0, 0),
      bankAuctionQueue: { propertyIndices: [], resumePhase: 'endTurn' },
    }

    const markup = renderPanel(game, false, true)

    expect(markup).toContain('Bankruptcy property auction')
    expect(markup).toContain('Bank auction — final property in this queue')
    expect(markup).not.toContain('remaining)')
  })

  it('provides labelled, mobile-friendly numeric bidding controls and disables invalid offers', () => {
    const markup = renderPanel(auctionGame(0, 100), false)

    expect(markup).toContain('for="auction-bid"')
    expect(markup).toContain('inputMode="numeric"')
    expect(markup).toContain('min="101"')
    expect(markup).toContain('max="1500"')
    expect(markup).toContain('disabled="">Raise offer</button>')
    expect(markup).toContain('Drop out')
  })

  it('blocks invalid submissions and sends a valid bid for the acting participant', () => {
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    const values: unknown[] = []
    let stateIndex = 0
    vi.mocked(useState).mockImplementation(((initial: unknown) => {
      const index = stateIndex++
      values[index] ??= initial
      return [
        values[index],
        (next: unknown) => { values[index] = typeof next === 'function' ? next(values[index]) : next },
      ]
    }) as unknown as typeof useState)

    const onAuctionBid = vi.fn()
    const onAuctionDropOut = vi.fn()
    const render = () => {
      stateIndex = 0
      return GamePanel({
        game: auctionGame(1, 75),
        spaceName: 'Baltic Avenue',
        canBuy: false,
        canPayBail: false,
        canPayDebt: false,
        canUseJailCard: false,
        onRoll: vi.fn(),
        onPayBail: vi.fn(),
        onPayDebt: vi.fn(),
        onDeclareBankruptcy: vi.fn(),
        onUseJailCard: vi.fn(),
        onRollForDoubles: vi.fn(),
        onBuy: vi.fn(),
        onPass: vi.fn(),
        onAuctionBid,
        onAuctionDropOut,
        onEndTurn: vi.fn(),
        onMortgage: vi.fn(),
        onUnmortgage: vi.fn(),
        onBuildHouse: vi.fn(),
        onBuildHotel: vi.fn(),
        onSellBuilding: vi.fn(),
        onNewGame: vi.fn(),
        onRestart: vi.fn(),
      })
    }

    try {
      const tree = render()
      const bidInput = findElement(tree, (element) => element.type === 'input' && element.props.id === 'auction-bid')
      const form = findElement(tree, (element) => element.type === 'form')
      expect(bidInput).toBeDefined()
      expect(form).toBeDefined()

      bidInput?.props.onChange?.({ target: { value: '75' } } as never)
      findElement(render(), (element) => element.type === 'form')?.props.onSubmit?.({ preventDefault: vi.fn() } as never)
      expect(onAuctionBid).not.toHaveBeenCalled()

      findElement(render(), (element) => element.type === 'input' && element.props.id === 'auction-bid')
        ?.props.onChange?.({ target: { value: '1201' } } as never)
      findElement(render(), (element) => element.type === 'form')?.props.onSubmit?.({ preventDefault: vi.fn() } as never)
      expect(onAuctionBid).not.toHaveBeenCalled()

      findElement(render(), (element) => element.type === 'input' && element.props.id === 'auction-bid')
        ?.props.onChange?.({ target: { value: '120' } } as never)
      findElement(render(), (element) => element.type === 'form')?.props.onSubmit?.({ preventDefault: vi.fn() } as never)
      expect(onAuctionBid).toHaveBeenCalledWith(1, 120)
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('routes drop-out to the current bidder and changes the displayed participant when state advances', () => {
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    vi.mocked(useState).mockImplementation(((initial: unknown) => [initial, vi.fn()]) as unknown as typeof useState)
    const onAuctionBid = vi.fn()
    const onAuctionDropOut = vi.fn()
    const game = auctionGame(1, 75)
    try {
      const tree = GamePanel({
      game,
      spaceName: 'Baltic Avenue',
      canBuy: false,
      canPayBail: false,
      canPayDebt: false,
      canUseJailCard: false,
      onRoll: vi.fn(),
      onPayBail: vi.fn(),
      onPayDebt: vi.fn(),
      onDeclareBankruptcy: vi.fn(),
      onUseJailCard: vi.fn(),
      onRollForDoubles: vi.fn(),
      onBuy: vi.fn(),
      onPass: vi.fn(),
      onAuctionBid,
      onAuctionDropOut,
      onEndTurn: vi.fn(),
      onMortgage: vi.fn(),
      onUnmortgage: vi.fn(),
      onBuildHouse: vi.fn(),
      onBuildHotel: vi.fn(),
      onSellBuilding: vi.fn(),
      onNewGame: vi.fn(),
      onRestart: vi.fn(),
    })
    const dropButton = findElement(tree, (element) =>
      element.type === 'button' && element.props.children === 'Drop out',
    )

      dropButton?.props.onClick?.()
      expect(onAuctionDropOut).toHaveBeenCalledWith(1)
      expect(renderPanel(auctionGame(0, 75), false)).toContain('Current participant</dt><dd>Ann')
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('announces when no bidder action remains instead of showing active controls', () => {
    const markup = renderPanel(auctionGame(null, 50), false)

    expect(markup).toContain('The auction has no remaining bidder actions.')
    expect(markup).not.toContain('Raise offer')
    expect(markup).not.toContain('Drop out')
  })
})


describe('mobile gameplay sheets', () => {
  it('exposes auction and debt as labelled modal workflows with their primary actions', () => {
    const base = createGame(['Ann', 'Bob'])
    const auction: GameState = {
      ...base,
      phase: 'auction',
      auction: {
        propertyIndex: SPACES.findIndex((space) => space.name === 'Baltic Avenue'),
        participants: [{ playerId: 0, status: 'active' }, { playerId: 1, status: 'active' }],
        turnOrder: [0, 1], currentBidderId: 0, currentBid: 0, highestBidderId: null,
      },
    }
    const auctionMarkup = renderPanel(auction, false)
    expect(auctionMarkup).toContain('data-game-sheet="auction"')
    expect(auctionMarkup).toContain('role="dialog" aria-modal="true"')
    expect(auctionMarkup).toContain('tabindex="-1" data-game-sheet="auction"')
    expect(auctionMarkup).toContain('Raise offer')

    const debt: GameState = {
      ...base,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 100 },
    }
    const debtMarkup = renderPanel(debt, false)
    expect(debtMarkup).toContain('data-game-sheet="debt"')
    expect(debtMarkup).toContain('role="dialog" aria-modal="true"')
    expect(debtMarkup).toContain('tabindex="-1" data-game-sheet="debt"')
    expect(debtMarkup).toContain('Settle debt — $100')
    expect(debtMarkup).toContain('Declare bankruptcy')
  })

  it('keeps the trade form available on desktop and provides an explicit mobile sheet trigger', () => {
    const markup = renderPanel(createGame(['Ann', 'Bob']), false)
    expect(markup).toContain('class="panel__trade-launch"')
    expect(markup).toContain('data-game-sheet="trade-create"')
    expect(markup).toContain('data-sheet-open="false"')
    expect(markup).toContain('Review and send offer')
  })

  it('shows a private handover gate before exposing trade details or actions', () => {
    const game = {
      ...createGame(['Ann', 'Bob']),
      phase: 'trade' as const,
      trade: {
        proposerId: 0, recipientId: 1,
        offer: { cash: 125, properties: [], jailFreeCards: [] },
        request: { cash: 75, properties: [], jailFreeCards: [] },
        resumePhase: 'roll' as const,
      },
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('data-game-sheet="trade-confirmation"')
    expect(markup).toContain('role="dialog" aria-modal="true"')
    expect(markup).toContain('tabindex="-1" data-game-sheet="trade-confirmation"')
    expect(markup).toContain('data-dialog-initial-focus')
    expect(markup).toContain('data-trade-private="true"')
    expect(markup).toContain('Bob — Continue')
    expect(markup).not.toContain('Cash: $125')
    expect(markup).not.toContain('Cash: $75')
    expect(markup).not.toContain('Accept trade')
    expect(markup).not.toContain('Reject trade')
  })
})

describe('player trade interface', () => {
  const baltic = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
  const boardwalk = SPACES.findIndex((space) => space.name === 'Boardwalk')

  function pendingTrade(phase: 'trade' | 'debt' = 'trade'): GameState {
    const base = createGame(['Ann', 'Bob'])
    return {
      ...base,
      phase,
      trade: phase === 'trade' ? {
        proposerId: 0,
        recipientId: 1,
        offer: { cash: 125, properties: [baltic], jailFreeCards: ['chance'] },
        request: { cash: 75, properties: [boardwalk], jailFreeCards: ['communityChest'] },
        resumePhase: 'roll',
      } : null,
      owners: { [baltic]: 0, [boardwalk]: 1 },
      players: base.players.map((player) => player.id === 0
        ? { ...player, jailFreeCards: ['chance'] as const }
        : { ...player, jailFreeCards: ['communityChest'] as const }),
      debt: phase === 'debt' ? { debtorId: 0, creditorId: 1, amount: 200 } : null,
    }
  }

  it('keeps a pending human trade proposal out of the persistent log until handover', () => {
    const base = pendingTrade()
    const proposal = {
      id: 2,
      turn: 1,
      actorId: 0,
      type: 'trade',
      action: 'proposed',
      proposerId: 0,
      recipientId: 1,
      offer: { cash: 125, properties: [baltic], jailFreeCards: ['chance'] },
      request: { cash: 75, properties: [boardwalk], jailFreeCards: ['communityChest'] },
    } as unknown as NonNullable<GameState['events']>[number]
    const markup = renderPanel({ ...base, events: [...(base.events ?? []), proposal] }, false)
    expect(markup).toContain('Game log')
    expect(markup).not.toContain('proposed')
    expect(markup).not.toContain('Cash: $125')
    expect(markup).not.toContain('Cash: $75')
    expect(markup).not.toContain('Baltic Avenue')
    expect(markup).not.toContain('Boardwalk')
  })

  it('keeps offer values, properties and cards out of the DOM until the recipient takes control', () => {
    const markup = renderPanel(pendingTrade(), false)
    expect(markup).toContain('Trade offer — pass the device')
    expect(markup).toContain('Give the device to <strong>Bob</strong>')
    expect(markup).toContain('data-trade-private="true"')
    expect(markup).not.toContain('Ann gives')
    expect(markup).not.toContain('Bob gives')
    expect(markup).not.toContain('Cash: $125')
    expect(markup).not.toContain('Baltic Avenue')
    expect(markup).not.toContain('Chance')
    expect(markup).not.toContain('Cash: $75')
    expect(markup).not.toContain('Boardwalk')
    expect(markup).not.toContain('Community Chest')
  })

  it('skips the private handover gate when the receiving player is computer-controlled', () => {
    const baseGame = pendingTrade()
    const game = { ...baseGame, players: baseGame.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const } : player) }
    const markup = renderPanel(game, false)
    expect(markup).not.toContain('data-trade-private="true"')
    expect(markup).not.toContain('Give the device to')
    expect(markup).toContain('Ann gives')
    expect(markup).toContain('Bob gives')
    expect(markup).toContain('Cash: $125')
    expect(markup).toContain('Cash: $75')
    expect(markup).toContain('The computer is evaluating the offer')
    expect(markup).not.toContain('Accept trade')
    expect(markup).not.toContain('Reject trade')
  })

  it('keeps bot-originated offers private until the human recipient takes the device', () => {
    const baseGame = pendingTrade()
    const game = {
      ...baseGame,
      players: baseGame.players.map((player) => player.id === 0
        ? { ...player, controller: 'computer' as const }
        : player),
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('Trade offer — pass the device')
    expect(markup).toContain('Give the device to <strong>Bob</strong>')
    expect(markup).toContain('data-trade-private="true"')
    expect(markup).not.toContain('Cash: $125')
    expect(markup).not.toContain('Accept trade')
  })

  it('renders both sides only after the recipient handover state is revealed', () => {
    const game = pendingTrade()
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    vi.mocked(useState).mockImplementation(((initial: unknown) => [
      initial === null ? game.trade : initial,
      vi.fn(),
    ]) as unknown as typeof useState)
    try {
      const props = {
        game, spaceName: 'GO', canBuy: false, canPayBail: false, canPayDebt: false, canUseJailCard: false,
        onRoll: vi.fn(), onPayBail: vi.fn(), onPayDebt: vi.fn(), onDeclareBankruptcy: vi.fn(),
        onUseJailCard: vi.fn(), onRollForDoubles: vi.fn(), onBuy: vi.fn(), onPass: vi.fn(),
        onAuctionBid: vi.fn(), onAuctionDropOut: vi.fn(), onEndTurn: vi.fn(),
        onMortgage: vi.fn(), onUnmortgage: vi.fn(), onBuildHouse: vi.fn(), onBuildHotel: vi.fn(),
        onSellBuilding: vi.fn(), onAcceptTrade: vi.fn(), onRejectTrade: vi.fn(), onNewGame: vi.fn(), onRestart: vi.fn(),
      }
      const revealedMarkup = renderToStaticMarkup(React.createElement(GamePanel, props))
      expect(revealedMarkup).toContain('Ann gives')
      expect(revealedMarkup).toContain('Bob gives')
      expect(revealedMarkup).toContain('Cash: $125')
      expect(revealedMarkup).toContain('Baltic Avenue')
      expect(revealedMarkup).toContain('Chance')
      expect(revealedMarkup).toContain('Cash: $75')
      expect(revealedMarkup).toContain('Boardwalk')
      expect(revealedMarkup).toContain('Community Chest')
      expect(revealedMarkup).toContain('Accept trade')
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('provides labelled accept and decline actions for keyboard and assistive technology', () => {
    const game = pendingTrade()
    const onAcceptTrade = vi.fn()
    const onRejectTrade = vi.fn()
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    vi.mocked(useState).mockImplementation(((initial: unknown) => [initial === null ? game.trade : initial, vi.fn()]) as unknown as typeof useState)
    try {
      const tree = GamePanel({
      game, spaceName: 'GO', canBuy: false, canPayBail: false, canPayDebt: false, canUseJailCard: false,
      onRoll: vi.fn(), onPayBail: vi.fn(), onPayDebt: vi.fn(), onDeclareBankruptcy: vi.fn(),
      onUseJailCard: vi.fn(), onRollForDoubles: vi.fn(), onBuy: vi.fn(), onPass: vi.fn(),
      onAuctionBid: vi.fn(), onAuctionDropOut: vi.fn(), onEndTurn: vi.fn(),
      onMortgage: vi.fn(), onUnmortgage: vi.fn(), onBuildHouse: vi.fn(), onBuildHotel: vi.fn(),
        onSellBuilding: vi.fn(), onAcceptTrade, onRejectTrade, onNewGame: vi.fn(), onRestart: vi.fn(),
      })
    const dialog = findElement(tree, (element) => element.type === 'section' && element.props.role === 'dialog')
    expect(dialog?.props['aria-modal']).toBe('true')
    const accept = findElement(tree, (element) => element.type === 'button' && element.props.children === 'Accept trade')
    const decline = findElement(tree, (element) => element.type === 'button' && element.props.children === 'Reject trade')
    expect(accept).toBeDefined()
    expect(decline).toBeDefined()
    accept?.props.onClick()
    decline?.props.onClick()
      expect(onAcceptTrade).toHaveBeenCalledOnce()
      expect(onRejectTrade).toHaveBeenCalledOnce()
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('offers trade creation during debt and identifies the debtor assets', () => {
    const markup = renderPanel(pendingTrade('debt'), false)
    expect(markup).toContain('Propose trade')
    expect(markup).toContain('Choose a player')
    expect(markup).toContain('Cash (available: $1,500)')
    expect(markup).toContain('Baltic Avenue')
    expect(markup).not.toContain('Boardwalk</label>')
  })

  it('renders an accessible, responsive offer form with both asset directions', () => {
    const markup = renderPanel(createGame(['Ann', 'Bob']), false)
    expect(markup).toContain('aria-labelledby="trade-create-heading"')
    expect(markup).toContain('for="trade-recipient"')
    expect(markup).toContain('for="trade-offer-cash"')
    expect(markup).toContain('for="trade-request-cash"')
    expect(markup).toContain('You give')
    expect(markup).toContain('You receive')
    expect(markup).toContain('Review and send offer')
  })
})


describe('edition-aware currency in GamePanel controls and panels', () => {
  it.each([
    { editionId: 'usa', cash: '$1,234', price: '$60', mortgage: '$30', house: '$50' },
    { editionId: 'europe', cash: '1.234 €', price: '60 €', mortgage: '30 €', house: '50 €' },
    { editionId: 'poland', cash: '1 234 zł', price: '60 zł', mortgage: '30 zł', house: '50 zł' },
  ])('formats player balances and property action amounts for the $editionId edition without duplicate symbols', ({
    editionId, cash, price, mortgage, house,
  }) => {
    const base = createGame(['Ann', 'Bob'], { editionId })
    const game: GameState = {
      ...base,
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 1234 } : player),
      owners: { 1: 0, 3: 0 },
    }

    const markup = renderPanel(game, false)

    expect(markup).toContain(`<strong>Ann</strong> — ${cash}`)
    expect(markup).toContain(`<dt>Purchase price:</dt><dd>${price}</dd>`)
    expect(markup).toContain(`<dt>Mortgage value:</dt><dd>${mortgage}</dd>`)
    expect(markup).toContain(`Build house — ${house}`)
    expect(markup).not.toContain(`${cash.replace(/[0-9., ]/g, '')}${cash}`)
  })
})


describe('mobile action bar phase coverage', () => {
  it.each([
    ['roll', 'Roll dice'],
    ['jail', ''],
    ['decision', ''],
    ['endTurn', 'End turn'],
    ['auction', 'Raise offer'],
    ['debt', 'Settle debt'],
    ['trade', ''],
    ['gameOver', ''],
  ] as const)('renders the primary mobile action for the %s phase', (phase, expectedAction) => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      phase,
      debt: phase === 'debt' ? { debtorId: 0, creditorId: 1, amount: 100 } : null,
      auction: phase === 'auction' ? {
        propertyIndex: 1,
        participants: [{ playerId: 0, status: 'active' }, { playerId: 1, status: 'active' }],
        turnOrder: [0, 1], currentBidderId: 1, currentBid: 0, highestBidderId: null,
      } : null,
      trade: phase === 'trade' ? {
        proposerId: 0, recipientId: 1,
        offer: { cash: 0, properties: [], jailFreeCards: [] },
        request: { cash: 0, properties: [], jailFreeCards: [] },
        resumePhase: 'roll',
      } : null,
    }
    const markup = renderPanel(game, false)
    const actionBar = markup.slice(markup.indexOf('class="mobile-action-bar"'), markup.indexOf('<div class="panel__actions"'))
    expect(actionBar).toContain('role="region"')
    if (expectedAction) {
      expect(actionBar).toContain(expectedAction)
    } else {
      expect(actionBar).not.toContain('<button')
    }
  })
})

describe('computer player presentation', () => {
  it.each([
    ['en', 'Computer', 'Normal'],
    ['pl', 'Komputer', 'Normalny'],
    ['es', 'Ordenador', 'Normal'],
  ] as const)('labels computer players and their difficulty in the Players panel in %s', (language, label, difficulty) => {
    const baseGame = createGame(['Human', 'Bot'])
    const game = { ...baseGame, players: baseGame.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const, difficulty: 'normal' as const } : player) }
    const markup = renderPanel(game, false, false, language)
    expect(markup).toContain(label)
    expect(markup).toContain('🤖')
    expect(markup).toContain('aria-label=')
    expect(markup).toContain('Bot')
    expect(markup).toContain(difficulty)
  })

  it.each([
    ['en', 'Easy', 'Normal', 'Hard'],
    ['pl', 'Łatwy', 'Normalny', 'Trudny'],
    ['es', 'Fácil', 'Normal', 'Difícil'],
  ] as const)('shows every computer difficulty in the Players panel in %s', (language, easy, normal, hard) => {
    for (const [difficulty, label] of [['easy', easy], ['normal', normal], ['hard', hard]] as const) {
      const baseGame = createGame(['Human', 'Bot'])
      const game = {
        ...baseGame,
        players: baseGame.players.map((player) => player.id === 1
          ? { ...player, controller: 'computer' as const, difficulty }
          : player),
      }
      expect(renderPanel(game, false, false, language)).toContain(label)
    }
  })

  it.each(['usa', 'europe', 'poland'] as const)('shows computer status in the Players panel on the %s edition', (editionId) => {
    for (const [language, label] of [['en', 'Computer'], ['pl', 'Komputer'], ['es', 'Ordenador']] as const) {
      const baseGame = createGame(['Human', 'Bot'], { editionId })
      const game = { ...baseGame, players: baseGame.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const } : player) }
      const markup = renderPanel(game, false, false, language)
      expect(markup).toContain('🤖')
      expect(markup).toContain(label)
      expect(markup).toContain('Bot')
    }
  })
})


describe('Stage 41 navigation state and panel content', () => {
  it('marks the correct active player after a turn change without hiding secondary panels', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      current: 1,
      phase: 'roll',
      owners: { 1: 0, 3: 1 },
    }
    const tree = GamePanel({
      game, spaceName: 'Mediterranean Avenue', canBuy: false,
      canPayBail: false, canPayDebt: false, canUseJailCard: false,
      onRoll: vi.fn(), onPayBail: vi.fn(), onPayDebt: vi.fn(), onDeclareBankruptcy: vi.fn(),
      onUseJailCard: vi.fn(), onRollForDoubles: vi.fn(), onBuy: vi.fn(), onPass: vi.fn(),
      onAuctionBid: vi.fn(), onAuctionDropOut: vi.fn(), onEndTurn: vi.fn(),
      onMortgage: vi.fn(), onUnmortgage: vi.fn(), onBuildHouse: vi.fn(), onBuildHotel: vi.fn(),
      onSellBuilding: vi.fn(), onNewGame: vi.fn(), onRestart: vi.fn(),
    })
    const players = findElement(tree, (element) => element.props.id === 'mobile-players-panel')
    const properties = findElement(tree, (element) => element.props.id === 'mobile-properties-panel')
    const log = findElement(tree, (element) => element.props.id === 'mobile-log-panel')
    const activePlayer = findElement(players, (element) =>
      element.type === 'li' && element.props['aria-current'] === 'true',
    )
    expect(activePlayer).toBeDefined()
    expect(activePlayer?.props.children).toEqual(expect.anything())
    expect(findElement(activePlayer, (element) => element.type === 'strong')?.props.children).toBe('Bob')
    expect(findElement(properties, (element) => element.type === 'strong' && element.props.children === 'Mediterranean Avenue')).toBeUndefined()
    expect(findElement(properties, (element) => element.type === 'strong' && element.props.children === 'Baltic Avenue')).toBeDefined()
    expect(log).toBeDefined()
  })

  it('keeps the existing player list, owned-property summary and event history available through navigation', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      owners: { 1: 0 },
      events: [
        ...(base.events ?? []),
        { id: 2, turn: 1, actorId: 0, type: 'propertyPurchased', propertyIndex: 1, price: 60 },
      ],
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('id="mobile-players-panel"')
    expect(markup).toContain('Ann')
    expect(markup).toContain('Mediterranean Avenue')
    expect(markup).toContain('id="mobile-properties-panel"')
    expect(markup).toContain('id="mobile-log-panel"')
    expect(markup).toContain('Ann bought Mediterranean Avenue for $60')
  })
})


describe('Stage 41 mandatory contextual decisions', () => {
  it('presents property purchase and pass as a focused mandatory dialog', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      phase: 'decision',
      players: base.players.map((player) => player.id === 0 ? { ...player, position: 5 } : player),
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('data-game-sheet="purchase"')
    expect(markup).toContain('role="dialog"')
    expect(markup).toContain('aria-modal="true"')
    expect(markup).toContain('Reading Railroad')
    expect(markup).toContain('Buy property')
    expect(markup).toContain('Pass')
    expect(markup).not.toContain('class="panel__message"')
  })

  it('presents jail choices as a mandatory dialog and removes duplicate inline actions', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      phase: 'jail',
      players: base.players.map((player) => player.id === 0 ? { ...player, inJail: true } : player),
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('data-game-sheet="jail"')
    expect(markup).toContain('role="dialog"')
    expect(markup).toContain('aria-modal="true"')
    expect(markup).toContain('Pay bail')
    expect(markup).toContain('Roll for doubles')
    expect(markup.match(/Pay bail/g)?.length).toBe(1)
  })

  it('presents final standings and New game inside a focused game-over dialog', () => {
    const game: GameState = { ...createGame(['Ann', 'Bob']), phase: 'gameOver', winnerId: 0 }
    const markup = renderPanel(game, false)
    expect(markup).toContain('class="panel__game-over contextual-decision mobile-game-sheet"')
    expect(markup).toContain('role="dialog"')
    expect(markup).toContain('aria-modal="true"')
    expect(markup).toContain('Final standings')
    expect(markup).toContain('New game')
  })

  it('keeps auction, debt and trade as modal decisions with dialog semantics', () => {
    const base = createGame(['Ann', 'Bob'])
    const auction: GameState = {
      ...base,
      phase: 'auction',
      auction: {
        propertyIndex: 1,
        participants: [{ playerId: 0, status: 'active' }, { playerId: 1, status: 'active' }],
        turnOrder: [0, 1],
        currentBidderId: 0,
        currentBid: 0,
        highestBidderId: null,
      },
    }
    expect(renderPanel(auction, false)).toContain('data-game-sheet="auction"')
    expect(renderPanel(auction, false)).toContain('aria-modal="true"')

    const debt: GameState = {
      ...base,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 100 },
    }
    expect(renderPanel(debt, false)).toContain('data-game-sheet="debt"')
    expect(renderPanel(debt, false)).toContain('aria-modal="true"')

    const trade: GameState = {
      ...base,
      phase: 'trade',
      trade: {
        proposerId: 0, recipientId: 1,
        offer: { cash: 0, properties: [], jailFreeCards: [] },
        request: { cash: 0, properties: [], jailFreeCards: [] },
        resumePhase: 'roll',
      },
    }
    expect(renderPanel(trade, false)).toContain('data-game-sheet="trade-confirmation"')
    expect(renderPanel(trade, false)).toContain('aria-modal="true"')
    expect(renderPanel(trade, false)).toContain('data-trade-private="true"')
  })
})


  it('does not open human decision dialogs for computer-controlled turns', () => {
    const base = createGame(['Ann', 'Bot'])
    const computer = {
      ...base,
      current: 1,
      players: base.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const } : player),
    }
    expect(renderPanel({ ...computer, phase: 'decision' }, false)).not.toContain('data-game-sheet="purchase"')
    expect(renderPanel({ ...computer, phase: 'jail' }, false)).not.toContain('data-game-sheet="jail"')
  })


describe('Stage 41 localized navigation semantics', () => {
  it.each([
    ['en', 'Game panel navigation', 'Game'],
    ['pl', 'Nawigacja panelu gry', 'Gra'],
    ['es', 'Navegación del panel de juego', 'Juego'],
  ] as const)('renders translated tab names and accessible relationships in %s', (language, navigationLabel, gameLabel) => {
    const dictionary = getDictionary(language)
    const markup = renderPanel(createGame(['Ann', 'Bob']), false, false, language)

    expect(markup).toContain(`aria-label="${navigationLabel}"`)
    expect(markup).toContain(`>${gameLabel}</button>`)
    expect(markup).toContain(`>${dictionary.common.players}</button>`)
    expect(markup).toContain(`>${dictionary.common.properties}</button>`)
    expect(markup).toContain(`>${dictionary.log.title}</button>`)
    expect(markup).toContain('aria-controls="mobile-game-panel"')
    expect(markup).toContain('aria-controls="mobile-players-panel"')
    expect(markup).toContain('aria-controls="mobile-properties-panel"')
    expect(markup).toContain('aria-controls="mobile-log-panel"')
  })
})
 + cost + '</dd>')
    expect(markup).toContain('Unmortgage — $' + cost)
    expect(markup).toContain('disabled=""')
  })

  it('enables unmortgaging when the player has exactly the required cash', () => {
    const base = createGame(['Ann', 'Bob'])
    const index = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const cost = unmortgageCost(SPACES[index] as Extract<typeof SPACES[number], { price: number }>)
    const game: GameState = {
      ...base,
      owners: { [index]: 0 },
      mortgaged: [index],
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: cost } : player),
    }
    const markup = renderPanel(game, false)
    const label = 'Unmortgage — $' + cost
    const labelIndex = markup.indexOf(label)
    const buttonStart = markup.lastIndexOf('<button', labelIndex)
    const buttonEnd = markup.indexOf('</button>', labelIndex) + '</button>'.length
    const buttonMarkup = markup.slice(buttonStart, buttonEnd)

    expect(buttonMarkup).toContain(label)
    expect(buttonMarkup).not.toContain('disabled')
  })
  it('calls the unmortgage action for the selected mortgaged property', () => {
    const base = createGame(['Ann', 'Bob'])
    const index = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const game: GameState = {
      ...base,
      owners: { [index]: 0 },
      mortgaged: [index],
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 100 } : player),
    }
    const onUnmortgage = vi.fn()
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    vi.mocked(useState).mockImplementation(((initial: unknown) => [initial, vi.fn()]) as unknown as typeof useState)
    try {
      const tree = GamePanel({
        game,
        spaceName: 'GO',
        canBuy: false,
        canPayBail: false,
        canPayDebt: false,
        canUseJailCard: false,
        onRoll: vi.fn(),
        onPayBail: vi.fn(),
        onPayDebt: vi.fn(),
        onDeclareBankruptcy: vi.fn(),
        onUseJailCard: vi.fn(),
        onRollForDoubles: vi.fn(),
        onBuy: vi.fn(),
        onPass: vi.fn(),
        onAuctionBid: vi.fn(),
        onAuctionDropOut: vi.fn(),
        onEndTurn: vi.fn(),
        onMortgage: vi.fn(),
        onUnmortgage,
        onBuildHouse: vi.fn(),
      onBuildHotel: vi.fn(),
      onSellBuilding: vi.fn(),
        onNewGame: vi.fn(),
        onRestart: vi.fn(),
      })
      const button = findElement(tree, (element) =>
        element.type === 'button' &&
        renderToStaticMarkup(element).includes('Unmortgage —'),
      )
      expect(button).toBeDefined()
      expect(button?.props.disabled).toBe(false)
      button?.props.onClick?.()
      expect(onUnmortgage).toHaveBeenCalledWith(index)
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('explains the immediate interest when mortgaged property is transferred', () => {
    const base = createGame(['Ann', 'Bob', 'Cara'])
    const index = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const game: GameState = {
      ...base,
      phase: 'endTurn',
      owners: { [index]: 0 },
      mortgaged: [index],
      bankruptcySummary: {
        debtorName: 'Bob',
        creditorName: 'Ann',
        cash: 0,
        properties: ['Baltic Avenue'],
        buildingProceeds: 0,
        jailFreeCards: [],
      },
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('immediately charged $3 in 10% mortgage interest')
    expect(markup).toContain('remain mortgaged')
  })
})


describe('Debt building sale controls', () => {
  it('enables selling an eligible building while the debtor resolves an obligation', () => {
    const base = createGame(['Ann', 'Bob'])
    const baltic = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const oriental = SPACES.findIndex((space) => space.name === 'Mediterranean Avenue')
    const game: GameState = {
      ...base,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 100 },
      owners: { [baltic]: 0, [oriental]: 0 },
      buildings: { [baltic]: 1 },
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 0 } : player),
    }
    const markup = renderPanel(game, false)
    const saleLabelIndex = markup.indexOf('Sell building — $25')
    const saleButtonStart = markup.lastIndexOf('<button', saleLabelIndex)
    const saleButtonEnd = markup.indexOf('</button>', saleLabelIndex) + '</button>'.length
    const saleButton = markup.slice(saleButtonStart, saleButtonEnd)
    expect(saleButton).toBeDefined()
    expect(saleButton).not.toContain("disabled")
    expect(markup).toContain('Mortgage</button>')
    expect(markup).toContain('Settle debt — $100')
  })
})

describe('Debt building sale actions', () => {
  it('shows an enabled sale action for the debtor during another player’s turn', () => {
    const base = createGame(['Ann', 'Bob'])
    const baltic = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const mediterranean = SPACES.findIndex((space) => space.name === 'Mediterranean Avenue')
    const game: GameState = {
      ...base,
      current: 1,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 100 },
      owners: { [baltic]: 0, [mediterranean]: 0 },
      buildings: { [baltic]: 1 },
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 0 } : player),
    }
    const markup = renderPanel(game, false)
    const label = 'Sell building — $25'
    const labelIndex = markup.indexOf(label)
    expect(labelIndex).toBeGreaterThanOrEqual(0)
    const buttonStart = markup.lastIndexOf('<button', labelIndex)
    const buttonEnd = markup.indexOf('</button>', labelIndex)
    expect(markup.slice(buttonStart, buttonEnd)).not.toContain('disabled')
  })
})


describe('Visible dice results', () => {
  it('shows both individual dice and their total after a normal roll', () => {
    const game = { ...createGame(['Ann', 'Bob']), dice: [2, 5] as const }
    const markup = renderPanel(game, false)
    expect(markup).toContain('aria-label="Dice rolled: 2 and 5, total 7"')
    expect(markup).toContain('aria-hidden="true">5')
    expect(markup).toContain('= 7')
  })

  it('shows both dice for a failed Jail attempt', () => {
    const game = {
      ...createGame(['Ann', 'Bob']),
      phase: 'jail' as const,
      dice: [1, 4] as const,
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('aria-label="Dice rolled: 1 and 4, total 5"')
    expect(markup).toContain('aria-hidden="true">4')
    expect(markup).toContain('= 5')
  })
})

describe('GamePanel property auction', () => {
  const auctionGame = (currentBidderId: number | null = 0, currentBid = 0): GameState => {
    const base = createGame(['Ann', 'Bob', 'Cara'])
    return {
      ...base,
      phase: 'auction',
      auction: {
        propertyIndex: SPACES.findIndex((space) => space.name === 'Baltic Avenue'),
        participants: [
          { playerId: 0, status: 'active' },
          { playerId: 1, status: 'active' },
          { playerId: 2, status: 'dropped' },
        ],
        turnOrder: [0, 1, 2],
        currentBidderId,
        currentBid,
        highestBidderId: currentBid > 0 ? 1 : null,
      },
      players: base.players.map((player) => player.id === 1
        ? { ...player, cash: 1200 }
        : player.id === 2 ? { ...player, cash: 900 } : player),
    }
  }

  it('presents the property, offer, leader, next bidder, cash and participant statuses', () => {
    const markup = renderPanel(auctionGame(0, 75), false)

    expect(markup).toContain('Property auction')
    expect(markup).toContain('Baltic Avenue')
    expect(markup).toContain('Current offer</dt><dd>$75')
    expect(markup).toContain('Leading bidder</dt><dd>Bob')
    expect(markup).toContain('Current participant</dt><dd>Ann')
    expect(markup).toContain('Available cash</dt><dd>$1,500')
    expect(markup).toContain('Withdrawn')
    expect(markup).toContain('Pass the device to Ann')
  })


  it('identifies a bankruptcy auction, mortgage interest, remaining queue and next participant', () => {
    const base = auctionGame(0, 75)
    const propertyIndex = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
    const game: GameState = {
      ...base,
      bankAuctionQueue: { propertyIndices: [SPACES.findIndex((space) => space.name === 'Park Place')], resumePhase: 'roll' },
      mortgaged: [propertyIndex],
    }

    const markup = renderPanel(game, false, true)

    expect(markup).toContain('Bankruptcy property auction')
    expect(markup).toContain('Bank auction — more properties will be auctioned after this one (1 remaining)')
    expect(markup).toContain('Mortgage retained on transfer. Winner must immediately pay $3 interest to the bank.')
    expect(markup).toContain('Current participant</dt><dd>Ann')
    expect(markup).toContain('Next participant</dt><dd>Bob')
    expect(markup).toContain('data-auction-kind="bankruptcy"')
  })

  it('shows the final bank auction in the queue without claiming more properties remain', () => {
    const game: GameState = {
      ...auctionGame(0, 0),
      bankAuctionQueue: { propertyIndices: [], resumePhase: 'endTurn' },
    }

    const markup = renderPanel(game, false, true)

    expect(markup).toContain('Bankruptcy property auction')
    expect(markup).toContain('Bank auction — final property in this queue')
    expect(markup).not.toContain('remaining)')
  })

  it('provides labelled, mobile-friendly numeric bidding controls and disables invalid offers', () => {
    const markup = renderPanel(auctionGame(0, 100), false)

    expect(markup).toContain('for="auction-bid"')
    expect(markup).toContain('inputMode="numeric"')
    expect(markup).toContain('min="101"')
    expect(markup).toContain('max="1500"')
    expect(markup).toContain('disabled="">Raise offer</button>')
    expect(markup).toContain('Drop out')
  })

  it('blocks invalid submissions and sends a valid bid for the acting participant', () => {
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    const values: unknown[] = []
    let stateIndex = 0
    vi.mocked(useState).mockImplementation(((initial: unknown) => {
      const index = stateIndex++
      values[index] ??= initial
      return [
        values[index],
        (next: unknown) => { values[index] = typeof next === 'function' ? next(values[index]) : next },
      ]
    }) as unknown as typeof useState)

    const onAuctionBid = vi.fn()
    const onAuctionDropOut = vi.fn()
    const render = () => {
      stateIndex = 0
      return GamePanel({
        game: auctionGame(1, 75),
        spaceName: 'Baltic Avenue',
        canBuy: false,
        canPayBail: false,
        canPayDebt: false,
        canUseJailCard: false,
        onRoll: vi.fn(),
        onPayBail: vi.fn(),
        onPayDebt: vi.fn(),
        onDeclareBankruptcy: vi.fn(),
        onUseJailCard: vi.fn(),
        onRollForDoubles: vi.fn(),
        onBuy: vi.fn(),
        onPass: vi.fn(),
        onAuctionBid,
        onAuctionDropOut,
        onEndTurn: vi.fn(),
        onMortgage: vi.fn(),
        onUnmortgage: vi.fn(),
        onBuildHouse: vi.fn(),
        onBuildHotel: vi.fn(),
        onSellBuilding: vi.fn(),
        onNewGame: vi.fn(),
        onRestart: vi.fn(),
      })
    }

    try {
      const tree = render()
      const bidInput = findElement(tree, (element) => element.type === 'input' && element.props.id === 'auction-bid')
      const form = findElement(tree, (element) => element.type === 'form')
      expect(bidInput).toBeDefined()
      expect(form).toBeDefined()

      bidInput?.props.onChange?.({ target: { value: '75' } } as never)
      findElement(render(), (element) => element.type === 'form')?.props.onSubmit?.({ preventDefault: vi.fn() } as never)
      expect(onAuctionBid).not.toHaveBeenCalled()

      findElement(render(), (element) => element.type === 'input' && element.props.id === 'auction-bid')
        ?.props.onChange?.({ target: { value: '1201' } } as never)
      findElement(render(), (element) => element.type === 'form')?.props.onSubmit?.({ preventDefault: vi.fn() } as never)
      expect(onAuctionBid).not.toHaveBeenCalled()

      findElement(render(), (element) => element.type === 'input' && element.props.id === 'auction-bid')
        ?.props.onChange?.({ target: { value: '120' } } as never)
      findElement(render(), (element) => element.type === 'form')?.props.onSubmit?.({ preventDefault: vi.fn() } as never)
      expect(onAuctionBid).toHaveBeenCalledWith(1, 120)
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('routes drop-out to the current bidder and changes the displayed participant when state advances', () => {
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    vi.mocked(useState).mockImplementation(((initial: unknown) => [initial, vi.fn()]) as unknown as typeof useState)
    const onAuctionBid = vi.fn()
    const onAuctionDropOut = vi.fn()
    const game = auctionGame(1, 75)
    try {
      const tree = GamePanel({
      game,
      spaceName: 'Baltic Avenue',
      canBuy: false,
      canPayBail: false,
      canPayDebt: false,
      canUseJailCard: false,
      onRoll: vi.fn(),
      onPayBail: vi.fn(),
      onPayDebt: vi.fn(),
      onDeclareBankruptcy: vi.fn(),
      onUseJailCard: vi.fn(),
      onRollForDoubles: vi.fn(),
      onBuy: vi.fn(),
      onPass: vi.fn(),
      onAuctionBid,
      onAuctionDropOut,
      onEndTurn: vi.fn(),
      onMortgage: vi.fn(),
      onUnmortgage: vi.fn(),
      onBuildHouse: vi.fn(),
      onBuildHotel: vi.fn(),
      onSellBuilding: vi.fn(),
      onNewGame: vi.fn(),
      onRestart: vi.fn(),
    })
    const dropButton = findElement(tree, (element) =>
      element.type === 'button' && element.props.children === 'Drop out',
    )

      dropButton?.props.onClick?.()
      expect(onAuctionDropOut).toHaveBeenCalledWith(1)
      expect(renderPanel(auctionGame(0, 75), false)).toContain('Current participant</dt><dd>Ann')
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('announces when no bidder action remains instead of showing active controls', () => {
    const markup = renderPanel(auctionGame(null, 50), false)

    expect(markup).toContain('The auction has no remaining bidder actions.')
    expect(markup).not.toContain('Raise offer')
    expect(markup).not.toContain('Drop out')
  })
})


describe('mobile gameplay sheets', () => {
  it('exposes auction and debt as labelled modal workflows with their primary actions', () => {
    const base = createGame(['Ann', 'Bob'])
    const auction: GameState = {
      ...base,
      phase: 'auction',
      auction: {
        propertyIndex: SPACES.findIndex((space) => space.name === 'Baltic Avenue'),
        participants: [{ playerId: 0, status: 'active' }, { playerId: 1, status: 'active' }],
        turnOrder: [0, 1], currentBidderId: 0, currentBid: 0, highestBidderId: null,
      },
    }
    const auctionMarkup = renderPanel(auction, false)
    expect(auctionMarkup).toContain('data-game-sheet="auction"')
    expect(auctionMarkup).toContain('role="dialog" aria-modal="true"')
    expect(auctionMarkup).toContain('tabindex="-1" data-game-sheet="auction"')
    expect(auctionMarkup).toContain('Raise offer')

    const debt: GameState = {
      ...base,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 100 },
    }
    const debtMarkup = renderPanel(debt, false)
    expect(debtMarkup).toContain('data-game-sheet="debt"')
    expect(debtMarkup).toContain('role="dialog" aria-modal="true"')
    expect(debtMarkup).toContain('tabindex="-1" data-game-sheet="debt"')
    expect(debtMarkup).toContain('Settle debt — $100')
    expect(debtMarkup).toContain('Declare bankruptcy')
  })

  it('keeps the trade form available on desktop and provides an explicit mobile sheet trigger', () => {
    const markup = renderPanel(createGame(['Ann', 'Bob']), false)
    expect(markup).toContain('class="panel__trade-launch"')
    expect(markup).toContain('data-game-sheet="trade-create"')
    expect(markup).toContain('data-sheet-open="false"')
    expect(markup).toContain('Review and send offer')
  })

  it('shows a private handover gate before exposing trade details or actions', () => {
    const game = {
      ...createGame(['Ann', 'Bob']),
      phase: 'trade' as const,
      trade: {
        proposerId: 0, recipientId: 1,
        offer: { cash: 125, properties: [], jailFreeCards: [] },
        request: { cash: 75, properties: [], jailFreeCards: [] },
        resumePhase: 'roll' as const,
      },
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('data-game-sheet="trade-confirmation"')
    expect(markup).toContain('role="dialog" aria-modal="true"')
    expect(markup).toContain('tabindex="-1" data-game-sheet="trade-confirmation"')
    expect(markup).toContain('data-dialog-initial-focus')
    expect(markup).toContain('data-trade-private="true"')
    expect(markup).toContain('Bob — Continue')
    expect(markup).not.toContain('Cash: $125')
    expect(markup).not.toContain('Cash: $75')
    expect(markup).not.toContain('Accept trade')
    expect(markup).not.toContain('Reject trade')
  })
})

describe('player trade interface', () => {
  const baltic = SPACES.findIndex((space) => space.name === 'Baltic Avenue')
  const boardwalk = SPACES.findIndex((space) => space.name === 'Boardwalk')

  function pendingTrade(phase: 'trade' | 'debt' = 'trade'): GameState {
    const base = createGame(['Ann', 'Bob'])
    return {
      ...base,
      phase,
      trade: phase === 'trade' ? {
        proposerId: 0,
        recipientId: 1,
        offer: { cash: 125, properties: [baltic], jailFreeCards: ['chance'] },
        request: { cash: 75, properties: [boardwalk], jailFreeCards: ['communityChest'] },
        resumePhase: 'roll',
      } : null,
      owners: { [baltic]: 0, [boardwalk]: 1 },
      players: base.players.map((player) => player.id === 0
        ? { ...player, jailFreeCards: ['chance'] as const }
        : { ...player, jailFreeCards: ['communityChest'] as const }),
      debt: phase === 'debt' ? { debtorId: 0, creditorId: 1, amount: 200 } : null,
    }
  }

  it('keeps a pending human trade proposal out of the persistent log until handover', () => {
    const base = pendingTrade()
    const proposal = {
      id: 2,
      turn: 1,
      actorId: 0,
      type: 'trade',
      action: 'proposed',
      proposerId: 0,
      recipientId: 1,
      offer: { cash: 125, properties: [baltic], jailFreeCards: ['chance'] },
      request: { cash: 75, properties: [boardwalk], jailFreeCards: ['communityChest'] },
    } as unknown as NonNullable<GameState['events']>[number]
    const markup = renderPanel({ ...base, events: [...(base.events ?? []), proposal] }, false)
    expect(markup).toContain('Game log')
    expect(markup).not.toContain('proposed')
    expect(markup).not.toContain('Cash: $125')
    expect(markup).not.toContain('Cash: $75')
    expect(markup).not.toContain('Baltic Avenue')
    expect(markup).not.toContain('Boardwalk')
  })

  it('keeps offer values, properties and cards out of the DOM until the recipient takes control', () => {
    const markup = renderPanel(pendingTrade(), false)
    expect(markup).toContain('Trade offer — pass the device')
    expect(markup).toContain('Give the device to <strong>Bob</strong>')
    expect(markup).toContain('data-trade-private="true"')
    expect(markup).not.toContain('Ann gives')
    expect(markup).not.toContain('Bob gives')
    expect(markup).not.toContain('Cash: $125')
    expect(markup).not.toContain('Baltic Avenue')
    expect(markup).not.toContain('Chance')
    expect(markup).not.toContain('Cash: $75')
    expect(markup).not.toContain('Boardwalk')
    expect(markup).not.toContain('Community Chest')
  })

  it('skips the private handover gate when the receiving player is computer-controlled', () => {
    const baseGame = pendingTrade()
    const game = { ...baseGame, players: baseGame.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const } : player) }
    const markup = renderPanel(game, false)
    expect(markup).not.toContain('data-trade-private="true"')
    expect(markup).not.toContain('Give the device to')
    expect(markup).toContain('Ann gives')
    expect(markup).toContain('Bob gives')
    expect(markup).toContain('Cash: $125')
    expect(markup).toContain('Cash: $75')
    expect(markup).toContain('The computer is evaluating the offer')
    expect(markup).not.toContain('Accept trade')
    expect(markup).not.toContain('Reject trade')
  })

  it('keeps bot-originated offers private until the human recipient takes the device', () => {
    const baseGame = pendingTrade()
    const game = {
      ...baseGame,
      players: baseGame.players.map((player) => player.id === 0
        ? { ...player, controller: 'computer' as const }
        : player),
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('Trade offer — pass the device')
    expect(markup).toContain('Give the device to <strong>Bob</strong>')
    expect(markup).toContain('data-trade-private="true"')
    expect(markup).not.toContain('Cash: $125')
    expect(markup).not.toContain('Accept trade')
  })

  it('renders both sides only after the recipient handover state is revealed', () => {
    const game = pendingTrade()
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    vi.mocked(useState).mockImplementation(((initial: unknown) => [
      initial === null ? game.trade : initial,
      vi.fn(),
    ]) as unknown as typeof useState)
    try {
      const props = {
        game, spaceName: 'GO', canBuy: false, canPayBail: false, canPayDebt: false, canUseJailCard: false,
        onRoll: vi.fn(), onPayBail: vi.fn(), onPayDebt: vi.fn(), onDeclareBankruptcy: vi.fn(),
        onUseJailCard: vi.fn(), onRollForDoubles: vi.fn(), onBuy: vi.fn(), onPass: vi.fn(),
        onAuctionBid: vi.fn(), onAuctionDropOut: vi.fn(), onEndTurn: vi.fn(),
        onMortgage: vi.fn(), onUnmortgage: vi.fn(), onBuildHouse: vi.fn(), onBuildHotel: vi.fn(),
        onSellBuilding: vi.fn(), onAcceptTrade: vi.fn(), onRejectTrade: vi.fn(), onNewGame: vi.fn(), onRestart: vi.fn(),
      }
      const revealedMarkup = renderToStaticMarkup(React.createElement(GamePanel, props))
      expect(revealedMarkup).toContain('Ann gives')
      expect(revealedMarkup).toContain('Bob gives')
      expect(revealedMarkup).toContain('Cash: $125')
      expect(revealedMarkup).toContain('Baltic Avenue')
      expect(revealedMarkup).toContain('Chance')
      expect(revealedMarkup).toContain('Cash: $75')
      expect(revealedMarkup).toContain('Boardwalk')
      expect(revealedMarkup).toContain('Community Chest')
      expect(revealedMarkup).toContain('Accept trade')
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('provides labelled accept and decline actions for keyboard and assistive technology', () => {
    const game = pendingTrade()
    const onAcceptTrade = vi.fn()
    const onRejectTrade = vi.fn()
    const originalUseState = vi.mocked(useState).getMockImplementation()!
    vi.mocked(useState).mockImplementation(((initial: unknown) => [initial === null ? game.trade : initial, vi.fn()]) as unknown as typeof useState)
    try {
      const tree = GamePanel({
      game, spaceName: 'GO', canBuy: false, canPayBail: false, canPayDebt: false, canUseJailCard: false,
      onRoll: vi.fn(), onPayBail: vi.fn(), onPayDebt: vi.fn(), onDeclareBankruptcy: vi.fn(),
      onUseJailCard: vi.fn(), onRollForDoubles: vi.fn(), onBuy: vi.fn(), onPass: vi.fn(),
      onAuctionBid: vi.fn(), onAuctionDropOut: vi.fn(), onEndTurn: vi.fn(),
      onMortgage: vi.fn(), onUnmortgage: vi.fn(), onBuildHouse: vi.fn(), onBuildHotel: vi.fn(),
        onSellBuilding: vi.fn(), onAcceptTrade, onRejectTrade, onNewGame: vi.fn(), onRestart: vi.fn(),
      })
    const dialog = findElement(tree, (element) => element.type === 'section' && element.props.role === 'dialog')
    expect(dialog?.props['aria-modal']).toBe('true')
    const accept = findElement(tree, (element) => element.type === 'button' && element.props.children === 'Accept trade')
    const decline = findElement(tree, (element) => element.type === 'button' && element.props.children === 'Reject trade')
    expect(accept).toBeDefined()
    expect(decline).toBeDefined()
    accept?.props.onClick()
    decline?.props.onClick()
      expect(onAcceptTrade).toHaveBeenCalledOnce()
      expect(onRejectTrade).toHaveBeenCalledOnce()
    } finally {
      vi.mocked(useState).mockImplementation(originalUseState)
    }
  })

  it('offers trade creation during debt and identifies the debtor assets', () => {
    const markup = renderPanel(pendingTrade('debt'), false)
    expect(markup).toContain('Propose trade')
    expect(markup).toContain('Choose a player')
    expect(markup).toContain('Cash (available: $1,500)')
    expect(markup).toContain('Baltic Avenue')
    expect(markup).not.toContain('Boardwalk</label>')
  })

  it('renders an accessible, responsive offer form with both asset directions', () => {
    const markup = renderPanel(createGame(['Ann', 'Bob']), false)
    expect(markup).toContain('aria-labelledby="trade-create-heading"')
    expect(markup).toContain('for="trade-recipient"')
    expect(markup).toContain('for="trade-offer-cash"')
    expect(markup).toContain('for="trade-request-cash"')
    expect(markup).toContain('You give')
    expect(markup).toContain('You receive')
    expect(markup).toContain('Review and send offer')
  })
})


describe('edition-aware currency in GamePanel controls and panels', () => {
  it.each([
    { editionId: 'usa', cash: '$1,234', price: '$60', mortgage: '$30', house: '$50' },
    { editionId: 'europe', cash: '1.234 €', price: '60 €', mortgage: '30 €', house: '50 €' },
    { editionId: 'poland', cash: '1 234 zł', price: '60 zł', mortgage: '30 zł', house: '50 zł' },
  ])('formats player balances and property action amounts for the $editionId edition without duplicate symbols', ({
    editionId, cash, price, mortgage, house,
  }) => {
    const base = createGame(['Ann', 'Bob'], { editionId })
    const game: GameState = {
      ...base,
      players: base.players.map((player) => player.id === 0 ? { ...player, cash: 1234 } : player),
      owners: { 1: 0, 3: 0 },
    }

    const markup = renderPanel(game, false)

    expect(markup).toContain(`<strong>Ann</strong> — ${cash}`)
    expect(markup).toContain(`<dt>Purchase price:</dt><dd>${price}</dd>`)
    expect(markup).toContain(`<dt>Mortgage value:</dt><dd>${mortgage}</dd>`)
    expect(markup).toContain(`Build house — ${house}`)
    expect(markup).not.toContain(`${cash.replace(/[0-9., ]/g, '')}${cash}`)
  })
})


describe('mobile action bar phase coverage', () => {
  it.each([
    ['roll', 'Roll dice'],
    ['jail', ''],
    ['decision', ''],
    ['endTurn', 'End turn'],
    ['auction', 'Raise offer'],
    ['debt', 'Settle debt'],
    ['trade', ''],
    ['gameOver', ''],
  ] as const)('renders the primary mobile action for the %s phase', (phase, expectedAction) => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      phase,
      debt: phase === 'debt' ? { debtorId: 0, creditorId: 1, amount: 100 } : null,
      auction: phase === 'auction' ? {
        propertyIndex: 1,
        participants: [{ playerId: 0, status: 'active' }, { playerId: 1, status: 'active' }],
        turnOrder: [0, 1], currentBidderId: 1, currentBid: 0, highestBidderId: null,
      } : null,
      trade: phase === 'trade' ? {
        proposerId: 0, recipientId: 1,
        offer: { cash: 0, properties: [], jailFreeCards: [] },
        request: { cash: 0, properties: [], jailFreeCards: [] },
        resumePhase: 'roll',
      } : null,
    }
    const markup = renderPanel(game, false)
    const actionBar = markup.slice(markup.indexOf('class="mobile-action-bar"'), markup.indexOf('<div class="panel__actions"'))
    expect(actionBar).toContain('role="region"')
    if (expectedAction) {
      expect(actionBar).toContain(expectedAction)
    } else {
      expect(actionBar).not.toContain('<button')
    }
  })
})

describe('computer player presentation', () => {
  it.each([
    ['en', 'Computer', 'Normal'],
    ['pl', 'Komputer', 'Normalny'],
    ['es', 'Ordenador', 'Normal'],
  ] as const)('labels computer players and their difficulty in the Players panel in %s', (language, label, difficulty) => {
    const baseGame = createGame(['Human', 'Bot'])
    const game = { ...baseGame, players: baseGame.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const, difficulty: 'normal' as const } : player) }
    const markup = renderPanel(game, false, false, language)
    expect(markup).toContain(label)
    expect(markup).toContain('🤖')
    expect(markup).toContain('aria-label=')
    expect(markup).toContain('Bot')
    expect(markup).toContain(difficulty)
  })

  it.each([
    ['en', 'Easy', 'Normal', 'Hard'],
    ['pl', 'Łatwy', 'Normalny', 'Trudny'],
    ['es', 'Fácil', 'Normal', 'Difícil'],
  ] as const)('shows every computer difficulty in the Players panel in %s', (language, easy, normal, hard) => {
    for (const [difficulty, label] of [['easy', easy], ['normal', normal], ['hard', hard]] as const) {
      const baseGame = createGame(['Human', 'Bot'])
      const game = {
        ...baseGame,
        players: baseGame.players.map((player) => player.id === 1
          ? { ...player, controller: 'computer' as const, difficulty }
          : player),
      }
      expect(renderPanel(game, false, false, language)).toContain(label)
    }
  })

  it.each(['usa', 'europe', 'poland'] as const)('shows computer status in the Players panel on the %s edition', (editionId) => {
    for (const [language, label] of [['en', 'Computer'], ['pl', 'Komputer'], ['es', 'Ordenador']] as const) {
      const baseGame = createGame(['Human', 'Bot'], { editionId })
      const game = { ...baseGame, players: baseGame.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const } : player) }
      const markup = renderPanel(game, false, false, language)
      expect(markup).toContain('🤖')
      expect(markup).toContain(label)
      expect(markup).toContain('Bot')
    }
  })
})


describe('Stage 41 navigation state and panel content', () => {
  it('marks the correct active player after a turn change without hiding secondary panels', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      current: 1,
      phase: 'roll',
      owners: { 1: 0, 3: 1 },
    }
    const tree = GamePanel({
      game, spaceName: 'Mediterranean Avenue', canBuy: false,
      canPayBail: false, canPayDebt: false, canUseJailCard: false,
      onRoll: vi.fn(), onPayBail: vi.fn(), onPayDebt: vi.fn(), onDeclareBankruptcy: vi.fn(),
      onUseJailCard: vi.fn(), onRollForDoubles: vi.fn(), onBuy: vi.fn(), onPass: vi.fn(),
      onAuctionBid: vi.fn(), onAuctionDropOut: vi.fn(), onEndTurn: vi.fn(),
      onMortgage: vi.fn(), onUnmortgage: vi.fn(), onBuildHouse: vi.fn(), onBuildHotel: vi.fn(),
      onSellBuilding: vi.fn(), onNewGame: vi.fn(), onRestart: vi.fn(),
    })
    const players = findElement(tree, (element) => element.props.id === 'mobile-players-panel')
    const properties = findElement(tree, (element) => element.props.id === 'mobile-properties-panel')
    const log = findElement(tree, (element) => element.props.id === 'mobile-log-panel')
    const activePlayer = findElement(players, (element) =>
      element.type === 'li' && element.props['aria-current'] === 'true',
    )
    expect(activePlayer).toBeDefined()
    expect(activePlayer?.props.children).toEqual(expect.anything())
    expect(findElement(activePlayer, (element) => element.type === 'strong')?.props.children).toBe('Bob')
    expect(findElement(properties, (element) => element.type === 'strong' && element.props.children === 'Mediterranean Avenue')).toBeUndefined()
    expect(findElement(properties, (element) => element.type === 'strong' && element.props.children === 'Baltic Avenue')).toBeDefined()
    expect(log).toBeDefined()
  })

  it('keeps the existing player list, owned-property summary and event history available through navigation', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      owners: { 1: 0 },
      events: [
        ...(base.events ?? []),
        { id: 2, turn: 1, actorId: 0, type: 'propertyPurchased', propertyIndex: 1, price: 60 },
      ],
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('id="mobile-players-panel"')
    expect(markup).toContain('Ann')
    expect(markup).toContain('Mediterranean Avenue')
    expect(markup).toContain('id="mobile-properties-panel"')
    expect(markup).toContain('id="mobile-log-panel"')
    expect(markup).toContain('Ann bought Mediterranean Avenue for $60')
  })
})


describe('Stage 41 mandatory contextual decisions', () => {
  it('presents property purchase and pass as a focused mandatory dialog', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      phase: 'decision',
      players: base.players.map((player) => player.id === 0 ? { ...player, position: 5 } : player),
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('data-game-sheet="purchase"')
    expect(markup).toContain('role="dialog"')
    expect(markup).toContain('aria-modal="true"')
    expect(markup).toContain('Reading Railroad')
    expect(markup).toContain('Buy property')
    expect(markup).toContain('Pass')
    expect(markup).not.toContain('class="panel__message"')
  })

  it('presents jail choices as a mandatory dialog and removes duplicate inline actions', () => {
    const base = createGame(['Ann', 'Bob'])
    const game: GameState = {
      ...base,
      phase: 'jail',
      players: base.players.map((player) => player.id === 0 ? { ...player, inJail: true } : player),
    }
    const markup = renderPanel(game, false)
    expect(markup).toContain('data-game-sheet="jail"')
    expect(markup).toContain('role="dialog"')
    expect(markup).toContain('aria-modal="true"')
    expect(markup).toContain('Pay bail')
    expect(markup).toContain('Roll for doubles')
    expect(markup.match(/Pay bail/g)?.length).toBe(1)
  })

  it('presents final standings and New game inside a focused game-over dialog', () => {
    const game: GameState = { ...createGame(['Ann', 'Bob']), phase: 'gameOver', winnerId: 0 }
    const markup = renderPanel(game, false)
    expect(markup).toContain('class="panel__game-over contextual-decision mobile-game-sheet"')
    expect(markup).toContain('role="dialog"')
    expect(markup).toContain('aria-modal="true"')
    expect(markup).toContain('Final standings')
    expect(markup).toContain('New game')
  })

  it('keeps auction, debt and trade as modal decisions with dialog semantics', () => {
    const base = createGame(['Ann', 'Bob'])
    const auction: GameState = {
      ...base,
      phase: 'auction',
      auction: {
        propertyIndex: 1,
        participants: [{ playerId: 0, status: 'active' }, { playerId: 1, status: 'active' }],
        turnOrder: [0, 1],
        currentBidderId: 0,
        currentBid: 0,
        highestBidderId: null,
      },
    }
    expect(renderPanel(auction, false)).toContain('data-game-sheet="auction"')
    expect(renderPanel(auction, false)).toContain('aria-modal="true"')

    const debt: GameState = {
      ...base,
      phase: 'debt',
      debt: { debtorId: 0, creditorId: 1, amount: 100 },
    }
    expect(renderPanel(debt, false)).toContain('data-game-sheet="debt"')
    expect(renderPanel(debt, false)).toContain('aria-modal="true"')

    const trade: GameState = {
      ...base,
      phase: 'trade',
      trade: {
        proposerId: 0, recipientId: 1,
        offer: { cash: 0, properties: [], jailFreeCards: [] },
        request: { cash: 0, properties: [], jailFreeCards: [] },
        resumePhase: 'roll',
      },
    }
    expect(renderPanel(trade, false)).toContain('data-game-sheet="trade-confirmation"')
    expect(renderPanel(trade, false)).toContain('aria-modal="true"')
    expect(renderPanel(trade, false)).toContain('data-trade-private="true"')
  })
})


  it('does not open human decision dialogs for computer-controlled turns', () => {
    const base = createGame(['Ann', 'Bot'])
    const computer = {
      ...base,
      current: 1,
      players: base.players.map((player) => player.id === 1 ? { ...player, controller: 'computer' as const } : player),
    }
    expect(renderPanel({ ...computer, phase: 'decision' }, false)).not.toContain('data-game-sheet="purchase"')
    expect(renderPanel({ ...computer, phase: 'jail' }, false)).not.toContain('data-game-sheet="jail"')
  })


describe('Stage 41 localized navigation semantics', () => {
  it.each([
    ['en', 'Game panel navigation', 'Game'],
    ['pl', 'Nawigacja panelu gry', 'Gra'],
    ['es', 'Navegación del panel de juego', 'Juego'],
  ] as const)('renders translated tab names and accessible relationships in %s', (language, navigationLabel, gameLabel) => {
    const dictionary = getDictionary(language)
    const markup = renderPanel(createGame(['Ann', 'Bob']), false, false, language)

    expect(markup).toContain(`aria-label="${navigationLabel}"`)
    expect(markup).toContain(`>${gameLabel}</button>`)
    expect(markup).toContain(`>${dictionary.common.players}</button>`)
    expect(markup).toContain(`>${dictionary.common.properties}</button>`)
    expect(markup).toContain(`>${dictionary.log.title}</button>`)
    expect(markup).toContain('aria-controls="mobile-game-panel"')
    expect(markup).toContain('aria-controls="mobile-players-panel"')
    expect(markup).toContain('aria-controls="mobile-properties-panel"')
    expect(markup).toContain('aria-controls="mobile-log-panel"')
  })
})
