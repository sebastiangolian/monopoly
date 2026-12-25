import { useState } from 'react'
import { gameFileName, writeGameFile } from '../game/game-file'
import type { GameState } from '../game/state'
import { gameFileTexts } from '../i18n/gameFile'
import type { Language } from '../i18n/types'

function download(file: File) {
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = file.name
  document.body.append(link)
  link.click()
  link.remove()
  // The browser reads the address after the click.
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

/** Hands the game over as a file: through the share sheet on a phone, which can send it straight to another one. */
export default function SaveGameFile({ game, language, share }: { game: GameState; language: Language; share: boolean }) {
  const [failed, setFailed] = useState(false)
  const t = gameFileTexts[language]
  const save = async () => {
    const text = writeGameFile(game)
    setFailed(text === null)
    if (text === null) return
    // Browsers share text files, but not every other type.
    const file = new File([text], gameFileName(new Date()), { type: 'text/plain' })
    if (share && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file] })
        return
      } catch (error) {
        // Closing the share sheet is a decision, not a failure; a second tap finds the sheet already open.
        if (error instanceof DOMException && (error.name === 'AbortError' || error.name === 'InvalidStateError')) return
      }
    }
    download(file)
  }
  return (
    <div className="header__preference header__game-file">
      <button type="button" aria-describedby="save-game-file-hint" onClick={() => { void save() }}>{t.save}</button>
      <span id="save-game-file-hint" className="header__preference-hint">{t.saveHint}</span>
      {failed && <span role="alert">{t.saveFailed}</span>}
    </div>
  )
}
