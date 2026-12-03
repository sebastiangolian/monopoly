import { useEffect, useState } from 'react'
import type { Language } from '../i18n/types'
import { getDictionary } from '../i18n'
import { isStandaloneMode } from '../pwa/install'
import type { BeforeInstallPromptEvent } from '../pwa/install'

type Props = { language: Language }

function isInstalledDisplayMode(): boolean {
  const displayMode = typeof window.matchMedia === 'function'
    && window.matchMedia('(display-mode: standalone)').matches
  const iosStandalone = (navigator as Navigator & { standalone?: boolean }).standalone
  return isStandaloneMode(displayMode, iosStandalone)
}

function isIosBrowser(): boolean {
  const userAgent = navigator.userAgent
  const isAppleMobile = /iPhone|iPad|iPod/i.test(userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  return isAppleMobile && !isInstalledDisplayMode()
}

export default function PwaInstallPrompt({ language }: Props) {
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null)
  const [installed, setInstalled] = useState(false)
  const [installing, setInstalling] = useState(false)
  const [iosBrowser, setIosBrowser] = useState(false)
  const labels = getDictionary(language).pwa

  useEffect(() => {
    const updateDisplayMode = () => {
      if (isInstalledDisplayMode()) {
        setInstalled(true)
        setInstallPrompt(null)
        setIosBrowser(false)
      }
    }
    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault()
      if (isInstalledDisplayMode()) return
      setInstallPrompt(event as BeforeInstallPromptEvent)
    }
    const handleAppInstalled = () => {
      setInstalled(true)
      setInstallPrompt(null)
      setIosBrowser(false)
    }

    updateDisplayMode()
    setIosBrowser(isIosBrowser())
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt)
    window.addEventListener('appinstalled', handleAppInstalled)
    const displayMode = typeof window.matchMedia === 'function'
      ? window.matchMedia('(display-mode: standalone)')
      : null
    displayMode?.addEventListener?.('change', updateDisplayMode)

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt)
      window.removeEventListener('appinstalled', handleAppInstalled)
      displayMode?.removeEventListener?.('change', updateDisplayMode)
    }
  }, [])

  const install = async () => {
    if (!installPrompt || installing) return
    const prompt = installPrompt
    setInstalling(true)
    setInstallPrompt(null)
    try {
      await prompt.prompt()
      const choice = await prompt.userChoice
      if (choice.outcome === 'accepted') setInstalled(true)
    } catch {
      // Installation is optional; keep the game usable if the browser rejects the prompt.
    } finally {
      setInstalling(false)
    }
  }

  if (installed || (!installPrompt && !iosBrowser)) return null

  return (
    <>
      {iosBrowser && (
        <aside className="pwa-install pwa-ios-install" aria-labelledby="pwa-ios-title">
          <div>
            <strong id="pwa-ios-title">{labels.iosInstallTitle}</strong>
            <p>{labels.iosInstallDescription}</p>
            <ol>
              <li>{labels.iosInstallStep1}</li>
              <li>{labels.iosInstallStep2}</li>
              <li>{labels.iosInstallStep3}</li>
            </ol>
            <p>{labels.iosInstallHint}</p>
          </div>
        </aside>
      )}
      {installPrompt && (
        <aside className="pwa-install" aria-label={labels.installApp}>
          <div>
            <strong>{labels.installApp}</strong>
            <p>{labels.installDescription}</p>
          </div>
          <button type="button" onClick={install} disabled={installing}>
            {labels.installApp}
          </button>
        </aside>
      )}
    </>
  )
}
