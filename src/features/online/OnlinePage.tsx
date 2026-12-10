import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { Session } from '@supabase/supabase-js'
import { Globe2, Link2, LogIn, Search, Trophy, Users } from 'lucide-react'
import { io, type Socket } from 'socket.io-client'
import type { Preferences } from '../chess/GamePage'
import { timeControls } from '../chess/clock'
import { onlineAuth, onlineLink, onlineServer, onlineSignIn } from './client'
import { OnlineMatch } from './OnlineMatch'
import { roomCode, type OnlineClientEvents, type OnlineCommand, type OnlineServerEvents, type OnlineSnapshot } from './protocol'

type OnlineSocket = Socket<OnlineServerEvents, OnlineClientEvents>
type Connection = 'connecting' | 'connected' | 'offline' | 'rejected'

function EmailLogin({ invite }: { invite: string | null }) {
  const [email, setEmail] = useState('')
  const [name, setName] = useState('')
  const [sending, setSending] = useState(false)
  const [message, setMessage] = useState('')
  const [failure, setFailure] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!onlineAuth || sending) return
    const nickname = name.trim().replace(/\s+/g, ' ')
    if (nickname && !/^[\p{L}\p{N} _-]{3,24}$/u.test(nickname)) {
      setFailure(true)
      setMessage('Usa de 3 a 24 letras, números, espacios, guiones o guiones bajos para tu nombre.')
      return
    }
    setSending(true)
    setMessage('')
    try {
      const { error } = await onlineAuth.auth.signInWithOtp({
        email: email.trim(),
        options: { data: { nickname }, emailRedirectTo: onlineLink(invite ?? undefined) },
      })
      if (error) throw error
      setFailure(false)
      setMessage('Revisa tu correo y abre el enlace para entrar.')
    } catch {
      setFailure(true)
      setMessage('No pudimos enviar el enlace. Espera un momento e inténtalo de nuevo.')
    } finally {
      setSending(false)
    }
  }

  return <form className="online-card online-form" onSubmit={submit}>
    <h2>Entra con tu correo</h2>
    <p className="muted">{invite ? 'Confirma tu correo para unirte a la sala.' : 'Recibirás un enlace para iniciar sesión y conservar tu clasificación.'}</p>
    <label htmlFor="online-email">Correo electrónico</label>
    <input id="online-email" type="email" autoComplete="email" required value={email} onChange={event => setEmail(event.target.value)}/>
    <label htmlFor="online-name">Nombre público <span className="muted">(opcional, para cuentas nuevas)</span></label>
    <input id="online-name" autoComplete="nickname" maxLength={24} value={name} onChange={event => setName(event.target.value)}/>
    <button className="primary-button" disabled={sending}>{sending ? 'Enviando…' : 'Enviar enlace de acceso'}</button>
    {message && <p role={failure ? 'alert' : 'status'}>{message}</p>}
  </form>
}

function GitHubLogin({ invite }: { invite: string | null }) {
  const [redirecting, setRedirecting] = useState(false)
  const [failed, setFailed] = useState(() => new URLSearchParams(window.location.search).has('error'))

  async function signIn() {
    if (!onlineAuth || redirecting) return
    setRedirecting(true)
    setFailed(false)
    try {
      const { error } = await onlineAuth.auth.signInWithOAuth({
        provider: 'github',
        options: { redirectTo: onlineLink(invite ?? undefined) },
      })
      if (error) throw error
    } catch {
      setRedirecting(false)
      setFailed(true)
    }
  }

  return <section className="online-card online-form">
    <h2>Entra con GitHub</h2>
    <p className="muted">{invite ? 'Inicia sesión para unirte a la sala.' : 'Usa tu cuenta de GitHub para jugar online y conservar tu Elo.'}</p>
    <button className="primary-button" disabled={redirecting} onClick={() => void signIn()}><LogIn size={18}/>{redirecting ? 'Abriendo GitHub…' : 'Continuar con GitHub'}</button>
    {failed && <p role="alert">No se completó el acceso con GitHub. Inténtalo de nuevo.</p>}
  </section>
}

