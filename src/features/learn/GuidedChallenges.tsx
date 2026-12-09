import { useEffect, useMemo, useRef, useState } from 'react'
import { Chess, type Move, type Square } from 'chess.js'
import { ArrowRight, Check, Lightbulb } from 'lucide-react'
import { readStorage, writeStorage } from '../../lib/storage'
import { Board } from '../chess/Board'
import { attemptChallenge, challenges } from './challenges'

const progressKey = 'royal-chess.challenges.v1'
const challengeIds = new Set(challenges.map(challenge => challenge.id))
const hintLabels = ['Pedir pista', 'Otra pista', 'Mostrar solución', 'Solución visible']

function loadProgress(): string[] {
  try {
    const stored: unknown = JSON.parse(readStorage(progressKey) ?? '[]')
    if (!Array.isArray(stored)) return []
    return [...new Set(stored.filter((id): id is string => typeof id === 'string' && challengeIds.has(id)))]
  } catch {
    return []
  }
}

export function GuidedChallenges() {
  const [completed, setCompleted] = useState(loadProgress)
  const [index, setIndex] = useState(() => Math.max(0, challenges.findIndex(item => !completed.includes(item.id))))
  const [selected, setSelected] = useState<Square | null>(null)
  const [solution, setSolution] = useState<Move | null>(null)
  const [feedback, setFeedback] = useState('')
  const [hint, setHint] = useState(0)
  const title = useRef<HTMLHeadingElement>(null)
  const focusTitle = useRef(false)
  const challenge = challenges[index]

  useEffect(() => {
    if (!focusTitle.current) return
    focusTitle.current = false
    title.current?.focus()
  }, [index])
  const game = useMemo(() => {
    const position = new Chess(challenge.fen)
    if (solution) position.move(solution)
    return position
  }, [challenge, solution])
  const [exampleFrom, exampleTo] = challenge.example

  function choose(next: number) {
    focusTitle.current = next !== index
    setIndex(next)
    setSelected(null)
    setSolution(null)
    setFeedback('')
    setHint(0)
  }

  function attempt(from: Square, to: Square) {
    if (solution) return
    const result = attemptChallenge(challenge, game, from, to)
    if ('feedback' in result) {
      setFeedback(result.feedback)
      return
    }

    const next = [...new Set([...loadProgress(), ...completed, challenge.id])]
    setCompleted(next)
    setSolution(result.move)
    setSelected(null)
    const saved = writeStorage(progressKey, JSON.stringify(next))
    setFeedback(saved ? `¡Reto resuelto! ${challenge.explanation}` : `¡Reto resuelto! ${challenge.explanation} Tu navegador no pudo guardar el progreso.`)
  }

  function selectSquare(square: Square) {
    if (solution) return
    if (square === selected) {
      setSelected(null)
      return
    }

    if (game.get(square)?.color === game.turn()) {
      setSelected(square)
      return
    }

    if (selected) attempt(selected, square)
  }

  return <section aria-label="Retos guiados">
    <div className="learning-progress">
      <span>{completed.length} de {challenges.length} retos completados</span>
      <progress aria-label="Progreso de retos" max={challenges.length} value={completed.length}/>
    </div>
    <article className="learning-layout challenge-layout" aria-labelledby="guided-challenge-title">
      <div className="lesson-copy challenge-prompt">
        <p className="eyebrow">RETO {index + 1} · {challenge.theme}</p>
        <h2 id="guided-challenge-title" ref={title} tabIndex={-1}>{challenge.title}</h2>
        <div className="lesson-task">
          <strong>Juegan las blancas</strong>
          <p>{challenge.task}</p>
        </div>
      </div>
      <div className="lesson-board challenge-board">
        <Board
          key={challenge.id}
          game={game}
          selected={selected}
          disabled={!!solution}
          highlighted={!solution && hint === 3 ? [exampleFrom, exampleTo] : []}
          onMove={attempt}
          onSquare={selectSquare}
        />
      </div>
      <div className="lesson-copy challenge-response">
        <p className={solution ? 'lesson-success' : 'muted'} role="status">
          {feedback || 'Selecciona una pieza y su destino, o arrástrala.'}
        </p>
        <div id="challenge-hint" aria-live="polite">
          {!solution && hint > 0 && <p className="coach-step">
            {hint === 3
              ? `Una solución es jugar de ${exampleFrom} a ${exampleTo}. ${challenge.explanation}`
              : challenge.hints[hint - 1]}
          </p>}
        </div>
        <div className="review-actions">
          {!solution && <button className="secondary-button" aria-controls="challenge-hint" disabled={hint === 3} onClick={() => setHint(hint + 1)}>
            <Lightbulb size={16} aria-hidden="true"/> {hintLabels[hint]}
          </button>}
          <button className="secondary-button" onClick={() => choose(index)}>Repetir reto</button>
          {solution && index < challenges.length - 1 && <button className="primary-button" onClick={() => choose(index + 1)}>
            Siguiente reto <ArrowRight size={16} aria-hidden="true"/>
          </button>}
        </div>
      </div>
    </article>
    <div className="lesson-tabs" role="group" aria-label="Elegir reto">
      {challenges.map((item, i) => <button
        key={item.id}
        className={`secondary-button ${i === index ? 'lesson-active' : ''}`}
        aria-current={i === index ? 'step' : undefined}
        onClick={() => choose(i)}
      >
        {completed.includes(item.id) && <><Check size={14} aria-hidden="true"/><span className="sr-only">Completado. </span></>}
        {i + 1}. {item.title}
      </button>)}
    </div>
  </section>
}
