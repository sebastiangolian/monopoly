import type { GameState } from '../game/state'
import type { Language } from '../i18n/types'
import { getDictionary } from '../i18n/index'
import { getUi, interpolate } from '../i18n/ui'
import Dice from './Dice'
import { getDiceRoll, type DiceRoll } from './diceRoll'
import { describeGameEvent } from './GameLog'

type PhoneStatusProps = {
  game: GameState
  language: Language
  spaceName: string
  /** The roll to show; the app passes the live roll while a token is still moving. */
  diceRoll?: DiceRoll
}

/**
 * The board centre on phones: whose turn it is, where they stand, the dice and the latest event.
 * Everyone's cash is in the cards above the board and the actions are in the bar below it.
 */
export default function PhoneStatus({ game, language, spaceName, diceRoll = getDiceRoll(game) }: PhoneStatusProps) {
  const ui = getUi(language)
  const dictionary = getDictionary(language)
  const player = game.players[game.current]
  const { dice, rollId } = diceRoll
  // A proposed trade stays private until its recipient opens it.
  const latestEvent = (game.events ?? [])
    .filter((event) => !(game.phase === 'trade' && event.type === 'trade' && event.action === 'proposed'))
    .at(-1)

  return (
    <div className="phone-status">
      <div className="phone-status__head">
        <p className="phone-status__turn">
          <span className="phone-status__token" style={{ background: player.color }} aria-hidden="true" />
          <strong>{player.name}</strong>
        </p>
        <p className="phone-status__space">{spaceName}</p>
        <Dice
          className="phone-status__dice"
          dice={dice}
          rollId={rollId}
          label={dice
            ? interpolate(dictionary.accessibility.dice, {
              first: dice[0],
              second: dice[1],
              total: dice[0] + dice[1],
              suffix: dice[0] === dice[1] ? ui.panel.doublesSuffix : '',
            })
            : ui.panel.diceNotRolled}
        />
      </div>
      {game.roundLimit && game.phase !== 'gameOver' && (
        <p className="phone-status__round">{interpolate(ui.roundOf, { round: Math.min(game.round ?? 1, game.roundLimit), limit: game.roundLimit })}</p>
      )}
      {latestEvent && <p className="phone-status__event">{describeGameEvent(latestEvent, game, language)}</p>}
    </div>
  )
}
