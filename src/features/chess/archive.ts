import { readStorage, writeStorage } from '../../lib/storage'
import { restoreGame } from './game'
import { validComputerOptions, type ComputerOptions } from '../computer/difficulty'
import { timeControls, type TimeControl } from './clock'

export type SavedGame = { id: string; date: string; pgn: string; mode: 'local' | 'computer'; options: ComputerOptions; control: TimeControl }
const key = 'royal-chess.archive.v1'
export function loadArchive(): SavedGame[] {
  try {
    const data = JSON.parse(readStorage(key) ?? '[]')
    if (!Array.isArray(data)) return []
    return data.filter((item): item is SavedGame => {
      try { return typeof item.id === 'string' && typeof item.date === 'string' && Number.isFinite(Date.parse(item.date)) && typeof item.pgn === 'string' && ['local', 'computer'].includes(item.mode) && Object.hasOwn(timeControls, item.control) && validComputerOptions(item.options) && !!restoreGame(item.pgn) } catch { return false }
    }).slice(0, 50)
  } catch { return [] }
}
export function archiveGame(game: SavedGame): boolean {
  if (!restoreGame(game.pgn).history().length && restoreGame(game.pgn).getHeaders().Result === '*') return true
  const saved = loadArchive()
  if (saved.some(item => item.id === game.id && item.pgn === game.pgn)) return true
  return writeStorage(key, JSON.stringify([game, ...saved.filter(item => item.id !== game.id)].slice(0, 50)))
}
