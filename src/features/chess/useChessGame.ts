import { useCallback, useEffect, useMemo, useState } from 'react'
import type { Square } from 'chess.js'
import { isFinished, playMove, resignedColor, resignGame, restoreGame, undoMove, type Promotion } from './game'
import { readStorage, writeStorage } from '../../lib/storage'

import { defaultComputerOptions, validComputerOptions, type ComputerOptions } from '../computer/difficulty'

export function undoComputerTurn(pgn: string, humanColor: 'w' | 'b'): string {
  const game = restoreGame(pgn)
  if (resignedColor(game)) return pgn
  const history = game.history({ verbose: true })
  const lastHumanMove = history.map(move => move.color).lastIndexOf(humanColor)
  if (lastHumanMove < 0) return pgn
  for (let i = history.length; i > lastHumanMove; i--) game.undo()
  return game.pgn()
}

export function useChessGame(mode: 'local' | 'computer' = 'local') {
  const storageKey = mode === 'local' ? 'royal-chess.game.v1' : 'royal-chess.computer.v1'
  const [initial] = useState(() => {
    try {
      const saved = readStorage(storageKey)
      const data = mode === 'computer' && saved ? JSON.parse(saved) : { pgn: saved ?? '', options: defaultComputerOptions }
      if (typeof data.pgn !== 'string' || !validComputerOptions(data.options)) throw new Error('Invalid save')
      restoreGame(data.pgn)
      return { pgn: data.pgn as string, options: data.options as ComputerOptions, warning: '' }
    } catch { return { pgn: '', options: defaultComputerOptions, warning: 'No se pudo recuperar la partida guardada. Puedes iniciar una nueva.' } }
  })
  const [record, setRecord] = useState({ pgn: initial.pgn, options: initial.options, revision: 0 })
  const [warning, setWarning] = useState(initial.warning)
  const { pgn, revision, options } = record
  const game = useMemo(() => restoreGame(pgn), [pgn])
  useEffect(() => {
    if (record.revision === 0) return
    const value = mode === 'local' ? record.pgn : JSON.stringify({ pgn: record.pgn, options: record.options })
    setWarning(writeStorage(storageKey, value) ? '' : 'La partida funciona, pero este navegador no permite guardarla. Exporta el PGN antes de cerrar.')
  }, [record, mode, storageKey])

  const move = useCallback((from: Square, to: Square, promotion?: Promotion, expected?: { pgn: string; revision: number }) => {
    if (expected && (expected.pgn !== pgn || expected.revision !== revision)) return false
    const next = playMove(pgn, from, to, promotion)
    if (next === null) return false
    setRecord(current => current.pgn === pgn && current.revision === revision ? { ...current, pgn: next, revision: current.revision + 1 } : current)
    return true
  }, [pgn, revision])

  return {
    game, pgn, warning, options, revision, mode, move, isFinished: isFinished(game),
    canUndo: !resignedColor(game) && (mode === 'computer' ? game.history({ verbose: true }).some(move => move.color === options.humanColor) : game.history().length > 0),
    resign: () => setRecord(current => ({ ...current, pgn: resignGame(current.pgn, mode === 'computer' ? current.options.humanColor : restoreGame(current.pgn).turn()), revision: current.revision + 1 })),
    undo: () => setRecord(current => ({ ...current, pgn: mode === 'computer' ? undoComputerTurn(current.pgn, current.options.humanColor) : undoMove(current.pgn), revision: current.revision + 1 })),
    reset: (nextOptions = options) => setRecord(current => ({ pgn: '', options: nextOptions, revision: current.revision + 1 })),
  }
}
