import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import Setup, { hasHumanPlayer } from './Setup'

describe('Setup board edition selection', () => {
  it('shows all registered editions and defaults to USA', () => {
    const markup = renderToStaticMarkup(
      <Setup initialNames={['Alice', 'Bob', 'Cara', 'Dan']} initialCount={2} onStart={vi.fn()} />,
    )
    expect(markup).toContain('name="board-edition"')
    expect(markup.match(/<input[^>]*name="board-edition"[^>]*>/)?.[0]).toContain('checked=""')
    expect(markup).toContain('value="europe"')
    expect(markup).toContain('value="poland"')
    expect(markup).toContain('The original classic Monopoly board.')
    expect(markup).toContain('A tour of iconic European cities.')
    expect(markup).toContain('Klasyczna plansza z polskimi miastami.')
    expect(markup).toContain('value="Alice"')
    expect(markup).toContain('value="Bob"')
    expect(markup).not.toContain('value="Cara"')
    expect(markup).not.toContain('value="Dan"')
  })

  it.each([
    ['usa', 'USA'],
    ['europe', 'Europe'],
    ['poland', 'Polska'],
  ])('restores the previously selected %s edition', (editionId, editionName) => {
    const markup = renderToStaticMarkup(
      <Setup initialEditionId={editionId} onStart={vi.fn()} />,
    )
    const selectedInput = markup.match(/<input[^>]*name="board-edition"[^>]*>/g)?.find((input) => input.includes(`value="${editionId}"`))
    expect(selectedInput).toContain('checked=""')
    expect(markup).toContain(`<strong>${editionName}</strong>`)
  })

  it.each([['en', 'Board edition'], ['pl', 'Edycja planszy'], ['es', 'Edición del tablero']] as const)(
    'localizes the edition selector in %s', (language, label) => {
      const markup = renderToStaticMarkup(<Setup language={language} initialCount={2} initialControllers={['human', 'computer']} onStart={vi.fn()} />)
      expect(markup).toContain(`<legend>${label}</legend>`)
    },
  )

  it('prefills the previous player count and names', () => {
    const markup = renderToStaticMarkup(
      <Setup initialNames={['Alice', 'Bob', 'Cara']} initialCount={3} onStart={vi.fn()} />,
    )
    expect(markup).toContain('3 of 4 players')
    expect(markup).toContain('Remove Cara')
    expect(markup).toContain('value="Alice"')
    expect(markup).toContain('value="Bob"')
    expect(markup).toContain('value="Cara"')
  })

  it.each([
    ['en', 'Player 1 name', 'Player 1'],
    ['pl', 'Imię gracza 1', 'Gracz 1'],
    ['es', 'Nombre del jugador 1', 'Jugador 1'],
  ] as const)('uses localized labels and short default player names for %s', (language, label, defaultName) => {
    const markup = renderToStaticMarkup(<Setup language={language} onStart={vi.fn()} />)
    expect(markup).toContain(`aria-label="${label}"`)
    expect(markup).toContain(`value="${defaultName}"`)
  })

  it('uses Add player / Remove instead of a player-count select and a primary Start game button', () => {
    const markup = renderToStaticMarkup(<Setup onStart={vi.fn()} />)
    expect(markup).not.toContain('<select')
    expect(markup).toContain('Add player</button>')
    expect(markup).not.toContain('class="setup__remove-player"')
    expect(markup).toContain('class="setup__start">Start game</button>')
    expect(markup).toContain('class="setup__edition-strip"')
    expect(markup).toContain('role="radiogroup" aria-label="Player type"')

    const full = renderToStaticMarkup(<Setup initialNames={['A', 'B', 'C', 'D']} initialCount={4} onStart={vi.fn()} />)
    expect(full).not.toContain('Add player</button>')
    expect(full).toContain('Remove D</button>')
  })
})

