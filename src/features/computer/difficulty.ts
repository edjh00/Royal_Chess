export const difficulties = {
  easy: { label: 'Fácil', description: 'Aprende con un rival que deja oportunidades.', skill: 20, depth: 1, movetime: 200, multiPV: 16, bestChance: 0.05, maxLoss: 1200, temperature: 500, responseDelay: 650 },
  medium: { label: 'Medio', description: 'Un juego tranquilo, con margen para equivocarte.', skill: 20, depth: 3, movetime: 350, multiPV: 10, bestChance: 0.3, maxLoss: 450, temperature: 200, responseDelay: 750 },
  hard: { label: 'Difícil', description: 'Un rival preciso que castiga los descuidos.', skill: 8, depth: 10, movetime: 800, multiPV: 1, bestChance: 1, maxLoss: 0, temperature: 0, responseDelay: 850 },
  expert: { label: 'Experto', description: 'El desafío más exigente de Royal Chess.', skill: 20, depth: 18, movetime: 1800, multiPV: 1, bestChance: 1, maxLoss: 0, temperature: 0, responseDelay: 950 },
} as const

export type Difficulty = keyof typeof difficulties
export type ComputerOptions = { difficulty: Difficulty; humanColor: 'w' | 'b' }
export const defaultComputerOptions: ComputerOptions = { difficulty: 'medium', humanColor: 'w' }

export function validComputerOptions(value: unknown): value is ComputerOptions {
  if (!value || typeof value !== 'object') return false
  const options = value as Record<string, unknown>
  return typeof options.difficulty === 'string' && Object.hasOwn(difficulties, options.difficulty) && (options.humanColor === 'w' || options.humanColor === 'b')
}
