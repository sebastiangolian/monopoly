import { useEffect, useState, type CSSProperties, type Ref } from 'react'
import type { AuctionState, GameState } from '../game/state'
import type { Language } from '../i18n/types'
import { getGameView } from './gameView'
import { interpolate } from '../i18n/ui'
import AdviceNote from './AdviceNote'
import GroupProgress from './GroupProgress'
import RentStrip from './RentStrip'
import TokenFigure from './TokenFigure'

/** One-tap raises offered in an auction. */
const AUCTION_RAISES = [10, 50, 100] as const

type Props = {
  game: GameState
  language: Language
  auction: AuctionState
  sheetRef: Ref<HTMLElement>
  isBankAuction: boolean
  hints: boolean
  onAuctionBid: (playerId: number, amount: number) => void
  onAuctionDropOut: (playerId: number) => void
}

/** One bid after another for a property that nobody bought. */
export default function AuctionSheet({ game, language, auction, sheetRef, isBankAuction, hints, onAuctionBid, onAuctionDropOut }: Props) {
  const { board, money, priceFor, mortgageInterestFor, ui, dictionary } = getGameView(game, language)
  const [auctionBid, setAuctionBid] = useState(String(auction.currentBid + 1))
  useEffect(() => {
    setAuctionBid(String(auction.currentBid + 1))
  }, [auction.currentBid, auction.currentBidderId])
  const auctionProperty = board[auction.propertyIndex]
  const auctionBidder = game.players.find((player) => player.id === auction.currentBidderId)
  // A computer places its own bid; people wait with the controls in place, so nothing jumps.
  const computerBids = auctionBidder?.controller === 'computer'
  const auctionLeader = game.players.find((player) => player.id === auction.highestBidderId)
  const nextAuctionParticipant = auction.currentBidderId !== null
    ? (() => {
        const currentIndex = auction.turnOrder.indexOf(auction.currentBidderId)
        for (let offset = 1; offset < auction.turnOrder.length; offset++) {
          const playerId = auction.turnOrder[(currentIndex + offset) % auction.turnOrder.length]
          const participant = auction.participants.find((entry) => entry.playerId === playerId)
          if (participant?.status === 'active') {
            return game.players.find((player) => player.id === playerId)
          }
        }
        return undefined
      })()
    : undefined
  const auctionPropertyMortgaged = game.mortgaged.includes(auction.propertyIndex)
  const auctionMortgageInterest = auctionPropertyMortgaged ? mortgageInterestFor(auction.propertyIndex) : 0
  return (
    <section ref={sheetRef} className="panel__auction mobile-game-sheet" role="dialog" aria-modal="true" aria-labelledby="auction-heading" aria-describedby={hints ? 'auction-advice' : undefined} tabIndex={-1} data-game-sheet="auction" data-auction-kind={isBankAuction ? 'bankruptcy' : 'declined-property'}>
      <h2 id="auction-heading">{isBankAuction ? ui.panel.auctionTitleBankruptcy : ui.panel.auctionTitleProperty}</h2>
      {isBankAuction && (
        <p className="panel__auction-queue">
          {ui.panel.bankAuctionLabel} {game.bankAuctionQueue?.propertyIndices.length === 0 ? ui.panel.finalProperty : ui.panel.moreAuctionProperties}
          {game.bankAuctionQueue && game.bankAuctionQueue.propertyIndices.length > 0 &&
            ` (${game.bankAuctionQueue.propertyIndices.length} ${ui.panel.remaining})`}
        </p>
      )}
      <p className={`panel__auction-property${auctionProperty.type === 'property' ? ` space--group-${auctionProperty.group}` : ''}`}>
        <span
          className={auctionProperty.type === 'property' ? `panel__auction-band space--group-${auctionProperty.group}` : 'panel__auction-band panel__auction-band--plain'}
          aria-hidden="true"
        />
        <strong className="panel__auction-property-name">{auctionProperty.name}</strong>
        {'price' in auctionProperty && <span className="panel__auction-price">{ui.panel.listedPrice} {money(priceFor(auction.propertyIndex))}</span>}
      </p>
      {auctionPropertyMortgaged && (
        <p className="panel__auction-mortgage">{interpolate(ui.panel.mortgageRetained, { amount: money(auctionMortgageInterest) })}</p>
      )}
      <RentStrip game={game} index={auction.propertyIndex} language={language} />
      <GroupProgress game={game} index={auction.propertyIndex} language={language} />
      <dl className="panel__auction-summary">
        <div><dt>{ui.panel.currentOffer}</dt><dd>{money(auction.currentBid)}</dd></div>
        <div><dt>{ui.panel.leadingBidder}</dt><dd>{auctionLeader ? auctionLeader.name : ui.panel.noBids}</dd></div>
        <div><dt>{ui.panel.currentParticipant}</dt><dd>{auctionBidder?.name ?? ui.panel.auctionComplete}</dd></div>
        <div><dt>{ui.panel.nextParticipant}</dt><dd>{nextAuctionParticipant?.name ?? '—'}</dd></div>
        <div><dt>{ui.panel.availableCash}</dt><dd>{auctionBidder ? money(auctionBidder.cash) : '—'}</dd></div>
      </dl>
      {auctionBidder ? (
        <>
          {hints && <AdviceNote id="auction-advice" game={game} language={language} />}
          <form className="panel__auction-form" onSubmit={(event) => {
            event.preventDefault()
            const amount = Number(auctionBid)
            if (Number.isSafeInteger(amount) && amount > auction.currentBid && amount > 0 && amount <= auctionBidder.cash) {
              onAuctionBid(auctionBidder.id, amount)
            }
          }}>
            <div className="panel__auction-raises" role="group" aria-label={ui.panel.quickRaise}>
              {AUCTION_RAISES.map((raise, index) => (
                <button
                  key={raise}
                  type="button"
                  onClick={() => onAuctionBid(auctionBidder.id, auction.currentBid + raise)}
                  disabled={computerBids || auction.currentBid + raise > auctionBidder.cash}
                  // Focusing the amount would open the on-screen keyboard over the auction.
                  data-dialog-initial-focus={index === 0 ? true : undefined}
                >
                  <strong>+{money(raise)}</strong> <small>{money(auction.currentBid + raise)}</small>
                </button>
              ))}
            </div>
            <label htmlFor="auction-bid">{interpolate(ui.panel.offerRange, { minimum: money(auction.currentBid + 1), maximum: money(auctionBidder.cash) })}</label>
            <input id="auction-bid" name="bid" type="number" disabled={computerBids} inputMode="numeric" min={auction.currentBid + 1}
              max={auctionBidder.cash} step="1" required value={auctionBid}
              onChange={(event) => setAuctionBid(event.target.value)} />
            <button type="submit" disabled={computerBids || !Number.isSafeInteger(Number(auctionBid)) || Number(auctionBid) <= auction.currentBid || Number(auctionBid) > auctionBidder.cash}>
              {ui.panel.raiseOffer}
            </button>
            <button type="button" className="panel__auction-drop" disabled={computerBids} onClick={() => onAuctionDropOut(auctionBidder.id)}>
              {ui.panel.dropOut}
            </button>
          </form>
          <p className="panel__auction-hint">{computerBids
            ? interpolate(dictionary.game.computerThinking, { player: auctionBidder.name })
            : interpolate(ui.panel.biddingNow, { player: auctionBidder.name })}</p>
        </>
      ) : (
        <p>{ui.panel.auctionNoActions}</p>
      )}
      <section className="panel__auction-participants" aria-labelledby="auction-participants-heading">
        <h3 id="auction-participants-heading">{ui.panel.participantsStatus}</h3>
        {/* CSS sizes the cash so that the longest amount fits its card. */}
        <ol style={{ '--cash-longest': Math.max(...game.players.map((player) => money(player.cash).length)) } as CSSProperties}>
          {auction.participants.map((participant) => {
            const participantPlayer = game.players.find((player) => player.id === participant.playerId)
            if (!participantPlayer) return null
            const number = game.players.indexOf(participantPlayer) + 1
            return <li key={participant.playerId} style={{ '--player-color': participantPlayer.color } as CSSProperties} aria-current={participant.playerId === auction.currentBidderId ? 'step' : undefined} data-status={participant.status === 'dropped' ? 'dropped' : participant.playerId === auction.highestBidderId ? 'leading' : 'active'}>
              <span className="panel__auction-token" data-player-number={number} aria-hidden="true"><TokenFigure index={number - 1} /></span>
              <span className="panel__auction-name">{participantPlayer.name}</span>
              <span className="panel__auction-cash">{money(participantPlayer.cash)}</span>
              <strong>{participant.status === 'dropped' ? ui.panel.withdrawn : participant.playerId === auction.highestBidderId ? ui.panel.leading : ui.panel.inAuction}</strong>
            </li>
          })}
        </ol>
      </section>
    </section>
  )
}
