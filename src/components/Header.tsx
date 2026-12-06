import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import type { Language } from '../i18n/types'
import { getDictionary } from '../i18n/index'

type HeaderProps = {
  title: string
  language?: Language
  onLanguageChange?: (language: Language) => void
  /** Device and game preferences shown in the header's Settings menu (Stage 53). */
  settings?: ReactNode
}

export default function Header({ title, language = 'en', onLanguageChange, settings }: HeaderProps) {
  const t = getDictionary(language)
  return (
    <header className="header">
      <h1 className="header__title">
        {title}
        <span className="header__version" title={`Commit: ${__APP_COMMIT_SHA__}`} aria-label={`Version ${__APP_VERSION__}, commit ${__APP_COMMIT_SHA__}`}>
          v{__APP_VERSION__}
        </span>
      </h1>
      <div className="header__controls">
        <label className="header__language">
          <span>{t.header.language}</span>
          <select aria-label={t.header.language} value={language} onChange={(event) => onLanguageChange?.(event.target.value as Language)}>
            <option value="en">{t.header.english}</option>
            <option value="pl">{t.header.polish}</option>
            <option value="es">{t.header.spanish}</option>
          </select>
        </label>
        {settings && <SettingsMenu label={t.header.settings}>{settings}</SettingsMenu>}
      </div>
    </header>
  )
}

/**
 * A disclosure menu. Its content stays mounted while closed (hidden), so effects such as the
 * screen wake lock keep running after the menu is closed.
 */
function SettingsMenu({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const menuId = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setOpen(false)
      buttonRef.current?.focus()
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  return (
    <div className="header__settings" ref={rootRef}>
      <button ref={buttonRef} type="button" className="header__settings-button" aria-expanded={open} aria-controls={menuId} onClick={() => setOpen((value) => !value)}>
        <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h0a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v0a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
        </svg>
        <span>{label}</span>
      </button>
      <div id={menuId} className="header__settings-menu" role="group" aria-label={label} hidden={!open} onClick={(event) => {
        // Actions that open their own dialog (e.g. Restart) close the menu first.
        if ((event.target as HTMLElement).closest('[data-closes-menu]')) setOpen(false)
      }}>
        {children}
      </div>
    </div>
  )
}
