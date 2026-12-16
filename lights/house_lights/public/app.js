'use strict';
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rgb = c => `rgb(${c[0]},${c[1]},${c[2]})`;
const WHITE_RGB = { warm: [255, 160, 70], soft: [255, 196, 130], day: [255, 240, 225] };
const GROUPS = [['mine', 'Yours'], ['holidays', 'Holidays'], ['seasons', 'Seasons'], ['white', 'Everyday white']];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const S = { looks: [], st: null, tab: 'looks', preview: null };
const lookById = id => S.looks.find(l => l.id === id);
const lookColors = l => !l ? [[90, 90, 110]] : l.wh ? [WHITE_RGB[l.wh]] : l.c;

// ---------- API ----------
async function api(method, path, body) {
  const r = await fetch(path, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined, credentials: 'same-origin' });
  let j = {}; try { j = await r.json(); } catch {}
  if (r.status === 401 && !path.startsWith('api/login')) { showGate(j.setup); throw new Error(j.error || 'Sign in'); }
  if (!r.ok) throw new Error(j.error || `Error ${r.status}`);
  return j;
}
let toastT;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => (t.hidden = true), 2600); }
const fail = e => toast(e.message || 'Something went wrong');

// ---------- gate ----------
function showGate(setup) {
  $('#app').hidden = true; $('#gate').hidden = false;
  $('#gate').dataset.mode = setup ? 'setup' : 'login';
  $('#gateMsg').textContent = setup ? 'Create a household passcode (6+ characters). Family will use it once on each phone.' : 'Enter the household passcode.';
  $('#gateBtn').textContent = setup ? 'Create passcode' : 'Sign in';
  $('#gatePass').autocomplete = setup ? 'new-password' : 'current-password';
  drawGateArt();
}
$('#gateForm').addEventListener('submit', async e => {
  e.preventDefault();
  const setup = $('#gate').dataset.mode === 'setup';
  $('#gateErr').textContent = '';
  try {
    await api('POST', setup ? 'api/setup' : 'api/login', { passcode: $('#gatePass').value });
    $('#gatePass').value = '';
    $('#gate').hidden = true;
    start();
  } catch (err) { $('#gateErr').textContent = err.message; }
});
function drawGateArt() {
  const cols = ['#ff3b3b', '#25c05a', '#ffe9c8', '#ffb547'];
  let h = '';
  for (let i = 0; i < 11; i++) { const x = 10 + i * 10, y = 50 - (i <= 5 ? i : 10 - i) * 8; h += `<circle cx="${x}" cy="${y}" r="4" fill="${cols[i % 4]}"/>`; }
  $('#gateDots').innerHTML = h;
}

