// Raspberry Pi Pico: procesorul RP2040 emulat (rp2040js) cu MicroPython adevărat, legat de același circuit și de aceleași piese.
var PicoSim = (() => {
  const S0 = typeof Sim !== 'undefined' ? Sim : require('./sim.js'), B = () => typeof Bus !== 'undefined' ? Bus : require('./bus.js'), C = Circuit, K = .016; // cicluri de circuit (16 MHz) pe nanosecundă
  const DISK = 0xA0000, DEND = 0x200000;
  const lib = () => typeof PicoLib !== 'undefined' ? { PicoLib, PicoFW } : require('./pico-vendor.js');
  const b64 = t => { const s = atob(t), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }; let rom, fw; const enc = new TextEncoder();
  const PRE = `def _d(n):
 M=_e
 M[0x4005800c]=n
 return M[0x4005800c]
def _v(*a):
 M=_e
 for n,f in a:
  try:v=repr(f())
  except Exception:continue
  for c in n+'\\x01'+v[:160]+'\\x02':M[0x40058010]=ord(c) or 1
 M[0x40058010]=0
from machine import mem32 as _e
`;
  const quiet = { debug() {}, info() {}, warn() {}, error() {} };

  const ERR = [[/^SyntaxError: invalid syntax/, 'Sintaxă greșită. Verifică parantezele, ghilimelele și „:” de la capătul liniei.'], [/^IndentationError/, 'Alinierea nu e corectă. Liniile din același bloc încep la aceeași distanță.'], [/^NameError: name '(.+?)' isn't defined/, (_, a) => `Numele „${a}” nu există. L-ai scris corect și l-ai definit sau importat înainte?`], [/^ImportError: no module named '(.+?)'/, (_, a) => `Modulul „${a}” nu există pe placă. Adaugă fișierul ${a}.py din Unelte, Fișiere.`], [/^ImportError: can't import name (.+)/, (_, a) => `Numele ${a} nu există în modulul importat.`], [/^ZeroDivisionError/, 'Împărțire la zero.'], [/^IndexError/, 'Elementul cerut nu există: poziția depășește lungimea listei.'], [/^KeyError: (.+)/, (_, a) => `Cheia ${a} nu există în dicționar.`], [/^AttributeError: '(.+?)' object has no attribute '(.+?)'/, (_, a, b) => `Obiectul de tip ${a} nu are „${b}”.`], [/^MemoryError/, 'Memoria plăcii s-a umplut.'], [/^OSError: \[Errno 5\] EIO/, 'Dispozitivul I2C nu răspunde. Verifică adresa, alimentarea și firele SDA și SCL.'], [/^OSError: \[Errno 110\] ETIMEDOUT/, 'Senzorul nu răspunde la timp. Verifică alimentarea și firul de date.'], [/^OSError: \[Errno 2\] ENOENT/, 'Fișierul nu există pe placă.'], [/^TypeError: unsupported types for (.+?): '(.+?)', '(.+?)'/, (_, o, a, b) => `Nu se pot combina valori de tip ${a} și ${b}. Pentru text folosește str().`], [/^TypeError: function takes (\d+) positional arguments but (\d+) were given/, (_, a, b) => `Funcția cere ${a} valori, dar a primit ${b}.`], [/^RuntimeError: maximum recursion depth/, 'Funcția se apelează pe ea însăși fără să se oprească.'], [/^ValueError: bad SCL pin|^ValueError: bad SDA pin/, 'Pinii nu se potrivesc cu magistrala I2C aleasă. I2C(0) merge pe GP0/1, GP4/5, GP8/9…, iar I2C(1) pe GP2/3, GP6/7, GP10/11…'], [/^ValueError: Pin\((\d+)\) doesn't have ADC/, (_, a) => `Pinul GP${a} nu poate citi tensiuni. Folosește GP26, GP27 sau GP28.`]];
  const tr = m => { for (const [r, t] of ERR) { const x = r.exec(m); if (x) return typeof t === 'string' ? t : t(...x); } return m; };

  function PicoSim(st, code, files, onSerial, onError, dbg) {
    const { PicoLib: L, PicoFW: F } = lib(); rom ||= new Uint32Array(b64(F.rom).buffer); fw ||= b64(F.flash);
    const sm = new L.Simulator(), m = this.m = sm.rp2040, clk = this.clk = sm.clock; m.logger = quiet; m.loadBootrom(rom); m.flash.fill(255); m.flash.set(fw, 0); if (PicoSim.disk) m.flash.set(PicoSim.disk, DISK); m.onBreak = c => this.brk(c); m.pio.forEach(p => { p.run = () => {}; }); m.core.PC = 0x10000000;
    Object.assign(this, { st, burnt: new Set(), cache: new Map(), avg: {}, d: {}, out: onSerial || (() => {}), onError, pwm: {}, servo: {}, tones: {}, ev: [], next: Infinity, notes: new Map(), ee: {}, fs: {}, seed: (Math.random() * 2 ** 31) | 0, irq: [], isrq: [], adc: { channelValues: [] }, pico: true, ready: false, ps: {}, lv: {}, ext: {}, dir: {}, al: { A4: 'G4', A5: 'G5' }, L: 'GP', cpu: { cycles: 0 }, n0: 0, q: [], phase: 'boot', rxb: '', pt: [], pf: {} });
    const now = new Date(); this.clock = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours(), now.getMinutes(), now.getSeconds()) / 1000;
    const port = { pinState: b => this.ps[b] ?? 2, setPin() {} }; this.map = []; for (const p of C.BOARDS.pico.pins) { const q = /^uno\.G(\d+)$/.exec(p.net); if (q) this.map[+q[1]] = ['G' + q[1], port, +q[1]]; }
    this.map[25] = ['G25', port, 25]; m.adc.channelValues[3] = Math.round(5 / 3 / 3.3 * 4095); m.adc.channelValues[4] = 876;
    m.gpio.forEach((g, i) => { this.ps[i] = 2; g.addListener((v, o) => this.pin(i, v)); });
    for (const n of [0, 1]) { this.hw(m.i2c[n], n); const q = m.spi[n]; q.onTransmit = v => { let o = 255; for (let b = 0; b < 29; b++) if (m.gpio[b].functionSelect === 1 && (b >> 3 & 1) === n && (b & 3) === 2 && this.dir[b] && this.dir[b].hw) o = this.dir[b].hw(v); this.after(8e9 / Math.max(1e5, q.clockFrequency || 1e6), () => q.completeTransmit(o)); }; }
    // întreruperea de transmisie apare o dată după fiecare octet trimis, nu tot timpul
    for (const n of [0, 1]) { const u = m.uart[n]; u.checkInterrupts = () => m.setInterrupt(u.irq, !!(u.interruptStatus & u.interruptMask)); u.sent = () => this.after(1e10 / Math.max(300, u.baudRate || 9600), () => { u.interruptStatus |= 32; u.checkInterrupts(); }); }
    for (const n of [0, 1]) m.uart[n].onByte = v => { m.uart[n].sent(); for (let b = 0; b < 29; b++) if (m.gpio[b].functionSelect === 2 && (b & 3) === 0 && ((b + 4) >> 3 & 1) === n) { const h = this.dir[b]; if (h && h.byte && h.tx !== undefined) h.byte(v); } };
    const u = this.usb = new L.USBCDC(m.usbCtrl); u.onDeviceConnected = () => this.send('\r\n'); u.onSerialData = v => this.rx(v);
    this.prog = { code, files: files || {} };
    if (dbg) { // depanare: registrele libere ale câinelui de pază duc întrebările programului
      const D = typeof PyDbg !== 'undefined' ? PyDbg : require('./pydbg.js'), x = D.all(code, this.prog.files); this.maps = x.maps; this.prog = { code: x.code, files: x.files }; this.stopsPy = x.stops; this.bpf = new Set(); this.mode = 'run'; this.vtx = ''; ['ask', 'stopped', 'lines', 'vars', 'go'].forEach(k => { this[k] = D.ctl[k]; });
      const w = m.peripherals[0x40058], w0 = w.writeUint32.bind(w); w.writeUint32 = (a, v) => { if (a === 0x0C) w.scratchData[0] = this.ask(v, m.core.SP) ? 1 : 0; else if (a === 0x10) { if (v) this.vtx += String.fromCharCode(v); else this.stopped(); } else w0(a, v); };
    } this.rewire();
  }
  PicoSim.prototype = Object.assign(Object.create(S0.prototype), B().i2c, {
    nm(b) { return 'G' + b; }, dp(n) { return 'G' + n; }, pl(n) { return String(this.al[n] || n).replace(/^G/, 'pinul GP'); },
    same(p, q, pin) { return this.f(C.net(p, q)) === this.f('uno.' + (this.al[pin] || pin)); },
    // la schimbarea circuitului se caută piesele cu protocol propriu
    rewire() {
      if (!this.d) return; const f = this.f = C.nets(this.st), at = {}; for (let b = 0; b < 29; b++) if (this.map[b]) (at[f('uno.G' + b)] ||= []).push(b); this.dir = B().bind(this, at, this.dir);
      this.buz = new Set(); this.st.parts.forEach(p => { if (p.type === 'buz') (at[f(C.net(p, '+'))] || []).forEach(b => this.buz.add(b)); }); this.srv = new Set(); this.st.parts.forEach(p => { if (p.type === 'servo') (at[f(C.net(p, 'SIG'))] || []).forEach(b => this.srv.add(b)); });
      this.pd = true; S0.prototype.rewire.call(this);
    },
    pin(b, v) { // o schimbare la un pin al procesorului
      const g = this.m.gpio[b]; if (g.functionSelect === 4) { this.pd = true; return; } const w = v > 4 ? 2 : v, o = this.ps[b]; if (w === o) return; this.ps[b] = w; const h = this.dir[b];
      if (h) { if (g.functionSelect === 3 || g.functionSelect === 1) return; const x = w === 0 ? 0 : 1; if (x !== (o === 0 ? 0 : 1)) h.edge(b, x); this.level1(b); return; } this.dirty = true; if (this.pwm[b] !== undefined) this.pd = true;
    },
    uartIn(b, c) { if (this.m.gpio[b].functionSelect !== 2 || (b & 3) !== 1) return false; const u = this.m.uart[(b + 3) >> 3 & 1]; u.feedByte(c); return true; },
    drive(b, v) { this.ext[b] = v; this.level1(b); }, level1(b) { const h = this.ps[b] !== 0 && (this.ext[b] ?? 1) ? 1 : 0; if (this.lv[b] !== h) { this.lv[b] = h; this.m.gpio[b].setInputValue(!!h); } },
    feed([n, p, b], i, v) {
      if (b === 25) return; if (this.dir[b]) { if (this.lv[b] === undefined) this.level1(b); return; } const s = this.ps[b]; if (s > 1 && v > 3.7) this.note(`Pinul GP${b} primește ${v.toFixed(1).replace('.', ',')} V. Pico suportă cel mult 3,3 V: alimentează modulul la 3V3 sau pune un divizor.`);
      const h = v > (this.lv[b] ? 1.2 : 1.7) ? 1 : 0; if (this.lv[b] !== h) { this.lv[b] = h; this.m.gpio[b].setInputValue(!!h); } if (b > 25) this.m.adc.channelValues[b - 26] = Math.max(0, Math.min(4095, Math.round(v / 3.3 * 4095)));
    },
    // PWM: se citesc registrele, nu fiecare impuls
    pwms() {
      this.pd = false; let ch = false; const P = this.m.pwm; for (let b = 0; b < 29; b++) { const g = this.m.gpio[b]; if (g.functionSelect !== 4) { if (this.pwm[b] !== undefined) { delete this.pwm[b]; delete this.tones[b]; delete this.servo[b]; this.ps[b] = g.value > 4 ? 2 : g.value; delete this.pf[b]; ch = true; } continue; }
        const c = P.channels[b >> 1 & 7], top = (c.top & 65535) + 1, cc = b & 1 ? c.cc >>> 16 : c.cc & 65535, en = c.csr & 1, d = en ? Math.min(1, cc / top) : 0, dv = ((c.div >> 4 & 255) || 256) + (c.div & 15) / 16, f = 125e6 / dv / top, k = Math.round(d * 25500) / 100; this.ps[b] = 0; this.pf[b] = f; if (this.pwm[b] !== k) { this.pwm[b] = k; ch = true; }
        if (this.srv.has(b) && f > 30 && f < 400 && d > 0) this.servo[b] = Math.max(0, Math.min(180, (d / f * 1e6 - 500) / 2000 * 180)); else delete this.servo[b]; if (this.buz.has(b) && d > .002 && d < .998 && f < 20000) { if (!this.tones[b] || Math.abs(this.tones[b].f - f) > .5) { this.tones[b] = { f }; ch = true; } } else if (this.tones[b]) { delete this.tones[b]; ch = true; } }
      if (ch) this.dirty = true;
    },
    // I2C făcut de circuitul din procesor
    hw(i, n) { const T = { w: [] }; const pin = r => { for (let b = 0; b < 29; b++) if (this.m.gpio[b].functionSelect === 3 && (b >> 1 & 1) === n && (b & 1) === r && (this.dir[b] || !pin.any)) return b; return -1; };
      i.onStart = () => { this.i2close(T); i.completeStart(); }; i.onConnect = (a, md) => { const ok = this.i2open(T, a, 'G' + pin(0), 'G' + pin(1)); T.k = 0; this.after(2000, () => i.completeConnect(ok)); }; i.onWriteByte = v => { T.w.push(v); this.after(2000, () => i.completeWrite(true)); }; i.onReadByte = () => { const v = this.i2rx(T, T.k++); this.after(2000, () => i.completeRead(v)); }; i.onStop = () => { this.i2close(T); i.completeStop(); }; },
    after(ns, f) { this.clk.createAlarm(f).schedule(ns); },
    sync() { this.cpu.cycles = Math.max(this.cpu.cycles, Math.round((this.clk.nanos - this.n0) * K)); },
    // ---- portul serial: pornirea programului prin modul „raw REPL” ----
    send(t) { for (const b of enc.encode(t)) this.q.push(b); }, pump() { const F = this.usb.txFIFO; while (this.q.length && F.itemCount < 400) this.usb.sendSerialByte(this.q.shift()); },
    raw(t) { this.q.push(...enc.encode(t)); },
    rx(v) {
      for (const b of v) {
        if (this.phase === 'run') { if (b === 4) { this.phase = 'err'; this.er = ''; } else this.out(b); continue; } if (this.phase === 'err') { if (b === 4) { this.phase = 'end'; this.done(this.er); } else this.er += String.fromCharCode(b); continue; } if (this.phase === 'repl') { this.out(b); continue; }
        this.rxb = (this.rxb + String.fromCharCode(b)).slice(-200);
        if (this.phase === 'boot' && this.rxb.endsWith('>>> ')) { this.phase = 'raw'; this.rxb = ''; this.send('\x01'); } else if (this.phase === 'raw' && this.rxb.endsWith('exit\r\n>')) { this.phase = 'load'; this.todo = Object.entries(this.prog.files).filter(([f]) => /\.py$/.test(f)).map(([f, t]) => [f, enc.encode(t)]); this.rxb = ''; this.feedf(); }
        else if (this.phase === 'load' && /OK[^\x04]*\x04[^\x04]*\x04>$/.test(this.rxb)) { this.rxb = ''; this.feedf(); } else if (this.phase === 'go' && this.rxb.endsWith('OK')) { this.phase = 'run'; this.n0 = this.clk.nanos; this.cpu.cycles = 0; this.ready = true; this.pd = true; this.dirty = true; }
        else if (this.phase === 'end' && b === 62) { this.phase = 'repl0'; this.rxb = ''; this.send('\x02'); } else if (this.phase === 'repl0' && this.rxb.endsWith('>>> ')) { this.phase = 'repl'; for (const c of '>>> ') this.out(c.charCodeAt(0)); }
      }
    },
    feedf() { const f = this.todo[0]; if (!f) { this.phase = 'go'; const now = new Date(this.clock * 1000), t = `${this.bpf ? PRE : ''}import machine as _m\n_m.RTC().datetime((${now.getUTCFullYear()},${now.getUTCMonth() + 1},${now.getUTCDate()},${(now.getUTCDay() + 6) % 7},${now.getUTCHours()},${now.getUTCMinutes()},${now.getUTCSeconds()},0));del _m\nimport os\nfor _f in os.listdir():\n if _f.endswith('.py') and _f not in ('',${Object.keys(this.prog.files).map(f => `'${f}'`).join(',')}):os.remove(_f)\n`; if (!this.rtc) { this.rtc = 1; this.phase = 'load'; this.send(t + '\x04'); return; } this.send(this.prog.code + '\x04'); return; } const [n, u] = f, o = f[2] || 0, e = Math.min(u.length, o + 256); let s = ''; for (let i = o; i < e; i++) s += '\\x' + u[i].toString(16).padStart(2, '0'); this.send(`with open('${n}','${o ? 'ab' : 'wb'}') as f:\n f.write(b'${s}')\n\x04`); if (e >= u.length) this.todo.shift(); else f[2] = e; },
    done(e) { this.ended = true; if (!e.trim()) return; const l = e.trim().split(/\r?\n/), m = l[l.length - 1], fr = [...e.matchAll(/File "(.+?)", line (\d+)/g)], mine = fr.filter(q => q[1] === '<stdin>' || this.prog.files[q[1]] !== undefined), q = mine[mine.length - 1]; if (q && this.maps) { const z = this.maps[q[1] === '<stdin>' ? '' : q[1]]; if (z) q[2] = z[q[2] - 1] || q[2]; } let dec = e; try { dec = new TextDecoder().decode(Uint8Array.from(e, c => c.charCodeAt(0))); } catch (x) { /* rămâne textul brut */ } if (/KeyboardInterrupt/.test(m)) return; if (this.onError) this.onError({ line: q ? +q[2] : 0, file: q && q[1] !== '<stdin>' ? q[1] : '', msg: tr(m), raw: dec }); },
    // memoria flash: ștergerea și scrierea sunt făcute aici; fișierele rămân între rulări
    brk(c) { const R = this.m.core.registers, F = this.m.flash; if (c === 0x40) F.fill(255, R[0], R[0] + R[1]); else if (c === 0x41) for (let i = 0; i < R[2]; i++) F[R[0] + i] &= this.m.readUint8((R[1] + i) >>> 0); else return; this.saved = true; },
    keep() { if (this.saved) PicoSim.disk = this.m.flash.slice(DISK, DEND); },
    // PIO: fiecare mașină înaintează după divizorul ei; întoarce momentul următor
    pios() {
      const now = this.clk.nanos; let nx = Infinity; for (const p of this.m.pio) { if (p.stopped) continue; p.machines.forEach((q, i) => { const k = p === this.m.pio[0] ? i : i + 4; if (!q.enabled) { this.pt[k] = undefined; return; } const u = ((q.clockDivInt || 65536) + q.clockDivFrac / 256) * 8; if (this.pt[k] === undefined || q.cycles < (this.pt[k].c || 0)) this.pt[k] = { t: now - q.cycles * u, c: 0 }; const s = this.pt[k]; let g = 0;
        while (s.t + q.cycles * u <= now && g++ < 4000) { const c = q.cycles; q.step(); if (q.waiting && q.cycles === c) { s.t = now - q.cycles * u; s.w = true; break; } s.w = false; } s.c = q.cycles; if (!q.waiting || !s.w) nx = Math.min(nx, s.t + q.cycles * u); }); p.checkChangedPins(); } return nx;
    },
    // ---- timpul: instrucțiuni până la următorul eveniment din circuit ----
    run(dt, budget = 12) {
      if (this.paused) return dt;
      const m = this.m, core = m.core, clk = this.clk, start = clk.nanos, t0 = performance.now(), acc = {}; let n = 0, end = start + dt * 1e9, last = this.cpu.cycles; if (!this.ready) end = start + 3e9; const c0 = this.cpu.cycles;
      const book = () => { this.sync(); const d = this.cpu.cycles - last; last = this.cpu.cycles; if (d > 0) for (const { r, w } of this.mix) for (const k in r.cur) acc[k] = (acc[k] || 0) + r.cur[k] * d * w; };
      const PO = m.pio; let px = Infinity; while (clk.nanos < end && !this.paused) {
        if (!PO[0].stopped || !PO[1].stopped) px = this.pios(); else px = Infinity;
        const ev = this.ready ? this.n0 + this.next / K : Infinity; if (clk.nanos >= ev) { book(); const t = Math.max(this.cpu.cycles, this.next), go = this.ev.filter(e => e.t <= t).sort((a, b) => a.t - b.t); this.cpu.cycles = t; this.ev = this.ev.filter(e => e.t > t); this.next = Infinity; this.ev.forEach(e => { if (e.t < this.next) this.next = e.t; }); go.forEach(e => e.f()); this.dirty = true; }
        else if (core.waiting) { const a = clk.nanosToNextAlarm, d = Math.min(a > 0 ? a : a < 0 ? 1 : 1e6, end - clk.nanos, ev - clk.nanos, px - clk.nanos); clk.tick(Math.max(1, d)); if (this.q.length) this.pump(); n += 16; } else clk.tick(core.executeInstruction() * 8);
        if (this.pd) this.pwms(); if (this.dirty) { book(); if (this.ready) this.settle(); else this.dirty = false; }
        if ((++n & 1023) < 16) { if (this.q.length) this.pump(); if (!this.ready && this.phase !== 'boot' && false) break; if (performance.now() - t0 > budget) break; }
        if (!this.ready) continue; if (end > start + 2.9e9) { end = clk.nanos; } // programul tocmai a pornit
      }
      book(); const span = this.cpu.cycles - c0; if (span > 0) for (const k in acc) acc[k] /= span; if (span > 0) this.avg = acc; return this.ready ? Math.max(0, (clk.nanos - start) / 1e9) : dt;
    }
  });
  Object.defineProperty(PicoSim.prototype, 'time', { get() { return this.cpu.cycles / 16e6; } });
  PicoSim.load = () => typeof PicoLib !== 'undefined' ? Promise.resolve() : new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'pico-vendor.js'; s.onload = ok; s.onerror = () => no(new Error('Emulatorul pentru Pico nu s-a încărcat. Reîncarcă pagina.')); document.head.append(s); });
  return PicoSim;
})();
if (typeof module !== 'undefined') module.exports = PicoSim;
