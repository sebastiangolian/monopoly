import { useEffect, useRef, useState } from 'react'
import { getEdition } from './editions'
import { advanceComputerState, advanceComputerUntilHumanTurn, getComputerActorId } from './game/ai/driver'
import Board from './components/Board'
import GamePanel from './components/GamePanel'
import Header from './components/Header'
import PwaUpdatePrompt from './components/PwaUpdatePrompt'
import PwaInstallPrompt from './components/PwaInstallPrompt'
import PwaWakeLockControl from './components/PwaWakeLockControl'
import Setup from './components/Setup'
import {
  buy,
  canBuy,
  canPayBail,
  canPayDebt,
  canUseJailCard,
  declareBankruptcy,
  endTurn,
  pass,
  placeAuctionBid,
  dropOutOfAuction,
  buildHouse,
  buildHotel,
  sellBuilding,
  mortgageProperty,
  unmortgageProperty,
  payDebt,
  payBail,
  rollAndMove,
  rollForDoubles,
  useJailCard,
  proposeTrade,
  acceptTrade,
  rejectTrade,
} from './game/rules'
import { readGameSave, removeGameSave, saveGame } from './game/persistence'
import type { ComputerDifficulty, GameState, PlayerController } from './game/state'
import { createAppGame, rollAppDice, rollAppRandom } from './game/e2eControls'
import type { Language } from './i18n/types'
import { getUi } from './i18n/ui'
import { getInitialLanguage, persistLanguagePreference } from './i18n/preferences'
import { getComputerTurnDelayMs, persistComputerTurnSpeed, readComputerTurnSpeed, type ComputerTurnSpeed } from './game/ai/speed'