// ---------- house preview ----------
const ROOF = [[8, 112], [96, 46], [184, 112], [206, 92], [352, 92]];
const NDOTS = 46;
let dotPts = [];
function buildHouse() {
  const segs = []; let total = 0;
  for (let i = 1; i < ROOF.length; i++) { const [a, b] = [ROOF[i - 1], ROOF[i]]; const len = Math.hypot(b[0] - a[0], b[1] - a[1]); segs.push({ a, b, len, at: total }); total += len; }
  dotPts = [];
  for (let k = 0; k < NDOTS; k++) {
    const d = (k + 0.5) * total / NDOTS, s = segs.find(s => d >= s.at && d <= s.at + s.len) || segs[segs.length - 1];
    const t = (d - s.at) / s.len; dotPts.push([s.a[0] + (s.b[0] - s.a[0]) * t, s.a[1] + (s.b[1] - s.a[1]) * t]);
  }
  const stars = [[30, 18], [70, 30], [140, 14], [190, 40], [240, 20], [300, 34], [330, 12], [268, 56], [160, 62], [44, 60]]
    .map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${i % 3 ? 0.8 : 1.2}" fill="#c9d2ff" opacity="${0.35 + (i % 4) * 0.12}"/>`).join('');
  const body = 'M18,108 L96,52 L174,108 L174,150 L18,150 Z M184,108 L206,96 L344,96 L344,150 L184,150 Z';
  const dots = dotPts.map(([x, y]) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="5.5"/>`).join('');
  const cores = dotPts.map(([x, y]) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.6"/>`).join('');
  $('#house').innerHTML = `<defs><filter id="glow" x="-1" y="-1" width="3" height="3"><feGaussianBlur stdDeviation="3.2"/></filter></defs>
    ${stars}<path d="${body}" fill="#050812"/>
    <rect x="52" y="116" width="20" height="16" rx="2" fill="#3b2a12"/><rect x="118" y="116" width="20" height="16" rx="2" fill="#3b2a12"/>
    <rect x="86" y="112" width="18" height="38" rx="2" fill="#0d1224"/><rect x="214" y="110" width="118" height="40" rx="2" fill="#0d1224"/>
    <path d="M214,120h118M214,130h118M214,140h118" stroke="#050812" stroke-width="1.5"/>
    <rect x="0" y="149" width="360" height="1" fill="#2a3156"/>
    <g id="hGlow" filter="url(#glow)">${dots}</g><g id="hCore">${cores}</g>`;
}
let anim = { t: 0, tw: new Array(NDOTS).fill(1) };
function frame() {
  const st = S.st, look = S.preview || (st && lookById(st.current));
  const glow = $('#hGlow'), core = $('#hCore');
  if (!glow) return;
  const on = S.preview ? true : !!(st && st.on);
  const cols = lookColors(look), bw = Math.min(3, (st && st.width) || 1), m = look && look.m;
  const briF = 0.35 + 0.65 * ((st ? st.bri : 160) / 255);
  anim.t++;
  const shift = m === 'drift' ? Math.floor(anim.t / 5) : 0;
  const gs = glow.children, cs = core.children;
  for (let i = 0; i < NDOTS; i++) {
    let a = 1;
    if (m === 'twinkle') { if (Math.random() < 0.05) anim.tw[i] = 0.15 + Math.random() * 0.85; anim.tw[i] += (1 - anim.tw[i]) * 0.04; a = anim.tw[i]; }
    else if (m === 'breathe') a = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(anim.t / 9));
    else if (m === 'flicker') a = 0.65 + Math.random() * 0.35;
    else if (m === 'waves') a = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(i * 0.45 - anim.t / 6));
    const c = cols[Math.floor((i + shift) / bw) % cols.length];
    if (on) {
      gs[i].setAttribute('fill', rgb(c)); gs[i].setAttribute('opacity', (a * briF * 0.9).toFixed(2));
      cs[i].setAttribute('fill', rgb(c.map(v => Math.min(255, v + 60)))); cs[i].setAttribute('opacity', (0.35 + 0.65 * a).toFixed(2));
    } else { gs[i].setAttribute('opacity', '0'); cs[i].setAttribute('fill', '#2a3050'); cs[i].setAttribute('opacity', '1'); }
  }
}
setInterval(frame, 90);

// little strand icon for cards and pickers
function strand(look, w = 120, h = 26, n = 9) {
  const cols = lookColors(look); let s = `<svg class="strand" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true">`;
  for (let i = 0; i < n; i++) {
    const x = 7 + i * (w - 14) / (n - 1), y = h - 7 - (i % 4 === 1 || i % 4 === 3 ? (h - 14) / 2 : i % 4 === 2 ? h - 14 : 0);
    s += `<circle cx="${x}" cy="${y}" r="${h / 6}" fill="${rgb(cols[i % cols.length])}"/>`;
  }
  return s + '</svg>';
}

// ---------- header ----------
function renderHeader() {
  const st = S.st; if (!st) return;
  const pill = $('#connPill');
  if (!st.wledHost) { pill.textContent = 'Lights not set up yet'; pill.className = 'eyebrow err'; }
  else if (!st.connected) { pill.textContent = 'Can’t reach the lights'; pill.className = 'eyebrow err'; }
  else { pill.textContent = `${st.wled.name || 'WLED'} · ${st.wled.leds || '?'} lights`; pill.className = 'eyebrow ok'; }
  const look = lookById(st.current);
  $('#nowName').textContent = st.on ? (look ? look.n : 'On') : 'Off';
  $('#powerBtn').classList.toggle('on', !!st.on);
  if (document.activeElement !== $('#bri')) $('#bri').value = st.bri;
  $('#speedRow').hidden = !(st.on && look && look.fx);
  if (document.activeElement !== $('#speed')) $('#speed').value = st.speed;
}
$('#powerBtn').addEventListener('click', async () => {
  S.st.on = !S.st.on; renderHeader();
  try { S.st = await api('POST', 'api/power', { on: S.st.on }); renderHeader(); } catch (e) { fail(e); refresh(); }
});
let briT, spdT;
$('#bri').addEventListener('input', e => {
  S.st.bri = +e.target.value; clearTimeout(briT);
  briT = setTimeout(() => api('POST', 'api/brightness', { bri: S.st.bri }).then(() => { S.st.on = true; renderHeader(); }).catch(fail), 180);
});
$('#speed').addEventListener('input', e => {
  S.st.speed = +e.target.value; clearTimeout(spdT);
  spdT = setTimeout(() => api('POST', 'api/speed', { speed: S.st.speed }).catch(fail), 220);
});

