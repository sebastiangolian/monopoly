import type { Language } from './types'

export const netWorthChartTexts: Record<Language, { title: string; description: string; start: string; round: string; end: string }> = {
  en: { title: 'Net worth by round', description: 'Line chart of the net worth of every player. The amounts of a round are below it.', start: 'Start', round: 'Round {round}', end: 'End' },
  pl: { title: 'Majątek netto w rundach', description: 'Wykres liniowy majątku netto każdego gracza. Pod nim są kwoty z wybranej rundy.', start: 'Start', round: 'Runda {round}', end: 'Koniec' },
  es: { title: 'Patrimonio neto por ronda', description: 'Gráfico de líneas del patrimonio neto de cada jugador. Debajo están los importes de una ronda.', start: 'Inicio', round: 'Ronda {round}', end: 'Final' },
}
