import { describe, expect, it } from 'vitest'
import { getLineWidths, getPhoneSpaceLabel, hyphenateSpaceName } from '../components/phoneSpaceLabel'
import { advanceComputerState } from '../game/ai/driver'
import { readGameSave, saveGame } from '../game/persistence'
import { createGame } from '../game/rules'
import { getCardText } from '../i18n/cardText'
import { EDITIONS, getEdition, isEditionId } from '.'
import { findRepeatedNames, NAMED_SPACES, OWN_NAME_LENGTH, readOwnBoard, toOwnEditionId, type OwnBoard } from './own'

const board = (base: string, names: Record<number, string>, name = 'Our town'): OwnBoard => ({ base, name, names: NAMED_SPACES.map((index) => names[index] ?? '') })
const idOf = (own: OwnBoard) => toOwnEditionId(own, EDITIONS[own.base])
const repeatedOnUsa = (names: Record<number, string>) => findRepeatedNames(board('usa', names), EDITIONS.usa).map((place) => NAMED_SPACES[place])

describe('a board with the player\'s own names', () => {
  it('names streets, railroads and utilities and keeps the rest of its base', () => {
    const id = idOf(board('poland', { 1: '  Polna ', 5: 'Pętla   tramwajowa', 39: 'Rynek' }))
    const own = getEdition(id)
    expect(own).toMatchObject({ id, base: 'poland', name: 'Our town', currency: EDITIONS.poland.currency })
    expect([1, 3, 5, 39, 0].map((index) => own.spaces[index].space.name)).toEqual(['Polna', 'Szczecin', 'Pętla tramwajowa', 'Rynek', 'START'])
    expect(own.spaces.map(({ id: space }) => space)).toEqual(EDITIONS.poland.spaces.map(({ id: space }) => space))
    expect(NAMED_SPACES).toHaveLength(28)
    expect(readOwnBoard(id, EDITIONS)).toEqual(board('poland', { 1: 'Polna', 5: 'Pętla tramwajowa', 39: 'Rynek' }))
    expect(getEdition(id)).toBe(own)
  })

  it.each(['usa', 'europe', 'poland'])('uses the new names on the cards of the %s board', (base) => {
    const own = getEdition(idOf(board(base, Object.fromEntries(NAMED_SPACES.map((index) => [index, `Street ${index}`])))))
    const targets = own.decks.chance.flatMap(({ effect }, card) => effect.type === 'moveTo' ? [[card, own.spaces.find(({ id }) => id === effect.spaceId)!.space] as const] : [])
      .filter(([, space]) => space.type !== 'corner')
    expect(targets.length).toBeGreaterThan(2)
    for (const [card, space] of targets) for (const language of ['en', 'pl', 'es'] as const) expect(getCardText(own, 'chance', card, language)).toContain(space.name)
  })

  it.each([['usa', 'Ulica 100 zł'], ['poland', '$5 Store'], ['poland', '100 zł'], ['europe', '{start}'], ['usa', '$& {space}']])('leaves a name like an amount or a placeholder alone (%s, %s)', (base, name) => {
    const own = getEdition(idOf(board(base, { 39: name })))
    const card = own.decks.chance.findIndex(({ effect }) => effect.type === 'moveTo' && effect.spaceId === own.spaces[39].id)
    for (const language of ['en', 'pl', 'es'] as const) expect(getCardText(own, 'chance', card, language)).toContain(name)
  })

  it('keeps every card of a deck distinct, because a drawn card is found by its text', () => {
    for (const base of ['usa', 'europe', 'poland']) {
      const texts = (edition: string) => new Set(getEdition(edition).decks.chance.map(({ text }) => text)).size
      expect(texts(idOf(board(base, Object.fromEntries(NAMED_SPACES.map((index) => [index, `Street ${index}`])))))).toBe(texts(base))
    }
  })

  it('drops signs that nobody sees', () => {
    expect(repeatedOnUsa({ 1: 'Main', 3: 'Ma\u200bin' })).toEqual([1, 3])
    expect(getEdition(idOf(board('usa', { 1: '\u202eMain\u2066', 3: '\u200b' }))).spaces.slice(1, 4).map(({ space }) => space.name)).toEqual(['Main', 'Community Chest', 'Baltic Avenue'])
  })

  it('finds names that two spaces would share, whatever their case', () => {
    const repeated = repeatedOnUsa
    expect(repeated({ 1: 'Main', 3: 'main ' })).toEqual([1, 3])
    expect(repeated({ 1: 'Boardwalk' })).toEqual([1, 39])
    expect(repeated({ 1: 'Boardwalk', 39: 'Mediterranean Avenue' })).toEqual([])
    expect(repeated({ 1: 'Go' })).toEqual([1])
  })

  it('refuses damaged ids', () => {
    const good = idOf(board('usa', { 1: 'Main' }))
    expect(isEditionId(good)).toBe(true)
    const texts = (change: (all: unknown[]) => unknown) => `own:usa:${JSON.stringify(change(JSON.parse(good.slice(8))))}`
    for (const bad of [
      '', 'own:', 'own:usa', 'own:usa:', 'own:usa:{}', 'own:mars:' + good.slice(8), good + ' ', good.replace('Main', ' Main'),
      texts((all) => all.slice(1)), texts((all) => ['', ...all.slice(1)]), texts((all) => [...all.slice(0, 5), 7, ...all.slice(6)]),
      texts((all) => [...all.slice(0, 5), 'x'.repeat(OWN_NAME_LENGTH + 1), ...all.slice(6)]), texts((all) => [...all.slice(0, 5), 'Main', ...all.slice(6)]),
      'constructor', 'own:constructor:' + good.slice(8),
    ]) expect(isEditionId(bad), bad).toBe(false)
    for (const bad of [null, 7, {}, undefined]) expect(isEditionId(bad)).toBe(false)
    expect(() => getEdition('own:usa:')).toThrow(RangeError)
  })

  it('is played and saved like any other board', () => {
    const editionId = idOf(board('europe', { 1: 'Main', 39: 'Castle' }))
    const start = createGame(['A', 'B', 'C'], { editionId, seed: 5 })
    let game = { ...start, players: start.players.map((player) => ({ ...player, controller: 'computer' as const, difficulty: 'normal' as const })) }
    let seed = 1
    const random = () => (seed = seed * 16807 % 2147483647) / 2147483647
    for (let step = 0; step < 400 && game.phase !== 'gameOver'; step++) game = advanceComputerState(game, random) as typeof game
    let stored: string | null = null
    const storage = { getItem: () => stored, setItem: (_: string, value: string) => { stored = value }, removeItem: () => { stored = null } }
    expect(saveGame(game, storage)).toBe(true)
    expect(readGameSave(storage)).toMatchObject({ status: 'loaded', game: { editionId, owners: game.owners } })
  })
})

