import { useEffect, useState } from 'react'
import type { Chess, Square } from 'chess.js'
import { Crown } from 'lucide-react'
import { searchPosition, type EngineMove } from '../computer/stockfish'
import { explainMove, positionAdvice } from './advice'
import { pieceNames } from '../chess/game'

export function CoachPanel({ game, enabled, canHelp, onToggle, onHighlight }: { game: Chess; enabled: boolean; canHelp: boolean; onToggle: () => void; onHighlight: (squares: Square[]) => void }) {
  const [level, setLevel] = useState(0)
  const [request, setRequest] = useState(0)
  const [move, setMove] = useState<EngineMove | null>(null)
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(false)
  useEffect(() => { setLevel(0); setMove(null); setMessage(''); setRequest(0); onHighlight([]) }, [game, enabled, onHighlight])
  useEffect(() => {
    if (!request || !enabled || !canHelp) return
    setLoading(true); setMessage('')
    const cancel = searchPosition({ game, difficulty: 'expert', analysis: true, onThinking: () => {}, onMove: result => { setMove(result); setLoading(false) }, onError: () => { setMessage('No pudimos calcular la pista. Puedes reintentar.'); setLoading(false) } })
    return () => { cancel(); setLoading(false) }
  }, [request, game, enabled, canHelp])
  useEffect(() => { onHighlight(enabled && canHelp && move && level >= 2 ? level >= 3 ? [move.from, move.to] : [move.from] : []) }, [move, level, enabled, canHelp, onHighlight])
  return <section className="coach-panel">
    <div className="coach-heading"><h3><Crown size={20}/> Consejero Real</h3><button className="text-button" aria-pressed={enabled} onClick={onToggle}>{enabled ? 'Desactivar ayudas' : 'Activar ayudas'}</button></div>
    {enabled && <><p>{canHelp ? positionAdvice(game) : 'Observa la posición. Las pistas estarán disponibles cuando te toque jugar.'}</p>{canHelp && <>
      <p className="coach-step">{level === 0 ? 'Piensa primero. Pide solo la ayuda que necesites.' : level === 1 ? 'Pista 1 · Revisa tus opciones: ¿puedes dar jaque, capturar o mejorar una pieza?' : move ? level === 2 ? `Pista 2 · Fíjate en el ${pieceNames[game.get(move.from)!.type]} de ${move.from}. ¿Adónde podría ir?` : `Pista 3 · Prueba ${move.from} → ${move.to}${move.promotion ? `, promocionando a ${pieceNames[move.promotion]}` : ''}. ${explainMove(game, move)}` : 'Buscando una pista para esta posición…'}</p>
      {message && <p role="alert">{message}</p>}
      <button className="secondary-button" disabled={loading || level >= 3 && !!move} onClick={() => { if (message) { setRequest(value => value + 1); return } const next = Math.min(3, level + 1); setLevel(next); if (next === 2) setRequest(value => value + 1) }}>{loading ? 'Pensando…' : message ? 'Reintentar pista' : level === 0 ? 'Dame una pista' : level === 1 ? 'Qué pieza revisar' : level === 2 ? 'Mostrar una jugada' : 'Ahora inténtalo tú'}</button>
      <small>Las ayudas son opcionales. No se juega ningún movimiento por ti.</small>
    </>}</>}
  </section>
}
