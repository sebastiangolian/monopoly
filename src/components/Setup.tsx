import { useEffect, useState } from 'react'
import type { Language } from '../i18n/types'
import { getUi, interpolate } from '../i18n/ui'
import { LANGUAGES } from '../i18n/types'
import { MAX_PLAYERS, MIN_PLAYERS, PLAYER_COLORS } from '../game/rules'
import type { PlayerController } from '../game/state'
import { DEFAULT_EDITION_ID, EDITIONS } from '../editions'
import type { Edition } from '../editions/types'

export function hasHumanPlayer(controllers: readonly PlayerController[]): boolean {
  return controllers.includes('human')
}

type SetupProps = {
  language?: Language
  initialNames?: string[]
  initialCount?: number
  initialEditionId?: string
  initialControllers?: PlayerController[]
  onStart: (names: string[], controllers: PlayerController[], editionId: string) => void
}

export default function Setup({
  initialNames,
  initialCount,
  initialEditionId = DEFAULT_EDITION_ID,
  initialControllers,
  onStart,
  language = 'en',
}: SetupProps) {
  const t = getUi(language)
  const [count, setCount] = useState(initialCount ?? MIN_PLAYERS)
  const [editionId, setEditionId] = useState(initialEditionId)
  const [controllers, setControllers] = useState<PlayerController[]>(() =>
    Array.from({ length: MAX_PLAYERS }, (_, i) => initialControllers?.[i] ?? 'human'),
  )
  const [validationError, setValidationError] = useState(false)
  const [names, setNames] = useState<string[]>(() =>
    Array.from({ length: MAX_PLAYERS }, (_, i) => initialNames?.[i] ?? interpolate(initialControllers?.[i] === 'computer' ? t.computerName : t.playerName, { number: i + 1 })),
  )

  useEffect(() => {
    setNames((current) => current.map((name, index) => {
      const number = index + 1
      const isDefault = LANGUAGES.some((candidate) => name === interpolate(getUi(candidate).playerName, { number }))
      const isComputerDefault = LANGUAGES.some((candidate) => name === interpolate(getUi(candidate).computerName, { number }))
      return isDefault ? interpolate(t.playerName, { number }) : isComputerDefault ? interpolate(t.computerName, { number }) : name
    }))
  }, [language, t.playerName, t.computerName])

  return (
    <form
      className="setup"
      aria-labelledby="setup-heading"
      onSubmit={(e) => {
        e.preventDefault()
        if (!hasHumanPlayer(controllers.slice(0, count))) {
          setValidationError(true)
          return
        }
        onStart(names.slice(0, count), controllers.slice(0, count), editionId)
      }}
    >
      <h2 id="setup-heading">{t.setupTitle}</h2>
      <fieldset className="setup__editions">
        <legend>{t.editionLabel}</legend>
        {Object.values(EDITIONS).map((edition: Edition) => (
          <label key={edition.id} className="setup__edition">
            <input type="radio" name="board-edition" value={edition.id} checked={editionId === edition.id} onChange={() => setEditionId(edition.id)} />
            <span>
              <strong>{edition.name}</strong>
              <span className="setup__edition-description">{edition.description.short}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <label>
        {t.players}
        <select value={count} onChange={(e) => setCount(Number(e.target.value))}>
          {Array.from({ length: MAX_PLAYERS - MIN_PLAYERS + 1 }, (_, i) => MIN_PLAYERS + i).map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
      </label>
      {names.slice(0, count).map((name, i) => (
        <fieldset key={i} className="setup__player">
          <legend><span className="token" style={{ background: PLAYER_COLORS[i] }} aria-hidden="true" /> {interpolate(t.playerName, { number: i + 1 })}</legend>
          <label>
            <input type="radio" name={`player-controller-${i}`} value="human" checked={controllers[i] === 'human'} onChange={() => {
              setControllers((current) => current.map((controller, index) => index === i ? 'human' : controller))
              setNames((current) => current.map((currentName, index) => index === i && currentName === interpolate(t.computerName, { number: i + 1 }) ? interpolate(t.playerName, { number: i + 1 }) : currentName))
              setValidationError(false)
            }} /> {t.humanPlayer}
          </label>
          <label>
            <input type="radio" name={`player-controller-${i}`} value="computer" checked={controllers[i] === 'computer'} onChange={() => {
              setControllers((current) => current.map((controller, index) => index === i ? 'computer' : controller))
              setNames((current) => current.map((currentName, index) => index === i ? interpolate(t.computerName, { number: i + 1 }) : currentName))
              setValidationError(false)
            }} /> {t.computerPlayer}
          </label>
          <label>
            <input type="text" value={name} aria-label={interpolate(t.playerName, { number: i + 1 })} maxLength={20}
              onChange={(e) => setNames((current) => current.map((currentName, index) => index === i ? e.target.value : currentName))} />
          </label>
        </fieldset>
      ))}
      {validationError && <p role="alert">{t.requireHumanPlayer}</p>}
      <button type="submit">{t.startGame}</button>
    </form>
  )
}
