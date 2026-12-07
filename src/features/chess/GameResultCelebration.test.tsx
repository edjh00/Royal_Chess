// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { GameResultCelebration } from './GameResultCelebration'
import { getGameResult } from './result'
import { resignGame, restoreGame } from './game'

let root: Root
let container: HTMLDivElement
const result = getGameResult(restoreGame(resignGame('', 'b')), 'w')!
const onNewGame = vi.fn()
beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) { this.open = true })
  HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) { this.open = false })
  container = document.createElement('div'); document.body.append(container)
  root = createRoot(container); onNewGame.mockClear()
})
afterEach(() => {
  act(() => root.unmount()); container.remove()
  vi.useRealTimers(); vi.unstubAllGlobals()
})
function render(blocked = false) { act(() => root.render(<GameResultCelebration result={result} moves={10} onNewGame={onNewGame} blocked={blocked}/>)) }
function click(text: string) {
  act(() => [...container.querySelectorAll('button')].find(button => button.textContent?.trim() === text)!.click())
}
it('waits for the final piece, celebrates once, then lets the player inspect the board', () => {
  render()
  act(() => vi.advanceTimersByTime(420))
  expect(container.querySelector('dialog')).toBeNull()
  act(() => vi.advanceTimersByTime(130))
  expect(container.querySelector('dialog')?.open).toBe(true)
  expect(container.querySelectorAll('.victory-particles span')).toHaveLength(28)
  click('Ver tablero'); render()
  act(() => vi.advanceTimersByTime(5000))
  expect(container.querySelector('dialog')).toBeNull()
})
it('closes the result before requesting another game', () => {
  render(); act(() => vi.advanceTimersByTime(550)); click('Otra partida')
  expect(onNewGame).toHaveBeenCalledOnce()
  expect(container.querySelector('dialog')).toBeNull()
})
it('does not interrupt another dialog or leave a timer behind when undone', () => {
  render(); render(true)
  act(() => vi.advanceTimersByTime(1000))
  expect(container.querySelector('dialog')).toBeNull()
  render(false)
  act(() => vi.advanceTimersByTime(1000))
  expect(container.querySelector('dialog')).toBeNull()
})
it('does not show victory particles when the human loses', () => {
  const defeat = getGameResult(restoreGame(resignGame('', 'w')), 'w')!
  act(() => root.render(<GameResultCelebration result={defeat} moves={0} onNewGame={onNewGame}/>))
  act(() => vi.advanceTimersByTime(550))
  expect(container.querySelector('.result-defeat')).not.toBeNull()
  expect(container.querySelector('.victory-particles')).toBeNull()
})
