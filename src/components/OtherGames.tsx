import { useState } from 'react'
import { getEdition } from '../editions'
import { readOtherGames, removeOtherGame } from '../game/other-games'
import type { GameState } from '../game/state'
import { otherGamesTexts } from '../i18n/otherGames'
import type { Language } from '../i18n/types'
import { interpolate } from '../i18n/ui'
import { useSteadyTap } from './useSteadyTap'

/** The unfinished games that wait on this device, without the one already shown as the saved game. */
export default function OtherGames({ language, shown, onPlay }: { language: Language; shown?: GameState | null; onPlay: (game: GameState) => void }) {
  const [games, setGames] = useState(readOtherGames)
  const [removing, setRemoving] = useState<number | null>(null)
  const steadyTap = useSteadyTap()
  const t = otherGamesTexts[language]
  const date = new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short' })
  const listed = games.filter(({ game }) => !shown || JSON.stringify(game) !== JSON.stringify(shown))
  if (listed.length === 0) return null
  return (
    <section className="other-games" aria-labelledby="other-games-title">
      <h3 id="other-games-title">{t.title}</h3>
      <ul>
        {listed.map(({ id, game }) => {
          const players = game.players.map(({ name }) => name).join(', ')
          const remove = removing === id ? t.confirmRemove : t.remove
          return (
            <li key={id}>
              <p className="other-games__players">{players}</p>
              <p className="other-games__when"><time dateTime={new Date(id).toISOString()}>{date.format(id)}</time> · {getEdition(game.editionId).name} · {interpolate(t.round, { round: game.round ?? 1 })}</p>
              <button type="button" aria-label={interpolate(t.of, { action: t.play, players })} onClick={() => onPlay(game)}>{t.play}</button>
              <button type="button" className="other-games__remove" aria-label={interpolate(t.of, { action: remove, players })} onClick={() => {
                // The question takes the place of the button, so a double tap must not answer it.
                if (!steadyTap(`${removing === id ? 'remove' : 'ask'} ${id}`)) return
                if (removing !== id) { setRemoving(id); return }
                removeOtherGame(id)
                setRemoving(null)
                setGames(readOtherGames())
              }}>{remove}</button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
