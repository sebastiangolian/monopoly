import { describe, expect, it } from 'vitest'
import { EDITIONS } from '../editions'
import { NAMED_SPACES, toOwnEditionId } from '../editions/own'
import { boardLink, readBoardLink } from './shared-board'

const page = 'https://example.com/monopoly/'
const board = (names: readonly string[], base = 'poland') => toOwnEditionId({ base, name: 'Mój "Śródmiejski"', names: NAMED_SPACES.map((_, place) => names[place] ?? '') }, EDITIONS[base])
const hashOf = (link: string) => new URL(link).hash

describe('a link with a board', () => {
  it('brings the same board to the other device', () => {
    for (const id of [board(['Żółwia Łąka', 'Plac 🎡', 'O\'Higgins, 5']), board([], 'spain'), board(NAMED_SPACES.map((_, place) => `Ulica Źdźbła nr ${place + 1}`))]) {
      const link = boardLink(id, page)
      expect(link).toMatch(/^https:\/\/example\.com\/monopoly\/#board=[\w-]+$/)
      expect(readBoardLink(hashOf(link))).toBe(id)
    }
  })

  it('tells a damaged link from an address without a board', () => {
    const hash = hashOf(boardLink(board(['Rynek']), page))
    expect(readBoardLink('')).toBeNull()
    expect(readBoardLink('#other')).toBeNull()
    for (const damaged of ['#board=', '#board=%%%', hash.slice(0, -7), hash.replace('=', '=x')]) expect(readBoardLink(damaged)).toBe('damaged')
    // Only boards of players: a printed edition has no link.
    expect(readBoardLink(`#board=${btoa('usa')}`)).toBe('damaged')
  })
})
