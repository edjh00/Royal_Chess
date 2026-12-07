import { Chess, type Square } from 'chess.js'

// Stable identities keep each SVG mounted while its board coordinates change.
// Replaying the history also handles undo and restored games without guessing
// which of two same-color rooks (or promoted queens) moved.
export function piecePositions(game: Chess) {
  const history = game.history({ verbose: true })
  const initial = new Chess(history[0]?.before ?? game.fen())
  const identities = new Map<Square, string>()
  for (const piece of initial.board().flat()) {
    if (piece) identities.set(piece.square, `${piece.color}-${piece.type}-${piece.square}`)
  }
  for (const move of history) {
    const id = identities.get(move.from)!
    identities.delete(move.from)
    identities.delete(move.to)
    if (move.isEnPassant()) identities.delete(`${move.to[0]}${move.from[1]}` as Square)
    identities.set(move.to, id)
    if (move.isKingsideCastle() || move.isQueensideCastle()) {
      const from = `${move.isKingsideCastle() ? 'h' : 'a'}${move.from[1]}` as Square
      const to = `${move.isKingsideCastle() ? 'f' : 'd'}${move.from[1]}` as Square
      identities.set(to, identities.get(from)!)
      identities.delete(from)
    }
  }
  return game.board().flatMap(row => row.flatMap(piece => piece ? [{ ...piece, id: identities.get(piece.square)! }] : []))
}
