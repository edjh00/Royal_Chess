import { Chess } from 'chess.js'
import { expect, it } from 'vitest'
import { lessons } from './lessons'
import { explainMove, positionAdvice } from './advice'
import { reviewLoss } from '../analysis/analyze'
import { getGameResult } from '../chess/result'
import { restoreGame, timeoutGame } from '../chess/game'

it.each(lessons)('lesson $id starts playable and its answer is legal', lesson => {
  const game = new Chess(lesson.fen)
  expect(game.isGameOver()).toBe(false)
  expect(game.isAttacked(game.findPiece({ type: 'k', color: 'b' })[0], 'w')).toBe(false)
  const move = game.move({ from: lesson.answer.slice(0, 2), to: lesson.answer.slice(2, 4), promotion: lesson.answer[4] })
  expect(move).toBeTruthy()
  if (lesson.id === 'mate') expect(game.isCheckmate()).toBe(true)
  if (lesson.id === 'draw') expect(game.isStalemate()).toBe(true)
  if (lesson.id === 'check') expect(game.isCheck()).toBe(false)
})
it('explains verified check and mate facts without claiming unsearched advantages', () => {
  const check = new Chess(lessons.find(lesson => lesson.id === 'check')!.fen)
  expect(positionAdvice(check)).toContain('jaque')
  const mate = new Chess(lessons.find(lesson => lesson.id === 'mate')!.fen)
  expect(explainMove(mate, { from: 'g6', to: 'g7' })).toContain('jaque mate')
})
it('converts consecutive side-to-move scores to loss from the moving player perspective', () => {
  expect(reviewLoss({ score: 100, best: 'e2e4' }, { score: 150, best: 'e7e5' }, 'a2a3')).toBe(250)
  expect(reviewLoss({ score: 100, best: 'e2e4' }, { score: -100, best: 'e7e5' }, 'd2d4')).toBe(0)
  expect(reviewLoss({ score: null, best: null }, { score: 0, best: null }, 'e2e4')).toBeNull()
  expect(reviewLoss({ score: 100, best: 'e2e4' }, { score: 150, best: 'e7e5' }, 'e2e4')).toBe(0)
})
it('records a timeout draw against a lone king and a timeout loss otherwise', () => {
  const game = new Chess('7k/8/8/8/8/8/R7/K7 w - - 0 1')
  const draw = restoreGame(timeoutGame(game.pgn(), 'w'))
  expect(getGameResult(draw, 'w')?.outcome).toBe('draw')
  expect(getGameResult(restoreGame(timeoutGame('', 'w')), 'w')?.outcome).toBe('defeat')
})