export function OnlinePage({ preferences, onLeaderboard }: { preferences: Preferences; onLeaderboard: () => void }) {
  const [invite] = useState(() => roomCode(new URLSearchParams(window.location.search).get('sala')))
  const [code, setCode] = useState(invite ?? '')
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const [connection, setConnection] = useState<Connection>('connecting')
  const [received, setReceived] = useState<{ snapshot: OnlineSnapshot; at: number } | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [copied, setCopied] = useState(false)
  const socketRef = useRef<OnlineSocket | null>(null)
  const token = useRef('')
  const userId = session?.user.id

  useEffect(() => {
    const auth = onlineAuth
    if (!auth) return
    const { data: { subscription } } = auth.auth.onAuthStateChange((_event, current) => {
      token.current = current?.access_token ?? ''
      setSession(current)
    })
    return () => subscription.unsubscribe()
  }, [])

  useEffect(() => {
    setReceived(null)
    setConnection('connecting')
    setBusy(false)
    setMessage('')
    if (!userId || !onlineServer) return
    const socket: OnlineSocket = io(onlineServer, {
      auth: callback => callback({ token: token.current }),
      autoConnect: false,
    })
    socketRef.current = socket
    socket.on('connect', () => { setConnection('connected'); setMessage('') })
    socket.on('snapshot', snapshot => {
      if (snapshot.match) {
        const url = new URL(window.location.href)
        if (url.searchParams.has('sala')) {
          url.searchParams.delete('sala')
          url.searchParams.set('online', '1')
          window.history.replaceState(window.history.state, '', url)
          setCode('')
        }
      }
      setReceived({ snapshot, at: performance.now() })
    })
    socket.on('disconnect', () => setConnection(socket.active ? 'offline' : 'rejected'))
    socket.on('connect_error', () => setConnection(socket.active ? 'offline' : 'rejected'))
    socket.connect()
    return () => {
      socket.removeAllListeners()
      socket.disconnect()
      socketRef.current = null
    }
  }, [userId])

  async function send(command: OnlineCommand) {
    const socket = socketRef.current
    if (!socket?.connected || busy) return
    setBusy(true)
    setMessage('')
    setCopied(false)
    try {
      const reply = await socket.timeout(7000).emitWithAck('command', command)
      if (socketRef.current === socket && !reply.ok) setMessage(reply.message)
    } catch {
      if (socketRef.current === socket) setMessage('Se interrumpió la conexión. Espera a que el tablero se sincronice antes de volver a intentarlo.')
      if (socket.connected) socket.volatile.emit('command', { type: 'sync' }, () => {})
    } finally {
      if (socketRef.current === socket) setBusy(false)
    }
  }

  async function signOut() {
    const { error } = await onlineAuth!.auth.signOut({ scope: 'local' })
    if (error) setMessage('No pudimos cerrar sesión. Inténtalo de nuevo.')
  }

  async function copyInvite(room: string) {
    try {
      await navigator.clipboard.writeText(onlineLink(room))
      setCopied(true)
    } catch {
      setCopied(false)
      setMessage('Selecciona el enlace de invitación y cópialo manualmente.')
    }
  }

  const snapshot = received?.snapshot
  const match = snapshot?.match
  const room = snapshot?.room
  const ready = connection === 'connected' && !!snapshot && !busy

  return <section className="play-page online-page page-enter">
    <div className="page-heading"><div><p className="eyebrow">JUGAR</p><h1>Online<span>.</span></h1></div><Globe2 size={38} strokeWidth={1}/></div>
    <p className="page-intro">Partidas de {timeControls.rapid.label}.</p>
    {!match && <button className="secondary-button" onClick={onLeaderboard}><Trophy size={18}/> Clasificación</button>}
    {(!onlineAuth || !onlineServer) ? <p className="notice">Las partidas online aún no están habilitadas en este sitio.</p>
      : session === undefined ? <p className="notice" role="status">Comprobando tu sesión…</p>
      : !session ? (onlineSignIn === 'github' ? <GitHubLogin invite={invite}/> : <EmailLogin invite={invite}/>)
      : <>
        {connection !== 'connected' && <div className="notice" role="status">
          {connection === 'rejected' ? 'El acceso online no está disponible. Verifica que tu correo esté confirmado.' : connection === 'offline' ? 'Conexión interrumpida. Reconectando…' : 'Conectando al servidor de ajedrez…'}
          {connection === 'rejected' && <button className="text-button" onClick={() => { setConnection('connecting'); socketRef.current?.connect() }}>Volver a intentar</button>}
        </div>}
        {connection === 'connected' && !snapshot && <p className="notice" role="status">Sincronizando tu sesión…</p>}
        {message && <p className="notice" role="alert">{message}</p>}
        {match && received ? <OnlineMatch key={match.id} match={match} receivedAt={received.at} ready={ready} preferences={preferences} onCommand={send}/>
          : <div className="online-lobby">
            <div className="online-profile">
              {snapshot && <p><strong>{snapshot.profile.name}</strong><span>{snapshot.profile.rating} Elo</span></p>}
              <button className="text-button" onClick={() => void signOut()}>Cerrar sesión</button>
            </div>
            <div className="online-lobby-grid">
              <section className="online-card">
                <Users size={22} aria-hidden="true"/>
                <h2>Jugar con un amigo</h2>
                <p className="muted">Crea una sala privada y comparte el enlace. La partida es amistosa.</p>
                {room ? <div className="online-form">
                  <p role="status">Esperando a tu amigo. Código <strong className="online-code">{room}</strong></p>
                  <label htmlFor="online-invite-link">Enlace de invitación</label>
                  <input id="online-invite-link" readOnly value={onlineLink(room)} onFocus={event => event.target.select()}/>
                  <button className="primary-button" onClick={() => void copyInvite(room)}><Link2 size={18}/> Copiar enlace</button>
                  {copied && <p role="status">Enlace copiado.</p>}
                  <button className="secondary-button" disabled={!ready} onClick={() => void send({ type: 'cancel' })}>Cerrar sala</button>
                </div> : <>
                  <button className="secondary-button" disabled={!ready || snapshot?.searching} onClick={() => void send({ type: 'create' })}>Crear sala</button>
                  <form className="online-form online-join" onSubmit={event => {
                    event.preventDefault()
                    const valid = roomCode(code)
                    if (valid) void send({ type: 'join', code: valid })
                  }}>
                    <label htmlFor="online-code">Código de sala</label>
                    <input className="online-code" id="online-code" value={code} onChange={event => setCode(event.target.value.toUpperCase())} maxLength={6} autoComplete="off" spellCheck={false} required/>
                    <button className="primary-button" disabled={!ready || !roomCode(code) || snapshot?.searching}>Unirme a una sala</button>
                  </form>
                </>}
              </section>
              <section className="online-card">
                <Search size={22} aria-hidden="true"/>
                <h2>Buscar rival</h2>
                <p className="muted">Busca a alguien con un Elo parecido. El rango se amplía con la espera y el resultado cuenta en la clasificación.</p>
                {snapshot?.searching ? <>
                  <p role="status">Buscando rival…</p>
                  <button className="secondary-button" disabled={!ready} onClick={() => void send({ type: 'cancel' })}>Cancelar búsqueda</button>
                </> : <button className="primary-button" disabled={!ready || !!room} onClick={() => void send({ type: 'queue' })}>Buscar rival</button>}
              </section>
            </div>
          </div>}
      </>}
  </section>
}
