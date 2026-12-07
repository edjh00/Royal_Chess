import { describe, expect, it } from 'vitest'
import { Chess } from 'chess.js'
import { gameStatus, isFinished, playMove, resignGame, resignedColor, restoreGame, undoMove } from './game'

function sequence(moves: string[]) {
  const game = new Chess()
  moves.forEach(move => game.move(move))
  return game.pgn()
}

describe('Royal Chess game lifecycle', () => {
  it.each(['w', 'b'] as const)('persists a %s resignation and its result in exported PGN', color => {
    const before = sequence(['e4', 'e5'])
    const pgn = resignGame(before, color)
    const game = restoreGame(pgn)
    expect(resignedColor(game)).toBe(color)
    expect(isFinished(game)).toBe(true)
    expect(game.getHeaders().Result).toBe(color === 'w' ? '0-1' : '1-0')
    expect(gameStatus(game)).toBe(`Rendición · Ganan las ${color === 'w' ? 'negras' : 'blancas'}`)
    expect(game.history()).toEqual(['e4', 'e5'])
    expect(playMove(pgn, 'g1', 'f3')).toBeNull()
    expect(undoMove(pgn)).toBe(pgn)
  })
  it('records resignation before a move and cannot overwrite an existing result', () => {
    const pgn = resignGame('', 'b')
    expect(restoreGame(pgn).getHeaders().Result).toBe('1-0')
    expect(resignGame(pgn, 'w')).toBe(pgn)
    const mate = sequence(['f3', 'e5', 'g4', 'Qh4#'])
    expect(resignGame(mate, 'b')).toBe(mate)
  })
  it('accepts legal moves, alternates turns and rejects illegal moves without altering the game', () => {
    expect(playMove('', 'e2', 'e5')).toBeNull()
    const pgn = playMove('', 'e2', 'e4')!
    const game = restoreGame(pgn)
    expect(game.turn()).toBe('b')
    expect(game.get('e4')).toMatchObject({ type: 'p', color: 'w' })
    expect(playMove(pgn, 'd2', 'd4')).toBeNull()
    expect(game.history()).toEqual(['e4'])
  })

  it('preserves capture history through save/restore and undo', () => {
    const pgn = sequence(['e4', 'd5', 'exd5'])
    expect(restoreGame(pgn).history({ verbose: true }).at(-1)?.captured).toBe('p')
    const undone = restoreGame(undoMove(pgn))
    expect(undone.history()).toEqual(['e4', 'd5'])
    expect(undone.get('e4')?.color).toBe('w')
    expect(undone.get('d5')?.color).toBe('b')
  })

  it('moves both pieces when castling and restores their rights on undo', () => {
    const pgn = sequence(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6'])
    const castled = playMove(pgn, 'e1', 'g1')!
    expect(restoreGame(castled).get('g1')?.type).toBe('k')
    expect(restoreGame(castled).get('f1')?.type).toBe('r')
    expect(restoreGame(undoMove(castled)).fen()).toBe(restoreGame(pgn).fen())
  })

  it('captures en passant after restoring the saved game', () => {
    const pgn = sequence(['e4', 'a6', 'e5', 'd5'])
    const game = restoreGame(playMove(pgn, 'e5', 'd6')!)
    expect(game.get('d5')).toBeUndefined()
    expect(game.get('d6')?.color).toBe('w')
    expect(game.history({ verbose: true }).at(-1)?.isEnPassant()).toBe(true)
  })

  it('requires an explicit promotion and accepts underpromotion', () => {
    const game = new Chess('7k/P7/8/8/8/8/8/7K w - - 0 1')
    expect(playMove(game.pgn(), 'a7', 'a8')).toBeNull()
    for (const piece of ['q', 'r', 'b', 'n'] as const) {
      const promoted = restoreGame(playMove(game.pgn(), 'a7', 'a8', piece)!)
      expect(promoted.get('a8')?.type).toBe(piece)
    }
  })

  it('blocks further moves after mate and allows undo to resume', () => {
    const pgn = sequence(['f3', 'e5', 'g4', 'Qh4#'])
    expect(gameStatus(restoreGame(pgn))).toBe('Jaque mate · Ganan las negras')
    expect(playMove(pgn, 'a2', 'a3')).toBeNull()
    expect(restoreGame(undoMove(pgn)).isGameOver()).toBe(false)
  })

  it('keeps repetition history when the app reloads', () => {
    const pgn = sequence(['Nf3', 'Nf6', 'Ng1', 'Ng8', 'Nf3', 'Nf6', 'Ng1', 'Ng8'])
    const game = restoreGame(pgn)
    expect(game.isThreefoldRepetition()).toBe(true)
    expect(gameStatus(game)).toBe('Tablas · Triple repetición')
  })

  it('distinguishes stalemate, insufficient material and the fifty-move rule', () => {
    expect(gameStatus(new Chess('7k/5K2/6Q1/8/8/8/8/8 b - - 0 1'))).toBe('Tablas · Rey ahogado')
    expect(gameStatus(new Chess('7k/8/8/8/8/8/8/K7 w - - 0 1'))).toBe('Tablas · Material insuficiente')
    expect(gameStatus(new Chess('7k/8/8/8/8/8/8/KR6 w - - 100 51'))).toBe('Tablas · Regla de los 50 movimientos')
  })

  it('rejects malformed saved PGN so the UI can recover gracefully', () => {
    expect(() => restoreGame('this is not a chess game')).toThrow()
  })
})
