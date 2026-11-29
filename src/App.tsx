import { useState } from 'react'
import { SPACES } from './board/spaces'
import Board from './components/Board'
import GamePanel from './components/GamePanel'
import Header from './components/Header'
import Setup from './components/Setup'
import { shuffled } from './game/cards'
import {
  buy,
  canBuy,
  canPayBail,
  canUseJailCard,
  createGame,
  endTurn,
  pass,
  payBail,
  rollAndMove,
  rollForDoubles,
  useJailCard,
} from './game/rules'
import type { GameState } from './game/state'

const die = () => 1 + Math.floor(Math.random() * 6)

export default function App() {
  const [game, setGame] = useState<GameState | null>(null)

  if (!game) {
    return (
      <div className="app">
        <Header title="Monopoly" />
        <main className="app__main">
          <Setup onStart={(names) => setGame(createGame(names, { shuffle: (items) => shuffled(items) }))} />
        </main>
      </div>
    )
  }

  const player = game.players[game.current]
  const space = SPACES[player.position]
  const update = (fn: (g: GameState) => GameState) => setGame((g) => (g ? fn(g) : g))

  return (
    <div className="app">
      <Header title="Monopoly" />
      <main className="app__main">
        <Board players={game.players} activePlayerId={player.id}>
          <GamePanel
            game={game}
            spaceName={space.name}
            canBuy={canBuy(game)}
            canPayBail={canPayBail(game)}
            canUseJailCard={canUseJailCard(game)}
            onRoll={() => update((g) => rollAndMove(g, [die(), die()]))}
            onPayBail={() => update(payBail)}
            onUseJailCard={() => update(useJailCard)}
            onRollForDoubles={() => update((g) => rollForDoubles(g, [die(), die()]))}
            onBuy={() => update(buy)}
            onPass={() => update(pass)}
            onEndTurn={() => update(endTurn)}
          />
        </Board>
      </main>
    </div>
  )
}
