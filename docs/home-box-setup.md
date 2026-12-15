# Home box setup

Do these steps once the mini PC arrives. Each one only needs to be done once.

## 1. Install Home Assistant OS
1. Follow the official "Generic x86-64" guide: https://www.home-assistant.io/installation/generic-x86-64
2. Plug the box into the router with a network cable, then open `http://homeassistant.local:8123` from a PC on the home network.
3. Create the **owner** account (this is you). Add a separate account for each family member later
   (Settings > People). Turn off "Administrator" for anyone who shouldn't change settings.

## 2. Secure remote access (Tailscale)
1. Settings > Add-ons > Add-on Store > **Tailscale** > Install > Start, then sign in to Tailscale from the add-on's web UI.
2. Install the Tailscale app on every phone and PC that should reach the home, and sign in with the **same** Tailscale account.
3. In the Tailscale admin page, rename the box to `hayden`. The app's address is then `http://hayden:8123`.
4. Do **not** open or forward any ports on the router. Nothing should be reachable from the public internet.

## 3. HACS (community add-on store)
Follow https://hacs.xyz/docs/use/ to install HACS, then restart Home Assistant.

## 4. City water numbers (Sensus Analytics)
1. HACS > three-dot menu > Custom repositories > add `https://github.com/zestysoft/sensus_analytics_integration`, category **Integration**. Install it and restart.
2. Settings > Devices & services > Add integration > **Sensus Analytics**, then enter:
   - Base URL: `https://my-salut.sensus-analytics.com/`
   - Your Sensus username and password (they stay on the home box)
   - Account number and water meter number (both are on the Sensus site or your bill)
   - Water rates from your bill, if you want cost estimates
3. The city publishes data about once a day, so new numbers show up roughly a day late. That's normal.

## 5. Live power (USB radio + Itron meter)
Hardware: an RTL-SDR USB stick (for example the RTL-SDR Blog V4) plugged into the box.

1. Settings > Add-ons > Add-on Store > install **Mosquitto broker** and start it. Accept the MQTT integration it offers.
2. Add-on Store > three-dot menu > Repositories > add `https://github.com/allangood/rtlamr2mqtt`. Install **rtlamr2mqtt**.
3. To find the meter's radio ID, first start the add-on with `listen_mode: true`, and look in its log for an SCM
   meter whose reading matches the number on the meter's display. The meter label shows `47 507 081`, which is
   usually the ID.
4. Set the add-on configuration to:
   ```yaml
   meters:
     - id: 47507081        # confirm from the log
       protocol: scm
       name: power_meter
       unit_of_measurement: kWh
       device_class: energy
       state_class: total_increasing
   ```
   Set `listen_mode` back to `false` and restart the add-on. Home Assistant gets `sensor.power_meter_reading`.
5. Add these helpers to `configuration.yaml` (File editor add-on), then restart:
   ```yaml
   utility_meter:
     electricity_today:
       source: sensor.power_meter_reading
       cycle: daily
     electricity_this_month:
       source: sensor.power_meter_reading
       cycle: monthly

   sensor:
     - platform: derivative
       source: sensor.power_meter_reading
       name: Home power
       unit_time: h
       unit: kW
       round: 2
       time_window: "00:05:00"
   ```

The gas meter also has an Itron radio module. It can be added the same way later.

## 6. Install the HAYDEN app
1. On a PC: `npm install && npm run build`.
2. Install the **Samba share** add-on, open `\\hayden\config`, create a `www\hayden` folder, and copy everything in `dist\` into it.
3. Open `http://hayden:8123/local/hayden/index.html` and sign in.
4. On phones, open the same address, then iPhone: Share > Add to Home Screen. Android: menu > Install app.

If Home Assistant names a sensor differently, change its id in `src/lib/meters.ts`.
