/** Houses as [left, width, height of the wall, height of the roof], standing on the ground at 50. */
const HOUSES = [[34, 20, 11, 9], [57, 16, 17, 8], [96, 22, 10, 10], [139, 15, 19, 7], [157, 21, 11, 9], [207, 18, 14, 9], [228, 14, 21, 7], [262, 22, 10, 10], [310, 17, 13, 9]] as const
/** Trees as [middle, height of the crown]: every other one is a fir. */
const TREES = [[14, 17], [25, 12], [83, 19], [90, 13], [127, 15], [187, 18], [195, 12], [252, 17], [293, 13], [301, 19], [336, 14], [347, 18]] as const

const houses = HOUSES.map(([x, width, wall, roof]) => `M${x} 50v${-wall}h-2l${width / 2 + 2} ${-roof} ${width / 2 + 2} ${roof}h-2v${wall}z`).join('')
const windows = HOUSES.map(([x, width, wall]) => [0.22, 0.6].map((at) => `M${(x + width * at).toFixed(1)} ${52.5 - wall}h3v3.5h-3z`).join('')).join('')
const trees = TREES.map(([x, height], index) => index % 2 === 0
  ? `M${x - 0.8} 50v-5h-5.2l6 ${5 - height} 6 ${height - 5}h-5.2v5z`
  : `M${x - 0.8} 50v-5a5.5 ${(height - 5) / 2} 0 1 1 1.6 0v5z`).join('')

/**
 * A small town of our own with a railway, along the lower edge of the table. It is a shade darker than
 * the ground, so that it stays behind the pieces that stand there. Nothing in it changes: drawn once.
 */
const scene = (
  <svg className="table-scene" viewBox="0 0 360 60" aria-hidden="true" focusable="false">
    <path className="table-scene__hills" d="M0 34c26-13 52-15 84-5s50-14 88-15 52 16 88 13 62-14 100 3v30H0z" />
    <path className="table-scene__town" d={`${houses}${trees}M181 50V26h-1.5l5-9 5 9H188v24z`} />
    <path className="table-scene__windows" d={`${windows}M182.7 28.5h3.6v3.6h-3.6z`} />
    <path className="table-scene__town" d="M0 50h360v10H0z" />
    {/* The train: an engine that pulls two wagons, on its rail. */}
    <path className="table-scene__train" d="M0 56.2h360v1H0zM232 47h16v7.5h-16zM250.5 47h16v7.5h-16zM269 49h9v-5h-1.5v-1.5h9V44H284v5h6v-3.5h-1v-1.5h4v1.5h-1v3.5h2.5l3.5 5.5H269zM248 52.5h21v1h-21z" />
    <path className="table-scene__smoke" d="M288 41a2 2 0 1 1-3-2.5 3 3 0 1 1-4.5-3.5 4 4 0 1 1 5 3.5 3 3 0 0 1 2.5 2.5z" />
  </svg>
)

export default function TableScene() {
  return scene
}
