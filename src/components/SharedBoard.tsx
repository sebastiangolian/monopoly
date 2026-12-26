import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { EDITIONS } from '../editions'
import { readOwnBoard, type OwnBoard } from '../editions/own'
import { boardAtStake, ownEditionIdOf } from '../game/own-board'
import { readBoardLink } from '../game/shared-board'
import { ownBoardTexts } from '../i18n/ownBoard'
import { sharedBoardTexts } from '../i18n/sharedBoard'
import type { Language } from '../i18n/types'
import { interpolate } from '../i18n/ui'

/** Asks about a board that came with the link: it may take the place of one the player has typed. */
export default function SharedBoard({ language, chosenEdition, onTake }: { language: Language; /** The edition in the new game form. */ chosenEdition: () => string; onTake: (editionId: string, board: OwnBoard) => void }) {
  const [link, setLink] = useState<string | null>(null)
  useEffect(() => {
    // A link opened while the app runs changes only the part after the "#".
    const read = () => {
      const found = readBoardLink(window.location.hash)
      if (!found) return
      // Reloading the page does not ask again.
      window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search)
      setLink(found)
    }
    read()
    window.addEventListener('hashchange', read)
    return () => window.removeEventListener('hashchange', read)
  }, [])
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => { if (link && !dialog.current?.open) dialog.current?.showModal() }, [link])
  if (!link) return null

  const t = sharedBoardTexts[language]
  const board = readOwnBoard(link, EDITIONS)
  const { defaultName } = ownBoardTexts[language]
  const old = boardAtStake(chosenEdition())
  const close = () => dialog.current?.close()
  return createPortal(
    <dialog ref={dialog} className="how-to-play shared-board" aria-labelledby="shared-board-title" onClose={() => setLink(null)}>
      <h2 id="shared-board-title">{board ? interpolate(t.title, { board: board.name }) : t.damagedTitle}</h2>
      {board ? <>
        {board.names.some(Boolean) && <p>{interpolate(t.names, { names: board.names.filter(Boolean).join(', ') })}</p>}
        <p>{interpolate(t.from, { edition: EDITIONS[board.base].name })} {t.later}</p>
        {old && ownEditionIdOf(old, defaultName) !== link && <p><strong>{interpolate(t.replaces, { board: old.name.trim() || defaultName })}</strong></p>}
      </> : <p>{t.damaged}</p>}
      <div className="shared-board__actions">
        {board && <button type="button" className="shared-board__take" onClick={() => { onTake(link, board); close() }}>{t.take}</button>}
        <button type="button" onClick={close}>{board ? t.leave : 'OK'}</button>
      </div>
    </dialog>,
    document.body,
  )
}
