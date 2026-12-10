// @vitest-environment node
import type { AddressInfo } from 'node:net'
import { io, type Socket } from 'socket.io-client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createOnlineServer } from './online.ts'
import type { Identity, OnlineStore } from './store.ts'
import type { OnlineClientEvents, OnlineCommand, OnlineServerEvents, OnlineSnapshot } from '../src/features/online/protocol.ts'

type ClientSocket = Socket<OnlineServerEvents, OnlineClientEvents>
type Client = {
  socket: ClientSocket
  snapshot: () => OnlineSnapshot
  send: (command: OnlineCommand) => ReturnType<ClientSocket['emitWithAck']>
}

const origin = 'http://127.0.0.1:5173'
let server: ReturnType<typeof createOnlineServer>
let address: string
let store: OnlineStore
const sockets = new Set<ClientSocket>()

async function connect(token: string): Promise<Client> {
  const socket: ClientSocket = io(address, {
    auth: { token }, transports: ['websocket'], autoConnect: false, reconnection: false,
  })
  sockets.add(socket)
  let latest: OnlineSnapshot
  socket.on('snapshot', snapshot => { latest = snapshot })
  const first = new Promise<void>((resolve, reject) => {
    socket.once('snapshot', () => resolve())
    socket.once('connect_error', reject)
  })
  socket.connect()
  await first
  return {
    socket,
    snapshot: () => latest,
    send: command => socket.timeout(1000).emitWithAck('command', command),
  }
}

beforeEach(async () => {
  const profiles = new Map<string, Identity>([
    ['ana', { id: 'ana', name: 'Ana', rating: 1200, played: 0 }],
    ['luis', { id: 'luis', name: 'Luis', rating: 1200, played: 0 }],
    ['mar', { id: 'mar', name: 'Mar', rating: 1550, played: 0 }],
  ])
  store = {
    authenticate: async token => profiles.get(token) ?? null,
    leaderboard: async () => Array.from(profiles.values())
      .filter(player => player.played > 0)
      .sort((a, b) => b.rating - a.rating)
      .map(({ name, rating, played }) => ({ name, rating, played })),
    rate: vi.fn<OnlineStore['rate']>(async ({ white, black, score }) => {
      const w = profiles.get(white)!
      const b = profiles.get(black)!
      const change = score === 'draw' ? 0 : score === 'w' ? 16 : -16
      w.rating += change
      b.rating -= change
      w.played++
      b.played++
      return { w: { rating: w.rating, change }, b: { rating: b.rating, change: -change } }
    }),
  }
  server = createOnlineServer(store, [origin])
  await new Promise<void>(resolve => server.http.listen(0, '127.0.0.1', resolve))
  address = 'http://127.0.0.1:' + (server.http.address() as AddressInfo).port
})

afterEach(async () => {
  for (const socket of sockets) socket.disconnect()
  sockets.clear()
  vi.restoreAllMocks()
  await server.close()
})

