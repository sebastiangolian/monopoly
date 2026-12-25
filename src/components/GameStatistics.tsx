import type { ReactNode } from 'react'
import { getEdition } from '../editions'
import { formatCurrency } from '../editions/format'
import type { GameState } from '../game/state'
import { calculateGameStatistics, type PlayerStatistics } from '../game/statistics'
import type { Language } from '../i18n/types'
import { getUi, interpolate } from '../i18n/ui'

type GameStatisticsProps = { game: GameState; language?: Language; /** Phones: the piece of a player heads the narrow column, the name is for screen readers. */ playerHeading?: (playerId: number) => ReactNode }

/** Per-player numbers of a finished game, with one column per player. */
export default function GameStatistics({ game, language = 'en', playerHeading }: GameStatisticsProps) {
  // A log that does not reach back to the start would give numbers that look complete and are not.
  if (game.events?.[0]?.type !== 'gameStarted') return null
  const t = getUi(language)
  const edition = getEdition(game.editionId)
  const money = (amount: number) => formatCurrency(amount, edition, language)
  const { players, bestSpace } = calculateGameStatistics(game)
  const rows: { label: string; value: (statistics: PlayerStatistics) => string | number }[] = [
    { label: t.statRentCollected, value: ({ rentCollected }) => money(rentCollected) },
    { label: t.statRentPaid, value: ({ rentPaid }) => money(rentPaid) },
    { label: t.statPropertiesBought, value: ({ propertiesBought }) => propertiesBought },
    { label: t.statBuildingsBuilt, value: ({ buildingsBuilt }) => buildingsBuilt },
    { label: t.statJailVisits, value: ({ jailVisits }) => jailVisits },
  ]
  return (
    <>
      <h3 id="game-statistics-heading">{t.statistics}</h3>
      <div className="panel__standings-scroll" role="region" aria-labelledby="game-statistics-heading" tabIndex={0}>
        <table className="panel__standings panel__statistics" aria-labelledby="game-statistics-heading">
          <thead>
            <tr>
              <td />
              {game.players.map((player) => <th key={player.id} scope="col">{playerHeading ? <>{playerHeading(player.id)}<span className="sr-only">{player.name}</span></> : player.name}</th>)}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ label, value }) => (
              <tr key={label}>
                <th scope="row">{label}</th>
                {players.map((statistics) => <td key={statistics.playerId}>{value(statistics)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {bestSpace && (
        <p className="panel__best-space">{interpolate(t.statBestSpace, { space: edition.spaces[bestSpace.index].space.name, amount: money(bestSpace.rent) })}</p>
      )}
    </>
  )
}
