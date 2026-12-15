import type { HassEntities, HassEntity } from 'home-assistant-js-websocket'

const now = new Date().toISOString()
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
