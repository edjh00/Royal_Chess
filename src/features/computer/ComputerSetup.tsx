import { useState } from 'react'
import { Cpu } from 'lucide-react'
import { difficulties, type ComputerOptions, type Difficulty } from './difficulty'

export function ComputerSetup({ initial, hasGame, onStart, onContinue }: { initial: ComputerOptions; hasGame: boolean; onStart: (options: ComputerOptions) => void; onContinue?: () => void }) {
  const [difficulty, setDifficulty] = useState(initial.difficulty)
  const [humanColor, setHumanColor] = useState(initial.humanColor)
  const [confirm, setConfirm] = useState(false)
  return <div className="computer-setup">
    <p className="muted">Un rival para cada etapa de tu juego. Elige tu desafío.</p>
    <fieldset><legend>Dificultad</legend><div className="difficulty-grid">{(Object.entries(difficulties) as [Difficulty, typeof difficulties[Difficulty]][]).map(([key, level]) => <label className={`difficulty-option ${difficulty === key ? 'option-selected' : ''}`} key={key}><input type="radio" name="difficulty" value={key} checked={difficulty === key} onChange={() => { setDifficulty(key); setConfirm(false) }}/><span><strong>{level.label}</strong><span>{level.description}</span></span></label>)}</div></fieldset>
    <fieldset><legend>Juegas con</legend><div className="color-options">{(['w', 'b'] as const).map(color => <label className={humanColor === color ? 'option-selected' : ''} key={color}><input type="radio" name="human-color" checked={humanColor === color} onChange={() => { setHumanColor(color); setConfirm(false) }}/><span>{color === 'w' ? 'Blancas · Empiezas tú' : 'Negras · Empieza Stockfish'}</span></label>)}</div></fieldset>
    {confirm && <p className="notice" role="alert">Se reemplazará tu partida contra la máquina. La partida local se conservará. Si quieres guardar la actual, cancela y exporta su PGN.</p>}
    <div className="setup-actions">{hasGame && onContinue && <button className="secondary-button" onClick={onContinue}>Continuar partida</button>}<button className="primary-button" onClick={() => { if (hasGame && !confirm) setConfirm(true); else onStart({ difficulty, humanColor }) }}><Cpu size={18}/>{confirm ? 'Confirmar nueva partida' : 'Jugar contra la máquina'}</button></div>
    <p className="engine-credit">Stockfish 19 Lite · <a href={`${import.meta.env.BASE_URL}engine/COPYING.txt`} target="_blank" rel="noreferrer">Licencia GPLv3</a> · <a href="https://github.com/nmrugg/stockfish.js/tree/54fde71d90c7c403964f6cacef48f7bbec495df1" target="_blank" rel="noreferrer">Código fuente</a></p>
  </div>
}
