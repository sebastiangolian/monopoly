import { useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { getEdition } from '../editions'
import { formatCurrency } from '../editions/format'
import { clearFinishedGames, countRecords, readFinishedGames, type FinishedGame } from '../game/finished-games'
import { PLAYER_COLORS } from '../game/rules'
import type { GameState } from '../game/state'
import { getDictionary } from '../i18n'
import { finishedGamesTexts } from '../i18n/finishedGames'
import type { KeepProblem } from '../i18n/otherGames'
import type { Language } from '../i18n/types'
import { getUi, interpolate } from '../i18n/ui'
import { HighlightList } from './GameHighlights'
import KeepAlert from './KeepAlert'
import { WorthChart } from './NetWorthChart'
import OpenGameFile from './OpenGameFile'
import OtherGames from './OtherGames'
import TokenFigure from './TokenFigure'
import { useSteadyTap } from './useSteadyTap'

const seats = ({ players }: FinishedGame) => [...players].sort((a, b) => a.seat - b.seat)

/** A button on the new game screen for the games other than the new one: from a file, those not finished yet and those finished on this device. */
export default function FinishedGames({ language, savedGame = null, keepProblem = null, onOpenGame }: { language: Language; savedGame?: GameState | null; keepProblem?: KeepProblem | null; onOpenGame?: (game: GameState) => void }) {
  const [games, setGames] = useState(readFinishedGames)
  const [open, setOpen] = useState(false)
  const [confirming, setConfirming] = useState(false)
  // The games whose chart is open: thirty charts at once would only cost time.
  const [stories, setStories] = useState<readonly string[]>([])
  const button = useRef<HTMLButtonElement>(null)
  const steadyTap = useSteadyTap()
  if (games.length === 0 && !onOpenGame) return null
  const t = finishedGamesTexts[language]
  const ui = getUi(language)
  const date = new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short' })
  const problem = <KeepAlert language={language} problem={keepProblem} className="finished-games__none" />
  const list = games.length === 0 ? <p className="finished-games__none">{t.none}</p> : (
    <>
      <section className="finished-games__wins" aria-labelledby="finished-games-wins">
        <h3 id="finished-games-wins">{t.wins}</h3>
        <ul>{countRecords(games).map(({ name, wins, games: played }) => <li key={name}><span>{name}</span> <strong>{interpolate(t.record, { wins, games: played })}</strong></li>)}</ul>
      </section>
      <h3 className="finished-games__heading">{t.finished}</h3>
      <ol className="finished-games__list">
        {games.map((game) => {
          const edition = getEdition(game.editionId)
          return (
            <li key={game.key}>
              <p className="finished-games__when"><time dateTime={new Date(game.finishedAt).toISOString()}>{date.format(game.finishedAt)}</time> · {edition.name} · {interpolate(t.round, { count: game.rounds })}</p>
              <ol>
                {game.players.map((player, place) => (
                  <li key={player.seat} className={place === 0 ? 'is-winner' : undefined} style={{ '--player-color': PLAYER_COLORS[player.seat] } as CSSProperties}>
                    <span className="setup__player-token" data-player-number={player.seat + 1} aria-hidden="true"><TokenFigure figure={player.piece ?? player.seat} /></span>
                    <span className="finished-games__name">{player.name}</span>
                    <span className="finished-games__worth">{player.bankrupt ? ui.panel.bankrupt.replace(/[()]/g, '') : formatCurrency(player.netWorth, edition, language)}</span>
                  </li>
                ))}
              </ol>
              {(game.worth || game.highlights) && (
                <details className="finished-games__story" onToggle={(event) => {
                  const shown = event.currentTarget.open
                  setStories((keys) => shown ? [...keys, game.key] : keys.filter((key) => key !== game.key))
                }}>
                  <summary>{t.story}<span className="sr-only">: {date.format(game.finishedAt)}</span></summary>
                  {stories.includes(game.key) && (
                    <>
                      {game.highlights && <HighlightList highlights={game.highlights} names={seats(game).map(({ name }) => name)} editionId={game.editionId} language={language} />}
                      {game.worth && <WorthChart heading="h4" points={game.worth} players={seats(game).map(({ name, seat, piece }) => ({ name, color: PLAYER_COLORS[seat], piece: piece ?? seat }))} editionId={game.editionId} language={language} />}
                    </>
                  )}
                </details>
              )}
            </li>
          )
        })}
      </ol>
      <button type="button" className="finished-games__clear" onClick={(event) => {
        // The question takes the place of the button, so a double tap must not answer it.
        if (!steadyTap(confirming ? 'clear' : 'ask')) return
        if (!confirming) { setConfirming(true); return }
        clearFinishedGames()
        event.currentTarget.closest('dialog')?.close()
      }}>{confirming ? t.confirmClear : t.clear}</button>
    </>
  )
  return (
    <>
      <button ref={button} type="button" className="finished-games__open" aria-haspopup="dialog" onClick={() => setOpen(true)}>{games.length > 0 ? interpolate(t.open, { count: games.length }) : t.title}</button>
      {open && createPortal(
        <dialog ref={(dialog) => { if (dialog && !dialog.open) dialog.showModal() }} className="how-to-play finished-games" aria-labelledby="finished-games-title"
          onClose={() => { setOpen(false); setStories([]); setConfirming(false); setGames(readFinishedGames()); button.current?.focus() }}
          onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close() }}>
          <header className="how-to-play__header">
            <h2 id="finished-games-title">{t.title}</h2>
            <button type="button" onClick={(event) => event.currentTarget.closest('dialog')?.close()}>{getDictionary(language).common.close}</button>
          </header>
          {onOpenGame ? <OpenGameFile language={language} replaces={keepProblem?.result === 'no-room'} onOpen={onOpenGame} problem={problem}>
            <OtherGames language={language} shown={savedGame} onPlay={onOpenGame} />
            {problem}
            {list}
          </OpenGameFile> : list}
        </dialog>,
        document.body,
      )}
    </>
  )
}
