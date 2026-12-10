import { randomInt, randomUUID } from 'node:crypto'
import { createServer } from 'node:http'
import { Chess, type Color, type Square } from 'chess.js'
import { Server, type Socket } from 'socket.io'
import { clockAfterMove, newClock, settleClock, type Clock } from '../src/features/chess/clock.ts'
import { resignGame, restoreGame, timeoutGame } from '../src/features/chess/game.ts'
import { roomCode, type MatchKind, type MatchScore, type MatchSnapshot, type OnlineClientEvents, type OnlineReply, type OnlineServerEvents, type OnlineSnapshot, type PlayerSummary } from '../src/features/online/protocol.ts'
import type { Identity, OnlineStore } from './store.ts'

type SocketData = { identity: Identity }
type PlayerSocket = Socket<OnlineClientEvents, OnlineServerEvents, Record<string, never>, SocketData>
type Player = {
  id: string
  profile: PlayerSummary
  sockets: Set<PlayerSocket>
  room: string | null
  queuedAt: number | null
  match: Match | null
  disconnectedAt: number | null
}
type Match = {
  id: string
  kind: MatchKind
  players: Record<Color, Player>
  game: Chess
  clock: Clock
  revision: number
  result: MatchSnapshot['result']
  timer?: ReturnType<typeof setTimeout>
}
const colors = ['w', 'b'] as const
const otherColor = (color: Color): Color => color === 'w' ? 'b' : 'w'
const ok = { ok: true } as const
const fail = (message: string): OnlineReply => ({ ok: false, message })
const validSquare = (square: unknown): square is Square => typeof square === 'string' && /^[a-h][1-8]$/.test(square)
const inviteAlphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const expiration = 15 * 60_000

