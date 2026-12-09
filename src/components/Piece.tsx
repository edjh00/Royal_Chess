import { useId } from 'react'
import type { Color, PieceSymbol } from 'chess.js'

const base = 'M18 54Q18 51 23 49L25 45H47L49 49Q54 51 54 54V59Q36 64 18 59Z'
const rim = 'M19 54Q36 58 53 54'

const pieces: Record<PieceSymbol, { shape: string; detail: string }> = {
  k: {
    shape: 'M26 45Q28 37 23 32C12 18 28 15 33 21V15H25V9H33V2H39V9H47V15H39V21C44 15 60 18 49 32Q44 37 46 45Z',
    detail: 'M26 33Q36 37 46 33M36 23V34',
  },
  q: {
    shape: 'M26 45L23 30L15 15Q10 15 9 10Q9 5 14 5Q19 5 19 10L29 23L33 11Q30 9 31 5Q32 1 36 1Q40 1 41 5Q42 9 39 11L43 23L53 10Q53 5 58 5Q63 5 63 10Q62 15 57 15L49 30L46 45Z',
    detail: 'M24 31Q36 36 48 31M25 37Q36 41 47 37',
  },
  r: {
    shape: 'M22 45L25 23L19 18V7H26V13H32V7H40V13H46V7H53V18L47 23L50 45Z',
    detail: 'M23 19H49M25 25H47',
  },
  b: {
    shape: 'M24 45Q29 40 30 32C18 27 21 15 33 8C30 3 33 1 36 1C39 1 42 3 39 8C51 15 54 27 42 32Q43 40 48 45Z',
    detail: 'M38 13L30 25M26 31Q36 35 46 31',
  },
  n: {
    shape: 'M22 45Q26 36 28 32L20 35L14 31Q13 28 17 24L26 15L29 5L36 11L43 10Q53 12 52 26L49 45Z',
    detail: 'M43 16Q50 20 47 33M24 25L28 22',
  },
  p: {
    shape: 'M23 45Q28 40 30 30C19 24 22 11 32 9C45 6 53 23 42 30Q44 40 49 45Z',
    detail: 'M26 36Q36 40 46 36',
  },
}

export function Piece({ type, color }: { type: PieceSymbol; color: Color }) {
  const lighting = useId()
  const { shape, detail } = pieces[type]

  return <svg viewBox="0 -3 72 72" aria-hidden="true" className={`chess-piece piece-${color}`}>
    <defs>
      <linearGradient id={lighting} gradientUnits="userSpaceOnUse" x1="14" y1="14" x2="59" y2="41">
        <stop offset="0" stopColor="var(--piece-highlight)"/>
        <stop offset=".49" stopColor="var(--piece-face)"/>
        <stop offset="1" stopColor="var(--piece-shade)"/>
      </linearGradient>
    </defs>
    <g strokeLinejoin="round" strokeLinecap="round">
      <g transform="translate(2 3)" fill="var(--piece-side)" stroke="var(--piece-outline)" strokeWidth="1.2">
        <path d={shape}/>
        <path d={base}/>
      </g>
      <g fill={`url(#${lighting})`} stroke="var(--piece-outline)" strokeWidth="1.7">
        <path d={shape}/>
        <path d={base}/>
      </g>
      <path d={detail} fill="none" stroke="var(--piece-detail)" strokeWidth="1.5"/>
      {type === 'n' && <circle cx="32" cy="20" r="1.35" fill="var(--piece-detail)"/>}
      <path d={rim} fill="none" stroke="var(--piece-ruby)" strokeWidth="1.8"/>
    </g>
  </svg>
}
