import { useState, type CSSProperties } from 'react'
import type { Debt, GameState, Player } from '../game/state'
import type { Language } from '../i18n/types'
import { getGameView } from './gameView'
import type { PlayerChange } from '../game/change-player'
import { calculateNetWorth, jailAttemptsLeft, ownedBy } from '../game/rules'
import { moreAboutTexts } from '../i18n/moreAbout'
import { ownBoardTexts } from '../i18n/ownBoard'
import { interpolate } from '../i18n/ui'
import BuildingIcon from './BuildingIcon'
import ChangePlayer from './ChangePlayer'
import { hyphenateSpaceName } from './phoneSpaceLabel'
import { SpaceArt } from './SpaceArt'
import { getSpaceArt } from './spaceIcons'
import { Piece } from './TokenFigure'

type Props = {
  game: GameState
  language: Language
  paymentQueue: readonly Debt[]
  /** False while the device is handed over with an offer that only one player may see. */
  tradeRevealed: boolean
  openedGames?: number
  onChangePlayer?: (playerId: number, change: PlayerChange) => void
  onChangingPlayer?: (open: boolean) => void
}

/** Every player on a card low enough to compare them all: cash, net worth and their colours. The names of the streets
    and the change of the player are one tap away. */
export default function PlayersTab({ game, language, paymentQueue, tradeRevealed, openedGames, onChangePlayer, onChangingPlayer }: Props) {
  const { board, money, ui, dictionary } = getGameView(game, language)
  const [opened, setOpened] = useState<readonly number[]>([])
  const jailPlural = new Intl.PluralRules(language)
  const jailStatusText = (remaining: number) => {
    const category = jailPlural.select(remaining)
    const template = category === 'one' ? ui.panel.inJailOne
      : category === 'few' ? ui.panel.inJailFew
        : category === 'many' ? ui.panel.inJailMany : ui.panel.inJailOther
    return interpolate(template, { remaining })
  }
  /** The colours, railroads and utilities somebody has a part of, each with all its spaces. */
  const groupOwned = (owned: number[]) => {
    const typeOrder = { property: 0, railroad: 1, utility: 2 } as const
    const groups: Array<{ key: string; order: number; name: string; indexes: number[] }> = []
    for (const [index, space] of board.entries()) {
      if (space.type !== 'property' && space.type !== 'railroad' && space.type !== 'utility') continue
      const key = space.type === 'property' ? space.group : space.type
      const group = groups.find((candidate) => candidate.key === key)
      if (group) group.indexes.push(index)
      else groups.push({ key, order: typeOrder[space.type], name: space.type === 'property' ? ui.colourGroups[space.group] : ownBoardTexts[language][space.type === 'railroad' ? 'railroads' : 'utilities'], indexes: [index] })
    }
    return groups.filter(({ indexes }) => indexes.some((index) => owned.includes(index))).sort((a, b) => a.order - b.order)
  }
  const levelName = (player: Player) => player.difficulty === 'easy' ? ui.difficultyEasy : player.difficulty === 'hard' ? ui.difficultyHard : ui.difficultyNormal
  const buildingText = (building: number | 'hotel') => building === 'hotel' ? ui.panel.hotelsShort
    : building === 1 ? ui.panel.houseShort : interpolate(ui.panel.housesShort, { count: building })
  return (
    <div data-mobile-tab="players" id="mobile-players-panel" role="tabpanel" aria-labelledby="mobile-tab-players" tabIndex={0} aria-label={dictionary.common.players}>
      <ul className="panel__players" role="list">
        {game.players.map((p, playerIndex) => {
          const owned = ownedBy(game.owners, p.id)
          const owed = paymentQueue
            .filter((payment) => payment.debtorId === p.id)
            .reduce((total, payment) => total + payment.amount, 0)
          const computer = p.controller === 'computer'
          const secret = game.phase === 'trade' && game.trade && !tradeRevealed
          const canChange = onChangePlayer && !p.bankrupt && game.phase !== 'gameOver'
          const hasMore = !p.bankrupt && ((!secret && owned.length > 0) || canChange || computer)
          const open = hasMore && opened.includes(p.id)
          const badges = [
            p.inJail && <span key="jail" className="panel__badge panel__badge--jail"><span aria-hidden="true">🔒 </span>{jailStatusText(jailAttemptsLeft(p))}</span>,
            !secret && p.jailFreeCards.length > 0 && <span key="cards" className="panel__badge" title={ui.panel.jailFreeCards}>🎟️ ×{p.jailFreeCards.length}</span>,
            owed > 0 && <span key="owed" className="panel__badge panel__badge--debt">{interpolate(ui.panel.owesQueued, { amount: money(owed) })}</span>,
            game.phase === 'debt' && game.debt?.debtorId === p.id && <span key="debt" className="panel__badge panel__badge--debt">{ui.panel.mustActNow}</span>,
          ].filter(Boolean)
          return (
            <li key={p.id} className={[playerIndex === game.current ? 'is-current' : '', p.bankrupt ? 'is-bankrupt' : ''].filter(Boolean).join(' ') || undefined} aria-current={playerIndex === game.current ? 'true' : undefined} style={{ '--player-color': p.color } as CSSProperties}>
              <Piece className="token" seat={playerIndex} computer={computer} role="img" aria-label={interpolate(ui.panel.playerToken, { player: p.name, number: playerIndex + 1 }) + (computer ? `, ${ui.computerPlayer}, ${levelName(p)}` : '')} />
              <div className="panel__player-line">
                <strong>{p.name}</strong>
                <span className="panel__player-cash"><span className="sr-only"> — </span>{money(p.cash)}</span>
              </div>
              {p.bankrupt ? <span className="panel__badge panel__badge--bankrupt">{ui.panel.bankrupt}</span> : (
                <div className="panel__net-worth">{dictionary.game.netWorth}<span className="sr-only">:</span> <strong>{money(calculateNetWorth(game, p.id))}</strong></div>
              )}
              {hasMore && (
                <button type="button" className="panel__player-more" aria-expanded={open} aria-controls={`player-details-${p.id}`} aria-label={interpolate(moreAboutTexts[language], { name: p.name })}
                  onClick={() => setOpened((ids) => open ? ids.filter((id) => id !== p.id) : [...ids, p.id])}>
                  <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m6 9 6 6 6-6" /></svg>
                </button>
              )}
              {badges.length > 0 && <div className="panel__badges">{badges}</div>}
              {secret ? (
                <div className="panel__owned-none">{ui.panel.reviewTrade}</div>
              ) : p.bankrupt ? null : owned.length === 0 ? (
                <div className="panel__owned-none">{ui.panel.noProperties}</div>
              ) : !open && (
                <div className="panel__colours">
                  {groupOwned(owned).map(({ key, name, indexes }) => {
                    const count = indexes.filter((index) => owned.includes(index)).length
                    const space = board[indexes[0]]
                    return (
                      <ul key={key} className={`panel__colour${space.type === 'property' ? ` space--group-${space.group}` : ''}${count === indexes.length ? ' is-whole' : ''}`} data-group={key} aria-label={`${name} ${count}/${indexes.length}`}>
                        {indexes.map((index) => {
                          const art = getSpaceArt(board[index], index)
                          if (!owned.includes(index)) return <li key={index} className="is-missing" aria-hidden="true" />
                          const building = game.buildings[index]
                          const mortgaged = game.mortgaged.includes(index)
                          return (
                            <li key={index} className={mortgaged ? 'is-mortgaged' : undefined}>
                              {mortgaged ? null
                                : building === 'hotel' ? <BuildingIcon kind="hotel" />
                                  : building ? <><span aria-hidden="true">{building}</span><BuildingIcon kind="house" /></>
                                    : art && <SpaceArt name={art} />}
                              <span className="sr-only">{[board[index].name, building && buildingText(building), mortgaged && ui.panel.mortgagedShort].filter(Boolean).join(', ')}</span>
                            </li>
                          )
                        })}
                      </ul>
                    )
                  })}
                </div>
              )}
              {hasMore && (
                <div className="panel__player-details" id={`player-details-${p.id}`} hidden={!open}>
                  {open && <>
                    {!secret && owned.length > 0 && (
                      <div className="panel__owned">
                        {groupOwned(owned).map(({ key, indexes }) => (
                          <ul key={key} className="panel__owned-group" data-group={key}>
                            {indexes.filter((index) => owned.includes(index)).map((index) => {
                              const space = board[index]
                              const building = game.buildings[index]
                              const mortgaged = game.mortgaged.includes(index)
                              return (
                                <li key={index} className={`panel__owned-chip${mortgaged ? ' is-mortgaged' : ''}`}>
                                  <span className={space.type === 'property' ? `panel__owned-swatch space--group-${space.group}` : 'panel__owned-swatch panel__owned-swatch--plain'} aria-hidden="true" />
                                  <span className="panel__owned-name">{hyphenateSpaceName(space.name)}</span>
                                  {mortgaged && <span className="panel__owned-marker panel__owned-marker--mortgage">{ui.panel.mortgagedShort}</span>}
                                  {building ? <>
                                    <span className="panel__owned-buildings" aria-hidden="true">
                                      {building === 'hotel' ? <BuildingIcon kind="hotel" /> : Array.from({ length: building }, (_, house) => <BuildingIcon key={house} kind="house" />)}
                                    </span>
                                    <span className="panel__owned-marker">{buildingText(building)}</span>
                                  </> : null}
                                </li>
                              )
                            })}
                          </ul>
                        ))}
                      </div>
                    )}
                    {(computer || canChange) && (
                      <div className="panel__player-seat">
                        {computer && <span>{ui.computerPlayer} · {levelName(p)}</span>}
                        {canChange && <ChangePlayer key={openedGames} game={game} player={p} language={language} onChange={(change) => onChangePlayer(p.id, change)} onOpenChange={onChangingPlayer} />}
                      </div>
                    )}
                  </>}
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
