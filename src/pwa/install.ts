export type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
}

export function isStandaloneMode(displayMode: boolean, iosStandalone?: boolean): boolean {
  return displayMode || iosStandalone === true
}
