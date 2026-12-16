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
3. In HAYDEN, open **Settings**. Under **Who gets alerts**, switch on the admins' phones. Turn alerts on or off,
   set limits, and press **Send a test alert**.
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

## 8. TV and voices
**Roku TV**
1. On the Roku: Settings > System > Advanced system settings > Control by mobile apps > Network access: **Default**.
   In the Google Home app, reserve the Roku's IP address.
2. Home Assistant finds the Roku by itself (Settings > Devices & services > Discovered > Roku > Add).
   If its entities aren't named `media_player.roku` and `remote.roku`, rename them to that (entity settings).
3. Copy `homeassistant/packages/hayden_tv.yaml` into `\\hayden\config\packages\` and restart.
4. Settings > Voice assistants > Expose: expose **TV - open app**, **TV - find a show or movie** and **TV - control**.
   Then: "Hayden, open Netflix on the TV", "find Bluey on the TV", "pause the TV".
   Roku doesn't let other apps pick an episode inside Netflix or Disney+, so sometimes it lands on the show's page
   and you press OK once.

**Changing Hayden's voice**
1. Copy the folder `homeassistant/custom_components/hayden_voice` to `\\hayden\config\custom_components\hayden_voice`.
2. Copy `homeassistant/packages/hayden_voices.yaml` into `\\hayden\config\packages\`.
3. Add one line to `configuration.yaml`: `hayden_voice:` and restart.
4. Say "Hayden, change your voice to British man", or pick a voice in HAYDEN > Settings > Hayden voice.
   Piper downloads each voice the first time it's used, so the first reply in a new voice takes a few seconds.

## 9. Voice requests to change the app
Say: **"Access code 4 8 2 7, project request: add a garage door button to the home screen."**
Hayden checks the code and sends the request to GitHub, where Claude builds it as a pull request.
**Nothing changes until you approve (merge) it** in the GitHub app on your phone. The home box then installs it
by itself and sends the admins an alert. Three wrong codes lock voice requests for an hour and alert the admins.

One-time setup:
1. **Anthropic key for GitHub:** create a key at https://console.anthropic.com. In GitHub, open the hayden repo >
   Settings > Secrets and variables > Actions > New repository secret, named `ANTHROPIC_API_KEY`.
2. **Label:** in the repo, Issues > Labels > New label, named `hayden-voice`.
3. **Token for the home box:** GitHub > Settings > Developer settings > Fine-grained tokens > Generate.
   Repository access: only `hayden`. Permissions: **Issues: Read and write**, **Contents: Read-only**. Nothing else.
   - In `\\hayden\config\secrets.yaml` add: `github_issue_auth: "Bearer PASTE_TOKEN"`
   - Create the file `\\hayden\config\.hayden_github_token` containing only the token.
4. Copy `homeassistant/packages/hayden_voice_requests.yaml` into `\\hayden\config\packages\` and restart.
5. In HAYDEN > Settings > Hayden voice, set the **voice access code** (4 to 8 digits).
6. Get the GitHub app on your phone and turn on notifications, so you see each pull request to approve.

Good to know:
- Pick a code you don't use anywhere else, and change it if guests overhear it. Any Home Assistant user can see the
  code in Home Assistant's settings, so the approval on GitHub is the real lock.
- To stop automatic installs, switch off "Install approved changes automatically" in HAYDEN > Settings.
- The previous app version is kept as `www/hayden.old` in case you need to roll back.

## 10. Install the HAYDEN app
1. On a PC: `npm install && npm run build`.
2. Install the **Samba share** add-on, open `\\hayden\config`, create a `www\hayden` folder, and copy everything in `dist\` into it.
3. Open `http://hayden:8123/local/hayden/index.html` and sign in.
4. On phones, open the same address, then iPhone: Share > Add to Home Screen. Android: menu > Install app.

If Home Assistant names a sensor differently, change its id in `src/lib/meters.ts`.

## 8. House Lights (permanent WLED lights)
Install the House Lights add-on with `lights/SETUP.md`. It uses the Samba share from step 7 and the Tailscale setup from step 2.
