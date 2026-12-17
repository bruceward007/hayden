import { useEffect, useState } from 'react'
import type { HassEntities } from 'home-assistant-js-websocket'
import type { HomeApi } from '../lib/api'

type Look = { id: string; g: string; n: string; c?: number[][]; wh?: string; fx?: string; d?: string }
type Status = {
  connected?: boolean
  error?: string | null
  bri?: number
  speed?: number
  current?: string | null
  next?: { on?: string | null; off?: string | null }
  tonight?: { look?: string; reason?: string }
  schedule?: Schedule
  needsLocation?: boolean
}
type Schedule = {
  enabled: boolean
  on: { mode: 'sunset' | 'time'; offset: number; time: string }
  off: { mode: 'time' | 'sunrise' | 'none'; time: string }
}

const GROUPS: [string, string][] = [
  ['mine', 'Yours'],
  ['holidays', 'Holidays'],
  ['seasons', 'Seasons'],
  ['white', 'Everyday white'],
]
const WHITE_RGB: Record<string, number[]> = { warm: [255, 140, 40], soft: [255, 175, 95], day: [255, 232, 210] }

const rgb = (c: number[]) => `rgb(${c[0]},${c[1]},${c[2]})`
function swatch(l: Look) {
  const cols = l.c?.length ? l.c : [WHITE_RGB[l.wh ?? 'warm'] ?? WHITE_RGB.warm]
  if (cols.length === 1) return rgb(cols[0])
  const step = 100 / cols.length
  return `linear-gradient(90deg, ${cols.map((c, i) => `${rgb(c)} ${i * step}% ${(i + 1) * step}%`).join(', ')})`
}
const clock = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : null

export function OutsideLights({ entities, api }: { entities: HassEntities; api: HomeApi }) {
  const st = entities['sensor.house_lights']
  const looks = ((entities['sensor.house_lights_looks']?.attributes.looks as Look[] | undefined) ?? []).filter((l) => l?.id)
  const s = (st?.attributes ?? {}) as Status
  const on = st?.state === 'on'
  const reachable = st && st.state !== 'unavailable' && s.connected !== false
  const [pending, setPending] = useState<string | null>(null)
  const [bri, setBri] = useState<number | null>(null)
  const [speed, setSpeed] = useState<number | null>(null)

  useEffect(() => {
    setPending(null)
  }, [s.current, st?.state])

  if (!st) {
    return (
      <section>
        <h2>Outside lights</h2>
        <p className="empty">
          The outside lights appear here once the House Lights add-on and its Home Assistant link are set up. See
          "HAYDEN app" in lights/SETUP.md.
        </p>
      </section>
    )
  }

  const current = looks.find((l) => l.id === (pending ?? s.current))
  const tonight = looks.find((l) => l.id === s.tonight?.look)
  const pct = Math.round(((bri ?? s.bri ?? 128) / 255) * 100)
  const animated = !!current?.fx

  async function pick(id: string) {
    setPending(id)
    try {
      await api.call('script', 'house_lights_look', { look: id })
    } catch {
      setPending(null)
    }
  }

  return (
    <>
      <section className="hl-hero" style={{ ['--look' as string]: current && on ? swatch(current) : 'var(--line)' }}>
        <div className="hl-strip" aria-hidden />
        <div className="hl-head">
          <div>
            <div className="label">Outside lights</div>
            <div className="hl-state">{!reachable ? 'Not reachable' : on ? current?.n ?? 'On' : 'Off'}</div>
            {!reachable && <div className="row-detail">{s.error || 'The home box can’t reach the lights controller right now.'}</div>}
          </div>
          <button
            role="switch"
            aria-checked={on}
            aria-label="Outside lights power"
            className={`switch big ${on ? 'on' : ''}`}
            disabled={!reachable}
            onClick={() => void api.call('script', 'house_lights_power', { on: !on })}
          >
            <span />
          </button>
        </div>

        <label className="slider">
          <span>Brightness</span>
          <input
            type="range"
            min={1}
            max={100}
            value={pct}
            disabled={!reachable}
            onChange={(e) => setBri(Math.round(Number(e.target.value) * 2.55))}
            onPointerUp={(e) => void api.call('script', 'house_lights_brightness', { percent: Number((e.target as HTMLInputElement).value) })}
            onKeyUp={(e) => void api.call('script', 'house_lights_brightness', { percent: Number((e.target as HTMLInputElement).value) })}
          />
          <span className="num">{pct}%</span>
        </label>
        {animated && (
          <label className="slider">
            <span>Speed</span>
            <input
              type="range"
              min={0}
              max={255}
              value={speed ?? s.speed ?? 128}
              disabled={!reachable}
              onChange={(e) => setSpeed(Number(e.target.value))}
              onPointerUp={(e) => void api.call('script', 'house_lights_speed', { speed: Number((e.target as HTMLInputElement).value) })}
              onKeyUp={(e) => void api.call('script', 'house_lights_speed', { speed: Number((e.target as HTMLInputElement).value) })}
            />
            <span className="num">{Math.round(((speed ?? s.speed ?? 128) / 255) * 100)}%</span>
          </label>
        )}

        {(s.next?.on || s.next?.off || tonight) && (
          <p className="note">
            {tonight && <>Tonight: <b>{tonight.n}</b>{s.tonight?.reason && s.tonight.reason !== 'Everyday' ? ` (${s.tonight.reason})` : ''}. </>}
            {s.next?.on && <>Next on {clock(s.next.on)}. </>}
            {s.next?.off && <>Next off {clock(s.next.off)}.</>}
          </p>
        )}
      </section>

      {s.schedule && <ScheduleCard schedule={s.schedule} needsLocation={!!s.needsLocation} next={s.next} api={api} disabled={!reachable} />}

      {GROUPS.map(([g, title]) => {
        const items = looks.filter((l) => l.g === g)
        if (!items.length) return null
        return (
          <section key={g}>
            <h2>{title}</h2>
            <div className="grid looks">
              {items.map((l) => {
                const active = l.id === (pending ?? s.current) && on
                return (
                  <button
                    key={l.id}
                    className={`tile look ${active ? 'on' : ''}`}
                    disabled={!reachable}
                    aria-pressed={active}
                    onClick={() => void pick(l.id)}
                  >
                    <span className="sw" style={{ background: swatch(l) }} aria-hidden />
                    <span className="label">{l.n}</span>
                    {l.fx && <span className="row-detail">Animated</span>}
                  </button>
                )
              })}
            </div>
          </section>
        )
      })}
      <p className="note">The holiday calendar and custom looks are set in the House Lights page in Home Assistant.</p>
    </>
  )
}

