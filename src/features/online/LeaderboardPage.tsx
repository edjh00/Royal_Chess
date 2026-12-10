import { useEffect, useState } from 'react'
import { Trophy } from 'lucide-react'
import { onlineServer } from './client'
import type { PlayerSummary } from './protocol'

export function LeaderboardPage({ onPlay }: { onPlay: () => void }) {
  const [players, setPlayers] = useState<PlayerSummary[] | null>(null)
  const [error, setError] = useState(false)
  const [request, setRequest] = useState(0)

  useEffect(() => {
    if (!onlineServer) return
    const controller = new AbortController()
    async function load() {
      try {
        const response = await fetch(onlineServer + '/leaderboard', { signal: controller.signal })
        if (!response.ok) throw new Error('Clasificación no disponible')
        const data: { players: PlayerSummary[] } = await response.json()
        if (!controller.signal.aborted) setPlayers(data.players)
      } catch {
        if (!controller.signal.aborted) setError(true)
      }
    }
    void load()
    return () => controller.abort()
  }, [request])

  return <section className="play-page online-page page-enter">
    <div className="page-heading"><div><p className="eyebrow">PARTIDAS CLASIFICATORIAS</p><h1>Clasificación<span>.</span></h1></div><Trophy size={38} strokeWidth={1}/></div>
    <p className="page-intro">El Elo empieza en 1200. Completa una partida de Buscar rival para aparecer en la tabla.</p>
    <button className="primary-button" onClick={onPlay}>Ir a Online</button>
    {!onlineServer ? <p className="notice">La clasificación aún no está habilitada en este sitio.</p>
      : error ? <div className="notice"><p role="alert">No se pudo cargar la clasificación.</p><button className="text-button" onClick={() => { setError(false); setRequest(previous => previous + 1) }}>Reintentar</button></div>
      : !players ? <p className="notice" role="status">Cargando clasificación…</p>
      : players.length === 0 ? <p className="notice">Aún no hay resultados clasificatorios.</p>
      : <div className="online-card leaderboard-card"><table>
        <caption className="sr-only">Clasificación por Elo de Rued Chess</caption>
        <thead><tr><th scope="col">Puesto</th><th scope="col">Jugador</th><th scope="col">Elo</th><th scope="col">Partidas</th></tr></thead>
        <tbody>{players.map((player, index) => <tr key={index}><td>{index + 1}</td><th scope="row">{player.name}</th><td>{player.rating}</td><td>{player.played}</td></tr>)}</tbody>
      </table></div>}
  </section>
}
