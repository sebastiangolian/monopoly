import { useEffect, useState } from 'react'
import type { Language } from '../i18n/types'
import { getUi, interpolate } from '../i18n/ui'
import { LANGUAGES } from '../i18n/types'
import { MAX_PLAYERS, MIN_PLAYERS, PLAYER_COLORS } from '../game/rules'
import { DEFAULT_EDITION_ID, EDITIONS } from '../editions'
import type { Edition } from '../editions/types'

type SetupProps = {
  language?: Language
  initialNames?: string[]
  initialCount?: number
  initialEditionId?: string
  onStart: (names: string[], editionId: string) => void
}

export default function Setup({
  initialNames,
  initialCount,
  initialEditionId = DEFAULT_EDITION_ID,
  onStart,
  language = 'en',
}: SetupProps) {
  const t = getUi(language)
  const [count, setCount] = useState(initialCount ?? MIN_PLAYERS)
  const [editionId, setEditionId] = useState(initialEditionId)
  const [names, setNames] = useState<string[]>(() =>
    Array.from({ length: MAX_PLAYERS }, (_, i) => initialNames?.[i] ?? interpolate(t.playerName, { number: i + 1 })),
  )

  useEffect(() => {
    setNames((current) => current.map((name, index) => {
      const number = index + 1
      const isDefault = LANGUAGES.some((candidate) => name === interpolate(getUi(candidate).playerName, { number }))
      return isDefault ? interpolate(t.playerName, { number }) : name
    }))
  }, [language, t.playerName])

  return (
    <form
      className="setup"
      aria-labelledby="setup-heading"
      onSubmit={(e) => {
        e.preventDefault()
        onStart(names.slice(0, count), editionId)
      }}
    >
      <h2 id="setup-heading">{t.setupTitle}</h2>
      <fieldset className="setup__editions">
        <legend>{t.editionLabel}</legend>
        {Object.values(EDITIONS).map((edition: Edition) => (
          <label key={edition.id} className="setup__edition">
            <input
              type="radio"
              name="board-edition"
              value={edition.id}
              checked={editionId === edition.id}
              onChange={() => setEditionId(edition.id)}
            />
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
          {Array.from({ length: MAX_PLAYERS - MIN_PLAYERS + 1 }, (_, i) => MIN_PLAYERS + i).map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </label>
      {names.slice(0, count).map((name, i) => (
        <label key={i}>
          <span className="token" style={{ background: PLAYER_COLORS[i] }} aria-hidden="true" />
          <input
            type="text"
            value={name}
            aria-label={interpolate(t.playerName, { number: i + 1 })}
            maxLength={20}
            onChange={(e) => setNames((ns) => ns.map((n, j) => (j === i ? e.target.value : n)))}
          />
        </label>
      ))}
      <button type="submit">{t.startGame}</button>
    </form>
  )
}
