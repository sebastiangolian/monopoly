import { useEffect, useRef } from 'react'

/**
 * Measures how long the players play and hands it over when a turn is over: in the middle of one it would
 * change the game under what the player is doing. It comes with the round it was played in, which may be over
 * with that turn. The time of another game never counts for this one.
 */
export function usePlayTime(running: boolean, game: unknown, turn: string, round: number, add: (milliseconds: number, round: number) => void) {
  const played = useRef(0)
  const measured = useRef({ game, round })
  useEffect(() => {
    if (!running) return
    const since = performance.now()
    return () => { played.current += performance.now() - since }
  }, [running, turn, game])
  useEffect(() => {
    const milliseconds = played.current
    played.current = 0
    if (measured.current.game === game && milliseconds > 0) add(milliseconds, measured.current.round)
    measured.current = { game, round }
    // Only the next turn adds the time of the one before.
  }, [turn, game])
}
