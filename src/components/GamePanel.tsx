import { useEffect, useState } from 'react'
import { SPACES, mortgageInterest, mortgageValue, unmortgageCost } from '../board/spaces'
import { HOUSE_COST_BY_GROUP } from '../game/rents'
import { JAIL_BAIL, MAX_JAIL_ATTEMPTS, MAX_HOUSES, MAX_HOTELS, availableHouseSupply, availableHotelSupply, calculateFinalStandings, jailAttemptsLeft, ownedBy, sellBuilding } from '../game/rules'
import type { Debt, GameState } from '../game/state'

type GamePanelProps = {
  game: GameState
  spaceName: string
  isBankAuction?: boolean
  canBuy: boolean
  canPayBail: boolean
  canPayDebt: boolean
  canUseJailCard: boolean
  onRoll: () => void
  onPayBail: () => void
  onPayDebt: () => void
  onDeclareBankruptcy: () => void
  onUseJailCard: () => void
  onRollForDoubles: () => void
  onBuy: () => void
  onPass: () => void
  onAuctionBid: (playerId: number, amount: number) => void
  onAuctionDropOut: (playerId: number) => void
  onEndTurn: () => void
  onMortgage: (index: number) => void
  onUnmortgage: (index: number) => void
  onBuildHouse: (index: number) => void
  onBuildHotel: (index: number) => void
  onSellBuilding: (index: number) => void
  onNewGame: () => void
  onRestart: () => void
}

