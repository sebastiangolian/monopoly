import { SPACES } from '../board/spaces'
import { JAIL_BAIL, MAX_JAIL_ATTEMPTS, jailAttemptsLeft, ownedBy } from '../game/rules'
import type { GameState } from '../game/state'

type GamePanelProps = {
  game: GameState
  spaceName: string
  canBuy: boolean
  canPayBail: boolean
  canPayDebt: boolean
  canUseJailCard: boolean
  onRoll: () => void
  onPayBail: () => void
  onPayDebt: () => void
  onUseJailCard: () => void
  onRollForDoubles: () => void
  onBuy: () => void
  onPass: () => void
  onEndTurn: () => void
}

export default function GamePanel({
  game,
  spaceName,
  canBuy,
  canPayBail,
  canPayDebt,
  canUseJailCard,
  onRoll,
  onPayBail,
  onPayDebt,
  onUseJailCard,
  onRollForDoubles,
  onBuy,
  onPass,
  onEndTurn,
}: GamePanelProps) {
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
      {game.lastCard && (
        <div className={`card-draw card-draw--${game.lastCard.deck}`} role="status">
          <strong className="card-draw__deck">
            {game.lastCard.deck === 'chance' ? 'Chance' : 'Community Chest'}
          </strong>
          <p className="card-draw__text">{game.lastCard.text}</p>
          <p className="card-draw__outcome">{game.lastCard.outcome}</p>
        </div>
      )}
      {game.phase === 'jail' && (
        <p className="panel__jail" role="status">
          🔒 In Jail — bail ${JAIL_BAIL}; {jailAttemptsLeft(game.players[game.current])} of {MAX_JAIL_ATTEMPTS} doubles
          attempts remaining. Failing the last attempt costs ${JAIL_BAIL} and you move by that roll.
        </p>
      )}
      {game.phase === 'debt' && game.debt && (
        <p className="panel__debt" role="alert">
          {game.players.find((p) => p.id === game.debt?.debtorId)?.name} owes ${game.debt.amount} to {game.debt.creditorId === null ? 'the bank' : game.players.find((p) => p.id === game.debt?.creditorId)?.name}. Play is paused until this debt is resolved.
        </p>
      )}
      <div className="panel__actions">
        {game.phase === 'debt' && game.debt && (
          <button onClick={onPayDebt} disabled={!canPayDebt} title={canPayDebt ? undefined : 'The debtor needs more cash'}>
            Pay debt (${game.debt.amount})
          </button>
        )}
        {game.phase === 'jail' && (
          <>
            <button onClick={onPayBail} disabled={!canPayBail} title={canPayBail ? undefined : 'Not enough cash'}>
              Pay ${JAIL_BAIL} bail
            </button>
            {canUseJailCard && <button onClick={onUseJailCard}>Use Get Out of Jail Free card</button>}
            <button onClick={onRollForDoubles}>Roll for doubles</button>
          </>
        )}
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
          const owed = game.debt?.debtorId === p.id ? game.debt.amount : 0
          return (
            <li key={p.id} className={p.id === game.current ? 'is-current' : undefined}>
              <span className="token" style={{ background: p.color }} aria-hidden="true" />{' '}
              <strong>{p.name}</strong> — ${p.cash}
              {p.inJail && (
                <span className="panel__jail">
                  {' '}🔒 In Jail ({jailAttemptsLeft(p)} attempts left)
                </span>
              )}
              {p.jailFreeCards.length > 0 && (
                <span title="Get Out of Jail Free"> 🎟️ ×{p.jailFreeCards.length}</span>
              )}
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
