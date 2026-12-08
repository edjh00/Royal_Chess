// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useChessGame } from './useChessGame'
import { loadArchive } from './archive'
import { restoreGame, timedOutColor } from './game'

let root: Root
let container: HTMLDivElement
let session: ReturnType<typeof useChessGame>
function Harness({ mode = 'local' }: { mode?: 'local' | 'computer' }) { session = useChessGame(mode); return null }
beforeEach(() => {
  localStorage.clear(); vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-07T12:00:00Z'))
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  container = document.createElement('div'); document.body.append(container); root = createRoot(container)
})
afterEach(() => { act(() => root.unmount()); container.remove(); vi.useRealTimers(); vi.unstubAllGlobals() })
function mount(mode: 'local' | 'computer' = 'local') { act(() => root.render(<Harness mode={mode}/>)) }
it('charges the active player, adds increment, and restores clock snapshots when undoing', () => {
  mount()
  act(() => { session.reset(undefined, 'rapid'); session.setActive(true) })
  act(() => vi.advanceTimersByTime(5000))
  expect(session.clock.w).toBe(295000)
  act(() => { session.move('e2', 'e4') })
  expect(session.clock.w).toBe(298000)
  act(() => vi.advanceTimersByTime(2000))
  expect(session.clock.b).toBe(298000)
  act(() => { session.move('e7', 'e5') })
  expect(session.clock.b).toBe(301000)
  act(() => session.undo())
  expect(session.game.history()).toEqual(['e4'])
  expect(session.clock.b).toBe(298000)
  expect(session.clock.w).toBe(298000)
})
it('pauses off the board and rejects a move at the timeout boundary', () => {
  mount()
  act(() => { session.reset(undefined, 'blitz'); session.setActive(true) })
  act(() => vi.advanceTimersByTime(1000))
  act(() => session.setActive(false))
  act(() => vi.advanceTimersByTime(60000))
  expect(session.clock.w).toBe(179000)
  act(() => session.setActive(true))
  vi.setSystemTime(Date.now() + 179000)
  let accepted = true
  act(() => { accepted = session.move('e2', 'e4') })
  expect(accepted).toBe(false)
  expect(timedOutColor(session.game)).toBe('w')
  expect(session.canUndo).toBe(false)
  expect(loadArchive()).toHaveLength(1)
  expect(restoreGame(loadArchive()[0].pgn).getHeaders().Result).toBe('0-1')
})
it('migrates the old save and archives it once when replacing it with a guided game', () => {
  localStorage.setItem('royal-chess.computer.v1', JSON.stringify({ pgn: '1. e4 e5 *', options: { difficulty: 'medium', humanColor: 'w' } }))
  mount('computer')
  expect(session.game.history()).toEqual(['e4', 'e5'])
  act(() => { session.saveToHistory(); session.saveToHistory() })
  expect(loadArchive()).toHaveLength(1)
  act(() => { session.reset({ difficulty: 'easy', humanColor: 'w' }, 'blitz', true) })
  expect(session.clock.control).toBe('none')
  expect(session.guided).toBe(true)
  expect(loadArchive()).toHaveLength(1)
  expect(session.game.history()).toHaveLength(0)
})
it('rejects stale engine replies after reset and guards consecutive updates', () => {
  mount('computer')
  const expected = { pgn: session.pgn, revision: session.revision }
  act(() => { session.reset(); expect(session.move('e2', 'e4', undefined, expected)).toBe(false) })
  act(() => { expect(session.move('e2', 'e4')).toBe(true); expect(session.move('e2', 'e4')).toBe(false) })
  expect(session.game.history()).toEqual(['e4'])
})
it('does not erase a game if saving to the archive fails', () => {
  mount(); act(() => { session.move('e2', 'e4') })
  const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('Quota exceeded') })
  act(() => { expect(session.reset()).toBe(false) })
  expect(session.game.history()).toEqual(['e4'])
  expect(session.warning).toContain('No se pudo guardar')
  spy.mockRestore()
})
it('settles time elapsed while closed and records an expired saved game before allowing moves', () => {
  localStorage.setItem('royal-chess.session.local.v2', JSON.stringify({ pgn: '1. e4 *', options: { difficulty: 'easy', humanColor: 'w' }, id: 'closed', clock: { control: 'blitz', w: 170000, b: 1000, anchor: Date.now() - 2000, snapshots: [] } }))
  mount()
  expect(timedOutColor(session.game)).toBe('b')
  act(() => { expect(session.move('e7', 'e5')).toBe(false) })
  expect(loadArchive()[0].id).toBe('closed')
})
it('restores both clocks when undoing the human and computer moves together', () => {
  mount('computer')
  act(() => { session.reset(undefined, 'rapid'); session.setActive(true) })
  act(() => vi.advanceTimersByTime(4000))
  act(() => { session.move('e2', 'e4') })
  act(() => vi.advanceTimersByTime(2000))
  act(() => { session.move('e7', 'e5') })
  act(() => session.undo())
  expect(session.game.history()).toHaveLength(0)
  expect(session.clock.w).toBe(296000)
  expect(session.clock.b).toBe(300000)
})
it('does not duplicate or change the archive date when an unchanged game is reopened', () => {
  mount(); act(() => { session.move('e2', 'e4'); session.saveToHistory() })
  const originalDate = loadArchive()[0].date
  act(() => vi.advanceTimersByTime(10000))
  act(() => { session.saveToHistory() })
  expect(loadArchive()).toHaveLength(1)
  expect(loadArchive()[0].date).toBe(originalDate)
})
