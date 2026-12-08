import { useEffect, useRef, useState, type CSSProperties } from 'react'
import type { Square } from 'chess.js'
import { ChevronDown, Download, Flag, Infinity as InfinityIcon, RotateCcw, RefreshCw, Settings2 } from 'lucide-react'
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
import { formatClock, type TimeControl } from './clock'
import { TimeControlSelect } from './TimeControlSelect'
import { CoachPanel } from '../learn/CoachPanel'
import { playSound, unlockAudio } from '../../lib/sound'
import type { SavedGame } from './archive'
import { moveWarning } from '../learn/advice'
import type { EngineMove } from '../computer/stockfish'

export type Preferences = { hints: boolean; coordinates: boolean; autoFlip: boolean; sound: boolean; volume: number }
type Props = { session: ReturnType<typeof useChessGame>; preferences: Preferences; onReview: (saved: SavedGame) => void }

export function GamePage({ session, preferences, onReview }: Props) {
  const { game, pgn, move, undo, reset, warning, options, mode, canUndo, resign, isFinished } = session
  const [nextControl, setNextControl] = useState<TimeControl>(session.clock.control)
  const [coach, setCoach] = useState(() => {
    const saved = readStorage('royal-chess.coach.v1')
    return saved === null ? session.guided : saved === 'true'
  })
  const [highlighted, setHighlighted] = useState<Square[]>([])
  const computer = mode === 'computer'
  const [selected, setSelected] = useState<Square | null>(null)
  const [flipped, setFlipped] = useState(computer && options.humanColor === 'b')
  const [promotion, setPromotion] = useState<{ from: Square; to: Square } | null>(null)
  const [confirmReset, setConfirmReset] = useState(false)
  const [confirmResign, setConfirmResign] = useState(false)
  const [caution, setCaution] = useState<{ move: EngineMove; message: string } | null>(null)
  const [celebrationVersion, setCelebrationVersion] = useState(0)
  const [boardSize, setBoardSize] = useState(() => {
    const saved = Number(readStorage('royal-chess.board-size.v1'))
    return Number.isFinite(saved) && saved >= 240 && saved <= 800 ? saved : 560
  })
  const [notice, setNotice] = useState('')
  const engine = useComputerOpponent(session, confirmReset || confirmResign || !!caution)
  const clockPaused = confirmReset || confirmResign || !!caution || !!promotion || (engine.isComputerTurn && engine.status === 'error')
  useEffect(() => { session.setActive(!clockPaused); return () => session.setActive(false) }, [session.setActive, clockPaused])
  const lastSound = useRef({ id: session.id, length: game.history().length, finished: isFinished })
  useEffect(() => {
    const previous = lastSound.current
    const history = game.history({ verbose: true })
    if (preferences.sound && previous.id === session.id) {
      if (isFinished && !previous.finished) playSound('end', preferences.volume)
      else if (history.length > previous.length) playSound(game.isCheck() ? 'check' : history.at(-1)?.captured ? 'capture' : 'move', preferences.volume)
    }
    lastSound.current = { id: session.id, length: history.length, finished: isFinished }
  }, [game, session.id, isFinished, preferences.sound, preferences.volume])
  const history = game.history({ verbose: true })
  const movesList = useRef<HTMLDivElement>(null)
  useEffect(() => { if (movesList.current) movesList.current.scrollTop = movesList.current.scrollHeight }, [pgn])
  const autoFlip = preferences.autoFlip && !computer
  const orientation = autoFlip ? game.turn() === 'b' : flipped
  const status = engine.isComputerTurn
    ? (engine.status === 'error' ? 'Stockfish necesita reintentar' : engine.status === 'loading' ? 'Preparando a tu rival…' : 'Stockfish está pensando…')
    : computer && !isFinished
      ? (game.isCheck() ? 'Jaque · Tu turno' : 'Tu turno')
      : gameStatus(game)
  const result = getGameResult(game, computer ? options.humanColor : undefined)

  function attemptMove(from: Square, to: Square) {
    if (isFinished || engine.isComputerTurn) return
    const candidates = game.moves({ square: from, verbose: true }).filter(candidate => candidate.to === to)
    if (candidates.some(candidate => candidate.promotion)) { setPromotion({ from, to }); return }
    if (candidates.length && coach) {
      const message = moveWarning(game, { from, to })
      if (message) { setCaution({ move: { from, to }, message }); return }
    }
    if (candidates.length && move(from, to)) { setSelected(null); setNotice('') }
    else setNotice('Ese destino no es legal. Revisa las casillas disponibles.')
  }

  function selectSquare(square: Square) {
    if (isFinished || engine.isComputerTurn) return
    if (selected === square) { setSelected(null); return }
    if (selected) {
      const options = game.moves({ square: selected, verbose: true }).filter(candidate => candidate.to === square)
      if (options.some(candidate => candidate.promotion)) { setPromotion({ from: selected, to: square }); return }
      if (options.length) { attemptMove(selected, square); return }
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
      <div className="player-label">
        <strong>{computer ? (color === options.humanColor ? 'Tú' : 'Stockfish') : color === 'w' ? 'Blancas' : 'Negras'}</strong>
        <span>{computer && (color === 'w' ? 'Blancas' : 'Negras')} <span className="captured-pieces">{history.filter(m => m.color === color && m.captured).map((m, i) => <Piece key={i} type={m.captured!} color={color === 'w' ? 'b' : 'w'}/>)}</span></span>
      </div>
      <span className={`player-clock ${session.clock.control !== 'none' && session.clock[color] < 30000 ? 'clock-low' : ''}`}>
        <span className="sr-only">Reloj de {color === 'w' ? 'blancas' : 'negras'}: </span>
        {session.clock.control === 'none' ? <><InfinityIcon size={20} aria-hidden="true"/><span>Sin reloj</span></> : <strong>{formatClock(session.clock[color])}</strong>}
      </span>
    </div>
  }

  return <section className="game-page page-enter" style={{ '--board-size': `${boardSize}px` } as CSSProperties} onPointerDown={unlockAudio} onKeyDown={unlockAudio}>
    <header className="match-heading">
      <h1>{computer ? 'Contra la máquina' : 'Partida local'}</h1>
      {computer && <span className="match-level">Stockfish · {difficulties[options.difficulty].label}</span>}
    </header>
    {warning && <p className="notice" role="status">{warning}</p>}
    {engine.isComputerTurn && engine.status === 'error' && <div className="notice engine-error" role="alert"><p>{engine.message}</p><button className="secondary-button" onClick={engine.retry}>Reintentar motor</button></div>}
    <div className="game-layout adjustable-board">
      <div className="board-column">
        <p className={`match-status ${game.isCheck() && !isFinished ? 'match-check' : ''}`} role="status">{status}</p>
        {player(orientation ? 'w' : 'b')}
        <Board game={game} flipped={orientation} selected={selected} onSquare={selectSquare} onMove={attemptMove} disabled={isFinished || engine.isComputerTurn || !!promotion} highlighted={highlighted} hints={preferences.hints} coordinates={preferences.coordinates}/>
        {player(orientation ? 'b' : 'w')}
        <div className="game-quick-actions">
          <button className="secondary-button" disabled={!canUndo} onClick={() => { undo(); setSelected(null); setNotice(computer ? 'Has vuelto a tu turno anterior.' : 'Último movimiento deshecho.') }}><RotateCcw size={17} aria-hidden="true"/> Deshacer</button>
          <CoachPanel key={pgn} game={game} enabled={coach} canHelp={!isFinished && !engine.isComputerTurn} onHighlight={setHighlighted} onToggle={() => { setCoach(!coach); writeStorage('royal-chess.coach.v1', String(!coach)) }}/>
        </div>
        {notice && <p className="board-notice" role="status">{notice}</p>}
        <details className="game-options">
          <summary><Settings2 size={17} aria-hidden="true"/> Opciones <ChevronDown className="options-chevron" size={16} aria-hidden="true"/></summary>
          <div className="game-options-content">
            <div className="board-size-control">
              <label htmlFor="board-size">Tamaño del tablero</label>
              <div><input id="board-size" type="range" min="240" max="800" step="40" value={boardSize} aria-valuetext={`${boardSize} píxeles como máximo`} onChange={event => { const size = Number(event.target.value); setBoardSize(size); writeStorage('royal-chess.board-size.v1', String(size)) }}/><output htmlFor="board-size">{boardSize} px máx.</output></div>
            </div>
            <div className="game-tools">
              <button className="secondary-button" disabled={autoFlip} title={autoFlip ? 'Desactiva el giro automático en Ajustes para girar manualmente.' : 'Cambiar orientación'} onClick={() => setFlipped(!flipped)}><RefreshCw size={17} aria-hidden="true"/> Girar</button>
              <button className="secondary-button" disabled={!history.length && !isFinished} onClick={exportPgn}><Download size={17} aria-hidden="true"/> Exportar PGN</button>
              <button className="secondary-button" onClick={() => setConfirmReset(true)}><Flag size={17} aria-hidden="true"/> Nueva partida</button>
              <button className="secondary-button resign-button" disabled={isFinished} onClick={() => setConfirmResign(true)}><Flag size={17} aria-hidden="true"/> Rendirse</button>
            </div>
            {session.clock.control !== 'none' && <p className="muted clock-note">El reloj se pausa al salir de esta pantalla, abrir una confirmación o si falla el motor. Si cierras o recargas con el reloj activo, el tiempo sigue contando.</p>}
          </div>
        </details>
      </div>
      <aside className="game-panel">
        <div className="moves-heading"><h2>Movimientos</h2><span>Notación algebraica</span></div>
        <div className="move-list" ref={movesList} aria-label="Historial de movimientos">
          {history.length === 0 ? <p className="moves-empty">Aún no hay movimientos.</p> : <table><thead><tr><th scope="col">N.º</th><th scope="col">Blancas</th><th scope="col">Negras</th></tr></thead><tbody>{history.filter((_, i) => i % 2 === 0).map((m, i) => <tr key={i}><th scope="row">{i + 1}.</th><td className={history.length === i * 2 + 1 ? 'latest-move' : undefined}>{m.san}</td><td className={history.length === i * 2 + 2 ? 'latest-move' : undefined}>{history[i * 2 + 1]?.san ?? '—'}</td></tr>)}</tbody></table>}
        </div>
        <div className="game-tools">
          <button className="secondary-button result-replay" disabled={!history.length && !isFinished} onClick={() => { if (session.saveToHistory()) onReview({ id: session.id, date: new Date().toISOString(), pgn, mode, options, control: session.clock.control }) }}>Guardar y analizar</button>
          {isFinished && <button className="secondary-button result-replay" onClick={() => { if (reset({ ...options, humanColor: options.humanColor === 'w' ? 'b' : 'w' }, session.clock.control, session.guided)) { setSelected(null); setFlipped(computer && options.humanColor === 'w'); setNotice('Nueva partida.') } }}>{computer ? 'Revancha · Cambiar colores' : 'Revancha'}</button>}
          {result && <button className="secondary-button result-replay" onClick={() => setCelebrationVersion(version => version + 1)}>Ver resultado</button>}
        </div>
      </aside>
    </div>
    {caution && <Modal title="Una pausa para pensar" onClose={() => setCaution(null)}><p className="muted">{caution.message}</p><div className="review-actions"><button className="primary-button" onClick={() => setCaution(null)}>Revisar mi jugada</button><button className="secondary-button" onClick={() => { move(caution.move.from, caution.move.to, caution.move.promotion); setCaution(null); setSelected(null) }}>Jugar de todos modos</button></div></Modal>}
    {promotion && <Modal title="Elige tu promoción" onClose={() => setPromotion(null)}><p className="muted mb-6">Tu peón llegó al final del tablero. ¿En qué pieza se convertirá?</p><div className="promotion-options">{(['q', 'r', 'b', 'n'] as Promotion[]).map(type => <button key={type} className="promotion-choice" onClick={() => { move(promotion.from, promotion.to, type); setPromotion(null); setSelected(null) }}><Piece type={type} color={game.turn()}/><span>{pieceNames[type]}</span></button>)}</div></Modal>}
    {confirmResign && <Modal title="¿Quieres rendirte?" onClose={() => setConfirmResign(false)}><p className="muted mb-6">{computer ? 'Te rendirás y Stockfish ganará la partida.' : `Las ${game.turn() === 'w' ? 'blancas' : 'negras'} se rendirán y ganarán las ${game.turn() === 'w' ? 'negras' : 'blancas'}.`} El resultado quedará guardado. Puedes exportar la partida para revisarla después.</p><div className="flex gap-3 justify-end"><button className="secondary-button" onClick={() => setConfirmResign(false)}>Seguir jugando</button><button className="primary-button" onClick={() => { resign(); setSelected(null); setPromotion(null); setNotice(''); setConfirmResign(false) }}>Confirmar rendición</button></div></Modal>}
    {confirmReset && <Modal title={computer ? 'Un nuevo desafío' : '¿Comenzar una nueva partida?'} onClose={() => setConfirmReset(false)}>{computer ? <ComputerSetup initial={options} initialControl={session.clock.control} hasGame={history.length > 0 || isFinished} onStart={(next, control) => { if (!reset(next, control)) return; setSelected(null); setFlipped(next.humanColor === 'b'); setNotice(''); setConfirmReset(false) }}/> : <><p className="muted mb-6">La partida actual se conservará en el historial. Elige el tiempo para la nueva partida.</p><TimeControlSelect value={nextControl} onChange={setNextControl}/><div className="flex gap-3 justify-end"><button className="secondary-button" onClick={() => setConfirmReset(false)}>Cancelar</button><button className="primary-button" onClick={() => { if (!reset(options, nextControl)) return; setSelected(null); setFlipped(false); setNotice(''); setConfirmReset(false) }}>Comenzar</button></div></>}</Modal>}
    {result && <GameResultCelebration key={`${pgn}:${celebrationVersion}`} result={result} moves={history.length} blocked={confirmReset || confirmResign || !!promotion || !!caution} onNewGame={() => setConfirmReset(true)}/>}
  </section>
}
