import { Component, type ErrorInfo, type ReactNode } from 'react'
import { readGameSave, removeGameSave } from '../game/persistence'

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

  private restoreSave = () => {
    const result = readGameSave()
    if (result.status !== 'loaded') {
      this.setState({
        recoveryMessage: result.status === 'unavailable'
          ? 'Saved games are unavailable in this browser.'
          : 'No valid saved game could be found. Start a new game instead.',
      })
      return
    }

    this.setState({ error: null, recoveryMessage: '' })
  }

  private startNewGame = () => {
    if (!removeGameSave()) {
      this.setState({ recoveryMessage: 'The previous save could not be removed. Check browser storage permissions and try again.' })
      return
    }

    this.setState({ error: null, recoveryMessage: '' })
  }

  render() {
    if (this.state.error) {
      return (
        <main className="app-error" role="alert" aria-labelledby="app-error-title">
          <section className="app-error__content">
            <h1 id="app-error-title">Monopoly could not continue</h1>
            <p>An unexpected error interrupted the game. Your last saved game has been kept.</p>
            <details>
              <summary>Error details</summary>
              <pre>{this.state.error.message || 'An unknown application error occurred.'}</pre>
            </details>
            {this.state.recoveryMessage && <p role="status">{this.state.recoveryMessage}</p>}
            <div className="app-error__actions">
              <button type="button" onClick={this.restoreSave}>Restore last saved game</button>
              <button type="button" onClick={this.startNewGame}>Start a new game</button>
            </div>
          </section>
        </main>
      )
    }

    return this.props.children
  }
}
