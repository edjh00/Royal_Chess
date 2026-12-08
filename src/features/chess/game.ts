import { Chess, type Square } from 'chess.js'

export type Promotion = 'q' | 'r' | 'b' | 'n'

export function resignedColor(game: Chess): 'w' | 'b' | null {
  const header = game.getHeaders()
  if (header.Termination !== 'resignation') return null
  if (header.Result === '0-1') return 'w'
  if (header.Result === '1-0') return 'b'
  return null
}

export function timedOutColor(game: Chess): 'w' | 'b' | null {
  const headers = game.getHeaders()
  if (headers.Termination !== 'time forfeit') return null
  return headers.TimeForfeitColor === 'w' || headers.TimeForfeitColor === 'b' ? headers.TimeForfeitColor : null
}

export function isFinished(game: Chess): boolean { return game.isGameOver() || resignedColor(game) !== null || timedOutColor(game) !== null }

export function timeoutGame(pgn: string, color: 'w' | 'b'): string {
  const game = restoreGame(pgn)
  if (isFinished(game)) return pgn
  // A lone opposing king cannot ever deliver mate. Other unusual material
  // combinations use the app's casual clock rules, not tournament adjudication.
  const opponentHasPiece = game.board().flat().some(piece => piece && piece.color !== color && piece.type !== 'k')
  game.setHeader('Result', opponentHasPiece ? (color === 'w' ? '0-1' : '1-0') : '1/2-1/2')
  game.setHeader('Termination', 'time forfeit')
  game.setHeader('TimeForfeitColor', color)
  return game.pgn()
}

export function resignGame(pgn: string, color: 'w' | 'b'): string {
  const game = restoreGame(pgn)
  if (isFinished(game)) return pgn
  game.setHeader('Result', color === 'w' ? '0-1' : '1-0')
  game.setHeader('Termination', 'resignation')
  return game.pgn()
}

export function restoreGame(pgn = ''): Chess {
  const game = new Chess()
  if (pgn.trim()) game.loadPgn(pgn)
  return game
}

export function playMove(pgn: string, from: Square, to: Square, promotion?: Promotion): string | null {
  const game = restoreGame(pgn)
  if (isFinished(game)) return null
  const candidates = game.moves({ square: from, verbose: true }).filter(move => move.to === to)
  if (!candidates.length || (candidates.some(move => move.promotion) && !promotion)) return null
  try {
    game.move({ from, to, ...(promotion ? { promotion } : {}) })
    return game.pgn()
  } catch {
    return null
  }
}

export function undoMove(pgn: string): string {
  const game = restoreGame(pgn)
  if (resignedColor(game) || timedOutColor(game)) return pgn
  game.undo()
  return game.pgn()
}

export function gameStatus(game: Chess): string {
  const timeout = timedOutColor(game)
  if (timeout) return game.getHeaders().Result === '1/2-1/2' ? 'Tablas · Tiempo agotado frente a un rey solo' : `Tiempo agotado · Ganan las ${timeout === 'w' ? 'negras' : 'blancas'}`
  const resigned = resignedColor(game)
  if (resigned) return `Rendición · Ganan las ${resigned === 'w' ? 'negras' : 'blancas'}`
  if (game.isCheckmate()) return `Jaque mate · Ganan las ${game.turn() === 'w' ? 'negras' : 'blancas'}`
  if (game.isStalemate()) return 'Tablas · Rey ahogado'
  if (game.isThreefoldRepetition()) return 'Tablas · Triple repetición'
  if (game.isInsufficientMaterial()) return 'Tablas · Material insuficiente'
  if (game.isDrawByFiftyMoves()) return 'Tablas · Regla de los 50 movimientos'
  if (game.isDraw()) return 'Tablas'
  return `${game.isCheck() ? 'Jaque · ' : ''}Juegan las ${game.turn() === 'w' ? 'blancas' : 'negras'}`
}

export const pieceNames = { p: 'peón', n: 'caballo', b: 'alfil', r: 'torre', q: 'reina', k: 'rey' }