export default function GamePanel({
  game,
  spaceName,
  isBankAuction = false,
  canBuy,
  canPayBail,
  canPayDebt,
  canUseJailCard,
  onRoll,
  onPayBail,
  onPayDebt,
  onDeclareBankruptcy,
  onUseJailCard,
  onRollForDoubles,
  onBuy,
  onPass,
  onAuctionBid,
  onAuctionDropOut,
  onEndTurn,
  onMortgage,
  onUnmortgage,
  onBuildHouse,
  onBuildHotel,
  onSellBuilding,
  onNewGame,
  onRestart,
}: GamePanelProps) {
  const [confirmBankruptcy, setConfirmBankruptcy] = useState(false)
  const [confirmRestart, setConfirmRestart] = useState(false)
  const [auctionBid, setAuctionBid] = useState('')
  const space = SPACES[game.players[game.current].position] ?? SPACES[0]
  const auction = game.phase === 'auction' ? game.auction : null
  const auctionProperty = auction ? SPACES[auction.propertyIndex] : null
  const auctionBidder = auction?.currentBidderId === null || !auction
    ? undefined
    : game.players.find((player) => player.id === auction.currentBidderId)
  const auctionLeader = auction?.highestBidderId === null || !auction
    ? undefined
    : game.players.find((player) => player.id === auction.highestBidderId)
  const nextAuctionParticipant = auction && auction.currentBidderId !== null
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
  const auctionPropertyMortgaged = auction ? game.mortgaged.includes(auction.propertyIndex) : false
  const auctionMortgageInterest = auctionProperty && auctionPropertyMortgaged &&
    (auctionProperty.type === 'property' || auctionProperty.type === 'railroad' || auctionProperty.type === 'utility')
    ? mortgageInterest(auctionProperty)
    : 0
  useEffect(() => {
    setAuctionBid(String((auction?.currentBid ?? 0) + 1))
  }, [auction?.currentBid, auction?.currentBidderId])
  const price = 'price' in space ? space.price : 0
  const playerName = (id: number | null) => id === null
    ? 'Bank'
    : game.players.find((player) => player.id === id)?.name ?? 'Unknown player'
  const paymentQueue: Debt[] = game.debt
    ? [game.debt, ...game.pendingPayments]
    : []
  const finalStandings = game.phase === 'gameOver' ? calculateFinalStandings(game) : []
  const transferredMortgages = game.bankruptcySummary?.creditorName
    ? game.bankruptcySummary.properties.map((name) => SPACES.findIndex((candidate) => candidate.name === name))
        .filter((index) => index >= 0 && game.mortgaged.includes(index) && game.owners[index] !== undefined)
    : []
  const transferInterest = transferredMortgages.reduce((total, index) => {
    const candidate = SPACES[index]
    return candidate.type === 'property' || candidate.type === 'railroad' || candidate.type === 'utility'
      ? total + mortgageInterest(candidate)
      : total
  }, 0)
  const propertyManager = game.phase === 'debt'
    ? game.players.find((player) => player.id === game.debt?.debtorId)
    : game.players[game.current]
  const manageableProperties = propertyManager && ['jail', 'roll', 'decision', 'endTurn', 'debt'].includes(game.phase)
    ? ownedBy(game.owners, propertyManager.id).filter((index) => {
        const space = SPACES[index]
        return space.type === 'property' || space.type === 'railroad' || space.type === 'utility'
      })
    : []

  return (
    <div className="panel">
      <p className="panel__turn">
        <span className="token" style={{ background: game.players[game.current].color }} aria-hidden="true" />{' '}
        <strong>{game.players[game.current].name}</strong>'s turn
        {game.dice && (
          <span className="panel__dice" aria-label={`Dice: ${game.dice[0]} and ${game.dice[1]}`}>
            {' '}🎲 {game.dice[0]} + {game.dice[1]} = {game.dice[0] + game.dice[1]}
            {game.dice[0] === game.dice[1] && ' (doubles)'}
          </span>
        )}
      </p>
      <p className="panel__message" role="status" aria-live="polite" aria-atomic="true">{game.message}</p>
      {game.phase !== 'gameOver' && (
        <div className="panel__restart">
          {confirmRestart ? (
            <section role="alertdialog" aria-modal="true" aria-labelledby="restart-heading" aria-describedby="restart-description">
              <h2 id="restart-heading">Restart game?</h2>
              <p id="restart-description">The current game will be discarded and cannot be recovered. You will return to a fresh setup screen.</p>
              <button type="button" onClick={onRestart}>Confirm restart</button>
              <button type="button" onClick={() => setConfirmRestart(false)}>Cancel</button>
            </section>
          ) : (
            <button type="button" onClick={() => setConfirmRestart(true)}>Restart</button>
          )}
        </div>
      )}
      {game.phase === 'gameOver' && (
        <section className="panel__game-over" role="status" aria-labelledby="winner-heading">
          <h2 id="winner-heading">Game over</h2>
          <p className="panel__winner"><strong>{playerName(game.winnerId)} wins!</strong></p>
          <h3>Final standings</h3>
          <div className="panel__standings-scroll">
            <table className="panel__standings">
              <caption>Final player standings and net worth</caption>
              <thead>
                <tr>
                  <th scope="col">#</th>
                  <th scope="col">Player</th>
                  <th scope="col">Status</th>
                  <th scope="col">Cash</th>
                  <th scope="col">Property value</th>
                  <th scope="col">Net worth</th>
                </tr>
              </thead>
              <tbody>
                {finalStandings.map((standing, index) => (
                  <tr key={standing.playerId} className={standing.playerId === game.winnerId ? 'is-winner' : undefined}>
                    <td>{index + 1}</td>
                    <th scope="row">{standing.playerName}</th>
                    <td>{standing.bankrupt ? 'Bankrupt' : 'Winner'}</td>
                    <td>${standing.cash.toLocaleString()}</td>
                    <td>${standing.propertyValue.toLocaleString()}</td>
                    <td><strong>${standing.netWorth.toLocaleString()}</strong></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button type="button" className="panel__new-game" onClick={onNewGame}>New game</button>
        </section>
      )}
      {game.bankruptcySummary && (
        <section className="panel__debt panel__bankruptcy" role="status" aria-labelledby="bankruptcy-summary-heading">
          <h2 id="bankruptcy-summary-heading">Bankruptcy: {game.bankruptcySummary.debtorName}</h2>
          <p><strong>Creditor:</strong> {game.bankruptcySummary.creditorName ?? 'Bank'}</p>
          {game.bankruptcySummary.creditorName ? (
            <>
              <p><strong>Cash transferred:</strong> ${game.bankruptcySummary.cash}</p>
              <p><strong>Building liquidation proceeds:</strong> ${game.bankruptcySummary.buildingProceeds}</p>
              <p><strong>Properties transferred ({game.bankruptcySummary.properties.length}):</strong> {game.bankruptcySummary.properties.length ? game.bankruptcySummary.properties.join(', ') : 'None'}</p>
              {transferredMortgages.length > 0 && (
                <p role="note">The new owner is immediately charged ${transferInterest} in 10% mortgage interest by the bank; any unpaid amount becomes a bank debt. These properties remain mortgaged, and later unmortgaging costs the mortgage value plus 10% interest.</p>
              )}
              <p><strong>Get Out of Jail Free cards transferred ({game.bankruptcySummary.jailFreeCards.length}):</strong> {game.bankruptcySummary.jailFreeCards.length ? game.bankruptcySummary.jailFreeCards.map((deck) => deck === 'chance' ? 'Chance' : 'Community Chest').join(', ') : 'None'}</p>
            </>
          ) : (
            <>
              {game.bankruptcySummary.buildingProceeds > 0 && <p><strong>Buildings liquidated:</strong> ${game.bankruptcySummary.buildingProceeds} returned to the bank.</p>}
              <p>The debtor leaves the game; properties are released and Jail Free cards return to their decks.</p>
            </>
          )}
        </section>
      )}
      {game.lastCard && (
        <div className={`card-draw card-draw--${game.lastCard.deck}`} role="status">
          <strong className="card-draw__deck">
            {game.lastCard.deck === 'chance' ? 'Chance' : 'Community Chest'}
          </strong>
          <p className="card-draw__text">{game.lastCard.text}</p>
          <p className="card-draw__outcome">{game.lastCard.outcome}</p>
        </div>
      )}
      {game.phase === 'jail' && (
        <p className="panel__jail" role="status">
          🔒 In Jail — bail ${JAIL_BAIL}; {jailAttemptsLeft(game.players[game.current])} of {MAX_JAIL_ATTEMPTS} doubles
          attempts remaining. Failing the last attempt costs ${JAIL_BAIL} and you move by that roll.
        </p>
      )}
      {game.phase === 'auction' && auction && auctionProperty && (
        <section className="panel__auction" aria-labelledby="auction-heading" data-auction-kind={isBankAuction ? 'bankruptcy' : 'declined-property'}>
          <h2 id="auction-heading">{isBankAuction ? 'Bankruptcy property auction' : 'Property auction'}</h2>
          {isBankAuction && (
            <p className="panel__auction-queue" role="status">
              Bank auction {game.bankAuctionQueue?.propertyIndices.length === 0
                ? '— final property in this queue'
                : '— more properties will be auctioned after this one'}
              {game.bankAuctionQueue && game.bankAuctionQueue.propertyIndices.length > 0 &&
                ` (${game.bankAuctionQueue.propertyIndices.length} remaining)`}
            </p>
          )}
          <p className="panel__auction-property"><strong>{auctionProperty.name}</strong>
            {'price' in auctionProperty && <span> Listed price: ${auctionProperty.price}</span>}
          </p>
          <p className="panel__auction-mortgage" aria-live="polite">
            {auctionPropertyMortgaged
              ? <>Mortgage retained on transfer. Winner must immediately pay ${auctionMortgageInterest.toLocaleString()} interest to the bank.</>
              : 'No mortgage on this property.'}
          </p>
          <dl className="panel__auction-summary">
            <div><dt>Current offer</dt><dd>${auction.currentBid.toLocaleString()}</dd></div>
            <div><dt>Leading bidder</dt><dd>{auctionLeader ? auctionLeader.name : 'No bids yet'}</dd></div>
            <div><dt>Current participant</dt><dd>{auctionBidder?.name ?? 'Auction complete'}</dd></div>
            <div><dt>Next participant</dt><dd>{nextAuctionParticipant?.name ?? '—'}</dd></div>
            <div><dt>Available cash</dt><dd>{auctionBidder ? '$' + auctionBidder.cash.toLocaleString() : '—'}</dd></div>
          </dl>
          {auctionBidder ? (
            <>
              <form className="panel__auction-form" onSubmit={(event) => {
                event.preventDefault()
                const amount = Number(auctionBid)
                if (Number.isSafeInteger(amount) && amount > auction.currentBid && amount > 0 && amount <= auctionBidder.cash) {
                  onAuctionBid(auctionBidder.id, amount)
                }
              }}>
                <label htmlFor="auction-bid">Your offer (minimum ${auction.currentBid + 1}; maximum ${auctionBidder.cash})</label>
                <input id="auction-bid" name="bid" type="number" inputMode="numeric" min={auction.currentBid + 1}
                  max={auctionBidder.cash} step="1" required value={auctionBid}
                  onChange={(event) => setAuctionBid(event.target.value)} />
                <button type="submit" disabled={!Number.isSafeInteger(Number(auctionBid)) || Number(auctionBid) <= auction.currentBid || Number(auctionBid) > auctionBidder.cash}>
                  Raise offer
                </button>
                <button type="button" className="panel__auction-drop" onClick={() => onAuctionDropOut(auctionBidder.id)}>
                  Drop out
                </button>
              </form>
              <p className="panel__auction-hint">Pass the device to {auctionBidder.name} before choosing an action.</p>
            </>
          ) : (
            <p role="status">The auction has no remaining bidder actions.</p>
          )}
          <details className="panel__auction-participants">
            <summary>Participants and status</summary>
            <ol>
              {auction.participants.map((participant) => {
                const participantPlayer = game.players.find((player) => player.id === participant.playerId)
                if (!participantPlayer) return null
                return <li key={participant.playerId}>
                  <span>{participantPlayer.name} — ${participantPlayer.cash.toLocaleString()}</span>
                  <strong>{participant.status === 'dropped' ? 'Withdrawn' : participant.playerId === auction.highestBidderId ? 'Leading' : 'In auction'}</strong>
                </li>
              })}
            </ol>
          </details>
        </section>
      )}
      {game.phase === 'debt' && game.debt && (
        <section className="panel__debt" role="alert" aria-labelledby="debt-heading">
          <h2 id="debt-heading">Payment required</h2>
          <div className="panel__next-action" aria-live="polite">
            <p><strong>Next player required to act:</strong></p>
            <p>
              <span className="token" style={{ background: game.players.find((player) => player.id === game.debt?.debtorId)?.color }} aria-hidden="true" />{' '}
              <strong>{playerName(game.debt.debtorId)}</strong> must resolve the outstanding payment now.
            </p>
          </div>
          <p><strong>Interrupted turn:</strong> {playerName(game.players[game.current].id)} — play resumes after the full queue is resolved.</p>
          <p><strong>Debtor:</strong> {playerName(game.debt.debtorId)}</p>
          <p><strong>Creditor:</strong> {playerName(game.debt.creditorId)}</p>
          <p className="panel__debt-amount"><strong>Outstanding amount:</strong> ${game.debt.amount}</p>
          <div className="panel__payment-queue" aria-label="Ordered remaining payment queue">
            <h3>Remaining payment queue ({paymentQueue.length})</h3>
            <ol>
              {paymentQueue.map((payment, index) => (
                <li key={index} aria-current={index === 0 ? 'step' : undefined}>
                  <span className="panel__queue-position">{index === 0 ? 'Next' : `#${index + 1}`}</span>
                  <span>
                    <strong>{playerName(payment.debtorId)}</strong> pays {playerName(payment.creditorId)} — ${payment.amount}
                    {index === 0 && <span className="panel__queue-current"> (current obligation)</span>}
                  </span>
                </li>
              ))}
            </ol>
          </div>
          <div className="panel__debt-actions" aria-label="Debt resolution actions">
            <button onClick={onPayDebt} disabled={!canPayDebt} title={canPayDebt ? undefined : 'The debtor does not have enough cash to settle this debt'}>
              Settle debt — ${game.debt.amount}
            </button>
            {!canPayDebt && (
              confirmBankruptcy ? (
                <div role="group" aria-label="Confirm bankruptcy">
                  <p>
                    {game.debt.creditorId === null
                      ? "Declare bankruptcy to the bank? Your properties will be released and you will leave the game."
                      : `Declare bankruptcy to ${playerName(game.debt.creditorId)}? Your remaining cash, properties and Get Out of Jail Free cards will be transferred to them, and you will leave the game.`}
                    {' '}This cannot be undone.
                  </p>
                  <button onClick={() => { onDeclareBankruptcy(); setConfirmBankruptcy(false) }}>Confirm bankruptcy</button>
                  <button onClick={() => setConfirmBankruptcy(false)}>Cancel</button>
                </div>
              ) : (
                <button onClick={() => setConfirmBankruptcy(true)}>Declare bankruptcy…</button>
              )
            )}
          </div>
        </section>
      )}
      <div className="panel__actions">        {game.phase === 'jail' && (
          <>
            <button onClick={onPayBail} disabled={!canPayBail} title={canPayBail ? undefined : 'Not enough cash'}>
              Pay ${JAIL_BAIL} bail
            </button>
            {canUseJailCard && <button onClick={onUseJailCard}>Use Get Out of Jail Free card</button>}
            <button onClick={onRollForDoubles}>Roll for doubles</button>
          </>
        )}
        {game.phase === 'roll' && (
          <button onClick={onRoll}>{game.doublesCount > 0 ? 'Roll again' : 'Roll dice'}</button>
        )}
        {game.phase === 'decision' && (
          <>
            <button onClick={onBuy} disabled={!canBuy} title={canBuy ? undefined : 'Not enough cash'}>
              Buy {spaceName} (${price})
            </button>
            <button onClick={onPass}>Pass</button>
          </>
        )}
        {game.phase === 'endTurn' && <button onClick={onEndTurn}>End turn</button>}
      </div>
      {propertyManager && ['jail', 'roll', 'decision', 'endTurn', 'debt'].includes(game.phase) && (
        <section className="panel__properties" aria-labelledby="manage-properties-heading">
          <h2 id="manage-properties-heading">Manage properties — {propertyManager.name}</h2>
          <p>Bank house supply: {availableHouseSupply(game)} of {MAX_HOUSES} available</p>
          <p>Bank hotel supply: {availableHotelSupply(game)} of {MAX_HOTELS} available</p>
          {manageableProperties.length === 0 ? (
            <p>No purchasable properties owned.</p>
          ) : (
            <ul>
              {manageableProperties.map((index) => {
                const space = SPACES[index]
                if (space.type !== 'property' && space.type !== 'railroad' && space.type !== 'utility') return null
                const mortgaged = game.mortgaged.includes(index)
                const isOwnTurnBuildPhase = ['jail', 'roll', 'decision', 'endTurn'].includes(game.phase) &&
                  propertyManager.id === game.players[game.current]?.id
                const hasDevelopment = Object.hasOwn(game.buildings, index)
                const development = game.buildings[index] ?? 0
                const developmentLevel = typeof development === 'number' ? development : 4
                const groupProperties = space.type === 'property'
                  ? SPACES.map((candidate, candidateIndex) => ({ candidate, candidateIndex }))
                      .filter(({ candidate }) => candidate.type === 'property' && candidate.group === space.group)
                  : []
                const groupLevels = groupProperties.map(({ candidateIndex }) => {
                  const level = game.buildings[candidateIndex] ?? 0
                  return typeof level === 'number' ? level : 4
                })
                const nextGroupLevels = groupLevels.map((level, groupIndex) =>
                  groupProperties[groupIndex].candidateIndex === index ? developmentLevel + 1 : level,
                )
                const houseCost = space.type === 'property' ? HOUSE_COST_BY_GROUP[space.group] : 0
                const groupIsBuildable = groupProperties.length > 0 && groupProperties.every(({ candidateIndex }) =>
                  game.owners[candidateIndex] === propertyManager.id && !game.mortgaged.includes(candidateIndex),
                )
                const canBuildHouse = space.type === 'property' && isOwnTurnBuildPhase &&
                  !propertyManager.bankrupt && groupIsBuildable &&
                  developmentLevel < 4 &&
                  groupLevels.every((level) => Number.isInteger(level) && level >= 0 && level <= 4) &&
                  Math.max(...nextGroupLevels) - Math.min(...nextGroupLevels) <= 1 &&
                  propertyManager.cash >= houseCost && availableHouseSupply(game) > 0
                const buildDisabledReason = !isOwnTurnBuildPhase
                  ? 'Houses can only be built during your own turn'
                  : !groupIsBuildable
                    ? 'You must own every property in the colour group and none may be mortgaged'
                    : developmentLevel >= 4
                      ? 'This property already has four houses'
                      : availableHouseSupply(game) < 1
                        ? 'The bank has no houses available'
                        : propertyManager.cash < houseCost
                          ? 'Not enough cash to build a house'
                          : Math.max(...nextGroupLevels) - Math.min(...nextGroupLevels) > 1
                            ? 'Build evenly across the colour group'
                            : undefined
                const groupFullyDeveloped = groupProperties.length > 0 && groupProperties.every(({ candidateIndex }) => {
                  const level = game.buildings[candidateIndex]
                  return level === 4 || level === 'hotel'
                })
                const canBuildHotel = space.type === 'property' && isOwnTurnBuildPhase &&
                  !propertyManager.bankrupt && development === 4 && groupFullyDeveloped &&
                  groupIsBuildable && propertyManager.cash >= houseCost && availableHotelSupply(game) > 0
                const hotelDisabledReason = !isOwnTurnBuildPhase
                  ? 'Hotels can only be built during your own turn'
                  : !groupIsBuildable
                    ? 'You must own every property in the colour group and none may be mortgaged'
                    : !groupFullyDeveloped
                      ? 'Every street in the colour group must have four houses or a hotel'
                      : development === 'hotel'
                        ? 'This property already has a hotel'
                        : availableHotelSupply(game) < 1
                          ? 'The bank has no hotels available'
                          : propertyManager.cash < houseCost
                            ? 'Not enough cash to build a hotel'
                            : undefined
                const debtActionAllowed = game.phase !== 'debt' || Boolean(
                  game.debt &&
                  Number.isFinite(game.debt.amount) &&
                  game.debt.amount > 0 &&
                  (game.debt.creditorId === null || game.players.some((player) =>
                    player.id === game.debt?.creditorId && !player.bankrupt && player.id !== propertyManager.id,
                  )),
                )
                const mortgagePhaseAllowed = ['roll', 'endTurn', 'debt'].includes(game.phase)
                const groupHasBuildings = space.type === 'property' && groupProperties.some(({ candidateIndex }) =>
                  Object.hasOwn(game.buildings, candidateIndex),
                )
                const canMortgage = mortgagePhaseAllowed && !propertyManager.bankrupt && !mortgaged &&
                  !groupHasBuildings && debtActionAllowed
                const canSellBuilding = game.phase === 'debt' && space.type === 'property' &&
                  hasDevelopment && !propertyManager.bankrupt && debtActionAllowed &&
                  sellBuilding(game, index) !== game
                const releaseCost = unmortgageCost(space)
                const canUnmortgage = !propertyManager.bankrupt && mortgaged &&
                  propertyManager.cash >= releaseCost && debtActionAllowed
                return (
                  <li key={index}>
                    <div>
                      <strong>{space.name}</strong>
                      <span>Purchase price: ${space.price}</span>
                      <span>Mortgage value: ${mortgageValue(space)}</span>
                      <span>Status: {mortgaged ? 'Mortgaged' : 'Not mortgaged'}</span>
                      {mortgaged && <span>Unmortgage cost: ${releaseCost}</span>}
                    </div>
                    {space.type === 'property' && (
                      <>
                        <span>Development: {development === 'hotel' ? 'Hotel' : String(development) + ' of 4 houses'}</span>
                        <span>House cost: ${houseCost}</span>
                        <span>Hotel upgrade cost: ${houseCost}</span>
                        <button type="button" onClick={() => onBuildHouse(index)} disabled={!canBuildHouse}
                          title={canBuildHouse ? undefined : buildDisabledReason}>
                          Build house — ${houseCost}
                        </button>
                        <button type="button" onClick={() => onBuildHotel(index)} disabled={!canBuildHotel}
                          title={canBuildHotel ? undefined : hotelDisabledReason}>
                          Build hotel — ${houseCost}
                        </button>
                        {game.phase === 'debt' && hasDevelopment && (
                          <button type="button" onClick={() => onSellBuilding(index)} disabled={!canSellBuilding}
                            title={canSellBuilding ? undefined : 'This building cannot be sold in the current debt state'}>
                            Sell building — ${Math.floor(houseCost / 2)}
                          </button>
                        )}
                      </>
                    )}
                    {mortgaged ? (
                      <button type="button" onClick={() => onUnmortgage(index)} disabled={!canUnmortgage}
                        title={canUnmortgage ? undefined : !debtActionAllowed ? 'Unmortgaging is not allowed in the current debt state' : 'Not enough cash to unmortgage'}>
                        Unmortgage — ${releaseCost}
                      </button>
                    ) : (
                      <button type="button" onClick={() => onMortgage(index)} disabled={!canMortgage}>Mortgage</button>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      )}
      <ul className="panel__players">
        {game.players.map((p) => {
          const owned = ownedBy(game.owners, p.id)
          const owed = paymentQueue
            .filter((payment) => payment.debtorId === p.id)
            .reduce((total, payment) => total + payment.amount, 0)
          return (
            <li key={p.id} className={p.id === game.current ? 'is-current' : undefined}>
              <span className="token" style={{ background: p.color }} aria-hidden="true" />{' '}
              <strong>{p.name}</strong> — ${p.cash}{p.bankrupt && <span className="panel__debt"> (Bankrupt)</span>}
              {p.inJail && (
                <span className="panel__jail">
                  {' '}🔒 In Jail ({jailAttemptsLeft(p)} attempts left)
                </span>
              )}
              {p.jailFreeCards.length > 0 && (
                <span title="Get Out of Jail Free"> 🎟️ ×{p.jailFreeCards.length}</span>
              )}
              {owed > 0 && <span className="panel__debt"> (owes ${owed} in queued payments)</span>}
              {game.phase === 'debt' && game.debt?.debtorId === p.id && <span className="panel__next-action"> (must act now)</span>}
              <div className="panel__owned">
                {owned.length === 0 ? 'No properties' : owned.map((i) => SPACES[i].name).join(', ')}
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
 + auctionBidder.cash.toLocaleString() : '—'}</dd></div>
          </dl>
          {auctionBidder ? (
            <>
              <form className="panel__auction-form" onSubmit={(event) => {
                event.preventDefault()
                const amount = Number(auctionBid)
                if (Number.isSafeInteger(amount) && amount > auction.currentBid && amount > 0 && amount <= auctionBidder.cash) {
                  onAuctionBid(auctionBidder.id, amount)
                }
              }}>
                <label htmlFor="auction-bid">Your offer (minimum ${auction.currentBid + 1}; maximum ${auctionBidder.cash})</label>
                <input id="auction-bid" name="bid" type="number" inputMode="numeric" min={auction.currentBid + 1}
                  max={auctionBidder.cash} step="1" required value={auctionBid}
                  onChange={(event) => setAuctionBid(event.target.value)} />
                <button type="submit" disabled={!Number.isSafeInteger(Number(auctionBid)) || Number(auctionBid) <= auction.currentBid || Number(auctionBid) > auctionBidder.cash}>
                  Raise offer
                </button>
                <button type="button" className="panel__auction-drop" onClick={() => onAuctionDropOut(auctionBidder.id)}>
                  Drop out
                </button>
              </form>
              <p className="panel__auction-hint">Pass the device to {auctionBidder.name} before choosing an action.</p>
            </>
          ) : (
            <p role="status">The auction has no remaining bidder actions.</p>
          )}
          <details className="panel__auction-participants">
            <summary>Participants and status</summary>
            <ol>
              {auction.participants.map((participant) => {
                const participantPlayer = game.players.find((player) => player.id === participant.playerId)
                if (!participantPlayer) return null
                return <li key={participant.playerId}>
                  <span>{participantPlayer.name} — ${participantPlayer.cash.toLocaleString()}</span>
                  <strong>{participant.status === 'dropped' ? 'Withdrawn' : participant.playerId === auction.highestBidderId ? 'Leading' : 'In auction'}</strong>
                </li>
              })}
            </ol>
          </details>
        </section>
      )}
      {game.phase === 'debt' && game.debt && (
        <section className="panel__debt" role="alert" aria-labelledby="debt-heading">
          <h2 id="debt-heading">Payment required</h2>
          <div className="panel__next-action" aria-live="polite">
            <p><strong>Next player required to act:</strong></p>
            <p>
              <span className="token" style={{ background: game.players.find((player) => player.id === game.debt?.debtorId)?.color }} aria-hidden="true" />{' '}
              <strong>{playerName(game.debt.debtorId)}</strong> must resolve the outstanding payment now.
            </p>
          </div>
          <p><strong>Interrupted turn:</strong> {playerName(game.players[game.current].id)} — play resumes after the full queue is resolved.</p>
          <p><strong>Debtor:</strong> {playerName(game.debt.debtorId)}</p>
          <p><strong>Creditor:</strong> {playerName(game.debt.creditorId)}</p>
          <p className="panel__debt-amount"><strong>Outstanding amount:</strong> ${game.debt.amount}</p>
          <div className="panel__payment-queue" aria-label="Ordered remaining payment queue">
            <h3>Remaining payment queue ({paymentQueue.length})</h3>
            <ol>
              {paymentQueue.map((payment, index) => (
                <li key={index} aria-current={index === 0 ? 'step' : undefined}>
                  <span className="panel__queue-position">{index === 0 ? 'Next' : `#${index + 1}`}</span>
                  <span>
                    <strong>{playerName(payment.debtorId)}</strong> pays {playerName(payment.creditorId)} — ${payment.amount}
                    {index === 0 && <span className="panel__queue-current"> (current obligation)</span>}
                  </span>
                </li>
              ))}
            </ol>
          </div>
          <div className="panel__debt-actions" aria-label="Debt resolution actions">
            <button onClick={onPayDebt} disabled={!canPayDebt} title={canPayDebt ? undefined : 'The debtor does not have enough cash to settle this debt'}>
              Settle debt — ${game.debt.amount}
            </button>
            {!canPayDebt && (
              confirmBankruptcy ? (
                <div role="group" aria-label="Confirm bankruptcy">
                  <p>
                    {game.debt.creditorId === null
                      ? "Declare bankruptcy to the bank? Your properties will be released and you will leave the game."
                      : `Declare bankruptcy to ${playerName(game.debt.creditorId)}? Your remaining cash, properties and Get Out of Jail Free cards will be transferred to them, and you will leave the game.`}
                    {' '}This cannot be undone.
                  </p>
                  <button onClick={() => { onDeclareBankruptcy(); setConfirmBankruptcy(false) }}>Confirm bankruptcy</button>
                  <button onClick={() => setConfirmBankruptcy(false)}>Cancel</button>
                </div>
              ) : (
                <button onClick={() => setConfirmBankruptcy(true)}>Declare bankruptcy…</button>
              )
            )}
          </div>
        </section>
      )}
      <div className="panel__actions">        {game.phase === 'jail' && (
          <>
            <button onClick={onPayBail} disabled={!canPayBail} title={canPayBail ? undefined : 'Not enough cash'}>
              Pay ${JAIL_BAIL} bail
            </button>
            {canUseJailCard && <button onClick={onUseJailCard}>Use Get Out of Jail Free card</button>}
            <button onClick={onRollForDoubles}>Roll for doubles</button>
          </>
        )}
        {game.phase === 'roll' && (
          <button onClick={onRoll}>{game.doublesCount > 0 ? 'Roll again' : 'Roll dice'}</button>
        )}
        {game.phase === 'decision' && (
          <>
            <button onClick={onBuy} disabled={!canBuy} title={canBuy ? undefined : 'Not enough cash'}>
              Buy {spaceName} (${price})
            </button>
            <button onClick={onPass}>Pass</button>
          </>
        )}
        {game.phase === 'endTurn' && <button onClick={onEndTurn}>End turn</button>}
      </div>
      {propertyManager && ['jail', 'roll', 'decision', 'endTurn', 'debt'].includes(game.phase) && (
        <section className="panel__properties" aria-labelledby="manage-properties-heading">
          <h2 id="manage-properties-heading">Manage properties — {propertyManager.name}</h2>
          <p>Bank house supply: {availableHouseSupply(game)} of {MAX_HOUSES} available</p>
          <p>Bank hotel supply: {availableHotelSupply(game)} of {MAX_HOTELS} available</p>
          {manageableProperties.length === 0 ? (
            <p>No purchasable properties owned.</p>
          ) : (
            <ul>
              {manageableProperties.map((index) => {
                const space = SPACES[index]
                if (space.type !== 'property' && space.type !== 'railroad' && space.type !== 'utility') return null
                const mortgaged = game.mortgaged.includes(index)
                const isOwnTurnBuildPhase = ['jail', 'roll', 'decision', 'endTurn'].includes(game.phase) &&
                  propertyManager.id === game.players[game.current]?.id
                const hasDevelopment = Object.hasOwn(game.buildings, index)
                const development = game.buildings[index] ?? 0
                const developmentLevel = typeof development === 'number' ? development : 4
                const groupProperties = space.type === 'property'
                  ? SPACES.map((candidate, candidateIndex) => ({ candidate, candidateIndex }))
                      .filter(({ candidate }) => candidate.type === 'property' && candidate.group === space.group)
                  : []
                const groupLevels = groupProperties.map(({ candidateIndex }) => {
                  const level = game.buildings[candidateIndex] ?? 0
                  return typeof level === 'number' ? level : 4
                })
                const nextGroupLevels = groupLevels.map((level, groupIndex) =>
                  groupProperties[groupIndex].candidateIndex === index ? developmentLevel + 1 : level,
                )
                const houseCost = space.type === 'property' ? HOUSE_COST_BY_GROUP[space.group] : 0
                const groupIsBuildable = groupProperties.length > 0 && groupProperties.every(({ candidateIndex }) =>
                  game.owners[candidateIndex] === propertyManager.id && !game.mortgaged.includes(candidateIndex),
                )
                const canBuildHouse = space.type === 'property' && isOwnTurnBuildPhase &&
                  !propertyManager.bankrupt && groupIsBuildable &&
                  developmentLevel < 4 &&
                  groupLevels.every((level) => Number.isInteger(level) && level >= 0 && level <= 4) &&
                  Math.max(...nextGroupLevels) - Math.min(...nextGroupLevels) <= 1 &&
                  propertyManager.cash >= houseCost && availableHouseSupply(game) > 0
                const buildDisabledReason = !isOwnTurnBuildPhase
                  ? 'Houses can only be built during your own turn'
                  : !groupIsBuildable
                    ? 'You must own every property in the colour group and none may be mortgaged'
                    : developmentLevel >= 4
                      ? 'This property already has four houses'
                      : availableHouseSupply(game) < 1
                        ? 'The bank has no houses available'
                        : propertyManager.cash < houseCost
                          ? 'Not enough cash to build a house'
                          : Math.max(...nextGroupLevels) - Math.min(...nextGroupLevels) > 1
                            ? 'Build evenly across the colour group'
                            : undefined
                const groupFullyDeveloped = groupProperties.length > 0 && groupProperties.every(({ candidateIndex }) => {
                  const level = game.buildings[candidateIndex]
                  return level === 4 || level === 'hotel'
                })
                const canBuildHotel = space.type === 'property' && isOwnTurnBuildPhase &&
                  !propertyManager.bankrupt && development === 4 && groupFullyDeveloped &&
                  groupIsBuildable && propertyManager.cash >= houseCost && availableHotelSupply(game) > 0
                const hotelDisabledReason = !isOwnTurnBuildPhase
                  ? 'Hotels can only be built during your own turn'
                  : !groupIsBuildable
                    ? 'You must own every property in the colour group and none may be mortgaged'
                    : !groupFullyDeveloped
                      ? 'Every street in the colour group must have four houses or a hotel'
                      : development === 'hotel'
                        ? 'This property already has a hotel'
                        : availableHotelSupply(game) < 1
                          ? 'The bank has no hotels available'
                          : propertyManager.cash < houseCost
                            ? 'Not enough cash to build a hotel'
                            : undefined
                const debtActionAllowed = game.phase !== 'debt' || Boolean(
                  game.debt &&
                  Number.isFinite(game.debt.amount) &&
                  game.debt.amount > 0 &&
                  (game.debt.creditorId === null || game.players.some((player) =>
                    player.id === game.debt?.creditorId && !player.bankrupt && player.id !== propertyManager.id,
                  )),
                )
                const mortgagePhaseAllowed = ['roll', 'endTurn', 'debt'].includes(game.phase)
                const groupHasBuildings = space.type === 'property' && groupProperties.some(({ candidateIndex }) =>
                  Object.hasOwn(game.buildings, candidateIndex),
                )
                const canMortgage = mortgagePhaseAllowed && !propertyManager.bankrupt && !mortgaged &&
                  !groupHasBuildings && debtActionAllowed
                const canSellBuilding = game.phase === 'debt' && space.type === 'property' &&
                  hasDevelopment && !propertyManager.bankrupt && debtActionAllowed &&
                  sellBuilding(game, index) !== game
                const releaseCost = unmortgageCost(space)
                const canUnmortgage = !propertyManager.bankrupt && mortgaged &&
                  propertyManager.cash >= releaseCost && debtActionAllowed
                return (
                  <li key={index}>
                    <div>
                      <strong>{space.name}</strong>
                      <span>Purchase price: ${space.price}</span>
                      <span>Mortgage value: ${mortgageValue(space)}</span>
                      <span>Status: {mortgaged ? 'Mortgaged' : 'Not mortgaged'}</span>
                      {mortgaged && <span>Unmortgage cost: ${releaseCost}</span>}
                    </div>
                    {space.type === 'property' && (
                      <>
                        <span>Development: {development === 'hotel' ? 'Hotel' : String(development) + ' of 4 houses'}</span>
                        <span>House cost: ${houseCost}</span>
                        <span>Hotel upgrade cost: ${houseCost}</span>
                        <button type="button" onClick={() => onBuildHouse(index)} disabled={!canBuildHouse}
                          title={canBuildHouse ? undefined : buildDisabledReason}>
                          Build house — ${houseCost}
                        </button>
                        <button type="button" onClick={() => onBuildHotel(index)} disabled={!canBuildHotel}
                          title={canBuildHotel ? undefined : hotelDisabledReason}>
                          Build hotel — ${houseCost}
                        </button>
                        {game.phase === 'debt' && hasDevelopment && (
                          <button type="button" onClick={() => onSellBuilding(index)} disabled={!canSellBuilding}
                            title={canSellBuilding ? undefined : 'This building cannot be sold in the current debt state'}>
                            Sell building — ${Math.floor(houseCost / 2)}
                          </button>
                        )}
                      </>
                    )}
                    {mortgaged ? (
                      <button type="button" onClick={() => onUnmortgage(index)} disabled={!canUnmortgage}
                        title={canUnmortgage ? undefined : !debtActionAllowed ? 'Unmortgaging is not allowed in the current debt state' : 'Not enough cash to unmortgage'}>
                        Unmortgage — ${releaseCost}
                      </button>
                    ) : (
                      <button type="button" onClick={() => onMortgage(index)} disabled={!canMortgage}>Mortgage</button>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      )}
      <ul className="panel__players">
        {game.players.map((p) => {
          const owned = ownedBy(game.owners, p.id)
          const owed = paymentQueue
            .filter((payment) => payment.debtorId === p.id)
            .reduce((total, payment) => total + payment.amount, 0)
          return (
            <li key={p.id} className={p.id === game.current ? 'is-current' : undefined}>
              <span className="token" style={{ background: p.color }} aria-hidden="true" />{' '}
              <strong>{p.name}</strong> — ${p.cash}{p.bankrupt && <span className="panel__debt"> (Bankrupt)</span>}
              {p.inJail && (
                <span className="panel__jail">
                  {' '}🔒 In Jail ({jailAttemptsLeft(p)} attempts left)
                </span>
              )}
              {p.jailFreeCards.length > 0 && (
                <span title="Get Out of Jail Free"> 🎟️ ×{p.jailFreeCards.length}</span>
              )}
              {owed > 0 && <span className="panel__debt"> (owes ${owed} in queued payments)</span>}
              {game.phase === 'debt' && game.debt?.debtorId === p.id && <span className="panel__next-action"> (must act now)</span>}
              <div className="panel__owned">
                {owned.length === 0 ? 'No properties' : owned.map((i) => SPACES[i].name).join(', ')}
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
