import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { getEdition } from './editions'
import { advanceComputerState, getComputerActorId } from './game/ai/driver'
import Board, { COMPUTER_CARD_MS } from './components/Board'
import { movesPiece, type CardStop } from './components/movements'
import { withDistinctComputerNames } from './components/computerNames'
import { getDiceRoll } from './components/diceRoll'
import GamePanel, { type TradeRequest } from './components/GamePanel'
import HowToPlay from './components/HowToPlay'
import GameNotifications from './components/GameNotifications'
import ComputerSpeedSelect from './components/ComputerSpeedSelect'
import BackToClose from './components/BackToClose'
import Header from './components/Header'
import { GAME_TITLE } from './brand'
import PhoneStatus from './components/PhoneStatus'
import PlayerHud from './components/PlayerHud'
import RecentEvents from './components/RecentEvents'
import SaveGameFile from './components/SaveGameFile'
import SaveFailureNotice from './components/SaveFailureNotice'
import PwaUpdatePrompt from './components/PwaUpdatePrompt'
import PwaWakeLockControl from './components/PwaWakeLockControl'
import SavedGame from './components/SavedGame'
import { PiecesContext } from './components/TokenFigure'
import Setup from './components/Setup'
import StartHero from './components/StartHero'
import VibrationControl from './components/VibrationControl'
import { isTouchDevice } from './components/touchDevice'
import { useLeadingWindow, useWindowVisible } from './components/useWindowVisible'
import { useDoubleTapGuard } from './components/useDoubleTapGuard'
import {
  buy,
  canBuy,
  canPayBail,
  canPayDebt,
  canUseJailCard,
  declareBankruptcy,
  endTurn,
  pass,
  placeAuctionBid,
  dropOutOfAuction,
  buildHouse,
  buildHotel,
  sellBuilding,
  mortgageProperty,
  unmortgageProperty,
  payDebt,
  payBail,
  rollAndMove,
  rollForDoubles,
  useJailCard,
  proposeTrade,
  acceptTrade,
  counterTrade,
  rejectTrade,
} from './game/rules'
import { adoptSaveFromElsewhere, forgetGameSave, GAME_SAVE_KEY, isEarlierMoment, isSameMoment, keepGameSave, noteOpenedGame, readGameSave, removeGameSave, saveGame } from './game/persistence'
import { changePlayer } from './game/change-player'
import { bidUpTo } from './game/autoBid'
import { finishAfterRound, finishNow } from './game/finish-now'
import { addPlayedTime } from './game/playTime'
import { usePlayTime } from './components/usePlayTime'
import { finishNowTexts } from './i18n/finishNow'
import { askMore } from './game/haggle'
import { isReversible, takeBack, type Move } from './game/undo'
import { recordFinishedGame } from './game/finished-games'
import { keepForLater, readOtherGames, removeCopiesOf } from './game/other-games'
import { persistHints, readHints } from './components/AdviceNote'
import { adviceTexts } from './i18n/advice'
import { colourPatternTexts } from './i18n/colourPatterns'
import { applyColourPatterns, persistColourPatterns, readColourPatterns } from './components/colourPatterns'
import KeepAlert from './components/KeepAlert'
import SharedBoard from './components/SharedBoard'
import { replaceOwnBoardDraft } from './game/own-board'
import type { OwnBoard } from './editions/own'
import OtherGames from './components/OtherGames'
import type { KeepProblem } from './i18n/otherGames'
import { persistLastSetup, readLastSetup } from './game/setup-preferences'
import type { GameState } from './game/state'
import { createAppGame, rollAppDice, rollAppRandom } from './game/e2eControls'
import type { Language } from './i18n/types'
import { getUi } from './i18n/ui'
import { getDictionary } from './i18n'
import { persistAutoEndTurn, readAutoEndTurn } from './components/autoEndTurn'
import { getInitialLanguage, persistLanguagePreference } from './i18n/preferences'
import { getInitialComputerTurnSpeed, persistComputerTurnSpeed, getComputerTurnDelay, shouldWaitForBoardMovement } from './game/ai/turn-preferences'
import { finishComputerOnlyAuction, isComputerOnlyAuction, skipComputerActionsUntilHuman } from './game/ai/skip-to-human'

