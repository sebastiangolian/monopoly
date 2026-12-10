import type { Player } from '../game/state'

/** Letters and digits of a name, without spaces or punctuation (user-perceived characters). */
function nameCharacters(name: string): string[] {
  return Array.from(name.trim()).filter((character) => /[\p{L}\p{N}]/u.test(character))
}

/**
 * Short owner labels for the board: the first three characters of each player's name.
 * Players whose labels would collide (for example the default "Player 1" and "Player 2")
 * get two characters plus their player number, so every owner stays distinct.
 */
export function getOwnerInitials(players: readonly Pick<Player, 'id' | 'name'>[]): Map<number, string> {
  const labels = players.map((player, index) => {
    const characters = nameCharacters(player.name)
    return { id: player.id, number: index + 1, characters, base: (characters.slice(0, 3).join('') || String(index + 1)) }
  })
  const counts = new Map<string, number>()
  for (const { base } of labels) counts.set(base.toLocaleLowerCase(), (counts.get(base.toLocaleLowerCase()) ?? 0) + 1)
  return new Map(labels.map(({ id, number, characters, base }) => [
    id,
    (counts.get(base.toLocaleLowerCase()) ?? 0) > 1 ? characters.slice(0, 2).join('') + number : base,
  ]))
}
