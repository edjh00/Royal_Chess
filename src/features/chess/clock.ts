import type { Color } from 'chess.js'

export const timeControls = {
  none: { label: 'Sin reloj', minutes: 0, increment: 0 },
  blitz: { label: '3 minutos', minutes: 3, increment: 0 },
  blitzIncrement: { label: '3 min + 2 s por jugada', minutes: 3, increment: 2 },
  rapidPlain: { label: '5 minutos', minutes: 5, increment: 0 },
  rapid: { label: '5 min + 3 s por jugada', minutes: 5, increment: 3 },
  relaxedPlain: { label: '10 minutos', minutes: 10, increment: 0 },
  relaxed: { label: '10 min + 5 s por jugada', minutes: 10, increment: 5 },
} as const
export type TimeControl = keyof typeof timeControls
export type Clock = { control: TimeControl; w: number; b: number; anchor: number | null; snapshots: { w: number; b: number }[] }
export function newClock(control: TimeControl = 'none'): Clock {
  return { control, w: timeControls[control].minutes * 60000, b: timeControls[control].minutes * 60000, anchor: null, snapshots: [] }
}
export function settleClock(clock: Clock, turn: Color, now: number): Clock {
  if (clock.control === 'none' || clock.anchor === null) return clock
  return { ...clock, [turn]: Math.max(0, clock[turn] - Math.max(0, now - clock.anchor)), anchor: now }
}
export function clockAfterMove(clock: Clock, turn: Color, now: number): Clock {
  const settled = settleClock(clock, turn, now)
  return { ...settled, [turn]: settled[turn] + timeControls[clock.control].increment * 1000, snapshots: [...clock.snapshots, { w: settled.w, b: settled.b }] }
}
export function formatClock(ms: number): string {
  const seconds = Math.ceil(Math.max(0, ms) / 1000)
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}
export function validClock(value: unknown): value is Clock {
  if (!value || typeof value !== 'object') return false
  const c = value as Clock
  const validTime = (n: unknown) => typeof n === 'number' && Number.isFinite(n) && n >= 0
  return Object.hasOwn(timeControls, c.control) && validTime(c.w) && validTime(c.b) && (c.anchor === null || validTime(c.anchor)) && Array.isArray(c.snapshots) && c.snapshots.every(s => s && validTime(s.w) && validTime(s.b))
}
