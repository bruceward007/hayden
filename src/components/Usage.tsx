import type { HassEntities, HassEntity } from 'home-assistant-js-websocket'
import { METERS } from '../lib/meters'

const fmt = (s: HassEntity | undefined, digits = 1) => {
  if (!s || ['unknown', 'unavailable'].includes(s.state)) return '—'
  const n = Number(s.state)
  return Number.isFinite(n) ? n.toLocaleString(undefined, { maximumFractionDigits: digits }) : s.state
}
const unit = (s: HassEntity | undefined, fallback = '') => (s?.attributes.unit_of_measurement as string) || fallback

function ago(iso: string | undefined) {
  if (!iso) return null
  const t = Date.parse(iso)
  if (!Number.isFinite(t)) return null
  const h = Math.round((Date.now() - t) / 3600e3)
  return h < 1 ? 'less than an hour ago' : h < 48 ? `${h} hours ago` : `${Math.round(h / 24)} days ago`
}

function Stat({ label, s, big, kind, money, digits }: { label: string; s?: HassEntity; big?: boolean; kind: 'power' | 'water'; money?: boolean; digits?: number }) {
  return (
    <div className={`tile stat ${kind} ${big ? 'big' : ''}`}>
      <div className="label">{label}</div>
      <div className="value">
        {money && s ? '$' : ''}
        {fmt(s, money ? 2 : digits)}
        {!money && <span className="unit"> {unit(s)}</span>}
      </div>
    </div>
  )
}

export function Usage({ entities }: { entities: HassEntities }) {
  const w = METERS.water
  const p = METERS.power
  const get = (id: string) => entities[id] as HassEntity | undefined
  const hasWater = Object.values(w).some((id) => get(id))
  const hasPower = Object.values(p).some((id) => get(id))
  const lastRead = ago(get(w.lastRead)?.state)

  return (
    <>
      <section>
        <h2>Power</h2>
        {hasPower ? (
          <>
            <div className="grid">
              <Stat kind="power" big label="Using right now" s={get(p.now)} digits={2} />
              <Stat kind="power" label="Today" s={get(p.today)} />
              <Stat kind="power" label="This month" s={get(p.month)} digits={0} />
              <Stat kind="power" label="Meter reading" s={get(p.reading)} />
            </div>
            <p className="note">Read live by radio from your Itron power meter, the same meter the city bills from.</p>
          </>
        ) : (
          <p className="empty">Power appears here once the USB radio is plugged into the home box.</p>
        )}
      </section>

      <section>
        <h2>Water (Salem City)</h2>
        {hasWater ? (
          <>
            <div className="grid">
              <Stat kind="water" big label="Last full day" s={get(w.daily)} digits={0} />
              <Stat kind="water" label="Latest hour" s={get(w.lastHour)} digits={0} />
              <Stat kind="water" label="This billing period" s={get(w.billing)} digits={0} />
              <Stat kind="water" money label="Cost this period" s={get(w.billingCost)} />
              <Stat kind="water" label="Meter reading" s={get(w.odometer)} digits={0} />
            </div>
            <p className="note">
              Official city numbers from Sensus. The city sends them about once a day
              {lastRead ? `; the last reading arrived ${lastRead}` : ''}.
            </p>
          </>
        ) : (
          <p className="empty">Water appears here once the Sensus Analytics integration is set up on the home box.</p>
        )}
      </section>
    </>
  )
}
