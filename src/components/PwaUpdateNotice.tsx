type Props = {
  error: string
  onApply: () => void
}

export default function PwaUpdateNotice({ error, onApply }: Props) {
  return (
    <aside className="pwa-update" aria-label="Application update">
      <p role="status" aria-live="polite" aria-atomic="true">
        A new version of Monopoly is available. Your game will not be interrupted.
      </p>
      {error && <p role="alert">{error}</p>}
      <button type="button" onClick={onApply}>Reload to update</button>
    </aside>
  )
}
