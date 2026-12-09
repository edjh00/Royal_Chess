// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { LearnPage } from './LearnPage'

let root: Root
let container: HTMLDivElement

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
  localStorage.clear()
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
})

function click(label: string) {
  const button = [...container.querySelectorAll('button')].find(item => item.textContent?.trim() === label)
  expect(button).toBeDefined()
  act(() => button!.click())
}

function square(coordinate: string) {
  return container.querySelector<HTMLButtonElement>(`button[aria-label^="${coordinate},"]`)!
}

it('reveals hints in order and restores the completed challenge after leaving the mode', () => {
  const progress = 'royal-chess.challenges.v1'
  localStorage.setItem(progress, '{')
  act(() => root.render(<LearnPage onGuided={() => {}} onHistory={() => {}} onPractice={() => {}}/>))
  expect(container.textContent).toContain('0 de 13 lecciones completadas')
  click('Retos guiados')
  expect(container.textContent).toContain('0 de 6 retos completados')

  act(() => square('f3').click())
  act(() => square('e5').click())
  expect(container.querySelector('[role="status"]')?.textContent).toContain('Busca una captura')
  expect(square('f3').getAttribute('aria-label')).toContain('caballo blanco')

  click('Pedir pista')
  expect(container.querySelector('#challenge-hint')?.textContent).toContain('sin moverse en línea recta')
  click('Otra pista')
  expect(container.querySelector('#challenge-hint')?.textContent).toContain('caballo de f3')
  click('Mostrar solución')
  expect(container.querySelector('#challenge-hint')?.textContent).toContain('de f3 a d4')
  expect(square('d4').classList.contains('coach-highlight')).toBe(true)
  expect(container.textContent).toContain('0 de 6 retos completados')

  act(() => square('d4').click())
  expect(container.textContent).toContain('¡Reto resuelto!')
  expect(square('d4').getAttribute('aria-label')).toContain('caballo blanco')
  expect(JSON.parse(localStorage.getItem(progress)!)).toEqual(['knight-takes-rook'])

  click('Lecciones')
  expect(container.textContent).toContain('0 de 13 lecciones completadas')
  click('Retos guiados')
  expect(container.textContent).toContain('1 de 6 retos completados')
  expect(container.querySelector('button[aria-current="step"]')?.textContent).toContain('Dos capturas posibles')
})