// ---------- tabs ----------
document.querySelectorAll('.tabs button').forEach(b => b.addEventListener('click', () => {
  S.tab = b.dataset.tab;
  document.querySelectorAll('.tabs button').forEach(x => x.classList.toggle('on', x === b));
  document.querySelectorAll('.view').forEach(v => (v.hidden = v.id !== 'view-' + S.tab));
  renderView(); window.scrollTo({ top: 0 });
}));
function renderView() { ({ looks: renderLooks, schedule: renderSchedule, settings: renderSettings })[S.tab](); }

// ---------- formatting ----------
const fmtTime = d => d ? new Date(d).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '—';
const fmtDay = d => { if (!d) return ''; const x = new Date(d), today = new Date(); const tm = new Date(today.getTime() + 864e5);
  return x.toDateString() === today.toDateString() ? 'today' : x.toDateString() === tm.toDateString() ? 'tomorrow' : x.toLocaleDateString([], { weekday: 'short' }); };
const fmtMD = md => md ? `${MONTHS[+md.slice(0, 2) - 1]} ${+md.slice(3)}` : '?';

// ---------- looks view ----------
function lookCard(l) {
  const cur = S.st && S.st.on && S.st.current === l.id;
  const tag = l.fx ? '<span class="tag">' + (l.m === 'drift' ? 'Moves' : l.m === 'breathe' ? 'Pulses' : l.m === 'waves' ? 'Waves' : l.m === 'flicker' ? 'Flickers' : 'Twinkles') + '</span>' : '';
  return `<button class="look${cur ? ' cur' : ''}" data-look="${esc(l.id)}">${strand(l)}<b>${esc(l.n)}</b>${l.d ? `<i>${esc(l.d)}</i>` : ''}${tag}${l.g === 'mine' ? `<span class="del" data-del="${esc(l.id)}" role="button" aria-label="Delete">×</span>` : ''}</button>`;
}
function renderLooks() {
  const st = S.st, v = $('#view-looks');
  let h = '';
  if (st && st.schedule.enabled && st.next.on) {
    const t = lookById(st.tonight.look);
    h += `<div class="tonight">${strand(t, 60, 22, 5)}<div>On ${fmtDay(st.next.on)} at ${fmtTime(st.next.on)}<strong>${esc(t ? t.n : '')}</strong></div><button class="btn small" data-look="${esc(st.tonight.look)}">Show now</button></div>`;
  }
  for (const [g, title] of GROUPS) {
    const items = S.looks.filter(l => l.g === g);
    if (g !== 'mine' && !items.length) continue;
    h += `<div class="sec"><h3>${title}</h3></div><div class="grid">${items.map(lookCard).join('')}${g === 'mine' ? '<button class="look add" data-act="custom"><b>+ Make your own</b><i>Pick colors &amp; motion</i></button>' : ''}</div>`;
  }
  v.innerHTML = h;
}
$('#view-looks').addEventListener('click', async e => {
  const del = e.target.closest('[data-del]');
  if (del) {
    e.stopPropagation();
    const l = lookById(del.dataset.del);
    if (!confirm(`Delete "${l ? l.n : 'this look'}"?`)) return;
    try { await api('DELETE', 'api/custom', { id: del.dataset.del }); await loadLooks(); renderLooks(); } catch (err) { fail(err); }
    return;
  }
  if (e.target.closest('[data-act="custom"]')) return openCustom();
  const b = e.target.closest('[data-look]');
  if (b) applyLook(b.dataset.look);
});
async function applyLook(id) {
  const prev = { ...S.st };
  S.st.current = id; S.st.on = true;
  const l = lookById(id); if (l && l.bri) S.st.bri = l.bri;
  renderHeader(); if (S.tab === 'looks') renderLooks();
  try { S.st = await api('POST', 'api/look', { id }); renderHeader(); if (S.tab === 'looks') renderLooks(); }
  catch (e) { S.st = prev; renderHeader(); renderLooks(); fail(e); }
}

