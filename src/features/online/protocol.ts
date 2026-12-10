import type { Color, Square } from 'chess.js'
import type { Promotion } from '../chess/game'

export const initialRating = 1200

export type PlayerSummary = { name: string; rating: number; played: number }
export type MatchKind = 'friendly' | 'ranked'
export type MatchScore = Color | 'draw'
export type RatingUpdate = Record<Color, { rating: number; change: number }>

export type MatchSnapshot = {
  id: string
  revision: number
  kind: MatchKind
  color: Color
  players: Record<Color, PlayerSummary>
  opponentOnline: boolean
  pgn: string
  clocks: Record<Color, number>
  turn: Color
  result: { score: MatchScore; pending: boolean; rating?: RatingUpdate } | null
}

export type OnlineSnapshot = {
  profile: PlayerSummary
  room: string | null
  searching: boolean
  match: MatchSnapshot | null
}

export type OnlineCommand =
  | { type: 'create' | 'queue' | 'cancel' | 'sync' }
  | { type: 'join'; code: string }
  | { type: 'resign' | 'leave'; matchId: string }
  | { type: 'move'; matchId: string; revision: number; from: Square; to: Square; promotion?: Promotion }

export type OnlineReply = { ok: true } | { ok: false; message: string }

export interface OnlineClientEvents {
  command: (command: OnlineCommand, reply: (result: OnlineReply) => void) => void
}

export interface OnlineServerEvents {
  snapshot: (snapshot: OnlineSnapshot) => void
}

export function roomCode(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const code = value.trim().toUpperCase()
  return /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/.test(code) ? code : null
}
