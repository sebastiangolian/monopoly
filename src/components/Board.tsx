import type { ReactNode } from 'react'
import { SPACES } from '../board/spaces'
import type { Player } from '../game/state'
import Space, { type BoardSide } from './Space'

type BoardProps = {
  /** Content for the central area (future game status, players, controls). */
  children?: ReactNode
  players?: readonly Player[]
  activePlayerId?: number
}

const SIZE = 11

/** Maps a space index (0 = GO, clockwise) to its grid cell and board side. */
function place(index: number): { row: number; col: number; side: BoardSide } {
  if (index % 10 === 0) {
    const corners = [
      { row: SIZE, col: SIZE },
      { row: SIZE, col: 1 },
      { row: 1, col: 1 },
      { row: 1, col: SIZE },
    ]
    return { ...corners[index / 10], side: 'corner' }
  }
  if (index < 10) return { row: SIZE, col: SIZE - index, side: 'bottom' }
  if (index < 20) return { row: SIZE - (index - 10), col: 1, side: 'left' }
  if (index < 30) return { row: 1, col: index - 20 + 1, side: 'top' }
  return { row: index - 30 + 1, col: SIZE, side: 'right' }
}

export default function Board({ children, players = [], activePlayerId }: BoardProps) {
  return (
    <div className="board" role="list" aria-label="Monopoly board">
      {SPACES.map((space, index) => {
        const { row, col, side } = place(index)
        return (
          <Space
            key={index}
            space={space}
            side={side}
            style={{ gridRow: row, gridColumn: col }}
            tokens={players.filter((p) => !p.bankrupt && p.position === index)}
            activePlayerId={activePlayerId}
          />
        )
      })}
      <div className="board__center">{children}</div>
    </div>
  )
}
