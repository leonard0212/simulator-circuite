// Piese care vorbesc direct pe fir, cu protocoalele și timpii din foile de catalog. Le folosesc plăcile emulate la nivel de pin:
// Pico, Arduino Uno cu biblioteci originale și STM32. Placa (s) oferă: clk {nanos, createAlarm}, drive(pin, nivel), ps[pin] = starea dată
// de procesor, nm(pin) = numele din circuit, dev(p) = starea piesei, ctl(p, k) = reglajul ei, pw[p.id] = are alimentare.
var Bus = (() => {
  const I2 = () => typeof I2CDev !== 'undefined' ? I2CDev : require('./i2c.js'), C = Circuit;
  // ---- piese care vorbesc direct pe fir, cu timpi de microsecunde ----
  // stăpânul e placa: m = nivelul dat de ea (0 = trage în jos, 1 = liber sau sus)
  class I2CWire { // magistrala I2C făcută din pini (SoftI2C și i2c.scan)
    constructor(s, sda, scl) { Object.assign(this, { s, sda, scl, a: 1, c: 1, on: false, out: 1 }); }
    edge(b, m) {
      if (b === this.sda) { if (this.c && m !== this.a) { this.a = m; if (!m) { this.flush(); this.on = true; this.n = 0; this.v = 0; this.st = 'addr'; this.out = 1; this.put(1); } else { this.flush(); this.on = false; this.put(1); } } this.a = m; return; }
      if (m === this.c) return; this.c = m; if (!this.on) return; if (m) { if (this.n < 8 && this.st !== 'read') this.v = this.v << 1 | (this.a & 1); if (this.n === 8 && this.st === 'read') this.nak = this.a; return this.n++; }
      // pe frontul coborâtor se pregătește bitul următor
      if (this.n === 9) { this.put(1); this.n = 0; this.v = 0; if (this.st === 'addrR') { this.st = 'read'; this.k = 0; } if (this.st === 'read') { if (this.nak) { this.st = 'idle'; return; } this.cur = this.s.i2rx(this, this.k++); } this.nak = 0; }
      if (this.st === 'read') { this.put(this.n < 8 ? this.cur >> 7 - this.n & 1 : 1); return; }
      if (this.n === 8) { let ok = false; if (this.st === 'addr') { ok = this.s.i2open(this, this.v >> 1, this.s.nm(this.sda), this.s.nm(this.scl)); this.st = !ok ? 'idle' : this.v & 1 ? 'addrR' : 'write'; } else if (this.st === 'write') { this.w.push(this.v); ok = true; } if (ok) this.put(0); }
    }
    put(v) { if (v !== this.out) { this.out = v; this.s.drive(this.sda, v); } }
    flush() { this.s.i2close(this); }
  }
  class Neo { // WS2812: 1 înseamnă impuls lung
    constructor(s, b, p) { Object.assign(this, { s, b, p, v: 0, n: 0, l: [] }); this.al = s.clk.createAlarm(() => { const d = s.dev(p); if (this.l.length >= 3) { d.px = []; for (let i = 0; i + 2 < this.l.length; i += 3) d.px.push([this.l[i + 1], this.l[i], this.l[i + 2]]); d.ver = (d.ver || 0) + 1; } this.l = []; this.n = this.v = 0; }); }
    edge(b, m) { const t = this.s.clk.nanos; if (m) { this.t = t; return; } if (this.t === undefined) return; this.v = this.v << 1 | (t - this.t > 600 ? 1 : 0); if (++this.n === 8) { this.l.push(this.v & 255); this.n = this.v = 0; } this.al.schedule(60000); }
  }
  class Dht {
    constructor(s, b, p) { Object.assign(this, { s, b, p, q: [] }); this.al = s.clk.createAlarm(() => this.go()); }
    go() { const e = this.q.shift(); if (!e) return; this.s.drive(this.b, e[0]); if (this.q.length) this.al.schedule(e[1] * 1000); }
    edge(b, m) {
      const t = this.s.clk.nanos; if (!m) { this.t = t; return; } if (this.t === undefined || t - this.t < 8e5 || !this.s.pw[this.p.id]) return; this.t = undefined; const T = this.s.ctl(this.p, 't'), H = this.s.ctl(this.p, 'h'), d = this.p.type === 'dht11' ? [Math.round(H), 0, Math.round(T), 0] : (() => { const a = Math.round(H * 10), c = Math.round(Math.abs(T) * 10); return [a >> 8, a & 255, c >> 8 | (T < 0 ? 128 : 0), c & 255]; })();
      d.push(d.reduce((a, x) => a + x) & 255); this.q = [[1, 25], [0, 80], [1, 80]]; for (const x of d) for (let i = 7; i >= 0; i--) this.q.push([0, 50], [1, x >> i & 1 ? 70 : 26]); this.q.push([0, 50], [1, 1]); this.go();
    }
  }
  class Ds { // DS18B20 pe 1-Wire
    constructor(s, b, p) { Object.assign(this, { s, b, p, st: 'rom', q: [] }); this.al = s.clk.createAlarm(() => this.go()); const r = [0x28, 0xA1, p.id & 255, p.id >> 8 & 255, 0x16, 0x03, 0]; this.rom = [...r, this.crc(r)]; this.rst(); }
    rst() { this.st = 'cmd'; this.v = this.n = 0; this.tx = null; } crc(l) { let c = 0; for (let x of l) for (let i = 0; i < 8; i++) { const m = (c ^ x) & 1; c >>= 1; if (m) c ^= 0x8C; x >>= 1; } return c; }
    go() { const e = this.q.shift(); if (!e) return; this.s.drive(this.b, e[0]); if (this.q.length) this.al.schedule(e[1] * 1000); }
    bits(l) { this.tx = l.flatMap(x => [0, 1, 2, 3, 4, 5, 6, 7].map(i => x >> i & 1)); }
    edge(b, m) {
      const t = this.s.clk.nanos; if (!m) { this.t = t; if (this.tx && this.tx.length && this.s.pw[this.p.id]) { const x = this.tx[0]; if (!x) { this.s.drive(this.b, 0); this.q = [[1, 0]]; this.al.schedule(30000); } } return; }
      if (this.t === undefined) return; const w = t - this.t; this.t = undefined; if (!this.s.pw[this.p.id]) return; if (w > 400000) { this.rst(); this.q = [[0, 120], [1, 1]]; this.al.schedule(30000); return; } if (this.tx) { this.tx.shift(); if (!this.tx.length) { this.tx = null; if (this.st === 'srch') this.dir = true; } return; }
      const x = w < 15000 ? 1 : 0; if (this.st === 'srch' && this.dir) { this.dir = false; const r = this.rom[this.i >> 3] >> (this.i & 7) & 1; if (x !== r) { this.st = 'off'; return; } if (++this.i >= 64) { this.st = 'cmd'; return; } this.search(); return; } if (this.st === 'off' || this.st === 'srch') return;
      this.v |= x << this.n; if (++this.n < 8) return; const v = this.v; this.v = this.n = 0; if (this.skip) { this.skip--; if (this.mt) { this.mt.push(v); if (!this.skip) { if (this.mt.join() !== this.rom.join()) this.st = 'off'; this.mt = null; } } return; }
      if (v === 0xF0) { this.st = 'srch'; this.i = 0; this.search(); } else if (v === 0x33) this.bits(this.rom); else if (v === 0x55) { this.skip = 8; this.mt = []; } else if (v === 0x4E) this.skip = 3; else if (v === 0x44) this.T = Math.round(this.s.ctl(this.p, 't') * 16); else if (v === 0xBE) { const c = (this.T ?? 1360) & 65535, r = [c & 255, c >> 8, 75, 70, 127, 255, 12, 16]; this.bits([...r, this.crc(r)]); }
    }
    search() { const r = this.rom[this.i >> 3] >> (this.i & 7) & 1; this.tx = [r, 1 - r]; }
  }

  class Tm { // TM1637: biții intră pe frontul crescător al CLK, început și sfârșit pe DIO cât CLK e sus
    constructor(s, c, d, p) { Object.assign(this, { s, c, d, p, C: 1, D: 1, on: false, l: [], n: 0, v: 0, a: 0 }); }
    edge(b, m) {
      if (b === this.c) { this.C = m; if (!this.on) return; if (m) { if (this.n < 8) this.v |= this.D << this.n; this.n++; } else if (this.n === 8) this.s.drive(this.d, 0); else if (this.n === 9) { this.s.drive(this.d, 1); this.l.push(this.v); this.n = this.v = 0; } return; }
      this.D = m; if (!this.C || this.n === 9 && !m) return; if (!m) { this.on = true; this.l = []; this.n = this.v = 0; return; } if (!this.on) return; this.on = false; if (this.n === 9) { this.s.drive(this.d, 1); this.l.push(this.v); } const [k, ...r] = this.l, d = this.s.dev(this.p); if (k === undefined || !this.s.pw[this.p.id]) return;
      if ((k & 0xC0) === 0xC0) { d.seg ||= [0, 0, 0, 0]; r.forEach((x, i) => { const j = (k & 7) + i; if (j < 4) d.seg[j] = x; }); } else if ((k & 0xC0) === 0x80) d.br = k & 8 ? k & 7 : -1; else return; d.ver = (d.ver || 0) + 1;
    }
  }
  class Max { // MAX7219: 16 biți pe CLK, preluați când urcă CS
    constructor(s, p, din, clk, cs) { Object.assign(this, { s, p, din, clk, cs, v: 0, D: 0 }); }
    edge(b, m) { if (b === this.din) this.D = m; else if (b === this.clk) { if (m) this.v = (this.v << 1 | this.D) & 65535; } else if (m && this.s.pw[this.p.id]) { const r = this.v >> 8 & 15, x = this.v & 255, d = this.s.dev(this.p); d.m ||= new Uint8Array(8); if (r > 0 && r < 9) d.m[r - 1] = x; else if (r === 12) d.on = !!(x & 1); else if (r === 10) d.br = x & 15; else return; d.ver = (d.ver || 0) + 1; } }
  }
  class Ir { // receptor de infraroșu: cadre NEC
    constructor(s, b, p) { Object.assign(this, { s, b, p, q: [] }); this.al = s.clk.createAlarm(() => this.go()); this.al.schedule(3e7); }
    go() { if (this.s.dir[this.b] !== this) return; if (!this.q.length) { const d = this.s.dev(this.p); if (d.ir && d.ir.length && this.s.pw[this.p.id]) { const c = d.ir.shift(); if (!d.ir.length) d.ir = null; this.q = [[0, 9000], [1, 4500]]; for (const x of [0, 255, c & 255, ~c & 255]) for (let i = 0; i < 8; i++) this.q.push([0, 560], [1, x >> i & 1 ? 1690 : 560]); this.q.push([0, 560], [1, 40000]); } } const e = this.q.shift(); if (!e) { this.al.schedule(3e7); return; } this.s.drive(this.b, e[0]); this.al.schedule(e[1] * 1000); }
    edge() {}
  }

  class Hx { // HX711: 24 de biți în complement față de doi, apoi 1 la 3 impulsuri pentru amplificare
    constructor(s, dt, ck, p) { Object.assign(this, { s, dt, ck, p, n: 0, K: 0 }); this.al = s.clk.createAlarm(() => this.rdy()); this.al.schedule(1e8); }
    rdy() { if (this.s.dir[this.dt] !== this) return; if (this.s.pw[this.p.id]) { this.v = Math.round(this.s.ctl(this.p, 'g') * 420 + 8000 + (Math.random() - .5) * 60) & 0xFFFFFF; this.n = 0; this.on = true; this.s.drive(this.dt, 0); } else this.al.schedule(1e8); }
    edge(b, m) { if (b !== this.ck || m === this.K) return; this.K = m; if (!m || !this.on) return; this.n++; if (this.n <= 24) this.s.drive(this.dt, this.v >> 24 - this.n & 1); else { this.s.drive(this.dt, 1); if (this.n === 25) this.al.schedule(9e7); } }
  }
  class Hd { // LCD paralel HD44780, pe 4 fire de date: se refolosește modelul ecranului I2C
    constructor(s, p, l) { Object.assign(this, { s, p, l, v: 8 }); }
    edge(b, m) { const i = this.l.indexOf(b), k = [1, 4, 16, 32, 64, 128][i]; this.v = m ? this.v | k : this.v & ~k; if (i === 1 && this.s.pw[this.p.id]) I2().M.lcd.tx(this.s, this.p, [this.v], this.s.dev(this.p)); }
  }
  class Ser { // modul cu port serial: Bluetooth, GPS, A02YYUW
    constructor(s, p, tx, rx) { Object.assign(this, { s, p, tx, rx, T: 1e9 / 9600, n: -1, q: [] }); this.al = s.clk.createAlarm(() => this.out()); this.in = s.clk.createAlarm(() => this.bit()); this.al.schedule(5e6); }
    on() { return this.s.dir[this.tx] === this || this.s.dir[this.rx] === this; }
    out() {
      if (!this.on()) return; if (!this.q.length) { const d = this.s.dev(this.p); if (!d.q || !this.s.pw[this.p.id] || this.tx === undefined) { this.s.drive(this.tx, 1); return this.al.schedule(4e6); } const c = d.q.charCodeAt(0) & 255; d.q = d.q.slice(1); if (this.s.uartIn && this.s.uartIn(this.tx, c)) return this.al.schedule(this.T * 10); this.q = [0, ...[0, 1, 2, 3, 4, 5, 6, 7].map(i => c >> i & 1), 1]; }
      this.s.drive(this.tx, this.q.shift()); this.al.schedule(this.T);
    }
    edge(b, m) { if (b === this.rx && !m && this.n < 0) { this.n = 0; this.v = 0; this.in.schedule(this.T * 1.5); } }
    bit() { if (this.n < 8) { if (this.s.ps[this.rx] !== 0) this.v |= 1 << this.n; this.n++; this.in.schedule(this.T); return; } this.n = -1; this.byte(this.v); }
    byte(v) { if (this.p.type !== 'bt' || !this.s.pw[this.p.id]) return; const d = this.s.dev(this.p); d.raw = [...(d.raw || []), v].slice(-600); d.log = new TextDecoder().decode(Uint8Array.from(d.raw)).slice(-400); d.ver = (d.ver || 0) + 1; }
  }

  // ---- magistrala SPI: un octet intră, unul iese; aceeași cale pentru SPI făcut din pini și pentru circuitul din procesor ----
  class Spi {
    constructor(s, sck, mosi, miso) { Object.assign(this, { s, sck, mosi, miso, l: [], c: 0, D: 1, v: 0, n: 0, o: 255 }); }
    set(l) { this.l = l.map(q => this.l.find(o => o.p === q.p && o.cs === q.cs) || Object.assign(q, { on: q.cs === undefined || this.s.ps[q.cs] === 0, m: new Dev[q.p.type](this.s, q.p, q.dc) })); return this; }
    act() { return this.l.find(q => q.on && this.s.pw[q.p.id]); }
    edge(b, m) {
      let q; if ((q = this.l.find(x => x.cs === b))) { if (q.on === !m) return; q.on = !m; this.n = this.v = 0; if (q.on) { q.m.sel && q.m.sel(); this.o = q.m.o ?? 255; this.put(); } else { q.m.end && q.m.end(); if (this.miso !== undefined) this.s.drive(this.miso, 1); } return; }
      if (b === this.mosi) { this.D = m; return; } if (b !== this.sck || m === this.c) return; this.c = m; if (!this.act()) return;
      if (m) { this.v = (this.v << 1 | this.D) & 255; if (++this.n === 8) { this.o = this.byte(this.v); this.n = 0; } } else this.put();
    }
    put() { if (this.miso !== undefined) this.s.drive(this.miso, this.o >> 7 - this.n & 1); }
    // întoarce ce va trimite piesa în octetul următor
    byte(v) { const q = this.act(); return q ? q.m.o = q.m.byte(v) & 255 : 255; }
    hw(v) { const q = this.act(); if (!q) return 255; const o = q.m.o ?? 255; this.byte(v); return o; }
  }
  class Shift { // MAX7219: 16 biți, preluați când urcă CS
    constructor(s, p) { Object.assign(this, { s, p, v: 0, k: 0 }); } byte(v) { this.v = (this.v << 8 | v) & 65535; this.k++; return 255; }
    end() { if (this.k > 1) { const q = new Max(this.s, this.p); q.v = this.v; q.edge(-1, 1); } this.k = 0; }
  }
  class Tc { constructor(s, p) { this.s = s; this.p = p; } sel() { this.w = Math.round(Math.max(0, this.s.ctl(this.p, 't')) * 4) << 3; this.o = this.w >> 8; this.k = 0; } byte() { return this.k++ ? 0 : this.w & 255; } }
  class Tft { // ILI9341 și ST7735: fereastră de adrese, orientare, 16 sau 18 biți pe punct
    constructor(s, p, dc) { const big = p.type === 'tft24'; Object.assign(this, { s, p, dc, big, W: big ? 240 : 128, H: big ? 320 : 160, md: 0, cm: 5, x0: 0, x1: 0, y0: 0, y1: 0, a: [], px: [] }); this.b = new Uint16Array(this.W * this.H); }
    byte(v) {
      const d = this.s.dev(this.p); if (this.dc !== undefined && this.s.ps[this.dc] === 0) { this.c = v; this.a = []; if (v === 0x2C) { this.x = this.x0; this.y = this.y0; this.px = []; } else if (v === 0x29) d.on = true; else if (v === 0x28) d.on = false; else if (v === 0x20) d.inv = false; else if (v === 0x21) d.inv = true; else if (v === 1) this.md = 0; else return 0; d.fb = this.b; d.ver = (d.ver || 0) + 1; return 0; }
      if (this.c === 0x2C) { const q = this.px; q.push(v); if (this.cm === 6) { if (q.length < 3) return 0; this.dot((q[0] & 0xF8) << 8 | (q[1] & 0xFC) << 3 | q[2] >> 3); } else { if (q.length < 2) return 0; this.dot(q[0] << 8 | q[1]); } this.px = []; if (++this.x > this.x1) { this.x = this.x0; if (++this.y > this.y1) this.y = this.y0; d.ver = (d.ver || 0) + 1; } return 0; }
      this.a.push(v); const a = this.a, w = a.length === 4; if (this.c === 0x2A && w) { this.x0 = a[0] << 8 | a[1]; this.x1 = a[2] << 8 | a[3]; } else if (this.c === 0x2B && w) { this.y0 = a[0] << 8 | a[1]; this.y1 = a[2] << 8 | a[3]; } else if (this.c === 0x36) this.md = v; else if (this.c === 0x3A) this.cm = v & 7; return 0;
    }
    dot(c) { let x = this.x, y = this.y; const m = this.md; if (m & 0x20) [x, y] = [y, x]; if (!(m & 0x40)) x = this.W - 1 - x; if (this.big ? m & 0x80 : !(m & 0x80)) y = this.H - 1 - y; if (x < 0 || y < 0 || x >= this.W || y >= this.H) return; if (this.big !== !!(m & 8)) c = c >> 11 | c & 0x7E0 | (c & 31) << 11; this.b[x + y * this.W] = c; }
  }
  // card SD în modul SPI, cu un volum FAT16 gol de 32 MB; conținutul rămâne cât timp e deschisă pagina
  const cards = {}, SEC = 512, TOT = 65536, SPC = 8, FATS = 32, ROOT = 32;
  function card(id) {
    if (cards[id]) return cards[id]; const m = cards[id] = new Map(), b = new Uint8Array(SEC), w = (o, v, n = 2) => { for (let i = 0; i < n; i++) b[o + i] = v >>> 8 * i & 255; }; b.set([0xEB, 0x3C, 0x90, ...[...'MSDOS5.0'].map(c => c.charCodeAt(0))]); w(11, SEC); b[13] = SPC; w(14, 1); b[16] = 2; w(17, ROOT * 16); w(19, 0); b[21] = 0xF8; w(22, FATS); w(24, 63); w(26, 255); w(32, TOT, 4); b[36] = 0x80; b[38] = 0x29; w(39, 0x20261228, 4); b.set([...'SIMULATOR  FAT16   '].map(c => c.charCodeAt(0)), 43); w(510, 0xAA55); m.set(0, b); for (const f of [1, 1 + FATS]) { const t = new Uint8Array(SEC); t.set([0xF8, 0xFF, 0xFF, 0xFF]); m.set(f, t); } return m;
  }
  // fișierele de pe card, citite din volum
  function files(id) { const m = cards[id]; if (!m) return []; const rd = n => m.get(n) || new Uint8Array(SEC), l = [], R = 1 + 2 * FATS, D = R + ROOT; for (let i = 0; i < ROOT * 16; i++) { const e = rd(R + (i >> 4)).subarray((i & 15) * 32, (i & 15) * 32 + 32); if (!e[0]) break; if (e[0] === 0xE5 || e[11] & 0x18) continue; const t = (a, z) => String.fromCharCode(...e.subarray(a, z)).trim(), n = t(0, 8) + (t(8, 11) ? '.' + t(8, 11) : ''), size = e[28] | e[29] << 8 | e[30] << 16 | e[31] << 24; let c = e[26] | e[27] << 8, o = []; while (c > 1 && c < 0xFFF0 && o.length < Math.min(size, 65536)) { for (let k = 0; k < SPC && o.length < size; k++) o.push(...rd(D + (c - 2) * SPC + k)); const f = rd(1 + (c >> 8)); c = f[(c & 255) * 2] | f[(c & 255) * 2 + 1] << 8; } l.push({ n, size, t: new TextDecoder().decode(Uint8Array.from(o.slice(0, size))) }); } return l; }
  class Sd {
    constructor(s, p) { Object.assign(this, { s, p, q: [], c: [], idle: true }); this.m = card(p.id); }
    sel() { this.c = []; if (!this.w) this.q = []; } end() { this.multi = undefined; }
    rd(n) { this.q.push(0xFF, 0xFE, ...(this.m.get(n) || new Uint8Array(SEC)), 0, 0); }
    byte(v) {
      if (this.w) { const w = this.w; if (!w.d) { if (v === 0xFE || v === 0xFC) w.d = []; else if (v === 0xFD) { this.w = null; this.q.push(0xFF, 0, 0xFF); } } else { w.d.push(v); if (w.d.length === SEC + 2) { this.m.set(w.n, Uint8Array.from(w.d.slice(0, SEC))); this.s.dev(this.p).ver = (this.s.dev(this.p).ver || 0) + 1; this.q.push(0xE5, 0, 0, 0xFF); if (w.many) { w.d = null; w.n++; } else this.w = null; } } }
      else { if (this.c.length || (v & 0xC0) === 0x40) this.c.push(v); if (this.c.length === 6) { this.cmd(this.c[0] & 63, (this.c[1] << 24 | this.c[2] << 16 | this.c[3] << 8 | this.c[4]) >>> 0); this.c = []; } }
      if (!this.q.length && this.multi !== undefined) this.rd(this.multi++); return this.q.length ? this.q.shift() : 255;
    }
    cmd(n, a) {
      const r = (...x) => { this.q.push(0xFF, ...x); }, i = this.idle ? 1 : 0, app = this.app; this.app = false;
      if (n === 0) { this.idle = true; this.q = []; this.w = null; r(1); } else if (n === 8) r(i, 0, 0, 1, 0xAA); else if (n === 55) { this.app = true; r(i); } else if (n === 41 && app) { this.idle = false; r(0); } else if (n === 58) r(i, 0xC0, 0xFF, 0x80, 0); else if (n === 13) r(0, 0); else if (n === 9 || n === 10) { r(0, 0xFF, 0xFE); const z = TOT / 1024 - 1; this.q.push(...(n === 9 ? [0x40, 0x0E, 0, 0x32, 0x5B, 0x59, 0, z >> 16, z >> 8 & 255, z & 255, 0x7F, 0x80, 0x0A, 0x40, 0, 1] : [3, 83, 68, 83, 73, 77, 67, 68, 16, 0, 0, 0, 1, 1, 0xAC, 1]), 0, 0); }
      else if (n === 17) { r(0); this.rd(a); } else if (n === 18) { r(0); this.multi = a; } else if (n === 12) { this.multi = undefined; this.q = []; r(0xFF, 0, 0, 0xFF); } else if (n === 24 || n === 25) { r(0); this.w = { n: a, many: n === 25 }; } else if (n === 32) { this.e0 = a; r(0); } else if (n === 33) { this.e1 = a; r(0); } else if (n === 38) { for (let k = this.e0; k <= this.e1; k++) this.m.delete(k); r(0, 0, 0xFF); } else r([16, 23, 59].includes(n) ? 0 : i | 4);
    }
  }
  class Rf { // cititorul MFRC522 la nivel de registre și un card MIFARE Classic
    constructor(s, p) { Object.assign(this, { s, p, r: new Uint8Array(64), f: [], cmd: 0, ad: null, st: '' }); }
    crc(l) { let c = 0x6363; for (let b of l) { b ^= c & 255; b = (b ^ b << 4) & 255; c = c >> 8 ^ b << 8 ^ b << 3 ^ b >> 4; } return [c & 255, c >> 8 & 255]; }
    sel() { this.ad = null; }
    get(a) { if (a === 0x09) return this.f.shift() ?? 0; if (a === 0x0A) return this.f.length; if (a === 0x37) return 0x92; if (a === 1) return this.cmd; return this.r[a]; }
    byte(v) { if (this.ad === null) { this.ad = v; return v & 128 ? this.get(v >> 1 & 63) : 0; } if (this.ad & 128) { return v & 128 ? this.get((this.ad = v) >> 1 & 63) : 0; } this.put(this.ad >> 1 & 63, v); return 0; }
    put(a, v) {
      if (a === 9) { if (this.f.length < 64) this.f.push(v); return; } if (a === 0x0A) { if (v & 128) this.f = []; return; } if (a === 4 || a === 5) { this.r[a] = v & 128 ? this.r[a] | v & 127 : this.r[a] & ~v; return; } this.r[a] = v;
      if (a === 1) { this.cmd = v & 15; if (this.cmd === 15) { this.r.fill(0); this.f = []; this.cmd = 0; } else if (this.cmd === 3) { [this.r[0x22], this.r[0x21]] = this.crc(this.f); this.f = []; this.r[5] |= 4; } else if (this.cmd === 14) { this.f = []; if (this.uid()) this.r[8] |= 8; this.r[4] |= 0x10; this.cmd = 0; } } if (a === 0x0D && v & 128 && this.cmd === 12) this.air(v & 7);
    }
    uid() { const k = this.s.pw[this.p.id] && +this.p.key || 0; if (k !== this.k) { this.k = k; this.st = ''; this.r[8] &= ~8; } return { 1: [0xDE, 0xAD, 0xBE, 0xEF], 2: [0x04, 0xA2, 0x19, 0x7C] }[k]; }
    air(bits) {
      const l = this.f, u = this.uid(), bcc = u && u.reduce((a, x) => a ^ x), M = this.mem ||= {}; this.f = []; this.r[6] = 0; this.r[0x0C] = 0; let o = null;
      if (u) { if (l.length === 1 && bits === 7) { if (l[0] === 0x52 || (l[0] === 0x26 && this.st !== 'halt')) { if (this.st === 'act' && l[0] === 0x26) this.st = ''; else { this.st = 'rdy'; o = [4, 0]; } } } else if (this.wr !== undefined && l.length === 18) { M[this.k + '.' + this.wr] = l.slice(0, 16); this.wr = undefined; o = [0x0A]; this.r[0x0C] = 4; } else if (l[0] === 0x93 && l[1] === 0x20) o = [...u, bcc]; else if (l[0] === 0x93 && l[1] === 0x70) { this.st = 'act'; o = [8, ...this.crc([8])]; } else if (l[0] === 0x50) this.st = 'halt'; else if (this.r[8] & 8 && l[0] === 0x30) { const d = M[this.k + '.' + l[1]] || (l[1] ? new Array(16).fill(0) : [...u, bcc, 8, 4, 0, 1, 2, 3, 4, 5, 6, 7, 8]); o = [...d, ...this.crc(d)]; } else if (this.r[8] & 8 && l[0] === 0xA0) { this.wr = l[1]; o = [0x0A]; this.r[0x0C] = 4; } }
      if (o) { this.f = o; this.r[4] |= 0x30; } else this.r[4] |= 1;
    }
  }
  const Dev = { matrix: Shift, max6675: Tc, tft18: Tft, tft24: Tft, sd: Sd, rfid: Rf }, SPI = { matrix: ['CLK', 'DIN', '', 'CS'], max6675: ['SCK', '', 'SO', 'CS'], tft18: ['SCL', 'SDA', '', 'CS', 'DC'], tft24: ['SCK', 'MOSI', 'MISO', 'CS', 'DC'], sd: ['SCK', 'MOSI', 'MISO', 'CS'], rfid: ['SCK', 'MOSI', 'MISO', 'SDA'] };

  // leagă pinii de piesele cu protocol propriu: pin → obiect cu edge(pin, nivel)
  function bind(s, at, old) {
    const f = s.f, dir = {}, spi = {}, keep = (b, k, mk) => dir[b] = old[b] && old[b].k === k ? old[b] : Object.assign(mk(), { k }), group = (k, l, mk) => { if (!l.every(x => x !== undefined) || new Set(l).size !== l.length) return; const o = l.map(b => old[b]).find(x => x && x.k === k) || Object.assign(mk(), { k }); l.forEach(b => { dir[b] = o; }); };
    for (const p of s.st.parts) {
      const pins = q => q ? at[f(C.net(p, q))] || [] : [], one = q => pins(q)[0], D = C.DEF[p.type];
      if (D.i2c || p.type === 'rtc') { const a = one('SDA'), c = one('SCL'); group('i' + a + ',' + c, [a, c], () => new I2CWire(s, a, c)); } else if (/^neo/.test(p.type)) pins('DIN').forEach(b => keep(b, 'n' + p.id, () => new Neo(s, b, p))); else if (/^dht/.test(p.type)) pins('DATA').forEach(b => keep(b, 'd' + p.id, () => new Dht(s, b, p))); else if (p.type === 'ds18b20') pins('DQ').forEach(b => keep(b, 'w' + p.id, () => new Ds(s, b, p))); else if (p.type === 'irrx') pins('OUT').forEach(b => keep(b, 'r' + p.id, () => new Ir(s, b, p)));
      else if (p.type === 'tm1637') { const l = ['CLK', 'DIO'].map(one); group('t' + l + '#' + p.id, l, () => new Tm(s, l[0], l[1], p)); } else if (p.type === 'hx711') { const l = ['DT', 'SCK'].map(one); group('h' + l + '#' + p.id, l, () => new Hx(s, l[0], l[1], p)); } else if (p.type === 'lcdp') { const l = ['RS', 'E', 'D4', 'D5', 'D6', 'D7'].map(one); group('l' + l + '#' + p.id, l, () => new Hd(s, p, l)); }
      else if (['bt', 'gps', 'a02'].includes(p.type)) { const [t, r] = (p.type === 'a02' ? ['TX', 'RX'] : ['TXD', 'RXD']).map(one), l = [t, r].filter(x => x !== undefined); if (l.length) group('s' + l + '#' + p.id, l, () => new Ser(s, p, t, r)); }
      else if (SPI[p.type]) { const [c, o, i, n, d] = SPI[p.type].map(one); if (c === undefined || (SPI[p.type][1] && o === undefined)) continue; const q = spi[c] ||= { o, i, l: [] }; q.i ??= i; q.o ??= o; q.l.push({ p, cs: n, dc: d }); }
    }
    for (const c in spi) { const { o, i, l } = spi[c], k = 'S' + [c, o, i], b = (old[c] && old[c].k === k ? old[c] : Object.assign(new Spi(s, +c, o, i), { k })).set(l); [+c, o, i, ...l.map(q => q.cs)].forEach(x => { if (x !== undefined) dir[x] = b; }); }
    return dir;
  }
  // tranzacțiile I2C, aceleași pentru pini și pentru circuitul din procesor
  const i2c = {
    i2open(T, a, sda, scl) { T.p = I2().at(this, a, sda, scl); T.w = []; T.r = null; return !!T.p; },
    i2rx(T, k) { if (!T.p) return 255; const M = I2().M[T.p.type], d = this.dev(T.p); if (!T.r) { this.sync(); T.rp = d.rp; T.r = M ? M.rx(this, T.p, 128, d) : []; T.d = d; } T.got = k + 1; return T.r[k] ?? 255; },
    i2close(T) { if (T.p) { const M = I2().M[T.p.type], d = this.dev(T.p); if (T.r && T.rp !== undefined) d.rp = T.rp + (d.rp === T.rp ? 0 : T.got) & 255; if (T.w && T.w.length && M) { this.sync(); M.tx(this, T.p, T.w, d); } } T.p = null; T.w = []; T.r = null; }
  };
  return { bind, i2c, Spi, files, cards };
})();
if (typeof module !== 'undefined') module.exports = Bus;
