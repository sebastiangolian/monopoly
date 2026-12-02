import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { createGame } from '../game/rules'
import { readGameSave, saveGame } from '../game/persistence'
import type { GameState } from '../game/state'
import GameLog from './GameLog'

function memoryStorage() {
  let value: string | null = null
  return {
    getItem: () => value,
    setItem: (_key: string, next: string) => { value = next },
  }
}

describe('localized saved game history', () => {
  it.each([
    ['pl', 'Rozpoczęto grę'],
    ['es', 'Partida iniciada'],
  ] as const)('renders existing structured events in %s after reloading the save', (language, translatedText) => {
    const game: GameState = createGame(['Ann', 'Bob'])
    const storage = memoryStorage()

    expect(saveGame(game, storage)).toBe(true)
    const loaded = readGameSave(storage)
    expect(loaded.status).toBe('loaded')
    if (loaded.status !== 'loaded') return

    const markup = renderToStaticMarkup(<GameLog game={loaded.game} language={language} />)
    expect(markup).toContain(translatedText)
    expect(markup).toContain('Ann')
    expect(markup).toContain('Bob')
  })
})
