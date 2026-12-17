import { useEffect, useState } from 'react'
import type { HassEntities, HassEntity } from 'home-assistant-js-websocket'
import { Usage } from './Usage'
import { Assistant } from './Assistant'
import { Settings } from './Settings'
import { OutsideLights } from './OutsideLights'
import { METERS } from '../lib/meters'
import type { HomeAlert, HomeApi } from '../lib/api'
import { kidCanSee, ROLE_LABEL, type Role } from '../lib/roles'

type Tab = 'home' | 'outside' | 'usage' | 'assistant' | 'settings'
const TABS: Tab[] = ['home', 'outside', 'usage', 'assistant', 'settings']
const tabFromHash = (): Tab => TABS.find((t) => `#${t}` === location.hash) ?? 'home'

type Props = {
  entities: HassEntities
  userName: string
  userId: string | null
  role: Role
  api: HomeApi
  demo: boolean
  onToggle: (entityId: string) => void
  onSignOut: () => void
  onAsk: (text: string) => Promise<string>
  onViewAs?: (r: Role) => void
}

const name = (s: HassEntity) => (s.attributes.friendly_name as string) || s.entity_id
const unit = (s: HassEntity) => (s.attributes.unit_of_measurement as string) || ''
const dc = (s: HassEntity) => s.attributes.device_class as string | undefined

function greeting() {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
}

export function Dashboard({ entities, userName, userId, role, api, demo, onToggle, onSignOut, onAsk, onViewAs }: Props) {
  const [tab, setTab] = useState<Tab>(tabFromHash)
  useEffect(() => {
    const on = () => setTab(tabFromHash())
    addEventListener('hashchange', on)
    return () => removeEventListener('hashchange', on)
  }, [])
  const [alerts, setAlerts] = useState<HomeAlert[]>([])
  useEffect(() => {
    if (role === 'owner' || role === 'admin') return api.watchAlerts(setAlerts)
    setAlerts([])
  }, [api, role])
  const canManage = role === 'owner' || role === 'admin'
  const current: Tab = tab === 'settings' && !canManage ? 'home' : tab
  const all = Object.values(entities).filter((s) => role !== 'kid' || kidCanSee(s.entity_id))
  const toggles = all.filter((s) => /^(light|switch|fan)\./.test(s.entity_id))
  const summary = [entities[METERS.power.now], entities[METERS.power.today], entities[METERS.water.daily]].filter(Boolean)
  const locks = all.filter((s) => s.entity_id.startsWith('lock.'))
  const climate = all.filter((s) => ['temperature', 'humidity'].includes(dc(s) ?? ''))

  return (
    <div className="page">
      <header className="top">
        <div>
          <div className="brand">HAYDEN</div>
          <h1>
            {greeting()}, {userName}
          </h1>
        </div>
        <div className="who">
          {demo && <span className="badge demo">Demo</span>}
          {onViewAs ? (
            <select className="viewas" value={role} onChange={(e) => onViewAs(e.target.value as Role)} aria-label="View the demo as">
              {(['owner', 'adult', 'kid'] as Role[]).map((r) => (
                <option key={r} value={r}>
                  View as {ROLE_LABEL[r]}
                </option>
              ))}
            </select>
          ) : (
            <span className="badge">{ROLE_LABEL[role]}</span>
          )}
          <button className="ghost" onClick={onSignOut}>
            {demo ? 'Exit demo' : 'Sign out'}
          </button>
        </div>
      </header>

      <nav className="tabs">
        <a href="#home" className={current === 'home' ? 'active' : ''}>Home</a>
        <a href="#outside" className={current === 'outside' ? 'active' : ''}>Outside lights</a>
        <a href="#usage" className={current === 'usage' ? 'active' : ''}>Power and water</a>
        <a href="#assistant" className={current === 'assistant' ? 'active' : ''}>Hayden</a>
        {canManage && <a href="#settings" className={current === 'settings' ? 'active' : ''}>Settings</a>}
      </nav>

      {current === 'outside' ? <OutsideLights entities={entities} api={api} /> : current === 'usage' ? <Usage entities={entities} /> : current === 'assistant' ? <Assistant onAsk={onAsk} demo={demo} /> : current === 'settings' ? <Settings entities={entities} api={api} myId={userId} /> : <>

      {alerts.length > 0 && (
        <section className="alerts" aria-label="Alerts">
          {alerts.slice(0, 5).map((a) => (
            <div key={a.id} className="alert">
              <div className="row-text">
                <div className="row-title">{a.title}</div>
                <div className="row-detail">
                  {a.message} <span className="when">{new Date(a.created).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })}</span>
                </div>
              </div>
              <button className="ghost small" onClick={() => void api.call('persistent_notification', 'dismiss', { notification_id: a.id })}>
                Dismiss
              </button>
            </div>
          ))}
        </section>
      )}

      <section>
        <h2>Power and water</h2>
        {summary.length ? (
          <a className="grid plain" href="#usage">
            {summary.map((s) => (
              <div key={s.entity_id} className={`tile stat ${dc(s)}`}>
                <div className="label">{name(s)}</div>
                <div className="value">
                  {s.state}
                  <span className="unit"> {unit(s)}</span>
                </div>
              </div>
            ))}
          </a>
        ) : (
          <p className="empty">No meters connected yet. <a href="#usage">See what's needed</a>.</p>
        )}
      </section>

      <section>
        <h2>Lights and switches</h2>
        {toggles.length ? (
          <div className="grid">
            {toggles.map((s) => {
              const on = s.state === 'on'
              const unavailable = s.state === 'unavailable'
              return (
                <button
                  key={s.entity_id}
                  className={`tile toggle ${on ? 'on' : ''}`}
                  disabled={unavailable}
                  aria-pressed={on}
                  onClick={() => onToggle(s.entity_id)}
                >
                  <div className="label">{name(s)}</div>
                  <div className="state">{unavailable ? 'Unavailable' : on ? 'On' : 'Off'}</div>
                </button>
              )
            })}
          </div>
        ) : (
          <p className="empty">No lights or switches added to Home Assistant yet.</p>
        )}
      </section>

      {locks.length > 0 && (
        <section>
          <h2>Doors</h2>
          <div className="grid">
            {locks.map((s) => (
              <div key={s.entity_id} className="tile">
                <div className="label">{name(s)}</div>
                <div className="state">{s.state === 'locked' ? 'Locked' : s.state === 'unlocked' ? 'Unlocked' : s.state}</div>
              </div>
            ))}
          </div>
        </section>
      )}

      {climate.length > 0 && (
        <section>
          <h2>Climate</h2>
          <div className="grid">
            {climate.map((s) => (
              <div key={s.entity_id} className="tile stat">
                <div className="label">{name(s)}</div>
                <div className="value">
                  {s.state}
                  <span className="unit"> {unit(s)}</span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section>
        <h2>Coming later</h2>
        <div className="grid">
          {(locks.length ? ['Cameras'] : ['Cameras', 'Door locks']).map((t) => (
            <div key={t} className="tile soon">
              <div className="label">{t}</div>
              <div className="state">Planned</div>
            </div>
          ))}
        </div>
      </section>
      </>}
    </div>
  )
}
