/** A small house or hotel as it stands on the colour band; the label is on the element around it. */
export default function BuildingIcon({ kind }: { kind: 'house' | 'hotel' }) {
  return kind === 'house' ? (
    <svg className="building building--house" viewBox="0 0 10 10" aria-hidden="true" focusable="false">
      <path d="M5 .7 9.300 4.600V9.300H.7V4.600z" />
    </svg>
  ) : (
    <svg className="building building--hotel" viewBox="0 0 16 10" aria-hidden="true" focusable="false">
      <path d="M8 .7 15.300 4V9.300H.7V4z" />
      <path className="building__windows" d="M4 5.500h1.600v1.600H4zM7.200 5.500h1.600v1.600H7.200zM10.400 5.500H12v1.600h-1.600z" />
    </svg>
  )
}
