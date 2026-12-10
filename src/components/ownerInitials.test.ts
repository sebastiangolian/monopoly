import { describe, expect, it } from 'vitest'
import { getOwnerInitials } from './ownerInitials'

const players = (...names: string[]) => names.map((name, id) => ({ id, name }))

describe('owner initials on the board', () => {
  it('uses the first three characters of each name', () => {
    expect([...getOwnerInitials(players('Anna', 'Bartek', 'Żaneta', 'Ed')).values()]).toEqual(['Ann', 'Bar', 'Żan', 'Ed'])
  })

  it('skips spaces and punctuation', () => {
    expect([...getOwnerInitials(players('J. R. Ewing', '  Bo ')).values()]).toEqual(['JRE', 'Bo'])
  })

  it.each([
    ['en', ['Player 1', 'Player 2', 'Player 3'], ['Pl1', 'Pl2', 'Pl3']],
    ['pl', ['Gracz 1', 'Gracz 2'], ['Gr1', 'Gr2']],
    ['es', ['Jugador 1', 'Jugador 2', 'Jugador 3', 'Jugador 4'], ['Ju1', 'Ju2', 'Ju3', 'Ju4']],
  ] as const)('keeps default %s names distinct with the player number', (_, names, expected) => {
    expect([...getOwnerInitials(players(...names)).values()]).toEqual(expected)
  })

  it('disambiguates only the colliding names, ignoring case', () => {
    expect([...getOwnerInitials(players('Annabel', 'anna', 'Bob')).values()]).toEqual(['An1', 'an2', 'Bob'])
  })

  it('falls back to the player number for a name without letters', () => {
    expect([...getOwnerInitials(players('!!!', 'Bob')).values()]).toEqual(['1', 'Bob'])
  })
})
