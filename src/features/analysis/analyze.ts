import { Chess } from 'chess.js'
import { searchPosition } from '../computer/stockfish'

export type Evaluation = { score: number | null; best: string | null }
export type ReviewMove = { ply: number; san: string; best: string; loss: number; label: string }
export function reviewLoss(before: Evaluation, after: Evaluation, played: string): number | null {
  if (before.score === null || after.score === null || !before.best) return null
  if (before.best === played) return 0
  const bounded = (score: number) => Math.max(-2000, Math.min(2000, score))
  return Math.max(0, bounded(before.score) + bounded(after.score))
}
export function evaluatePosition(game: Chess, signal: AbortSignal): Promise<Evaluation> {
  if (signal.aborted) return Promise.reject(new DOMException('Cancelado', 'AbortError'))
  if (game.isGameOver()) return Promise.resolve({ score: game.isCheckmate() ? -100000 : 0, best: null })
  return new Promise((resolve, reject) => {
    let evaluation: Evaluation = { score: null, best: null }
    let cancel = () => {}
    const abort = () => { cancel(); reject(new DOMException('Cancelado', 'AbortError')) }
    const finish = () => signal.removeEventListener('abort', abort)
    signal.addEventListener('abort', abort, { once: true })
    cancel = searchPosition({ game, difficulty: 'expert', analysis: true, onThinking: () => {}, onEvaluation: candidate => { evaluation.score = candidate?.score ?? null }, onMove: move => { finish(); resolve({ ...evaluation, best: move.from + move.to + (move.promotion ?? '') }) }, onError: message => { finish(); reject(new Error(message)) } })
    if (signal.aborted) abort()
  })
}
