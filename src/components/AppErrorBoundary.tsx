import { Component, type ErrorInfo, type ReactNode } from 'react'
import { readGameSave, removeGameSave } from '../game/persistence'
import { appError } from '../i18n/appError'
import { getInitialLanguage } from '../i18n/preferences'

type Props = {
  children: ReactNode
}

type State = {
  error: Error | null
  recoveryMessage: string
}

export default class AppErrorBoundary extends Component<Props, State> {
  state: State = { error: null, recoveryMessage: '' }

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('The application encountered an unexpected error.', error, info.componentStack)
  }

  /** The language is read when it is needed: it may have been changed during the game. */
  private get texts() {
    return appError[getInitialLanguage()]
  }

  private restoreSave = () => {
    const result = readGameSave()
    if (result.status !== 'loaded') {
      this.setState({
        recoveryMessage: result.status === 'unavailable' ? this.texts.unavailable : this.texts.noSave,
      })
      return
    }

    this.setState({ error: null, recoveryMessage: '' })
  }

  private startNewGame = () => {
    if (!removeGameSave()) {
      this.setState({ recoveryMessage: this.texts.notRemoved })
      return
    }

    this.setState({ error: null, recoveryMessage: '' })
  }

  render() {
    if (this.state.error) {
      const t = this.texts
      return (
        <main className="app-error" lang={getInitialLanguage()} aria-labelledby="app-error-title">
          <section className="app-error__content">
            <h1 id="app-error-title">{t.title}</h1>
            <p role="alert">{t.kept}</p>
            <details>
              <summary>{t.details}</summary>
              <pre>{this.state.error.message || t.unknown}</pre>
            </details>
            {this.state.recoveryMessage && <p role="status">{this.state.recoveryMessage}</p>}
            <div className="app-error__actions">
              <button type="button" onClick={this.restoreSave}>{t.restore}</button>
              <button type="button" onClick={this.startNewGame}>{t.startNew}</button>
            </div>
          </section>
        </main>
      )
    }

    return this.props.children
  }
}
