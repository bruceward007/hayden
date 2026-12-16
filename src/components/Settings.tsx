import { useEffect, useState } from 'react'
import type { HassEntities } from 'home-assistant-js-websocket'
import type { FamilyUser, HomeApi } from '../lib/api'
import { KIDS_ENTITY, kidIds, ROLE_HELP, ROLE_LABEL, roleOf, type Role } from '../lib/roles'

type Limit = { entity: string; kind: 'number' | 'time' }
const ALERTS: { toggle: string; title: string; detail: string; limit?: Limit }[] = [
  { toggle: 'input_boolean.hayden_alert_power_high', title: 'High power use', detail: 'Power stays above this for 10 minutes', limit: { entity: 'input_number.hayden_power_high_kw', kind: 'number' } },
  { toggle: 'input_boolean.hayden_alert_power_daily', title: 'Big electricity day', detail: "Today's electricity passes this", limit: { entity: 'input_number.hayden_power_daily_kwh', kind: 'number' } },
  { toggle: 'input_boolean.hayden_alert_water_daily', title: 'High water use', detail: "The city's daily water total passes this", limit: { entity: 'input_number.hayden_water_daily_gal', kind: 'number' } },
  { toggle: 'input_boolean.hayden_alert_lights_late', title: 'Lights left on', detail: 'Any light still on at this time', limit: { entity: 'input_datetime.hayden_lights_late_time', kind: 'time' } },
  { toggle: 'input_boolean.hayden_alert_meter_stale', title: 'Water data stopped', detail: 'No new city water reading for 2 days' },
]

type Props = { entities: HassEntities; api: HomeApi; myId: string | null }

export function Settings({ entities, api, myId }: Props) {
  const installed = ALERTS.some((a) => entities[a.toggle])
  const [sent, setSent] = useState(false)

  return (
    <>
      <section>
        <h2>Alerts</h2>
        {!installed ? (
          <p className="empty">
            Alerts need the HAYDEN package on the home box. See "Alerts and family" in the setup guide.
          </p>
        ) : (
          <>
            <div className="rows">
              {ALERTS.map((a) => (
                <AlertRow key={a.toggle} alert={a} entities={entities} api={api} />
              ))}
            </div>
            <div className="row-actions">
              <button
                className="ghost"
                onClick={async () => {
                  await api.call('script', 'hayden_notify', { title: 'Test alert', message: 'HAYDEN alerts are working.' })
                  setSent(true)
                  setTimeout(() => setSent(false), 3000)
                }}
              >
                {sent ? 'Sent' : 'Send a test alert'}
              </button>
            </div>
          </>
        )}
      </section>

      {installed && <Phones entities={entities} api={api} />}

      <VoiceSettings entities={entities} api={api} />

      <Family entities={entities} api={api} myId={myId} />
    </>
  )
}

