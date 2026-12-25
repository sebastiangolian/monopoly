import { describeKeepProblem, type KeepProblem } from '../i18n/otherGames'
import type { Language } from '../i18n/types'

/** Never off the screen: the button was tapped, nothing started, and the next tap loses a game. */
const show = (alert: HTMLElement | null) => alert?.scrollIntoView({ block: 'nearest' })

/** Why the saved game cannot simply wait among the others, and what a second tap does. */
export default function KeepAlert({ language, problem, className }: { language: Language; problem: KeepProblem | null; className?: string }) {
  return problem && <p ref={show} className={className} role="alert">{describeKeepProblem(problem, language)}</p>
}
