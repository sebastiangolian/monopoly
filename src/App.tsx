import Board from './components/Board'
import Header from './components/Header'

export default function App() {
  return (
    <div className="app">
      <Header title="Monopoly" />
      <main className="app__main">
        <Board>
          <p className="board__placeholder">Game status and controls will appear here.</p>
        </Board>
      </main>
    </div>
  )
}