// ---------- sheet ----------
function openSheet(title, html, onClose) {
  $('#sheetTitle').textContent = title; $('#sheetBody').innerHTML = html; $('#sheet').hidden = false;
  S.sheetClose = onClose;
}
function closeSheet() { $('#sheet').hidden = true; $('#sheetBody').innerHTML = ''; S.preview = null; if (S.sheetClose) S.sheetClose(); S.sheetClose = null; }
$('#sheetClose').addEventListener('click', closeSheet);
$('#sheet').addEventListener('click', e => { if (e.target.id === 'sheet') closeSheet(); });

function pickLook(title, current, cb) {
  let h = '';
  for (const [g, t] of GROUPS) {
    const items = S.looks.filter(l => l.g === g); if (!items.length) continue;
    h += `<div class="sec"><h3>${t}</h3></div><div class="grid">${items.map(l => `<button class="look${l.id === current ? ' cur' : ''}" data-pick="${esc(l.id)}">${strand(l)}<b>${esc(l.n)}</b></button>`).join('')}</div>`;
  }
  openSheet(title, h);
  $('#sheetBody').onclick = e => { const b = e.target.closest('[data-pick]'); if (b) { closeSheet(); cb(b.dataset.pick); } };
}

// ---------- custom look builder ----------
function openCustom() {
  const draft = { colors: ['#ff2020', '#ffffff'], motion: 'still' };
  const hex2 = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const sync = () => {
    S.preview = { id: 'preview', c: draft.colors.map(hex2), m: draft.motion === 'still' ? null : draft.motion, fx: draft.motion !== 'still' };
  };
  const draw = () => {
    $('#sheetBody').innerHTML = `<div class="stack">
      <label>Name<input class="field" id="cName" maxlength="30" placeholder="Game Day, Birthday…" value="${esc(draft.name || '')}"></label>
      <label>Colors (tap to change)</label>
      <div class="colors">${draft.colors.map((c, i) => `<input type="color" value="${c}" data-ci="${i}" aria-label="Color ${i + 1}">`).join('')}
        ${draft.colors.length < 5 ? '<button class="addc" data-act="addc" aria-label="Add color">+</button>' : ''}
        ${draft.colors.length > 1 ? '<button class="addc" data-act="rmc" aria-label="Remove last color">−</button>' : ''}</div>
      <label>Motion</label>
      <div class="seg" id="cMotion">${['still', 'drift', 'twinkle'].map(m => `<button data-m="${m}" class="${draft.motion === m ? 'on' : ''}">${{ still: 'Still', drift: 'Drift', twinkle: 'Twinkle' }[m]}</button>`).join('')}</div>
      <p class="note">The house at the top shows a preview. Drift uses your first 3 colors; Twinkle uses the first 2.</p>
      <button class="btn primary wide" data-act="savec">Save &amp; turn on</button></div>`;
  };
  openSheet('Make your own', '');
  sync(); draw();
  const body = $('#sheetBody');
  body.oninput = e => {
    if (e.target.dataset.ci) { draft.colors[+e.target.dataset.ci] = e.target.value; sync(); }
    if (e.target.id === 'cName') draft.name = e.target.value;
  };
  body.onclick = async e => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.m) { draft.motion = t.dataset.m; sync(); draw(); }
    if (t.dataset.act === 'addc') { draft.colors.push(['#00c853', '#2962ff', '#ffb300', '#aa00ff'][draft.colors.length - 2] || '#ffffff'); sync(); draw(); }
    if (t.dataset.act === 'rmc') { draft.colors.pop(); sync(); draw(); }
    if (t.dataset.act === 'savec') {
      try {
        const { look } = await api('POST', 'api/custom', { name: draft.name, colors: draft.colors.map(hex2), motion: draft.motion });
        await loadLooks(); closeSheet(); applyLook(look.id);
      } catch (err) { fail(err); }
    }
  };
}

