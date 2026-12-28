// ESP32: programul rulează în QEMU, în aplicația locală. Aici primim pinii și apelurile de bibliotecă prin punte
// și le legăm de același circuit și de aceleași piese ca la Arduino Uno.
var EspSim = (() => {
  const S0 = typeof Sim !== 'undefined' ? Sim : require('./sim.js'), LX = typeof Libs !== 'undefined' ? Libs : require('./libs.js'), C = Circuit;
  const enc = new TextEncoder(), dec = new TextDecoder('utf-8', { fatal: true });
  const T = { b: 'bool', c: 'char', y: 'byte', i: 'long', u: 'ulong', f: 'float', s: 'String', o: 'obj', d: 'DateTime', p: 'ptr' };
  // firele vin ca octeți latin1; textul e UTF-8 dacă se poate citi așa
  const utf = s => { try { return dec.decode(Uint8Array.from(s, c => c.charCodeAt(0))); } catch (e) { return s; } }, raw = s => String.fromCharCode(...enc.encode(s));
  const un = s => s.replace(/\\(.)/g, (_, c) => ({ n: '\n', t: '\t', r: '\r', 0: '\0' }[c] ?? c)), es = s => s.replace(/[\\\n\t\r\0]/g, c => ({ '\\': '\\\\', '\n': '\\n', '\t': '\\t', '\r': '\\r', '\0': '\\0' }[c]));
  const net = { // rețeaua: conectarea e simulată, cererile HTTP pleacă de pe calculator
    WiFi: { begin: (s, o, a) => { o.ssid = a[0]; o.t = s.time + 1.2; }, softAP: (s, o, a) => { o.ap = a[0]; }, status: (s, o) => o.t === undefined ? 6 : s.time >= o.t ? 3 : 6, disconnect: (s, o) => { delete o.t; }, reconnect: (s, o) => { if (o.ssid) o.t = s.time + 1.2; }, SSID: (s, o, a) => a.length ? ['Atelier', 'Laborator', 'Vecinii'][a[0]] || '' : o.ssid || '', RSSI: (s, o, a) => a.length ? [-48, -61, -83][a[0]] ?? 0 : -52, scanNetworks: () => 3 },
    HTTPClient: { begin: (s, o, a) => { o.u = a[0]; o.h = {}; o.body = ''; }, addHeader: (s, o, a) => { o.h[a[0]] = a[1]; }, chunk: (s, o, a) => (o.enc ||= enc.encode(o.body || '')).slice(a[0] * 1500, a[0] * 1500 + 1500), part: (s, o, a) => { (o.parts ||= []).push(s.blobs[a[0] >> 16]); return 1; }, getSize: (s, o) => enc.encode(o.body || '').length, end: () => {},
      send: async (s, o, a) => { const w = Object.values(s.objs).find(q => q && q.cls === 'WiFi'); if (!w || !(w.t <= s.time)) { s.note('HTTPClient: placa nu e conectată la WiFi.'); return -1; } if (!s.http) return -1; let raw; if (o.parts) { let b = ''; o.parts.forEach(q => { for (let i = 0; i < q.length; i += 4096) b += String.fromCharCode.apply(null, q.subarray(i, i + 4096)); }); raw = btoa(b); o.parts = null; } const r = await s.http({ url: o.u, method: a[0], headers: o.h, body: a[1], raw, lan: s.sock.lan }); o.enc = null; if (r.error) s.note('HTTP: ' + r.error); o.body = r.body || ''; return r.status || -1; } },
    BluetoothSerial: { begin: (s, o, a) => { s.bt = { name: a[0], log: '', q: '' }; }, print: s => { if (s.bt) { s.bt.log = (s.bt.log + utf(s.rawArg)).slice(-4000); s.btv = (s.btv || 0) + 1; } }, take: s => { if (!s.bt) return ''; const q = s.bt.q; s.bt.q = ''; return q; }, client: s => +!!(s.bt && s.bt.on) },
    Camera: { init: (s, o, a) => { const CAM = s.board === 'esp32cam'; if (s.board !== 'lilygo' && !CAM) { s.note('Camera există numai pe plăcile ESP32-CAM și LILYGO.'); return 0; } const w = CAM ? [0, 26, 27, 25, 22, 35] : [8, 2, 1, 16, 12, 9]; if (a.some((x, i) => x !== w[i])) { s.note(`Camera: pinii din camera_config_t nu sunt cei ai plăcii ${CAM ? 'ESP32-CAM (AI-Thinker)' : 'LILYGO T-SIM7080G-S3'}.`); return 0; } if (!CAM && (s.pmu(0x90) & 11) !== 11) { s.note('Camera: nu are alimentare. Pornește ALDO1 (1,8 V), ALDO2 (2,8 V) și ALDO4 (3 V) din PMU.'); return 0; } return 1; },
      grab: async (s, o, [f, z, q]) => { if (!s.photo) return '0 0 0'; const [w, h] = [[96, 96], [160, 120], [176, 144], [240, 176], [240, 240], [320, 240], [400, 296], [480, 320], [640, 480], [800, 600], [1024, 768], [1280, 720], [1280, 1024], [1600, 1200]][z] || [320, 240]; o.b = await s.photo(f, w, h, q); s.shots = (s.shots || 0) + 1; return `${o.b.length} ${w} ${h}`; }, data: (s, o, a) => o.b ? o.b.slice(a[0], a[0] + a[1]) : '' }
  };
  // conexiunile TCP: cadre binare către programul local, care deschide socketurile
  const FB = s => { const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; };
  class Net {
    constructor(send) { this.send = send; this.m = new Map(); this.id = 0; this.q = []; this.lan = false; }
    frame(k, id, b = new Uint8Array(0)) { const u = new Uint8Array(3 + b.length); u[0] = k.charCodeAt(0); u[1] = id >> 8; u[2] = id & 255; u.set(b, 3); this.send(u); }
    open(host, port, tls) { const id = this.id = this.id % 30000 + 1; return new Promise(ok => { this.m.set(id, { b: [], n: 0, up: false, ok }); this.frame('C', id, enc.encode(JSON.stringify({ Host: host, Port: port, TLS: !!tls, Lan: this.lan }))); }); }
    recv(u) { const k = String.fromCharCode(u[0]), id = u[1] << 8 | u[2], b = u.subarray(3), c = this.m.get(id); if (k === 'l') { this.port = b[0] === 49 ? new TextDecoder().decode(b.subarray(1)) : ''; this.fail = b[0] !== 49; if (this.onport) this.onport(); return; } if (k === 'a') { this.m.set(id, { b: [], n: 0, up: true }); this.q.push(id); return; } if (!c) return; if (k === 'c') { if (b[0] === 49) { c.up = true; c.ok(id); } else { this.err = new TextDecoder().decode(b.subarray(1)); this.m.delete(id); c.ok(-1); } } else if (k === 'd') { c.b.push(b.slice()); c.n += b.length; if (c.n > 4e6) this.close(id); } else if (k === 'e') c.up = false; }
    size(id) { const c = this.m.get(id); return c ? c.n : 0; } alive(id) { const c = this.m.get(id); return !!c && c.up; }
    take(id, n) { const c = this.m.get(id); if (!c || !c.n) return new Uint8Array(0); const o = new Uint8Array(Math.min(n, c.n)); let i = 0; while (i < o.length) { const h = c.b[0], k = Math.min(h.length, o.length - i); o.set(h.subarray(0, k), i); i += k; if (k === h.length) c.b.shift(); else c.b[0] = h.subarray(k); } c.n -= o.length; return o; }
    write(id, b) { if (!this.alive(id)) return 0; this.frame('D', id, b); return b.length; } close(id) { if (!this.m.has(id)) return; this.frame('E', id); this.m.delete(id); } listen() { this.frame('L', 0); }
  }
  const ENV = { bat: 78, sim: 1, sig: 18, lat: 44.4355, lon: 26.1025, alt: 85, temp: 24 };
  function EspSim(circuit, link, onSerial, sendRaw) {
    this.board = circuit.board === 'esp32py' ? 'esp32' : circuit.board || 'esp32'; const BD = C.BOARDS[this.board]; this.env = circuit.env = Object.assign({}, ENV, circuit.env); this.sock = new Net(sendRaw || (() => {}));
    Object.assign(this, { st: circuit, link, burnt: new Set(), cache: new Map(), avg: {}, d: {}, out: onSerial || (() => {}), pwm: {}, servo: {}, tones: {}, ev: [], next: Infinity, notes: new Map(), ee: {}, fs: {}, files: [null], seed: (Math.random() * 2 ** 31) | 0, irq: [], isrq: [], blobs: {}, nb: 1, acc: {}, chain: Promise.resolve(), ready: false, esp: true, al: { A4: 'G' + BD.i2c[0], A5: 'G' + BD.i2c[1], D11: 'G' + BD.spi[2], D12: 'G' + BD.spi[1], D13: 'G' + BD.spi[0] }, adcs: new Set(BD.adc), L: BD.l, axp: { rg: { 0x80: 1, 0x90: 0, 0x86: 19 } }, rgb: null }); if (this.board === 'lilygo') this.dc5 = 0;
    if (this.board === 'lilygo') this.modem = new (typeof Modem !== 'undefined' ? Modem : require('./modem.js'))(this);
    const now = new Date(); this.clock = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours(), now.getMinutes(), now.getSeconds()) / 1000;
    this.cpu = { cycles: 0 }; this.objs = [{ cls: '', id: 0, a: [] }]; this.adc = { channelValues: [] }; this.n = 0; this.ps = {}; this.lv = {}; this.av = {}; this.map = [];
    const port = { pinState: b => this.ps[b] ?? 2, setPin() {} }; BD.pins.forEach(p => { const m = p.net.match(/G(\d+)$/); if (m) this.map[+m[1]] = [p.net.slice(4), port, +m[1]]; });
    this.span = 0; this.rewire(); this.settle();
  }
  EspSim.prototype = Object.assign(Object.create(S0.prototype), {
    dp(n) { return 'G' + n; }, pl(n) { const g = this.al[n] || n, m = /^G(\d+)$/.exec(g); return m ? 'pinul ' + this.L + m[1] : g; },
    same(p, q, pin) { return this.f(C.net(p, q)) === this.f('uno.' + (this.al[pin] || pin)); },
    mem(a, n) { const b = this.blobs[a >> 16]; return b ? b.slice(a & 65535, (a & 65535) + n) : new Uint8Array(n); },
    // intrările plăcii: trimite numai ce s-a schimbat
    feed([n, p, b], i, v) {
      const s = this.ps[b] ?? 2; if (s > 1 && v > 3.7) this.note(`Pinul ${this.L}${b} primește ${v.toFixed(1).replace('.', ',')} V. ESP32 suportă cel mult 3,3 V: alimentează modulul la 3V3 sau pune un divizor.`);
      const h = v > (this.lv[b] ? 1.2 : 1.7) ? 1 : 0; if (this.lv[b] !== h) { this.lv[b] = h; if (this.ready) this.link(`I\t${b}\t${h}\n`); }
      if (this.adcs.has(b)) { const r = Math.max(0, Math.min(4095, Math.round(v / 3.3 * 4095))); if (Math.abs((this.av[b] ?? -9) - r) > 1 || (r === 0) !== (this.av[b] === 0)) { this.av[b] = r; if (this.ready) this.link(`V\t${b}\t${r}\n`); } }
    },
    reset() { this.ready = this.heard = false; this.ps = {}; this.pwm = {}; this.tones = {}; this.servo = {}; this.lat = {}; this.objs = [{ cls: '', id: 0, a: [] }]; this.off0 = this.cpu.cycles; this.n = 0; if (this.nap) { this.nap = null; return; } this.note('Placa s-a repornit din cauza unei erori în program. Vezi mesajul din Monitorul serial.'); },
    hello() { this.ready = true; let t = ''; for (const b in this.lv) if (this.lv[b]) t += (`I\t${b}\t${this.lv[b]}\n`); for (const b in this.av) if (this.av[b]) t += (`V\t${b}\t${this.av[b]}\n`); this.link(t + 'G\n'); },
    book(to) { const t = Math.max(to, this.cpu.cycles), d = t - this.cpu.cycles; this.cpu.cycles = t; if (d > 0) { this.span += d; for (const { r, w } of this.mix) for (const k in r.cur) this.acc[k] = (this.acc[k] || 0) + r.cur[k] * d * w; } },
    // avansează timpul circuitului până la momentul de pe placă, trecând prin evenimentele pieselor
    upto(us) { const end = us * 16 + (this.off0 || 0); while (this.next <= end) { this.book(this.next); this.fire(); } this.book(end); },
    fire() { const t = this.cpu.cycles, go = this.ev.filter(e => e.t <= t).sort((a, b) => a.t - b.t); this.ev = this.ev.filter(e => e.t > t); this.next = Infinity; this.ev.forEach(e => { if (e.t < this.next) this.next = e.t; }); go.forEach(e => e.f()); this.settle(); },
    line(l) {
      const f = l.split('\t'), k = f[0], p = +f[1], v = f[2];
      if (k === 'H') { if (this.ready && p === 0) this.reset(); if (!this.ready || !this.heard) { if (this.ready) this.again = (this.again || 0) + 1; this.hello(); } return; } this.heard = true; if (k === 'T') { this.upto(p); if (this.modem) this.modem.tick(); if (this.hasCap || this.live) this.settle(); return; }
      if (++this.n % 64 === 0) this.link(`K\t${this.n}\n`);
      if (k === 'W') { this.upto(+f[3]); if (this.pwm[p] !== undefined) delete this.pwm[p]; const had = this.ps[p]; this.lat ||= {}; this.lat[p] = +v; if (this.modem && p === 41) this.pwrkey(+v); if (had === 1 || had === 0) { this.ps[p] = +v; this.settle(); } else if (had === undefined || had === 2) this.note(`Pinul ${p} nu e setat ca ieșire. Scrie pinMode(${p}, OUTPUT); în setup().`); }
      else if (k === 'M') { this.upto(+f[3]); if (this.board === 'lilygo' && p >= 35 && p <= 37) this.note(`Pinul IO${p} e folosit de memoria PSRAM a plăcii. Alege alt pin.`); if (+v === 1 && p >= 34 && /^esp32(cam)?$/.test(this.board)) { this.note(`Pinii 34, 35, 36 și 39 pot fi doar intrări. Mută firul de la D${p}.`); return; } this.ps[p] = [2, (this.lat || {})[p] || 0, 3, 4][+v]; this.settle(); }
      else if (k === 'P') { this.upto(+f[4]); this.ps[p] = 0; this.pwm[p] = +v * 255; this.settle(); }
      else if (k === 'L') { this.rgb = [p, +v, +f[3]]; this.rgbv = (this.rgbv || 0) + 1; }
      else if (k === 'S') { this.upto(+f[3]); this.setTone(p, +v); } else if (k === 'D') { const q = this.tones[p]; this.at(this.cpu.cycles + +v * 16000, () => { if (this.tones[p] === q) delete this.tones[p]; }); }
      else if (k === 'N') { const [a] = this.args(f.slice(3), true); this.objs[p] = { cls: v, id: p, a }; }
      else if (k === 'C') { const [a, t] = this.args(f.slice(3)); this.rawArg = f[3] && f[3][0] === 's' ? un(f[3].slice(1)) : ''; this.call(p, v, a, t); }
      else if (k === 'Q') { const [a, t] = this.args(f.slice(4)); this.wait = 0; let r; try { r = this.call(+f[2], f[3], a, t); } catch (e) { console.error(e); } const w = Math.round(this.wait); if (r && r.then) r.then(x => this.reply(p, x, 0), () => this.reply(p, -1, 0)); else this.reply(p, r, w); }
    },
    reply(n, r, w) { this.link(`R\t${n}\t${w}\t${r === undefined || r === null ? '' : typeof r === 'boolean' ? +r : r instanceof Uint8Array ? es(String.fromCharCode.apply(null, r)) : typeof r === 'string' ? es(raw(r)) : Number.isNaN(r) ? 'nan' : r}\n`); },
    busy(us) { this.wait = (this.wait || 0) + us / 1000; },
    args(l, keep) { const v = [], t = []; for (const x of l) { const k = x[0], r = x.slice(1); if (!k) continue; t.push(T[k] || 'long'); if (k === 's') v.push(utf(un(r))); else if (k === 'p') { const n = this.nb = this.nb % 4000 + 1; this.blobs[n] = Uint8Array.from(r.match(/../g) || [], h => parseInt(h, 16)); if (keep) this.nb = n; v.push(n * 65536); } else v.push(k === 'b' ? r === '1' : k === 'f' && r === 'nan' ? NaN : +r); } return [v, t]; },
    call(o, m, a, t) {
      if (!o) { if (m === '') { return ''; } if (m.startsWith('net.')) return this.tcp(m.slice(4), a); if (m === 'sleep') return this.sleep(...a); if (m === 'woke') return this.woke(); if (m === 'now') return Math.floor(this.clock + this.time); if (m === 'touch') return this.touched(a[0]); if (m === 'pulseIn') return this.pulse(a); if (m.startsWith('File.')) return LX.values.File[m.slice(5)].f(a[0], a.slice(1), t.slice(1), this); return 0; }
      const ob = this.objs[o]; if (!ob) return 0; const own = net[ob.cls]; if (own) return own[m] && own[m](this, ob, a, t); if (ob.cls === 'Wire') return this.wire(ob, m, a);
      if (ob.cls === 'SoftwareSerial' && this.modem && m !== 'pins' && ob.a[0] === 4 && ob.a[1] === 5) return m === 'print' ? this.modem.write(this.rawArg) : m === 'take' ? this.modem.take(1000) : 0;
      if (m === 'pins') { if (ob.cls === 'SPI') { this.al.D13 = 'G' + a[0]; this.al.D12 = 'G' + a[1]; this.al.D11 = 'G' + a[2]; } else ob.a = a; return; }
      if (m === 'raw4') { const p = this.i2c('tcs', 'Senzorul de culoare'), v = p ? ['r', 'g', 'b'].map(k => Math.round(this.ctl(p, k) * 4)) : [0, 0, 0]; this.busy(24000); return [...v, v[0] + v[1] + v[2]].join(' '); }
      const cl = LX.classes[ob.cls]; if (m === 'take') { const q = cl.m.available, r = cl.m.read; let s = ''; for (let n = Math.min(400, q.f(this, ob, [], [])); n-- > 0;) s += String.fromCharCode(r.f(this, ob, [], [])); return this.st.parts.some(p => p.type === 'a02' && this.same(p, 'TX', this.dp(ob.a[0]))) ? Uint8Array.from(s, c => c.charCodeAt(0)) : s; }
      const h = cl && cl.m[m]; if (!h) return 0; if (ob.cls === 'SD' && m === 'open' && a[1] === 2) delete this.fs[a[0].replace(/^\//, '').toUpperCase()]; return h.f(this, ob, a, t);
    },
    pmu(r) { return this.axp.rg[r] || 0; },
    // DC5 alimentează pinul cu același nume; tensiunea lui se scrie în registrul 0x86
    power() { if (this.board === 'lilygo') { const r = this.pmu(0x86) & 31, v = this.pmu(0x80) & 16 ? r === 25 ? 1.2 : 1.4 + r * .1 : 0; if (v !== this.dc5) { this.dc5 = v; this.rewire(); this.dirty = true; } } if (this.modem && !(this.pmu(0x80) & 4) && this.modem.on) this.modem.off(); },
    pwrkey(v) { if (v) { this.pk = this.time; return; } if (this.pk === undefined || this.time - this.pk < .5) return; const m = this.modem; if (!(this.pmu(0x80) & 4)) return this.note('Modem: nu are alimentare. Pornește DC3 din PMU: PMU.setDC3Voltage(3000); PMU.enableDC3();'); if (m.on) { if (this.time - this.pk > 1.2) m.off(); } else m.boot(); },
    touched(p) { const f = this.f, n = f('uno.G' + p); return this.st.parts.some(q => ((q.type === 'btn' && q.on) || (q.type === 'touch' && q.c && q.c.on)) && (C.isMod(q) ? C.allPins({ parts: [q] }).filter(x => x.mod === q.id) : C.legs(q)).some(x => x && f(x.net) === n)) ? 12 : 70; },
    // o clipă de somn se vede, restul se sare: ceasul circuitului înaintează cu tot intervalul
    sleep(deep, ms, pin) { const vis = pin ? ms : Math.min(ms, 1500); this.nap = { deep, ms, vis, t: this.time, pin }; this.naps = (this.naps || 0) + 1; return vis; },
    woke() { const n = this.nap; if (!n) return; if (n.ms > n.vis) this.cpu.cycles += (n.ms - n.vis) * 16000, this.off0 = (this.off0 || 0) + (n.ms - n.vis) * 16000; if (!n.deep) this.nap = null; },
    wire(o, m, a) {
      const D = typeof I2CDev !== 'undefined' ? I2CDev : require('./i2c.js'), pmu = this.board === 'lilygo';
      if (m === 'pins') { o.sda = a[0]; o.scl = a[1]; if (!(pmu && a[0] === 15 && a[1] === 7)) { this.al.A4 = 'G' + a[0]; this.al.A5 = 'G' + a[1]; } return 1; } if (o.sda === undefined) [o.sda, o.scl] = C.BOARDS[this.board].i2c; if (m === 'start') return 1;
      let p, d, M; if (pmu && o.sda === 15 && o.scl === 7) { if (a[0] === 0x34) { p = { id: 'axp' }; d = this.axp; M = D.M.axp; } } else { p = D.at(this, a[0], 'G' + o.sda, 'G' + o.scl); if (p) { d = this.dev(p); M = D.M[p.type]; } } if (!p) return m === 'tx' ? 2 : new Uint8Array(0); if (m === 'tx') { if (M) M.tx(this, p, [...this.blobs[a[1] >> 16] || []], d); return 0; } return M ? Uint8Array.from(M.rx(this, p, a[1], d)).slice(0, a[1]) : new Uint8Array(a[1]);
    },
    tcp(m, a) {
      const N = this.sock; if (m === 'open') { const w = Object.values(this.objs).find(q => q && q.cls === 'WiFi'); if (!w || !(w.t <= this.time)) { this.note('WiFiClient: placa nu e conectată la WiFi.'); return -1; } return N.open(a[0], a[1], a[2]).then(h => { if (h < 0) this.note(`Conexiunea cu ${a[0]}:${a[1]} nu a reușit: ${N.err}.`); return h; }); }
      if (m === 'write') { const b = this.blobs[a[1] >> 16]; return b ? N.write(a[0], b) : 0; } if (m === 'take') return N.take(a[0], a[1]); if (m === 'close') { N.close(a[0]); return 1; } if (m === 'alive') return N.alive(a[0]) || N.size(a[0]) ? 1 : 0; if (m === 'listen') { N.listen(a[0]); return 1; } if (m === 'accept') return N.q.length ? N.q.shift() : -1; if (m === 'pending') return +!!N.q.length; return 0;
    },
    i2c(type, what) { return this.partOn(type, { SDA: 'A4', SCL: 'A5' }, what); },
    // pulseIn se măsoară pe timpul circuitului, fără întârzierea punții
    pulse([p, s, lim, t0]) {
      this.upto(t0); const T0 = this.cpu.cycles, end = T0 + lim * 16, is = () => (this.lv[p] ? 1 : 0) === (s ? 1 : 0), till = q => { while (is() !== q) { if (this.next > end) return false; this.book(this.next); this.fire(); } return true; };
      const done = r => { this.wait += (this.cpu.cycles - T0) / 16000; return r; }; if (!till(false) || !till(true)) { this.book(end); return done(0); } const a = this.cpu.cycles; if (!till(false)) { this.book(end); return done(0); } return done(Math.round((this.cpu.cycles - a) / 16));
    },
    tx() {},
    // o dată pe cadru: media curenților de la cadrul trecut
    run(dt) { if (this.paused) return dt; if (this.dirty) this.settle(); if (this.span) { this.avg = {}; for (const k in this.acc) this.avg[k] = this.acc[k] / this.span; this.acc = {}; } else { this.avg = {}; for (const { r, w } of this.mix) for (const k in r.cur) this.avg[k] = (this.avg[k] || 0) + r.cur[k] * w; } const s = this.span / 16e6; this.span = 0; return this.ready ? dt : s; },
    // ---- depanare: emulatorul e oprit de serverul lui GDB, iar hotărârea se ia aici ----
    debug(info, tx) { this.dw = new (typeof Dbg !== 'undefined' ? Dbg : require('./dbg.js'))(info); this.stopAt = this.dw.at; this.bpf = new Set(); this.mode = 'run'; this.gtx = o => tx('G' + JSON.stringify(o)); ['lines', 'vars', 'go', 'bpsync'].forEach(k => { this[k] = this['d' + k]; }); },
    dlines() { return new Set([...this.stopAt.values()].map(q => q.file + ':' + q.line)); }, dbl() { return [...this.stopAt.values()].filter(q => this.mode !== 'run' || this.bpf.has(q.file + ':' + q.line)).map(q => q.pc); },
    dbpsync(first) { if (!this.paused) this.gtx({ bp: this.dbl(), go: !!first }); }, dvars() { return this.vv1 || []; },
    dgo(mode) { if (!this.paused) return; this.from = this.paused.file + ':' + this.paused.line; this.paused = null; this.mode = mode; this.gtx({ bp: this.dbl(), go: true }); },
    async gdb(t) {
      const o = JSON.parse(t); if (o.mem) { const f = this.got; this.got = null; if (f) f(o.mem); return; } const q = this.stopAt.get(o.stop), sp = o.r[1], m = this.mode; if (!q) return this.gtx({ go: true }); const k = q.file + ':' + q.line, same = k === this.from && sp === this.sp1, other = this.sp1 !== undefined && Math.abs(sp - this.sp1) > 32768;
      if (!(this.bpf.has(k) && (m === 'run' || !same) || (m === 'step' && !same) || (!other && (m === 'next' && sp >= this.sp1 && !same || m === 'out' && sp > this.sp1)))) return this.gtx({ go: true });
      // valorile: se cer pe rând bucățile de memorie de care e nevoie
      const M = new Map(); let miss = []; const get = (a, n) => { const u = new Uint8Array(n); for (let i = 0; i < n; i++) { const p = a + i - (a + i) % 64; const z = M.get(p); if (!z) { if (!miss.includes(p)) miss.push(p); } else u[i] = z[(a + i) % 64] || 0; } return u; }, F = { rd: (a, n) => a >= 0x3C000000 && a < 0x60000000 ? get(a, Math.min(n, 1024)) : new Uint8Array(n), reg: r => o.r[r & 15], regb: (r, n) => new Uint8Array(Uint32Array.of(o.r[r & 15], o.r[r + 1 & 15]).buffer).slice(0, n) }; let v = [];
      for (let i = 0; i < 6; i++) { miss = []; v = this.dw.vars(o.stop, F); if (!miss.length) break; const ask = miss.slice(0, 60), r = await new Promise(f => { this.got = f; this.gtx({ mem: ask.map(p => [p, 64]) }); }); ask.forEach((p, j) => M.set(p, Uint8Array.from((r[j] || '').match(/../g) || [], x => parseInt(x, 16)))); }
      this.vv1 = v; this.sp1 = sp; this.mode = 'run'; this.paused = q;
    },
    data(txt) { this.buf = (this.buf || '') + txt; let i; while ((i = this.buf.indexOf('\n')) >= 0) { const l = this.buf.slice(0, i); this.buf = this.buf.slice(i + 1); if (l) this.line(l); } }
  });
  Object.defineProperty(EspSim.prototype, 'time', { get() { return this.cpu.cycles / 16e6; } });
  EspSim.Net = Net; EspSim.FB = FB; return EspSim;
})();
if (typeof module !== 'undefined') module.exports = EspSim;