export default function App() {
  const [language, setLanguage] = useState<Language>(getInitialLanguage)
  const ui = getUi(language)
  const [startupSave] = useState(() => readGameSave())
  const [game, setGame] = useState<GameState | null>(null)
  const gameRef = useRef<GameState | null>(null)
  gameRef.current = game
  const [computerTurnPaused, setComputerTurnPaused] = useState(false)
  const [computerTurnSpeed, setComputerTurnSpeed] = useState<ComputerTurnSpeed>(readComputerTurnSpeed)
  const [savedGame, setSavedGame] = useState<GameState | null>(() =>
    startupSave.status === 'loaded' ? startupSave.game : null,
  )
  const saveMessage = (() => {
    switch (startupSave.status) {
      case 'invalid':
        return ui.saveDamaged
      case 'unsupported-version':
        return ui.saveIncompatible
      case 'unavailable':
        return ui.saveUnavailable
      default:
        return ''
    }
  })()
  const [setup, setSetup] = useState({ names: [] as string[], controllers: [] as PlayerController[], difficulties: [] as (ComputerDifficulty | null)[], count: 2, editionId: 'usa' })

  useEffect(() => {
    document.documentElement.lang = language
    persistLanguagePreference(language)
  }, [language])

  useEffect(() => {
    if (game) saveGame(game)
  }, [game])

  useEffect(() => {
    persistComputerTurnSpeed(computerTurnSpeed)
  }, [computerTurnSpeed])

  const commitGame = (next: GameState | null, expected?: GameState) => {
    if (expected !== undefined && gameRef.current !== expected) return
    gameRef.current = next
    setGame(next)
  }

  // A state snapshot may be processed only once, even if React replays effects.
  const processedComputerStates = useRef(new WeakSet<GameState>())

  // Computer turns are scheduled asynchronously so the board and controls
  // remain responsive between domain transitions. Blocking phases resolve
  // their own actor rather than assuming game.current is always responsible.
  useEffect(() => {
    if (!game || game.phase === 'gameOver' || computerTurnPaused) return

    const actorId = getComputerActorId(game)
    if (actorId === undefined) return
    const actor = game.players.find((candidate) => candidate.id === actorId)
    if (!actor || actor.bankrupt || actor.controller !== 'computer') return

    const timeout = window.setTimeout(() => {
      // Ref identity closes the gap between a queued React update and the next
      // render. Persist before publishing the new snapshot so a reload cannot
      // lose a completed computer action.
      if (gameRef.current !== game || game.phase === 'gameOver') return
      if (processedComputerStates.current.has(game)) return
      processedComputerStates.current.add(game)
      const next = advanceComputerState(game, rollAppRandom)
      if (next === game) return
      gameRef.current = next
      saveGame(next)
      setGame(next)
    }, getComputerTurnDelayMs(computerTurnSpeed))
    return () => window.clearTimeout(timeout)
  }, [game, computerTurnPaused, computerTurnSpeed])

  // Starting or resuming a game removes the setup form; discard any scroll
  // position the browser introduced while focusing its submit button.
  useEffect(() => {
    if (game) window.scrollTo(0, 0)
  }, [Boolean(game)])

  if (!game) {
    return (
      <div className="app">
        <Header title="Monopoly" language={language} onLanguageChange={setLanguage} />
        <PwaInstallPrompt language={language} />
        <PwaUpdatePrompt game={game} language={language} />
        <main className="app__main">
          {savedGame ? (
            <section className="setup" aria-labelledby="saved-game-title">
              <h2 id="saved-game-title">{ui.savedGameFound}</h2>
              <p>{ui.savedGameQuestion}</p>
              <button type="button" onClick={() => {
                commitGame(savedGame)
                setSavedGame(null)
              }}>{ui.resumeGame}</button>
              <button type="button" onClick={() => {
                removeGameSave()
                setSavedGame(null)
                commitGame(null)
              }}>{ui.startGame}</button>
            </section>
          ) : (
            <>
              {saveMessage && <p role="status" className="setup__message">{saveMessage}</p>}
              <Setup language={language} initialNames={setup.names} initialCount={setup.count} initialEditionId={setup.editionId} initialControllers={setup.controllers} initialDifficulties={setup.difficulties} onStart={(names, controllers, difficulties, editionId) => {
                setSetup({ names, controllers, difficulties, count: names.length, editionId })
                commitGame(createAppGame(names, editionId, controllers, difficulties))
              }} />
            </>
          )}
        </main>
      </div>
    )
  }

  const player = game.players[game.current]
  const edition = getEdition(game.editionId)
  const space = edition.spaces[player.position]?.space ?? edition.spaces[0].space
  const update = (fn: (g: GameState) => GameState) => {
    const current = gameRef.current
    if (!current) return
    const next = fn(current)
    if (next !== current) commitGame(next, current)
  }

  return (
    <div className="app">
      <Header title="Monopoly" language={language} onLanguageChange={setLanguage} />
      <PwaInstallPrompt language={language} />
      <PwaUpdatePrompt game={game} language={language} />
      <main className="app__main">
        <PwaWakeLockControl language={language} />
        {(() => {
          const actorId = getComputerActorId(game)
          const actor = game.players.find((candidate) => candidate.id === actorId)
          if (!actor || actor.controller !== 'computer') return null
          return (
            <section className="computer-turn-controls" aria-label="Computer turn controls">
              <p className="computer-turn-controls__status" role="status">
                <strong>{actor.name}</strong> — {computerTurnPaused ? 'Computer paused' : 'Computer thinking…'}
              </p>
              <button type="button" onClick={() => setComputerTurnPaused((paused) => !paused)}>
                {computerTurnPaused ? 'Resume' : 'Pause'}
              </button>
              <button type="button" onClick={() => {
                const snapshot = game
                const next = advanceComputerUntilHumanTurn(snapshot, rollAppRandom, 10_000, saveGame)
                setComputerTurnPaused(false)
                if (next !== snapshot) commitGame(next, snapshot)
              }}>
                Skip to my turn
              </button>
              <label>
                Computer speed
                <select
                  value={computerTurnSpeed}
                  onChange={(event) => setComputerTurnSpeed(event.target.value as ComputerTurnSpeed)}
                >
                  <option value="slow">Slow</option>
                  <option value="normal">Normal</option>
                  <option value="fast">Fast</option>
                  <option value="instant">Instant</option>
                </select>
              </label>
            </section>
          )
        })()}
                <div className="game-layout">
          <Board game={game} language={language} />
          <div className="game-layout__panel">
            <GamePanel
              game={game}
              language={language}
              spaceName={space.name}
              isBankAuction={game.bankAuctionQueue !== null}
              onNewGame={() => {
                removeGameSave()
                commitGame(null)
              }}
              onRestart={() => {
                removeGameSave()
                setSetup({ names: [], controllers: [], difficulties: [], count: 2, editionId: 'usa' })
                commitGame(null)
              }}
              canBuy={canBuy(game)}
              canPayBail={canPayBail(game)}
              canPayDebt={canPayDebt(game)}
              canUseJailCard={canUseJailCard(game)}
              onRoll={() => update((g) => rollAndMove(g, rollAppDice()))}
              onPayBail={() => update(payBail)}
              onPayDebt={() => update(payDebt)}
              onDeclareBankruptcy={() => update(declareBankruptcy)}
              onUseJailCard={() => update(useJailCard)}
              onRollForDoubles={() => update((g) => rollForDoubles(g, rollAppDice()))}
              onBuy={() => update(buy)}
              onPass={() => update(pass)}
              onAuctionBid={(playerId, amount) => update((g) => placeAuctionBid(g, playerId, amount))}
              onAuctionDropOut={(playerId) => update((g) => dropOutOfAuction(g, playerId))}
              onEndTurn={() => update(endTurn)}
              onMortgage={(index) => update((g) => mortgageProperty(g, index))}
              onUnmortgage={(index) => update((g) => unmortgageProperty(g, index))}
              onBuildHouse={(index) => update((g) => buildHouse(g, index))}
              onBuildHotel={(index) => update((g) => buildHotel(g, index))}
              onSellBuilding={(index) => update((g) => sellBuilding(g, index))}
              onProposeTrade={(recipientId, offer, request) => update((g) => proposeTrade(g, g.phase === 'debt' ? g.debt!.debtorId : g.players[g.current].id, recipientId, offer, request))}
              onAcceptTrade={() => update((g) => acceptTrade(g, g.trade?.recipientId ?? -1))}
              onRejectTrade={() => update((g) => rejectTrade(g, g.trade?.recipientId ?? -1))}
            />
          </div>
        </div>
      </main>
    </div>
  )
}
