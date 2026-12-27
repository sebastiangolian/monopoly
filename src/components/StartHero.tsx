import { PLAYER_COLORS } from '../game/rules'
import Dice from './Dice'
import { Piece } from './TokenFigure'

/** Phones: the four playing pieces around a pair of dice, above the new game form. Only a picture. */
export default function StartHero() {
  const piece = (index: number) => (
    <Piece className="start-hero__piece" seat={index} color={PLAYER_COLORS[index]} />
  )
  return (
    <div className="start-hero" aria-hidden="true">
      {piece(0)}
      {piece(1)}
      <Dice dice={[6, 5]} label="" />
      {piece(2)}
      {piece(3)}
    </div>
  )
}
