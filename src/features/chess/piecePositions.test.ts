import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { piecePositions } from './piecePositions'

describe('animated piece identities', () => {
  it('keeps the moved piece mounted across moves, undo and a restored PGN', () => {
    const game = new Chess()
    const id = piecePositions(game).find(piece => piece.square === 'e2')!.id
    game.move('e4')
    expect(piecePositions(game).find(piece => piece.square === 'e4')!.id).toBe(id)
    const restored = new Chess(); restored.loadPgn(game.pgn())
    expect(piecePositions(restored)).toEqual(piecePositions(game))
    game.undo()
    expect(piecePositions(game).find(piece => piece.square === 'e2')!.id).toBe(id)
  })
  it('moves both the king and rook in castling without changing their identities', () => {
    const game = new Chess()
    for (const move of ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'O-O']) game.move(move)
    expect(piecePositions(game).find(piece => piece.square === 'g1')!.id).toBe('w-k-e1')
    expect(piecePositions(game).find(piece => piece.square === 'f1')!.id).toBe('w-r-h1')
  })
  it('removes the en passant victim and restores it with its own identity on undo', () => {
    const game = new Chess()
    for (const move of ['e4', 'a6', 'e5', 'd5', 'exd6']) game.move(move)
    expect(piecePositions(game)).toHaveLength(31)
    expect(piecePositions(game).find(piece => piece.id === 'b-p-d7')).toBeUndefined()
    expect(piecePositions(game).find(piece => piece.square === 'd6')!.id).toBe('w-p-e2')
    game.undo()
    expect(piecePositions(game).find(piece => piece.square === 'd5')!.id).toBe('b-p-d7')
  })
  it('keeps the pawn identity on promotion and differentiates same-type pieces', () => {
    const game = new Chess('7k/P7/8/8/8/8/8/Q6K w - - 0 1')
    game.move({ from: 'a7', to: 'a8', promotion: 'q' })
    const pieces = piecePositions(game)
    expect(pieces.find(piece => piece.square === 'a8')).toMatchObject({ id: 'w-p-a7', type: 'q' })
    expect(new Set(pieces.map(piece => piece.id)).size).toBe(pieces.length)
  })
})
