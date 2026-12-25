import type { CSSProperties } from 'react'
import { getEdition } from '../editions'
import type { GameState } from '../game/state'
import type { Language } from '../i18n/types'
import { getUi } from '../i18n/ui'
import { getNarrowSpaceName } from './phoneSpaceLabel'
import TokenFigure from './TokenFigure'

/** Who already owns the spaces that belong together with this one: the way to a monopoly at a glance. */
export default function GroupProgress({ game, index, language }: { game: GameState; index: number; language: Language }) {
  const ui = getUi(language)
  const spaces = getEdition(game.editionId).spaces.map((entry) => entry.space)
  const space = spaces[index]
  const together = spaces.flatMap((candidate, position) => (
    candidate.type === space.type && (space.type !== 'property' || (candidate.type === 'property' && candidate.group === space.group)) ? [position] : []
  ))
  return (
    <ul className={`group-progress${space.type === 'property' ? ` space--group-${space.group}` : ''}`} aria-label={ui.panel.sameGroup}>
      {together.map((position) => {
        const ownerIndex = game.players.findIndex((player) => player.id === game.owners[position])
        const owner = game.players[ownerIndex]
        const name = getNarrowSpaceName(spaces[position].name)
        return (
          <li key={position} className={position === index ? 'is-this' : undefined}>
            <span className="group-progress__mark" style={owner ? { background: owner.color } : undefined} data-player-number={owner ? ownerIndex + 1 : undefined} aria-hidden="true">
              {owner && <TokenFigure index={ownerIndex} />}
            </span>
            <span className="group-progress__name"><span style={{ '--name-width': name.width } as CSSProperties}>{name.text}</span><span className="sr-only">: {owner ? owner.name : ui.noOwner}</span></span>
          </li>
        )
      })}
    </ul>
  )
}
