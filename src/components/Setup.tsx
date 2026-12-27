import { GAME_TITLE } from '../brand'
import { boardLink } from '../game/shared-board'
import { sharedBoardTexts } from '../i18n/sharedBoard'
import { useShare } from './useShare'
import PlayerOrder from './PlayerOrder'
import { leaveSeat, reseat, swapSeats, type SeatOrder } from '../game/seating'
import { isTouchDevice } from './touchDevice'
import { HOUSE_RULES, type HouseRule } from '../game/houseRules'
import { formatCurrency } from '../editions/format'
import { getHeadStart } from '../game/headStart'
import { headStartTexts } from '../i18n/headStart'
import { describeHouseRule, houseRuleTexts } from '../i18n/houseRules'
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import type { Language } from '../i18n/types'
import { getUi, interpolate } from '../i18n/ui'
import { LANGUAGES } from '../i18n/types'
import { playTimeTexts } from '../i18n/playTime'
import { TIME_LIMITS, type TimeLimit } from '../game/playTime'
import { MAX_PLAYERS, MIN_PLAYERS, PLAYER_COLORS, ROUND_LIMITS, type RoundLimit } from '../game/rules'
import type { ComputerDifficulty, GameState, PlayerController } from '../game/state'
import { choosePiece, piecesOfSeats } from '../game/pieces'
import type { GameSetup } from '../game/setup-preferences'
import { DEFAULT_EDITION_ID, EDITIONS, getEdition } from '../editions'
import { emptyOwnBoard, ownEditionIdOf, persistOwnBoardDraft, readOwnBoardDraft } from '../game/own-board'
import { readOwnBoard, type OwnBoard } from '../editions/own'
import type { KeepProblem } from '../i18n/otherGames'
import { ownBoardTexts } from '../i18n/ownBoard'
import KeepAlert from './KeepAlert'
import OwnBoardEditor from './OwnBoardEditor'
import type { Edition } from '../editions/types'
import { getComputerName, isGeneratedComputerName } from './computerNames'
import FinishedGames from './FinishedGames'
import HowToPlay from './HowToPlay'
import PieceChoice from './PieceChoice'
import { PiecesContext } from './TokenFigure'
import { useInputInView } from './useInputInView'

/** Colour groups in board order, shown as the edition card's colour strip. */
const GROUP_ORDER = ['brown', 'lightBlue', 'pink', 'orange', 'red', 'yellow', 'green', 'darkBlue'] as const

export function hasHumanPlayer(controllers: readonly PlayerController[]): boolean {
  return controllers.includes('human')
}

type SetupProps = {
  language?: Language
  initialNames?: string[]
  initialCount?: number
  initialEditionId?: string
  initialControllers?: PlayerController[]
  initialDifficulties?: (ComputerDifficulty | null)[]
  initialPieces?: number[]
  initialRoundLimit?: RoundLimit
  initialTimeLimit?: TimeLimit
  initialHouseRules?: readonly HouseRule[]
  initialHeadStart?: readonly number[]
  /** Called with everything chosen so far, so that leaving the form does not lose it. */
  onDraft?: (draft: GameSetup) => void
  /** Called with a game from a file or one of those that wait on this device. */
  onOpenGame?: (game: GameState) => void
  savedGame?: GameState | null
  /** Why the saved game cannot simply wait; a second tap goes on all the same. */
  keepProblem?: KeepProblem | null
  onStart: (names: string[], controllers: PlayerController[], difficulties: (ComputerDifficulty | null)[], editionId: string, roundLimit: RoundLimit, pieces: number[], houseRules: HouseRule[], headStart: number[], timeLimit: TimeLimit) => void
}

