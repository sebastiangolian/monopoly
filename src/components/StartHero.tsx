import type { CSSProperties } from 'react'
import { PLAYER_COLORS } from '../game/rules'
import Dice from './Dice'
import TokenFigure from './TokenFigure'

/** Phones: the four playing pieces around a pair of dice, above the new game form. Only a picture. */
export default function StartHero() {
  const piece = (index: number) => (
    <span className="start-hero__piece" data-player-number={index + 1} style={{ '--player-color': PLAYER_COLORS[index] } as CSSProperties}>
      <TokenFigure index={index} />
    </span>
  )
  return (
    <div className="start-hero" aria-hidden="true">
      {piece(0)}
      {piece(1)}
      <Dice dice={[6, 5]} label="" solid />
      {piece(2)}
      {piece(3)}
    </div>
  )
}
