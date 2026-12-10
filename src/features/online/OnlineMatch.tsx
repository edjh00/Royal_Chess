import { useEffect, useMemo, useState } from 'react'
import type { Color, Square } from 'chess.js'
import { Flag } from 'lucide-react'
import { Modal } from '../../components/Modal'
import { Piece } from '../../components/Piece'
import { Board } from '../chess/Board'
import { formatClock } from '../chess/clock'
import { gameStatus, pieceNames, restoreGame, type Promotion } from '../chess/game'
import type { Preferences } from '../chess/GamePage'
import type { MatchSnapshot, OnlineCommand } from './protocol'

type Props = {
  match: MatchSnapshot
  receivedAt: number
  ready: boolean
  preferences: Preferences
  onCommand: (command: OnlineCommand) => Promise<void>
}

const promotions: Promotion[] = ['q', 'r', 'b', 'n']

export function OnlineMatch({ match, receivedAt, ready, preferences, onCommand }: Props) {
  const { id, revision, pgn, color, turn, result } = match
  const opponent = color === 'w' ? 'b' : 'w'
  const game = useMemo(() => restoreGame(pgn), [pgn])
  const [selection, setSelection] = useState<{ square: Square; revision: number } | null>(null)
  const selected = selection?.revision === revision && turn === color && !result ? selection.square : null
  const [promotion, setPromotion] = useState<{ from: Square; to: Square; revision: number } | null>(null)
  const [resigning, setResigning] = useState(false)
  const [now, setNow] = useState(receivedAt)
  const remaining = Math.max(0, match.clocks[turn] - (result ? 0 : Math.max(0, now - receivedAt)))
  const canMove = ready && !result && turn === color && remaining > 0
  const rating = result?.rating?.[color]
  const history = game.history()

  useEffect(() => {
    if (result) return
    const timer = window.setInterval(() => setNow(performance.now()), 200)
    return () => window.clearInterval(timer)
  }, [result])

  function move(from: Square, to: Square) {
    if (!canMove) return
    const candidate = game.moves({ square: from, verbose: true }).find(move => move.to === to)
    if (!candidate) return
    setSelection(null)
    if (candidate.promotion) {
      setPromotion({ from, to, revision })
    } else {
      void onCommand({ type: 'move', matchId: id, revision, from, to })
    }
  }

  function select(square: Square) {
    if (!canMove) return
    if (square === selected) setSelection(null)
    else if (game.get(square)?.color === color) setSelection({ square, revision })
    else if (selected) move(selected, square)
  }

  function player(side: Color) {
    const profile = match.players[side]
    const time = side === turn ? remaining : match.clocks[side]
    return <div className={'player-bar' + (side === turn && !result ? ' active-player' : '')}>
      <div className="player-avatar"><Piece type="k" color={side}/></div>
      <div><strong>{profile.name}{side === color ? ' (tú)' : ''}</strong><span className="muted">{side === 'w' ? 'Blancas' : 'Negras'} · {profile.rating} Elo</span></div>
      <div className={'player-clock' + (time <= 30_000 ? ' clock-low' : '')}><strong>{formatClock(time)}</strong></div>
    </div>
  }

  return <div className="game-layout online-match">
    <div>
      {player(opponent)}
      <Board game={game} flipped={color === 'b'} selected={selected} disabled={!canMove} onSquare={select} onMove={move} hints={preferences.hints} coordinates={preferences.coordinates}/>
      {player(color)}
    </div>
    <section className="game-panel online-card" aria-label="Estado de la partida">
      <p className="eyebrow">{match.kind === 'ranked' ? 'CLASIFICATORIA' : 'AMISTOSA'}</p>
      <div role="status">
        <h2>{result ? result.score === 'draw' ? 'Tablas' : result.score === color ? 'Victoria' : 'Derrota' : turn === color ? 'Tu turno' : 'Turno del rival'}</h2>
        <p className="muted">{gameStatus(game)}</p>
        {!match.opponentOnline && !result && <p className="muted">Tu rival se desconectó. El reloj sigue corriendo.</p>}
        {result?.pending && <p className="muted">Registrando el resultado y el Elo…</p>}
        {rating && <p><strong>{rating.change > 0 ? '+' : ''}{rating.change} Elo</strong> · {rating.rating} Elo total</p>}
      </div>
      {!result && <button className="secondary-button" disabled={!ready} onClick={() => setResigning(true)}><Flag size={17}/> Rendirse</button>}
      {result && <button className="primary-button" disabled={result.pending || !ready} onClick={() => void onCommand({ type: 'leave', matchId: id })}>Volver al vestíbulo</button>}
      {history.length > 0 && <div className="online-moves"><h3>Movimientos</h3><ol>
        {history.filter((_move, index) => index % 2 === 0).map((white, index) => <li key={index}><span>{white}</span> <span>{history[index * 2 + 1]}</span></li>)}
      </ol></div>}
    </section>
    {promotion?.revision === revision && !result && <Modal title="Promocionar peón" onClose={() => setPromotion(null)}>
      <div className="promotion-options">{promotions.map(type => <button key={type} className="promotion-choice" disabled={!canMove} onClick={() => {
        setPromotion(null)
        void onCommand({ type: 'move', matchId: id, revision, from: promotion.from, to: promotion.to, promotion: type })
      }}><Piece type={type} color={color}/><span>{pieceNames[type]}</span></button>)}</div>
    </Modal>}
    {resigning && !result && !promotion && <Modal title="¿Rendirse?" onClose={() => setResigning(false)}>
      <p className="muted">Tu rival ganará la partida.</p>
      <div className="setup-actions">
        <button className="secondary-button" onClick={() => setResigning(false)}>Seguir jugando</button>
        <button className="primary-button" disabled={!ready} onClick={() => { setResigning(false); void onCommand({ type: 'resign', matchId: id }) }}>Confirmar rendición</button>
      </div>
    </Modal>}
  </div>
}