export function createOnlineServer(store: OnlineStore, origins: string[]) {
  const players = new Map<string, Player>()
  const rooms = new Map<string, { player: Player; expires: number }>()
  const matches = new Map<string, Match>()
  let closing = false

  const http = createServer(async (request, response) => {
    const origin = request.headers.origin
    const send = (status: number, body: unknown) => {
      response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', Vary: 'Origin' })
      response.end(JSON.stringify(body))
    }
    if (origin && !origins.includes(origin)) return send(403, { error: 'Origen no permitido.' })
    if (origin) response.setHeader('Access-Control-Allow-Origin', origin)
    if (request.method !== 'GET') return send(405, { error: 'Método no permitido.' })
    if (request.url === '/health') return send(200, { ok: true })
    if (request.url !== '/leaderboard') return send(404, { error: 'Ruta no disponible.' })
    try {
      send(200, { players: await store.leaderboard() })
    } catch {
      send(503, { error: 'Clasificación no disponible.' })
    }
  })
  const io = new Server<OnlineClientEvents, OnlineServerEvents, Record<string, never>, SocketData>(http, {
    cors: { origin: origins },
    allowRequest: (request, callback) => callback(null, !request.headers.origin || origins.includes(request.headers.origin)),
    maxHttpBufferSize: 8192,
  })

  function publish(player: Player) {
    const match = player.match
    const snapshot: OnlineSnapshot = { profile: player.profile, room: player.room, searching: player.queuedAt !== null, match: null }
    if (match) {
      const color = match.players.w === player ? 'w' : 'b'
      const turn = match.game.turn()
      const clock = settleClock(match.clock, turn, performance.now())
      snapshot.match = {
        id: match.id, revision: match.revision, kind: match.kind, color, turn,
        players: { w: match.players.w.profile, b: match.players.b.profile },
        opponentOnline: match.players[otherColor(color)].sockets.size > 0,
        clocks: { w: clock.w, b: clock.b },
        pgn: match.game.pgn(), result: match.result,
      }
    }
    for (const socket of player.sockets) socket.emit('snapshot', snapshot)
  }

  function publishMatch(match: Match) {
    for (const color of colors) publish(match.players[color])
  }

  function clearLobby(player: Player) {
    if (player.room) rooms.delete(player.room)
    player.room = null
    player.queuedAt = null
  }

  async function saveRating(match: Match, score: MatchScore, attempt = 0) {
    try {
      const rating = await store.rate({
        id: match.id, white: match.players.w.id, black: match.players.b.id, score, pgn: match.game.pgn(),
      })
      if (closing) return
      for (const color of colors) {
        const player = match.players[color]
        player.profile = { ...player.profile, rating: rating[color].rating, played: player.profile.played + 1 }
      }
      match.result = { score, pending: false, rating }
      publishMatch(match)
    } catch {
      if (closing) return
      if (attempt === 0) console.error('No se pudo registrar el resultado online', match.id)
      match.timer = setTimeout(() => void saveRating(match, score, attempt + 1), Math.min(1000 * 2 ** attempt, 30_000))
    }
  }

  function finish(match: Match, score: MatchScore) {
    if (match.result) return
    clearTimeout(match.timer)
    match.clock.anchor = null
    match.game.setHeader('Result', score === 'draw' ? '1/2-1/2' : score === 'w' ? '1-0' : '0-1')
    match.result = { score, pending: match.kind === 'ranked' }
    ++match.revision
    publishMatch(match)
    if (match.kind === 'ranked') void saveRating(match, score)
  }

  function expireTurn(match: Match, now: number) {
    if (match.result) return false
    const turn = match.game.turn()
    const clock = settleClock(match.clock, turn, now)
    if (clock[turn] > 0) return false
    match.clock = clock
    match.game = restoreGame(timeoutGame(match.game.pgn(), turn))
    finish(match, match.game.getHeaders().Result === '1/2-1/2' ? 'draw' : otherColor(turn))
    return true
  }

  function scheduleClock(match: Match) {
    clearTimeout(match.timer)
    const now = performance.now()
    const turn = match.game.turn()
    const clock = settleClock(match.clock, turn, now)
    match.timer = setTimeout(() => {
      if (!expireTurn(match, performance.now()) && !match.result) scheduleClock(match)
    }, Math.ceil(clock[turn]))
  }

  function start(a: Player, b: Player, kind: MatchKind) {
    clearLobby(a)
    clearLobby(b)
    const [w, black] = randomInt(2) === 0 ? [a, b] : [b, a]
    const match: Match = {
      id: randomUUID(), kind, players: { w, b: black }, game: new Chess(),
      clock: { ...newClock('rapid'), anchor: performance.now() }, revision: 0, result: null,
    }
    a.match = b.match = match
    matches.set(match.id, match)
    scheduleClock(match)
    publishMatch(match)
  }

  function matchQueue(now = performance.now()) {
    const queued = [...players.values()].filter(player => player.queuedAt !== null && player.sockets.size > 0)
      .sort((a, b) => a.queuedAt! - b.queuedAt!)
    for (const oldest of queued) {
      if (oldest.queuedAt === null) continue
      const wait = now - oldest.queuedAt
      const gap = wait >= 90_000 ? Infinity : 100 + 100 * Math.floor(wait / 15_000)
      const difference = (player: Player) => Math.abs(oldest.profile.rating - player.profile.rating)
      const rival = queued.filter(player => player !== oldest && player.queuedAt !== null && difference(player) <= gap)
        .sort((a, b) => difference(a) - difference(b))[0]
      if (rival) start(oldest, rival, 'ranked')
    }
  }

  function release(player: Player, match: Match) {
    if (player.match === match) player.match = null
    if (colors.every(color => match.players[color].match !== match)) matches.delete(match.id)
  }

  function run(player: Player, value: unknown): OnlineReply {
    if (!value || typeof value !== 'object') return fail('Acción inválida.')
    const command = value as Record<string, unknown>
    if (command.type === 'sync') {
      if (player.match) expireTurn(player.match, performance.now())
      publish(player)
      return ok
    }
    if (command.type === 'move' || command.type === 'resign' || command.type === 'leave') {
      const match = player.match
      if (!match || command.matchId !== match.id) return fail('Esta partida ya no está activa en tu sesión.')
      const now = performance.now()
      expireTurn(match, now)
      if (command.type === 'leave') {
        if (!match.result || match.result.pending) return fail('Espera hasta que se registre el resultado.')
        release(player, match)
        publish(player)
        return ok
      }
      if (match.result) return fail('La partida ya terminó.')
      const color = match.players.w === player ? 'w' : 'b'
      if (command.type === 'resign') {
        match.clock = settleClock(match.clock, match.game.turn(), now)
        match.game = restoreGame(resignGame(match.game.pgn(), color))
        finish(match, otherColor(color))
        return ok
      }
      if (command.revision !== match.revision || match.game.turn() !== color) return fail('La posición cambió o es el turno de tu rival.')
      if (!validSquare(command.from) || !validSquare(command.to)) return fail('Casilla inválida.')
      const move = match.game.moves({ square: command.from, verbose: true })
        .find(move => move.to === command.to && move.promotion === command.promotion)
      if (!move) return fail('Ese movimiento no es legal.')
      match.game.move(move)
      match.clock = clockAfterMove(match.clock, color, now)
      if (match.game.isGameOver()) finish(match, match.game.isCheckmate() ? color : 'draw')
      else {
        ++match.revision
        scheduleClock(match)
        publishMatch(match)
      }
      return ok
    }

    if (player.match) return fail('Vuelve al vestíbulo para iniciar otra partida.')
    if (command.type === 'join') {
      const code = roomCode(command.code)
      const room = code && rooms.get(code)
      if (!room || room.expires <= performance.now() || room.player.sockets.size === 0) return fail('La sala no está disponible. Verifica el código o pide una nueva invitación.')
      if (room.player === player) return fail('Comparte el código con otro jugador para iniciar la partida.')
      start(room.player, player, 'friendly')
      return ok
    }
    if (command.type === 'create') {
      if (!player.room) {
        clearLobby(player)
        let code: string
        do {
          code = Array.from({ length: 6 }, () => inviteAlphabet[randomInt(inviteAlphabet.length)]).join('')
        } while (rooms.has(code))
        player.room = code
        rooms.set(code, { player, expires: performance.now() + expiration })
      }
    } else if (command.type === 'queue') {
      if (player.queuedAt === null) {
        clearLobby(player)
        player.queuedAt = performance.now()
        matchQueue()
      }
    } else if (command.type === 'cancel') clearLobby(player)
    else return fail('Acción desconocida.')
    publish(player)
    return ok
  }

  io.use(async (socket, next) => {
    const { token } = socket.handshake.auth
    try {
      const identity = typeof token === 'string' && token.length <= 8192 ? await store.authenticate(token) : null
      if (!identity) return next(new Error('Inicia sesión con un correo confirmado.'))
      socket.data.identity = identity
      next()
    } catch {
      next(new Error('El acceso online no está disponible por ahora.'))
    }
  })

  io.on('connection', socket => {
    const { id, ...profile } = socket.data.identity
    const player: Player = players.get(id) ?? { id, profile, sockets: new Set(), room: null, queuedAt: null, match: null, disconnectedAt: null }
    players.set(id, player)
    player.sockets.add(socket)
    player.disconnectedAt = null
    socket.on('command', (command, reply) => {
      if (typeof reply !== 'function') return
      reply(run(player, command))
    })
    socket.on('disconnect', () => {
      player.sockets.delete(socket)
      if (player.sockets.size > 0) return
      player.disconnectedAt = performance.now()
      player.queuedAt = null
      if (player.match && !player.match.result) publishMatch(player.match)
    })
    if (player.match) {
      expireTurn(player.match, performance.now())
      if (!player.match.result) publishMatch(player.match)
      else publish(player)
    } else publish(player)
  })

  const maintenance = setInterval(() => {
    const now = performance.now()
    matchQueue(now)
    for (const { player, expires } of rooms.values()) {
      if (expires > now) continue
      clearLobby(player)
      publish(player)
    }
    for (const player of players.values()) {
      if (player.disconnectedAt === null || now - player.disconnectedAt < expiration) continue
      if (player.match && (!player.match.result || player.match.result.pending)) continue
      if (player.match) release(player, player.match)
      clearLobby(player)
      players.delete(player.id)
    }
  }, 1000)

  return {
    http,
    async close() {
      closing = true
      clearInterval(maintenance)
      for (const match of matches.values()) clearTimeout(match.timer)
      await io.close()
    },
  }
}
