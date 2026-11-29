import { useState } from 'react'
import { SPACES } from './board/spaces'
import Board from './components/Board'
import GamePanel from './components/GamePanel'
import Header from './components/Header'
import { buy, canBuy, createGame, endTurn, pass, rollAndMove } from './game/rules'

const die = () => 1 + Math.floor(Math.random() * 6)

export default function App() {
  const [game, setGame] = useState(() => createGame(['Player 1', 'Player 2']))
  const player = game.players[game.current]
  const space = SPACES[player.position]

  return (
    <div className="app">
      <Header title="Monopoly" />
      <main className="app__main">
        <Board>
          <GamePanel
            game={game}
            spaceName={space.name}
            canBuy={canBuy(game)}
            onRoll={() => setGame((g) => rollAndMove(g, [die(), die()]))}
            onBuy={() => setGame(buy)}
            onPass={() => setGame(pass)}
            onEndTurn={() => setGame(endTurn)}
          />
        </Board>
      </main>
    </div>
  )
}