describe('partidas online', () => {
  it('pide una sesión y muestra únicamente resultados públicos', async () => {
    await expect(connect('desconocido')).rejects.toThrow('correo confirmado')
    const response = await fetch(address + '/leaderboard', { headers: { Origin: origin } })
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe(origin)
    await expect(response.json()).resolves.toEqual({ players: [] })
  })

  it('sincroniza una sala privada, valida jugadas y recupera la partida tras desconectarse', async () => {
    const [ana, luis] = await Promise.all([connect('ana'), connect('luis')])
    expect(await ana.send({ type: 'create' })).toEqual({ ok: true })
    const code = ana.snapshot().room!
    expect(code).toMatch(/^[A-Z2-9]{6}$/)
    expect((await ana.send({ type: 'join', code })).ok).toBe(false)
    expect((await luis.send({ type: 'join', code: '111111' })).ok).toBe(false)
    expect((await luis.send({ type: 'join', code: code.toLowerCase() })).ok).toBe(true)
    await vi.waitFor(() => expect(ana.snapshot().match?.kind).toBe('friendly'))
    const matchId = ana.snapshot().match!.id
    expect(luis.snapshot().match?.id).toBe(matchId)
    const [white, black] = ana.snapshot().match!.color === 'w' ? [ana, luis] : [luis, ana]
    expect(white.snapshot().match!.clocks.b).toBe(300_000)
    const move = { type: 'move', matchId, revision: 0, from: 'e2', to: 'e4' } as const
    expect((await black.send(move)).ok).toBe(false)
    expect((await white.send({ ...move, to: 'e5' })).ok).toBe(false)
    expect((await white.send(move)).ok).toBe(true)
    await vi.waitFor(() => expect(black.snapshot().match?.revision).toBe(1))
    expect(black.snapshot().match?.pgn).toContain('1. e4')
    expect(black.snapshot().match!.clocks.w).toBeGreaterThan(300_000)
    expect((await black.send({ ...move, from: 'e7', to: 'e5' })).ok).toBe(false)
    expect((await black.send({ ...move, revision: 1, from: 'e7', to: 'e5' })).ok).toBe(true)

    ana.socket.disconnect()
    await vi.waitFor(() => expect(luis.snapshot().match?.opponentOnline).toBe(false))
    const rejoined = await connect('ana')
    expect(rejoined.snapshot().match).toMatchObject({ id: matchId, revision: 2, opponentOnline: true })
    expect((await rejoined.send({ type: 'resign', matchId })).ok).toBe(true)
    await vi.waitFor(() => expect(luis.snapshot().match?.result).toEqual({ score: luis.snapshot().match!.color, pending: false }))
    expect(store.rate).not.toHaveBeenCalled()
    expect((await luis.send({ type: 'leave', matchId })).ok).toBe(true)
    expect(luis.snapshot().match).toBeNull()
  })

  it('cancela la búsqueda, empareja y contabiliza el resultado una sola vez', async () => {
    const [ana, luis] = await Promise.all([connect('ana'), connect('luis')])
    expect((await ana.send({ type: 'queue' })).ok).toBe(true)
    expect(ana.snapshot()).toMatchObject({ searching: true, match: null })
    expect((await ana.send({ type: 'cancel' })).ok).toBe(true)
    expect(ana.snapshot()).toMatchObject({ searching: false, match: null })
    expect((await luis.send({ type: 'queue' })).ok).toBe(true)
    expect(luis.snapshot()).toMatchObject({ searching: true, match: null })
    expect((await ana.send({ type: 'queue' })).ok).toBe(true)
    const matchId = ana.snapshot().match!.id
    expect(ana.snapshot().match?.kind).toBe('ranked')
    expect((await ana.send({ type: 'resign', matchId })).ok).toBe(true)
    expect((await ana.send({ type: 'resign', matchId })).ok).toBe(false)
    await vi.waitFor(() => expect(luis.snapshot().match?.result?.pending).toBe(false))
    expect(store.rate).toHaveBeenCalledTimes(1)
    expect(ana.snapshot().profile.rating).toBe(1184)
    expect(luis.snapshot().profile.rating).toBe(1216)
    const response = await fetch(address + '/leaderboard')
    await expect(response.json()).resolves.toEqual({ players: [
      { name: 'Luis', rating: 1216, played: 1 }, { name: 'Ana', rating: 1184, played: 1 },
    ] })
  })

  it('amplía la diferencia de Elo con la espera y resuelve el tiempo agotado en el servidor', async () => {
    const [ana, mar] = await Promise.all([connect('ana'), connect('mar')])
    let offset = 0
    const actualNow = performance.now.bind(performance)
    vi.spyOn(performance, 'now').mockImplementation(() => actualNow() + offset)
    await ana.send({ type: 'queue' })
    await mar.send({ type: 'queue' })
    expect(ana.snapshot().match).toBeNull()
    expect(mar.snapshot().match).toBeNull()
    offset += 45_000
    await vi.waitFor(() => expect(ana.snapshot().match?.kind).toBe('ranked'), { timeout: 2000 })
    offset += 300_000
    await ana.send({ type: 'sync' })
    expect(ana.snapshot().match?.clocks.w).toBe(0)
    expect(ana.snapshot().match?.result?.score).toBe('b')
    expect(store.rate).toHaveBeenCalledTimes(1)
  })
})
