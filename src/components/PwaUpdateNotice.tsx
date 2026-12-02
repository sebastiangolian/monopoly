import type { Language } from '../i18n/types'
import { getUi } from '../i18n/ui'

type Props = {
  language?: Language
  error: string
  onApply: () => void
}

export default function PwaUpdateNotice({ language = 'en', error, onApply }: Props) {
  const t = getUi(language).panel
  return (
    <aside className="pwa-update" aria-label={t.updateLabel}>
      <p role="status" aria-live="polite" aria-atomic="true">
        {t.updateAvailable}
      </p>
      {error && <p role="alert">{error}</p>}
      <button type="button" onClick={onApply}>{t.reloadToUpdate}</button>
    </aside>
  )
}
