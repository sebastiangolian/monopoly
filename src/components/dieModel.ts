/** A point or a direction above the table: x to the right, y up, z towards the player. */
type Vector = readonly [number, number, number]
/** The images of the three axes of the die. */
type Turn = readonly [Vector, Vector, Vector]

export type DieFace = {
  value: number
  /** Turned to the player far enough to show its pips; what is left of the others is the rounded edge. */
  visible: boolean
  /** Places a square with the centre at 0,0 and sides of `2 * HALF` on the screen. */
  transform: string
  fill: string
}
export type DieView = { body: string; faces: readonly DieFace[]; edge: string }
export type DieFrame = { view: DieView; body: string; shadow: { transform: string; opacity: number }; opacity: number }

/** Half an edge of the die, in units of a picture that is 110 wide. */
export const HALF = 46
/** The radius of the rounded edges and corners. */
export const ROUNDING = 15
/** The player looks down at the table: the top face is the largest, two sides show below it. */
const ELEVATION = (64 * Math.PI) / 180
const SIN = Math.sin(ELEVATION)
const COS = Math.cos(ELEVATION)
const LIGHT: Vector = [-0.42, 0.84, 0.34]
const LIT = [255, 253, 246]
const SHADED = [158, 146, 122]

/** Pips on a grid from -1 to 1 for each value. */
export const PIPS: Readonly<Record<number, ReadonlyArray<readonly [number, number]>>> = {
  1: [[0, 0]],
  2: [[-1, -1], [1, 1]],
  3: [[-1, -1], [0, 0], [1, 1]],
  4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
  5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
  6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
}

/** Where every face lies, with the directions to its right and to its bottom. Opposite faces add up to seven. */
const FACES: ReadonlyArray<{ value: number; out: Vector; right: Vector; down: Vector }> = [
  { value: 1, out: [1, 0, 0], right: [0, 0, -1], down: [0, -1, 0] },
  { value: 2, out: [0, 1, 0], right: [1, 0, 0], down: [0, 0, 1] },
  { value: 3, out: [0, 0, 1], right: [1, 0, 0], down: [0, -1, 0] },
  { value: 4, out: [0, 0, -1], right: [-1, 0, 0], down: [0, -1, 0] },
  { value: 5, out: [0, -1, 0], right: [1, 0, 0], down: [0, 0, -1] },
  { value: 6, out: [-1, 0, 0], right: [0, 0, 1], down: [0, -1, 0] },
]

const dot = (a: Vector, b: Vector) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const round = (value: number) => Math.round(value * 1000) / 1000
const radians = (degrees: number) => (degrees * Math.PI) / 180

/** The direction `v` of the die, seen from the table. */
const turned = (turn: Turn, v: Vector): Vector => [0, 1, 2].map((axis) => turn[0][axis] * v[0] + turn[1][axis] * v[1] + turn[2][axis] * v[2]) as unknown as Vector

const onScreen = ([x, y, z]: Vector): readonly [number, number] => [x, z * SIN - y * COS]

/** A turn by `angle` around the unit vector `k`. */
function around([x, y, z]: Vector, angle: number): Turn {
  const [s, c] = [Math.sin(angle), Math.cos(angle)]
  const t = 1 - c
  return [
    [t * x * x + c, t * x * y + s * z, t * x * z - s * y],
    [t * x * y - s * z, t * y * y + c, t * y * z + s * x],
    [t * x * z + s * y, t * y * z - s * x, t * z * z + c],
  ]
}

const after = (second: Turn, first: Turn): Turn => first.map((axis) => turned(second, axis)) as unknown as Turn

/** Turns of a die that bring a value to the top. */
const TO_TOP: Readonly<Record<number, Turn>> = {
  1: around([0, 0, 1], Math.PI / 2),
  2: around([0, 1, 0], 0),
  3: around([1, 0, 0], -Math.PI / 2),
  4: around([1, 0, 0], Math.PI / 2),
  5: around([1, 0, 0], Math.PI),
  6: around([0, 0, 1], -Math.PI / 2),
}

/** How the two dice may lie: never quite straight, never alike. */
const LIES = [[-24, 17], [-16, 27], [19, -26], [-28, -15], [15, 25], [27, -19]] as const

/** The die at rest with a value on top; `roll` decides which way it lies. */
export function restingTurn(value: number, index: number, roll: number): Turn {
  const angle = LIES[roll % LIES.length][index] + 90 * ((roll * (index + 2) + index) % 4)
  return after(around([0, 1, 0], radians(angle)), TO_TOP[value])
}

