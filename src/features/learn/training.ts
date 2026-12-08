import { Chess } from 'chess.js'
import { readStorage, writeStorage } from '../../lib/storage'
import { loadArchive, type SavedGame } from '../chess/archive'
import { restoreGame } from '../chess/game'
import type { ReviewMove } from '../analysis/analyze'
import { moveWarning } from './advice'
import { parseEngineMove } from '../computer/stockfish'

export const themes = {
  protection: { title: 'Proteger tus piezas', advice: 'Antes de mover, comprueba qué piezas quedan atacadas sin defensa directa.' },
  capture: { title: 'Revisar las capturas', advice: 'Busca capturas posibles y comprueba cómo respondería tu rival.' },
  check: { title: 'Buscar jaques', advice: 'Observa si puedes dar jaque y qué respuestas tendría el rey rival.' },
  activity: { title: 'Mejorar la posición', advice: 'Compara las casillas que controlan tus piezas antes y después de mover.' },
} as const
export type Theme = keyof typeof themes
type Exercise = { ply: number; best: string; loss: number; theme: Theme }
type TrainingRecord = { id: string; pgn: string; exercises: Exercise[] }
const key = 'royal-chess.training.v1'

function readTraining(): TrainingRecord[] {
  try {
    const value = JSON.parse(readStorage(key) ?? '[]')
    if (!Array.isArray(value)) return []
    return value.filter(item => item && typeof item.id === 'string' && typeof item.pgn === 'string' && Array.isArray(item.exercises) && item.exercises.every((exercise: Exercise) => exercise && Number.isInteger(exercise.ply) && exercise.ply >= 0 && typeof exercise.best === 'string' && Number.isFinite(exercise.loss) && exercise.loss >= 80 && Object.hasOwn(themes, exercise.theme))).slice(0, 20)
  } catch { return [] }
}

export function saveTraining(saved: SavedGame, reviews: ReviewMove[]): boolean {
  const moves = restoreGame(saved.pgn).history({ verbose: true })
  const exercises: Exercise[] = reviews.filter(item => item.loss >= 80 && moves[item.ply] && (saved.mode === 'local' || moves[item.ply].color === saved.options.humanColor)).sort((a, b) => b.loss - a.loss).slice(0, 3).flatMap(item => {
    const played = moves[item.ply]
    const game = new Chess(played.before)
    const best = parseEngineMove(`bestmove ${item.best}`)
    const actual = parseEngineMove(`bestmove ${played.from}${played.to}${played.promotion ?? ''}`)
    if (!best || !actual) return []
    let theme: Theme = 'activity'
    try {
      if (moveWarning(game, actual)) theme = 'protection'
      else {
        const suggestion = game.move(best)
        if (suggestion.captured) theme = 'capture'
        else if (game.isCheck()) theme = 'check'
      }
    } catch { return [] }
    return [{ ply: item.ply, best: item.best, loss: item.loss, theme }]
  })
  return writeStorage(key, JSON.stringify([{ id: saved.id, pgn: saved.pgn, exercises }, ...readTraining().filter(item => item.id !== saved.id)].slice(0, 20)))
}

export function personalTraining() {
  const archive = loadArchive()
  const exercises = readTraining().flatMap(record => {
    const game = archive.find(item => item.id === record.id && item.pgn === record.pgn)
    return game ? record.exercises.filter(item => item.ply < restoreGame(game.pgn).history().length).map(item => ({ ...item, game })) : []
  })
  return (Object.keys(themes) as Theme[]).map(theme => ({ theme, ...themes[theme], exercises: exercises.filter(item => item.theme === theme).sort((a, b) => b.loss - a.loss) })).filter(group => group.exercises.length).sort((a, b) => b.exercises.length - a.exercises.length)
}

export function savedTrainingReviews(saved: SavedGame): ReviewMove[] {
  const moves = restoreGame(saved.pgn).history({ verbose: true })
  const record = readTraining().find(item => item.id === saved.id && item.pgn === saved.pgn)
  return (record?.exercises ?? []).flatMap(exercise => {
    const played = moves[exercise.ply]
    if (!played) return []
    const legal = new Chess(played.before).moves({ verbose: true }).some(move => move.from + move.to + (move.promotion ?? '') === exercise.best)
    return legal ? [{ ...exercise, san: played.san, label: exercise.loss >= 200 ? 'Oportunidad de mejora' : 'Imprecisión' }] : []
  })
}