export default function Setup({
  initialNames,
  initialCount,
  initialEditionId = DEFAULT_EDITION_ID,
  initialControllers,
  initialDifficulties,
  initialPieces,
  initialRoundLimit = null,
  initialTimeLimit = null,
  initialHouseRules = [],
  initialHeadStart = [],
  onDraft,
  onOpenGame,
  savedGame = null,
  keepProblem = null,
  onStart,
  language = 'en',
}: SetupProps) {
  const t = getUi(language)
  const rules = houseRuleTexts[language]
  const [count, setCount] = useState(initialCount ?? MIN_PLAYERS)
  const [editionId, setEditionId] = useState(initialEditionId)
  const own = ownBoardTexts[language]
  const ownEdition = editionId.startsWith('own:') ? getEdition(editionId) : null
  const [editingBoard, setEditingBoard] = useState(false)
  const editBoardRef = useRef<HTMLButtonElement>(null)
  const wasEditingBoard = useRef(false)
  // Safari does not focus a button that is tapped, so the closed form would leave the focus at the start of the page.
  useEffect(() => {
    if (wasEditingBoard.current && !editingBoard && document.activeElement === document.body) editBoardRef.current?.focus()
    wasEditingBoard.current = editingBoard
  }, [editingBoard])
  // What the player typed last. The chosen board is in the edition id, also when the browser could not store the rest.
  const [ownBoard, setOwnBoard] = useState<OwnBoard | null>(() => readOwnBoardDraft() ?? readOwnBoard(initialEditionId, EDITIONS))
  const typeOwnBoard = (board: OwnBoard) => { setOwnBoard(board); persistOwnBoardDraft(board) }
  // Typed names are one tap away; without any the card opens the form.
  const chooseOwnBoard = () => {
    const typed = ownEditionIdOf(ownBoard, own.defaultName)
    if (typed) setEditionId(typed)
    else setEditingBoard(true)
  }
  const [controllers, setControllers] = useState<PlayerController[]>(() =>
    Array.from({ length: MAX_PLAYERS }, (_, i) => initialControllers?.[i] ?? 'human'),
  )
  const [difficulties, setDifficulties] = useState<(ComputerDifficulty | null)[]>(() =>
    Array.from({ length: MAX_PLAYERS }, (_, i) => initialDifficulties?.[i] ?? 'normal'),
  )
  const [roundLimit, setRoundLimit] = useState<RoundLimit>(initialRoundLimit)
  const [houseRules, setHouseRules] = useState<HouseRule[]>(() => [...initialHouseRules])
  const [headStart, setHeadStart] = useState<number[]>(() => [...initialHeadStart])
  const extra = headStart.filter((seat) => count > seat)
  const extraTitle = interpolate(headStartTexts[language].title, { amount: formatCurrency(getHeadStart(getEdition(editionId)), getEdition(editionId), language) })
  const [validationError, setValidationError] = useState(false)
  const [timeLimit, setTimeLimit] = useState<TimeLimit>(initialTimeLimit)
  const time = playTimeTexts[language]
  const length = timeLimit !== null ? 'time' : roundLimit !== null ? 'rounds' : 'none'
  const canRemovePlayer = count > MIN_PLAYERS
  const [names, setNames] = useState<string[]>(() =>
    Array.from({ length: MAX_PLAYERS }, (_, i) => initialNames?.[i] ?? (initialControllers?.[i] === 'computer' ? getComputerName(i) : interpolate(t.defaultPlayerName, { number: i + 1 }))),
  )

  const [pieces, setPieces] = useState(() => piecesOfSeats(initialPieces))
  const [shared, share] = useShare(isTouchDevice())
  // Everything goes along with the player but the colour, which belongs to the seat, and a name that only counts the seats.
  const seat = (order: SeatOrder) => {
    setNames((current) => order.map((from, to) => {
      const name = current[from]
      if (controllers[from] === 'computer') return isGeneratedComputerName(name, from) ? getComputerName(to) : name
      return name === interpolate(t.defaultPlayerName, { number: from + 1 }) ? interpolate(t.defaultPlayerName, { number: to + 1 }) : name
    }))
    setControllers((current) => reseat(current, order))
    setDifficulties((current) => reseat(current, order))
    setPieces((current) => reseat(current, order))
    setHeadStart((current) => current.map((from) => order.indexOf(from)).sort((a, b) => a - b))
    setValidationError(false)
  }

  useEffect(() => {
    setNames((current) => current.map((name, index) => {
      const number = index + 1
      const isDefault = LANGUAGES.some((candidate) => name === interpolate(getUi(candidate).defaultPlayerName, { number }))
      return isDefault ? interpolate(t.defaultPlayerName, { number }) : isGeneratedComputerName(name, index) && controllers[index] === 'computer' ? getComputerName(index) : name
    }))
    // Only a new language renames; the controls below rename when a seat changes hands.
  }, [language, t.defaultPlayerName])

  useEffect(() => {
    onDraft?.({ names, controllers, difficulties, pieces, count, editionId, roundLimit, timeLimit, houseRules, headStart })
    // Only a choice of the player makes a new draft.
  }, [names, controllers, difficulties, pieces, count, editionId, roundLimit, timeLimit, houseRules, headStart])

  useInputInView()

  return (
    <PiecesContext value={pieces}>
    <form
      className="setup"
      aria-labelledby="setup-heading"
      onSubmit={(e) => {
        e.preventDefault()
        if (!hasHumanPlayer(controllers.slice(0, count))) {
          setValidationError(true)
          return
        }
        onStart(names.slice(0, count), controllers.slice(0, count), controllers.slice(0, count).map((controller, index) => controller === 'computer' ? difficulties[index] ?? 'normal' : null), editionId, roundLimit, pieces.slice(0, count), houseRules, extra, timeLimit)
      }}
    >
      <div className="setup__heading">
        <h2 id="setup-heading">{t.setupTitle}</h2>
        <FinishedGames language={language} savedGame={savedGame} keepProblem={keepProblem} onOpenGame={onOpenGame} />
        <HowToPlay language={language} />
      </div>
      <fieldset className="setup__editions">
        <legend>{t.editionLabel}</legend>
        {Object.values(EDITIONS).map((edition: Edition) => (
          <label key={edition.id} className="setup__edition">
            <input type="radio" name="board-edition" value={edition.id} checked={editionId === edition.id} onChange={() => setEditionId(edition.id)} />
            <span className="setup__edition-strip" aria-hidden="true">
              {GROUP_ORDER.map((group) => <span key={group} className={`space--group-${group}`} />)}
            </span>
            <span className="setup__edition-text">
              <strong>{edition.name}</strong>
              <span className="setup__edition-description">{edition.description.short}</span>
            </span>
          </label>
        ))}
        <label className="setup__edition setup__edition--own">
          <input type="radio" name="board-edition" value="own" checked={ownEdition !== null} onClick={() => { if (!ownEdition) chooseOwnBoard() }} onChange={() => {}} />
          <span className="setup__edition-strip" aria-hidden="true">
            {GROUP_ORDER.map((group) => <span key={group} className={`space--group-${group}`} />)}
          </span>
          <span className="setup__edition-text">
            <strong>{own.card}</strong>
            <span className="setup__edition-description">{own.title}</span>
          </span>
        </label>
        {ownEdition && (
          <div className="setup__own-board">
            <strong>{ownEdition.name}</strong>
            <span className="setup__own-board-actions">
              <button ref={editBoardRef} type="button" onClick={() => setEditingBoard(true)}>{own.edit}</button>
              <button type="button" onClick={() => { void share(interpolate(sharedBoardTexts[language].message, { game: GAME_TITLE, board: ownEdition.name }), boardLink(editionId, window.location.origin + import.meta.env.BASE_URL)) }}>{sharedBoardTexts[language].share}</button>
            </span>
            <span role="status">{shared && sharedBoardTexts[language][shared]}</span>
          </div>
        )}
      </fieldset>
      {editingBoard && <OwnBoardEditor language={language} board={ownBoard ?? emptyOwnBoard(editionId)} onChange={typeOwnBoard} onSave={setEditionId} onClose={() => {
        setEditingBoard(false)
        // A chosen board gets the new names also without "Save", unless two spaces share one.
        if (ownEdition) setEditionId((current) => ownEditionIdOf(ownBoard, own.defaultName) ?? current)
      }} />}
      <fieldset className="setup__players">
        <legend>{t.playersTitle}</legend>
        <p className="setup__player-count" aria-live="polite">{interpolate(t.playerCount, { count, max: MAX_PLAYERS })}</p>
        {names.slice(0, count).map((name, i) => (
          <div key={i} role="group" aria-label={interpolate(t.defaultPlayerName, { number: i + 1 })} className="setup__player" style={{ '--player-color': PLAYER_COLORS[i] } as CSSProperties}>
            <div className="setup__player-legend"><PieceChoice seat={i} names={names.slice(0, count)} pieces={pieces} language={language} onChoose={(piece) => setPieces((current) => choosePiece(current, i, piece))} /> <span className="setup__player-legend-text">{interpolate(t.playerName, { number: i + 1 })}</span></div>
            <input type="text" className="setup__player-name" value={name} aria-label={interpolate(t.playerName, { number: i + 1 })} maxLength={20}
              onChange={(e) => setNames((current) => current.map((currentName, index) => index === i ? e.target.value : currentName))} />
            <div className="setup__segmented" role="radiogroup" aria-label={t.playerType}>
              <label>
                <input type="radio" name={`player-controller-${i}`} value="human" checked={controllers[i] === 'human'} onChange={() => {
                  setControllers((current) => current.map((controller, index) => index === i ? 'human' : controller))
                  setNames((current) => current.map((currentName, index) => index === i && isGeneratedComputerName(currentName, i) ? interpolate(t.defaultPlayerName, { number: i + 1 }) : currentName))
                  setValidationError(false)
                }} /> <span>{t.humanPlayer}</span>
              </label>
              <label>
                <input type="radio" name={`player-controller-${i}`} value="computer" checked={controllers[i] === 'computer'} onChange={() => {
                  setControllers((current) => current.map((controller, index) => index === i ? 'computer' : controller))
                  setNames((current) => current.map((currentName, index) => index === i ? getComputerName(i) : currentName))
                  setValidationError(false)
                }} /> <span>{t.computerPlayer}</span>
              </label>
            </div>
            {controllers[i] === 'computer' && (
              <label className="setup__difficulty">
                {t.computerDifficulty}
                <select aria-label={interpolate(t.computerDifficultyForPlayer, { number: i + 1 })} value={difficulties[i] ?? 'normal'} onChange={(e) => setDifficulties((current) => current.map((difficulty, index) => index === i ? e.target.value as ComputerDifficulty : difficulty))}>
                  <option value="easy">{t.difficultyEasy}</option>
                  <option value="normal">{t.difficultyNormal}</option>
                  <option value="hard">{t.difficultyHard}</option>
                </select>
              </label>
            )}
            {canRemovePlayer && i === count - 1 && (
              <button type="button" className="setup__remove-player" onClick={() => { setCount(count - 1); setValidationError(false) }}>
                {interpolate(t.removePlayer, { player: name || interpolate(t.defaultPlayerName, { number: i + 1 }) })}
              </button>
            )}
          </div>
        ))}
        {count < MAX_PLAYERS && (
          <button type="button" className="setup__add-player" onClick={() => setCount(count + 1)}>
            <span aria-hidden="true">+ </span>{t.addPlayer}
          </button>
        )}
        {canRemovePlayer && (
          <PlayerOrder language={language} pieces={pieces} names={names.slice(0, count).map((name, i) => name.trim() || interpolate(t.defaultPlayerName, { number: i + 1 }))}
            onSwap={(from, to) => seat(swapSeats(MAX_PLAYERS, from, to))}
            onRemove={(from) => { seat(leaveSeat(MAX_PLAYERS, count, from)); setCount(count - 1) }} />
        )}
      </fieldset>
      <fieldset className="setup__length">
        <legend>{t.gameLength}</legend>
        <div className="setup__segmented">
          {([['none', t.noRoundLimit], ['rounds', time.byRounds], ['time', time.byTime]] as const).map(([value, label]) => (
            <label key={value}>
              <input type="radio" name="game-length" value={value} checked={length === value} aria-describedby="round-limit-hint" onChange={() => {
                setRoundLimit(value === 'rounds' ? 20 : null)
                setTimeLimit(value === 'time' ? 60 : null)
              }} />
              {' '}<span>{label}</span>
            </label>
          ))}
        </div>
        {length === 'rounds' && (
          <div className="setup__segmented" role="radiogroup" aria-label={time.byRounds}>
            {ROUND_LIMITS.filter((limit) => limit !== null).map((limit) => (
              <label key={limit}>
                <input type="radio" name="round-limit" value={limit} checked={roundLimit === limit} onChange={() => setRoundLimit(limit)} />
                {' '}<span>{interpolate(t.roundCount, { count: limit })}</span>
              </label>
            ))}
          </div>
        )}
        {length === 'time' && (
          <div className="setup__segmented" role="radiogroup" aria-label={time.byTime}>
            {TIME_LIMITS.map((limit) => (
              <label key={limit}>
                <input type="radio" name="time-limit" value={limit} checked={timeLimit === limit} onChange={() => setTimeLimit(limit)} />
                {' '}<span>{interpolate(time.minutes, { count: limit })}</span>
              </label>
            ))}
          </div>
        )}
        <p id="round-limit-hint" className="setup__length-hint">{length === 'time' ? time.hint : length === 'rounds' ? t.roundLimitHint : houseRules.includes('firstBankruptcy') ? rules.untilBankruptcy : t.noRoundLimitHint}</p>
      </fieldset>
      <details className="setup__house-rules">
        <summary>
          <span>{rules.title}</span>
          <span className="setup__house-rules-chosen">{[...houseRules.map((rule) => describeHouseRule(rule, editionId, language).title), ...(extra.length ? [extraTitle] : [])].join(', ') || rules.none}</span>
        </summary>
        {HOUSE_RULES.map((rule) => (
          <label key={rule}>
            <input type="checkbox" name="house-rule" value={rule} checked={houseRules.includes(rule)} aria-describedby={`house-rule-${rule}`}
              onChange={(event) => setHouseRules((current) => HOUSE_RULES.filter((other) => other === rule ? event.target.checked : current.includes(other)))} />
            <span>
              <strong>{describeHouseRule(rule, editionId, language).title}</strong>
              <small id={`house-rule-${rule}`}>{describeHouseRule(rule, editionId, language, houseRules).text}</small>
            </span>
          </label>
        ))}
        <div className="setup__head-start" role="group" aria-labelledby="head-start-title" aria-describedby="head-start-hint">
          <strong id="head-start-title">{extraTitle}</strong>
          <small id="head-start-hint">{headStartTexts[language].hint}</small>
          <div>
            {names.slice(0, count).map((name, seat) => (
              <label key={seat}>
                <input type="checkbox" name="head-start" value={seat} checked={headStart.includes(seat)}
                  onChange={(event) => setHeadStart((current) => event.target.checked ? [...current, seat].sort() : current.filter((other) => other !== seat))} />
                <span>{name || interpolate(t.defaultPlayerName, { number: seat + 1 })}</span>
              </label>
            ))}
          </div>
        </div>
      </details>
      <div className="setup__footer">
        {validationError && <p role="alert">{t.requireHumanPlayer}</p>}
        <KeepAlert language={language} problem={keepProblem} />
        <button type="submit" className="setup__start">{t.startGame}</button>
      </div>
    </form>
    </PiecesContext>
  )
}
