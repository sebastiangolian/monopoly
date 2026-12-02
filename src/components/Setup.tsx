import { useEffect, useState } from 'react'
import type { Language } from '../i18n/types'
import { getUi, interpolate } from '../i18n/ui'
import { LANGUAGES } from '../i18n/types'
import { MAX_PLAYERS, MIN_PLAYERS, PLAYER_COLORS } from '../game/rules'

type SetupProps = {
  language?: Language
  initialNames?: string[]
  initialCount?: number
  onStart: (names: string[]) => void
}

export default function Setup({ initialNames, initialCount, onStart, language = 'en' }: SetupProps) {
  const t = getUi(language)
  const [count, setCount] = useState(initialCount ?? MIN_PLAYERS)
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
        onStart(names.slice(0, count))
      }}
    >
      <h2 id="setup-heading">{t.setupTitle}</h2>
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
