import { timeControls, type TimeControl } from './clock'

export function TimeControlSelect({ value, onChange }: { value: TimeControl; onChange: (value: TimeControl) => void }) {
  return <label className="control-label">Tiempo de partida<select value={value} onChange={event => onChange(event.target.value as TimeControl)}>{Object.entries(timeControls).map(([key, control]) => <option key={key} value={key}>{control.label}</option>)}</select><small>El incremento se añade después de cada jugada. El reloj se pausa al salir de la partida.</small></label>
}
