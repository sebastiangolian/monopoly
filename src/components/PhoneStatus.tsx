import type { GameState } from '../game/state'
import type { Language } from '../i18n/types'
import { getDictionary } from '../i18n/index'
import { getUi, interpolate } from '../i18n/ui'
import CashList from './CashList'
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
 * The board centre on phones: whose turn it is, where they stand, the dice, everyone's cash and
 * the latest event. The actions themselves are in the action bar below the board.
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
      <CashList game={game} language={language} />
      {latestEvent && <p className="phone-status__event">{describeGameEvent(latestEvent, game, language)}</p>}
    </div>
  )
}
