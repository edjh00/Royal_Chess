import { useEffect, useRef, useState, type CSSProperties } from 'react'
import type { Square } from 'chess.js'
import { Cpu, Download, Flag, Infinity as InfinityIcon, RotateCcw, RefreshCw, Users } from 'lucide-react'
import { Board } from './Board'
import { gameStatus, pieceNames, type Promotion } from './game'
import type { useChessGame } from './useChessGame'
import { Modal } from '../../components/Modal'
import { Piece } from '../../components/Piece'
import { useComputerOpponent } from '../computer/useComputerOpponent'
import { difficulties } from '../computer/difficulty'
import { ComputerSetup } from '../computer/ComputerSetup'
import { readStorage, writeStorage } from '../../lib/storage'
import { getGameResult } from './result'
import { GameResultCelebration } from './GameResultCelebration'

export type Preferences = { hints: boolean; coordinates: boolean; autoFlip: boolean }
type Props = { session: ReturnType<typeof useChessGame>; preferences: Preferences }

export function GamePage({ session, preferences }: Props) {
  const { game, pgn, move, undo, reset, warning, options, mode, canUndo, resign, isFinished } = session
  const computer = mode === 'computer'
  const [selected, setSelected] = useState<Square | null>(null)
  const [flipped, setFlipped] = useState(computer && options.humanColor === 'b')
  const [promotion, setPromotion] = useState<{ from: Square; to: Square } | null>(null)
  const [confirmReset, setConfirmReset] = useState(false)
  const [confirmResign, setConfirmResign] = useState(false)
  const [celebrationVersion, setCelebrationVersion] = useState(0)
  const [boardSize, setBoardSize] = useState(() => {
    const saved = Number(readStorage('royal-chess.board-size.v1'))
    return Number.isFinite(saved) && saved >= 240 && saved <= 800 ? saved : 560
  })
  const [notice, setNotice] = useState('')
  const engine = useComputerOpponent(session, confirmReset || confirmResign)
  const history = game.history({ verbose: true })
  const movesList = useRef<HTMLDivElement>(null)
  useEffect(() => { if (movesList.current) movesList.current.scrollTop = movesList.current.scrollHeight }, [pgn])
  const autoFlip = preferences.autoFlip && !computer
  const orientation = autoFlip ? game.turn() === 'b' : flipped
  const status = engine.isComputerTurn ? (engine.status === 'error' ? 'Stockfish necesita reintentar' : engine.status === 'loading' ? 'Preparando a tu rival…' : 'Stockfish está pensando…') : gameStatus(game)
  const result = getGameResult(game, computer ? options.humanColor : undefined)

  function selectSquare(square: Square) {
    if (isFinished || engine.isComputerTurn) return
    if (selected === square) { setSelected(null); return }
    if (selected) {
      const options = game.moves({ square: selected, verbose: true }).filter(candidate => candidate.to === square)
      if (options.some(candidate => candidate.promotion)) { setPromotion({ from: selected, to: square }); return }
      if (options.length && move(selected, square)) { setSelected(null); setNotice(''); return }
    }
    if (game.get(square)?.color === game.turn()) { setSelected(square); setNotice('') }
    else { setSelected(null); setNotice('Selecciona una pieza de tu color y después una casilla válida.') }
  }

  function exportPgn() {
    const blob = new Blob([pgn], { type: 'application/x-chess-pgn;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'royal-chess.pgn'
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  function player(color: 'w' | 'b') {
    return <div className={`player-bar ${game.turn() === color && !isFinished ? 'active-player' : ''}`}>
      <div className={`player-avatar avatar-${color}`}><Piece type="k" color={color}/></div>
      <div><strong>{computer ? (color === options.humanColor ? 'Tú' : `Stockfish · ${difficulties[options.difficulty].label}`) : color === 'w' ? 'Blancas' : 'Negras'}</strong><span>{computer ? (color === 'w' ? 'Blancas' : 'Negras') : `Jugador ${color === 'w' ? '1' : '2'}`} <span className="captured-pieces">{history.filter(m => m.color === color && m.captured).map((m, i) => <Piece key={i} type={m.captured!} color={color === 'w' ? 'b' : 'w'}/>)}</span></span></div>
      <span className="player-clock"><InfinityIcon size={23}/><span>Sin reloj</span></span>
    </div>
  }

  return <section className="game-page page-enter">
    <div className="page-heading"><div><p className="eyebrow">EL TABLERO ES TUYO</p><h1>{computer ? 'Contra la máquina' : 'Partida local'}<span>.</span></h1></div><span className="pill">{computer ? <><Cpu size={15}/>Stockfish · {difficulties[options.difficulty].label}</> : <><Users size={15}/> 2 jugadores · Un dispositivo</>}</span></div>
    {warning && <p className="notice" role="status">{warning}</p>}
    {engine.isComputerTurn && engine.status === 'error' && <div className="notice engine-error" role="alert"><p>{engine.message}</p><button className="secondary-button" onClick={engine.retry}>Reintentar motor</button></div>}
    <p className="mobile-turn">{status}</p>
    <div className="board-toolbar"><div className="board-size-control"><label htmlFor="board-size">Tamaño del tablero</label><div><input id="board-size" type="range" min="240" max="800" step="40" value={boardSize} aria-valuetext={`${boardSize} píxeles como máximo`} onChange={event => { const size = Number(event.target.value); setBoardSize(size); writeStorage('royal-chess.board-size.v1', String(size)) }}/><output htmlFor="board-size">{boardSize} px máx.</output></div><small>Se adapta al espacio disponible.</small></div><button className="secondary-button resign-button" disabled={isFinished} onClick={() => setConfirmResign(true)}><Flag size={17}/> Rendirse</button></div>
    <div className="game-layout adjustable-board" style={{ '--board-size': `${boardSize}px` } as CSSProperties}>
      <div className="board-column">
        {player(orientation ? 'w' : 'b')}
        <Board game={game} flipped={orientation} selected={selected} onSquare={selectSquare} hints={preferences.hints} coordinates={preferences.coordinates}/>
        {player(orientation ? 'b' : 'w')}
        <p className="board-help">Selecciona una pieza y después su destino. También puedes usar las flechas y Enter.</p>
      </div>
      <aside className="game-panel">
        <div className="game-status"><span className="eyebrow">{isFinished ? 'PARTIDA FINALIZADA' : 'EN EL TABLERO'}</span><h2 role="status" aria-live="polite">{status}</h2><p>{isFinished ? 'Cada partida deja una lección. ¿Una más?' : 'Tómate tu tiempo. Encuentra tu siguiente movimiento.'}</p></div>
        <div className="moves-heading"><h3>Movimientos</h3><span>Notación algebraica</span></div>
        <div className="move-list" ref={movesList} aria-label="Historial de movimientos">
          {history.length === 0 ? <div className="moves-empty"><Flag size={28}/><p>Una historia por escribir.</p><span>Las blancas hacen el primer movimiento.</span></div> : <table><thead><tr><th scope="col">N.º</th><th scope="col">Blancas</th><th scope="col">Negras</th></tr></thead><tbody>{history.filter((_, i) => i % 2 === 0).map((m, i) => <tr key={i}><th scope="row">{i + 1}.</th><td>{m.san}</td><td>{history[i * 2 + 1]?.san ?? '—'}</td></tr>)}</tbody></table>}
        </div>
        <div className="game-tools">
          {result && <button className="secondary-button result-replay" onClick={() => setCelebrationVersion(version => version + 1)}>Ver resultado</button>}
          <button className="secondary-button" disabled={!canUndo} onClick={() => { undo(); setSelected(null); setNotice(computer ? 'Has vuelto a tu turno anterior.' : 'Último movimiento deshecho.') }}><RotateCcw size={17}/> Deshacer</button>
          <button className="secondary-button" disabled={autoFlip} title={autoFlip ? 'Desactiva el giro automático en Ajustes para girar manualmente.' : 'Cambiar orientación'} onClick={() => setFlipped(!flipped)}><RefreshCw size={17}/> Girar</button>
          <button className="secondary-button" disabled={!history.length && !isFinished} onClick={exportPgn}><Download size={17}/> Exportar PGN</button>
          <button className="secondary-button" onClick={() => setConfirmReset(true)}><Flag size={17}/> Nueva partida</button>
        </div>
        <p className="game-note" role="status">{notice || 'La partida se conserva en este navegador. Sin cuentas, solo ajedrez.'}</p>
      </aside>
    </div>
    {promotion && <Modal title="Elige tu promoción" onClose={() => setPromotion(null)}><p className="muted mb-6">Tu peón llegó al final del tablero. ¿En qué pieza se convertirá?</p><div className="promotion-options">{(['q', 'r', 'b', 'n'] as Promotion[]).map(type => <button key={type} className="promotion-choice" onClick={() => { move(promotion.from, promotion.to, type); setPromotion(null); setSelected(null) }}><Piece type={type} color={game.turn()}/><span>{pieceNames[type]}</span></button>)}</div></Modal>}
    {confirmResign && <Modal title="¿Quieres rendirte?" onClose={() => setConfirmResign(false)}><p className="muted mb-6">{computer ? 'Te rendirás y Stockfish ganará la partida.' : `Las ${game.turn() === 'w' ? 'blancas' : 'negras'} se rendirán y ganarán las ${game.turn() === 'w' ? 'negras' : 'blancas'}.`} El resultado quedará guardado. Puedes exportar la partida para revisarla después.</p><div className="flex gap-3 justify-end"><button className="secondary-button" onClick={() => setConfirmResign(false)}>Seguir jugando</button><button className="primary-button" onClick={() => { resign(); setSelected(null); setPromotion(null); setNotice(''); setConfirmResign(false) }}>Confirmar rendición</button></div></Modal>}
    {confirmReset && <Modal title={computer ? 'Un nuevo desafío' : '¿Comenzar una nueva partida?'} onClose={() => setConfirmReset(false)}>{computer ? <ComputerSetup initial={options} hasGame={history.length > 0 || isFinished} onStart={next => { reset(next); setSelected(null); setFlipped(next.humanColor === 'b'); setNotice(''); setConfirmReset(false) }}/> : <><p className="muted mb-6">Se reemplazará la partida actual. Puedes cancelarlo y exportar el PGN para conservarla.</p><div className="flex gap-3 justify-end"><button className="secondary-button" onClick={() => setConfirmReset(false)}>Cancelar</button><button className="primary-button" onClick={() => { reset(); setSelected(null); setFlipped(false); setNotice(''); setConfirmReset(false) }}>Comenzar</button></div></>}</Modal>}
    {result && <GameResultCelebration key={`${pgn}:${celebrationVersion}`} result={result} moves={history.length} blocked={confirmReset || confirmResign || !!promotion} onNewGame={() => setConfirmReset(true)}/>}
  </section>
}