// ---------- schedule view ----------
const sw = (on, attrs) => `<button class="switch${on ? ' on' : ''}" ${attrs} role="switch" aria-checked="${on}"></button>`;
const pickBtn = (id, attrs) => { const l = lookById(id); return `<button class="pick" ${attrs}>${strand(l, 60, 22, 5)}<span>${esc(l ? l.n : 'Choose')}</span></button>`; };
function renderSchedule() {
  const st = S.st, s = st.schedule, v = $('#view-schedule');
  const offs = [-60, -45, -30, -15, 0, 15, 30, 45, 60];
  const offLbl = o => o === 0 ? 'At sunset' : `${Math.abs(o)} min ${o < 0 ? 'before' : 'after'}`;
  let h = `<div class="sec"><h3>On &amp; off</h3></div><div class="card">
    <div class="row"><div class="lbl"><b>Automatic schedule</b><i>Runs on the hub, even when phones are off</i></div>${sw(s.enabled, 'data-s="enabled"')}</div>
    <div class="row"><div class="lbl"><b>Turn on</b></div><div class="seg">${[['sunset', 'Sunset'], ['time', 'Time']].map(([m, t]) => `<button data-on="${m}" class="${s.on.mode === m ? 'on' : ''}">${t}</button>`).join('')}</div></div>
    <div class="row"><div class="lbl"><i>${s.on.mode === 'sunset' ? 'Relative to sunset' : 'Every evening at'}</i></div>${s.on.mode === 'sunset'
      ? `<select class="field" id="onOffset">${offs.map(o => `<option value="${o}"${o === s.on.offset ? ' selected' : ''}>${offLbl(o)}</option>`).join('')}</select>`
      : `<input type="time" class="field" id="onTime" value="${esc(s.on.time)}">`}</div>
    <div class="row"><div class="lbl"><b>Turn off</b></div><div class="seg">${[['time', 'Time'], ['sunrise', 'Sunrise'], ['none', 'Never']].map(([m, t]) => `<button data-off="${m}" class="${s.off.mode === m ? 'on' : ''}">${t}</button>`).join('')}</div></div>
    ${s.off.mode === 'time' ? `<div class="row"><div class="lbl"><i>Every night at</i></div><input type="time" class="field" id="offTime" value="${esc(s.off.time)}"></div>` : ''}
    <div class="row"><div class="lbl"><i>${s.enabled ? `Next on: ${st.next.on ? `${fmtDay(st.next.on)} ${fmtTime(st.next.on)}` : '—'} · Next off: ${st.next.off ? `${fmtDay(st.next.off)} ${fmtTime(st.next.off)}` : '—'}` : 'Schedule is paused'}</i></div></div>
  </div>`;
  if (st.needsLocation) h += `<div class="warn">Sunset and sunrise times need your home’s location. Add it under <b>Settings → Location</b>.</div>`;

  h += `<div class="sec"><h3>Holiday calendar</h3><small>${esc(s.auto ? `Tonight: ${st.tonight.reason}` : 'Off')}</small></div><div class="card">
    <div class="row"><div class="lbl"><b>Change looks for holidays</b><i>Switches automatically when the lights come on</i></div>${sw(s.auto, 'data-s="auto"')}</div>
    ${s.calendar.map(e => { const d = st.dates[e.id] || [];
      return `<div class="row"><div class="lbl"><b>${esc(e.name)}</b><i class="cal-dates">${d[0] === d[1] ? fmtMD(d[0]) : `${fmtMD(d[0])} – ${fmtMD(d[1])}`}</i></div>
        ${pickBtn(e.look, `data-cal="${esc(e.id)}"`)}${sw(e.enabled, `data-calen="${esc(e.id)}"`)}</div>`; }).join('')}
  </div>
  <button class="btn wide" data-act="adddate">+ Add a date (birthday, game day…)</button>
  <div class="sec"><h3>Between holidays</h3></div><div class="card">
    <div class="row"><div class="lbl"><b>Everyday look</b></div>${pickBtn(s.everyday, 'data-act="everyday"')}</div>
    <div class="row"><div class="lbl"><b>Use season colors instead</b><i>Winter, spring, summer and fall looks</i></div>${sw(s.seasonal, 'data-s="seasonal"')}</div>
  </div>
  <p class="note">Overlapping dates: the shorter one wins, so Thanksgiving shows before the Christmas season. <button class="btn ghost small" data-act="resetcal">Restore default holidays</button></p>`;
  v.innerHTML = h;
}
async function putSchedule(patch, msg = 'Saved') {
  try { S.st = await api('PUT', 'api/schedule', patch); renderSchedule(); renderHeader(); toast(msg); } catch (e) { fail(e); renderSchedule(); }
}
$('#view-schedule').addEventListener('click', e => {
  const s = S.st.schedule, t = e.target.closest('button'); if (!t) return;
  if (t.dataset.s) return putSchedule({ [t.dataset.s]: !s[t.dataset.s] });
  if (t.dataset.on) return putSchedule({ on: { ...s.on, mode: t.dataset.on } });
  if (t.dataset.off) return putSchedule({ off: { ...s.off, mode: t.dataset.off } });
  if (t.dataset.calen) return putSchedule({ calendar: s.calendar.map(x => x.id === t.dataset.calen ? { ...x, enabled: !x.enabled } : x) });
  if (t.dataset.cal) { const entry = s.calendar.find(x => x.id === t.dataset.cal); return pickLook(entry.name, entry.look, id => putSchedule({ calendar: s.calendar.map(x => x.id === entry.id ? { ...x, look: id } : x) })); }
  if (t.dataset.act === 'everyday') return pickLook('Everyday look', s.everyday, id => putSchedule({ everyday: id }));
  if (t.dataset.act === 'adddate') return openAddDate();
  if (t.dataset.act === 'resetcal' && confirm('Restore the default holiday list? Dates you added will be removed.')) api('POST', 'api/schedule/reset-calendar').then(r => { S.st = r; renderSchedule(); toast('Restored'); }).catch(fail);
});
$('#view-schedule').addEventListener('change', e => {
  const s = S.st.schedule;
  if (e.target.id === 'onOffset') putSchedule({ on: { ...s.on, offset: +e.target.value } });
  if (e.target.id === 'onTime' && e.target.value) putSchedule({ on: { ...s.on, time: e.target.value } });
  if (e.target.id === 'offTime' && e.target.value) putSchedule({ off: { ...s.off, time: e.target.value } });
});
function openAddDate() {
  const opts = GROUPS.map(([g, t]) => { const it = S.looks.filter(l => l.g === g); return it.length ? `<optgroup label="${t}">${it.map(l => `<option value="${esc(l.id)}">${esc(l.n)}</option>`).join('')}</optgroup>` : ''; }).join('');
  openSheet('Add a date', `<div class="stack">
    <label>Name<input class="field" id="dName" maxlength="30" placeholder="Leisa’s birthday"></label>
    <label>From<input class="field" type="date" id="dFrom"></label>
    <label>To (same day is fine)<input class="field" type="date" id="dTo"></label>
    <label>Look<select class="field" id="dLook">${opts}</select></label>
    <p class="note">Repeats every year on these dates.</p>
    <button class="btn primary wide" id="dSave">Add</button></div>`);
  $('#dSave').onclick = () => {
    const from = $('#dFrom').value, to = $('#dTo').value || from;
    if (!from) return toast('Pick a date');
    const entry = { id: 'd' + Date.now().toString(36), name: $('#dName').value || 'Special day', from: from.slice(5), to: to.slice(5), look: $('#dLook').value, enabled: true };
    closeSheet();
    putSchedule({ calendar: [...S.st.schedule.calendar, entry] }, 'Date added');
  };
}

