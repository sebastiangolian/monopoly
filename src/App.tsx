import { useEffect, useState } from 'react'
import { SPACES } from './board/spaces'
import Board from './components/Board'
import GamePanel from './components/GamePanel'
import Header from './components/Header'
import PwaUpdatePrompt from './components/PwaUpdatePrompt'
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
import type { GameState } from './game/state'
import { createAppGame, rollAppDice } from './game/e2eControls'
import type { Language } from './i18n/types'
import { getInitialLanguage, persistLanguagePreference } from './i18n/preferences'

export default function App() {
  const [language, setLanguage] = useState<Language>(getInitialLanguage)
  const [startupSave] = useState(() => readGameSave())
  const [game, setGame] = useState<GameState | null>(null)
  const [savedGame, setSavedGame] = useState<GameState | null>(() =>
    startupSave.status === 'loaded' ? startupSave.game : null,
  )
  const [saveMessage] = useState(() => {
    switch (startupSave.status) {
      case 'invalid':
        return 'The saved game is damaged. Start a new game to continue.'
      case 'unsupported-version':
        return 'This saved game was created by an incompatible version. Start a new game to continue.'
      case 'unavailable':
        return 'Saved games are unavailable in this browser. You can still start a new game.'
      default:
        return ''
    }
  })
  const [setup, setSetup] = useState({ names: [] as string[], count: 2 })

  useEffect(() => {
    document.documentElement.lang = language
    persistLanguagePreference(language)
  }, [language])

  useEffect(() => {
    if (game) saveGame(game)
  }, [game])

  if (!game) {
    return (
      <div className="app">
        <Header title="Monopoly" language={language} onLanguageChange={setLanguage} />
        <PwaUpdatePrompt game={game} />
        <main className="app__main">
          {savedGame ? (
            <section className="setup" aria-labelledby="saved-game-title">
              <h2 id="saved-game-title">Saved game found</h2>
              <p>Would you like to continue your previous game or start a new one?</p>
              <button type="button" onClick={() => {
                setGame(savedGame)
                setSavedGame(null)
              }}>Resume game</button>
              <button type="button" onClick={() => {
                removeGameSave()
                setSavedGame(null)
              }}>New game</button>
            </section>
          ) : (
            <>
              {saveMessage && <p role="status" className="setup__message">{saveMessage}</p>}
              <Setup language={language} initialNames={setup.names} initialCount={setup.count} onStart={(names) => {
                setSetup({ names, count: names.length })
                setGame(createAppGame(names))
              }} />
            </>
          )}
        </main>
      </div>
    )
  }

  const player = game.players[game.current]
  const space = SPACES[player.position] ?? SPACES[0]
  const update = (fn: (g: GameState) => GameState) => setGame((g) => (g ? fn(g) : g))

  return (
    <div className="app">
      <Header title="Monopoly" language={language} onLanguageChange={setLanguage} />
      <PwaUpdatePrompt game={game} />
      <main className="app__main">
        <Board game={game} language={language}>
          <GamePanel
            game={game}
            language={language}
            spaceName={space.name}
            isBankAuction={game.bankAuctionQueue !== null}
            onNewGame={() => {
              removeGameSave()
              setGame(null)
            }}
            onRestart={() => {
              removeGameSave()
              setSetup({ names: [], count: 2 })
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
        </Board>
      </main>
    </div>
  )
}
