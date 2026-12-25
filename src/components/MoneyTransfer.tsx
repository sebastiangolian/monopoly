import type { CSSProperties } from 'react'
import type { GameState } from '../game/state'
import type { MoneyMove } from './moneyMove'
import TokenFigure from './TokenFigure'

/** Who pays whom, as pictures; the notification's text says the same in words. */
export default function MoneyTransfer({ game, move, amount }: { game: GameState; move: MoneyMove; amount: string }) {
  return (
    <span className="money-transfer" aria-hidden="true">
      <Party game={game} id={move.from} />
      <span className="money-transfer__amount" style={{ '--length': amount.length } as CSSProperties}>{amount}</span>
      <Party game={game} id={move.to} />
    </span>
  )
}

function Party({ game, id }: { game: GameState; id: number | null }) {
  const index = game.players.findIndex((player) => player.id === id)
  if (index < 0) {
    return (
      <span className="money-transfer__party money-transfer__party--bank">
        <svg viewBox="0 0 24 24" fill="currentColor" focusable="false"><path d="M12 3 2.500 8v2h19V8zM4.500 11.500h2.600V17H4.500zm6.200 0h2.600V17h-2.600zm6.200 0h2.600V17h-2.600zM3 18.500h18V21H3z" /></svg>
      </span>
    )
  }
  return (
    <span className="money-transfer__party" style={{ background: game.players[index].color }} data-player-number={index + 1}>
      <TokenFigure index={index} />
    </span>
  )
}
