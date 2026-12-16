#!/usr/bin/env node
// House Lights hub: phone app + schedule + API for WLED permanent lights.
// No dependencies. Needs Node 18 or newer.
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { LOOKS, DEFAULT_CALENDAR, SEASONS } = require('./lib/looks');
const cal = require('./lib/calendar');
const { Wled } = require('./lib/wled');

const ROOT = __dirname;
const DATA_FILE = process.env.HL_DATA || path.join(ROOT, 'data.json');
const PUBLIC = path.join(ROOT, 'public');
const PORT = Number(process.env.PORT || 8080);
const LISTEN = process.env.HL_LISTEN || '0.0.0.0';

// ---------- persistent data ----------
const DEFAULTS = () => ({
  wledHost: '', location: { lat: 40.05, lon: -111.67 }, // Salem, Utah: lights come on at sunset out of the box width: 1, segIds: [], bri: 160, speed: 128,
  current: null, custom: [],
  schedule: {
    enabled: true, auto: true, seasonal: false, everyday: 'w-warm',
    on: { mode: 'sunset', offset: 0, time: '17:30' },
    off: { mode: 'time', time: '23:00' },
    calendar: DEFAULT_CALENDAR.map(e => ({ ...e }))
  },
  fired: { on: '', off: '' },
  auth: { passHash: '', salt: '', secret: crypto.randomBytes(32).toString('hex'), apiToken: crypto.randomBytes(24).toString('base64url') }
});

function load() {
  let d = DEFAULTS();
  try {
    const saved = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    d = { ...d, ...saved, schedule: { ...d.schedule, ...saved.schedule }, auth: { ...d.auth, ...saved.auth } };
  } catch (e) { if (e.code !== 'ENOENT') console.error('Could not read data file:', e.message); }
  if (process.env.WLED_HOST && !d.wledHost) d.wledHost = process.env.WLED_HOST;
  // Home Assistant add-on option: "reset_passcode" clears the passcode on start
  try {
    const o = JSON.parse(fs.readFileSync(path.join(path.dirname(DATA_FILE), 'options.json'), 'utf8'));
    if (o.reset_passcode) { d.auth.passHash = ''; d.auth.salt = ''; console.log('Passcode cleared (reset_passcode is on). Turn it off again in the add-on settings.'); }
  } catch { /* not running as an add-on */ }
  return d;
}
let data = load();
function save() {
  const tmp = DATA_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), { mode: 0o600 });
  fs.renameSync(tmp, DATA_FILE);
}
save();

const wled = new Wled(() => data.wledHost);
const allLooks = () => [...LOOKS, ...data.custom];
const findLook = id => allLooks().find(l => l.id === id);
const lookOpts = (extra = {}) => ({ bri: data.bri, width: data.width, segIds: data.segIds, speed: data.speed, ...extra });

// ---------- auth ----------
const hashPass = (p, salt) => crypto.scryptSync(String(p), salt, 32).toString('hex');
const sign = v => crypto.createHmac('sha256', data.auth.secret).update(v).digest('base64url');
function makeCookie(secure) {
  const exp = String(Date.now() + 365 * 864e5);
  return `hl=${exp}.${sign(exp)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${365 * 86400}${secure ? '; Secure' : ''}`;
}
function safeEq(a, b) { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); }
function authed(req) {
  const auth = req.headers.authorization || '';
  if (auth.startsWith('Bearer ') && safeEq(auth.slice(7), data.auth.apiToken)) return 'token';
  const m = /(?:^|;\s*)hl=(\d+)\.([\w-]+)/.exec(req.headers.cookie || '');
  if (m && Number(m[1]) > Date.now() && safeEq(m[2], sign(m[1]))) return 'cookie';
  return null;
}
const attempts = new Map(); // ip -> [timestamps]
function rateLimited(ip) {
  const now = Date.now(), list = (attempts.get(ip) || []).filter(t => now - t < 10 * 60e3);
  list.push(now); attempts.set(ip, list);
  return list.length > 8;
}

