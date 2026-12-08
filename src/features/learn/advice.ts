import { Chess, type Square } from 'chess.js'
import { pieceNames } from '../chess/game'
import type { EngineMove } from '../computer/stockfish'

export function vulnerablePieces(game: Chess): Square[] {
  const opponent = game.turn() === 'w' ? 'b' : 'w'
  return game.board().flat().filter(piece => piece && piece.color === game.turn() && piece.type !== 'k' && game.isAttacked(piece.square, opponent) && !game.isAttacked(piece.square, game.turn())).map(piece => piece!.square)
}
export function positionAdvice(game: Chess): string {
  if (game.isCheck()) return 'Tu rey está en jaque. Debes apartarlo, capturar la pieza que lo ataca o bloquear el ataque. Busca primero cómo ponerlo a salvo.'
  const exposed = vulnerablePieces(game)
  if (exposed.length) return `Revisa ${exposed.join(', ')}: hay piezas atacadas sin defensa directa. Antes de mover, piensa si puedes protegerlas, retirarlas o crear una amenaza mayor.`
  if (game.history().length < 10) return 'Intenta controlar el centro, desarrollar caballos y alfiles y poner a salvo tu rey. Antes de elegir, mira qué amenaza tu rival.'
  return 'Busca primero jaques, capturas y amenazas. Después comprueba qué piezas quedarían sin defensa al mover. No necesitas jugar deprisa.'
}
export function moveWarning(game: Chess, move: EngineMove): string | null {
  const next = new Chess(game.fen())
  const played = next.move(move)
  if (next.isCheckmate()) return null
  const opponent = next.turn()
  const threatened = next.board().flat().filter(piece => piece && piece.color === played.color && ['q', 'r', 'b', 'n'].includes(piece.type) && next.isAttacked(piece.square, opponent) && !next.isAttacked(piece.square, played.color) && (piece.square === played.to || !game.isAttacked(piece.square, opponent)))
  if (!threatened.length) return null
  return `Después de esta jugada, tu ${pieceNames[threatened[0]!.type]} en ${threatened[0]!.square} quedaría bajo ataque y sin defensa directa. Puede ser un sacrificio intencional. ¿Quieres revisar la posición antes de continuar?`
}
export function explainMove(game: Chess, move: EngineMove): string {
  const copy = new Chess(game.fen())
  const played = copy.move(move)
  const piece = pieceNames[played.piece]
  if (copy.isCheckmate()) return `Mover ${piece} de ${played.from} a ${played.to} da jaque mate: el rey rival está atacado y no tiene una respuesta legal.`
  if (played.isKingsideCastle() || played.isQueensideCastle()) return 'El enroque mueve el rey y la torre en un solo turno. Solo es legal si se conservan sus derechos y el rey no está en jaque ni cruza una casilla atacada.'
  if (played.captured) return `Esta jugada captura un ${pieceNames[played.captured]} en ${played.isEnPassant() ? 'la casilla contigua, al paso' : played.to}${copy.isCheck() ? ' y da jaque' : ''}. Compara también las posibles recapturas antes de decidir.`
  if (played.promotion) return 'El peón llega a la última fila y se convierte en otra pieza. La promoción puede cambiar por completo el final.'
  if (copy.isCheck()) return `La jugada da jaque. El rival deberá responder a la amenaza contra su rey.`
  return `Stockfish propone mover ${piece} de ${played.from} a ${played.to}. Observa las casillas que controla desde allí y qué deja de proteger en su origen. Es una sugerencia de búsqueda breve, no la única opción válida.`
}
