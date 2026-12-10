import type { Language } from '../i18n/types'
import { getDictionary } from '../i18n/index'
import { interpolate } from '../i18n/ui'

type Props = {
  error: string
  language: Language
  updatedVersion?: string
  onApply: () => void
  /** Shown with a save error: reloads without saving, so a failing save never blocks an update that may fix it. */
  onApplyWithoutSave?: () => void
}

export default function PwaUpdateNotice({ error, language, updatedVersion, onApply, onApplyWithoutSave }: Props) {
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
      {!updatedVersion && error && onApplyWithoutSave && (
        <button type="button" className="pwa-update__anyway" onClick={onApplyWithoutSave}>{t.pwa.updateAnyway}</button>
      )}
    </aside>
  )
}
