import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Square } from 'chess.js'
import { isFinished, playMove, resignedColor, timedOutColor, timeoutGame, resignGame, restoreGame, undoMove, type Promotion } from './game'
import { readStorage, writeStorage } from '../../lib/storage'
import { defaultComputerOptions, validComputerOptions, type ComputerOptions } from '../computer/difficulty'
import { clockAfterMove, newClock, settleClock, validClock, type Clock, type TimeControl } from './clock'
import { archiveGame } from './archive'

export function undoComputerTurn(pgn: string, humanColor: 'w' | 'b'): string {
  const game = restoreGame(pgn)
  if (resignedColor(game) || timedOutColor(game)) return pgn
  const history = game.history({ verbose: true })
  const lastHumanMove = history.map(move => move.color).lastIndexOf(humanColor)
  if (lastHumanMove < 0) return pgn
  for (let i = history.length; i > lastHumanMove; i--) game.undo()
  return game.pgn()
}

type RecordState = { pgn: string; options: ComputerOptions; revision: number; id: string; clock: Clock; guided: boolean }
export function useChessGame(mode: 'local' | 'computer' = 'local') {
  const storageKey = `royal-chess.session.${mode}.v2`
  const [warning, setWarning] = useState('')
  const [record, setRecord] = useState<RecordState>(() => {
    const fresh: RecordState = { pgn: '', options: defaultComputerOptions, revision: 0, id: crypto.randomUUID(), clock: newClock(), guided: false }
    try {
      const saved = readStorage(storageKey)
      const legacy = readStorage(mode === 'local' ? 'royal-chess.game.v1' : 'royal-chess.computer.v1')
      const data = saved ? JSON.parse(saved) : mode === 'computer' && legacy ? JSON.parse(legacy) : { pgn: legacy ?? '', options: defaultComputerOptions }
      if (typeof data.pgn !== 'string' || !validComputerOptions(data.options)) return fresh
      const game = restoreGame(data.pgn)
      const clock = validClock(data.clock) ? settleClock(data.clock, game.turn(), Date.now()) : newClock()
      const pgn = clock.control !== 'none' && clock[game.turn()] <= 0 ? timeoutGame(data.pgn, game.turn()) : data.pgn
      return { ...fresh, pgn, options: data.options, id: typeof data.id === 'string' ? data.id : fresh.id, clock: { ...clock, anchor: null }, guided: data.guided === true }
    } catch { return fresh }
  })
  const current = useRef(record)
  const active = useRef(false)
  const [, tick] = useState(0)
  const commit = useCallback((next: RecordState) => { current.current = next; setRecord(next) }, [])
  const game = useMemo(() => restoreGame(record.pgn), [record.pgn])
  const archive = useCallback((item: RecordState) => archiveGame({ id: item.id, date: new Date().toISOString(), pgn: item.pgn, options: item.options, mode, control: item.clock.control }), [mode])

  useEffect(() => {
    const saved = writeStorage(storageKey, JSON.stringify(record))
    const archived = isFinished(restoreGame(record.pgn)) ? archive(record) : true
    setWarning(saved && archived ? '' : 'No se pudo guardar todo en este navegador. Exporta el PGN para conservar la partida.')
  }, [record, storageKey, archive])

  const expire = useCallback((now = Date.now()) => {
    const item = current.current
    const position = restoreGame(item.pgn)
    if (isFinished(position) || item.clock.control === 'none') return false
    const clock = settleClock(item.clock, position.turn(), now)
    if (clock[position.turn()] > 0) return false
    commit({ ...item, pgn: timeoutGame(item.pgn, position.turn()), clock: { ...clock, anchor: null }, revision: item.revision + 1 })
    return true
  }, [commit])

  const setActive = useCallback((value: boolean) => {
    active.current = value
    const item = current.current
    const position = restoreGame(item.pgn)
    if (expire()) return
    const clock = settleClock(item.clock, position.turn(), Date.now())
    commit({ ...item, clock: { ...clock, anchor: value && clock.control !== 'none' && !isFinished(position) ? Date.now() : null } })
  }, [commit, expire])

  useEffect(() => {
    const timer = window.setInterval(() => { if (active.current && current.current.clock.control !== 'none') { expire(); tick(value => value + 1) } }, 100)
    return () => window.clearInterval(timer)
  }, [expire])

  const move = useCallback((from: Square, to: Square, promotion?: Promotion, expected?: { pgn: string; revision: number }) => {
    const item = current.current
    if (expected && (expected.pgn !== item.pgn || expected.revision !== item.revision)) return false
    const now = Date.now()
    if (expire(now)) return false
    const next = playMove(item.pgn, from, to, promotion)
    if (next === null) return false
    const clock = clockAfterMove(item.clock, restoreGame(item.pgn).turn(), now)
    commit({ ...item, pgn: next, revision: item.revision + 1, clock: { ...clock, anchor: active.current && clock.control !== 'none' && !isFinished(restoreGame(next)) ? now : null } })
    return true
  }, [commit, expire])

  return {
    ...record, game, warning, mode, move, setActive, isFinished: isFinished(game),
    clock: settleClock(record.clock, game.turn(), Date.now()),
    canUndo: !resignedColor(game) && !timedOutColor(game) && (mode === 'computer' ? game.history({ verbose: true }).some(move => move.color === record.options.humanColor) : game.history().length > 0),
    resign: () => {
      if (expire()) return
      const item = current.current
      const position = restoreGame(item.pgn)
      commit({ ...item, pgn: resignGame(item.pgn, mode === 'computer' ? item.options.humanColor : position.turn()), clock: { ...settleClock(item.clock, position.turn(), Date.now()), anchor: null }, revision: item.revision + 1 })
    },
    undo: () => {
      if (expire()) return
      const item = current.current
      const pgn = mode === 'computer' ? undoComputerTurn(item.pgn, item.options.humanColor) : undoMove(item.pgn)
      if (pgn === item.pgn) return
      const length = restoreGame(pgn).history().length
      const snapshot = item.clock.snapshots[length] ?? { w: item.clock.w, b: item.clock.b }
      commit({ ...item, pgn, revision: item.revision + 1, clock: { ...item.clock, ...snapshot, snapshots: item.clock.snapshots.slice(0, length), anchor: active.current && item.clock.control !== 'none' ? Date.now() : null } })
    },
    reset: (options = record.options, control: TimeControl = record.clock.control, guided = false) => {
      const item = current.current
      if (!archive(item)) { setWarning('No se pudo guardar el historial. Exporta el PGN antes de empezar otra partida.'); return false }
      const clock = newClock(guided ? 'none' : control)
      commit({ pgn: '', options, revision: item.revision + 1, id: crypto.randomUUID(), guided, clock: { ...clock, anchor: active.current && clock.control !== 'none' ? Date.now() : null } })
      return true
    },
    saveToHistory: () => { const saved = archive(current.current); if (!saved) setWarning('No se pudo guardar el historial. Exporta el PGN.'); return saved },
  }
}
