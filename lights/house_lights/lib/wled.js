// Talks to the WLED controller over its JSON API on the home network.
const { WHITES, BLACK } = require('./looks');

class Wled {
  constructor(getHost) {
    this.getHost = getHost;
    this.cache = null;      // { state, info, effects, palettes, at }
    this.lastError = null;
  }

  async req(path, body, timeout = 5000) {
    const host = this.getHost();
    if (!host) throw new Error('No WLED address set');
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), timeout);
    try {
      const r = await fetch(`http://${host}${path}`, {
        method: body ? 'POST' : 'GET',
        headers: body ? { 'Content-Type': 'application/json' } : undefined,
        body: body ? JSON.stringify(body) : undefined,
        signal: ctl.signal
      });
      if (!r.ok) throw new Error(`WLED answered ${r.status}`);
      const text = await r.text();
      this.lastError = null;
      try { return JSON.parse(text); } catch { return text; }
    } catch (e) {
      this.lastError = e.name === 'AbortError' ? 'WLED did not answer' : e.message;
      throw new Error(this.lastError);
    } finally { clearTimeout(t); }
  }

  async refresh(force) {
    if (!force && this.cache && Date.now() - this.cache.at < 4000) return this.cache;
    const j = await this.req('/json');
    this.cache = { state: j.state, info: j.info, effects: j.effects || [], palettes: j.palettes || [], at: Date.now() };
    return this.cache;
  }

  fxIndex(name) { return name ? this.cache.effects.findIndex(e => e.toLowerCase() === name.toLowerCase()) : -1; }
  palIndex(name) { return name ? this.cache.palettes.findIndex(p => p.toLowerCase() === name.toLowerCase()) : -1; }

  caps() {
    const leds = (this.cache && this.cache.info && this.cache.info.leds) || {};
    const lc = leds.lc || 0;
    return { white: !!(leds.rgbw || (lc & 2)), cct: !!(lc & 4) };
  }

  segments(includeIds) {
    const segs = ((this.cache && this.cache.state && this.cache.state.seg) || [])
      .filter(s => s && typeof s.id === 'number' && (s.len || (s.stop - s.start)) > 0)
      .map(s => {
        const len = s.len || (s.stop - s.start), grp = s.grp || 1, spc = s.spc || 0;
        return { id: s.id, n: s.n || `Segment ${s.id + 1}`, len, vlen: Math.ceil(len / (grp + spc)) };
      });
    const picked = Array.isArray(includeIds) && includeIds.length ? segs.filter(s => includeIds.includes(s.id)) : segs;
    return picked.length ? picked : segs;
  }

  mode(look) {
    if (look.wh || (look.c && look.c.length === 1 && !look.fx)) return 'solid';
    if (look.fx && this.fxIndex(look.fx) >= 0) return 'fx';
    return look.c && look.c.length > 1 ? 'pattern' : 'solid';
  }

  // Build the WLED JSON request(s) for a look. single=true gives one object (no chunking).
  build(look, opts) {
    const { bri, width = 1, segIds, speed } = opts;
    const segs = this.segments(segIds);
    const caps = this.caps();
    const top = { on: true, bri, transition: 7 };
    const mode = this.mode(look);

    if (mode === 'fx') {
      let pal = this.palIndex(look.pal);
      if (pal < 0) pal = Math.max(0, this.palIndex('* Colors Only'));
      const col = (look.col || look.c).slice(0, 3);
      while (col.length < 3) col.push(BLACK);
      return [{ ...top, seg: segs.map(s => ({ id: s.id, on: true, frz: false, fx: this.fxIndex(look.fx), pal, sx: speed ?? look.sx ?? 128, ix: look.ix ?? 128, col })) }];
    }

    if (mode === 'solid') {
      let c = look.c ? look.c[0] : [255, 255, 255], extra = {};
      if (look.wh) {
        const w = WHITES[look.wh];
        c = caps.white ? w.w : w.rgb;
        if (caps.cct) extra.cct = w.cct;
      }
      return [{ ...top, seg: segs.map(s => ({ id: s.id, on: true, frz: false, fx: 0, col: [c, BLACK, BLACK], ...extra })) }];
    }

    // Fixed repeating pattern, set LED by LED ("i" freezes the segment)
    const hex = c => c.map(v => v.toString(16).padStart(2, '0')).join('').toUpperCase();
    const colors = look.c.map(hex);
    const w = Math.max(1, Math.min(20, width | 0));
    const perSeg = segs.map(s => {
      const items = []; // [start, stop, color] runs
      for (let i = 0, k = 0; i < s.vlen; i += w, k++) items.push([i, Math.min(s.vlen, i + w), colors[k % colors.length]]);
      return { s, items };
    });
    const encode = (items) => w === 1
      ? [items[0][0], ...items.map(r => r[2])]
      : items.flatMap(r => r);

    if (opts.single) {
      return [{ ...top, seg: perSeg.map(({ s, items }) => ({ id: s.id, on: true, fx: 0, col: [look.c[0], BLACK, BLACK], i: encode(items) })) }];
    }
    const CHUNK = w === 1 ? 180 : 120;
    const reqs = [];
    perSeg.forEach(({ s, items }, idx) => {
      for (let i = 0; i < items.length; i += CHUNK) {
        const seg = { id: s.id, i: encode(items.slice(i, i + CHUNK)) };
        if (i === 0) Object.assign(seg, { on: true, fx: 0, col: [look.c[0], BLACK, BLACK] });
        reqs.push(idx === 0 && i === 0 ? { ...top, seg: [seg] } : { seg: [seg] });
      }
    });
    return reqs;
  }

  async apply(look, opts) {
    await this.refresh();
    for (const r of this.build(look, opts)) await this.req('/json/state', r);
    this.cache.at = 0;
  }

  async power(on) { await this.req('/json/state', { on }); if (this.cache) this.cache.at = 0; }
  async brightness(bri) { await this.req('/json/state', { bri, on: bri > 0 }); if (this.cache) this.cache.at = 0; }
  async speed(sx, segIds) {
    await this.refresh();
    await this.req('/json/state', { seg: this.segments(segIds).map(s => ({ id: s.id, sx })) });
  }
}

module.exports = { Wled };
