import { useMemo, useRef } from 'react'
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
}

export function Board({ game, flipped = false, selected, onSquare, hints = true, coordinates = true }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const files = flipped ? 'hgfedcba' : 'abcdefgh'
  const ranks = flipped ? '12345678' : '87654321'
  const legal = selected && hints ? game.moves({ square: selected, verbose: true }).map(move => move.to) : []
  const history = game.history({ verbose: true })
  const last = history.at(-1)
  const pieces = useMemo(() => piecePositions(game).sort((a, b) => a.id.localeCompare(b.id)), [game])
  return <div className={`board ${onSquare ? 'interactive-board' : ''}`} ref={ref} aria-label={onSquare ? 'Tablero de ajedrez. Selecciona una pieza y su destino.' : undefined} aria-hidden={onSquare ? undefined : true}>
    {[...ranks].flatMap((rank, row) => [...files].map((file, col) => {
      const square = `${file}${rank}` as Square
      const piece = game.get(square)
      const className = ['square', (file.charCodeAt(0) + Number(rank)) % 2 === 0 ? 'dark-square' : 'light-square', selected === square ? 'selected-square' : '', last && [last.from, last.to].includes(square) ? 'last-move' : '', piece?.type === 'k' && piece.color === game.turn() && game.isCheck() ? 'check-square' : ''].join(' ')
      const content = <>
        {coordinates && col === 0 && <span className="rank-label">{rank}</span>}
        {coordinates && row === 7 && <span className="file-label">{file}</span>}
        {piece && !onSquare && <Piece type={piece.type} color={piece.color}/>}
        {legal.includes(square) && <span className={piece ? 'capture-hint' : 'move-hint'}/>}
      </>
      return onSquare ? <button key={square} className={className} aria-label={`${square}${piece ? `, ${pieceNames[piece.type]} ${piece.color === 'w' ? 'blanc' : 'negr'}${piece.type === 'q' || piece.type === 'r' ? 'a' : 'o'}` : ', vacía'}${legal.includes(square) ? ', destino legal' : ''}`} aria-pressed={selected === square} onClick={() => onSquare(square)} onKeyDown={event => {
        const offsets: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -8, ArrowDown: 8 }
        if (!(event.key in offsets)) return
        event.preventDefault()
        const index = row * 8 + col + offsets[event.key]
        if (index >= 0 && index < 64) (ref.current?.children[index] as HTMLElement)?.focus()
      }}>{content}</button> : <div key={square} className={className}>{content}</div>
    }))}
    {onSquare && <div className="piece-layer" aria-hidden="true">{pieces.map(piece => <AnimatedPiece key={piece.id} id={piece.id} type={piece.type} color={piece.color} x={files.indexOf(piece.square[0])} y={ranks.indexOf(piece.square[1])} moved={last?.to === piece.square}/>)}</div>}
  </div>
}
