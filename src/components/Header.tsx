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
      <h1>{title}</h1>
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
