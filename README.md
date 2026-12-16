# HAYDEN smart home app

A custom app for phones (iPhone and Android) and PCs that runs on top of Home Assistant.

## How it fits together
- **Home box** (Intel N150 mini PC) runs Home Assistant OS. Home Assistant talks to the devices.
- **This app** is a web app that installs like a normal app (PWA). It signs in through Home Assistant's own
  login page, so users, passwords and permissions are managed in Home Assistant. The app stores only a revocable token.
- **Tailscale** links every phone and PC to the home box from any network. No ports are opened on the router.

## Status
- [x] Sign-in via Home Assistant, live dashboard, light and switch control, demo mode
- [x] Power and water page (city water via Sensus, live power via USB radio). Setup: docs/home-box-setup.md
- [x] Voice assistant in the app (Hayden tab: talk or type, spoken replies). Room speakers: docs/home-box-setup.md
- [x] House Lights: WLED permanent lights app, schedule and holiday calendar, as a Home Assistant add-on. Setup: lights/SETUP.md
- [x] Alerts (phone push + in-app banners) and family roles (Admin, Adult, Kid). Package: homeassistant/packages/hayden.yaml
- [x] Outside lights (WLED) tab in HAYDEN, through Home Assistant. Setup: lights/SETUP.md section 7
- [x] Roku TV control, voice switching, and voice requests (spoken code, approved on GitHub, auto-installed). Setup: docs/home-box-setup.md sections 8 and 9
- [ ] Cameras and door locks (on hold)

## Develop
```
npm install
npm run dev      # local preview, use "Try the demo" without a home box
npm run build    # output in dist/
```

## Install on the home box
1. Build, then copy `dist/` to Home Assistant's `/config/www/hayden/` (Samba or File editor add-on).
2. Open `http://<box-name>:8123/local/hayden/index.html` and sign in.
3. On a phone: iPhone Safari > Share > Add to Home Screen. Android Chrome > menu > Install app.
