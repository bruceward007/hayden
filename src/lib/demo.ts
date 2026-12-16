import type { HassEntities, HassEntity } from 'home-assistant-js-websocket'
import { DEMO_LOOKS } from './demoLooks'

const now = new Date().toISOString()
function tonightAt(h: number, m: number) {
  const d = new Date()
  d.setHours(h, m, 0, 0)
  if (d.getTime() < Date.now()) d.setDate(d.getDate() + 1)
  return d.toISOString()
}
const ctx = { id: 'demo', parent_id: null, user_id: null }

function e(entity_id: string, state: string, attributes: Record<string, unknown> = {}): HassEntity {
  return { entity_id, state, attributes, last_changed: now, last_updated: now, context: ctx }
}

/** Sample devices so the app can be previewed before the home box exists. */
export const demoEntities: HassEntities = Object.fromEntries(
  [
    e('light.living_room', 'on', { friendly_name: 'Living room' }),
    e('light.kitchen', 'off', { friendly_name: 'Kitchen' }),
    e('light.porch', 'off', { friendly_name: 'Front porch' }),
    e('switch.garage_heater', 'off', { friendly_name: 'Garage heater' }),
    e('sensor.indoor_temperature', '70.4', { friendly_name: 'Indoor temperature', unit_of_measurement: '°F', device_class: 'temperature' }),
    e('sensor.outdoor_temperature', '34.1', { friendly_name: 'Outdoor temperature', unit_of_measurement: '°F', device_class: 'temperature' }),
    e('sensor.power_meter_reading', '48213.4', { friendly_name: 'Power meter reading', unit_of_measurement: 'kWh', device_class: 'energy' }),
    e('sensor.home_power', '1.84', { friendly_name: 'Power now', unit_of_measurement: 'kW', device_class: 'power' }),
    e('sensor.electricity_today', '23.6', { friendly_name: 'Electricity today', unit_of_measurement: 'kWh', device_class: 'energy' }),
    e('sensor.electricity_this_month', '412', { friendly_name: 'Electricity this month', unit_of_measurement: 'kWh', device_class: 'energy' }),
    e('sensor.sensus_analytics_daily_usage', '186', { friendly_name: 'Water yesterday', unit_of_measurement: 'gal', device_class: 'water' }),
    e('sensor.sensus_analytics_last_hour_usage', '9', { friendly_name: 'Water last hour', unit_of_measurement: 'gal', device_class: 'water' }),
    e('sensor.sensus_analytics_billing_usage', '3420', { friendly_name: 'Water this billing period', unit_of_measurement: 'gal', device_class: 'water' }),
    e('sensor.sensus_analytics_billing_cost', '38.75', { friendly_name: 'Water cost this period', unit_of_measurement: 'USD' }),
    e('sensor.sensus_analytics_meter_odometer', '1284500', { friendly_name: 'Water meter reading', unit_of_measurement: 'gal', device_class: 'water' }),
    e('sensor.sensus_analytics_last_read', new Date(Date.now() - 20 * 3600e3).toISOString(), { friendly_name: 'Last city reading', device_class: 'timestamp' }),
    e('input_text.hayden_kids', '', { friendly_name: 'HAYDEN kids' }),
    e('input_text.hayden_alert_phones', 'mobile_app_bruces_phone,mobile_app_leisas_phone,mobile_app_haydens_phone', { friendly_name: 'HAYDEN alert phones' }),
    e('input_boolean.hayden_alert_power_high', 'on', { friendly_name: 'Alert when power use is high' }),
    e('input_boolean.hayden_alert_power_daily', 'off', { friendly_name: 'Alert when daily electricity is high' }),
    e('input_boolean.hayden_alert_water_daily', 'on', { friendly_name: 'Alert when daily water use is high' }),
    e('input_boolean.hayden_alert_lights_late', 'on', { friendly_name: 'Alert when lights are left on late' }),
    e('input_boolean.hayden_alert_meter_stale', 'on', { friendly_name: 'Alert when city water data stops updating' }),
    e('input_number.hayden_power_high_kw', '8.0', { friendly_name: 'High power limit', min: 1, max: 30, step: 0.5, unit_of_measurement: 'kW' }),
    e('input_number.hayden_power_daily_kwh', '40.0', { friendly_name: 'Daily electricity limit', min: 5, max: 200, step: 1, unit_of_measurement: 'kWh' }),
    e('input_number.hayden_water_daily_gal', '400.0', { friendly_name: 'Daily water limit', min: 50, max: 2000, step: 10, unit_of_measurement: 'gal' }),
    e('input_datetime.hayden_lights_late_time', '23:00:00', { friendly_name: 'Lights left on check time', has_date: false, has_time: true }),
    e('lock.front_door', 'locked', { friendly_name: 'Front door' }),
    e('sensor.house_lights', 'on', {
      friendly_name: 'House lights', connected: true, bri: 160, speed: 128, current: 'h-xmas',
      tonight: { look: 'h-xmas', reason: 'Christmas' },
      next: { on: tonightAt(17, 9), off: tonightAt(23, 0) },
      schedule: { enabled: true, on: { mode: 'sunset', offset: 0, time: '17:30' }, off: { mode: 'time', time: '23:00' } },
      needsLocation: false,
    }),
    e('sensor.house_lights_looks', String(DEMO_LOOKS.length), { friendly_name: 'House lights looks', looks: DEMO_LOOKS }),
  ].map((x) => [x.entity_id, x]),
)

/** A tiny stand-in for the real assistant, so the demo can be tried without a home box. */
export function demoAsk(text: string, entities: HassEntities): { reply: string; toggle?: string } {
  const t = text.toLowerCase()
  const lights = Object.values(entities).filter((s) => /^(light|switch)\./.test(s.entity_id))
  const target = lights.find((s) => t.includes(String(s.attributes.friendly_name).toLowerCase()))
  const wantsOn = /\bon\b/.test(t)
  const wantsOff = /\boff\b/.test(t)
  if (target && (wantsOn || wantsOff)) {
    const name = String(target.attributes.friendly_name)
    const isOn = target.state === 'on'
    if (isOn === wantsOn) return { reply: `${name} is already ${wantsOn ? 'on' : 'off'}.` }
    return { reply: `Turned ${wantsOn ? 'on' : 'off'} ${name}.`, toggle: target.entity_id }
  }
  if (t.includes('power') || t.includes('electric')) {
    const now = entities['sensor.home_power']?.state
    const today = entities['sensor.electricity_today']?.state
    return { reply: `The house is using ${now} kilowatts right now, and ${today} kilowatt hours so far today.` }
  }
  if (t.includes('water')) {
    const day = entities['sensor.sensus_analytics_daily_usage']?.state
    return { reply: `The city's latest full day shows ${day} gallons of water.` }
  }
  if (t.includes('temperature') || t.includes('cold') || t.includes('warm')) {
    return { reply: `It's ${entities['sensor.indoor_temperature']?.state}° inside and ${entities['sensor.outdoor_temperature']?.state}° outside.` }
  }
  return {
    reply:
      'In the demo I only know lights, power, water and temperature. Once the home box is set up, Claude will answer anything, like the weather or a recipe.',
  }
}
