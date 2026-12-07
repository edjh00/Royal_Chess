import { difficulties, type Difficulty } from './difficulty'

export type Candidate = { uci: string; score: number; depth: number; rank: number }

export function parseCandidate(line: string): Candidate | null {
  if (!line.startsWith('info ') || /\b(?:lowerbound|upperbound)\b/.test(line)) return null
  const depth = /\bdepth (\d+)/.exec(line)
  const rank = /\bmultipv (\d+)/.exec(line)
  const score = /\bscore (cp|mate) (-?\d+)/.exec(line)
  const pv = /\bpv ([a-h][1-8][a-h][1-8][qrbn]?)(?:\s|$)/.exec(line)
  if (!depth || !rank || !score || !pv) return null
  const value = Number(score[2])
  return { uci: pv[1], depth: Number(depth[1]), rank: Number(rank[1]), score: score[1] === 'cp' ? value : value > 0 ? 100000 - value : -100000 - value }
}

// Use evaluations from the same completed depth. We never invent a move:
// candidates and the final choice are checked against the position's legal moves.
export function selectCandidate(candidates: Candidate[], fallback: string, difficulty: Difficulty, legalMoves: Set<string>, random = Math.random): string {
  const profile = difficulties[difficulty]
  if (profile.multiPV === 1) return fallback
  const depths = [...new Set(candidates.map(candidate => candidate.depth))].sort((a, b) => b - a)
  let choices: Candidate[] = []
  const expectedCount = Math.min(profile.multiPV, legalMoves.size)
  for (const depth of depths) {
    const atDepth = candidates.filter(candidate => candidate.depth === depth && legalMoves.has(candidate.uci))
    const unique = [...new Map(atDepth.map(candidate => [candidate.uci, candidate])).values()]
    // A partially reported deeper iteration can bias the pool toward only the
    // strongest moves. Prefer a complete iteration, retaining a partial pool
    // only when no complete iteration was received before the time limit.
    if (!choices.length && unique.length >= 2) choices = unique
    if (unique.length >= expectedCount) { choices = unique; break }
  }
  if (choices.length < 2) return fallback
  choices.sort((a, b) => b.score - a.score)
  const best = choices[0]
  if (random() < profile.bestChance) return best.uci
  const alternatives = choices.slice(1).filter(candidate => best.score - candidate.score <= profile.maxLoss)
  if (!alternatives.length) return best.uci
  const weights = alternatives.map(candidate => Math.exp((candidate.score - best.score) / profile.temperature))
  let threshold = random() * weights.reduce((sum, weight) => sum + weight, 0)
  for (let i = 0; i < alternatives.length; i++) {
    threshold -= weights[i]
    if (threshold <= 0) return alternatives[i].uci
  }
  return alternatives.at(-1)!.uci
}
