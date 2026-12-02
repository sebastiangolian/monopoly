import { saveGame } from '../game/persistence'
import type { GameState } from '../game/state'

export type PwaUpdateResult = 'updated' | 'save-failed' | 'update-failed'

export async function applyPwaUpdate(
  game: GameState | null,
  updateSW: (reloadPage?: boolean) => Promise<void>,
): Promise<PwaUpdateResult> {
  if (game && !saveGame(game)) return 'save-failed'

  try {
    await updateSW(true)
    return 'updated'
  } catch {
    return 'update-failed'
  }
}
