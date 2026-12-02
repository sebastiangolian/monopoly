import type { Language } from '../i18n/types'
import { getDictionary } from '../i18n/index'
import { interpolate } from '../i18n/ui'

type Props = {
  error: string
  language: Language
  updatedVersion?: string
  onApply: () => void
}

export default function PwaUpdateNotice({ error, language, updatedVersion, onApply }: Props) {
  const t = getDictionary(language)
  const message = updatedVersion
    ? interpolate(t.pwa.updatedToVersion, { version: updatedVersion })
    : t.pwa.updateAvailable

  return (
    <aside className="pwa-update" aria-label={t.pwa.applicationUpdate}>
      <p role="status" aria-live="polite" aria-atomic="true">
        {message}
      </p>
      {error && <p role="alert">{error}</p>}
      {!updatedVersion && <button type="button" onClick={onApply}>{t.pwa.reloadToUpdate}</button>}
    </aside>
  )
}
