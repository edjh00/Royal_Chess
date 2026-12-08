// @vitest-environment jsdom
import { beforeEach, expect, it } from 'vitest'
import { archiveGame, type SavedGame } from '../chess/archive'
import { personalTraining, saveTraining, savedTrainingReviews } from './training'

const saved: SavedGame = { id: 'practice', date: '2026-12-07T12:00:00Z', pgn: '1. e4 e5 2. Qh5 Nc6 3. Qxe5+ *', mode: 'computer', options: { difficulty: 'easy', humanColor: 'w' }, control: 'none' }
const review = { ply: 4, san: 'Qxe5+', best: 'g1f3', loss: 700, label: 'Oportunidad de mejora' }
beforeEach(() => localStorage.clear())

it('recommends practice from the human mistakes and keeps repeated analysis from inflating counts', () => {
  archiveGame(saved)
  const reviews = [review, { ply: 3, san: 'Nc6', best: 'g8f6', loss: 250, label: 'Imprecisión' }]
  saveTraining(saved, reviews); saveTraining(saved, reviews)
  const groups = personalTraining()
  expect(groups).toHaveLength(1)
  expect(groups[0].theme).toBe('protection')
  expect(groups[0].exercises).toHaveLength(1)
  expect(groups[0].exercises[0].ply).toBe(4)
  expect(savedTrainingReviews(saved)[0].best).toBe('g1f3')
})
it('does not show stale exercises when the saved game changes', () => {
  archiveGame(saved); saveTraining(saved, [review])
  archiveGame({ ...saved, pgn: '1. d4 d5 *' })
  expect(personalTraining()).toEqual([])
})
it('ignores damaged training data and rejects an illegal stored suggestion', () => {
  localStorage.setItem('royal-chess.training.v1', '{')
  expect(personalTraining()).toEqual([])
  localStorage.setItem('royal-chess.training.v1', JSON.stringify([{ id: saved.id, pgn: saved.pgn, exercises: [{ ...review, best: 'e7e5', theme: 'activity' }] }]))
  expect(savedTrainingReviews(saved)).toEqual([])
})