function AlertRow({ alert, entities, api }: { alert: (typeof ALERTS)[number]; entities: HassEntities; api: HomeApi }) {
  const t = entities[alert.toggle]
  const limit = alert.limit ? entities[alert.limit.entity] : undefined
  const on = t?.state === 'on'
  const [draft, setDraft] = useState<string | null>(null)
  if (!t) return null
  const unit = (limit?.attributes.unit_of_measurement as string) ?? ''

  function save(v: string) {
    setDraft(null)
    if (!alert.limit || v === '' || v === limit?.state) return
    if (alert.limit.kind === 'time') void api.call('input_datetime', 'set_datetime', { entity_id: alert.limit.entity, time: v.length === 5 ? `${v}:00` : v })
    else void api.call('input_number', 'set_value', { entity_id: alert.limit.entity, value: Number(v) })
  }

  return (
    <div className={`row ${on ? '' : 'off'}`}>
      <div className="row-text">
        <div className="row-title">{alert.title}</div>
        <div className="row-detail">{alert.detail}</div>
      </div>
      {limit && (
        <label className="limit">
          <input
            type={alert.limit!.kind === 'time' ? 'time' : 'number'}
            min={limit.attributes.min as number | undefined}
            max={limit.attributes.max as number | undefined}
            step={limit.attributes.step as number | undefined}
            value={draft ?? (alert.limit!.kind === 'time' ? limit.state.slice(0, 5) : String(Number(limit.state)))}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={(e) => save(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
            aria-label={`${alert.title} limit`}
          />
          {unit && <span className="unit">{unit}</span>}
        </label>
      )}
      <button
        role="switch"
        aria-checked={on}
        aria-label={alert.title}
        className={`switch ${on ? 'on' : ''}`}
        onClick={() => void api.call('input_boolean', 'toggle', { entity_id: alert.toggle })}
      >
        <span />
      </button>
    </div>
  )
}

function Family({ entities, api, myId }: Props) {
  const [users, setUsers] = useState<FamilyUser[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function load() {
    try {
      const all = await api.listUsers()
      setUsers(all.filter((u) => !u.system_generated && u.is_active))
    } catch {
      setError('Only admins can see the family list.')
    }
  }
  useEffect(() => {
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api])

  async function setRole(u: FamilyUser, role: Role) {
    const kids = new Set(kidIds(entities))
    if (role === 'kid') kids.add(u.id)
    else kids.delete(u.id)
    await api.setAdmin(u.id, role === 'admin')
    if (entities[KIDS_ENTITY]) await api.call('input_text', 'set_value', { entity_id: KIDS_ENTITY, value: [...kids].join(',') })
    await load()
  }

  return (
    <section>
      <h2>Family</h2>
      {error && <p className="empty">{error}</p>}
      {users && (
        <div className="rows">
          {users.map((u) => {
            const role = roleOf(u, entities)
            const fixed = u.is_owner || u.id === myId
            return (
              <div key={u.id} className="row">
                <div className="avatar" aria-hidden>
                  {u.name.slice(0, 1).toUpperCase()}
                </div>
                <div className="row-text">
                  <div className="row-title">
                    {u.name}
                    {u.id === myId && <span className="muted"> (you)</span>}
                  </div>
                  <div className="row-detail">{ROLE_HELP[role]}</div>
                </div>
                {fixed ? (
                  <span className="badge">{ROLE_LABEL[role]}</span>
                ) : (
                  <select value={role} onChange={(e) => void setRole(u, e.target.value as Role)} aria-label={`${u.name}'s role`}>
                    {(['admin', 'adult', 'kid'] as Role[]).map((r) => (
                      <option key={r} value={r} disabled={r === 'kid' && !entities[KIDS_ENTITY]}>
                        {ROLE_LABEL[r]}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )
          })}
        </div>
      )}
      <p className="note">
        To add someone, create them in Home Assistant under People with "Allow login" on, then set their role here.
        {api.peopleUrl && (
          <>
            {' '}
            <a href={api.peopleUrl} target="_blank" rel="noreferrer">
              Open People
            </a>
          </>
        )}
      </p>
    </section>
  )
}

const PHONES_ENTITY = 'input_text.hayden_alert_phones'
const phoneLabel = (svc: string) =>
  svc.replace(/^mobile_app_/, '').split('_').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')

function Phones({ entities, api }: { entities: HassEntities; api: HomeApi }) {
  const [phones, setPhones] = useState<string[] | null>(null)
  useEffect(() => {
    api.listPhones().then(setPhones, () => setPhones([]))
  }, [api])
  if (!entities[PHONES_ENTITY]) return null
  const chosen = new Set(
    (entities[PHONES_ENTITY].state ?? '').split(',').map((s) => s.trim()).filter((s) => s.startsWith('mobile_app_')),
  )

  function flip(svc: string) {
    const next = new Set(chosen)
    if (next.has(svc)) next.delete(svc)
    else next.add(svc)
    void api.call('input_text', 'set_value', { entity_id: PHONES_ENTITY, value: [...next].join(',') })
  }

  return (
    <section>
      <h2>Who gets alerts</h2>
      {phones === null ? null : phones.length === 0 ? (
        <p className="empty">
          No phones yet. Install the Home Assistant app on a phone and sign in, and it will appear here.
        </p>
      ) : (
        <div className="rows">
          {phones.map((svc) => (
            <div key={svc} className="row">
              <div className="row-text">
                <div className="row-title">{phoneLabel(svc)}</div>
              </div>
              <button
                role="switch"
                aria-checked={chosen.has(svc)}
                aria-label={`Send alerts to ${phoneLabel(svc)}`}
                className={`switch ${chosen.has(svc) ? 'on' : ''}`}
                onClick={() => flip(svc)}
              >
                <span />
              </button>
            </div>
          ))}
        </div>
      )}
      <p className="note">Alerts go to admins' phones. Every alert also shows on HAYDEN's Home tab.</p>
    </section>
  )
}

function VoiceSettings({ entities, api }: { entities: HassEntities; api: HomeApi }) {
  const voice = entities['input_select.hayden_voice']
  const code = entities['input_text.hayden_voice_code']
  const auto = entities['input_boolean.hayden_auto_update']
  const installedVersion = entities['input_text.hayden_installed_version']?.state
  const [draft, setDraft] = useState('')
  const [msg, setMsg] = useState<string | null>(null)
  if (!voice && !code) return null
  const options = (voice?.attributes.options as string[] | undefined) ?? []
  const label = (o: string) => o.split('|')[0].trim()
  const hasCode = (code?.state ?? '').replace(/\D/g, '').length >= 4

  async function saveCode() {
    const digits = draft.replace(/\D/g, '')
    if (digits.length < 4 || digits.length > 8) return setMsg('Use 4 to 8 digits.')
    await api.call('input_text', 'set_value', { entity_id: 'input_text.hayden_voice_code', value: digits })
    setDraft('')
    setMsg('Access code saved.')
    setTimeout(() => setMsg(null), 3000)
  }

  return (
    <section>
      <h2>Hayden voice</h2>
      <div className="rows">
        {voice && (
          <div className="row">
            <div className="row-text">
              <div className="row-title">Hayden's voice</div>
              <div className="row-detail">Or say "Hayden, change your voice to British man"</div>
            </div>
            <select
              aria-label="Hayden's voice"
              value={voice.state}
              onChange={(e) => void api.call('input_select', 'select_option', { entity_id: voice.entity_id, option: e.target.value })}
            >
              {options.map((o) => (
                <option key={o} value={o}>
                  {label(o)}
                </option>
              ))}
            </select>
          </div>
        )}
        {code && (
          <div className="row">
            <div className="row-text">
              <div className="row-title">Voice access code</div>
              <div className="row-detail">
                {hasCode ? 'Set. ' : 'Not set. '}Say "Access code 1 2 3 4, project request: …" to ask for an app change. You approve each one on GitHub.
              </div>
            </div>
            <input
              className="time"
              type="password"
              inputMode="numeric"
              autoComplete="off"
              placeholder={hasCode ? 'New code' : '4 to 8 digits'}
              aria-label="New voice access code"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && void saveCode()}
            />
            <button className="ghost small" disabled={!draft} onClick={() => void saveCode()}>
              Save
            </button>
          </div>
        )}
        {auto && (
          <div className="row">
            <div className="row-text">
              <div className="row-title">Install approved changes automatically</div>
              <div className="row-detail">
                After you approve a change on GitHub, the home box installs it within about 10 minutes.
                {installedVersion && installedVersion !== 'unknown' ? ` Installed version ${installedVersion.slice(0, 7)}.` : ''}
              </div>
            </div>
            <button
              role="switch"
              aria-checked={auto.state === 'on'}
              aria-label="Install approved changes automatically"
              className={`switch ${auto.state === 'on' ? 'on' : ''}`}
              onClick={() => void api.call('input_boolean', 'toggle', { entity_id: auto.entity_id })}
            >
              <span />
            </button>
          </div>
        )}
      </div>
      {msg && <p className="note">{msg}</p>}
    </section>
  )
}
