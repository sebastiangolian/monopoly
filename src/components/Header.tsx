import type { Language } from '../i18n/types'
import { getDictionary } from '../i18n/index'

type HeaderProps = {
  title: string
  language?: Language
  onLanguageChange?: (language: Language) => void
}

export default function Header({ title, language = 'en', onLanguageChange }: HeaderProps) {
  const t = getDictionary(language)
  return (
    <header className="header">
      <h1 className="header__title">
        {title}
        <span className="header__version" title={`Commit: ${__APP_COMMIT_SHA__}`} aria-label={`Version ${__APP_VERSION__}, commit ${__APP_COMMIT_SHA__}`}>
          v{__APP_VERSION__}
        </span>
      </h1>
      <label className="header__language">
        <span>{t.header.language}</span>
        <select aria-label={t.header.language} value={language} onChange={(event) => onLanguageChange?.(event.target.value as Language)}>
          <option value="en">{t.header.english}</option>
          <option value="pl">{t.header.polish}</option>
          <option value="es">{t.header.spanish}</option>
        </select>
      </label>
    </header>
  )
}
