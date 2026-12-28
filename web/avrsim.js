// Arduino Uno cu bibliotecile originale: programul compilat cu avr-gcc, exact ca pentru placă, rulat instrucțiune cu instrucțiune.
// Piesele primesc semnalele adevărate de pe pini (bus.js), nu apeluri de bibliotecă.
var AvrSim = (() => {
  const S0 = typeof Sim !== 'undefined' ? Sim : require('./sim.js'), B = typeof Bus !== 'undefined' ? Bus : require('./bus.js'), A = typeof AVR8 !== 'undefined' ? AVR8 : require('avr8js'), HZ = 16e6, C = Circuit;
  const pre = { prog: null, strs: [], objs: [], pre: [], sites: [], io: false, delayPC: -1, dbg: [] };
  // pinii cu PWM: registrul de mod, biții, pragul
  const PW = { 6: [0x44, 6, 0x47, 0], 5: [0x44, 4, 0x48, 0], 9: [0x80, 6, 0x88, 1], 10: [0x80, 4, 0x8A, 1], 11: [0xB0, 6, 0xB3, 2], 3: [0xB0, 4, 0xB4, 2] };
  function AvrSim(image, st, onSerial) {
    const flash = new Uint8Array(0x8000).fill(255); flash.set(image); const prog = new Uint16Array(flash.buffer); this.real = true; this.ps = new Array(20).fill(2); this.ext = {}; this.dir = {}; this.lv = {}; this.tE = {}; this.q = []; this.qi = 0;
    const me = this; this.clk = { get nanos() { return me.cpu.cycles * 62.5; }, createAlarm: f => { let h = null; return { schedule(ns) { if (h) me.cpu.clearClockEvent(h); h = me.cpu.addClockEvent(() => { h = null; f(); }, Math.max(1, Math.round(ns * .016))); } }; } };
    this.base = S0; const o = new S0({ ...pre, prog }, { ...st, parts: [], wires: [] }, onSerial); for (const k of Object.keys(o)) this[k] = o[k]; this.st = st; const cpu = this.cpu; cpu.writeHooks[0xF0] = cpu.writeHooks[0xEB] = cpu.writeHooks[0xEC] = undefined; this.stops = new Map(); this.map = []; this.rec = null;
    // aceleași porturi, cu ascultători noi
    this.ports = { B: new A.AVRIOPort(cpu, A.portBConfig), C: new A.AVRIOPort(cpu, A.portCConfig), D: new A.AVRIOPort(cpu, A.portDConfig) }; for (let i = 0; i < 20; i++) this.map.push(i < 8 ? ['D' + i, this.ports.D, i] : i < 14 ? ['D' + i, this.ports.B, i - 8] : ['A' + (i - 14), this.ports.C, i - 14]);
    this.ports.D.addListener(() => this.port(0, 8)); this.ports.B.addListener(() => this.port(8, 14)); this.ports.C.addListener(() => this.port(14, 20)); this.adc = new A.AVRADC(cpu, A.adcConfig); [A.timer0Config, A.timer1Config, A.timer2Config].forEach(c => new A.AVRTimer(cpu, c));
    const clk = new A.AVRClock(cpu, HZ); this.wd = new A.AVRWatchdog(cpu, A.watchdogConfig, clk);
    AvrSim.ee ||= new A.EEPROMMemoryBackend(1024); new A.AVREEPROM(cpu, AvrSim.ee);
    const us = this.us = new A.AVRUSART(cpu, A.usart0Config, HZ); us.onByteTransmit = b => { this.out(b); const h = this.dir[1]; if (h && h.byte && h.tx !== undefined) h.byte(b); };
    const spi = new A.AVRSPI(cpu, A.spiConfig, HZ); spi.onByte = v => { const h = this.dir[13]; let r = 255; if (h && h.hw) r = h.hw(v); else this.spiPins(v); cpu.addClockEvent(() => spi.completeTransfer(r), spi.transferCycles); };
    const tw = new A.AVRTWI(cpu, A.twiConfig, HZ), T = { w: [] }, per = () => Math.round(9 * HZ / Math.max(1e4, tw.sclFrequency || 1e5)), aft = f => cpu.addClockEvent(f, per());
    tw.eventHandler = { start: () => { this.i2close(T); aft(() => tw.completeStart()); }, stop: () => { this.i2close(T); tw.completeStop(); }, connectToSlave: (a, w) => { const ok = this.i2open(T, a, 'A4', 'A5'); T.k = 0; aft(() => tw.completeConnect(ok)); }, writeByte: v => { T.w.push(v); aft(() => tw.completeWrite(!!T.p)); }, readByte: () => { const v = this.i2rx(T, T.k++); aft(() => tw.completeRead(v)); } };
    this.live = false; this.ticking = false; this.ev = []; this.next = Infinity; this.rewire();
  }
  AvrSim.prototype = Object.assign(Object.create(S0.prototype), B.i2c, {
    nm(b) { return b < 14 ? 'D' + b : 'A' + (b - 14); }, sync() {}, uartIn(b, c) { if (b !== 0 || !this.us.rxEnable) return false; this.q.push(c); return true; },
    send(t) { this.q.push(...new TextEncoder().encode(t)); },
    get rx() { return ''; }, set rx(t) { if (t) this.send(t); },
    rewire() {
      if (!this.dir || !this.map || !this.map.length) return; const f = this.f = C.nets(this.st), at = {}; this.map.forEach((m, b) => (at[f('uno.' + m[0])] ||= []).push(b)); this.pw ||= {}; this.dir = B.bind(this, at, this.dir); const on = (t, q) => new Set(this.st.parts.filter(p => p.type === t).flatMap(p => at[f(C.net(p, q))] || [])); this.buz = on('buz', '+'); this.srv = on('servo', 'SIG'); this.twi = [18, 19].some(b => this.dir[b]); S0.prototype.rewire.call(this);
    },
    // o schimbare pe un port al procesorului
    port(a, z) { for (let i = a; i < z; i++) { const m = this.map[i], v = m[1].pinState(m[2]), o = this.ps[i]; if (v === o) continue; this.ps[i] = v; const h = this.dir[i]; if (h) { const x = v ? 1 : 0; if (x !== (o ? 1 : 0)) h.edge(i, x); this.level1(i); continue; } if (this.pwm[i] !== undefined) continue; if (this.srv.has(i)) this.pulse(i, v); else if (this.buz.has(i) && this.tone(i, v)) continue; this.dirty = true; } },
    pulse(i, v) { const t = this.cpu.cycles; if (v === 1) this.tE[i] = t; else if (this.tE[i] !== undefined) { const us = (t - this.tE[i]) / 16; if (us > 300 && us < 2900) this.servo[i] = Math.max(0, Math.min(180, (us - 544) / 1856 * 180)); } },
    // un ton: fronturi crescătoare mai dese decât 25 Hz pe pinul difuzorului
    tone(i, v) { if (v !== 1) return !!this.tones[i]; const t = this.cpu.cycles, d = t - (this.tE[i] ?? -1e9); this.tE[i] = t; if (d > HZ / 25) return false; const f = HZ / d, q = this.tones[i]; if (!q || Math.abs(q.f - f) / f > .01) this.tones[i] = { f: Math.round(f * 10) / 10 }; clearTimeout(0); const me = this.tones[i]; me.t = t; if (!me.w) { me.w = 1; const chk = () => { if (this.tones[i] !== me) return; if (this.cpu.cycles - me.t > HZ / 20) { delete this.tones[i]; this.dirty = true; } else this.at(this.cpu.cycles + HZ / 25, chk); }; this.at(t + HZ / 25, chk); } return true; },
    drive(b, v) { if (b === undefined) return; this.ext[b] = v; this.level1(b); }, level1(b) { const h = (this.ps[b] !== 0 || this.ext[b] === 1) && (this.ps[b] === 1 || (this.ext[b] ?? 1)) ? 1 : 0; if (this.lv[b] !== h) { this.lv[b] = h; const m = this.map[b]; if (this.ps[b] > 1) m[1].setPin(m[2], !!h); } else if (this.ps[b] > 1) { const m = this.map[b]; m[1].setPin(m[2], !!h); } },
    // SPI din procesor spre piese fără protocol propriu (74HC595): biții sunt puși pe pini unul câte unul
    spiPins(v) { if (!this.st.parts.some(p => p.type === 'ic595')) return; const ck = this.map[13], da = this.map[11], s = [ck[1].pinState, da[1].pinState]; let c = 0, d = 0; const old = this.map.slice(), fake = i => ({ pinState: () => i === 13 ? c : d, setPin() {} }); this.map[13] = ['D13', fake(13), 5]; this.map[11] = ['D11', fake(11), 3]; for (let i = 7; i >= 0; i--) { d = v >> i & 1; c = 0; this.settle(); c = 1; this.settle(); } c = 0; this.settle(); this.map = old; this.dirty = true; return s; },
    feed([n, p, b], i, v) { if (this.dir[i]) { this.level1(i); return; } if (this.ps[i] > 1) p.setPin(b, v > 2.5); if (i > 13) this.adc.channelValues[i - 14] = Math.max(0, Math.min(5, v)); },
    pwms() { const d = this.cpu.data, k0 = d[0x44] | d[0x80] << 8 | d[0xB0] << 16 | (d[0x81] & 0x18) << 21, sg = k0 + ',' + d[0x47] + ',' + d[0x48] + ',' + d[0x88] + ',' + d[0x89] + ',' + d[0x8A] + ',' + d[0x8B] + ',' + d[0xB3] + ',' + d[0xB4] + ',' + d[0x24] + d[0x2A] + d[0x86]; if (sg === this.sg) return; this.sg = sg;
      for (const i in PW) { const [r, sh, oc, t] = PW[i], com = d[r] >> sh & 3, m = t === 1 ? (d[0x81] >> 1 & 12) | d[0x80] & 3 : d[r] & 3; let top = 255, v = d[oc]; if (t === 1) { v |= d[oc + 1] << 8; top = m >= 14 ? d[0x86] | d[0x87] << 8 : m === 15 ? 255 : [1, 511, 1023][0] && { 1: 255, 2: 511, 3: 1023, 5: 255, 6: 511, 7: 1023, 8: d[0x86] | d[0x87] << 8, 10: d[0x86] | d[0x87] << 8 }[m] || 65535; } const on = com > 1 && m !== 0 && this.map[i][1].pinState(this.map[i][2]) < 2, u = on ? Math.min(1, v / (top || 1)) * 255 : undefined, w = com === 3 && on ? 255 - u : u; if (this.pwm[i] !== w) { if (w === undefined) delete this.pwm[i]; else this.pwm[i] = w; this.ps[i] = this.map[i][1].pinState(this.map[i][2]); this.dirty = true; } }
    },
    run(dt, budget = 12) {
      if (this.paused) return dt; const cpu = this.cpu, t0 = performance.now(), start = cpu.cycles, end = start + Math.round(dt * HZ), acc = {}, step = A.avrInstruction; let last = start, n = 0;
      const book = () => { const d = cpu.cycles - last; last = cpu.cycles; if (d > 0) for (const { r, w } of this.mix) for (const k in r.cur) acc[k] = (acc[k] || 0) + r.cur[k] * d * w; }, stops = this.stopAt && (this.bpf.size || this.mode !== 'run') ? this.stopAt : null;
      while (cpu.cycles < end) {
        if (stops && this.check(stops)) break; step(cpu); cpu.tick();
        if (cpu.cycles >= this.next) { const t = cpu.cycles, go = this.ev.filter(e => e.t <= t).sort((a, b) => a.t - b.t); this.ev = this.ev.filter(e => e.t > t); this.next = Infinity; this.ev.forEach(e => { if (e.t < this.next) this.next = e.t; }); go.forEach(e => e.f()); this.dirty = true; }
        if (this.dirty) { book(); this.settle(); }
        if ((++n & 511) === 0) { this.pwms(); if (this.q.length && !(cpu.data[0xC0] & 128) && this.us.writeByte(this.q[0])) this.q.shift(); if (performance.now() - t0 > budget) break; }
      }
      book(); const span = cpu.cycles - start || 1; this.avg = {}; for (const k in acc) this.avg[k] = acc[k] / span; return span / HZ;
    },
    // ---- depanare la nivel de sursă ----
    debug(info) { this.dw = new (typeof Dbg !== 'undefined' ? Dbg : require('./dbg.js'))(info); this.stopAt = this.dw.at; this.bpf = new Set(); },
    check(stops) {
      const q = stops.get(this.cpu.pc * 2); if (!q) { return false; } if (this.over) { this.over = false; return false; } const sp = this.cpu.SP, m = this.mode, k = q.file + ':' + q.line; if (this.bpf.has(k) && !(m !== 'run' && k === this.from && sp === this.sp) || m === 'step' && !(k === this.from && sp === this.sp) || (m === 'next' && sp >= this.sp && !(k === this.from && sp === this.sp)) || (m === 'out' && sp > this.sp)) { this.paused = q; this.mode = 'run'; this.sp = sp; return true; } return false;
    },
    go(mode) { if (!this.paused) return; this.from = this.paused.file + ':' + this.paused.line; this.paused = null; this.over = true; this.mode = mode; },
    vars() { const q = this.paused, d = this.cpu.data; if (!q) return []; return this.dw.vars(q.pc, { rd: (a, n) => a >= 0x800000 ? d.slice(a - 0x800000, a - 0x800000 + n) : d.slice(a & 0xFFFF, (a & 0xFFFF) + n), reg: r => r === 32 ? this.cpu.SP : d[r] | d[r + 1] << 8, regb: (r, n) => d.slice(r, r + n) }); }
  });
  Object.defineProperty(AvrSim.prototype, 'time', { get() { return this.cpu.cycles / HZ; } });
  return AvrSim;
})();
if (typeof module !== 'undefined') module.exports = AvrSim;