/** The outline around points on the screen. */
function hull(points: ReadonlyArray<readonly [number, number]>) {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const half = (list: typeof sorted) => {
    const line: Array<readonly [number, number]> = []
    for (const point of list) {
      while (line.length > 1) {
        const [a, b] = [line[line.length - 2], line[line.length - 1]]
        if ((b[0] - a[0]) * (point[1] - a[1]) - (b[1] - a[1]) * (point[0] - a[0]) > 0.001) break
        line.pop()
      }
      line.push(point)
    }
    return line.slice(0, -1)
  }
  return [...half(sorted), ...half(sorted.reverse())]
}

const mix = (light: number) => `rgb(${LIT.map((lit, channel) => Math.round(SHADED[channel] + (lit - SHADED[channel]) * light)).join(' ')})`

/** The outline of the die: straight edges of the hull, moved out by the rounding, with an arc around every corner. */
function outline(corners: ReturnType<typeof hull>) {
  const sides = corners.map((from, index) => {
    const to = corners[(index + 1) % corners.length]
    const length = Math.hypot(to[0] - from[0], to[1] - from[1])
    const out = [((to[1] - from[1]) / length) * ROUNDING, ((from[0] - to[0]) / length) * ROUNDING]
    return [from, to].map(([x, y]) => `${round(x + out[0])} ${round(y + out[1])}`)
  })
  return `M${sides[0][0]}${sides.map(([, end], index) => `L${end}A${ROUNDING} ${ROUNDING} 0 0 1 ${sides[(index + 1) % sides.length][0]}`).join('')}Z`
}

/** What a player sees of a die: the outline and the six faces. */
export function viewDie(turn: Turn): DieView {
  const inner = HALF - ROUNDING
  const corners = [-1, 1].flatMap((x) => [-1, 1].flatMap((y) => [-1, 1].map((z) => onScreen(turned(turn, [x * inner, y * inner, z * inner])))))
  const faces = FACES.map(({ value, out, right, down }) => {
    const normal = turned(turn, out)
    const [a, b] = onScreen(turned(turn, right))
    const [c, d] = onScreen(turned(turn, down))
    const [e, f] = onScreen(normal)
    return {
      value,
      visible: normal[1] * SIN + normal[2] * COS > 0.15,
      transform: `matrix(${[a, b, c, d, e * HALF, f * HALF].map(round).join(' ')})`,
      fill: mix(Math.min(1, Math.max(0, 0.22 + 0.93 * dot(normal, LIGHT)))),
    }
  })
  return { body: outline(hull(corners)), faces, edge: mix(0.8) }
}

/** How long each die rolls. The piece starts its way at the same time. */
export const ROLL_MS = [640, 760] as const
/** Where each die comes from, in edges: from the hand of the player below the table. */
const THROWS = [{ x: -1.9, z: 2.1, turns: 1.5, spin: 130 }, { x: -1.1, z: 2.7, turns: 1.75, spin: -150 }] as const

/** The height of the bounces after a part of the roll: three hops, each lower than the one before. */
function bounce(part: number) {
  for (const [from, to, height] of [[-0.3, 0.36, 1.15], [0.36, 0.64, 0.4], [0.64, 0.8, 0.1]] as const) {
    if (part < to) {
      const at = (part - from) / (to - from)
      return 4 * height * at * (1 - at)
    }
  }
  return 0
}

/** A die at a part (0 to 1) of its roll; at 1 it lies at its place with the value on top. */
export function rollFrame(value: number, index: number, roll: number, part: number): DieFrame {
  const { x, z, turns, spin } = THROWS[index]
  // It tumbles until the last hop and slides a little further.
  const tumbling = Math.max(0, 1 - part / 0.8) ** 1.25
  const sliding = (1 - part) ** 2
  const length = Math.hypot(x, z)
  const turn = after(
    after(around([-z / length, 0, x / length], -turns * 2 * Math.PI * tumbling), around([0, 1, 0], radians(spin) * sliding)),
    restingTurn(value, index, roll),
  )
  // The lowest corner of a tilted die touches the table, so its centre is higher than that of a flat one.
  const tilted = (Math.abs(turn[0][1]) + Math.abs(turn[1][1]) + Math.abs(turn[2][1])) * (HALF - ROUNDING) + ROUNDING - HALF
  const lift = tilted + bounce(part) * 2 * HALF
  const [left, top] = onScreen([x * 2 * HALF * sliding, 0, z * 2 * HALF * sliding])
  // Nearer to the player's eye it is larger.
  const scale = 1 + lift / 900
  const spread = 1 + lift / 260
  return {
    view: viewDie(turn),
    body: `translate(${round(left)} ${round(top - lift * COS)}) scale(${round(scale)})`,
    shadow: { transform: `translate(${round(left + lift * 0.45)} ${round(top + lift * 0.1)}) scale(${round(spread)})`, opacity: round(1 / spread ** 2) },
    opacity: round(Math.min(1, part * 8)),
  }
}
