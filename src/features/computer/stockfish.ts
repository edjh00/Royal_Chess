import type { Chess, Square } from 'chess.js'
import type { Promotion } from '../chess/game'
import { difficulties, type Difficulty } from './difficulty'
import { parseCandidate, selectCandidate, type Candidate } from './moveSelection'

export type EngineMove = { from: Square; to: Square; promotion?: Promotion }
export type EngineWorker = Pick<Worker, 'postMessage' | 'terminate' | 'onmessage' | 'onerror' | 'onmessageerror'>
type SearchOptions = {
  game: Chess
  difficulty: Difficulty
  onThinking: () => void
  onMove: (move: EngineMove) => void
  onError: (message: string) => void
  analysis?: boolean
  onEvaluation?: (candidate: Candidate | null) => void
}

export function positionCommand(game: Chess): string {
  const moves = game.history({ verbose: true })
  const initialFen = moves[0]?.before ?? game.fen()
  return `position fen ${initialFen}${moves.length ? ` moves ${moves.map(move => move.from + move.to + (move.promotion ?? '')).join(' ')}` : ''}`
}

export function parseEngineMove(line: string): EngineMove | null {
  const match = /^bestmove ([a-h][1-8])([a-h][1-8])([qrbn])?(?:\s|$)/.exec(line)
  if (!match) return null
  return { from: match[1] as Square, to: match[2] as Square, ...(match[3] ? { promotion: match[3] as Promotion } : {}) }
}

// A worker belongs to exactly one search. Terminating it cancels initialization,
// calculation and queued replies together, even if a position is repeated later.
export function searchPosition(options: SearchOptions, createWorker: () => EngineWorker = () => new Worker(`${import.meta.env.BASE_URL}engine/stockfish-19-lite-single.js`)): () => void {
  let worker: EngineWorker | undefined
  let finished = false
  let phase: 'uci' | 'ready' | 'searching' = 'uci'
  let timer: ReturnType<typeof setTimeout> | undefined
  const candidates = new Map<string, Candidate>()
  const cleanup = () => {
    finished = true
    clearTimeout(timer)
    if (worker) {
      worker.onmessage = null
      worker.onerror = null
      worker.onmessageerror = null
      worker.terminate()
    }
  }
  const fail = () => {
    if (finished) return
    cleanup()
    options.onError('No se pudo obtener la respuesta de Stockfish. Tu partida está guardada; puedes reintentar.')
  }
  try {
    worker = createWorker()
    timer = setTimeout(fail, 30000)
    worker.onerror = fail
    worker.onmessageerror = fail
    worker.onmessage = event => {
      if (finished || typeof event.data !== 'string') return
      for (const line of event.data.split(/\r?\n/).map((item: string) => item.trim())) {
        if (finished) break
        if (line === 'uciok' && phase === 'uci') {
          phase = 'ready'
          worker!.postMessage('setoption name Hash value 16')
          worker!.postMessage('setoption name UCI_LimitStrength value false')
          worker!.postMessage(`setoption name Skill Level value ${difficulties[options.difficulty].skill}`)
          worker!.postMessage(`setoption name MultiPV value ${difficulties[options.difficulty].multiPV}`)
          worker!.postMessage('ucinewgame')
          worker!.postMessage('isready')
        } else if (line === 'readyok' && phase === 'ready') {
          phase = 'searching'
          clearTimeout(timer)
          timer = setTimeout(fail, 15000)
          const level = difficulties[options.difficulty]
          worker!.postMessage(positionCommand(options.game))
          options.onThinking()
          worker!.postMessage(options.analysis ? 'go depth 12 movetime 450' : `go depth ${level.depth} movetime ${level.movetime}`)
        } else if (line.startsWith('info ') && phase === 'searching') {
          const candidate = parseCandidate(line)
          if (candidate) candidates.set(`${candidate.depth}:${candidate.rank}`, candidate)
        } else if (line.startsWith('bestmove ') && phase === 'searching') {
          const fallback = parseEngineMove(line)
          const legalMoves = new Set(options.game.moves({ verbose: true }).map(move => move.from + move.to + (move.promotion ?? '')))
          const fallbackUci = fallback ? fallback.from + fallback.to + (fallback.promotion ?? '') : ''
          if (!legalMoves.has(fallbackUci)) { fail(); break }
          const chosen = selectCandidate([...candidates.values()], fallbackUci, options.difficulty, legalMoves)
          const move = parseEngineMove(`bestmove ${chosen}`)
          const legal = move && options.game.moves({ verbose: true }).some(candidate => candidate.from === move.from && candidate.to === move.to && candidate.promotion === move.promotion)
          if (!move || !legal) { fail(); break }
          const evaluation = [...candidates.values()].filter(candidate => candidate.rank === 1).sort((a, b) => b.depth - a.depth)[0] ?? null
          cleanup()
          options.onEvaluation?.(evaluation)
          options.onMove(move)
        }
      }
    }
    worker.postMessage('uci')
  } catch { fail() }
  return cleanup
}
