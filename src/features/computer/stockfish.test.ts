import { afterEach, describe, expect, it, vi } from 'vitest'
import { Chess } from 'chess.js'
import { difficulties, validComputerOptions, type Difficulty } from './difficulty'
import { parseEngineMove, positionCommand, searchPosition, type EngineWorker } from './stockfish'
import { undoComputerTurn } from '../chess/useChessGame'

function fakeWorker() {
  const worker: EngineWorker = { postMessage: vi.fn(), terminate: vi.fn(), onmessage: null, onerror: null, onmessageerror: null }
  return { worker, emit: (data: string) => worker.onmessage?.call(worker as Worker, { data } as MessageEvent) }
}
function setup(difficulty: Difficulty = 'medium') {
  const fake = fakeWorker()
  const onMove = vi.fn(), onError = vi.fn(), onThinking = vi.fn()
  const cancel = searchPosition({ game: new Chess(), difficulty, onMove, onError, onThinking }, () => fake.worker)
  return { ...fake, cancel, onMove, onError, onThinking }
}
afterEach(() => vi.useRealTimers())

describe('Stockfish UCI lifecycle', () => {
  it.each(Object.keys(difficulties) as Difficulty[])('uses the %s profile only after the engine is ready', difficulty => {
    const run = setup(difficulty)
    expect(run.worker.postMessage).toHaveBeenCalledExactlyOnceWith('uci')
    run.emit('uciok')
    expect(run.worker.postMessage).toHaveBeenCalledWith(`setoption name Skill Level value ${difficulties[difficulty].skill}`)
    expect(run.worker.postMessage).toHaveBeenCalledWith(`setoption name MultiPV value ${difficulties[difficulty].multiPV}`)
    expect(run.onThinking).not.toHaveBeenCalled()
    run.emit('readyok')
    expect(run.worker.postMessage).toHaveBeenCalledWith(`go depth ${difficulties[difficulty].depth} movetime ${difficulties[difficulty].movetime}`)
    run.emit('bestmove e2e4 ponder e7e5')
    expect(run.onMove).toHaveBeenCalledExactlyOnceWith({ from: 'e2', to: 'e4' })
    expect(run.worker.terminate).toHaveBeenCalledOnce()
  })

  it('ignores replies from cancelled searches, including already queued messages', () => {
    const run = setup()
    run.emit('uciok'); run.emit('readyok')
    const queuedHandler = run.worker.onmessage!
    run.cancel()
    queuedHandler.call(run.worker as Worker, { data: 'bestmove e2e4' } as MessageEvent)
    expect(run.onMove).not.toHaveBeenCalled()
    expect(run.onError).not.toHaveBeenCalled()
  })

  it('can cancel initialization before the engine loads', () => {
    const run = setup()
    run.cancel(); run.emit('uciok')
    expect(run.worker.postMessage).toHaveBeenCalledExactlyOnceWith('uci')
  })

  it.each(['bestmove (none)', 'bestmove a7a5', 'bestmove e2e9'])('rejects invalid or illegal output: %s', line => {
    const run = setup()
    run.emit('uciok'); run.emit('readyok'); run.emit(line)
    expect(run.onMove).not.toHaveBeenCalled()
    expect(run.onError).toHaveBeenCalledOnce()
  })

  it('reports a timeout and allows a fresh search to succeed', () => {
    vi.useFakeTimers()
    const run = setup()
    vi.advanceTimersByTime(30000)
    expect(run.onError).toHaveBeenCalledOnce()
    expect(run.worker.terminate).toHaveBeenCalledOnce()
    const retry = setup()
    retry.emit('uciok'); retry.emit('readyok'); retry.emit('bestmove d2d4')
    expect(retry.onMove).toHaveBeenCalledOnce()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('reports worker startup and runtime failures', () => {
    const onError = vi.fn()
    searchPosition({ game: new Chess(), difficulty: 'easy', onMove: vi.fn(), onThinking: vi.fn(), onError }, () => { throw new Error('WASM unavailable') })
    expect(onError).toHaveBeenCalledOnce()
    const run = setup()
    run.worker.onerror?.call(run.worker as Worker, {} as ErrorEvent)
    expect(run.onError).toHaveBeenCalledOnce()
  })

  it('parses underpromotions and sends full position history for repetition', () => {
    expect(parseEngineMove('bestmove a7a8n')).toEqual({ from: 'a7', to: 'a8', promotion: 'n' })
    const game = new Chess()
    const initial = game.fen()
    for (const move of ['Nf3', 'Nf6', 'Ng1', 'Ng8']) game.move(move)
    expect(positionCommand(game)).toBe(`position fen ${initial} moves g1f3 g8f6 f3g1 f6g8`)
  })
})

describe('computer game controls', () => {
  it('undoes the human move and the reply, or only the pending human move', () => {
    const game = new Chess()
    game.move('e4')
    expect(new Chess().fen()).toBe(newGame(undoComputerTurn(game.pgn(), 'w')).fen())
    game.move('e5')
    expect(newGame(undoComputerTurn(game.pgn(), 'w')).history()).toEqual([])
    game.move('Nf3')
    expect(newGame(undoComputerTurn(game.pgn(), 'w')).history()).toEqual(['e4', 'e5'])
  })
  it('preserves the engine opening when playing black', () => {
    const game = new Chess()
    game.move('e4')
    expect(undoComputerTurn(game.pgn(), 'b')).toBe(game.pgn())
    game.move('e5'); game.move('Nf3')
    expect(newGame(undoComputerTurn(game.pgn(), 'b')).history()).toEqual(['e4'])
  })
  it('rejects corrupt stored options and accepts all four levels', () => {
    for (const difficulty of Object.keys(difficulties)) expect(validComputerOptions({ difficulty, humanColor: 'b' })).toBe(true)
    expect(validComputerOptions({ difficulty: '__proto__', humanColor: 'w' })).toBe(false)
    expect(validComputerOptions({ difficulty: 'easy', humanColor: 'purple' })).toBe(false)
    expect(validComputerOptions(null)).toBe(false)
  })
})

function newGame(pgn: string) { const game = new Chess(); game.loadPgn(pgn); return game }
