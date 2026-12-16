# House Lights: setup

Your permanent lights are run by a **QuinLED-ESP32** board running WLED (on the red Homelights board).
**House Lights** is a friendlier phone app for them, with holiday and season looks, white lighting,
a sunset-to-bedtime schedule and a holiday calendar that switches looks on its own.

It runs as a **Home Assistant add-on on the HAYDEN home box**, so it shares the box, the backups and the
Tailscale connection with the rest of HAYDEN.

```
Phone (anywhere) ──Tailscale, encrypted──▶ Home box: House Lights add-on ──home Wi-Fi──▶ WLED ESP32 ──▶ lights
HAYDEN app / Home Assistant / voice ──────▶ House Lights add-on (private key)
```

Nothing is opened on your router. WLED itself has no real password, so it stays on the home network
and only the home box talks to it.

## 1. Before you start
- Home Assistant and Tailscale set up on the box (docs/home-box-setup.md, steps 1 and 2).
- The WLED controller's address, like `192.168.1.50`. In the WLED or WLED+ app, open the device and look at its IP.
  Your router's device list works too.
- In your router, give the controller a **reserved (static) IP** so the address never changes.

## 2. Install the add-on
1. Install the **Samba share** add-on if it isn't installed yet (docs/home-box-setup.md, step 7).
2. On a PC, open `\\hayden\addons` and copy the whole `lights/house_lights` folder from this repo into it,
   so you have `\\hayden\addons\house_lights\config.yaml`.
3. In Home Assistant: **Settings > Add-ons > Add-on Store**, three-dot menu > **Check for updates**.
   **House Lights** appears under **Local add-ons**. Open it, tap **Install**, then turn on
   **Start on boot**, **Watchdog** and **Show in sidebar**, and tap **Start**.

## 3. First run
1. Open **House Lights** from the Home Assistant sidebar (or `http://hayden:8080` on a phone).
2. **Create the household passcode**, 6+ characters. Family types it once per phone.
3. **Settings > WLED address**: enter the controller's IP and tap Save. The top of the app shows the
   controller's name and LED count.
4. **Settings > Location**: enter your latitude and longitude so sunset times are right
   (Salem is about `40.05`, `-111.67`). In Maps, press and hold on your house to see exact numbers.
5. Tap a few looks. If red-green patterns look too busy, use **Settings > LEDs per color**.

## 4. Turn off the old schedules
Turn off any timers in WLED (**Config > Time & Macros**) and in the WLED+ app, so they don't fight
House Lights. Its schedule is now in charge.

## 5. Phones, at home and away
1. Each phone already has Tailscale from the HAYDEN setup. Leave it switched on.
2. Open `http://hayden:8080` in Safari or Chrome and sign in with the household passcode.
3. iPhone: **Share > Add to Home Screen**. Android: menu > **Install app**. It now opens like an app.

The traffic is encrypted by Tailscale end to end. **Never** forward a router port to the box or to WLED.

## 6. Lock down WLED
- In WLED, open **Config > Security & Updates**, set a **Settings PIN**, and turn on **OTA lock**.
- Don't use any "cloud" or remote-access feature on the controller itself.
- Home Assistant will also offer to add the WLED controller on its own. That's fine and gives HAYDEN a
  plain on/off light, but let House Lights do the scheduling.

## 7. HAYDEN app and voice
HAYDEN's **Outside lights** tab and the Hayden voice assistant control the lights through Home Assistant,
so the House Lights key stays on the home box and never reaches a phone.

1. Get the private key in House Lights under **Settings > HAYDEN connection > Show**.
2. Open `\\hayden\config\secrets.yaml` in Notepad and add this line, with the word `Bearer` in front of the key:
   ```yaml
   house_lights_key: "Bearer PASTE_KEY_HERE"
   ```
3. Copy `homeassistant/packages/house_lights.yaml` from this repo into `\\hayden\config\packages\`
   (the same folder as `hayden.yaml`; the `packages:` line in `configuration.yaml` is already there from the HAYDEN alerts setup).
4. Developer tools > YAML > **Check configuration**, then **Restart**.
5. Open HAYDEN > **Outside lights**. You'll see on/off, brightness, tonight's look and every look to tap.
6. **Voice:** Settings > Voice assistants > Expose, and expose the scripts **Outside lights - set look** and
   **Outside lights - on or off** (and brightness, if you like). Then you can say "Hey Jarvis, put the outside lights
   on Christmas" or "turn off the outside lights".

The package adds `sensor.house_lights` (on/off plus look, brightness and schedule), `sensor.house_lights_looks`,
and the scripts `script.house_lights_look` (a look id or name), `script.house_lights_power` (`true`, `false` or
`toggle`), `script.house_lights_brightness` (percent) and `script.house_lights_speed`. Automations can use them too.

API (all calls need the key as `Authorization: Bearer <key>`):

| Call | Body | Does |
|---|---|---|
| `GET /api/status` | | On/off, brightness, current look, connection, next on/off, tonight's look |
| `GET /api/looks` | | All looks (`id`, `n` name, `g` group, `c` colors) |
| `POST /api/look` | `{"id":"h-xmas3"}` | Switch to a look (turns lights on) |
| `POST /api/power` | `{"on":true}` / `false` / `"toggle"` | Power |
| `POST /api/brightness` | `{"bri":1-255}` | Brightness |
| `POST /api/speed` | `{"speed":0-255}` | Motion speed for animated looks |
| `PUT /api/schedule` | partial schedule | Change on/off times, holiday calendar, everyday look |
| `GET /api/log` | | Recent activity |

The key can't read itself or change the passcode, and **New key** cancels the old one.

## Good to know
- Animated looks (Twinkle, Fireworks, Flicker, Drift, Ocean) use WLED's built-in effects by name. If one
  shows still colors instead, the controller's WLED version doesn't have that effect. Updating WLED fixes it.
- If the box was off at switch-on time (power cut, update), the lights come on as soon as it's back,
  as long as it's before switch-off time.
- Settings, custom looks and the schedule live in the add-on's own storage and are included in
  Home Assistant backups.
- Logs: the add-on's **Log** tab.
- Forgot the passcode: in the add-on's **Configuration** tab, turn on `reset_passcode`, save and restart the
  add-on, create a new passcode, then turn `reset_passcode` off again.
- Not using the home box? `other-linux/` has an installer for a Raspberry Pi or any Debian/Ubuntu machine.
