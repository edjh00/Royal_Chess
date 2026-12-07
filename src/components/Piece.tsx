import type { Color, PieceSymbol } from 'chess.js'

const shapes: Record<PieceSymbol, React.ReactNode> = {
  p: <><circle cx="24" cy="14" r="6"/><path d="M20 20c1 6-1 10-5 13h18c-4-3-6-7-5-13M15 34h18l3 6H12z"/></>,
  r: <><path d="M12 9h6v6h4V9h4v6h4V9h6v12l-5 4 1 10H16l1-10-5-4zM14 35h20l3 6H11z"/><path d="M17 22h14"/></>,
  n: <><path d="m15 34 3-8-7 2-3-6 10-12 8-3 2 5c9 4 11 12 7 22zM13 35h23l3 6H10z"/><path d="m18 11 1-6 6 5M19 22l7-5-3 10"/><circle cx="18" cy="17" r="1.2" fill="currentColor" stroke="none"/></>,
  b: <><path d="M24 7c-4 4-10 9-9 15 1 4 5 6 9 6s8-2 9-6c1-6-5-11-9-15zM20 28l-4 7h16l-4-7M14 35h20l3 6H11z"/><path d="m26 13-6 8"/><circle cx="24" cy="6" r="2"/></>,
  q: <><path d="m11 15 4 17h18l4-17-9 8-4-12-4 12zM15 32h18v4H15zM13 36h22l3 5H10z"/><circle cx="10" cy="13" r="3"/><circle cx="24" cy="8" r="3"/><circle cx="38" cy="13" r="3"/></>,
  k: <><path d="M24 5v10M19 9h10" fill="none"/><path d="M24 18c-9-10-20 1-10 10l3 6h14l3-6c10-9-1-20-10-10zM17 30h14M15 35h18l4 6H11z"/><path d="M24 18v9" fill="none"/></>,
}

export function Piece({ type, color }: { type: PieceSymbol; color: Color }) {
  return <svg viewBox="0 0 48 48" aria-hidden="true" className={`chess-piece piece-${color}`}>
    <g strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round">{shapes[type]}</g>
  </svg>
}
