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
      <p className="panel__message" aria-live="polite">{game.message}</p>
      <div className="panel__actions">
        {game.phase === 'roll' && <button onClick={onRoll}>Roll dice</button>}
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
              <strong>{p.name}</strong> — ${p.cash}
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
