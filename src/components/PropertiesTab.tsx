import type { PropertyGroup } from '../board/types'
import type { GameState, Player } from '../game/state'
import type { Language } from '../i18n/types'
import { getGameView } from './gameView'
import { availableHotelSupply, availableHouseSupply, MAX_HOTELS, MAX_HOUSES, ownedBy, sellBuilding } from '../game/rules'
import { ownBoardTexts } from '../i18n/ownBoard'
import { interpolate } from '../i18n/ui'
import BuildingIcon from './BuildingIcon'
import { getGroupMove, getGroupSale, sellsBuildings, type ChangeGame } from './propertyMoves'
import { Piece } from './TokenFigure'
import { useSteadyTap } from './useSteadyTap'

type Props = {
  game: GameState
  language: Language
  propertyManager: Player
  /** Nothing can be done now: a piece is on its way, or a computer plays. */
  moving: boolean
  onMortgage: (index: number) => void
  onUnmortgage: (index: number) => void
  onBuildHouse: (index: number) => void
  onBuildHotel: (index: number) => void
  /** One building on every street of a colour, or the sale of them all. */
  onChangeGroup?: ChangeGame
  onSellBuilding: (index: number) => void
}

/** The properties of the player who decides: building, selling and mortgages. */
export default function PropertiesTab({ game, language, propertyManager, moving, onMortgage, onUnmortgage, onBuildHouse, onBuildHotel, onChangeGroup, onSellBuilding }: Props) {
  const { board, money, priceFor, mortgageValueFor, unmortgageCostFor, houseCostFor, ui } = getGameView(game, language)
  const isSteady = useSteadyTap()
  const selling = sellsBuildings(game)
  const manageableProperties = ownedBy(game.owners, propertyManager.id).filter((index) => {
    const space = board[index]
    return space.type === 'property' || space.type === 'railroad' || space.type === 'utility'
  })
  const propertyGroups = manageableProperties.reduce<Array<{ key: string; type: 'property' | 'railroad' | 'utility'; indexes: number[] }>>((groups, index) => {
    const space = board[index]
    if (space.type !== 'property' && space.type !== 'railroad' && space.type !== 'utility') return groups
    const key = space.type === 'property' ? space.group : space.type
    const existing = groups.find((group) => group.key === key && group.type === space.type)
    if (existing) existing.indexes.push(index)
    else groups.push({ key, type: space.type, indexes: [index] })
    return groups
  }, [])
  const groupSize = (key: string) => board.filter((space) => (space.type === 'property' ? space.group : space.type) === key).length
  const isWhole = ({ key, indexes }: { key: string; indexes: number[] }) => indexes.length === groupSize(key)
  // The whole colours first: only there can one build.
  propertyGroups.sort((a, b) => {
    const order = { property: 0, railroad: 1, utility: 2 }
    return order[a.type] - order[b.type] || (a.type === 'property' ? Number(isWhole(b)) - Number(isWhole(a)) : 0)
  })
  return (
    <section className="panel__properties" data-mobile-tab="properties" id="mobile-properties-panel" role="tabpanel" aria-labelledby="mobile-tab-properties" tabIndex={0}>
      <div className="panel__properties-head">
        <h2 id="manage-properties-heading">
          <span className="sr-only">{interpolate(ui.panel.manageProperties, { player: propertyManager.name })}</span>
          <span className="panel__properties-owner" aria-hidden="true">
            <Piece className="token" seat={game.players.indexOf(propertyManager)} color={propertyManager.color} />
            <span>{propertyManager.name}</span>
          </span>
        </h2>
        <div className="panel__bank-supply">
          <span aria-hidden="true">{ui.panel.bank}</span>
          {([['house', ui.panel.bankHouseSupply, availableHouseSupply(game), MAX_HOUSES], ['hotel', ui.panel.bankHotelSupply, availableHotelSupply(game), MAX_HOTELS]] as const).map(([kind, text, available, total]) => (
            <p key={kind}>
              <span aria-hidden="true"><BuildingIcon kind={kind} /> {available}</span>
              <span className="sr-only">{interpolate(text, { available, total })}</span>
            </p>
          ))}
        </div>
      </div>
      {manageableProperties.length === 0 ? (
        <p>{ui.panel.noProperties}</p>
      ) : (
        <div className="panel__property-groups">
          {propertyGroups.map((group) => {
            const groupMove = group.type === 'property' && onChangeGroup && !moving
              ? getGroupSale(game, group.indexes[0], language) ?? getGroupMove(game, group.indexes[0], language) : null
            const groupName = group.type === 'property' ? ui.colourGroups[group.key as PropertyGroup]
              : group.type === 'railroad' ? ownBoardTexts[language].railroads : ownBoardTexts[language].utilities
            return (
            <section
              key={group.key}
              className={`panel__property-group panel__property-group--${group.type}${group.type === 'property' ? ` space--group-${group.key}${isWhole(group) ? ' is-whole' : ''}` : ''}`}
              data-property-group={group.key}
              aria-label={groupName}
            >
              <div className="panel__property-group-header">
                <h3 className="panel__property-group-title">
                  {groupName}{' '}
                  <span className="panel__property-group-count">{group.indexes.length}/{groupSize(group.key)}</span>
                </h3>
                {groupMove && (
                  <button type="button" className="panel__build-group" data-action={groupMove.key} onClick={() => { if (isSteady(groupMove.key)) onChangeGroup?.(groupMove.change) }}>
                    <span className="sr-only">{groupName}: </span>{groupMove.label}
                  </button>
                )}
              </div>
              <ul className="panel__property-list">
                {group.indexes.map((index) => {
            const space = board[index]
            if (space.type !== 'property' && space.type !== 'railroad' && space.type !== 'utility') return null
            const mortgaged = game.mortgaged.includes(index)
            const isOwnTurnBuildPhase = ['jail', 'roll', 'decision', 'endTurn'].includes(game.phase) &&
              propertyManager.id === game.players[game.current]?.id
            const hasDevelopment = Object.hasOwn(game.buildings, index)
            const development = game.buildings[index] ?? 0
            const developmentLevel = typeof development === 'number' ? development : 4
            const groupProperties = space.type === 'property'
              ? board.map((candidate, candidateIndex) => ({ candidate, candidateIndex }))
                  .filter(({ candidate }) => candidate.type === 'property' && candidate.group === space.group)
              : []
            const groupLevels = groupProperties.map(({ candidateIndex }) => {
              const level = game.buildings[candidateIndex] ?? 0
              return typeof level === 'number' ? level : 4
            })
            const nextGroupLevels = groupLevels.map((level, groupIndex) =>
              groupProperties[groupIndex].candidateIndex === index ? developmentLevel + 1 : level,
            )
            const houseCost = space.type === 'property' ? houseCostFor(space.group) : 0
            const groupIsBuildable = groupProperties.length > 0 && groupProperties.every(({ candidateIndex }) =>
              game.owners[candidateIndex] === propertyManager.id && !game.mortgaged.includes(candidateIndex),
            )
            const canBuildHouse = !moving && space.type === 'property' && isOwnTurnBuildPhase &&
              !propertyManager.bankrupt && groupIsBuildable &&
              developmentLevel < 4 &&
              groupLevels.every((level) => Number.isInteger(level) && level >= 0 && level <= 4) &&
              Math.max(...nextGroupLevels) - Math.min(...nextGroupLevels) <= 1 &&
              propertyManager.cash >= houseCost && availableHouseSupply(game) > 0
            const buildDisabledReason = !isOwnTurnBuildPhase
              ? ui.panel.housesOwnTurn
              : !groupIsBuildable
                ? ui.panel.ownColourGroup
                : developmentLevel >= 4
                  ? ui.panel.fourHouses
                  : availableHouseSupply(game) < 1
                    ? ui.panel.noHouses
                    : propertyManager.cash < houseCost
                      ? ui.panel.notEnoughCashHouse
                      : Math.max(...nextGroupLevels) - Math.min(...nextGroupLevels) > 1
                        ? ui.panel.buildEvenly
                        : undefined
            const groupFullyDeveloped = groupProperties.length > 0 && groupProperties.every(({ candidateIndex }) => {
              const level = game.buildings[candidateIndex]
              return level === 4 || level === 'hotel'
            })
            const canBuildHotel = !moving && space.type === 'property' && isOwnTurnBuildPhase &&
              !propertyManager.bankrupt && development === 4 && groupFullyDeveloped &&
              groupIsBuildable && propertyManager.cash >= houseCost && availableHotelSupply(game) > 0
            const hotelDisabledReason = !isOwnTurnBuildPhase
              ? ui.panel.hotelsOwnTurn
              : !groupIsBuildable
                ? ui.panel.ownColourGroup
                : !groupFullyDeveloped
                  ? ui.panel.fourHouseHotel
                  : development === 'hotel'
                    ? ui.panel.hasHotel
                    : availableHotelSupply(game) < 1
                      ? ui.panel.noHotels
                      : propertyManager.cash < houseCost
                        ? ui.panel.notEnoughCashHotel
                        : undefined
            const debtActionAllowed = game.phase !== 'debt' || Boolean(
              game.debt &&
              Number.isFinite(game.debt.amount) &&
              game.debt.amount > 0 &&
              (game.debt.creditorId === null || game.players.some((player) =>
                player.id === game.debt?.creditorId && !player.bankrupt && player.id !== propertyManager.id,
              )),
            )
            const mortgagePhaseAllowed = ['jail', 'roll', 'decision', 'endTurn', 'debt'].includes(game.phase)
            const groupHasBuildings = space.type === 'property' && groupProperties.some(({ candidateIndex }) =>
              Object.hasOwn(game.buildings, candidateIndex),
            )
            const canMortgage = !moving && mortgagePhaseAllowed && !propertyManager.bankrupt && !mortgaged &&
              !groupHasBuildings && debtActionAllowed
            const canSellBuilding = !moving && selling && space.type === 'property' &&
              hasDevelopment && !propertyManager.bankrupt && debtActionAllowed &&
              sellBuilding(game, index) !== game
            const releaseCost = unmortgageCostFor(index)
            const canUnmortgage = !moving && ['roll', 'endTurn', 'debt'].includes(game.phase) && !propertyManager.bankrupt && mortgaged &&
              propertyManager.cash >= releaseCost && debtActionAllowed
            const developmentStatus = space.type === 'property'
              ? development === 'hotel'
                ? ui.panel.hotel
                : interpolate(ui.panel.housesOf, { count: development })
              : null
            const notMortgagedStatus = ui.panel.notMortgaged || (language === 'pl' ? 'Bez hipoteki' : language === 'es' ? 'Sin hipoteca' : 'Not mortgaged')
            return (
              <li
                key={index}
                className="panel__property-item"
                data-space-index={index}
                data-development-level={space.type === 'property' ? development : undefined}
                data-mortgaged={mortgaged}
              >
                <article className="panel__property-card">
                  <header className="panel__property-header">
                    <span
                      className={space.type === 'property' ? `panel__property-swatch space--group-${space.group}` : 'panel__property-swatch panel__property-swatch--plain'}
                      aria-hidden="true"
                    />
                    <strong className="panel__property-name">{space.name}</strong>
                    <span className="panel__property-status">
                      <span className="panel__property-status-plain">{ui.panel.status} {!mortgaged && notMortgagedStatus}{!mortgaged && developmentStatus && ' · '}</span>
                      {mortgaged ? <span className="panel__property-mortgaged">{ui.cardMortgaged}</span> : <span className="sr-only">{developmentStatus}</span>}
                      {!mortgaged && space.type === 'property' && (isWhole(group) || hasDevelopment) && (
                        <span className="panel__property-houses" aria-hidden="true">
                          {development === 'hotel'
                            ? <BuildingIcon kind="hotel" />
                            : Array.from({ length: 4 }, (_, house) => <span key={house} className={house < development ? 'is-built' : undefined}><BuildingIcon kind="house" /></span>)}
                        </span>
                      )}
                    </span>
                  </header>
                  <dl className="panel__property-details">
                    <div>
                      <dt>{ui.panel.purchasePrice}</dt>
                      <dd>{money(priceFor(index))}</dd>
                    </div>
                    <div>
                      <dt>{ui.panel.mortgageValue}</dt>
                      <dd>{money(mortgageValueFor(index))}</dd>
                    </div>
                    {mortgaged && (
                      <div>
                        <dt>{ui.panel.unmortgageCost}</dt>
                        <dd>{money(releaseCost)}</dd>
                      </div>
                    )}
                    {space.type === 'property' && (
                      <>
                        <div>
                          <dt>{ui.panel.development}</dt>
                          <dd>{development === 'hotel' ? ui.panel.hotel : interpolate(ui.panel.housesOf, { count: development })}</dd>
                        </div>
                        <div>
                          <dt>{ui.panel.houseCost}</dt>
                          <dd>{money(houseCost)}</dd>
                        </div>
                        <div>
                          <dt>{ui.panel.hotelUpgradeCost}</dt>
                          <dd>{money(houseCost)}</dd>
                        </div>
                      </>
                    )}
                  </dl>
                  <div className="panel__property-actions">
                    {space.type === 'property' && (
                      <>
                        <button type="button" onClick={() => onBuildHouse(index)} disabled={!canBuildHouse}
                          title={canBuildHouse ? undefined : buildDisabledReason}>
                          {interpolate(ui.panel.buildHouseWithCost, { amount: money(houseCost) })}
                        </button>
                        <button type="button" onClick={() => onBuildHotel(index)} disabled={!canBuildHotel}
                          title={canBuildHotel ? undefined : hotelDisabledReason}>
                          {interpolate(ui.panel.buildHotelWithCost, { amount: money(houseCost) })}
                        </button>
                        {selling && hasDevelopment && (
                          <button type="button" onClick={() => onSellBuilding(index)} disabled={!canSellBuilding}
                            title={canSellBuilding ? undefined : ui.panel.buildingCannotSell}>
                            {interpolate(ui.panel.sellBuildingWithCost, { amount: money(Math.floor(houseCost / 2)) })}
                          </button>
                        )}
                      </>
                    )}
                    {mortgaged ? (
                      <button type="button" onClick={() => { if (isSteady('unmortgage')) onUnmortgage(index) }} disabled={!canUnmortgage}
                        title={canUnmortgage ? undefined : !debtActionAllowed ? ui.panel.unmortgageDebt : propertyManager.cash < releaseCost ? ui.panel.notEnoughCashUnmortgage : undefined}>
                        {interpolate(ui.panel.unmortgageAction, { amount: money(releaseCost) })}
                      </button>
                    ) : (
                      <button type="button" onClick={() => { if (isSteady('mortgage')) onMortgage(index) }} disabled={!canMortgage}>{`${ui.panel.mortgage} — ${money(mortgageValueFor(index))}`}</button>
                    )}
                  </div>
                </article>
              </li>
            )
                })}
              </ul>
            </section>
            )
          })}
        </div>
      )}
    </section>
  )
}
