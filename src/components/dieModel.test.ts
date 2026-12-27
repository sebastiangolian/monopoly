import { describe, expect, it } from 'vitest'
import { PIPS, restingTurn, rollFrame, viewDie, type DieFace } from './dieModel'

/** The size of a face in the picture and its middle, from its matrix. */
function measure({ value, transform }: DieFace) {
  const [a, b, c, d, x, y] = transform.match(/-?[\d.]+/g)!.map(Number)
  return { value, area: Math.abs(a * d - b * c), x, y }
}

const LIES = [1, 2, 3, 4, 5, 6].flatMap((value) => [0, 1].flatMap((index) => Array.from({ length: 24 }, (_, roll) => ({ value, index, roll }))))

describe('the dice on the table', () => {
  it('has as many pips on every face as its value', () => {
    for (const value of [1, 2, 3, 4, 5, 6]) expect(PIPS[value]).toHaveLength(value)
  })

  it('shows the thrown value on the largest face, however it lies', () => {
    for (const { value, index, roll } of LIES) {
      const faces = viewDie(restingTurn(value, index, roll)).faces.filter(({ visible }) => visible).map(measure).sort((one, other) => other.area - one.area)
      const label = JSON.stringify({ value, index, roll, faces })
      expect(faces[0].value, label).toBe(value)
      // At a glance: the sides are at most half as large.
      expect(faces[1].area / faces[0].area, label).toBeLessThan(0.5)
    }
  })

  it('shows only faces that meet on a real die', () => {
    for (const { value, index, roll } of LIES) {
      const { faces } = viewDie(restingTurn(value, index, roll))
      const shown = faces.filter(({ visible }) => visible).map(measure)
      const label = JSON.stringify({ value, index, roll, shown })
      expect(shown.length, label).toBeGreaterThanOrEqual(2)
      for (const one of shown) for (const other of shown) expect(one.value + other.value, label).not.toBe(7)
      // Opposite faces: the middle of one is as far from the centre as that of the other, on the other side.
      for (const { value: other, x, y } of faces.map(measure)) {
        const opposite = measure(faces[7 - other - 1])
        expect([opposite.x + x, opposite.y + y].map(Math.abs), label).toEqual([0, 0])
      }
      if (shown.length < 3) continue
      // 1, 2 and 3 run counter-clockwise around their corner; every face that is swapped for its opposite turns the order.
      const [one, two, three] = shown.sort((a, b) => Math.min(a.value, 7 - a.value) - Math.min(b.value, 7 - b.value))
      const clockwise = Math.sign((two.x - one.x) * (three.y - one.y) - (two.y - one.y) * (three.x - one.x))
      const swapped = shown.filter((face) => face.value > 3).length
      expect(clockwise * (-1) ** swapped, label).toBe(-1)
    }
  })

  it('ends a roll at its place', () => {
    for (const { value, index, roll } of LIES) {
      const end = rollFrame(value, index, roll, 1)
      expect(end.view).toEqual(viewDie(restingTurn(value, index, roll)))
      expect([end.opacity, end.body, end.shadow.transform]).toEqual([1, 'translate(0 0) scale(1)', 'translate(0 0) scale(1)'])
    }
  })
})
