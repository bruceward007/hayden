/**
 * Which Home Assistant sensors feed the Usage page.
 * Change an id here if Home Assistant names a sensor differently.
 */
export const METERS = {
  water: {
    // From the Sensus Analytics integration (city water data, about a day behind).
    daily: 'sensor.sensus_analytics_daily_usage',
    lastHour: 'sensor.sensus_analytics_last_hour_usage',
    billing: 'sensor.sensus_analytics_billing_usage',
    billingCost: 'sensor.sensus_analytics_billing_cost',
    odometer: 'sensor.sensus_analytics_meter_odometer',
    lastRead: 'sensor.sensus_analytics_last_read',
  },
  power: {
    // From the USB radio reading the Itron power meter (see docs/home-box-setup.md).
    reading: 'sensor.power_meter_reading',
    now: 'sensor.home_power',
    today: 'sensor.electricity_today',
    month: 'sensor.electricity_this_month',
  },
} as const
