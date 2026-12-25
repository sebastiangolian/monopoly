import type { Language } from '../i18n/types'
import { getUi } from '../i18n/ui'

type Props = {
  language: Language
  onDismiss: () => void
}

/** The game goes on, but closing it would lose it: the device refuses to store the save. */
export default function SaveFailureNotice({ language, onDismiss }: Props) {
  const ui = getUi(language)
  return (
    <aside className="pwa-update save-failure" aria-label={ui.saveFailing}>
      <p role="alert">{ui.saveFailingHint}</p>
      <button type="button" onClick={onDismiss}>{ui.saveFailingDismiss}</button>
    </aside>
  )
}
