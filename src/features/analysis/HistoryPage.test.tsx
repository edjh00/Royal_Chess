// @vitest-environment jsdom
import { act } from 'react'
import { Chess } from 'chess.js'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { HistoryPage } from './HistoryPage'
import { evaluatePosition } from './analyze'
import { saveTraining } from '../learn/training'
import { archiveGame, type SavedGame } from '../chess/archive'

vi.mock('./analyze', async importOriginal => ({ ...await importOriginal<typeof import('./analyze')>(), evaluatePosition: vi.fn() }))
let root: Root
let container: HTMLDivElement
beforeEach(() => {
  localStorage.clear()
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
  HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) { this.open = true })
  HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) { this.open = false })
  container = document.createElement('div'); document.body.append(container); root = createRoot(container)
})
afterEach(() => { act(() => root.unmount()); container.remove(); vi.unstubAllGlobals(); vi.resetAllMocks() })
function button(label: string) { return [...container.querySelectorAll('button')].find(element => element.textContent === label || element.getAttribute('aria-label') === label)! }
it('keeps each suggested move attached to its original position across asynchronous updates', async () => {
  vi.mocked(evaluatePosition).mockResolvedValueOnce({ score: 30, best: 'e2e4' }).mockResolvedValueOnce({ score: -30, best: 'e7e5' }).mockResolvedValueOnce({ score: 30, best: 'g1f3' })
  act(() => root.render(<HistoryPage initial={{ id: 'review', date: '2026-12-07T12:00:00Z', pgn: '1. e4 e5 *', mode: 'local', options: { difficulty: 'easy', humanColor: 'w' }, control: 'none' }}/>))
  await act(async () => { button('Analizar con Stockfish').click() })
  expect(container.textContent).toContain('Análisis terminado')
  act(() => button('Posición inicial').click())
  act(() => button('Revelar sugerencia').click())
  expect(container.textContent).toContain('e2 → e4')
  act(() => button('Movimiento siguiente').click())
  act(() => button('Revelar sugerencia').click())
  expect(container.textContent).toContain('e7 → e5')
})
it('opens personal practice at the saved position without requiring another engine analysis', () => {
  const saved: SavedGame = { id: 'personal', date: '2026-12-07T12:00:00Z', pgn: '1. e4 e5 2. Qh5 Nc6 3. Qxe5+ *', mode: 'computer', options: { difficulty: 'easy', humanColor: 'w' }, control: 'none' }
  archiveGame(saved)
  saveTraining(saved, [{ ply: 4, san: 'Qxe5+', best: 'g1f3', loss: 700, label: 'Oportunidad de mejora' }])
  act(() => root.render(<HistoryPage initial={saved} initialPly={4}/>))
  expect(container.textContent).toContain('En la partida se jugó Qxe5+')
  act(() => button('Revelar sugerencia').click())
  expect(container.textContent).toContain('g1 → f3')
  expect(evaluatePosition).not.toHaveBeenCalled()
})

it('checks the chosen promotion piece when practising a saved move', () => {
  const played = new Chess('7k/P7/8/8/8/8/8/4K3 w - - 0 1')
  played.move({ from: 'a7', to: 'a8', promotion: 'q' })
  const saved: SavedGame = {
    id: 'promotion',
    date: '2026-12-07T12:00:00Z',
    pgn: played.pgn(),
    mode: 'local',
    options: { difficulty: 'easy', humanColor: 'w' },
    control: 'none',
  }
  saveTraining(saved, [{ ply: 0, san: 'a8=Q+', best: 'a7a8r', loss: 100, label: 'Imprecisión' }])
  act(() => root.render(<HistoryPage initial={saved} initialPly={0}/>))
  function choosePromotion(name: string) {
    const square = (coordinate: string) => container.querySelector<HTMLButtonElement>(`button[aria-label^="${coordinate},"]`)!
    act(() => square('a7').click())
    act(() => square('a8').click())
    act(() => button(name).click())
  }
  choosePromotion('reina')
  expect(container.textContent).toContain('no coincide con la sugerencia')
  choosePromotion('torre')
  expect(container.textContent).toContain('¡Encontraste la sugerencia del motor!')
})
