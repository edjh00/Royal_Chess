import { Chess, type Square } from 'chess.js'
import { expect, it } from 'vitest'
import { attemptChallenge, challenges } from './challenges'

it.each(challenges)('the challenge $id has a legal example that meets its goal', challenge => {
  const game = new Chess(challenge.fen)
  const blackKing = game.findPiece({ type: 'k', color: 'b' })[0]
  const whiteKing = game.findPiece({ type: 'k', color: 'w' })[0]
  expect(game.turn()).toBe('w')
  expect(game.isGameOver()).toBe(false)
  expect(game.isAttacked(blackKing, 'w')).toBe(false)
  expect(game.moves({ verbose: true }).some(move => move.promotion)).toBe(false)

  const result = attemptChallenge(challenge, game, ...challenge.example)
  expect(result).toHaveProperty('move')
  if (!('move' in result)) return
  const after = new Chess(result.move.after)

  if (challenge.goal.kind === 'capture') {
    expect(result.move.to).toBe(challenge.goal.target)
    expect(result.move.captured).toBeTruthy()
    expect(after.moves({ verbose: true }).some(reply => reply.to === result.move.to && reply.captured)).toBe(false)
  } else if (challenge.goal.kind === 'block') {
    expect(game.isCheck()).toBe(true)
    expect(result.move.piece).not.toBe('k')
    expect(result.move.captured).toBeUndefined()
    expect(after.isAttacked(whiteKing, 'b')).toBe(false)
  } else {
    expect(after.isCheckmate()).toBe(true)
  }
  expect(game.history()).toEqual([])
})

function tryMove(id: string, from: Square, to: Square) {
  const challenge = challenges.find(item => item.id === id)!
  return attemptChallenge(challenge, new Chess(challenge.fen), from, to)
}

it('explains why a rival can recapture the pawn', () => {
  expect(tryMove('choose-safe-capture', 'd4', 'c5')).toMatchObject({ feedback: expect.stringContaining('recapturar en c5 desde b6') })
})

it('distinguishes leaving the king in check, escaping by moving the king and blocking with another piece', () => {
  expect(tryMove('take-the-checking-rook', 'b4', 'c5')).toMatchObject({ feedback: expect.stringContaining('a salvo del jaque') })
  expect(tryMove('block-the-rook', 'e1', 'd1')).toMatchObject({ feedback: expect.stringContaining('interponiendo') })
  expect(tryMove('block-the-rook', 'a2', 'e2')).toMatchObject({ move: { san: 'Re2' } })
})

it('distinguishes check from stalemate and accepts a second mating move', () => {
  expect(tryMove('queen-and-king-mate', 'b6', 'a7')).toMatchObject({ feedback: expect.stringContaining('aún puede responder') })
  expect(tryMove('queen-and-king-mate', 'b6', 'c5')).toMatchObject({ feedback: expect.stringContaining('tablas por ahogado') })
  expect(tryMove('queen-and-king-mate', 'b6', 'a6')).toMatchObject({ move: { san: 'Qa6#' } })
})
