// @vitest-environment jsdom
import { Chess } from 'chess.js'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Board } from './Board'

let root: Root
let container: HTMLDivElement

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
})

function square(coordinate: string) {
  return container.querySelector<HTMLButtonElement>(`button[aria-label^="${coordinate},"]`)!
}

function arrow(key: string) {
  act(() => document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })))
}

function tabStops() {
  return [...container.querySelectorAll('button[tabindex="0"]')]
}

it('uses one tab stop and remembers the last focused square', () => {
  act(() => root.render(<Board game={new Chess()} onSquare={() => {}}/>))
  expect(tabStops()).toEqual([square('e1')])
  act(() => square('e1').focus())
  arrow('ArrowUp')
  expect(document.activeElement).toBe(square('e2'))
  expect(tabStops()).toEqual([square('e2')])
  act(() => square('e2').blur())
  expect(tabStops()).toEqual([square('e2')])
})

it('moves by the displayed direction on a flipped board and stops at the edges', () => {
  act(() => root.render(<Board game={new Chess()} flipped onSquare={() => {}}/>))
  act(() => square('h1').focus())
  arrow('ArrowLeft')
  arrow('ArrowUp')
  expect(document.activeElement).toBe(square('h1'))
  arrow('ArrowRight')
  arrow('ArrowDown')
  expect(document.activeElement).toBe(square('g2'))
  expect(tabStops()).toEqual([square('g2')])
})