describe('Setup player controllers', () => {
  it.each([
    ['en', 'Human', 'Computer', 'Computer 2'],
    ['pl', 'Człowiek', 'Komputer', 'Komputer 2'],
    ['es', 'Persona', 'Ordenador', 'Ordenador 2'],
  ] as const)('localizes player controller options and generated computer names in %s', (language, human, computer, generatedName) => {
    const markup = renderToStaticMarkup(<Setup language={language} initialCount={2} initialControllers={['human', 'computer']} onStart={vi.fn()} />)
    expect(markup).toContain(human)
    expect(markup).toContain(computer)
    expect(markup).toContain('name="player-controller-0"')
    expect(markup).toContain('value="human"')
    expect(markup).toContain('value="computer"')
    expect(markup).toContain('type="radio"')
    expect(markup).toContain(`value=\"${generatedName}\"`)
  })

  it.each(['usa', 'europe', 'poland'] as const)('keeps mixed seat controller selections independent on the %s edition', (editionId) => {
    const markup = renderToStaticMarkup(
      <Setup initialEditionId={editionId} initialCount={4} initialControllers={['human', 'computer', 'human', 'computer']} onStart={vi.fn()} />,
    )
    const selectedEdition = markup.match(/<input[^>]*name="board-edition"[^>]*>/g)?.find((input) => input.includes(`value="${editionId}"`))
    expect(selectedEdition).toContain('checked=""')
    for (const [index, controller] of ['human', 'computer', 'human', 'computer'].entries()) {
      const selectedController = markup.match(/<input[^>]*type="radio"[^>]*>/g)?.find((input) => input.includes(`name="player-controller-${index}"`) && input.includes(`value="${controller}"`))
      expect(selectedController).toContain('checked=""')
    }
    expect(markup).toContain('value="Computer 2"')
    expect(markup).toContain('value="Computer 4"')
  })

  it('shows a per-seat difficulty selector only for computer players and defaults to Normal', () => {
    const markup = renderToStaticMarkup(
      <Setup initialCount={3} initialControllers={['human', 'computer', 'computer']} onStart={vi.fn()} />,
    )
    expect(markup).not.toContain('Computer 1 difficulty')
    expect(markup).toContain('Computer 2 difficulty')
    expect(markup).toContain('Computer 3 difficulty')
    expect(markup.match(/aria-label="Computer [23] difficulty"/g)).toHaveLength(2)
    expect(markup).toContain('<option value="normal" selected="">Normal</option>')
    expect(markup).not.toContain('aria-label="Computer 1 difficulty"')
  })

  it.each([
    ['en', 'Difficulty', 'Easy', 'Normal', 'Hard'],
    ['pl', 'Poziom trudności', 'Łatwy', 'Normalny', 'Trudny'],
    ['es', 'Dificultad', 'Fácil', 'Normal', 'Difícil'],
  ] as const)('localizes difficulty controls in %s', (language, label, easy, normal, hard) => {
    const markup = renderToStaticMarkup(
      <Setup language={language} initialCount={2} initialControllers={['human', 'computer']} onStart={vi.fn()} />,
    )
    expect(markup).toContain(label)
    expect(markup).toContain('>' + easy + '</option>')
    expect(markup).toContain('>' + normal + '</option>')
    expect(markup).toContain('>' + hard + '</option>')
  })

  it('restores independent difficulty choices for computer seats', () => {
    const markup = renderToStaticMarkup(
      <Setup
        initialCount={4}
        initialControllers={['human', 'computer', 'computer', 'human']}
        initialDifficulties={[null, 'easy', 'hard', null]}
        onStart={vi.fn()}
      />,
    )
    expect(markup).toContain('<option value="easy" selected="">Easy</option>')
    expect(markup).toContain('<option value="hard" selected="">Hard</option>')
    expect(markup.match(/<select aria-label="Computer [23] difficulty"/g)).toHaveLength(2)
    expect(markup).not.toContain('aria-label="Computer 1 difficulty"')
    expect(markup).not.toContain('aria-label="Computer 4 difficulty"')
  })

  it('supports four independent player controller selectors', () => {
    const markup = renderToStaticMarkup(<Setup initialCount={4} onStart={vi.fn()} />)
    for (let index = 0; index < 4; index++) {
      expect(markup).toContain(`name="player-controller-${index}"`)
    }
  })
})

describe('Setup human-player validation', () => {
  it('accepts one human with one, two or three computer opponents', () => {
    expect(hasHumanPlayer(['human', 'computer'])).toBe(true)
    expect(hasHumanPlayer(['human', 'computer', 'computer'])).toBe(true)
    expect(hasHumanPlayer(['human', 'computer', 'computer', 'computer'])).toBe(true)
  })

  it('rejects a setup containing only computer players', () => {
    expect(hasHumanPlayer(['computer', 'computer'])).toBe(false)
    expect(hasHumanPlayer(['computer', 'computer', 'computer', 'computer'])).toBe(false)
  })
})
