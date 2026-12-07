import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { resignGame, restoreGame } from './game'
import { getGameResult } from './result'

describe('end-of-game presentation', () => {
  it('does not show a result for an ongoing game', () => {
    expect(getGameResult(new Chess())).toBeNull()
  })
  it('celebrates the correct side locally and only the human win against the computer', () => {
    const game = new Chess()
    for (const move of ['f3', 'e5', 'g4', 'Qh4#']) game.move(move)
    expect(getGameResult(game)).toMatchObject({ outcome: 'victory', winner: 'b', title: '¡Ganan las negras!', score: '0 — 1' })
    expect(getGameResult(game, 'b')).toMatchObject({ outcome: 'victory', title: '¡Victoria!' })
    expect(getGameResult(game, 'w')).toMatchObject({ outcome: 'defeat', winner: 'b' })
  })
  it('recognizes a white checkmate and a restored resignation', () => {
    const game = new Chess()
    for (const move of ['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6', 'Qxf7#']) game.move(move)
    expect(getGameResult(game, 'w')).toMatchObject({ outcome: 'victory', winner: 'w', score: '1 — 0' })
    expect(getGameResult(restoreGame(resignGame('', 'b')), 'b')).toMatchObject({ outcome: 'defeat', winner: 'w', reason: 'Rendición · Ganan las blancas' })
  })
  it('presents stalemate and insufficient material as draws, never victories', () => {
    for (const fen of ['7k/5K2/6Q1/8/8/8/8/8 b - - 0 1', '7k/8/8/8/8/8/8/K7 w - - 0 1']) {
      expect(getGameResult(new Chess(fen), 'w')).toMatchObject({ outcome: 'draw', winner: null, score: '½ — ½' })
    }
  })
})
