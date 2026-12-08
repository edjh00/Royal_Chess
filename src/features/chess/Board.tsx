import { useEffect, useMemo, useRef, useState } from 'react'
import type { Chess, Square } from 'chess.js'
import { Piece } from '../../components/Piece'
import { pieceNames } from './game'
import { piecePositions } from './piecePositions'
import { AnimatedPiece } from '../../components/AnimatedPiece'

type Props = {
  game: Chess
  flipped?: boolean
  selected?: Square | null
  onSquare?: (square: Square) => void
  hints?: boolean
  coordinates?: boolean
  onMove?: (from: Square, to: Square) => void
  highlighted?: Square[]
  disabled?: boolean
}

const arrowDeltas: Partial<Record<string, readonly [number, number]>> = {
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
}

export function Board({ game, flipped = false, selected, onSquare, hints = true, coordinates = true, onMove, highlighted = [], disabled = false }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const layerRef = useRef<HTMLDivElement>(null)
  const pointer = useRef<{ id: number; from: Square; x: number; y: number; dragged: boolean } | null>(null)
  const suppressClick = useRef(false)
  const [focusedSquare, setFocusedSquare] = useState<Square | null>(null)
  const [drag, setDrag] = useState<{ from: Square; x: number; y: number } | null>(null)
  const [drop, setDrop] = useState<{ from: Square; to: Square; fen: string; origin: string } | null>(null)
  useEffect(() => { setDrop(null); pointer.current = null; setDrag(null) }, [game, flipped])
  const files = flipped ? 'hgfedcba' : 'abcdefgh'
  const ranks = flipped ? '12345678' : '87654321'
  const tabSquare = focusedSquare ?? selected ?? game.findPiece({ type: 'k', color: game.turn() })[0] ?? 'e4'
  const legal = new Map(selected && hints
    ? game.moves({ square: selected, verbose: true }).map(move => [move.to, move.captured ? 'capture' : 'move'] as const)
    : [])
  const checkedKing = game.isCheck() ? game.findPiece({ type: 'k', color: game.turn() })[0] : undefined
  const history = game.history({ verbose: true })
  const last = history.at(-1)
  const pieces = useMemo(() => piecePositions(game).sort((a, b) => a.id.localeCompare(b.id)), [game])
  return <div className={`board ${onSquare ? 'interactive-board' : ''}`} ref={ref} role={onSquare ? 'group' : undefined} aria-label={onSquare ? 'Tablero de ajedrez' : undefined} aria-hidden={onSquare ? undefined : true}>
    {[...ranks].flatMap((rank, row) => [...files].map((file, col) => {
      const square = `${file}${rank}` as Square
      const piece = game.get(square)
      const draggable = !!onMove && !disabled && piece?.color === game.turn()
      const hint = legal.get(square)
      const inCheck = square === checkedKing
      const className = ['square', (file.charCodeAt(0) + Number(rank)) % 2 === 0 ? 'dark-square' : 'light-square', draggable ? 'draggable-square' : '', selected === square ? 'selected-square' : '', highlighted.includes(square) ? 'coach-highlight' : '', last && [last.from, last.to].includes(square) ? 'last-move' : '', inCheck ? 'check-square' : ''].join(' ')
      const content = <>
        {coordinates && col === 0 && <span className="rank-label">{rank}</span>}
        {coordinates && row === 7 && <span className="file-label">{file}</span>}
        {piece && !onSquare && <Piece type={piece.type} color={piece.color}/>}
        {hint && <span className={hint === 'capture' ? 'capture-hint' : 'move-hint'} aria-hidden="true"/>}
        {inCheck && <span className="check-badge" aria-hidden="true">!</span>}
      </>
      return onSquare ? <button key={square} className={className} tabIndex={tabSquare === square ? 0 : -1} onFocus={() => setFocusedSquare(square)} aria-label={`${square}${piece ? `, ${pieceNames[piece.type]} ${piece.color === 'w' ? 'blanc' : 'negr'}${piece.type === 'q' || piece.type === 'r' ? 'a' : 'o'}` : ', vacía'}${hint === 'capture' ? ', captura legal' : hint === 'move' ? ', destino legal' : ''}${inCheck ? ', en jaque' : ''}`} aria-disabled={disabled || undefined} aria-pressed={selected === square} onPointerDown={event => {
        if (!event.isPrimary) return
        suppressClick.current = false
        if (!draggable || event.button !== 0) return
        setDrop(null)
        pointer.current = { id: event.pointerId, from: square, x: event.clientX, y: event.clientY, dragged: false }
        event.currentTarget.setPointerCapture(event.pointerId)
      }} onPointerMove={event => {
        const start = pointer.current
        const rect = layerRef.current?.getBoundingClientRect()
        if (!start || start.id !== event.pointerId || disabled || !rect) return
        if (!start.dragged && Math.hypot(event.clientX - start.x, event.clientY - start.y) < 6) return
        if (!start.dragged) { start.dragged = true; if (selected !== start.from) onSquare(start.from) }
        setDrag({ from: start.from, x: (event.clientX - rect.left) / rect.width * 100, y: (event.clientY - rect.top) / rect.height * 100 })
      }} onPointerUp={event => {
        const start = pointer.current
        if (start?.id !== event.pointerId) return
        pointer.current = null
        setDrag(null)
        if (!start.dragged) return
        suppressClick.current = true
        const rect = layerRef.current?.getBoundingClientRect()
        if (!rect || !rect.width || !rect.height) return
        const filePosition = (event.clientX - rect.left) / rect.width * 8
        const rankPosition = (event.clientY - rect.top) / rect.height * 8
        const x = Math.floor(filePosition)
        const y = Math.floor(rankPosition)
        if (x >= 0 && x < 8 && y >= 0 && y < 8 && !disabled) {
          const to = `${files[x]}${ranks[y]}` as Square
          setDrop({ from: start.from, to, fen: game.fen(), origin: `translate(${(filePosition - .5) * 100}%, ${(rankPosition - .5) * 100}%)` })
          onMove?.(start.from, to)
        }
      }} onPointerCancel={event => {
        if (pointer.current?.id !== event.pointerId) return
        pointer.current = null
        setDrag(null)
        suppressClick.current = true
      }} onLostPointerCapture={event => {
        if (pointer.current?.id !== event.pointerId) return
        pointer.current = null
        setDrag(null)
      }} onClick={event => {
        if (suppressClick.current && event.detail > 0) { suppressClick.current = false; return }
        setDrop(null)
        if (!disabled) onSquare(square)
      }} onKeyDown={event => {
        const delta = arrowDeltas[event.key]
        if (!delta) return
        event.preventDefault()
        const nextRow = row + delta[0]
        const nextCol = col + delta[1]
        if (nextRow < 0 || nextRow > 7 || nextCol < 0 || nextCol > 7) return
        const next = ref.current?.children[nextRow * 8 + nextCol] as HTMLButtonElement | undefined
        next?.focus()
      }}>{content}</button> : <div key={square} className={className}>{content}</div>
    }))}
    {onSquare && <div className="piece-layer" ref={layerRef} aria-hidden="true">{pieces.map(piece => <AnimatedPiece key={piece.id} id={piece.id} type={piece.type} color={piece.color} x={files.indexOf(piece.square[0])} y={ranks.indexOf(piece.square[1])} moved={last?.to === piece.square} hidden={drag?.from === piece.square} moveOrigin={drop && last?.before === drop.fen && last.from === drop.from && last.to === drop.to && piece.square === drop.to ? drop.origin : undefined}/>)}{drag && game.get(drag.from) && <div className="drag-piece" style={{ left: `${drag.x}%`, top: `${drag.y}%` }}><Piece type={game.get(drag.from)!.type} color={game.get(drag.from)!.color}/></div>}</div>}
  </div>
}
