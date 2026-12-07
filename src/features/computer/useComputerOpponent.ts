import { useEffect, useState } from 'react'
import type { useChessGame } from '../chess/useChessGame'
import { searchPosition } from './stockfish'
import { difficulties } from './difficulty'

export function useComputerOpponent(session: ReturnType<typeof useChessGame>, paused = false) {
  const { game, pgn, revision, options, mode, move, isFinished } = session
  const [state, setState] = useState<{ status: 'loading' | 'thinking' | 'error'; message?: string }>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const isComputerTurn = mode === 'computer' && !isFinished && game.turn() !== options.humanColor
  useEffect(() => {
    if (!isComputerTurn || paused) return
    setState({ status: 'loading' })
    let active = true
    let responseTimer: ReturnType<typeof setTimeout> | undefined
    const started = Date.now()
    const cancel = searchPosition({
      game, difficulty: options.difficulty,
      onThinking: () => setState({ status: 'thinking' }),
      onMove: result => {
        const remaining = Math.max(0, difficulties[options.difficulty].responseDelay - (Date.now() - started))
        responseTimer = setTimeout(() => { if (active) move(result.from, result.to, result.promotion, { pgn, revision }) }, remaining)
      },
      onError: message => setState({ status: 'error', message }),
    })
    return () => { active = false; clearTimeout(responseTimer); cancel() }
  }, [game, pgn, revision, options.difficulty, isComputerTurn, paused, attempt, move])
  return { ...state, isComputerTurn, retry: () => setAttempt(value => value + 1) }
}
