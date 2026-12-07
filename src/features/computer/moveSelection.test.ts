import { describe, expect, it } from 'vitest'
import { parseCandidate, selectCandidate, type Candidate } from './moveSelection'
import type { Difficulty } from './difficulty'

const candidates: Candidate[] = ['a2a3', 'b2b3', 'c2c3', 'd2d3', 'e2e3', 'f2f3', 'g2g3', 'h2h3'].map((uci, index) => ({
  uci, score: [0, -30, -100, -250, -400, -650, -950, -1500][index], depth: 3, rank: index + 1,
}))
const legal = new Set(candidates.map(candidate => candidate.uci))
function seededRandom() {
  let state = 42
  return () => { state = (Math.imul(1664525, state) + 1013904223) >>> 0; return state / 4294967296 }
}

describe('difficulty separation', () => {
  it('gives easy substantially larger mistakes than medium, while hard/expert keep the engine choice', () => {
    const averageLoss = (difficulty: Difficulty) => {
      const random = seededRandom()
      let loss = 0
      for (let i = 0; i < 2000; i++) {
        const uci = selectCandidate(candidates, 'a2a3', difficulty, legal, random)
        loss -= candidates.find(candidate => candidate.uci === uci)!.score
      }
      return loss / 2000
    }
    const easy = averageLoss('easy'), medium = averageLoss('medium')
    expect(easy).toBeGreaterThan(medium * 2)
    expect(medium).toBeGreaterThan(40)
    expect(medium).toBeLessThan(160)
    expect(averageLoss('hard')).toBe(0)
    expect(averageLoss('expert')).toBe(0)
  })
  it('bounds mistakes and never returns an illegal move', () => {
    const random = seededRandom()
    for (let i = 0; i < 500; i++) {
      const move = selectCandidate(candidates, 'a2a3', 'medium', legal, random)
      expect(legal.has(move)).toBe(true)
      expect(candidates.find(candidate => candidate.uci === move)!.score).toBeGreaterThanOrEqual(-450)
    }
    expect(selectCandidate([{ ...candidates[0], uci: 'a1a8' }, candidates[1]], 'b2b3', 'easy', legal)).toBe('b2b3')
  })
  it('uses the previous depth if the latest iteration has only one candidate', () => {
    const incomplete = [...candidates, { ...candidates[0], depth: 4, score: 900 }]
    expect(selectCandidate(incomplete, 'a2a3', 'medium', legal, () => .5)).not.toBe('a2a3')
  })
  it('keeps a forced move and avoids choosing a proven mate loss over a normal alternative', () => {
    expect(selectCandidate([candidates[0]], 'a2a3', 'easy', legal)).toBe('a2a3')
    const mate = [{ ...candidates[0], score: 10 }, { ...candidates[1], score: -99995 }]
    expect(selectCandidate(mate, 'a2a3', 'easy', legal, () => .99)).toBe('a2a3')
  })
  it('does not let a partial deeper iteration erase the weaker alternatives', () => {
    const incomplete = [...candidates, ...candidates.slice(0, 2).map(candidate => ({ ...candidate, depth: 4 }))]
    expect(selectCandidate(incomplete, 'a2a3', 'easy', legal, () => .99)).toBe(selectCandidate(candidates, 'a2a3', 'easy', legal, () => .99))
  })
  it('parses root scores, including mate and promotion, while ignoring bound scores', () => {
    expect(parseCandidate('info depth 3 multipv 2 score cp -125 nodes 200 pv e2e4 e7e5')).toEqual({ uci: 'e2e4', depth: 3, rank: 2, score: -125 })
    expect(parseCandidate('info depth 4 multipv 1 score mate 2 pv a7a8q')?.score).toBe(99998)
    expect(parseCandidate('info depth 4 multipv 1 score mate -2 pv a7a8n')?.score).toBe(-99998)
    expect(parseCandidate('info depth 3 multipv 1 score cp 20 lowerbound pv e2e4')).toBeNull()
    expect(parseCandidate('info string NNUE loaded')).toBeNull()
  })
})
