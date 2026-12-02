import { useState } from 'react'
import { MAX_PLAYERS, MIN_PLAYERS, PLAYER_COLORS } from '../game/rules'

type SetupProps = {
  initialNames?: string[]
  initialCount?: number
  onStart: (names: string[]) => void
}

export default function Setup({ initialNames, initialCount, onStart }: SetupProps) {
  const [count, setCount] = useState(initialCount ?? MIN_PLAYERS)
  const [names, setNames] = useState<string[]>(() =>
    Array.from({ length: MAX_PLAYERS }, (_, i) => initialNames?.[i] ?? `Player ${i + 1}`),
  )

  return (
    <form
      className="setup"
      aria-labelledby="setup-heading"
      onSubmit={(e) => {
        e.preventDefault()
        onStart(names.slice(0, count))
      }}
    >
      <h2 id="setup-heading">New game</h2>
      <label>
        Players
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
            aria-label={`Player ${i + 1} name`}
            maxLength={20}
            onChange={(e) => setNames((ns) => ns.map((n, j) => (j === i ? e.target.value : n)))}
          />
        </label>
      ))}
      <button type="submit">Start game</button>
    </form>
  )
}
