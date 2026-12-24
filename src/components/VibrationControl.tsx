import { useEffect, useRef, useState } from 'react'
import type { GameEvent } from '../game/events'
import type { Language } from '../i18n/types'
import { getUi } from '../i18n/ui'
import { DICE_VIBRATION, getVibration, persistVibration, readVibration } from './vibration'

type VibrationControlProps = {
  /** Events the board already shows, so the phone does not run ahead of the piece. */
  events: readonly GameEvent[] | undefined
  /** Changes with every roll of the dice. */
  rollId: number
  language: Language
}

/** Phones that can vibrate: ticks for the dice, payments, cards and a new turn, with a switch in Settings. */
export default function VibrationControl({ events, rollId, language }: VibrationControlProps) {
  const ui = getUi(language)
  const [enabled, setEnabled] = useState(readVibration)
  const [supported, setSupported] = useState(false)
  const lastRoll = useRef(rollId)
  const lastEvent = useRef(events?.at(-1)?.id ?? 0)
  useEffect(() => setSupported('vibrate' in navigator), [])

  useEffect(() => {
    const rolled = rollId > lastRoll.current
    lastRoll.current = rollId
    if (rolled && enabled) navigator.vibrate?.([...DICE_VIBRATION])
  }, [rollId, enabled])

  useEffect(() => {
    const fresh = (events ?? []).filter((event) => event.id > lastEvent.current)
    lastEvent.current = events?.at(-1)?.id ?? 0
    const pattern = getVibration(fresh)
    if (pattern && enabled) navigator.vibrate?.([...pattern])
  }, [events, enabled])

  if (!supported) return null
  return (
    <div className="header__preference">
      <label>
        <input type="checkbox" checked={enabled} onChange={(event) => {
          setEnabled(event.target.checked)
          persistVibration(event.target.checked)
        }} />
        <span>{ui.panel.vibration}</span>
      </label>
    </div>
  )
}
