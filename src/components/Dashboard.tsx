import { useEffect, useState } from 'react'
import type { HassEntities, HassEntity } from 'home-assistant-js-websocket'
import { Usage } from './Usage'
import { Assistant } from './Assistant'
import { METERS } from '../lib/meters'

type Tab = 'home' | 'usage' | 'assistant'
const tabFromHash = (): Tab => (location.hash === '#usage' ? 'usage' : location.hash === '#assistant' ? 'assistant' : 'home')

type Props = {
  entities: HassEntities
  userName: string
  isAdmin: boolean
  demo: boolean
  onToggle: (entityId: string) => void
  onSignOut: () => void
  onAsk: (text: string) => Promise<string>
}

const name = (s: HassEntity) => (s.attributes.friendly_name as string) || s.entity_id
const unit = (s: HassEntity) => (s.attributes.unit_of_measurement as string) || ''
const dc = (s: HassEntity) => s.attributes.device_class as string | undefined

function greeting() {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
}

export function Dashboard({ entities, userName, isAdmin, demo, onToggle, onSignOut, onAsk }: Props) {
  const [tab, setTab] = useState<Tab>(tabFromHash)
  useEffect(() => {
    const on = () => setTab(tabFromHash())
    addEventListener('hashchange', on)
    return () => removeEventListener('hashchange', on)
  }, [])
  const all = Object.values(entities)
  const toggles = all.filter((s) => /^(light|switch|fan)\./.test(s.entity_id))
  const summary = [entities[METERS.power.now], entities[METERS.power.today], entities[METERS.water.daily]].filter(Boolean)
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
          {isAdmin && <span className="badge">Admin</span>}
          <button className="ghost" onClick={onSignOut}>
            {demo ? 'Exit demo' : 'Sign out'}
          </button>
        </div>
      </header>

      <nav className="tabs">
        <a href="#home" className={tab === 'home' ? 'active' : ''}>Home</a>
        <a href="#usage" className={tab === 'usage' ? 'active' : ''}>Power and water</a>
        <a href="#assistant" className={tab === 'assistant' ? 'active' : ''}>Hayden</a>
      </nav>

      {tab === 'usage' ? <Usage entities={entities} /> : tab === 'assistant' ? <Assistant onAsk={onAsk} demo={demo} /> : <>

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
          {['Cameras', 'Door locks'].map((t) => (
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
