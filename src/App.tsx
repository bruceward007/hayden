import { useEffect, useMemo, useRef, useState } from 'react'
import type { Auth, Connection, HassEntities } from 'home-assistant-js-websocket'
import { ask, connect, getCurrentUser, savedHassUrl, saveHassUrl, signOut, toggle, watchEntities } from './lib/ha'
import { demoAsk, demoEntities } from './lib/demo'
import { Dashboard } from './components/Dashboard'
import { session } from './lib/store'
import { demoApi, haApi, type HomeApi } from './lib/api'
import { roleOf, type Role } from './lib/roles'

type Phase =
  | { kind: 'setup'; error?: string }
  | { kind: 'connecting' }
  | { kind: 'ready'; demo: boolean; userName: string; userId: string | null; isAdmin: boolean; isOwner: boolean; hassUrl: string }

const DEMO_KEY = 'hayden.demo'

export default function App() {
  const [phase, setPhase] = useState<Phase>({ kind: 'connecting' })
  const [entities, setEntities] = useState<HassEntities>({})
  const conn = useRef<Connection | null>(null)
  const auth = useRef<Auth | null>(null)

  const attempt = useRef(0)
  const [viewAs, setViewAs] = useState<Role | null>(null)
  const entitiesRef = useRef(entities)
  entitiesRef.current = entities

  const demo = phase.kind === 'ready' && phase.demo
  const hassUrl = phase.kind === 'ready' ? phase.hassUrl : ''
  const api = useMemo<HomeApi | null>(() => {
    if (phase.kind !== 'ready') return null
    if (demo) return demoApi(() => entitiesRef.current, setEntities)
    return conn.current ? haApi(conn.current, hassUrl) : null
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase.kind, demo, hassUrl])

  async function start(url: string) {
    const id = ++attempt.current
    setPhase({ kind: 'connecting' })
    try {
      const timeout = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('No answer after 15 seconds. Is the home box on, and is Tailscale on for this device?')), 15000),
      )
      const res = await Promise.race([connect(url), timeout])
      if (id !== attempt.current) return res.conn.close()
      auth.current = res.auth
      conn.current = res.conn
      const user = await getCurrentUser(res.conn)
      watchEntities(res.conn, setEntities)
      setPhase({ kind: 'ready', demo: false, userName: user.name, userId: user.id, isAdmin: user.is_admin, isOwner: user.is_owner, hassUrl: url })
    } catch (err) {
      if (id !== attempt.current) return
      setPhase({ kind: 'setup', error: `Could not reach Home Assistant at ${url}. ${String((err as Error)?.message ?? err)}` })
    }
  }

  function startDemo() {
    session.set(DEMO_KEY, '1')
    setEntities(demoEntities)
    setPhase({ kind: 'ready', demo: true, userName: 'Bruce', userId: 'u1', isAdmin: true, isOwner: true, hassUrl: '' })
  }

  useEffect(() => {
    if (session.get(DEMO_KEY) || new URLSearchParams(location.search).has('demo')) return startDemo()
    const url = savedHassUrl()
    if (url) void start(url)
    else setPhase({ kind: 'setup' })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function handleSignOut() {
    if (phase.kind === 'ready' && phase.demo) {
      session.del(DEMO_KEY)
    } else {
      conn.current?.close()
      await signOut(auth.current)
    }
    setEntities({})
    setPhase({ kind: 'setup' })
  }

  function handleToggle(id: string) {
    if (phase.kind === 'ready' && phase.demo) {
      const s = entities[id]
      setEntities({ ...entities, [id]: { ...s, state: s.state === 'on' ? 'off' : 'on' } })
    } else if (conn.current) {
      void toggle(conn.current, id)
    }
  }

  function cancel() {
    attempt.current++
    setPhase({ kind: 'setup' })
  }

  const conversationId = useRef<string | null>(null)
  async function handleAsk(text: string): Promise<string> {
    if (phase.kind === 'ready' && phase.demo) {
      await new Promise((r) => setTimeout(r, 500))
      const res = demoAsk(text, entities)
      if (res.toggle) handleToggle(res.toggle)
      return res.reply
    }
    if (!conn.current) throw new Error('Not connected')
    const res = await ask(conn.current, text, conversationId.current)
    conversationId.current = res.conversationId
    return res.reply
  }

  if (phase.kind === 'connecting')
    return (
      <div className="center">
        <div className="card">
          <p>Connecting to your home…</p>
          <button className="ghost" onClick={cancel}>Cancel</button>
        </div>
      </div>
    )
  if (phase.kind === 'setup') return <Setup error={phase.error} onConnect={(u) => { saveHassUrl(u); void start(u) }} onDemo={startDemo} />
  if (!api) return null
  const role = (demo && viewAs) || roleOf({ id: phase.userId ?? '', is_owner: phase.isOwner, is_admin: phase.isAdmin }, entities)
  return (
    <Dashboard
      entities={entities}
      userName={phase.userName}
      userId={phase.userId}
      role={role}
      api={api}
      demo={phase.demo}
      onToggle={handleToggle}
      onSignOut={handleSignOut}
      onAsk={handleAsk}
      onViewAs={demo ? setViewAs : undefined}
    />
  )
}

function Setup({ error, onConnect, onDemo }: { error?: string; onConnect: (url: string) => void; onDemo: () => void }) {
  const [url, setUrl] = useState(savedHassUrl() ?? (location.pathname.startsWith('/local/') ? location.origin : 'http://hayden:8123'))
  return (
    <div className="center">
      <form
        className="card"
        onSubmit={(e) => {
          e.preventDefault()
          onConnect(url.trim())
        }}
      >
        <div className="brand">HAYDEN</div>
        <h1>Sign in to your home</h1>
        <p className="muted">
          Enter your home box's address. Away from home, turn on Tailscale on this device first. You will sign in on
          Home Assistant's own login page. No home box yet? Use the demo.
        </p>
        <label>
          Home address
          <input value={url} onChange={(e) => setUrl(e.target.value)} inputMode="url" autoCapitalize="off" spellCheck={false} />
        </label>
        {error && <p className="error">{error}</p>}
        <button type="submit">Continue</button>
        <button type="button" className="ghost" onClick={onDemo}>
          Try the demo
        </button>
      </form>
    </div>
  )
}
