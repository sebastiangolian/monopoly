import type { CSSProperties, Ref } from 'react'
import type { GameState } from '../game/state'
import type { Language } from '../i18n/types'
import { getGameView } from './gameView'
import { calculateFinalStandings } from '../game/rules'
import { houseRuleTexts } from '../i18n/houseRules'
import { finishNowTexts } from '../i18n/finishNow'
import { playTimeTexts } from '../i18n/playTime'
import { interpolate } from '../i18n/ui'
import GameHighlights from './GameHighlights'
import GameStatistics from './GameStatistics'
import NetWorthChart from './NetWorthChart'
import ShareResult from './ShareResult'
import TokenFigure from './TokenFigure'
import { isTouchDevice } from './touchDevice'

/** Pieces of confetti over the winner; each takes its place, colour and delay from its index. */
const CONFETTI_COUNT = 18

type Props = {
  game: GameState
  language: Language
  sheetRef: Ref<HTMLElement>
  onNewGame: () => void
}

/** The end of a game: who won, the standings and the statistics. */
export default function GameOverSheet({ game, language, sheetRef, onNewGame }: Props) {
  const { money, ui, dictionary, playerName } = getGameView(game, language)
  // More than one player left at the end means that net worth decided the game: after the last round or, by a house rule, the first bankruptcy.
  const endedByNetWorth = game.players.filter((player) => !player.bankrupt).length > 1
  const endedByBankruptcy = game.houseRules?.includes('firstBankruptcy') && game.players.some((player) => player.bankrupt)
  const standingToken = (playerId: number) => {
    const index = game.players.findIndex((player) => player.id === playerId)
    return (
      <span className="panel__standings-token" data-player-number={index + 1} style={{ '--player-color': game.players[index]?.color } as CSSProperties} aria-hidden="true">
        <TokenFigure index={index} />
      </span>
    )
  }
  const winnerIndex = game.players.findIndex((player) => player.id === game.winnerId)
  const finalStandings = calculateFinalStandings(game)
  return (
    <section ref={sheetRef} className="panel__game-over contextual-decision mobile-game-sheet" role="dialog" aria-modal="true" aria-labelledby="winner-heading" tabIndex={-1}>
      {winnerIndex >= 0 && (
        <div className="game-over-hero" aria-hidden="true" style={{ '--player-color': game.players[winnerIndex].color } as CSSProperties}>
          {Array.from({ length: CONFETTI_COUNT }, (_, index) => <i key={index} style={{ '--i': index } as CSSProperties} />)}
          <svg className="game-over-hero__crown" viewBox="0 0 48 30" focusable="false"><path d="M4 27 1 6l12 9L24 1l11 14 12-9-3 21z" /></svg>
          <span className="game-over-hero__piece" data-player-number={winnerIndex + 1}><TokenFigure index={winnerIndex} /></span>
        </div>
      )}
      <h2 id="winner-heading">{dictionary.game.gameOver}</h2>
      <p className="panel__winner"><strong>{interpolate(dictionary.game.winner, { player: playerName(game.winnerId) })}</strong></p>
      {endedByNetWorth && <p className="panel__round-limit-reached">{game.finishedEarly ? finishNowTexts[language].ended : endedByBankruptcy ? houseRuleTexts[language].endedByBankruptcy : game.timeLimit ? playTimeTexts[language].ended : ui.roundLimitReached}</p>}
      <h3>{dictionary.game.finalStandings}</h3>
      <div className="panel__standings-scroll" role="region" aria-label={dictionary.accessibility.standings} tabIndex={0}>
        {/* The rows look like cards; the roles keep them a table for screen readers. */}
        <table className="panel__standings" role="table">
          <caption>{dictionary.accessibility.standings}</caption>
          <thead role="rowgroup">
            <tr role="row">
              <th scope="col" role="columnheader">#</th>
              <th scope="col" role="columnheader">{dictionary.common.player}</th>
              <th scope="col" role="columnheader">{dictionary.game.netWorth}</th>
              <th scope="col" role="columnheader">{dictionary.common.cash}</th>
              <th scope="col" role="columnheader">{dictionary.game.propertyValue}</th>
              <th scope="col" role="columnheader">{dictionary.game.status}</th>
            </tr>
          </thead>
          <tbody role="rowgroup">
            {finalStandings.map((standing, index) => (
              <tr key={standing.playerId} role="row" className={standing.playerId === game.winnerId ? 'is-winner' : undefined}>
                <td role="cell">{index + 1}{standingToken(standing.playerId)}</td>
                <th scope="row" role="rowheader">{standing.playerName}</th>
                <td role="cell"><strong>{money(standing.netWorth)}</strong></td>
                <td role="cell" data-label={dictionary.common.cash}>{money(standing.cash)}</td>
                <td role="cell" data-label={dictionary.game.propertyValue}>{money(standing.propertyValue)}</td>
                <td role="cell">{standing.bankrupt ? dictionary.game.bankrupt : standing.playerId === game.winnerId ? dictionary.game.winnerStatus : ui.stillInGame}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ShareResult game={game} language={language} phone={isTouchDevice()} />
      <NetWorthChart game={game} language={language} />
      <GameHighlights game={game} language={language} />
      <GameStatistics game={game} language={language} playerHeading={standingToken} />
      <button type="button" className="panel__new-game" onClick={onNewGame} data-dialog-initial-focus>{dictionary.game.newGame}</button>
    </section>
  )
}
