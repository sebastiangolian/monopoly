import { SPACES } from '../board/spaces'
import { ownedBy } from '../game/rules'
import type { GameState } from '../game/state'

type GamePanelProps = {
  game: GameState
  spaceName: string
  canBuy: boolean
  onRoll: () => void
  onBuy: () => void
  onPass: () => void
  onEndTurn: () => void
}

export default function GamePanel({ game, spaceName, canBuy, onRoll, onBuy, onPass, onEndTurn }: GamePanelProps) {
  const space = SPACES[game.players[game.current].position]
  const price = 'price' in space ? space.price : 0

  return (
    <div className="panel">
      <p className="panel__turn">
        <span className="token" style={{ background: game.players[game.current].color }} aria-hidden="true" />{' '}
        <strong>{game.players[game.current].name}</strong>'s turn
        {game.dice && (
          <span className="panel__dice" aria-label={`Dice: ${game.dice[0]} and ${game.dice[1]}`}>
            {' '}🎲 {game.dice[0]} + {game.dice[1]} = {game.dice[0] + game.dice[1]}
            {game.dice[0] === game.dice[1] && ' (doubles)'}
          </span>
        )}
      </p>
      <p className="panel__message" aria-live="polite">{game.message}</p>
      <div className="panel__actions">
        {game.phase === 'roll' && (
          <button onClick={onRoll}>{game.doublesCount > 0 ? 'Roll again' : 'Roll dice'}</button>
        )}
        {game.phase === 'decision' && (
          <>
            <button onClick={onBuy} disabled={!canBuy} title={canBuy ? undefined : 'Not enough cash'}>
              Buy {spaceName} (${price})
            </button>
            <button onClick={onPass}>Pass</button>
          </>
        )}
        {game.phase === 'endTurn' && <button onClick={onEndTurn}>End turn</button>}
      </div>
      <ul className="panel__players">
        {game.players.map((p) => {
          const owned = ownedBy(game.owners, p.id)
          const owed = game.debts.filter((d) => d.debtorId === p.id).reduce((n, d) => n + d.amount, 0)
          return (
            <li key={p.id} className={p.id === game.current ? 'is-current' : undefined}>
              <span className="token" style={{ background: p.color }} aria-hidden="true" />{' '}
              <strong>{p.name}</strong> — ${p.cash}
              {p.inJail && <span className="panel__jail"> 🔒 In Jail</span>}
              {owed > 0 && <span className="panel__debt"> (owes ${owed})</span>}
              <div className="panel__owned">
                {owned.length === 0 ? 'No properties' : owned.map((i) => SPACES[i].name).join(', ')}
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
