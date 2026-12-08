import { useEffect, useMemo, useRef, useState } from 'react'
import { Chess, type Square } from 'chess.js'
import { History, ChevronLeft, ChevronRight, Download } from 'lucide-react'
import { loadArchive, type SavedGame } from '../chess/archive'
import { Board } from '../chess/Board'
import { gameStatus, isFinished, pieceNames, restoreGame, type Promotion } from '../chess/game'
import { Modal } from '../../components/Modal'
import { Piece } from '../../components/Piece'
import { difficulties } from '../computer/difficulty'
import { evaluatePosition, reviewLoss, type ReviewMove } from './analyze'
import { explainMove } from '../learn/advice'
import { saveTraining, savedTrainingReviews } from '../learn/training'

export function downloadPgn(pgn: string, name = 'royal-chess.pgn') {
  const url = URL.createObjectURL(new Blob([pgn], { type: 'application/x-chess-pgn;charset=utf-8' }))
  const link = document.createElement('a'); link.href = url; link.download = name; link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
export function HistoryPage({ initial, initialPly, analysis = false }: { initial?: SavedGame | null; initialPly?: number; analysis?: boolean }) {
  const [saved] = useState(loadArchive)
  const [chosen, setChosen] = useState<SavedGame | null>(initial ?? null)
  return <section className="history-page page-enter"><div className="page-heading"><div><p className="eyebrow">CADA PARTIDA DEJA UNA LECCIÓN</p><h1>{analysis ? 'Análisis' : 'Mis partidas'}<span>.</span></h1></div><History size={34}/></div><p className="page-intro">Tus últimas 50 partidas guardadas en este navegador. Las partidas terminadas y las que reemplaces se conservan automáticamente. Exporta las que quieras guardar fuera del navegador.</p>
    {chosen ? <><button className="text-button" onClick={() => setChosen(null)}>← Volver a la lista</button><GameReview key={chosen.id + chosen.pgn} saved={chosen} initialPly={chosen.id === initial?.id ? initialPly : undefined}/></> : saved.length ? <div className="history-list">{saved.map(item => { const game = restoreGame(item.pgn); return <button className="history-card" key={item.id} onClick={() => setChosen(item)}><span><strong>{item.mode === 'computer' ? `Stockfish · ${difficulties[item.options.difficulty].label}` : 'Partida local'}</strong><small>{new Date(item.date).toLocaleString('es')} · {game.history().length} movimientos</small></span><span>{isFinished(game) ? gameStatus(game) : 'Partida guardada sin terminar'}<ChevronRight size={18}/></span></button> })}</div> : <div className="empty-panel"><h2>Tu historia comienza en el tablero.</h2><p>Al terminar una partida aparecerá aquí. También puedes pulsar «Guardar y analizar» durante una partida.</p></div>}
  </section>
}

function GameReview({ saved, initialPly }: { saved: SavedGame; initialPly?: number }) {
  const source = useMemo(() => restoreGame(saved.pgn), [saved.pgn])
  const moves = useMemo(() => source.history({ verbose: true }), [source])
  const [ply, setPly] = useState(initialPly === undefined ? moves.length : Math.max(0, Math.min(moves.length, initialPly)))
  const game = useMemo(() => { const position = new Chess(moves[0]?.before ?? source.fen()); for (const move of moves.slice(0, ply)) position.move(move); return position }, [moves, ply, source])
  const [reviews, setReviews] = useState<ReviewMove[]>(() => savedTrainingReviews(saved))
  const [progress, setProgress] = useState(0)
  const [running, setRunning] = useState(false)
  const [done, setDone] = useState(false)
  const [error, setError] = useState('')
  const [reveal, setReveal] = useState(false)
  const [selected, setSelected] = useState<Square | null>(null)
  const [promotion, setPromotion] = useState<{ from: Square; to: Square } | null>(null)
  const [feedback, setFeedback] = useState('')
  const [trainingNotice, setTrainingNotice] = useState('')
  const controller = useRef<AbortController | null>(null)
  useEffect(() => () => controller.current?.abort(), [])
  const target = reviews.find(item => item.ply === ply)
  const best = target ? { from: target.best.slice(0, 2) as Square, to: target.best.slice(2, 4) as Square, promotion: target.best[4] as 'q' | 'r' | 'b' | 'n' | undefined } : null
  const critical = [...reviews].filter(item => item.loss >= 80 && (saved.mode === 'local' || moves[item.ply].color === saved.options.humanColor)).sort((a, b) => b.loss - a.loss).slice(0, 3)
  function go(next: number) { setPly(next); setSelected(null); setReveal(false); setFeedback('') }
  async function analyze() {
    controller.current?.abort()
    const abort = new AbortController(); controller.current = abort
    setRunning(true); setDone(false); setReviews([]); setProgress(0); setError(''); setTrainingNotice('')
    const collected: ReviewMove[] = []
    const position = new Chess(moves[0]?.before ?? source.fen())
    try {
      let before = await evaluatePosition(position, abort.signal)
      for (let i = 0; i < moves.length; i++) {
        position.move(moves[i])
        const after = await evaluatePosition(position, abort.signal)
        if (abort.signal.aborted) return
        const loss = reviewLoss(before, after, moves[i].from + moves[i].to + (moves[i].promotion ?? ''))
        if (loss !== null && before.best) {
          // Capture this position before React schedules the state updater.
          // `before` is reassigned below for the next move in the game.
          const review: ReviewMove = { ply: i, san: moves[i].san, best: before.best, loss, label: loss >= 200 ? 'Oportunidad de mejora' : loss >= 80 ? 'Imprecisión' : 'Sin pérdida importante detectada' }
          collected.push(review)
          setReviews(items => [...items, review])
        }
        setProgress(i + 1); before = after
      }
      setDone(true)
      setTrainingNotice(saveTraining(saved, collected) ? 'Tus ejercicios personales se actualizaron en Aprender.' : 'El análisis está listo, pero no se pudieron guardar tus ejercicios personales.')
    } catch (cause) { if (!abort.signal.aborted) setError(cause instanceof Error ? cause.message : 'No se pudo completar el análisis.') }
    finally { if (controller.current === abort) setRunning(false) }
  }
  function practice(from: Square, to: Square, promotedPiece?: Promotion) {
    if (!best) { setFeedback('Analiza la partida y elige un momento para practicar.'); return }
    const candidates = game.moves({ square: from, verbose: true }).filter(move => move.to === to)
    if (candidates.some(move => move.promotion) && !promotedPiece) {
      setPromotion({ from, to })
      return
    }
    if (!candidates.some(move => move.promotion === promotedPiece)) {
      setFeedback('Ese movimiento no es legal. Revisa las casillas disponibles.')
      return
    }
    if (from === best.from && to === best.to && promotedPiece === best.promotion) { setReveal(true); setFeedback('¡Encontraste la sugerencia del motor! Ahora lee qué sucede con esa jugada.') }
    else setFeedback('Es una jugada legal, pero no coincide con la sugerencia de esta búsqueda. Puedes intentar otra o revelar la propuesta; puede haber otras buenas jugadas.')
    setSelected(null)
  }
  return <div className="review-page"><div className="review-actions"><button className="secondary-button" onClick={() => downloadPgn(saved.pgn)}><Download size={16}/> Exportar PGN</button><button className="primary-button" disabled={running || !moves.length} onClick={analyze}>{done ? 'Repetir análisis' : 'Analizar con Stockfish'}</button>{running && <button className="secondary-button" onClick={() => { controller.current?.abort(); setRunning(false) }}>Cancelar análisis</button>}</div>
    <p className="muted" role="status">{running ? `Analizando ${progress} de ${moves.length} movimientos…` : done ? 'Análisis terminado. Elige un movimiento para revisar o practicar.' : 'El análisis se calcula al solicitarlo. Puedes cancelarlo en cualquier momento.'}</p>{running && <progress max={moves.length} value={progress}/>} {error && <p className="notice" role="alert">{error}</p>}
    {trainingNotice && <p className="muted" role="status">{trainingNotice}</p>}
    <div className="learning-layout"><div><Board game={game} selected={selected} flipped={saved.mode === 'computer' && saved.options.humanColor === 'b'} highlighted={reveal && best ? [best.from, best.to] : []} onMove={practice} onSquare={square => { if (selected && game.get(square)?.color !== game.turn()) practice(selected, square); else setSelected(game.get(square)?.color === game.turn() ? square : null) }}/><div className="replay-controls"><button className="secondary-button" disabled={ply === 0} onClick={() => go(0)} aria-label="Posición inicial">|←</button><button className="secondary-button" disabled={ply === 0} onClick={() => go(ply - 1)} aria-label="Movimiento anterior"><ChevronLeft/></button><span>{ply} / {moves.length}</span><button className="secondary-button" disabled={ply === moves.length} onClick={() => go(ply + 1)} aria-label="Movimiento siguiente"><ChevronRight/></button><button className="secondary-button" disabled={ply === moves.length} onClick={() => go(moves.length)} aria-label="Posición final">→|</button></div><label className="control-label">Recorrer la partida<input type="range" min={0} max={moves.length} value={ply} onChange={event => go(Number(event.target.value))}/></label></div>
      <div className="lesson-copy"><h2>Vuelve a intentarlo.</h2><p>{ply < moves.length ? `Juegan las ${game.turn() === 'w' ? 'blancas' : 'negras'}. En la partida se jugó ${moves[ply].san}.` : gameStatus(source)}</p>{target && <><p>{target.label}. Diferencia aproximada: {(target.loss / 100).toFixed(1)} peones de evaluación.</p><p>Busca una alternativa en el tablero antes de revelar la pista.</p><button className="secondary-button" onClick={() => setReveal(!reveal)}>{reveal ? 'Ocultar sugerencia' : 'Revelar sugerencia'}</button>{reveal && best && <p className="coach-step">{best.from} → {best.to}{best.promotion ? ` = ${best.promotion.toUpperCase()}` : ''}. {explainMove(game, best)}</p>}</>}<p role="status">{feedback}</p>
        <h3>Momentos para practicar</h3>{critical.length ? critical.map(item => <button className="practice-card" key={item.ply} onClick={() => go(item.ply)}><strong>{Math.floor(item.ply / 2) + 1}{moves[item.ply].color === 'w' ? '.' : '…'} {item.san}</strong><span>{item.label} · Intentar otra jugada</span></button>) : <p>{done ? 'No detectamos pérdidas grandes en las jugadas revisadas. Puedes explorar cualquier posición.' : 'Aparecerán hasta tres momentos de tus jugadas según avance el análisis.'}</p>}
        <small>Evaluación orientativa de Stockfish Lite con búsqueda breve. No es una puntuación Elo ni un juicio definitivo sobre tu juego. Las posiciones para practicar proceden de esta partida.</small>
      </div></div>
    {promotion && <Modal title="Elige tu promoción" onClose={() => setPromotion(null)}>
      <div className="promotion-options">
        {(['q', 'r', 'b', 'n'] as const).map(type => <button key={type} className="promotion-choice" onClick={() => {
          setPromotion(null)
          practice(promotion.from, promotion.to, type)
        }}><Piece type={type} color={game.turn()}/><span>{pieceNames[type]}</span></button>)}
      </div>
    </Modal>}
  </div>
}
