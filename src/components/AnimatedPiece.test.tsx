// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Chess } from 'chess.js'
import { Board } from '../features/chess/Board'
import { AnimatedPiece, PIECE_MOVE_DURATION } from './AnimatedPiece'

let root: Root
let container: HTMLDivElement
let handles: { cancel: ReturnType<typeof vi.fn>; playState: string }[]
const animate = vi.fn()

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: false })))
  handles = []
  animate.mockReset().mockImplementation(() => {
    const handle = { cancel: vi.fn(), playState: 'finished' }
    handles.push(handle)
    return handle
  })
  vi.stubGlobal('getComputedStyle', vi.fn(() => ({ transform: 'matrix(1, 0, 0, 1, 120, 180)' })))
  Object.defineProperty(Element.prototype, 'animate', { configurable: true, value: animate })
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})
afterEach(() => {
  act(() => root.unmount())
  container.remove()
  delete (Element.prototype as Partial<Element>).animate
  vi.unstubAllGlobals()
})

function renderPiece(y: number) {
  act(() => root.render(<AnimatedPiece id="w-p-e2" type="p" color="w" x={4} y={y} moved/>))
}

describe('visible piece movement', () => {
  it('settles a dragged piece from the release point rather than replaying its original square', () => {
    renderPiece(6)
    act(() => root.render(<AnimatedPiece id="w-p-e2" type="p" color="w" x={4} y={4} moved moveOrigin="translate(410%, 405%)"/>))
    expect(animate.mock.calls[0][0]).toEqual([{ transform: 'translate(410%, 405%)' }, { transform: 'translate(400%, 400%)' }])
  })
  it('does not animate initial placement but animates origin to destination on a move', () => {
    renderPiece(6)
    expect(animate).not.toHaveBeenCalled()
    renderPiece(4)
    expect(animate).toHaveBeenCalledExactlyOnceWith(
      [{ transform: 'translate(400%, 600%)' }, { transform: 'translate(400%, 400%)' }],
      { duration: PIECE_MOVE_DURATION, easing: 'cubic-bezier(.4, 0, .2, 1)' },
    )
  })
  it('starts a rapid undo at the current visible position and cancels the old motion', () => {
    renderPiece(6); renderPiece(4)
    handles[0].playState = 'running'
    renderPiece(6)
    expect(handles[0].cancel).toHaveBeenCalledOnce()
    expect(animate.mock.calls[1][0][0]).toEqual({ transform: 'matrix(1, 0, 0, 1, 120, 180)' })
  })
  it('honors reduced motion', () => {
    vi.mocked(window.matchMedia).mockReturnValue({ matches: true } as MediaQueryList)
    renderPiece(6); renderPiece(4)
    expect(animate).not.toHaveBeenCalled()
  })
  it('keeps the same DOM node and animates actual board moves, captures and undo', () => {
    const game = new Chess()
    const renderBoard = () => {
      const restored = new Chess(); restored.loadPgn(game.pgn())
      act(() => root.render(<Board game={restored} onSquare={() => {}}/>))
    }
    renderBoard()
    const pawn = container.querySelector('[data-piece-id="w-p-e2"]')
    game.move('e4'); renderBoard()
    game.move('d5'); renderBoard()
    game.move('exd5'); renderBoard()
    expect(container.querySelector('[data-piece-id="w-p-e2"]')).toBe(pawn)
    expect(animate).toHaveBeenCalledTimes(3)
    expect(container.querySelector('[data-piece-id="b-p-d7"]')).toBeNull()
    game.undo(); renderBoard()
    expect(animate).toHaveBeenCalledTimes(4)
    expect(container.querySelector('[data-piece-id="b-p-d7"]')).not.toBeNull()
  })
  it('animates both king and rook on castling', () => {
    const game = new Chess()
    for (const move of ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6']) game.move(move)
    act(() => root.render(<Board game={game} onSquare={() => {}}/>))
    const next = new Chess(); next.loadPgn(game.pgn()); next.move('O-O')
    act(() => root.render(<Board game={next} onSquare={() => {}}/>))
    expect(animate).toHaveBeenCalledTimes(2)
    expect(animate.mock.calls.map(call => call[0][1].transform)).toEqual(expect.arrayContaining(['translate(600%, 700%)', 'translate(500%, 700%)']))
  })
})
