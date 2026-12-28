import { useId, useState, type ReactNode } from 'react'
import { moreAboutTexts } from '../i18n/moreAbout'
import type { Language } from '../i18n/types'
import { interpolate } from '../i18n/ui'

type HintProps = {
  /** What the hint is about. */
  name: string
  hint: string
  language: Language
  /** The setting or the action, described by the hint. */
  children: (hintId: string) => ReactNode
}

/** A row of the Settings menu whose explanation waits behind a button, so that the menu is not a wall of text.
    Screen readers have it as the description all the time. */
export function WithHint({ name, hint, language, children }: HintProps) {
  const [open, setOpen] = useState(false)
  const hintId = useId()
  return (
    <div className="header__preference">
      {children(hintId)}
      <button type="button" className="header__preference-more" aria-expanded={open} aria-controls={hintId} aria-label={interpolate(moreAboutTexts[language], { name })} onClick={() => setOpen(!open)}>
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="9" /><path d="M12 11v5.500M12 7.600v.1" /></svg>
      </button>
      <span id={hintId} className="header__preference-hint" hidden={!open}>{hint}</span>
    </div>
  )
}

type Props = {
  label: string
  hint: string
  language: Language
  checked: boolean
  onChange: (checked: boolean) => void
}

/** A preference that is on or off. */
export default function SettingOption({ label, hint, language, checked, onChange }: Props) {
  return (
    <WithHint name={label} hint={hint} language={language}>
      {(hintId) => (
        <label>
          <input type="checkbox" checked={checked} aria-describedby={hintId} onChange={(event) => onChange(event.target.checked)} />
          <span>{label}</span>
        </label>
      )}
    </WithHint>
  )
}
