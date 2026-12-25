import { useEffect, useState } from 'react'
import { getEdition } from '../editions'
import { OTHER_GAMES_STORAGE_KEY, readOtherGames, removeOtherGame } from '../game/other-games'
import type { GameState } from '../game/state'
import { otherGamesTexts } from '../i18n/otherGames'
import type { Language } from '../i18n/types'
import { interpolate } from '../i18n/ui'
import { useSteadyTap } from './useSteadyTap'

/** The button that takes over the focus from a deleted game: of the game beside it, else the one before the list. */
function nearestButton(item: HTMLElement): HTMLElement | undefined {
  const beside = (item.nextElementSibling ?? item.previousElementSibling)?.querySelector('button')
  return beside ?? [...document.querySelectorAll<HTMLElement>('button:enabled')]
    .filter((button) => button.compareDocumentPosition(item) & Node.DOCUMENT_POSITION_FOLLOWING && button.getClientRects().length > 0).at(-1)
}

/** The unfinished games that wait on this device, without the one already shown as the saved game. */
export default function OtherGames({ language, shown, onPlay }: { language: Language; shown?: GameState | null; onPlay: (game: GameState) => void }) {
  const [games, setGames] = useState(readOtherGames)
  const [removing, setRemoving] = useState<number | null>(null)
  const steadyTap = useSteadyTap()
  // Another window may play, add or delete a game while this list is on the screen.
  useEffect(() => {
    const refresh = (event?: StorageEvent) => {
      if (!event || event.key === null || event.key === OTHER_GAMES_STORAGE_KEY) setGames(readOtherGames())
    }
    refresh()
    window.addEventListener('storage', refresh)
    return () => window.removeEventListener('storage', refresh)
  }, [shown])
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
          const when = date.format(id)
          const remove = removing === id ? t.confirmRemove : t.remove
          return (
            <li key={id}>
              <p className="other-games__players">{players}</p>
              <p className="other-games__when"><time dateTime={new Date(id).toISOString()}>{when}</time> · {getEdition(game.editionId).name} · {interpolate(t.round, { round: game.round ?? 1 })}</p>
              <button type="button" aria-label={interpolate(t.of, { action: t.play, players, when })} onClick={() => {
                // Only a game that still waits: elsewhere it may have been played on or deleted.
                const waiting = readOtherGames()
                const wanted = waiting.find((other) => other.id === id)
                if (wanted) onPlay(wanted.game)
                else setGames(waiting)
              }}>{t.play}</button>
              <button type="button" className="other-games__remove" aria-label={interpolate(t.of, { action: remove, players, when })} onClick={(event) => {
                // The question takes the place of the button, so a double tap must not answer it.
                if (!steadyTap(`${removing === id ? 'remove' : 'ask'} ${id}`)) return
                if (removing !== id) { setRemoving(id); return }
                nearestButton(event.currentTarget.closest('li')!)?.focus()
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
