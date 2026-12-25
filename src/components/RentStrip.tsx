import type { CSSProperties, ReactNode } from 'react'
import { getEdition } from '../editions'
import { formatCurrency } from '../editions/format'
import { PROPERTY_RENT, RAILROAD_RENT, UTILITY_MULTIPLIERS } from '../game/rents'
import type { GameState } from '../game/state'
import type { Language } from '../i18n/types'
import { getUi } from '../i18n/ui'
import BuildingIcon from './BuildingIcon'
import { SpaceIcon } from './SpaceIcon'

/** The rent of a space at every level in one compact row, for the purchase and auction dialogs. */
export default function RentStrip({ game, index, language }: { game: GameState; index: number; language: Language }) {
  const ui = getUi(language)
  const edition = getEdition(game.editionId)
  const { pricing } = edition
  const definition = edition.spaces[index]
  const money = (amount: number) => formatCurrency(amount, edition, language)
  const cells: Array<{ label: string; symbol: ReactNode; value: string }> = (() => {
    switch (definition?.space.type) {
      case 'property': {
        const rents = pricing.mode === 'custom' ? pricing.propertyRents[definition.id] : PROPERTY_RENT[index]
        return (rents ?? []).map((rent, level) => ({
          label: ui.propertyRentLevels[level],
          symbol: level === 0 ? '—' : level === 5 ? <BuildingIcon kind="hotel" /> : <>{level} <BuildingIcon kind="house" /></>,
          value: money(rent),
        }))
      }
      case 'railroad':
        return (pricing.mode === 'custom' ? pricing.railroadRents : RAILROAD_RENT).map((rent, count) => ({
          label: `${ui.railroadCount}: ${count + 1}`, symbol: <>{count + 1} <SpaceIcon name="train" /></>, value: money(rent),
        }))
      case 'utility':
        return (pricing.mode === 'custom' ? pricing.utilityMultipliers : UTILITY_MULTIPLIERS).map((multiplier, count) => ({
          label: `${ui.utilityCount}: ${count + 1}`, symbol: <>{count + 1} <SpaceIcon name="utility" /></>, value: `×${multiplier} 🎲`,
        }))
      default:
        return []
    }
  })()
  if (cells.length === 0) return null

  return (
    <div role="group" className="rent-strip-box" aria-label={ui.rentTable}>
      {/* CSS sizes the amounts so that the longest one fits its cell. */}
      <dl className="rent-strip" style={{ '--cells': cells.length, '--longest': Math.max(...cells.map(({ value }) => value.length)) } as CSSProperties}>
        {cells.map((cell) => (
          <div key={cell.label}>
            <dt><span className="sr-only">{cell.label}</span><span aria-hidden="true">{cell.symbol}</span></dt>
            <dd>{cell.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
