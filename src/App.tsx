import { useEffect, useRef, useState } from 'react'
import { getEdition } from './editions'
import { advanceComputerTurn, COMPUTER_TURN_DELAYS, getComputerTurnActor } from './game/ai/turn-experience'
import { persistComputerTurnPreferences, readComputerTurnPreferences } from './game/ai/turn-preferences'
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

export default function App() {
  const [language, setLanguage] = useState<Language>(getInitialLanguage)
  const [computerTurnPreferences, setComputerTurnPreferences] = useState(readComputerTurnPreferences)
  const ui = getUi(language)
  const [startupSave] = useState(() => readGameSave())
  const [game, setGame] = useState<GameState | null>(null)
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
    persistComputerTurnPreferences(computerTurnPreferences)
  }, [computerTurnPreferences])

  // A state snapshot may be processed only once, even if React replays effects.
  const processedComputerStates = useRef(new WeakSet<GameState>())

  // Presentation settings control when the existing AI driver is invoked.
  useEffect(() => {
    if (!game || computerTurnPreferences.paused) return

    const actor = getComputerTurnActor(game)
    if (!actor) return

    const timeout = window.setTimeout(() => {
      if (processedComputerStates.current.has(game)) return
      processedComputerStates.current.add(game)

      const next = advanceComputerTurn(game, rollAppRandom)
      setGame((current) => current === game && current.phase !== 'gameOver' && next !== game
        ? next
        : current)
    }, COMPUTER_TURN_DELAYS[computerTurnPreferences.speed])
    return () => window.clearTimeout(timeout)
  }, [game, computerTurnPreferences.paused, computerTurnPreferences.speed])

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
                setGame(savedGame)
                setSavedGame(null)
              }}>{ui.resumeGame}</button>
              <button type="button" onClick={() => {
                removeGameSave()
                setSavedGame(null)
              }}>{ui.startGame}</button>
            </section>
          ) : (
            <>
              {saveMessage && <p role="status" className="setup__message">{saveMessage}</p>}
              <Setup language={language} initialNames={setup.names} initialCount={setup.count} initialEditionId={setup.editionId} initialControllers={setup.controllers} initialDifficulties={setup.difficulties} onStart={(names, controllers, difficulties, editionId) => {
                setSetup({ names, controllers, difficulties, count: names.length, editionId })
                setGame(createAppGame(names, editionId, controllers, difficulties))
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
  const update = (fn: (g: GameState) => GameState) => setGame((g) => (g ? fn(g) : g))

  return (
    <div className="app">
      <Header title="Monopoly" language={language} onLanguageChange={setLanguage} />
      <PwaInstallPrompt language={language} />
      <PwaUpdatePrompt game={game} language={language} />
      <main className="app__main">
        <PwaWakeLockControl language={language} />
        <div className="game-layout">
          <Board game={game} language={language} />
          <div className="game-layout__panel">
            <GamePanel
              game={game}
              language={language}
              computerTurnSpeed={computerTurnPreferences.speed}
              computerTurnsPaused={computerTurnPreferences.paused}
              onComputerTurnSpeedChange={(speed) => setComputerTurnPreferences((current) => ({ ...current, speed }))}
              onToggleComputerTurnsPaused={() => setComputerTurnPreferences((current) => ({ ...current, paused: !current.paused }))}
              spaceName={space.name}
              isBankAuction={game.bankAuctionQueue !== null}
              onNewGame={() => {
                removeGameSave()
                setGame(null)
              }}
              onRestart={() => {
                removeGameSave()
                setSetup({ names: [], controllers: [], difficulties: [], count: 2, editionId: 'usa' })
                setGame(null)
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