// ---------- settings ----------
function renderSettings() {
  const st = S.st, v = $('#view-settings'), w = st.wled;
  const segs = (w && w.segments) || [];
  v.innerHTML = `<div class="sec"><h3>Controller</h3></div><div class="card">
    <div class="row"><div class="lbl"><b>WLED address</b><i>The controller's address on your home network</i></div></div>
    <div class="row"><input class="field" id="host" placeholder="192.168.1.50" value="${esc(st.wledHost)}" inputmode="url" autocapitalize="off" spellcheck="false"></div>
    <div class="row"><div class="lbl"><b>Status</b><i>${st.connected ? `${esc(w.name)} · ${w.leds} LEDs · WLED ${esc(w.ver)}${w.caps.white ? ' · has white channel' : ''}` : esc(st.error || 'Not connected')}</i></div><button class="btn small" data-act="host">Save</button></div>
  </div>
  <div class="sec"><h3>Lights</h3></div><div class="card">
    <div class="row"><div class="lbl"><b>LEDs per color</b><i>For patterns like red-green-red-green</i></div>
      <div class="seg"><button data-act="w-">−</button><button class="on" disabled>${st.width}</button><button data-act="w+">+</button></div></div>
    ${segs.length > 1 ? segs.map(s => `<div class="row"><div class="lbl"><b>${esc(s.n)}</b><i>${s.len} LEDs</i></div>${sw(!st.segIds.length || st.segIds.includes(s.id), `data-seg="${s.id}"`)}</div>`).join('') : ''}
  </div>
  <div class="sec"><h3>Location</h3><small>for sunset &amp; sunrise</small></div><div class="card">
    <div class="row"><input class="field" id="lat" placeholder="Latitude, e.g. 40.05" inputmode="decimal" value="${st.location.lat || ''}"><input class="field" id="lon" placeholder="Longitude, e.g. -111.67" inputmode="decimal" value="${st.location.lon || ''}"></div>
    <div class="row"><div class="lbl"><i>In Google or Apple Maps, press and hold on your house to see these numbers.</i></div><button class="btn small" data-act="loc">Save</button></div>
  </div>
  <div class="sec"><h3>HAYDEN connection</h3></div><div class="card">
    <div class="row"><div class="lbl"><b>Private key</b><i>Lets HAYDEN and Home Assistant control the lights. Keep it secret.</i></div><button class="btn small" data-act="token">Show</button></div>
    <div id="tokenBox"></div>
  </div>
  <div class="sec"><h3>Recent activity</h3><small>${esc(new Date(st.piTime).toLocaleString())} on the hub</small></div><div class="card"><div class="log" id="logBox">Loading…</div></div>
  <button class="btn wide" data-act="logout">Sign out on this phone</button>`;
  api('GET', 'api/log').then(r => { const b = $('#logBox'); if (b) b.textContent = r.log.length ? r.log.join('\n') : 'Nothing yet.'; }).catch(() => {});
}
$('#view-settings').addEventListener('click', async e => {
  const t = e.target.closest('button'); if (!t) return;
  const put = async (body, msg) => { try { S.st = await api('PUT', 'api/settings', body); renderSettings(); renderHeader(); toast(msg); } catch (err) { fail(err); } };
  const a = t.dataset.act;
  if (a === 'host') return put({ wledHost: $('#host').value.trim() }, 'Saved');
  if (a === 'w-' || a === 'w+') return put({ width: S.st.width + (a === 'w+' ? 1 : -1) }, 'Saved — tap a look to see it');
  if (a === 'loc') { const lat = parseFloat($('#lat').value), lon = parseFloat($('#lon').value); if (!isFinite(lat) || !isFinite(lon)) return toast('Enter both numbers'); return put({ location: { lat, lon } }, 'Location saved'); }
  if (t.dataset.seg) {
    const all = (S.st.wled.segments || []).map(s => s.id), cur = S.st.segIds.length ? S.st.segIds : all, id = +t.dataset.seg;
    const next = cur.includes(id) ? cur.filter(x => x !== id) : [...cur, id];
    if (!next.length) return toast('Keep at least one');
    return put({ segIds: next.length === all.length ? [] : next }, 'Saved');
  }
  if (a === 'token' || a === 'rotate') {
    if (a === 'rotate' && !confirm('Make a new key? HAYDEN will need the new one.')) return;
    try {
      const r = await api(a === 'rotate' ? 'POST' : 'GET', a === 'rotate' ? 'api/token/rotate' : 'api/token');
      $('#tokenBox').innerHTML = `<div class="row"><div class="lbl"><div class="mono">${esc(r.token)}</div></div><button class="btn small" data-act="rotate">New key</button></div>`;
    } catch (err) { fail(err); }
  }
  if (a === 'logout') { await api('POST', 'api/logout').catch(() => {}); location.reload(); }
});

// ---------- boot ----------
async function loadLooks() { S.looks = (await api('GET', 'api/looks')).looks; }
async function refresh() {
  try { S.st = await api('GET', 'api/status'); renderHeader(); if (S.tab === 'looks') renderLooks(); }
  catch (e) { if (!$('#app').hidden) fail(e); }
}
async function start() {
  $('#app').hidden = false; buildHouse();
  try { await loadLooks(); S.st = await api('GET', 'api/status'); renderHeader(); renderView(); } catch (e) { if (!$('#app').hidden) fail(e); }
}
setInterval(() => { if (!document.hidden && !$('#app').hidden && $('#sheet').hidden) refresh(); }, 15000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && !$('#app').hidden) refresh(); });
(async () => {
  try { const s = await api('GET', 'api/session'); if (s.authed) start(); else showGate(s.setup); }
  catch { showGate(false); }
})();