// ---------- validation ----------
const int = (v, lo, hi) => { const n = Math.round(Number(v)); if (!Number.isFinite(n)) throw bad('Expected a number'); return Math.min(hi, Math.max(lo, n)); };
const hhmm = v => { if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(v)) throw bad('Time must be HH:MM'); return v; };
const dateTok = v => { if (!cal.resolveToken(String(v), 2030)) throw bad('Bad date'); return String(v); };
const text = (v, max) => String(v || '').replace(/[<>]/g, '').trim().slice(0, max);
const color = c => { if (!Array.isArray(c) || c.length !== 3) throw bad('Bad color'); return c.map(x => int(x, 0, 255)); };
function bad(msg) { const e = new Error(msg); e.status = 400; return e; }
const PRIVATE_HOST = /^(10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|[a-z0-9-]+\.local)(:\d+)?$/i;

// ---------- actions ----------
async function applyLook(id, by) {
  const look = findLook(id);
  if (!look) throw bad('Unknown look');
  if (look.bri) data.bri = look.bri;
  await wled.apply(look, lookOpts({ speed: look.fx ? (look.sx ?? data.speed) : undefined }));
  data.current = id; save();
  log(`${by}: ${look.n}`);
}

async function status() {
  let live = null, err = null;
  try { live = await wled.refresh(); } catch (e) { err = e.message; }
  const now = new Date(), tomorrow = new Date(now.getTime() + 864e5);
  const t = cal.eventTimes(data.schedule, data.location, now);
  const t2 = cal.eventTimes(data.schedule, data.location, tomorrow);
  const tonight = cal.tonightsLook(data.schedule, SEASONS, now.getHours() < 5 ? new Date(now.getTime() - 864e5) : now);
  const pick = (a, b) => (a && a > now ? a : b);
  return {
    connected: !!live, error: err,
    on: live ? !!live.state.on : false,
    bri: live ? live.state.bri : data.bri,
    current: data.current, speed: data.speed, width: data.width, segIds: data.segIds,
    wled: live ? { name: live.info.name, ver: live.info.ver, leds: live.info.leds && live.info.leds.count, caps: wled.caps(), segments: wled.segments([]), time: live.info.time || null } : null,
    wledHost: data.wledHost, location: data.location,
    schedule: data.schedule,
    dates: Object.fromEntries(data.schedule.calendar.map(e => [e.id, [cal.resolveToken(e.from, now.getFullYear()), cal.resolveToken(e.to, now.getFullYear())]])),
    next: { on: data.schedule.enabled ? pick(t.on, t2.on) : null, off: data.schedule.enabled && data.schedule.off.mode !== 'none' ? pick(t.off, t2.off) : null },
    tonight, needsLocation: (data.schedule.on.mode === 'sunset' || data.schedule.off.mode === 'sunrise') && !(data.location.lat || data.location.lon),
    piTime: now.toString()
  };
}

// ---------- scheduler ----------
const WINDOW = 15 * 60e3;
let ticking = false;
async function tick() {
  if (ticking || !data.schedule.enabled) return;
  ticking = true;
  try {
    const now = new Date(), today = cal.ymd(now);
    const { on, off } = cal.eventTimes(data.schedule, data.location, now);
    // Also catches up if the hub was off at switch-on time (power cut, reboot), as long as it's before switch-off
    const onDue = on && now >= on && (now - on < WINDOW || !off || off <= on || now < off);
    if (onDue && data.fired.on !== today) {
      const { look, reason } = cal.tonightsLook(data.schedule, SEASONS, now);
      await applyLook(findLook(look) ? look : 'w-warm', `Schedule (${reason})`);
      data.fired.on = today; save();
    }
    if (off && now >= off && now - off < WINDOW && data.fired.off !== today) {
      await wled.power(false);
      data.fired.off = today; save();
      log('Schedule: off');
    }
  } catch (e) { log('Schedule could not reach the lights: ' + e.message); }
  finally { ticking = false; }
}
setInterval(tick, 20e3);
setTimeout(tick, 3e3);

const logs = [];
function log(msg) { const line = `${new Date().toLocaleString()}  ${msg}`; logs.unshift(line); logs.length = Math.min(logs.length, 50); console.log(line); }

// ---------- HTTP ----------
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.json': 'application/json' };
const SEC_HEADERS = {
  'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
};

