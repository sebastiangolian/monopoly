import type { Debt, GameState } from '../game/state'
import type { Language } from '../i18n/types'
import { getGameView } from './gameView'
import type { PlayerChange } from '../game/change-player'
import { calculateNetWorth, jailAttemptsLeft, ownedBy } from '../game/rules'
import { interpolate } from '../i18n/ui'
import BuildingIcon from './BuildingIcon'
import ChangePlayer from './ChangePlayer'
import { hyphenateSpaceName } from './phoneSpaceLabel'
import TokenFigure from './TokenFigure'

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

/** Every player: cash, net worth and what they own. */
export default function PlayersTab({ game, language, paymentQueue, tradeRevealed, openedGames, onChangePlayer, onChangingPlayer }: Props) {
  const { board, money, ui, dictionary } = getGameView(game, language)
  const jailPlural = new Intl.PluralRules(language)
  const jailStatusText = (remaining: number) => {
    const category = jailPlural.select(remaining)
    const template = category === 'one' ? ui.panel.inJailOne
      : category === 'few' ? ui.panel.inJailFew
        : category === 'many' ? ui.panel.inJailMany : ui.panel.inJailOther
    return interpolate(template, { remaining })
  }
  const groupOwned = (indexes: number[]) => {
    const typeOrder = { property: 0, railroad: 1, utility: 2 } as const
    const groups: Array<{ key: string; order: number; first: number; indexes: number[] }> = []
    for (const index of indexes) {
      const space = board[index]
      if (!space || (space.type !== 'property' && space.type !== 'railroad' && space.type !== 'utility')) continue
      const key = space.type === 'property' ? space.group : space.type
      const group = groups.find((candidate) => candidate.key === key)
      if (group) group.indexes.push(index)
      else groups.push({ key, order: typeOrder[space.type], first: index, indexes: [index] })
    }
    for (const group of groups) {
      group.indexes.sort((a, b) => a - b)
      group.first = group.indexes[0]
    }
    return groups.sort((a, b) => a.order - b.order || a.first - b.first)
  }
  return (
    <div data-mobile-tab="players" id="mobile-players-panel" role="tabpanel" aria-labelledby="mobile-tab-players" tabIndex={0} aria-label={dictionary.common.players}>
      <ul className="panel__players" role="list">
        {game.players.map((p, playerIndex) => {
          const owned = ownedBy(game.owners, p.id)
          const owed = paymentQueue
            .filter((payment) => payment.debtorId === p.id)
            .reduce((total, payment) => total + payment.amount, 0)
          return (
            <li key={p.id} className={[playerIndex === game.current ? 'is-current' : '', p.bankrupt ? 'is-bankrupt' : ''].filter(Boolean).join(' ') || undefined} aria-current={playerIndex === game.current ? 'true' : undefined}>
              <span className="token" style={{ background: p.color }} role="img" aria-label={interpolate(ui.panel.playerToken, { player: p.name, number: playerIndex + 1 }) + (p.controller === 'computer' ? `, ${ui.computerPlayer}, ${p.difficulty === 'easy' ? ui.difficultyEasy : p.difficulty === 'hard' ? ui.difficultyHard : ui.difficultyNormal}` : '')} data-player-number={playerIndex + 1}><TokenFigure index={playerIndex} /></span>{' '}
              <strong>{p.name}</strong>{p.controller === 'computer' && <span className="panel__computer-label"> <span aria-hidden="true">🤖</span> ({ui.computerPlayer} · {p.difficulty === 'easy' ? ui.difficultyEasy : p.difficulty === 'hard' ? ui.difficultyHard : ui.difficultyNormal})</span>}<span className="panel__player-cash"><span className="sr-only"> — </span>{money(p.cash)}</span>{p.bankrupt && <span className="panel__badge panel__badge--bankrupt"> {ui.panel.bankrupt}</span>}
              {p.inJail && (
                <span className="panel__badge panel__badge--jail">
                  <span aria-hidden="true">🔒 </span>{jailStatusText(jailAttemptsLeft(p))}
                </span>
              )}
              {!(game.phase === 'trade' && game.trade && !tradeRevealed) && p.jailFreeCards.length > 0 && (
                <span title={ui.panel.jailFreeCards}> 🎟️ ×{p.jailFreeCards.length}</span>
              )}
              {owed > 0 && <span className="panel__badge panel__badge--debt"> {interpolate(ui.panel.owesQueued, { amount: money(owed) })}</span>}
              {game.phase === 'debt' && game.debt?.debtorId === p.id && <span className="panel__badge panel__badge--debt"> {ui.panel.mustActNow}</span>}
              {!p.bankrupt && (
                <div className="panel__net-worth">
                  {onChangePlayer && game.phase !== 'gameOver' && <ChangePlayer key={openedGames} game={game} player={p} language={language} onChange={(change) => onChangePlayer(p.id, change)} onOpenChange={onChangingPlayer} />}
                  <span>{dictionary.game.netWorth}: <strong>{money(calculateNetWorth(game, p.id))}</strong></span>
                </div>
              )}
              {game.phase === 'trade' && game.trade && !tradeRevealed ? (
                <div className="panel__owned">{ui.panel.reviewTrade}</div>
              ) : owned.length === 0 ? (
                <div className="panel__owned">{ui.panel.noProperties}</div>
              ) : (
                <div className="panel__owned">
                  {groupOwned(owned).map((group) => (
                    <ul key={group.key} className="panel__owned-group" data-group={group.key}>
                      {group.indexes.map((index) => {
                        const space = board[index]
                        const building = game.buildings[index]
                        const mortgaged = game.mortgaged.includes(index)
                        return (
                          <li key={index} className={`panel__owned-chip${mortgaged ? ' is-mortgaged' : ''}`}>
                            <span className={space?.type === 'property' ? `panel__owned-swatch space--group-${space.group}` : 'panel__owned-swatch panel__owned-swatch--plain'} aria-hidden="true" />
                            <span className="panel__owned-name">{space && hyphenateSpaceName(space.name)}</span>
                            {mortgaged && <span className="panel__owned-marker panel__owned-marker--mortgage">{ui.panel.mortgagedShort}</span>}
                            {building ? (
                              <span className="panel__owned-buildings" aria-hidden="true">
                                {building === 'hotel' ? <BuildingIcon kind="hotel" /> : Array.from({ length: building }, (_, house) => <BuildingIcon key={house} kind="house" />)}
                              </span>
                            ) : null}
                            {building === 'hotel'
                              ? <span className="panel__owned-marker">{ui.panel.hotelsShort}</span>
                              : typeof building === 'number' && building > 0
                                ? <span className="panel__owned-marker">{building === 1 ? ui.panel.houseShort : interpolate(ui.panel.housesShort, { count: building })}</span>
                                : null}
                          </li>
                        )
                      })}
                    </ul>
                  ))}
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