describe('long names on the board of a phone', () => {
  it.each([
    ['Marszałkowska', 'Marszał|kowska'],
    ['Świętokrzyska', 'Święto|krzyska'],
    ['Krakowskie Przedm.', 'Krakow|skie Przedm.'],
    ['Niepodległości', 'Niepod|ległości'],
    ['Promenade', 'Promenade'],
    ['Pennsylvania Avenue', 'Pennsyl|vania'],
    ['El constructor', 'El con|structor'],
    ['toString __proto__', 'toString __proto__'],
    ['Park Avenue', 'Park Avenue'],
    ['Rose Avenue', 'Rose Avenue'],
    ['Block 4 / 12', 'Block 4 / 12'],
    ['Skarżysko-Kamienna', 'Skar|żysko-Kamienna'],
    ['Przyczółkowa(szkoła)', 'Przy|czółkowa|(szkoła)'],
  ])('%s breaks as %s', (name, text) => {
    expect(getPhoneSpaceLabel(name).text.replaceAll('\u00ad', '|')).toBe(text)
  })

  it('shows a sign that marks a break inside the program as it was typed', () => {
    expect(getPhoneSpaceLabel('Dom|Ogród').text).toBe('Dom|Ogród')
    expect(hyphenateSpaceName('Dom | Ogród')).toBe('Dom | Ogród')
  })

  it('counts a typed hyphen as the end of a line', () => {
    expect(getPhoneSpaceLabel('Bielsko-Biała')).toMatchObject({ lines: 2 })
    const { whole } = getPhoneSpaceLabel('Bielsko-Biała')
    expect(whole[1]).toBe(getLineWidths('Bielsko-')[0])
    expect(whole[1]).toBeLessThan(whole[0])
  })

  it('needs no more room than the longest printed names', () => {
    const widest = Math.max(...Object.values(EDITIONS).flatMap(({ spaces }) => spaces.map(({ space }) => getPhoneSpaceLabel(space.name).broken[3])))
    for (const name of ['Konstantynopolitańcz', 'Donaudampfschifffahrt'.slice(0, 20), 'Wwwwwwwwwwwwwwwwwwww']) expect(getPhoneSpaceLabel(name).lines).toBeGreaterThan(1)
    expect(getPhoneSpaceLabel('Konstantynopolitańcz').broken[3]).toBeLessThanOrEqual(widest + 0.5)
  })
})
