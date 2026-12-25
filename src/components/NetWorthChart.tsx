import { useId, useState, type CSSProperties } from 'react'
import { getEdition } from '../editions'
import { formatCurrency } from '../editions/format'
import type { GameState } from '../game/state'
import { netWorthChartTexts } from '../i18n/netWorthChart'
import type { Language } from '../i18n/types'
import { interpolate } from '../i18n/ui'
import { netWorthSeries, niceMaximum, spread } from '../game/netWorthSeries'
import TokenFigure from './TokenFigure'

const WIDTH = 320
const HEIGHT = 150

type ChartPlayer = { name: string; color: string; piece: number }

/** How the net worth of the players changed during the game. */
export default function NetWorthChart({ game, language }: { game: GameState; language: Language }) {
  const points = netWorthSeries(game)
  if (!points || points.length < 3) return null
  return <WorthChart points={points} players={game.players.map(({ name, color, piece }, seat) => ({ name, color, piece: piece ?? seat }))} editionId={game.editionId} language={language} />
}

/** One line for every seat, with a point for the start, each round and the end. The pieces name the lines, the slider shows the amounts. */
export function WorthChart({ points, players, editionId, language, heading: Heading = 'h3' }: { points: readonly (readonly number[])[]; players: readonly ChartPlayer[]; editionId: string; language: Language; heading?: 'h3' | 'h4' }) {
  const last = points.length - 1
  const headingId = useId()
  const [chosen, setChosen] = useState<number | null>(null)
  const t = netWorthChartTexts[language]
  const edition = getEdition(editionId)
  const money = (amount: number) => formatCurrency(amount, edition, language)
  const maximum = niceMaximum(points.reduce((highest, round) => Math.max(highest, ...round), 0))
  const x = (index: number) => (index / last) * WIDTH
  const y = (worth: number) => HEIGHT - (worth / maximum) * HEIGHT
  const selected = Math.min(chosen ?? last, last)
  const label = (index: number) => index === 0 ? t.start : index === last ? t.end : interpolate(t.round, { round: index })
  // A bankrupt player's line ends where the money did.
  const ends = players.map((_, seat) => {
    const broke = points.findIndex((round) => round[seat] === 0)
    return broke < 0 ? last : broke
  })
  // Those who were still in the game stand beside the end of the chart, the others where their line ends.
  const standing = players.map((_, seat) => seat).filter((seat) => ends[seat] === last)
  const heights = spread(standing.map((seat) => (y(points[last][seat]) / HEIGHT) * 100), 15, 100)
  return (
    <section className="net-worth-chart" aria-labelledby={headingId}>
      <Heading id={headingId}>{t.title}</Heading>
      <div className="net-worth-chart__plot">
        <span className="net-worth-chart__axis" aria-hidden="true">{[maximum, maximum / 2, 0].map((value) => <span key={value}>{money(value)}</span>)}</span>
        <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="none" role="img" aria-label={t.description}>
          {[0, HEIGHT / 2, HEIGHT].map((line) => <path key={line} className="net-worth-chart__grid" d={`M0 ${line}H${WIDTH}`} />)}
          <path className="net-worth-chart__cursor" d={`M${x(selected)} 0V${HEIGHT}`} />
          {players.map((player, seat) => {
            const line = points.slice(0, ends[seat] + 1).map((round, index) => `${index ? 'L' : 'M'}${x(index).toFixed(1)} ${y(round[seat]).toFixed(1)}`).join('')
            return <g key={seat}><path className="net-worth-chart__edge" d={line} /><path className="net-worth-chart__line" d={line} stroke={player.color} /></g>
          })}
        </svg>
        <span className="net-worth-chart__pieces" aria-hidden="true">
          {standing.map((seat, place) => (
            <span key={seat} className="panel__standings-token" data-player-number={seat + 1} style={{ '--player-color': players[seat].color, top: `${heights[place]}%` } as CSSProperties}><TokenFigure figure={players[seat].piece} /></span>
          ))}
        </span>
        <span className="net-worth-chart__pieces net-worth-chart__pieces--broke" aria-hidden="true">
          {players.map((player, seat) => ends[seat] < last && (
            <span key={seat} className="panel__standings-token" data-player-number={seat + 1} style={{ '--player-color': player.color, left: `${(ends[seat] / last) * 100}%` } as CSSProperties}><TokenFigure figure={players[seat].piece} /></span>
          ))}
        </span>
        <input type="range" min={0} max={last} step={1} value={selected} aria-label={t.title} aria-valuetext={`${label(selected)}: ${players.map((player, seat) => `${player.name} ${money(points[selected][seat])}`).join(', ')}`} onChange={(event) => setChosen(Number(event.target.value))} />
      </div>
      <div className="net-worth-chart__round">
        <strong>{label(selected)}</strong>
        <ul>
          {players.map((player, seat) => (
            <li key={seat}>
              <span className="panel__standings-token" data-player-number={seat + 1} style={{ '--player-color': player.color } as CSSProperties} aria-hidden="true"><TokenFigure figure={players[seat].piece} /></span>
              <span className="sr-only">{player.name}</span> {money(points[selected][seat])}
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
