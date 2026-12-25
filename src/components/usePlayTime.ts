import { useEffect, useRef } from 'react'

/**
 * Measures how long the players play and hands it over when a turn is over: in the middle of one it would
 * change the game under what the player is doing. The time of another game never counts for this one.
 */
export function usePlayTime(running: boolean, game: unknown, turn: string, add: (milliseconds: number) => void) {
  const played = useRef(0)
  const measured = useRef(game)
  useEffect(() => {
    if (!running) return
    const since = performance.now()
    return () => { played.current += performance.now() - since }
  }, [running, turn, game])
  useEffect(() => {
    const milliseconds = played.current
    played.current = 0
    if (measured.current === game && milliseconds > 0) add(milliseconds)
    measured.current = game
    // Only the next turn adds the time of the one before.
  }, [turn, game])
}