const OFFSETS = [-60, -30, -15, 0, 15, 30, 60, 90, 120]
const offsetLabel = (m: number) =>
  m === 0 ? 'Right at sunset' : `${Math.abs(m) >= 60 && Math.abs(m) % 60 === 0 ? `${Math.abs(m) / 60} hr` : `${Math.abs(m)} min`} ${m < 0 ? 'before' : 'after'} sunset`

function ScheduleCard({
  schedule,
  needsLocation,
  next,
  api,
  disabled,
}: {
  schedule: Schedule
  needsLocation: boolean
  next?: Status['next']
  api: HomeApi
  disabled: boolean
}) {
  const [draft, setDraft] = useState<Schedule>(schedule)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const key = JSON.stringify(schedule)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    setDraft(schedule)
  }, [key])
  const dirty = JSON.stringify(draft) !== key

  async function save(d: Schedule) {
    setSaving(true)
    try {
      await api.call('script', 'house_lights_schedule', {
        enabled: d.enabled,
        on_mode: d.on.mode,
        on_offset: d.on.offset,
        on_time: d.on.time,
        off_mode: d.off.mode,
        off_time: d.off.time,
      })
      setSaved(true)
      setTimeout(() => setSaved(false), 2500)
    } finally {
      setSaving(false)
    }
  }

  const offsets = OFFSETS.includes(draft.on.offset) ? OFFSETS : [...OFFSETS, draft.on.offset].sort((a, b) => a - b)

  return (
    <section>
      <h2>On and off times</h2>
      <div className="rows">
        <div className="row">
          <div className="row-text">
            <div className="row-title">Automatic on and off</div>
            <div className="row-detail">
              {draft.enabled
                ? [next?.on && `Next on ${clock(next.on)}`, next?.off && `next off ${clock(next.off)}`].filter(Boolean).join(', ') || 'On'
                : 'Off: the lights only change when someone changes them'}
            </div>
          </div>
          <button
            role="switch"
            aria-checked={draft.enabled}
            aria-label="Automatic on and off"
            className={`switch ${draft.enabled ? 'on' : ''}`}
            disabled={disabled}
            onClick={() => {
              const d = { ...draft, enabled: !draft.enabled }
              setDraft(d)
              void save(d)
            }}
          >
            <span />
          </button>
        </div>

        <div className={`row ${draft.enabled ? '' : 'off'}`}>
          <div className="row-text">
            <div className="row-title">Turn on</div>
          </div>
          <select
            aria-label="Turn on"
            value={draft.on.mode}
            disabled={disabled}
            onChange={(e) => setDraft({ ...draft, on: { ...draft.on, mode: e.target.value as Schedule['on']['mode'] } })}
          >
            <option value="sunset">At sunset</option>
            <option value="time">At a set time</option>
          </select>
          {draft.on.mode === 'sunset' ? (
            <select
              aria-label="Minutes from sunset"
              value={draft.on.offset}
              disabled={disabled}
              onChange={(e) => setDraft({ ...draft, on: { ...draft.on, offset: Number(e.target.value) } })}
            >
              {offsets.map((m) => (
                <option key={m} value={m}>
                  {offsetLabel(m)}
                </option>
              ))}
            </select>
          ) : (
            <input
              type="time"
              className="time"
              aria-label="Turn on time"
              value={draft.on.time}
              disabled={disabled}
              onChange={(e) => setDraft({ ...draft, on: { ...draft.on, time: e.target.value } })}
            />
          )}
        </div>

        <div className={`row ${draft.enabled ? '' : 'off'}`}>
          <div className="row-text">
            <div className="row-title">Turn off</div>
          </div>
          <select
            aria-label="Turn off"
            value={draft.off.mode}
            disabled={disabled}
            onChange={(e) => setDraft({ ...draft, off: { ...draft.off, mode: e.target.value as Schedule['off']['mode'] } })}
          >
            <option value="time">At a set time</option>
            <option value="sunrise">At sunrise</option>
            <option value="none">Never (stay on)</option>
          </select>
          {draft.off.mode === 'time' && (
            <input
              type="time"
              className="time"
              aria-label="Turn off time"
              value={draft.off.time}
              disabled={disabled}
              onChange={(e) => setDraft({ ...draft, off: { ...draft.off, time: e.target.value } })}
            />
          )}
        </div>
      </div>
      {needsLocation && <p className="note">Sunset times need the house location. Set it in House Lights &gt; Settings &gt; Location.</p>}
      {(dirty || saved) && (
        <div className="row-actions">
          <button disabled={disabled || saving || !dirty} onClick={() => void save(draft)}>
            {saved && !dirty ? 'Saved' : saving ? 'Saving…' : 'Save times'}
          </button>{' '}
          {dirty && (
            <button className="ghost" onClick={() => setDraft(schedule)}>
              Cancel
            </button>
          )}
        </div>
      )}
    </section>
  )
}
