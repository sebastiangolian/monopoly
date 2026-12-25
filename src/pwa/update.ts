import { keepGameSave } from '../game/persistence'
import type { GameState } from '../game/state'

export type PwaUpdateResult = 'updated' | 'save-failed' | 'update-failed'

const EDITABLE_ACTIVE_ELEMENT = [
  'input:not([type])',
  'input[type="text"]',
  'input[type="number"]',
  'input[type="search"]',
  'input[type="email"]',
  'input[type="url"]',
  'input[type="tel"]',
  'textarea',
  '[contenteditable="true"]',
].join(', ')

export function isSafeToReload() {
  const hasOpenDialog = document.querySelector(
    '[role="dialog"], [role="alertdialog"], dialog[open]',
  )
  const activeElement = document.activeElement
  const isEditing = typeof HTMLElement !== 'undefined' && activeElement instanceof HTMLElement &&
    activeElement.matches(EDITABLE_ACTIVE_ELEMENT) &&
    !activeElement.hasAttribute('disabled') &&
    !activeElement.hasAttribute('readonly')

  return !hasOpenDialog && !isEditing
}

export function scheduleSafeReload(
  getGame: () => GameState | null,
  reload: () => void = () => window.location.reload(),
  onSaveFailed: () => void = () => {},
) {
  let finished = false
  let observer: MutationObserver | undefined

  const cleanup = () => {
    document.removeEventListener('focusin', check)
    document.removeEventListener('focusout', check)
    document.removeEventListener('input', check)
    observer?.disconnect()
  }

  const check = () => {
    if (finished || !isSafeToReload()) return

    const game = getGame()
    if (game && !keepGameSave(game)) {
      finished = true
      cleanup()
      onSaveFailed()
      return
    }

    finished = true
    cleanup()
    reload()
  }

  document.addEventListener('focusin', check)
  document.addEventListener('focusout', check)
  document.addEventListener('input', check)
  observer = new MutationObserver(check)
  observer.observe(document.documentElement, {
    attributes: true,
    childList: true,
    subtree: true,
  })
  check()

  return () => {
    finished = true
    cleanup()
  }
}

export async function applyPwaUpdate(
  game: GameState | null,
  updateSW: (reloadPage?: boolean) => Promise<void>,
): Promise<PwaUpdateResult> {
  if (game && !keepGameSave(game)) return 'save-failed'

  try {
    await updateSW(true)
    return 'updated'
  } catch {
    return 'update-failed'
  }
}
