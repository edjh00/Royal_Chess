import { useLayoutEffect, useRef } from 'react'
import type { Color, PieceSymbol } from 'chess.js'
import { Piece } from './Piece'

export const PIECE_MOVE_DURATION = 420

export function AnimatedPiece({ id, type, color, x, y, moved, hidden = false, moveOrigin }: { id: string; type: PieceSymbol; color: Color; x: number; y: number; moved: boolean; hidden?: boolean; moveOrigin?: string }) {
  const element = useRef<HTMLDivElement>(null)
  const previous = useRef<string | null>(null)
  const animation = useRef<Animation | null>(null)
  const transform = `translate(${x * 100}%, ${y * 100}%)`

  useLayoutEffect(() => {
    const node = element.current!
    const origin = moveOrigin ?? (animation.current?.playState === 'running' ? getComputedStyle(node).transform : previous.current)
    animation.current?.cancel()
    previous.current = transform
    if (!origin || origin === transform || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    // Explicit keyframes retain the origin even if React moved this DOM node.
    // A new move/undo starts at the current visual position rather than snapping.
    animation.current = node.animate([{ transform: origin }, { transform }], {
      duration: PIECE_MOVE_DURATION,
      easing: 'cubic-bezier(.4, 0, .2, 1)',
    })
  }, [transform])

  useLayoutEffect(() => () => { animation.current?.cancel() }, [])

  return <div ref={element} data-piece-id={id} className={`board-piece ${moved ? 'just-moved' : ''}`} style={{ transform, opacity: hidden ? 0 : 1 }}><Piece type={type} color={color}/></div>
}
