import type { ComputerTurnSpeed } from '../game/ai/turn-preferences'
import type { Language } from '../i18n/types'
import { getDictionary } from '../i18n/index'

/** The computer turn speed in the Settings menu; phones have no room for it beside the board. */
export default function ComputerSpeedSelect({ speed, language, onChange }: { speed: ComputerTurnSpeed; language: Language; onChange: (speed: ComputerTurnSpeed) => void }) {
  const { game } = getDictionary(language)
  return (
    <label className="header__preference header__computer-speed">
      <span>{game.computerSpeed}</span>
      <select value={speed} onChange={(event) => onChange(event.target.value as ComputerTurnSpeed)}>
        <option value="slow">{game.speedSlow}</option>
        <option value="normal">{game.speedNormal}</option>
        <option value="fast">{game.speedFast}</option>
        <option value="instant">{game.speedInstant}</option>
      </select>
    </label>
  )
}
