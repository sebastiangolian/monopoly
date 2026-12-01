import { useEffect, useState } from 'react'
import { SPACES } from './board/spaces'
import Board from './components/Board'
import GamePanel from './components/GamePanel'
import Header from './components/Header'
import Setup from './components/Setup'
import {
  buy,
  canBuy,
  canPayBail,
  canPayDebt,
  canUseJailCard,
  createGame,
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
import { removeGameSave, saveGame } from './game/persistence'
import type { GameState } from './game/state'

const die = () => 1 + Math.floor(Math.random() * 6)

export default function App() {
  const [game, setGame] = useState<GameState | null>(null)
  const [setup, setSetup] = useState({ names: [] as string[], count: 2 })

  useEffect(() => {
    if (game) saveGame(game)
  }, [game])

  if (!game) {
    return (
      <div className="app">
        <Header title="Monopoly" />
        <main className="app__main">
          <Setup initialNames={setup.names} initialCount={setup.count} onStart={(names) => {
            setSetup({ names, count: names.length })
            setGame(createGame(names))
          }} />
        </main>
      </div>
    )
  }

  const player = game.players[game.current]
  const space = SPACES[player.position] ?? SPACES[0]
  const update = (fn: (g: GameState) => GameState) => setGame((g) => (g ? fn(g) : g))

  return (
    <div className="app">
      <Header title="Monopoly" />
      <main className="app__main">
        <Board game={game}>
          <GamePanel
            game={game}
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
            onRoll={() => update((g) => rollAndMove(g, [die(), die()]))}
            onPayBail={() => update(payBail)}
            onPayDebt={() => update(payDebt)}
            onDeclareBankruptcy={() => update(declareBankruptcy)}
            onUseJailCard={() => update(useJailCard)}
            onRollForDoubles={() => update((g) => rollForDoubles(g, [die(), die()]))}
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