function send(res, code, body, headers = {}) {
  const isObj = typeof body === 'object' && !Buffer.isBuffer(body);
  res.writeHead(code, { ...SEC_HEADERS, 'Cache-Control': 'no-store', ...(isObj ? { 'Content-Type': 'application/json' } : {}), ...headers });
  res.end(isObj ? JSON.stringify(body) : body);
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0, chunks = [];
    req.on('data', c => { size += c.length; if (size > 32e3) { reject(bad('Too large')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { if (!chunks.length) return resolve({}); try { resolve(JSON.parse(Buffer.concat(chunks).toString())); } catch { reject(bad('Bad JSON')); } });
    req.on('error', reject);
  });
}
function serveStatic(req, res, url) {
  let p;
  try { p = decodeURIComponent(url.pathname); } catch { return send(res, 400, 'Bad request'); }
  if (p === '/') p = '/index.html';
  const file = path.normalize(path.join(PUBLIC, p));
  if (!file.startsWith(PUBLIC + path.sep)) return send(res, 404, 'Not found');
  fs.readFile(file, (err, buf) => {
    if (err) return send(res, 404, 'Not found');
    send(res, 200, buf, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
  });
}

const routes = {
  'GET /api/session': async (req) => ({ setup: !data.auth.passHash, authed: !!authed(req) }),
  'POST /api/setup': async (req, res, body, secure) => {
    if (data.auth.passHash) throw Object.assign(new Error('Already set up'), { status: 403 });
    const p = String(body.passcode || '');
    if (p.length < 6) throw bad('Use at least 6 characters');
    data.auth.salt = crypto.randomBytes(16).toString('hex');
    data.auth.passHash = hashPass(p, data.auth.salt); save();
    res.setHeader('Set-Cookie', makeCookie(secure));
    return { ok: true };
  },
  'POST /api/login': async (req, res, body, secure, ip) => {
    if (rateLimited(ip)) throw Object.assign(new Error('Too many tries. Wait 10 minutes.'), { status: 429 });
    if (!data.auth.passHash || !safeEq(hashPass(body.passcode || '', data.auth.salt), data.auth.passHash)) throw Object.assign(new Error('Wrong passcode'), { status: 401 });
    res.setHeader('Set-Cookie', makeCookie(secure));
    return { ok: true };
  },
  'POST /api/logout': async (req, res) => { res.setHeader('Set-Cookie', 'hl=; Path=/; Max-Age=0'); return { ok: true }; },

  'GET /api/status': () => status(),
  'GET /api/looks': async () => ({ looks: allLooks() }),
  'POST /api/look': async (req, res, body, s, ip, who) => { await applyLook(String(body.id), who); return status(); },
  'POST /api/power': async (req, res, body) => {
    let on = body.on;
    if (on === 'toggle') { const st = await wled.refresh(true); on = !st.state.on; }
    await wled.power(!!on); log(`Power ${on ? 'on' : 'off'}`); return status();
  },
  'POST /api/brightness': async (req, res, body) => { data.bri = int(body.bri, 1, 255); save(); await wled.brightness(data.bri); return { ok: true, bri: data.bri }; },
  'POST /api/speed': async (req, res, body) => { data.speed = int(body.speed, 0, 255); save(); await wled.speed(data.speed, data.segIds); return { ok: true }; },

  'PUT /api/schedule': async (req, res, body) => {
    const s = data.schedule, b = body || {};
    if ('enabled' in b) s.enabled = !!b.enabled;
    if ('auto' in b) s.auto = !!b.auto;
    if ('seasonal' in b) s.seasonal = !!b.seasonal;
    if ('everyday' in b) { if (!findLook(b.everyday)) throw bad('Unknown look'); s.everyday = b.everyday; }
    if (b.on) s.on = { mode: b.on.mode === 'time' ? 'time' : 'sunset', offset: int(b.on.offset ?? 0, -120, 120), time: hhmm(b.on.time || s.on.time) };
    if (b.off) s.off = { mode: ['time', 'sunrise', 'none'].includes(b.off.mode) ? b.off.mode : 'time', time: hhmm(b.off.time || s.off.time) };
    if (Array.isArray(b.calendar)) {
      s.calendar = b.calendar.slice(0, 40).map((e, i) => {
        if (!findLook(e.look)) throw bad('Unknown look');
        return { id: text(e.id, 24) || `d${Date.now()}${i}`, name: text(e.name, 30) || 'Date', from: dateTok(e.from), to: dateTok(e.to), look: e.look, enabled: !!e.enabled };
      });
    }
    save(); log('Schedule updated');
    return status();
  },
  'POST /api/schedule/reset-calendar': async () => { data.schedule.calendar = DEFAULT_CALENDAR.map(e => ({ ...e })); save(); return status(); },

  'POST /api/custom': async (req, res, body) => {
    const colors = (body.colors || []).slice(0, 5).map(color);
    if (colors.length < 1) throw bad('Pick at least one color');
    const motion = ['still', 'drift', 'twinkle'].includes(body.motion) ? body.motion : 'still';
    const BLACK = [0, 0, 0];
    const look = { id: 'c-' + crypto.randomBytes(4).toString('hex'), g: 'mine', n: text(body.name, 30) || 'My look', c: colors };
    if (motion === 'drift' && colors.length > 1) Object.assign(look, { fx: 'Palette', pal: '* Colors Only', col: [colors[0], colors[1], colors[2] || colors[0]], sx: 40, m: 'drift' });
    if (motion === 'twinkle') Object.assign(look, { fx: 'Twinklefox', pal: '* Colors Only', col: [colors[0], BLACK, colors[1] || colors[0]], sx: 90, ix: 150, m: 'twinkle' });
    if (data.custom.length >= 40) throw bad('Too many saved looks');
    data.custom.push(look); save();
    return { look };
  },
  'DELETE /api/custom': async (req, res, body) => {
    const id = String(body.id);
    if (data.schedule.everyday === id) data.schedule.everyday = 'w-warm';
    data.schedule.calendar.forEach(e => { if (e.look === id) e.look = 'w-warm'; });
    data.custom = data.custom.filter(l => l.id !== id); save();
    return { ok: true };
  },

  'PUT /api/settings': async (req, res, body) => {
    if ('wledHost' in body) {
      const h = text(body.wledHost, 64).replace(/^https?:\/\//, '').replace(/\/.*$/, '');
      if (h && !PRIVATE_HOST.test(h)) throw bad('Use the controller\'s home-network address, like 192.168.1.50');
      data.wledHost = h;
    }
    if ('width' in body) data.width = int(body.width, 1, 20);
    if (Array.isArray(body.segIds)) data.segIds = body.segIds.slice(0, 32).map(x => int(x, 0, 31));
    if (body.location) {
      const lat = Number(body.location.lat), lon = Number(body.location.lon);
      if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) throw bad('Bad location');
      data.location = { lat, lon };
    }
    save();
    wled.cache = null;
    return status();
  },
  'GET /api/token': async (req, res, body, s, ip, who) => { if (who !== 'App') throw Object.assign(new Error('Sign in on the app to see this'), { status: 403 }); return { token: data.auth.apiToken }; },
  'POST /api/token/rotate': async (req, res, body, s, ip, who) => { if (who !== 'App') throw Object.assign(new Error('Forbidden'), { status: 403 }); data.auth.apiToken = crypto.randomBytes(24).toString('base64url'); save(); return { token: data.auth.apiToken }; },
  'GET /api/log': async () => ({ log: logs })
};
const OPEN = new Set(['GET /api/session', 'POST /api/setup', 'POST /api/login', 'POST /api/logout']);

const server = http.createServer(async (req, res) => {
  let url;
  try { url = new URL(req.url, 'http://x'); } catch { return send(res, 400, 'Bad request'); }
  const secure = req.headers['x-forwarded-proto'] === 'https';
  const ip = req.socket.remoteAddress;
  if (!url.pathname.startsWith('/api/')) {
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Method not allowed');
    return serveStatic(req, res, url);
  }
  const key = `${req.method} ${url.pathname}`;
  const route = routes[key];
  if (!route) return send(res, 404, { error: 'Not found' });
  // Block cross-site requests from browsers (the cookie is SameSite=Strict too)
  if (req.method !== 'GET' && ['cross-site', 'same-site'].includes(req.headers['sec-fetch-site'])) return send(res, 403, { error: 'Cross-site request blocked' });
  const who = authed(req);
  if (!OPEN.has(key) && !who) return send(res, 401, { error: data.auth.passHash ? 'Sign in' : 'Set up a passcode first', setup: !data.auth.passHash });
  try {
    const body = req.method === 'GET' ? {} : await readBody(req);
    const out = await route(req, res, body, secure, ip, who === 'token' ? 'HAYDEN' : 'App');
    send(res, 200, out);
  } catch (e) {
    send(res, e.status || 502, { error: e.message });
  }
});

server.listen(PORT, LISTEN, () => console.log(`House Lights running on http://${LISTEN}:${PORT}  (WLED: ${data.wledHost || 'not set'})`));
