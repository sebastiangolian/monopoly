import { describe, expect, it } from 'vitest'
import { getOwnerInitials } from './ownerInitials'
import { getComputerName, isGeneratedComputerName, withDistinctComputerNames } from './computerNames'

describe('computer names', () => {
  it('are short and give every owner different initials', () => {
    const names = [0, 1, 2, 3].map(getComputerName)
    expect(names.every((name) => name.length <= 5)).toBe(true)
    expect([...getOwnerInitials(names.map((name, id) => ({ id, name }))).values()]).toEqual(names.map((name) => name.slice(0, 3)))
  })

  it('recognise the numbered names of earlier versions, but not a typed name', () => {
    for (const name of ['Leo', 'Computer 2', 'Komputer 2', 'Ordenador 2']) expect(isGeneratedComputerName(name, 1), name).toBe(true)
    expect(isGeneratedComputerName('Komputer 3', 1)).toBe(false)
    expect(isGeneratedComputerName('Bartek', 1)).toBe(false)
  })

  it('give way to a person with the same name', () => {
    const controllers = ['human', 'computer', 'computer', 'computer'] as const
    expect(withDistinctComputerNames(['leo ', 'Leo', 'Mia', 'Tom'], controllers)).toEqual(['leo ', 'Ada', 'Mia', 'Tom'])
    expect(withDistinctComputerNames(['Tom', 'Leo', 'Mia', 'Tom'], controllers)).toEqual(['Tom', 'Leo', 'Mia', 'Ada'])
    expect(withDistinctComputerNames(['Ann', 'Leo', 'Mia', 'Tom'], controllers)).toEqual(['Ann', 'Leo', 'Mia', 'Tom'])
  })
})
