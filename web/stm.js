// STM32F103 („Blue Pill”): nucleul Cortex-M3 din cm3.c, compilat în WebAssembly, și perifericele de aici, legate de același circuit.
// Programul e cel compilat pentru placa adevărată, cu nucleul stm32duino și driverele ST.
var StmSim = (() => {
  const S0 = typeof Sim !== 'undefined' ? Sim : require('./sim.js'), B = typeof Bus !== 'undefined' ? Bus : require('./bus.js'), AS = typeof AvrSim !== 'undefined' ? AvrSim : require('./avrsim.js'), C = Circuit;
  const core = () => typeof STM_CORE !== 'undefined' ? STM_CORE : require('./stm-core.js'), b64 = t => { const s = atob(t), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }; let mod;
  const P = (p, n) => 'ABC'.indexOf(p) * 16 + n, G = [0x800, 0xC00, 0x1000], IRQ = { ext: [6, 7, 8, 9, 10], u: [37, 38, 39], i2: [31, 33], sp: [35, 36], tim: [25, 28, 29, 30] };
  // canalele de temporizator ale fiecărui pin: [pin, temporizator, canal, câmpul de remapare, valorile acceptate]
  const TP = [[P('A', 8), 0, 0], [P('A', 9), 0, 1], [P('A', 10), 0, 2], [P('A', 11), 0, 3], [P('A', 0), 1, 0, 8, [0, 2]], [P('A', 1), 1, 1, 8, [0, 2]], [P('A', 2), 1, 2, 8, [0, 1]], [P('A', 3), 1, 3, 8, [0, 1]], [P('A', 15), 1, 0, 8, [1, 3]], [P('B', 3), 1, 1, 8, [1, 3]], [P('B', 10), 1, 2, 8, [2, 3]], [P('B', 11), 1, 3, 8, [2, 3]], [P('A', 6), 2, 0, 10, [0]], [P('A', 7), 2, 1, 10, [0]], [P('B', 0), 2, 2, 10, [0, 2]], [P('B', 1), 2, 3, 10, [0, 2]], [P('B', 4), 2, 0, 10, [2]], [P('B', 5), 2, 1, 10, [2]], [P('B', 6), 3, 0], [P('B', 7), 3, 1], [P('B', 8), 3, 2], [P('B', 9), 3, 3]];
  const UART = [[P('A', 9), P('A', 10)], [P('A', 2), P('A', 3)], [P('B', 10), P('B', 11)]], FT = b => b >= P('A', 8) && b < 16 || b > P('B', 1) && b < 32 && b !== P('B', 5);
  function StmSim(image, st, onSerial) {
    mod ||= new WebAssembly.Module(b64(core())); const X = this.X = new WebAssembly.Instance(mod, { e: { rd: (a, n) => this.rd(a >>> 0, n), wr: (a, v, n) => this.wr(a >>> 0, v >>> 0, n) } }).exports, buf = X.memory.buffer, at = k => X[k].value;
    this.M8 = new Uint8Array(buf); this.flash = new Uint8Array(buf, at('flash'), 0x20000); this.ram = new Uint8Array(buf, at('ram'), 0x5000); this.R = new Uint32Array(buf, at('R'), 16); this.cy = new Float64Array(buf, at('cyc'), 1); this.stopf = new Uint32Array(buf, at('stop'), 1); this.bpm = new Uint8Array(buf, at('bps'), 0x2000); this.fpc = new Uint32Array(buf, at('faultpc'), 1); this.ubp = new Uint32Array(buf, at('usebp'), 1); this.sbp = new Uint32Array(buf, at('skipbp'), 1);
    this.len = image.length; this.flash.fill(255); this.flash.set(image); const E = StmSim.ee; if (E && E.sig === image.length) this.flash.set(E.d, 0x1F000);
    const now = new Date(), me = this; Object.assign(this, { st, burnt: new Set(), cache: new Map(), avg: {}, d: {}, out: onSerial || (() => {}), pwm: {}, servo: {}, tones: {}, ev: [], next: Infinity, notes: new Map(), ee: {}, fs: {}, seed: (Math.random() * 2 ** 31) | 0, irq: [], isrq: [], adc: { channelValues: [] }, stm: true, ps: {}, ext: {}, dir: {}, lv: {}, tE: {}, idr: {}, L: '', q: [], al: [], hz: 8e6, n0: 0, c0: 0, vv: {}, mode: 'run', clock: Date.UTC(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours(), now.getMinutes(), now.getSeconds()) / 1000 });
    this.cpu = { get cycles() { return Math.round(me.ns() * .016); }, set cycles(v) { /* timpul e al procesorului */ } }; this.clk = { get nanos() { return me.ns(); }, createAlarm: f => { let h = null; return { schedule: t => { if (h) h.f = null; h = me.after(t, () => { h = null; f(); }); } }; } };
    const port = { pinState: b => this.ps[b] ?? 2, setPin() {} }; this.map = []; for (const p of C.BOARDS.bluepill.pins) { const q = /^uno\.P([ABC])(\d+)$/.exec(p.net); if (q) this.map[P(q[1], +q[2])] = ['P' + q[1] + q[2], port, P(q[1], +q[2])]; }
    this.boot(); this.rewire();
  }
  const pt = AS.prototype;
  StmSim.prototype = Object.assign(Object.create(S0.prototype), B.i2c, {
    nm(b) { return 'P' + 'ABC'[b >> 4] + (b & 15); }, dp(n) { return n; }, pl(n) { return 'pinul ' + n; }, sync() {}, ns() { return this.n0 + (this.cy[0] - this.c0) * 1e9 / this.hz; },
    after(ns, f) { const e = { t: this.ns() + Math.max(1, ns), f }; let i = this.al.length; while (i && this.al[i - 1].t > e.t) i--; this.al.splice(i, 0, e); if (!i) this.stopf[0] = 5; return e; },
    boot() { this.X.reset(); for (let i = 0; i < 60; i++) this.X.irq(i, 0); this.r = {}; this.rcc = { 0: 0x83, 4: 0, 0x14: 0x14, 0x24: 0x0C000000 }; this.g = G.map(() => ({ cr: [0x44444444, 0x44444444], odr: 0 })); this.af = { mapr: 0, x: [0, 0, 0, 0] }; this.ex = { im: 0, rt: 0, ft: 0, pr: 0 }; this.ad = [0, 1].map(() => ({ sr: 0, c1: 0, c2: 0, s: [0, 0, 0], dr: 0, m: [0, 0] })); this.tm = [0, 1, 2, 3].map(() => ({ c1: 0, c2: 0, di: 0, sr: 0, m: [0, 0], ce: 0, psc: 0, arr: 0xFFFF, cc: [0, 0, 0, 0], bd: 0, t0: 0, cnt: 0, gen: 0 })); this.us = [0, 1, 2].map(() => ({ sr: 0xC0, dr: 0, brr: 0, c: [0, 0, 0], q: [], sh: false, gen: 0 })); this.i2 = [0, 1].map(() => ({ c1: 0, c2: 0, s1: 0, s2: 0, dr: 0, st: 'idle', T: { w: [] }, cc: 0, tr: 0, gen: 0 })); this.sp = [0, 1].map(() => ({ c1: 0, c2: 0, sr: 2, dr: 0 })); this.wd = null; this.fk = 0; this.fl = { cr: 0x80, sr: 0, ar: 0 }; for (let b = 0; b < 48; b++) if (this.map[b]) { this.ps[b] = 2; } this.pwm = {}; this.dirty = this.pd = true; this.setHz(8e6); },
    setHz(h) { const n = this.ns(); this.n0 = n; this.c0 = this.cy[0]; this.hz = h; this.stopf[0] = 5; },
    rewire() {
      if (!this.d || !this.map) return; const f = this.f = C.nets(this.st), at = {}; this.map.forEach((m, b) => (at[f('uno.' + m[0])] ||= []).push(b)); this.pw ||= {}; this.dir = B.bind(this, at, this.dir); const on = (t, q) => new Set(this.st.parts.filter(p => p.type === t).flatMap(p => at[f(C.net(p, q))] || [])); this.buz = on('buz', '+'); this.srv = on('servo', 'SIG'); this.has595 = this.st.parts.some(p => p.type === 'ic595'); this.pd = true; S0.prototype.rewire.call(this);
    },
    same(p, q, pin) { return this.f(C.net(p, q)) === this.f('uno.' + pin); },
    // ---- pinii ----
    pcfg(b) { return this.g[b >> 4].cr[b >> 3 & 1] >>> 4 * (b & 7) & 15; },
    pinv(b) { const c = this.pcfg(b), o = this.g[b >> 4].odr >> (b & 15) & 1; if (!(c & 3)) return c >> 2 === 2 ? (o ? 3 : 4) : 2; if (c >> 2 >= 2) { const u = UART.findIndex(x => x[0] === b); if (c >> 2 === 3) return 2; return u >= 0 ? 1 : b in this.pwm ? 0 : this.afv && this.afv[b] !== undefined ? this.afv[b] : 0; } return c >> 2 === 1 && o ? 2 : o; },
    port(p) { for (let i = 0; i < 16; i++) { const b = p * 16 + i; if (!this.map[b]) continue; const v = this.pinv(b), o = this.ps[b]; if (v === o) continue; this.ps[b] = v; const h = this.dir[b]; if (h) { if (this.pcfg(b) >> 2 >= 2 && this.pcfg(b) & 3) continue; const x = v ? 1 : 0; if (x !== (o ? 1 : 0)) h.edge(b, x); this.level1(b); continue; } if (this.srv.has(b)) this.pulse(b, v); else if (this.buz.has(b) && this.tone(b, v)) continue; this.dirty = true; this.stopf[0] = 5; } },
    pulse: pt.pulse, tone: pt.tone, drive(b, v) { if (b === undefined) return; this.ext[b] = v; this.level1(b); }, level1(b) { this.setIn(b, this.ps[b] !== 0 && (this.ext[b] ?? (this.ps[b] === 4 ? 0 : 1)) ? 1 : 0); },
    setIn(b, h) { if (this.idr[b] === h) return; this.idr[b] = h; const n = b & 15, m = 1 << n; if ((this.af.x[n >> 2] >> 4 * (n & 3) & 15) === b >> 4 && (h ? this.ex.rt : this.ex.ft) & m) { this.ex.pr |= m; this.exl(); } },
    exl() { const p = this.ex.pr & this.ex.im, X = this.X; for (let i = 0; i < 5; i++) X.irq(6 + i, p >> i & 1); X.irq(23, p >> 5 & 31 ? 1 : 0); X.irq(40, p >> 10 & 63 ? 1 : 0); },
    feed([n], i, v) { this.vv[i] = v; if (this.dir[i]) { this.level1(i); return; } if (this.ps[i] > 1 && v > 3.7 && !FT(i)) this.note(`Pinul ${n} primește ${v.toFixed(1).replace('.', ',')} V și suportă cel mult 3,6 V. Alimentează modulul la 3V3 sau pune un divizor.`); this.setIn(i, v > (this.idr[i] ? 1.3 : 1.9) ? 1 : 0); },
    // ---- registrele ----
    rd(a, n) {
      const o = a & 0x3FF, w = this.rd32((a & ~3) >>> 0, n); return n === 4 ? w : n === 2 ? w >>> 8 * (a & 2) & 65535 : w >>> 8 * (a & 3) & 255; void o;
    },
    rd32(a) {
      if (a < 0x40000000) return a === 0x1FFFF7E0 ? 0xFFFF0080 | 0 : a === 0x1FFFF7E8 ? 0x066DFF53 : a === 0x1FFFF7EC ? 0x49808367 : a === 0x1FFFF7F0 ? 0x12345678 : -1; const o = a & 0x3FF, pg = a - o - 0x40000000;
      switch (pg) {
        case 0x10800: case 0x10C00: case 0x11000: { const p = (pg - 0x10800) / 0x400, g = this.g[p]; if (o === 0) return g.cr[0]; if (o === 4) return g.cr[1]; if (o === 8) { let v = 0; for (let i = 0; i < 16; i++) { const b = p * 16 + i; if (this.idr[b]) v |= 1 << i; } return v; } return o === 12 ? g.odr : 0; }
        case 0x10000: return o === 4 ? this.af.mapr : o >= 8 && o < 24 ? this.af.x[o - 8 >> 2] : 0; case 0x10400: return [this.ex.im, this.ex.em | 0, this.ex.rt, this.ex.ft, 0, this.ex.pr][o >> 2] | 0;
        case 0x21000: { const v = this.rcc[o] | 0; if (o === 0) return v | (v & 1) << 1 | (v >> 16 & 1) << 17 | (v >> 24 & 1) << 25; if (o === 4) return v & ~12 | (v & 3) << 2; if (o === 0x20) return v | (v & 1) << 1; if (o === 0x24) return v | (v & 1) << 1; return v; }
        case 0x22000: return o === 0 ? 0x32 : o === 12 ? this.fl.sr : o === 16 ? this.fl.cr : o === 0x1C ? 0x03FFFFFC : o === 0x20 ? -1 : 0;
        case 0x12400: case 0x12800: { const d = this.ad[pg === 0x12400 ? 0 : 1]; if (o === 0) return d.sr; if (o === 4) return d.c1; if (o === 8) return d.c2; if (o === 0x4C) { d.sr &= ~2; this.adl(); return d.dr; } if (o >= 0x2C && o < 0x38) return d.s[o - 0x2C >> 2]; if (o === 12 || o === 16) return d.m[o - 12 >> 2]; return 0; }
        case 0x12C00: case 0: case 0x400: case 0x800: { const i = pg === 0x12C00 ? 0 : 1 + pg / 0x400, t = this.tm[i]; if (o === 0x10) { this.tup(i); return t.sr; } if (o === 0x24) return this.cnt(t); if (o >= 0x34 && o < 0x44) return t.cc[o - 0x34 >> 2]; return { 0: t.c1, 4: t.c2, 12: t.di, 0x18: t.m[0], 0x1C: t.m[1], 0x20: t.ce, 0x28: t.psc, 0x2C: t.arr, 0x44: t.bd }[o] | 0; }
        case 0x13800: case 0x4400: case 0x4800: { const i = pg === 0x13800 ? 0 : pg / 0x400 - 16, u = this.us[i]; if (o === 0) return u.sr; if (o === 4) { u.sr &= ~0x2F; this.url(i); this.urx(i); return u.dr; } if (o === 8) return u.brr; return o < 24 ? u.c[o - 12 >> 2] | 0 : 0; }
        case 0x5400: case 0x5800: return this.i2rd(pg === 0x5400 ? 0 : 1, o); case 0x13000: case 0x3800: { const s = this.sp[pg === 0x13000 ? 0 : 1]; if (o === 0) return s.c1; if (o === 4) return s.c2; if (o === 8) return s.sr; if (o === 12) { s.sr &= ~1; this.spl(s); return s.dr; } return 0; }
        case 0x3000: return o === 12 ? 0 : this.r[a] | 0; case 0x2800: return o === 4 ? this.r[a] | 0x28 : this.r[a] | 0; case 0x5C00: return this.r[a] | 0;
      } return this.r[a] | 0;
    },
    wr(a, v, n) {
      if (a - 0x08000000 >>> 0 < 0x20000) { if (this.fl.cr & 1 && a >= 0x0801F000 && n === 2) { const i = a & 0x1FFFF; this.flash[i] &= v; this.flash[i + 1] &= v >> 8; this.fl.sr |= 0x20; this.kept = true; } return; }
      if (n < 4) { const s = 8 * (a & 3), m = (n === 1 ? 255 : 65535) << s, w = (a & ~3) >>> 0, pg = w - 0x40000000 & ~0x3FF, dr = (pg === 0x13800 || pg === 0x4400 || pg === 0x4800) && (w & 0x3FF) === 4 || (pg === 0x13000 || pg === 0x3800) && (w & 0x3FF) === 12 || (pg === 0x5400 || pg === 0x5800); v = dr || pg === 0x3000 ? v << s : this.rd32(w) & ~m | v << s & m; a = w; }
      v >>>= 0; const o = a & 0x3FF, pg = a - o - 0x40000000;
      switch (pg) {
        case 0x10800: case 0x10C00: case 0x11000: { const p = (pg - 0x10800) / 0x400, g = this.g[p]; if (o < 8) { g.cr[o >> 2] = v; this.pd = true; } else if (o === 12) g.odr = v & 65535; else if (o === 16) g.odr = (g.odr & ~(v >>> 16) | v) & 65535; else if (o === 20) g.odr &= ~v; else return; this.port(p); return; }
        case 0x10000: if (o === 4) { this.af.mapr = v & 0xF8FFFFFF; this.pd = true; } else if (o >= 8 && o < 24) this.af.x[o - 8 >> 2] = v & 65535; return;
        case 0x10400: { const e = this.ex, k = ['im', 'em', 'rt', 'ft'][o >> 2]; if (k) e[k] = v; else if (o === 16) e.pr |= v & e.im; else if (o === 20) e.pr &= ~v; this.exl(); return; }
        case 0x21000: this.rcc[o] = o === 0x24 ? v & 1 | (v >> 24 & 1 ? 0 : this.rcc[o] & 0xFE000000) : v; if (o === 4 || o === 0) { const c = this.rcc[4] | 0, m = Math.min(16, (c >> 18 & 15) + 2), h = (c & 3) === 2 ? (c >> 16 & 1 ? c >> 17 & 1 ? 4e6 : 8e6 : 4e6) * m : 8e6, x = h / ({ 8: 2, 9: 4, 10: 8, 11: 16, 12: 64, 13: 128, 14: 256, 15: 512 }[c >> 4 & 15] || 1); if (x !== this.hz) this.setHz(x); } return;
        case 0x22000: { const f = this.fl; if (o === 4) { if (v === 0xCDEF89AB) f.cr &= ~0x80; } else if (o === 12) f.sr &= ~v; else if (o === 16) { f.cr = v; if (v & 0x40 && v & 2) { const i = f.ar & 0x1FC00; if (i >= 0x1F000) { this.flash.fill(255, i, i + 1024); this.kept = true; } f.sr |= 0x20; f.cr &= ~0x40; } } else if (o === 20) f.ar = v; return; }
        case 0x12400: case 0x12800: { const d = this.ad[pg === 0x12400 ? 0 : 1]; if (o === 0) d.sr &= v; else if (o === 4) d.c1 = v; else if (o === 8) { const was = d.c2; d.c2 = v & ~0x0040000C; if (v >> 22 & 1 || (v & 1 && was & 1 && v === was)) this.conv(d); } else if (o >= 0x2C && o < 0x38) d.s[o - 0x2C >> 2] = v; else if (o === 12 || o === 16) d.m[o - 12 >> 2] = v; this.adl(); return; }
        case 0x12C00: case 0: case 0x400: case 0x800: return this.twr(pg === 0x12C00 ? 0 : 1 + pg / 0x400, o, v);
        case 0x13800: case 0x4400: case 0x4800: { const i = pg === 0x13800 ? 0 : pg / 0x400 - 16, u = this.us[i]; if (o === 0) u.sr &= v | 0xFFFFFF9F; else if (o === 4) this.utx(i, v & 255); else if (o === 8) u.brr = v; else if (o < 24) { u.c[o - 12 >> 2] = v; this.urx(i); } this.url(i); return; }
        case 0x5400: case 0x5800: return this.i2wr(pg === 0x5400 ? 0 : 1, o, v); case 0x13000: case 0x3800: return this.swr(pg === 0x13000 ? 0 : 1, o, v);
        case 0x3000: if (o === 0) { if (v === 0xCCCC || (v === 0xAAAA && this.wd)) { const me = this.wd = {}, ms = ((this.r[0x40003008] ?? 0xFFF) + 1) * (4 << Math.min(6, this.r[0x40003004] | 0)) / 40; this.after(ms * 1e6, () => { if (this.wd === me) { this.note('Câinele de pază a repornit placa.'); this.X.reset(); this.again = true; } }); } return; } this.r[a] = v; return;
      } this.r[a] = v;
    },
    // ---- convertorul analog-digital ----
    conv(d) { const ch = d.s[2] & 31, b = ch < 8 ? ch : ch < 10 ? 16 + ch - 8 : ch < 16 ? 32 + ch - 10 : -1, v = ch === 16 ? 1.43 : ch === 17 ? 1.2 : this.vv[b] || 0; d.dr = Math.max(0, Math.min(4095, Math.round(v / 3.3 * 4095))); d.sr |= 18; this.after(3500, () => {}); }, adl() { this.X.irq(18, this.ad.some(d => d.sr & 2 && d.c1 & 32) ? 1 : 0); },
    // ---- temporizatoarele: numărătorul se calculează din timp, evenimentele se programează ----
    cnt(t) { if (!(t.c1 & 1)) return t.cnt; return Math.floor((this.cy[0] - t.t0) / (t.psc + 1)) % (t.arr + 1); },
    tup(i) { const t = this.tm[i]; if (!(t.c1 & 1)) return; const p = (t.psc + 1) * (t.arr + 1), c = this.cy[0]; if (c - t.t0 >= p) { t.t0 += Math.floor((c - t.t0) / p) * p; if (!(t.c1 & 2)) t.sr |= 1; } },
    tl(i) { const t = this.tm[i], a = t.sr & t.di; if (i) this.X.irq(IRQ.tim[i], a & 0x5F ? 1 : 0); else { this.X.irq(25, a & 1); this.X.irq(27, a & 0x1E ? 1 : 0); } },
    tsch(i) { // următorul eveniment care cere o întrerupere
      const t = this.tm[i], g = ++t.gen; if (!(t.c1 & 1) || !(t.di & 0x1F)) return; const c = this.cy[0], k = t.psc + 1, p = k * (t.arr + 1); let nx = Infinity; if (t.di & 1) nx = t.t0 + (Math.floor((c - t.t0) / p) + 1) * p; for (let q = 0; q < 4; q++) if (t.di >> q + 1 & 1 && t.cc[q] <= t.arr) { const u = t.t0 + t.cc[q] * k; nx = Math.min(nx, u + Math.max(0, Math.floor((c - u) / p) + 1) * p); }
      this.after((nx - c) * 1e9 / this.hz, () => { if (t.gen !== g) return; const z = this.cy[0]; for (let q = 0; q < 4; q++) if (t.di >> q + 1 & 1 && t.cc[q] <= t.arr) { const u = t.t0 + t.cc[q] * k; if (z >= u && Math.floor((z - u) / p) !== Math.floor((c - u) / p)) t.sr |= 2 << q; } this.tup(i); this.tl(i); this.tsch(i); });
    },
    twr(i, o, v) {
      const t = this.tm[i], rb = () => { t.cnt = this.cnt(t); }, go = () => { t.t0 = this.cy[0] - t.cnt * (t.psc + 1); };
      if (o === 0x10) t.sr &= v; else if (o === 12) t.di = v; else if (o >= 0x34 && o < 0x44) t.cc[o - 0x34 >> 2] = v & 65535; else if (o === 0) { this.tup(i); rb(); const was = t.c1; t.c1 = v; if ((v & 1) && !(was & 1)) go(); } else if (o === 4) t.c2 = v; else if (o === 0x14) { if (v & 1) { if (!(t.c1 & 6)) t.sr |= 1; t.cnt = 0; go(); } t.sr |= v & 0x1E; } else if (o === 0x18 || o === 0x1C) t.m[o - 0x18 >> 2] = v; else if (o === 0x20) t.ce = v; else if (o === 0x24) { t.cnt = v & 65535; go(); } else if (o === 0x28) { this.tup(i); rb(); t.psc = v & 65535; go(); } else if (o === 0x2C) { this.tup(i); rb(); t.arr = v & 65535; if (t.cnt > t.arr) t.cnt = 0; go(); } else if (o === 0x44) t.bd = v; this.tl(i); if (o !== 0x10 || t.di) this.tsch(i); this.pd = true; this.stopf[0] = 5;
    },
    pwms() {
      this.pd = false; const w = {}; for (const [b, i, c, sh, ok] of TP) { if (!this.map[b]) continue; const k = this.pcfg(b); if (!(k & 3) || k >> 2 !== 2 || (ok && !ok.includes(this.af.mapr >> sh & 3))) continue; const t = this.tm[i]; if (!(t.ce >> 4 * c & 1) || !(t.c1 & 1)) continue; const m = t.m[c >> 1] >> (c & 1 ? 12 : 4) & 7; let d; if (m === 6) d = Math.min(1, t.cc[c] / (t.arr + 1)); else if (m === 7) d = 1 - Math.min(1, t.cc[c] / (t.arr + 1)); else if (m === 5) d = 1; else if (m === 4) d = 0; else if (m === 3) d = .5; else continue; if (t.ce >> 4 * c + 1 & 1) d = 1 - d; const f = this.hz / (t.psc + 1) / (t.arr + 1); w[b] = Math.round(d * 25500) / 100; (this.pf ||= {})[this.nm(b)] = f;
        if (this.srv.has(b) && f > 30 && f < 400) this.servo[b] = Math.max(0, Math.min(180, (d / f * 1e6 - 544) / 1856 * 180)); if (this.buz.has(b) && d > .002 && d < .998 && f < 20000) { if (!this.tones[b] || Math.abs(this.tones[b].f - f) > .5) { this.tones[b] = { f }; this.dirty = true; } } }
      for (const b in this.pwm) if (!(b in w)) { delete this.pwm[b]; if (this.buz.has(+b)) delete this.tones[b]; this.dirty = true; } for (const b in w) if (this.pwm[b] !== w[b]) { this.pwm[b] = w[b]; this.dirty = true; } for (let p = 0; p < 3; p++) this.port(p);
    },
    // ---- porturile seriale ----
    url(i) { const u = this.us[i], a = u.sr, c = u.c[0]; this.X.irq(IRQ.u[i], (a & 0x80 && c & 0x80) || (a & 0x40 && c & 0x40) || (a & 0x20 && c & 0x20) ? 1 : 0); },
    ubit(i) { return Math.max(16, this.us[i].brr || 16) / (i ? Math.min(36e6, this.hz) : this.hz) * 1e10; }, // zece biți, în nanosecunde
    utx(i, v) { const u = this.us[i]; if (!(u.c[0] & 8)) return; if (u.sh) { u.nx = v; u.sr &= ~0xC0; return; } u.sh = true; u.sr = u.sr & ~0x40 | 0x80; this.after(this.ubit(i), () => { this.emit(i, v); u.sh = false; if (u.nx !== undefined) { const x = u.nx; u.nx = undefined; this.utx(i, x); } else u.sr |= 0xC0; this.url(i); }); },
    emit(i, v) { if (i === 0) this.out(v); const h = this.dir[UART[i][0]]; if (h && h.byte && h.tx !== undefined) h.byte(v); },
    uartIn(b, c) { const i = UART.findIndex(x => x[1] === b); if (i < 0 || !(this.us[i].c[0] & 4) || !(this.us[i].c[0] >> 13 & 1)) return false; this.us[i].q.push(c); this.urx(i); return true; },
    urx(i) { const u = this.us[i]; if (u.sr & 0x20 || u.rb || !u.q.length || (u.c[0] & 0x2004) !== 0x2004) return; u.rb = true; this.after(this.ubit(i), () => { u.rb = false; if (!u.q.length) return; u.dr = u.q.shift(); u.sr |= 0x20; this.url(i); }); },
    send(t) { this.us[0].q.push(...new TextEncoder().encode(t)); this.urx(0); }, get rx() { return ''; }, set rx(t) { if (t) this.send(t); },
    // ---- SPI ----
    spl(s) { const i = this.sp.indexOf(s); this.X.irq(IRQ.sp[i], (s.sr & 1 && s.c2 & 64) || (s.sr & 2 && s.c2 & 128) ? 1 : 0); },
    swr(i, o, v) { const s = this.sp[i]; if (o === 0) s.c1 = v & 65535; else if (o === 4) s.c2 = v; else if (o === 12 && s.c1 & 64) { const ck = i ? P('B', 13) : this.af.mapr & 1 ? P('B', 3) : P('A', 5), da = i ? P('B', 15) : this.af.mapr & 1 ? P('B', 5) : P('A', 7), h = this.dir[ck]; const n = s.c1 >> 11 & 1, f = x => h && h.hw ? h.hw(x) : (this.has595 && this.bits(x, ck, da), 255); s.dr = n ? f(v >> 8 & 255) << 8 | f(v & 255) : f(v & 255); s.sr |= 3; } this.spl(s); },
    bits(v, ck, da) { this.afv = { [ck]: 0, [da]: 0 }; const put = (b, x) => { this.afv[b] = x; this.ps[b] = x; }; for (let i = 7; i >= 0; i--) { put(da, v >> i & 1); put(ck, 0); this.settle(); put(ck, 1); this.settle(); } put(ck, 0); this.settle(); this.dirty = true; },
    // ---- I2C, cu mașina de stări din F103 ----
    i2l(i) { const q = this.i2[i], e = q.c2 & 0x200, a = q.s1; this.X.irq(IRQ.i2[i], e && (a & 0x1F || (q.c2 & 0x400 && a & 0xC0)) ? 1 : 0); this.X.irq(IRQ.i2[i] + 1, q.c2 & 0x100 && a & 0xFF00 ? 1 : 0); },
    i2pins(i) { return i ? ['PB11', 'PB10'] : this.af.mapr & 2 ? ['PB9', 'PB8'] : ['PB7', 'PB6']; },
    i2t(i, k, f) { const q = this.i2[i], g = q.gen, per = 1e9 / Math.max(1e4, Math.min(4e5, ((q.c2 & 63) || 36) * 1e6 / ((q.cc & 4095) || 180) / (q.cc >> 15 & 1 ? 3 : 2))); this.after(per * k, () => { if (q.gen === g) { f(); this.i2l(i); } }); },
    i2rd(i, o) { const q = this.i2[i]; if (o === 0) return q.c1; if (o === 4) return q.c2; if (o === 0x10) { if (q.s1 & 64) { q.s1 &= ~64; if (q.held !== undefined) { const v = q.dr; q.dr = q.held; q.held = undefined; q.s1 = q.s1 & ~4 | 64; if (q.st === 'rx') this.i2in(i); this.i2l(i); return v; } } this.i2l(i); return q.dr; } if (o === 0x14) { q.seen = q.s1; return q.s1; } if (o === 0x18) { const v = q.s2; if (q.s1 & 2 && q.seen & 2) { q.s1 &= ~2; if (q.st === 'atx') { q.st = 'tx'; q.s1 |= 128; } else if (q.st === 'arx') { q.st = 'rx'; q.pre = 1; this.i2in(i); } this.i2l(i); } return v; } if (o === 0x1C) return q.cc; return o === 0x20 ? q.tr : 0; },
    // primirea unui octet; bitul ACK, sau cel dinainte cu POS, hotărăște dacă urmează altul
    i2in(i) { const q = this.i2[i]; if (q.busyrx) return; q.busyrx = true; this.i2t(i, 9, () => { q.busyrx = false; const v = this.i2rx(q.T, q.k++), ack = q.c1 >> 11 & 1 ? q.pre : q.c1 >> 10 & 1; q.pre = q.c1 >> 10 & 1; if (q.s1 & 64) { q.held = v; q.s1 |= 4; } else { q.dr = v; q.s1 |= 64; } if (!ack) q.st = 'rend'; if (q.c1 & 0x200) this.i2stop(i); else if (q.c1 & 0x100) this.i2start(i); else if (ack && q.held === undefined) this.i2in(i); }); },
    i2stop(i) { const q = this.i2[i]; this.i2close(q.T); q.c1 &= ~0x200; q.s2 = 0; q.st = 'idle'; q.gen++; q.busyrx = false; q.s1 &= ~(q.s1 & 64 ? 0x83 : 0x87); q.nx = undefined; this.pd = true; },
    i2start(i) { const q = this.i2[i]; q.gen++; q.busyrx = false; q.nx = undefined; this.i2close(q.T); q.st = 'start'; q.s1 &= ~0x84; this.i2t(i, 1, () => { q.c1 &= ~0x100; q.s1 |= 1; q.s2 = 3; q.st = 'sb'; }); },
    i2out(i, v) { const q = this.i2[i]; q.sh = true; this.i2t(i, 9, () => { q.sh = false; q.T.w.push(v); if (q.nx !== undefined) { const x = q.nx; q.nx = undefined; q.s1 |= 128; this.i2out(i, x); } else { q.s1 |= 132; if (q.c1 & 0x200) this.i2stop(i); else if (q.c1 & 0x100) this.i2start(i); } }); },
    i2wr(i, o, v) {
      const q = this.i2[i]; if (o === 4) q.c2 = v; else if (o === 0x1C) q.cc = v; else if (o === 0x20) q.tr = v; else if (o === 0x14) q.s1 &= v | 0xFF; else if (o === 0) { const up = v & ~q.c1; q.c1 = v; if (v & 0x8000) { this.i2close(q.T); Object.assign(q, { c1: v, c2: 0, s1: 0, s2: 0, st: 'idle', cc: 0, busyrx: false, held: undefined, sh: false }); q.gen++; return this.i2l(i); } if (!(v & 1)) { if (q.st !== 'idle') this.i2stop(i); q.s1 = 0; } else { const wait = (q.st === 'tx' && q.sh) || (q.st === 'rx' && q.busyrx); if (up & 0x200 && !wait) { if (q.st === 'idle' || q.st === 'start') q.c1 &= ~0x200; this.i2stop(i); } else if (up & 0x100 && !wait) this.i2start(i); } }
      else if (o === 0x10) { v &= 255; if (q.st === 'sb' && q.s1 & 1) { q.s1 &= ~1; q.st = 'adr'; const [a, c] = this.i2pins(i); this.i2t(i, 9, () => { const ok = this.i2open(q.T, v >> 1, a, c); q.k = 0; if (!ok) { q.s1 |= 1024; q.st = 'nak'; if (q.c1 & 0x200) this.i2stop(i); return; } q.s1 |= 2; q.s2 = v & 1 ? 3 : 7; q.st = v & 1 ? 'arx' : 'atx'; q.held = undefined; q.sh = false; }); } else if (q.st === 'tx') { q.s1 &= ~132; if (q.sh) q.nx = v; else { q.s1 |= 128; this.i2out(i, v); } } } this.i2l(i);
    },
    // ---- timpul ----
    run(dt, budget = 12) {
      if (this.paused) return dt; const X = this.X, t0 = performance.now(), start = this.ns(), end = start + dt * 1e9, acc = {}; let last = start; const book = () => { const n = this.ns(), d = n - last; last = n; if (d > 0) for (const { r, w } of this.mix) for (const k in r.cur) acc[k] = (acc[k] || 0) + r.cur[k] * d * w; };
      this.ubp[0] = this.stopAt && (this.bpf.size || this.mode !== 'run') ? 1 : 0; let n = 0;
      while (this.ns() < end) {
        const nx = Math.min(end, this.next / .016, this.al.length ? this.al[0].t : Infinity), lim = Math.min(this.c0 + Math.ceil((nx - this.n0) * this.hz / 1e9), this.cy[0] + this.hz / 200); let c = 0; if (lim > this.cy[0]) c = X.run(lim);
        if (c === 1) { const q = this.dw && this.lineAt(this.fpc[0]); throw new S0.RunError(`Programul a folosit o adresă de memorie care nu există${q ? '' : ' și placa s-a blocat'}. Verifică pointerii și indicii tablourilor.`, q ? q.line : 0); } if (c === 2 || this.again) { this.again = false; this.boot(); } if (c === 4 && this.check()) break;
        const t = this.ns(); while (this.al.length && this.al[0].t <= t + .01) { const e = this.al.shift(); if (e.f) e.f(); }
        if (t * .016 >= this.next - .5) { const go = this.ev.filter(e => e.t <= t * .016 + .5).sort((a, b) => a.t - b.t); this.ev = this.ev.filter(e => !go.includes(e)); this.next = Infinity; this.ev.forEach(e => { if (e.t < this.next) this.next = e.t; }); go.forEach(e => e.f()); this.dirty = true; }
        if (this.pd) this.pwms(); if (this.dirty) { book(); this.settle(); } if ((++n & 15) === 0 && performance.now() - t0 > budget) break;
      }
      book(); const span = this.ns() - start || 1; this.avg = {}; for (const k in acc) this.avg[k] = acc[k] / span; return span / 1e9;
    },
    keep() { if (this.kept) StmSim.ee = { sig: this.len, d: this.flash.slice(0x1F000) }; },
    // ---- depanare la nivel de sursă ----
    debug(info) { this.dw = new (typeof Dbg !== 'undefined' ? Dbg : require('./dbg.js'))(info); this.stopAt = this.dw.at; this.bpf = new Set(); this.bpm.fill(0); for (const pc of this.stopAt.keys()) { const i = (pc & 0x1FFFF) >> 1; this.bpm[i >> 3] |= 1 << (i & 7); } },
    lineAt(pc) { let b = null; for (const [a, q] of this.stopAt) if (a <= pc && q.fn && pc < q.fn.hi && pc >= q.fn.lo && (!b || a > b.pc)) b = q; return b; },
    check() { const q = this.stopAt.get(this.R[15]); this.sbp[0] = 1; if (!q) return false; const sp = this.R[13], m = this.mode, k = q.file + ':' + q.line; if (this.over) { this.over = false; return false; } if (this.bpf.has(k) && !(m !== 'run' && k === this.from && sp === this.sp1) || m === 'step' && !(k === this.from && sp === this.sp1) || (m === 'next' && sp >= this.sp1 && !(k === this.from && sp === this.sp1)) || (m === 'out' && sp > this.sp1)) { this.paused = q; this.mode = 'run'; this.sp1 = sp; return true; } return false; },
    go(mode) { if (!this.paused) return; this.from = this.paused.file + ':' + this.paused.line; this.paused = null; this.over = true; this.sbp[0] = 0; this.mode = mode; },
    vars() { const q = this.paused; if (!q) return []; const rd = (a, n) => { a >>>= 0; const o = a - 0x20000000, f = a - 0x08000000; return o >= 0 && o < 0x5000 ? this.ram.slice(o, o + n) : f >= 0 && f < 0x20000 ? this.flash.slice(f, f + n) : new Uint8Array(n); }; return this.dw.vars(q.pc, { rd, reg: r => this.R[r], regb: (r, n) => new Uint8Array(this.R.slice(r, r + 2).buffer).slice(0, n) }); }
  });
  Object.defineProperty(StmSim.prototype, 'time', { get() { return this.ns() / 1e9; } });
  return StmSim;
})();
if (typeof module !== 'undefined') module.exports = StmSim;
