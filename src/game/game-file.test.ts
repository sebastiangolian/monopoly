import { describe, expect, it } from 'vitest'
import { GAME_FILE_LIMIT, gameFileName, readGameFile, writeGameFile } from './game-file'
import { createGame, PLAYER_COLORS } from './rules'

const game = () => createGame(['Aleksandra', 'Maksymilian'], { seed: 7 })

describe('game file', () => {
  it('brings the same game back', () => {
    const original = game()
    expect(readGameFile(writeGameFile(original)!)).toEqual({ status: 'loaded', game: original })
  })

  it('reads a file with a byte order mark', () => {
    expect(readGameFile(`\uFEFF${writeGameFile(game())}`).status).toBe('loaded')
  })

  it.each(['', 'shopping list', '{}', '[]', 'null', '{"version":2,"game":{}}', '{"version":2,"game":null}'])('refuses %j', (text) => {
    expect(readGameFile(text)).toEqual({ status: 'invalid' })
  })

  it('refuses a file cut short and one that is far too big', () => {
    const text = writeGameFile(game())!
    expect(readGameFile(text.slice(0, -20))).toEqual({ status: 'invalid' })
    expect(readGameFile(text + ' '.repeat(GAME_FILE_LIMIT))).toEqual({ status: 'invalid' })
  })

  it('tells a newer version from a damaged file', () => {
    const text = JSON.stringify({ ...JSON.parse(writeGameFile(game())!), version: 99 })
    expect(readGameFile(text)).toEqual({ status: 'unsupported-version' })
  })

  it('keeps to the names and colours the game allows', () => {
    const envelope = JSON.parse(writeGameFile(game())!)
    envelope.game.players[0].name = `  ${'A'.repeat(500)}`
    envelope.game.players[1].color = 'url(https://example.com/x.png)'
    const read = readGameFile(JSON.stringify(envelope))
    if (read.status !== 'loaded') throw new Error(read.status)
    expect(read.game.players[0].name).toBe('A'.repeat(20))
    expect(read.game.players[1].color).toBe(PLAYER_COLORS[1])
  })

  it('keeps the chosen pieces and refuses one that does not exist', () => {
    const text = writeGameFile(createGame(['Ann', 'Bob'], { seed: 7, pieces: [7, 0] }))!
    expect(readGameFile(text)).toMatchObject({ status: 'loaded', game: { players: [{ piece: 7 }, { piece: 0 }] } })
    expect(readGameFile(text.replace('"piece":7', '"piece":8'))).toEqual({ status: 'invalid' })
  })

  it('does not touch the save in the browser', () => {
    const before = globalThis.localStorage?.getItem('monopoly.game.save') ?? null
    readGameFile(writeGameFile(game())!)
    expect(globalThis.localStorage?.getItem('monopoly.game.save') ?? null).toBe(before)
  })

  it('names the file after the day', () => {
    expect(gameFileName(new Date(2026, 0, 5))).toBe('monopoly-2026-01-05.txt')
  })
})