export default function App() {
  const [language, setLanguage] = useState<Language>(getInitialLanguage)
  const [computerTurnSpeed, setComputerTurnSpeed] = useState(getInitialComputerTurnSpeed)
  const [computerActionsPaused, setComputerActionsPaused] = useState(false)
  const ui = getUi(language)
  const touch = isTouchDevice()
  const [startupSave] = useState(() => readGameSave())
  const [game, setGame] = useState<GameState | null>(null)
  const [isTokenMoving, setIsTokenMoving] = useState(false)
  const [, setMovementRevision] = useState(0)
  const presentedGameRef = useRef<GameState | null>(null)
  const [savedGame, setSavedGame] = useState<GameState | null>(() =>
    // Without a save the game left last is the one to go on with.
    startupSave.status === 'loaded' ? startupSave.game : startupSave.status === 'missing' ? readOtherGames()[0]?.game ?? null : null,
  )
  // The saved game stays until another one really starts, and then waits among the other games.
  const [settingUpNewGame, setSettingUpNewGame] = useState(false)
  const saveMessage = (() => {
    switch (startupSave.status) {
      case 'invalid':
        return ui.saveDamaged
      case 'unsupported-version':
        return ui.saveIncompatible
      case 'unavailable':
        return ui.saveUnavailable
      default:
        return ''
    }
  })()
  // Prefilled from the last game started on this device; kept after New game and Restart.
  const [setup, setSetup] = useState(readLastSetup)
  // Incremented by Restart in the header's Settings menu; the panel opens its confirmation.
  const [restartRequest, setRestartRequest] = useState(0)
  const [autoEndTurn, setAutoEndTurn] = useState(readAutoEndTurn)
  // Set by the details of a space on the board; the panel opens the trade form.
  const [tradeRequest, setTradeRequest] = useState<TradeRequest | null>(null)
  // A card that sends the piece on is read before the piece goes; it is not shown again afterwards.
  const [cardStop, setCardStop] = useState<CardStop | null>(null)
  const [readCardId, setReadCardId] = useState(0)
  // Events are numbered from the start in every game, so an earlier game's card must not count as read.
  // The board starts afresh with it: it shows where the pieces are, not the way they came.
  const [openedGames, setOpenedGames] = useState(0)
  // A full or blocked storage: the player has to know before closing the game, not after.
  const [saveFailure, setSaveFailure] = useState<'none' | 'shown' | 'dismissed'>('none')
  const gameRef = useRef(game)
  gameRef.current = game
  const openGame = (next: GameState | null) => {
    // The same game played on in another window closes no form and answers no question.
    if (!next || !gameRef.current || !(isEarlierMoment(gameRef.current, next) || isSameMoment(gameRef.current, next))) {
      setChangedGames((count) => count + 1)
      // Without a computer in the next game there would be no button to go on.
      setComputerActionsPaused(false)
    }
    setReadCardId(0)
    setOpenedGames((count) => count + 1)
    // Dismissing the notice was about the game before.
    setSaveFailure('none')
    presentedGameRef.current = next
    setGame(next)
  }
  // The saved game cannot simply wait among the others: the question is answered by a second tap, but not by a double tap.
  const [keepProblem, setKeepProblem] = useState<KeepProblem | null>(null)
  const [changingPlayer, setChangingPlayer] = useState(false)
  const [hints, setHints] = useState(readHints)
  const [moves, setMoves] = useState<readonly Move[]>([])
  const [changedGames, setChangedGames] = useState(0)
  const [finishRequest, setFinishRequest] = useState(0)
  const [colourPatterns, setColourPatterns] = useState(readColourPatterns)
  const [takenBoards, setTakenBoards] = useState(0)
  const askedAt = useRef(0)
  const keepSavedGame = (instead?: GameState): boolean => {
    if (!savedGame) return true
    const answered = keepProblem !== null && performance.now() - askedAt.current > 700
    const result = keepForLater(savedGame, { instead, dropOldest: answered && keepProblem.result === 'too-many' })
    if (result === 'kept' || (answered && keepProblem.result === result)) return true
    if (keepProblem?.result === result) return false
    const waiting = readOtherGames()
    askedAt.current = performance.now()
    setKeepProblem({ result, count: waiting.length, players: waiting.at(-1)?.game.players.map(({ name }) => name).join(', ') ?? '' })
    return false
  }
  /** Goes on with a game from the device or a file, or starts a new one. */
  const play = (next: GameState) => {
    setSavedGame(null)
    setSettingUpNewGame(false)
    setKeepProblem(null)
    if (saveGame(next)) removeCopiesOf(next)
    openGame(next)
  }
  const playInstead = (next: GameState) => {
    if (!keepSavedGame(next)) return
    noteOpenedGame()
    play(next)
  }
  /** Back to the form for a new game; another unfinished game can be reached from it. */
  const leaveGame = (waiting: GameState | null) => {
    setSavedGame(waiting)
    setSettingUpNewGame(true)
    openGame(null)
  }
  const handleCardStop = (stop: CardStop | null) => {
    setCardStop(stop)
    if (stop) setReadCardId(stop.card.id)
  }
  // What was typed in the new game form waits there while the player looks at the saved game again.
  const setupDraft = useRef(setup)
  const backToSavedGame = () => {
    setSetup(setupDraft.current)
    setSettingUpNewGame(false)
  }

  /** A board from a link is chosen in the new game form, also in the one that comes after this game. */
  const takeBoard = (editionId: string, board: OwnBoard) => {
    replaceOwnBoardDraft(board)
    setupDraft.current = { ...setupDraft.current, editionId }
    setSetup(setupDraft.current)
    persistLastSetup(setupDraft.current)
    setTakenBoards((count) => count + 1)
    if (!game) setSettingUpNewGame(true)
  }

  useEffect(() => applyColourPatterns(colourPatterns), [colourPatterns])

  useEffect(() => {
    persistComputerTurnSpeed(computerTurnSpeed)
  }, [computerTurnSpeed])

  useEffect(() => {
    document.documentElement.lang = language
    persistLanguagePreference(language)
  }, [language])

  // Persist every committed snapshot synchronously before paint and before the
  // passive computer-turn scheduler can enqueue its next action. This makes the
  // previous action durable before another one can run, including on reload.
  useLayoutEffect(() => {
    if (!game) return
    // Another window may have opened a different game a moment ago; a computer's move here must not write over it.
    const latest = adoptSaveFromElsewhere(game)
    if (latest) {
      openGame(latest)
      return
    }
    const saved = saveGame(game)
    setSaveFailure((failure) => saved ? 'none' : failure === 'none' ? 'shown' : failure)
    recordFinishedGame(game)
  }, [game])

  // Save again when the tab is hidden or the app is closed, so leaving never loses the latest snapshot.
  useEffect(() => {
    if (!game) return
    const persist = () => { keepGameSave(game) }
    const persistWhenHidden = () => { if (document.visibilityState === 'hidden') persist() }
    document.addEventListener('visibilitychange', persistWhenHidden)
    window.addEventListener('pagehide', persist)
    return () => {
      document.removeEventListener('visibilitychange', persistWhenHidden)
      window.removeEventListener('pagehide', persist)
    }
  }, [game])

  // The app and a browser tab can both be open. Whoever comes back goes on with the latest game.
  const windowVisible = useWindowVisible()
  const leadsComputers = useLeadingWindow()
  // Whose move it is, and of what kind.
  useDoubleTapGuard(game ? [game.phase, game.current, getComputerActorId(game), game.auction?.propertyIndex].join(':') : 'setup')
  const hasGame = Boolean(game)
  const hasSavedGame = Boolean(savedGame)
  useEffect(() => {
    const catchUp = () => {
      const latest = adoptSaveFromElsewhere(gameRef.current)
      if (!latest) return
      if (hasGame) {
        openGame(latest)
        return
      }
      // A form that is being filled in stays; the game can be reached from it.
      if (!hasSavedGame) setSettingUpNewGame(true)
      setSavedGame(latest)
    }
    if (windowVisible) catchUp()
    const onStorage = (event: StorageEvent) => {
      if (event.key !== GAME_SAVE_KEY || event.newValue !== null) {
        catchUp()
        return
      }
      forgetGameSave()
      // A game that was deleted or finished in another window is not offered here any more.
      if (!hasGame) setSavedGame(readOtherGames()[0]?.game ?? null)
    }
    window.addEventListener('storage', onStorage)
    window.addEventListener('pageshow', catchUp)
    return () => {
      window.removeEventListener('storage', onStorage)
      window.removeEventListener('pageshow', catchUp)
    }
  }, [windowVisible, hasGame, hasSavedGame])

  // Keep landing-related UI on the last settled snapshot while the board animates.
  // Detect unseen movement events during render as well, so the new decision phase
  // cannot flash before Board's layout effect reports that animation has started.
  if (game && !presentedGameRef.current) presentedGameRef.current = game
  const latestEventId = game?.events?.[game.events.length - 1]?.id ?? 0
  const presentedEvents = presentedGameRef.current?.events ?? []
  const presentedEventId = presentedEvents[presentedEvents.length - 1]?.id ?? 0
  const hasUnpresentedMovement = Boolean(game &&
    latestEventId >= presentedEventId &&
    game.events?.some((event) => event.id > presentedEventId && movesPiece(event)))
  if (game && !hasUnpresentedMovement && !isTokenMoving) presentedGameRef.current = game

  // A state snapshot may be processed only once, even if React replays effects.
  const processedComputerStates = useRef(new WeakSet<GameState>())

  // Computer turns are scheduled asynchronously so the board and controls
  // remain responsive between domain transitions. Blocking phases resolve
  // their own actor rather than assuming game.current is always responsible.
  // Effect cleanup cancels the sole pending timer on pause or dependency change;
  // a cancelled snapshot is not marked processed, so Resume can safely schedule it again.
  // The domain snapshot is never modified by pausing, preserving pending decisions.
  useEffect(() => {
    // Computers play only where they can be watched, and never in two windows at once.
    if (!leadsComputers) return
    if (!game || game.phase === 'gameOver' || computerActionsPaused || changingPlayer || (shouldWaitForBoardMovement(computerTurnSpeed) && (isTokenMoving || hasUnpresentedMovement))) return

    const actorId = getComputerActorId(game)
    if (actorId === undefined) return
    const actor = game.players.find((candidate) => candidate.id === actorId)
    if (!actor || actor.bankrupt || actor.controller !== 'computer') return

    const timeout = window.setTimeout(() => {
      if (processedComputerStates.current.has(game)) return
      processedComputerStates.current.add(game)

      // Nobody has to watch computers bid against each other in steps.
      const next = isComputerOnlyAuction(game)
        ? finishComputerOnlyAuction(game, rollAppRandom)
        : advanceComputerState(game, rollAppRandom)
      // Commit only if this exact snapshot is still current and the game has
      // not ended while the delayed action was waiting. Ignore no-op results.
      setGame((current) => current === game && current.phase !== 'gameOver' && next !== game
        ? next
        : current)
    }, getComputerTurnDelay(computerTurnSpeed))
    return () => window.clearTimeout(timeout)
  }, [game, computerTurnSpeed, computerActionsPaused, changingPlayer, isTokenMoving, hasUnpresentedMovement, leadsComputers])

  // A card that waits for a person who has just been replaced: the computer goes on by itself.
  const cardReader = game?.players[game.current]?.controller
  useEffect(() => {
    if (!cardStop?.resume || cardReader !== 'computer' || computerActionsPaused || changingPlayer) return
    const timeout = window.setTimeout(cardStop.resume, COMPUTER_CARD_MS)
    return () => window.clearTimeout(timeout)
  }, [cardStop, cardReader, computerActionsPaused, changingPlayer])

  // The clock of a game with a time limit runs in one window, while somebody can play. A pause holds only computers.
  const waitsForComputer = computerActionsPaused && game?.players.find((candidate) => candidate.id === getComputerActorId(game))?.controller === 'computer'
  usePlayTime(leadsComputers && !waitsForComputer && Boolean(game?.timeLimit) && game?.phase !== 'gameOver', changedGames, `${game?.round}:${game?.current}`, game?.round ?? 1,
    (milliseconds, round) => setGame((current) => current && addPlayedTime(current, milliseconds, round)))

  // Starting or resuming a game removes the setup form, and New game opens it; discard any scroll
  // position the browser introduced while focusing its submit button.
  useEffect(() => {
    if (game || settingUpNewGame) window.scrollTo(0, 0)
  }, [Boolean(game), settingUpNewGame])

  if (!game) {
    return (
      <div className="app">
        <Header title={GAME_TITLE} language={language} onLanguageChange={setLanguage} />
        <PwaUpdatePrompt game={game} language={language} />
        <SharedBoard language={language} chosenEdition={() => setupDraft.current.editionId} onTake={takeBoard} />
        <main className="app__main app__main--start">
          <StartHero />
          {savedGame && !settingUpNewGame ? (
            <section className="setup setup--saved" aria-labelledby="saved-game-title">
              <h2 id="saved-game-title">{ui.savedGameFound}</h2>
              <p>{ui.savedGameQuestion}</p>
              <SavedGame game={savedGame} language={language} />
              <button type="button" className="setup__start" onClick={() => play(savedGame)}>{ui.resumeGame}</button>
              <button type="button" onClick={() => {
                setSettingUpNewGame(true)
              }}>{getDictionary(language).game.newGame}</button>
              <KeepAlert language={language} problem={keepProblem} />
              <OtherGames language={language} shown={savedGame} onPlay={playInstead} />
            </section>
          ) : (
            <>
              {saveMessage && <p role="status" className="setup__message">{saveMessage}</p>}
              {savedGame && (
                <p className="setup__saved-note">
                  <BackToClose onClose={backToSavedGame} />
                  <span>{ui.savedGameKept}</span>
                  <button type="button" onClick={backToSavedGame}>{ui.backToSavedGame}</button>
                </p>
              )}
              <Setup key={takenBoards} language={language} initialNames={setup.names} initialCount={setup.count} initialEditionId={setup.editionId} initialControllers={setup.controllers} initialDifficulties={setup.difficulties} initialPieces={setup.pieces} initialRoundLimit={setup.roundLimit} initialTimeLimit={setup.timeLimit} initialHouseRules={setup.houseRules} initialHeadStart={setup.headStart} onDraft={(draft) => { setupDraft.current = draft }} savedGame={savedGame} keepProblem={keepProblem} onOpenGame={playInstead} onStart={(names, controllers, difficulties, editionId, roundLimit, pieces, houseRules, headStart, timeLimit) => {
                const nextSetup = { names, controllers, difficulties, pieces, count: names.length, editionId, roundLimit, timeLimit, houseRules, headStart }
                setSetup(nextSetup)
                persistLastSetup(nextSetup)
                if (!keepSavedGame()) return
                play(createAppGame(withDistinctComputerNames(names, controllers), editionId, controllers, difficulties, roundLimit, pieces, houseRules, headStart, timeLimit))
              }} />
            </>
          )}
        </main>
      </div>
    )
  }

  const displayGame = (isTokenMoving || hasUnpresentedMovement)
    ? presentedGameRef.current ?? game
    : game
  const player = displayGame.players[displayGame.current]
  const edition = getEdition(displayGame.editionId)
  const space = edition.spaces[player.position]?.space ?? edition.spaces[0].space
  // While a piece moves or a card waits to be read, the controls still show the state before the roll.
  // Nothing may change the game behind them: not a second quick tap on the dice, not a house or a mortgage.
  const still = game === displayGame
  const update = (fn: (g: GameState) => GameState) => { if (still) setGame((g) => (g ? fn(g) : g)) }
  /** For what a person can take back, as long as nothing else has happened. */
  const updateReversibly = (fn: (g: GameState) => GameState) => {
    // Nobody plays for a computer.
    if (!still || game.players.find((player) => player.id === getComputerActorId(game))?.controller === 'computer') return
    const move = { before: game, after: fn(game) }
    if (move.after === game) return
    setGame((current) => current === game ? move.after : current)
    setMoves((earlier) => isReversible(move) ? [...earlier.at(-1)?.after === game ? earlier : [], move] : [])
  }
  /** Goes on to a later moment without the way there: a new board has no moves left to play one after the other. */
  const showNow = (next: GameState) => {
    presentedGameRef.current = next
    setOpenedGames((count) => count + 1)
    setGame(next)
  }
  const undo = () => {
    const move = moves.at(-1)
    if (!still || move?.after !== game) return
    const undone = takeBack(move)
    setGame((current) => current === game ? undone : current)
    // The move before this one led to a moment that the log now shows a little differently.
    setMoves(moves.slice(0, -1).map((earlier) => earlier.after === move.before ? { ...earlier, after: undone } : earlier))
  }
  // The board catches up with the token, but the dice show the roll at once.
  const diceRoll = getDiceRoll(game)

  return (
    <PiecesContext value={game.players.map(({ piece }) => piece)}>
    <div className="app">
      <Header title={GAME_TITLE} language={language} onLanguageChange={setLanguage} hud={<><PlayerHud game={displayGame} language={language} />{displayGame.phase !== 'gameOver' && <RecentEvents game={displayGame} language={language} />}</>} settings={<>
        {game.phase !== 'gameOver' && game.players.some((candidate) => candidate.controller === 'computer' && !candidate.bankrupt) && (
          <ComputerSpeedSelect speed={computerTurnSpeed} language={language} onChange={setComputerTurnSpeed} />
        )}
        <div className="header__preference">
          <label>
            <input type="checkbox" checked={autoEndTurn} aria-describedby="auto-end-turn-hint" onChange={(event) => {
              setAutoEndTurn(event.target.checked)
              persistAutoEndTurn(event.target.checked)
            }} />
            <span>{ui.panel.autoEndTurn}</span>
          </label>
          <span id="auto-end-turn-hint" className="header__preference-hint">{ui.panel.autoEndTurnHint}</span>
        </div>
        <div className="header__preference">
          <label>
            <input type="checkbox" checked={hints} aria-describedby="hints-hint" onChange={(event) => {
              setHints(event.target.checked)
              persistHints(event.target.checked)
            }} />
            <span>{adviceTexts[language].setting}</span>
          </label>
          <span id="hints-hint" className="header__preference-hint">{adviceTexts[language].settingHint}</span>
        </div>
        <div className="header__preference">
          <label>
            <input type="checkbox" checked={colourPatterns} aria-describedby="colour-patterns-hint" onChange={(event) => {
              setColourPatterns(event.target.checked)
              persistColourPatterns(event.target.checked)
            }} />
            <span>{colourPatternTexts[language].setting}</span>
          </label>
          <span id="colour-patterns-hint" className="header__preference-hint">{colourPatternTexts[language].hint}</span>
        </div>
        {touch && <VibrationControl events={displayGame.events} rollId={diceRoll.rollId} language={language} />}
        <PwaWakeLockControl language={language} />
        {game.phase !== 'gameOver' && <SaveGameFile game={game} language={language} share={touch} />}
        <HowToPlay language={language} editionId={game.editionId} houseRules={game.houseRules} />
        {game.phase !== 'gameOver' && (
          <button type="button" className="header__finish" data-closes-menu onClick={() => setFinishRequest((count) => count + 1)}>
            {finishNowTexts[language].open}
          </button>
        )}
        {game.phase !== 'gameOver' && (
          <button type="button" className="header__restart" data-closes-menu onClick={() => setRestartRequest((count) => count + 1)}>
            {getDictionary(language).game.restart}
          </button>
        )}
      </>} />
      <PwaUpdatePrompt game={game} language={language} />
        <SharedBoard language={language} chosenEdition={() => setupDraft.current.editionId} onTake={takeBoard} />
      {saveFailure === 'shown' && <SaveFailureNotice language={language} onDismiss={() => setSaveFailure('dismissed')} />}
      <main className="app__main">
        <div className="game-layout">
          <Board key={openedGames} game={game} pot={displayGame.parkingPot ?? 0} language={language} onCardStop={handleCardStop} computerCards={computerActionsPaused ? 'hold' : computerTurnSpeed === 'instant' ? 'skip' : 'show'} quickComputers={computerTurnSpeed === 'fast'} onChangeGame={still ? updateReversibly : undefined} onAskForProperty={still ? (index) => setTradeRequest({ index }) : undefined} overlay={<GameNotifications game={game} language={language} movementPending={isTokenMoving || hasUnpresentedMovement} />} onMovementChange={(moving) => {
            setIsTokenMoving(moving)
            if (!moving) {
              // The latest game: a board that makes room for another game reports this as well.
              presentedGameRef.current = gameRef.current
              setMovementRevision((revision) => revision + 1)
            }
          }}>
            <PhoneStatus hints={hints} onTrade={still ? (proposal) => setTradeRequest({ index: proposal.propertyIndex, proposal }) : undefined} game={displayGame} language={language} spaceName={space.name} diceRoll={diceRoll}
              onRoll={still ? () => update((g) => rollAndMove(g, rollAppDice())) : undefined} />
          </Board>
          <div className="game-layout__panel">
            <GamePanel
              game={displayGame}
              language={language}
              moving={!still}
              computerActionsPaused={computerActionsPaused}
              onToggleComputerActionsPaused={() => setComputerActionsPaused((paused) => !paused)}
              onSkipToHumanTurn={() => {
                setComputerActionsPaused(false)
                showNow(skipComputerActionsUntilHuman(game, rollAppRandom))
              }}
              canSkipToHumanTurn={(() => {
                const actorId = getComputerActorId(game)
                const actor = game.players.find((candidate) => candidate.id === actorId)
                return Boolean(actor && !actor.bankrupt && actor.controller === 'computer')
              })()}
              spaceName={space.name}
              isBankAuction={displayGame.bankAuctionQueue !== null}
              restartRequest={restartRequest}
              finishRequest={finishRequest}
              // Also while a piece moves or computers play on behind the question.
              onFinishAfterRound={() => setGame((current) => current && finishAfterRound(current))}
              onFinishNow={() => { if (gameRef.current) showNow(finishNow(gameRef.current)) }}
              tradeRequest={tradeRequest}
              cardStop={cardStop}
              readCardId={readCardId}
              autoEndTurn={autoEndTurn}
              hints={hints}
              onHaggle={(more) => update((g) => askMore(g, more))}
              onNewGame={() => {
                removeGameSave()
                leaveGame(readOtherGames()[0]?.game ?? null)
              }}
              onRestart={() => {
                removeGameSave()
                leaveGame(readOtherGames()[0]?.game ?? null)
              }}
              openedGames={changedGames}
              // Also while a piece moves: who plays does not depend on where it stops.
              onChangePlayer={(playerId, change) => setGame((current) => current && changePlayer(current, playerId, change))}
              onChangingPlayer={setChangingPlayer}
              onKeepForLater={() => {
                if (saveGame(game)) leaveGame(game)
                else setSaveFailure('shown')
              }}
              canBuy={canBuy(displayGame)}
              canPayBail={canPayBail(displayGame)}
              canPayDebt={canPayDebt(displayGame)}
              canUseJailCard={canUseJailCard(displayGame)}
              onRoll={() => update((g) => rollAndMove(g, rollAppDice()))}
              onPayBail={() => update(payBail)}
              onPayDebt={() => update(payDebt)}
              onDeclareBankruptcy={() => update(declareBankruptcy)}
              onUseJailCard={() => update(useJailCard)}
              onRollForDoubles={() => update((g) => rollForDoubles(g, rollAppDice()))}
              onBuy={() => updateReversibly(buy)}
              onUndo={still && moves.at(-1)?.after === game ? undo : undefined}
              onPass={() => update(pass)}
              onAuctionBid={(playerId, amount) => update((g) => placeAuctionBid(g, playerId, amount))}
              onAuctionLimit={(playerId, limit) => update((g) => bidUpTo(g, playerId, limit))}
              onAuctionDropOut={(playerId) => update((g) => dropOutOfAuction(g, playerId))}
              onEndTurn={() => update(endTurn)}
              onMortgage={(index) => updateReversibly((g) => mortgageProperty(g, index))}
              onUnmortgage={(index) => updateReversibly((g) => unmortgageProperty(g, index))}
              onBuildHouse={(index) => updateReversibly((g) => buildHouse(g, index))}
              onBuildHotel={(index) => updateReversibly((g) => buildHotel(g, index))}
              onChangeGroup={updateReversibly}
              onSellBuilding={(index) => updateReversibly((g) => sellBuilding(g, index))}
              onProposeTrade={(recipientId, offer, request) => update((g) => proposeTrade(g, g.phase === 'debt' ? g.debt!.debtorId : g.players[g.current].id, recipientId, offer, request))}
              onAcceptTrade={() => update((g) => acceptTrade(g, g.trade?.recipientId ?? -1))}
              onCounterTrade={(offer, request) => update((g) => counterTrade(g, offer, request))}
              onRejectTrade={() => update((g) => rejectTrade(g, g.trade?.recipientId ?? -1))}
            />
          </div>
        </div>
      </main>
    </div>
    </PiecesContext>
  )
}
