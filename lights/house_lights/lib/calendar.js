// Sunrise/sunset, floating holidays and "which look tonight" logic.
// All dates are local time on the home box (TZ comes from Home Assistant).

const D2R = Math.PI / 180, R2D = 180 / Math.PI;
const mod = (a, b) => ((a % b) + b) % b;
const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// NOAA / Almanac sunrise equation. Returns a Date, or null if the sun doesn't rise/set.
function sunTime(date, lat, lon, rising) {
  const zenith = 90.833;
  const N = Math.round((new Date(date.getFullYear(), date.getMonth(), date.getDate()) - new Date(date.getFullYear(), 0, 0)) / 864e5);
  const lngHour = lon / 15;
  const t = N + ((rising ? 6 : 18) - lngHour) / 24;
  const M = 0.9856 * t - 3.289;
  const L = mod(M + 1.916 * Math.sin(M * D2R) + 0.020 * Math.sin(2 * M * D2R) + 282.634, 360);
  let RA = mod(R2D * Math.atan(0.91764 * Math.tan(L * D2R)), 360);
  RA = (RA + Math.floor(L / 90) * 90 - Math.floor(RA / 90) * 90) / 15;
  const sinDec = 0.39782 * Math.sin(L * D2R), cosDec = Math.cos(Math.asin(sinDec));
  const cosH = (Math.cos(zenith * D2R) - sinDec * Math.sin(lat * D2R)) / (cosDec * Math.cos(lat * D2R));
  if (cosH > 1 || cosH < -1) return null;
  const H = (rising ? 360 - R2D * Math.acos(cosH) : R2D * Math.acos(cosH)) / 15;
  const UT = mod(H + RA - 0.06571 * t - 6.622 - lngHour, 24);
  let d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) + UT * 3600e3);
  const target = ymd(date);
  for (let i = 0; i < 2 && ymd(d) !== target; i++) d = new Date(d.getTime() + (ymd(d) < target ? 864e5 : -864e5));
  return d;
}

function easter(y) { // Anonymous Gregorian algorithm
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4,
    f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30,
    i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(y, month - 1, day);
}
function thanksgiving(y) { const d = new Date(y, 10, 1); d.setDate(1 + mod(4 - d.getDay(), 7) + 21); return d; }
function memorial(y) { const d = new Date(y, 5, 0); d.setDate(d.getDate() - mod(d.getDay() - 1, 7)); return d; }
const FLOATING = { easter, thanksgiving, memorial };

// "12-25" or "thanksgiving+1" -> "MM-DD" for a given year
function resolveToken(tok, year) {
  if (/^\d\d-\d\d$/.test(tok)) return tok;
  const m = /^([a-z]+)([+-]\d+)?$/.exec(tok || '');
  if (!m || !FLOATING[m[1]]) return null;
  const d = FLOATING[m[1]](year);
  d.setDate(d.getDate() + Number(m[2] || 0));
  return ymd(d).slice(5);
}

function inWindow(md, from, to) { return from <= to ? md >= from && md <= to : md >= from || md <= to; }
function windowLength(from, to) {
  const a = new Date(2001, +from.slice(0, 2) - 1, +from.slice(3)), b = new Date(2001, +to.slice(0, 2) - 1, +to.slice(3));
  return mod(Math.round((b - a) / 864e5), 365) + 1;
}

// The calendar entry active on a date (shortest matching window wins)
function activeHoliday(calendar, date) {
  const md = ymd(date).slice(5), y = date.getFullYear();
  let best = null;
  for (const e of calendar) {
    if (!e.enabled) continue;
    const from = resolveToken(e.from, y), to = resolveToken(e.to, y);
    if (!from || !to || !inWindow(md, from, to)) continue;
    const len = windowLength(from, to);
    if (!best || len < best.len) best = { entry: e, len, from, to };
  }
  return best && { ...best.entry, fromMD: best.from, toMD: best.to };
}

function tonightsLook(schedule, seasons, date) {
  if (schedule.auto) {
    const h = activeHoliday(schedule.calendar || [], date);
    if (h) return { look: h.look, reason: h.name };
  }
  if (schedule.seasonal) {
    const s = seasons.find(s => s.months.includes(date.getMonth() + 1));
    if (s) return { look: s.look, reason: 'Season' };
  }
  return { look: schedule.everyday, reason: 'Everyday' };
}

// Today's on/off times as Dates (or null)
function eventTimes(schedule, loc, date) {
  const at = (hhmm) => { const [h, m] = String(hhmm || '00:00').split(':').map(Number); return new Date(date.getFullYear(), date.getMonth(), date.getDate(), h, m); };
  const hasLoc = loc && Number.isFinite(loc.lat) && Number.isFinite(loc.lon) && (loc.lat || loc.lon);
  let on = null, off = null;
  if (schedule.on.mode === 'sunset') {
    const s = hasLoc ? sunTime(date, loc.lat, loc.lon, false) : null;
    on = s ? new Date(s.getTime() + (schedule.on.offset || 0) * 60e3) : null;
  } else on = at(schedule.on.time);
  if (schedule.off.mode === 'time') off = at(schedule.off.time);
  else if (schedule.off.mode === 'sunrise') off = hasLoc ? sunTime(date, loc.lat, loc.lon, true) : null;
  return { on, off };
}

module.exports = { sunTime, resolveToken, activeHoliday, tonightsLook, eventTimes, ymd, easter, thanksgiving, memorial };
