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
    e('sensor.home_power', '1.84', { friendly_name: 'Home power now', unit_of_measurement: 'kW', device_class: 'power' }),
    e('sensor.electricity_today', '23.6', { friendly_name: 'Electricity today', unit_of_measurement: 'kWh', device_class: 'energy' }),
    e('sensor.water_today', '142', { friendly_name: 'Water today', unit_of_measurement: 'gal', device_class: 'water' }),
  ].map((x) => [x.entity_id, x]),
)
