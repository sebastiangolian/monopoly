/** A small house or hotel as it stands on the colour band; the label is on the element around it. */
export default function BuildingIcon({ kind }: { kind: 'house' | 'hotel' }) {
  return kind === 'house' ? (
    <svg className="building building--house" viewBox="0 0 10 10" aria-hidden="true" focusable="false">
      <path d="M5 .7 9.300 4.600V9.300H.7V4.600z" />
    </svg>
  ) : (
    <svg className="building building--hotel" viewBox="0 0 12 12" aria-hidden="true" focusable="false">
      <path d="M.8 11.300V4H3.200V.8H8.800V4h2.400v7.300z" />
      <path className="building__windows" d="M4.200 2.300h1.300v1.700H4.200zM6.500 2.300h1.300v1.700H6.500zM2.200 5.600h1.500v1.700H2.200zM5.250 5.600h1.500v1.700h-1.500zM8.300 5.600h1.500v1.700H8.300zM5 8.600h2v2.700H5z" />
    </svg>
  )
}
