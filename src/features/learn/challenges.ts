import { Chess, type Move, type Square } from 'chess.js'

type Challenge = {
  id: string
  title: string
  theme: string
  fen: string
  task: string
  goal: { kind: 'capture'; target: Square } | { kind: 'block' } | { kind: 'mate' }
  hints: readonly [string, string]
  example: readonly [Square, Square]
  explanation: string
}

export const challenges: readonly Challenge[] = [
  {
    id: 'knight-takes-rook',
    title: 'Una torre expuesta',
    theme: 'Captura',
    fen: '6k1/8/8/8/3r4/5N2/8/6K1 w - - 0 1',
    task: 'Captura la torre negra sin que puedan recuperar tu pieza en la siguiente jugada.',
    goal: { kind: 'capture', target: 'd4' },
    hints: [
      'Mira qué pieza blanca puede llegar a la torre sin moverse en línea recta.',
      'Fíjate en tu caballo de f3. Busca la torre a un salto en L.',
    ],
    example: ['f3', 'd4'],
    explanation: 'El caballo salta a d4 y gana una torre que el rey negro no puede defender.',
  },
  {
    id: 'choose-safe-capture',
    title: 'Dos capturas posibles',
    theme: 'Captura',
    fen: '6k1/8/1p6/2n1b3/3P4/8/8/1K6 w - - 0 1',
    task: 'Haz una captura con tu peón que las negras no puedan responder capturándolo.',
    goal: { kind: 'capture', target: 'e5' },
    hints: [
      'Tu peón puede capturar en dos diagonales. Revisa si alguna pieza negra defiende esos destinos.',
      'El peón negro de b6 protege al caballo de c5. Mira el destino que queda.',
    ],
    example: ['d4', 'e5'],
    explanation: 'El alfil de e5 está sin defensa. El peón de b6 podría responder en c5, pero no llega a e5.',
  },
  {
    id: 'take-the-checking-rook',
    title: 'Captura a quien da jaque',
    theme: 'Salir del jaque',
    fen: '6k1/4r3/8/8/1B6/8/8/4K3 w - - 0 1',
    task: 'Pon a salvo a tu rey capturando la torre que da jaque.',
    goal: { kind: 'capture', target: 'e7' },
    hints: [
      'Además de mover al rey, puedes eliminar a la pieza que lo ataca.',
      'Sigue la diagonal del alfil de b4 hacia arriba y a la derecha.',
    ],
    example: ['b4', 'e7'],
    explanation: 'El alfil captura la torre de e7 y elimina el jaque sobre el rey blanco.',
  },
  {
    id: 'block-the-rook',
    title: 'Interponte en la columna',
    theme: 'Salir del jaque',
    fen: '4r2k/8/8/1B6/8/8/R7/4K3 w - - 0 1',
    task: 'Bloquea el jaque interponiendo una pieza entre tu rey y la torre negra.',
    goal: { kind: 'block' },
    hints: [
      'La torre ataca por la columna e. Una pieza blanca puede cortar esa línea.',
      'Busca en e2. Más de una de tus piezas puede cubrir esa casilla.',
    ],
    example: ['b5', 'e2'],
    explanation: 'Al colocar una pieza en e2, bloqueas la línea de la torre y tu rey queda a salvo.',
  },
  {
    id: 'queen-and-king-mate',
    title: 'Una reina con apoyo',
    theme: 'Mate en una',
    fen: 'k7/2K5/1Q6/8/8/8/8/8 w - - 0 1',
    task: 'Da jaque mate en una jugada con ayuda de tu rey.',
    goal: { kind: 'mate' },
    hints: [
      'El rey rival está en una esquina. Busca un jaque que cubra también sus escapatorias.',
      'Tu rey de c7 protege b7 y b8. Busca un jaque de reina cerca de esas casillas.',
    ],
    example: ['b6', 'b7'],
    explanation: 'Tu reina da jaque y, junto con tu rey, cubre todas las escapatorias.',
  },
  {
    id: 'back-rank-mate',
    title: 'Mate en la última fila',
    theme: 'Mate en una',
    fen: '6k1/5ppp/8/8/8/8/8/3R2K1 w - - 0 1',
    task: 'Usa tu torre para dar jaque mate en una jugada.',
    goal: { kind: 'mate' },
    hints: [
      'Los peones negros le cierran el paso al rey hacia la fila 7.',
      'Busca una jugada que lleve tu torre a la misma fila que el rey negro.',
    ],
    example: ['d1', 'd8'],
    explanation: 'La torre domina la fila 8 y los propios peones del rey le impiden bajar.',
  },
]

type Attempt = { move: Move } | { feedback: string }

export function attemptChallenge(challenge: Challenge, game: Chess, from: Square, to: Square): Attempt {
  const move = game.moves({ square: from, verbose: true }).find(candidate => candidate.to === to)
  if (!move) return { feedback: game.isCheck()
    ? 'Esa jugada no es legal. Tu respuesta debe dejar a tu rey a salvo del jaque.'
    : 'Esa jugada no es legal. Selecciona una pieza blanca y revisa los destinos marcados.' }

  const after = new Chess(move.after)
  switch (challenge.goal.kind) {
    case 'capture': {
      const recapture = move.captured && after.moves({ verbose: true }).find(reply => reply.to === move.to && reply.captured)
      if (recapture) {
        return { feedback: `La captura es legal, pero las negras pueden recapturar en ${move.to} desde ${recapture.from}.` }
      }
      if (move.captured && move.to === challenge.goal.target) return { move }
      return { feedback: game.isCheck()
        ? 'Tu rey quedó a salvo. Para resolver este reto, captura la torre que daba jaque.'
        : 'La jugada es legal. Busca una captura que las negras no puedan responder capturando tu pieza.' }
    }
    case 'block':
      if (move.piece === 'k' || move.captured) {
        return { feedback: 'Tu rey quedó a salvo. Esta vez, deja el rey en su casilla y corta el ataque interponiendo otra pieza.' }
      }
      return { move }
    case 'mate':
      if (after.isCheckmate()) return { move }
      if (after.isStalemate()) return { feedback: 'El rey rival se quedó sin jugadas, pero no está en jaque. Eso es tablas por ahogado.' }
      if (after.isCheck()) return { feedback: 'Diste jaque, pero el rival aún puede responder. Busca una jugada que cierre todas sus salidas.' }
      return { feedback: 'La jugada es legal, pero el rey rival no queda en jaque. Busca una jugada que lo ataque y cierre sus salidas.' }
  }
}
