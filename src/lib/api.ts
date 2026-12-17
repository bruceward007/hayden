import { callService, getServices, type Connection, type HassEntities, type HassEntity } from 'home-assistant-js-websocket'

export type FamilyUser = {
  id: string
  name: string
  is_owner: boolean
  is_active: boolean
  system_generated: boolean
  group_ids: string[]
}

export type HomeAlert = { id: string; title: string; message: string; created: string }

/** What the app's screens need from the house. One version talks to Home Assistant, the other powers the demo. */
export type HomeApi = {
  call(domain: string, service: string, data?: Record<string, unknown>): Promise<void>
  listUsers(): Promise<FamilyUser[]>
  setAdmin(userId: string, admin: boolean): Promise<void>
  watchAlerts(cb: (alerts: HomeAlert[]) => void): () => void
  /** Phones with the Home Assistant app, as notify service names (mobile_app_...). */
  listPhones(): Promise<string[]>
  peopleUrl: string | null
}

type PNEvent = {
  type: 'current' | 'added' | 'updated' | 'removed'
  notifications: Record<string, { notification_id: string; title: string | null; message: string; created_at: string }>
}

export function haApi(conn: Connection, hassUrl: string): HomeApi {
  return {
    async call(domain, service, data) {
      await callService(conn, domain, service, data)
    },
    async listUsers() {
      return conn.sendMessagePromise<FamilyUser[]>({ type: 'config/auth/list' })
    },
    async setAdmin(userId, admin) {
      await conn.sendMessagePromise({
        type: 'config/auth/update',
        user_id: userId,
        group_ids: [admin ? 'system-admin' : 'system-users'],
      })
    },
    watchAlerts(cb) {
      const all = new Map<string, HomeAlert>()
      const unsub = conn.subscribeMessage<PNEvent>(
        (ev) => {
          if (ev.type === 'current') all.clear()
          for (const n of Object.values(ev.notifications)) {
            if (ev.type === 'removed') all.delete(n.notification_id)
            else if (n.notification_id.startsWith('hayden_'))
              all.set(n.notification_id, { id: n.notification_id, title: n.title ?? 'Alert', message: n.message, created: n.created_at })
          }
          cb([...all.values()].sort((a, b) => b.created.localeCompare(a.created)))
        },
        { type: 'persistent_notification/subscribe' },
      )
      return () => void unsub.then((u) => u())
    },
    async listPhones() {
      const services = await getServices(conn)
      return Object.keys(services.notify ?? {}).filter((s) => s.startsWith('mobile_app_')).sort()
    },
    peopleUrl: `${hassUrl}/config/person`,
  }
}

/** Demo version: changes the sample entities in memory. */
export function demoApi(
  getEntities: () => HassEntities,
  setEntities: (e: HassEntities) => void,
): HomeApi {
  let users: FamilyUser[] = [
    { id: 'u1', name: 'Bruce', is_owner: true, is_active: true, system_generated: false, group_ids: ['system-admin'] },
    { id: 'u2', name: 'Leisa', is_owner: false, is_active: true, system_generated: false, group_ids: ['system-admin'] },
    { id: 'u3', name: 'Hayden', is_owner: false, is_active: true, system_generated: false, group_ids: ['system-admin'] },
    { id: 'u4', name: 'Megan', is_owner: false, is_active: true, system_generated: false, group_ids: ['system-users'] },
  ]
  let alerts: HomeAlert[] = [
    {
      id: 'hayden_demo1',
      title: 'Lights still on',
      message: 'Still on: Living room.',
      created: new Date(Date.now() - 9 * 3600e3).toISOString(),
    },
  ]
  const listeners = new Set<(a: HomeAlert[]) => void>()
  const emit = () => listeners.forEach((l) => l(alerts))

  const set = (id: string, patch: Partial<HassEntity>) => {
    const e = getEntities()
    if (e[id]) setEntities({ ...e, [id]: { ...e[id], ...patch } })
  }
  return {
    async call(domain, service, data = {}) {
      const id = data.entity_id as string
      const cur = getEntities()[id]?.state
      if (service === 'turn_on') set(id, { state: 'on' })
      else if (service === 'turn_off') set(id, { state: 'off' })
      else if (service === 'toggle') set(id, { state: cur === 'on' ? 'off' : 'on' })
      else if (service === 'set_value') set(id, { state: String(data.value) })
      else if (service === 'select_option') set(id, { state: String(data.option) })
      else if (service === 'set_datetime') set(id, { state: String(data.time) })
      else if (domain === 'script' && service.startsWith('house_lights_')) {
        const hl = getEntities()['sensor.house_lights']
        if (!hl) return
        const a = { ...hl.attributes }
        let st = hl.state
        if (service === 'house_lights_look') { a.current = data.look; st = 'on' }
        if (service === 'house_lights_power') st = data.on === 'toggle' ? (st === 'on' ? 'off' : 'on') : data.on ? 'on' : 'off'
        if (service === 'house_lights_brightness') a.bri = Math.round(Math.min(255, Math.max(1, Number(data.percent) * 2.55)))
        if (service === 'house_lights_speed') a.speed = Number(data.speed)
        if (service === 'house_lights_schedule')
          a.schedule = {
            enabled: !!data.enabled,
            on: { mode: data.on_mode, offset: Number(data.on_offset), time: data.on_time },
            off: { mode: data.off_mode, time: data.off_time },
          }
        set('sensor.house_lights', { state: st, attributes: a })
      } else if (domain === 'script' && service === 'hayden_notify') {
        alerts = [{ id: `hayden_${Date.now()}`, title: String(data.title), message: String(data.message), created: new Date().toISOString() }, ...alerts]
        emit()
      } else if (domain === 'persistent_notification' && service === 'dismiss') {
        alerts = alerts.filter((a) => a.id !== data.notification_id)
        emit()
      }
    },
    async listUsers() {
      return users
    },
    async setAdmin(userId, admin) {
      users = users.map((u) => (u.id === userId ? { ...u, group_ids: [admin ? 'system-admin' : 'system-users'] } : u))
    },
    watchAlerts(cb) {
      listeners.add(cb)
      cb(alerts)
      return () => {
        listeners.delete(cb)
      }
    },
    async listPhones() {
      return ['mobile_app_bruces_phone', 'mobile_app_leisas_phone', 'mobile_app_haydens_phone', 'mobile_app_megans_phone']
    },
    peopleUrl: null,
  }
}
