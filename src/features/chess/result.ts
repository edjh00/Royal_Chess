import type { Chess, Color } from 'chess.js'
import { gameStatus, isFinished, resignedColor, timedOutColor } from './game'

export type GameResult = {
  outcome: 'victory' | 'defeat' | 'draw'
  winner: Color | null
  title: string
  message: string
  reason: string
  score: string
}

export function getGameResult(game: Chess, humanColor?: Color): GameResult | null {
  if (!isFinished(game)) return null
  const resigned = resignedColor(game)
  const timeout = timedOutColor(game)
  const loser = resigned ?? (timeout && game.getHeaders().Result !== '1/2-1/2' ? timeout : null) ?? (game.isCheckmate() ? game.turn() : null)
  if (!loser) return { outcome: 'draw', winner: null, title: 'Un reino compartido', message: 'Un duelo equilibrado. La próxima historia está por escribir.', reason: gameStatus(game), score: '½ — ½' }
  const winner = loser === 'w' ? 'b' : 'w'
  const victory = humanColor === undefined || humanColor === winner
  return {
    outcome: victory ? 'victory' : 'defeat', winner,
    title: victory ? (humanColor ? '¡Victoria!' : `¡Ganan las ${winner === 'w' ? 'blancas' : 'negras'}!`) : 'Volverás más fuerte',
    message: victory ? 'Tu estrategia dejó huella. Este movimiento define tu reinado.' : 'Una partida no define tu juego. Siempre hay una nueva oportunidad.',
    reason: `${resigned ? 'Rendición' : timeout ? 'Tiempo agotado' : 'Jaque mate'} · Ganan las ${winner === 'w' ? 'blancas' : 'negras'}`,
    score: winner === 'w' ? '1 — 0' : '0 — 1',
  }
}
