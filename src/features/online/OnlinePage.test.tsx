// @vitest-environment jsdom
import { Chess } from 'chess.js'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { OnlinePage } from './OnlinePage'
import type { OnlineSnapshot } from './protocol'

const mocks = vi.hoisted(() => ({
  session: null as { access_token: string; user: { id: string } } | null,
  signIn: 'email' as 'email' | 'github',
  oauth: vi.fn<(options: unknown) => Promise<{ error: Error | null }>>(),
  handlers: new Map<string, (value?: unknown) => void>(),
  otp: vi.fn(async (_options: unknown) => ({ error: null })),
  send: vi.fn(async (_event: string, _command: unknown) => ({ ok: true })),
}))

vi.mock('./client', async importOriginal => ({
  ...await importOriginal<typeof import('./client')>(),
  get onlineSignIn() { return mocks.signIn },
  onlineServer: 'http://127.0.0.1:3001',
  onlineAuth: {
    auth: {
      onAuthStateChange(callback: (event: string, session: typeof mocks.session) => void) {
        callback('INITIAL_SESSION', mocks.session)
        return { data: { subscription: { unsubscribe() {} } } }
      },
      signInWithOtp: mocks.otp,
      signInWithOAuth: mocks.oauth,
    },
  },
}))

vi.mock('socket.io-client', () => ({
  io: () => ({
    connected: true,
    on: (event: string, listener: (value?: unknown) => void) => mocks.handlers.set(event, listener),
    connect: () => mocks.handlers.get('connect')?.(),
    disconnect() {},
    removeAllListeners: () => mocks.handlers.clear(),
    timeout: () => ({ emitWithAck: mocks.send }),
  }),
}))

let root: Root
let container: HTMLDivElement
const profile = { name: 'Ana', rating: 1200, played: 0 }
const lobby: OnlineSnapshot = { profile, room: null, searching: false, match: null }

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  mocks.session = null
  mocks.signIn = 'email'
  mocks.oauth.mockReset().mockResolvedValue({ error: null })
  mocks.otp.mockClear()
  mocks.send.mockClear()
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  window.history.replaceState(null, '', '/')
  vi.unstubAllGlobals()
})

function openInvite() {
  window.history.replaceState(null, '', '/?sala=ABC234')
  act(() => root.render(<OnlinePage preferences={{ hints: true, coordinates: true, autoFlip: false, sound: false, volume: 0 }} onLeaderboard={() => {}}/>))
}

function button(text: string) {
  return Array.from(container.querySelectorAll('button')).find(button => button.textContent?.trim() === text)!
}

it('preserva la sala de invitación al solicitar el enlace de acceso', async () => {
  openInvite()
  const input = container.querySelector<HTMLInputElement>('#online-email')!
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
  act(() => {
    setter.call(input, 'ana@example.test')
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await act(async () => button('Enviar enlace de acceso').click())
  expect(mocks.otp).toHaveBeenCalledWith({
    email: 'ana@example.test',
    options: { data: { nickname: '' }, emailRedirectTo: window.location.origin + '/?sala=ABC234' },
  })
  expect(container.querySelector('[role="status"]')?.textContent).toContain('Revisa tu correo')
})

it('conserva la invitación al iniciar sesión con GitHub', async () => {
  mocks.signIn = 'github'
  openInvite()
  expect(container.querySelector('#online-email')).toBeNull()
  await act(async () => button('Continuar con GitHub').click())
  expect(mocks.oauth).toHaveBeenCalledWith({
    provider: 'github',
    options: { redirectTo: window.location.origin + '/?sala=ABC234' },
  })
  expect(button('Abriendo GitHub…').disabled).toBe(true)
})

it('permite reintentar cuando GitHub rechaza el acceso', async () => {
  mocks.signIn = 'github'
  mocks.oauth.mockResolvedValueOnce({ error: new Error('No disponible') })
  openInvite()
  await act(async () => button('Continuar con GitHub').click())
  expect(container.querySelector('[role="alert"]')?.textContent).toContain('No se completó el acceso')
  expect(button('Continuar con GitHub').disabled).toBe(false)
})

it('envía el código, abre la partida y transmite la jugada con su revisión', async () => {
  mocks.session = { access_token: 'session-test', user: { id: 'ana' } }
  openInvite()
  const receive = (snapshot: OnlineSnapshot) => act(() => mocks.handlers.get('snapshot')?.(snapshot))
  receive(lobby)
  expect(container.querySelector<HTMLInputElement>('#online-code')?.value).toBe('ABC234')
  await act(async () => button('Unirme a una sala').click())
  expect(mocks.send).toHaveBeenLastCalledWith('command', { type: 'join', code: 'ABC234' })
  receive({
    ...lobby,
    match: {
      id: 'partida', kind: 'friendly', color: 'w', revision: 0, turn: 'w', pgn: new Chess().pgn(),
      players: { w: profile, b: { ...profile, name: 'Luis' } }, opponentOnline: true,
      clocks: { w: 300_000, b: 300_000 }, result: null,
    },
  })
  expect(window.location.search).toBe('?online=1')
  const square = (name: string) => container.querySelector<HTMLButtonElement>('button[aria-label^="' + name + ',"]')!
  act(() => square('e2').click())
  expect(square('e4').getAttribute('aria-label')).toContain('destino legal')
  await act(async () => square('e4').click())
  expect(mocks.send).toHaveBeenLastCalledWith('command', { type: 'move', from: 'e2', to: 'e4', matchId: 'partida', revision: 0 })
})
