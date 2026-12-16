# Home box setup

Do these steps once the mini PC arrives. Each one only needs to be done once.

## 1. Install Home Assistant OS
1. Follow the official "Generic x86-64" guide: https://www.home-assistant.io/installation/generic-x86-64
2. Plug the box into a network port on a **Google mesh** unit (the home network where the smart devices live),
   not into the ER605 or the Nighthawk. Home Assistant can only find and control devices on its own network.
   Then open `http://homeassistant.local:8123` from a PC on the home network.
3. Create the **owner** account (this is you). Add a separate account for each family member later
   (Settings > People). Turn off "Administrator" for anyone who shouldn't change settings.

Moving from the stand-in box (ReconServerPc): on the old box, Settings > System > Backups > create a full backup and
download it. During the mini PC's onboarding, choose "Restore from backup" and upload it.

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

## 6. Voice assistant (Hayden)
The app's **Hayden** tab sends what you say or type to Home Assistant's Assist. Device commands ("turn off the
kitchen") are handled on the box; other questions go to Claude.

1. **Speech, on the box:** Add-on Store > install **Whisper** (speech to text) and **Piper** (text to speech), start both,
   and accept the integrations they offer. The N150 handles these locally.
2. **Claude:** create an API key at https://console.anthropic.com (pay as you go, usually a few dollars a month for a
   household). Settings > Devices & services > Add integration > **Anthropic**, and paste the key.
3. Settings > Voice assistants > Add assistant, and name it **Hayden**:
   - Conversation agent: Claude (Anthropic), with **Prefer handling commands locally** turned on.
   - Speech to text: Whisper. Text to speech: Piper (pick a voice you like).
   - Make it the preferred assistant.
4. In the Anthropic integration's options, allow it to **control Home Assistant** (Assist), and under
   Settings > Voice assistants > Expose, expose only the devices Hayden should control.
   Keep door locks unexposed until we add a spoken PIN for them.
5. **Room speakers:** for each Home Assistant Voice Preview Edition ($59 to $69), plug it in near the box, and Home
   Assistant finds it. Pick the Hayden assistant and a wake word ("Okay Nabu" or "Hey Jarvis"; a custom "Hey Hayden"
   is possible later but takes model training).

## 7. Alerts and family
**Phone alerts** arrive through the free Home Assistant Companion app.
1. On each phone, install **Home Assistant** (App Store or Google Play). With Tailscale on, enter the server address
   `http://hayden`, sign in with that person's own account, and allow notifications.
2. Copy `homeassistant/packages/hayden.yaml` from this repo to `\\hayden\config\packages\hayden.yaml` (make the
   `packages` folder if needed). In `configuration.yaml`, add:
   ```yaml
   homeassistant:
     packages: !include_dir_named packages
   ```
   Then restart Home Assistant.
3. Developer tools > Actions, and type `notify.mobile_app` to see each phone's name. Add the phones that should
   get alerts to the `targets:` list in `hayden.yaml`, for example `targets: [mobile_app_bruces_phone]`.
   Then Developer tools > YAML > **Scripts** to reload.
4. In HAYDEN, open **Settings**. Turn alerts on or off, set limits, and press **Send a test alert**.
   Alerts also show as banners on HAYDEN's Home tab.

**Family accounts** are Home Assistant users, so each person has their own login.
1. Home Assistant > Settings > People > **Add person**. Turn on "Allow login", choose a username, and let them set
   their own password. Leave "Administrator" off.
2. In HAYDEN > Settings > Family, pick their role:
   - **Admin**: everything, including settings and family.
   - **Adult**: uses everything, but can't change settings.
   - **Kid**: lights, usage and Hayden only. Doors, cameras, alarm and garage are hidden.
3. The Kid role hides things in HAYDEN. Real protection for door locks comes later, with a PIN on the lock itself,
   and by never exposing locks to the voice assistant.

## 8. Install the HAYDEN app
1. On a PC: `npm install && npm run build`.
2. Install the **Samba share** add-on, open `\\hayden\config`, create a `www\hayden` folder, and copy everything in `dist\` into it.
3. Open `http://hayden:8123/local/hayden/index.html` and sign in.
4. On phones, open the same address, then iPhone: Share > Add to Home Screen. Android: menu > Install app.

If Home Assistant names a sensor differently, change its id in `src/lib/meters.ts`.

## 8. House Lights (permanent WLED lights)
Install the House Lights add-on with `lights/SETUP.md`. It uses the Samba share from step 7 and the Tailscale setup from step 2.
