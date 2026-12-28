// Rulează codul mașină pe emulatorul avr8js, leagă pinii de circuit și răspunde la apelurile din libs.js.
var Sim = (() => {
  const { CPU, avrInstruction, AVRTimer, timer0Config, timer1Config, timer2Config, AVRIOPort, portBConfig, portCConfig, portDConfig, AVRADC, adcConfig } = typeof AVR8 !== 'undefined' ? AVR8 : require('avr8js');
  const LX = typeof Libs !== 'undefined' ? Libs : require('./libs.js'), HZ = 16e6, DEF = Circuit.DEF;
  class RunError extends Error { constructor(m, line) { super(m); this.line = line; } }
  const cls = class {
    constructor(bin, circuit, onSerial) {
      this.bin = bin; this.st = circuit; this.burnt = new Set(); this.cache = new Map(); this.avg = {}; this.d = {}; this.out = onSerial || (() => {});
      this.pwm = {}; this.servo = {}; this.tones = {}; this.ev = []; this.next = Infinity; this.notes = new Map(); this.args = []; this.frames = []; this.ee = {}; this.rx = ''; this.fs = {}; this.files = [null]; this.txFree = 0; this.seed = (Math.random() * 2 ** 31) | 0; this.irq = [null, null]; this.isrq = [];
      const now = new Date(); this.clock = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours(), now.getMinutes(), now.getSeconds()) / 1000;
      this.strs = [...bin.strs]; this.sid = new Map(bin.strs.map((s, i) => [s, i])); this.objs = bin.objs.map(o => ({ cls: o.cls, id: o.id, a: [] }));
      const cpu = this.cpu = new CPU(bin.prog); bin.pre.forEach(([a, b]) => cpu.data.set(b, a));
      this.ports = { B: new AVRIOPort(cpu, portBConfig), C: new AVRIOPort(cpu, portCConfig), D: new AVRIOPort(cpu, portDConfig) };
      const mark = () => { this.dirty = true; }; Object.values(this.ports).forEach(p => p.addListener(mark)); this.adc = new AVRADC(cpu, adcConfig); if (bin.io) this.timers = [timer0Config, timer1Config, timer2Config].map(c => new AVRTimer(cpu, c));
      this.stops = new Map(); (bin.dbg || []).forEach(q => { if (!this.stops.has(q.pc)) this.stops.set(q.pc, q); }); this.bps = new Set(); this.mode = 'run';
      cpu.writeHooks[0xF0] = () => { this.host(bin.sites[cpu.data[30] | cpu.data[31] << 8]); return true; };
      cpu.writeHooks[0xEB] = v => { const d = cpu.data[0xEA]; this.pwm[v] = [3, 5, 6, 9, 10, 11].includes(v) ? d : d > 127 ? 255 : 0; mark(); };
      cpu.writeHooks[0xEC] = v => { if (v in this.pwm) { delete this.pwm[v]; mark(); } };
      this.map = []; for (let i = 0; i < 20; i++) this.map.push(i < 8 ? ['D' + i, this.ports.D, i] : i < 14 ? ['D' + i, this.ports.B, i - 8] : ['A' + (i - 14), this.ports.C, i - 14]);
      this.rewire();
    }
    get time() { return this.cpu.cycles / HZ; }
    // ---- valori între procesor și simulator ----
    str(s) { s = String(s); let i = this.sid.get(s); if (i === undefined) { if (this.strs.length > 60000) this.gc(); i = this.strs.length; this.strs.push(s); this.sid.set(s, i); } return i; }
    gc() { const keep = new Set(), D = this.cpu.dataView; for (let a = 0; a < 0x8FD; a++) { const v = D.getUint32(a, true); if (v < this.strs.length) keep.add(v); } const n = this.bin.strs.length, old = this.strs; this.strs = []; this.sid.clear(); old.forEach((s, i) => { if (i < n || keep.has(i)) { this.strs[i] = s; this.sid.set(s, i); } }); }
    get(t, r) { const D = this.cpu.dataView, u = D.getUint32(r, true); if (t === 'float') return D.getFloat32(r, true); if (t === 'String') return this.strs[u] ?? ''; if (t === 'cstr') { let s = '', a = u & 0xFFFF; while (a < 0x900 && this.cpu.data[a] && s.length < 500) s += String.fromCharCode(this.cpu.data[a++]); return s; } return /^(u|ptr|DateTime|File)/.test(t) ? u : D.getInt32(r, true); }
    set(t, v, r = 22) { const D = this.cpu.dataView; if (t === 'void') return; if (t === 'float') return D.setFloat32(r, v, true); if (t === 'String') return D.setUint32(r, this.str(v), true); v = t === 'bool' ? +!!v : Math.trunc(+v || 0); if (t === 'byte') v &= 255; else if (t === 'char') v = v << 24 >> 24; else if (t === 'int') v = v << 16 >> 16; else if (t === 'uint') v &= 65535; D.setUint32(r, v >>> 0, true); }
    mem(a, n) { return this.cpu.data.slice(a & 0xFFFF, (a & 0xFFFF) + n); }
    pop(n) { const x = this.args.splice(this.args.length - n, n); return [x.map(q => q.v), x.map(q => q.t)]; }
    host(o) {
      const c = this.cpu;
      switch (o.op) {
        case 'arg': this.args.push({ v: this.get(o.t, 22), t: o.t }); return;
        case 'fn': { const [a, t] = this.pop(o.n), r = LX.fn[o.m].f(this, a, t); c.cycles += 60; return this.set(o.ret, r); }
        case 'call': { const [a, t] = this.pop(o.n), ob = this.objs[o.o]; this.line = o.line; const r = LX.classes[ob.cls].m[o.m].f(this, ob, a, t); c.cycles += 30; return this.set(o.ret, r); }
        case 'val': { const [a, t] = this.pop(o.n + 1), r = LX.values[o.ty][o.m].f(a[0], a.slice(1), t.slice(1), this); c.cycles += 80; return this.set(o.ret, r); }
        case 'new': this.objs[o.o].a = this.pop(o.n)[0]; return;
        case 'cv': { const r = o.b ? 18 : 22; c.cycles += 60; return this.set(o.t, o.t === 'String' ? LX.fmt(this.get(o.f, r), o.f) : this.get(o.f, r), r); }
        case 'fl': { const a = this.get('float', 22), b = this.get('float', 18); c.cycles += o.o === '/' ? 480 : 140; if ('+-*/'.includes(o.o)) return this.set('float', { '+': a + b, '-': a - b, '*': a * b, '/': a / b }[o.o]); return this.set('bool', { '==': a === b, '!=': a !== b, '<': a < b, '>': a > b, '<=': a <= b, '>=': a >= b }[o.o]); }
        case 'fneg': return this.set('float', -this.get('float', 22));
        case 'cat': case 'scmp': { const f = (t, r) => LX.fmt(this.get(t, r), t), a = f(o.a, 22), b = f(o.b, 18); c.cycles += 200; if (o.op === 'cat') { if (a.length + b.length > 1400) throw new RunError('Textul a devenit prea lung pentru memoria plăcii.', this.line); return this.set('String', a + b); } return this.set('bool', { '==': a === b, '!=': a !== b, '<': a < b, '>': a > b, '<=': a <= b, '>=': a >= b }[o.o]); }
        case 'chk': { const i = this.get('int', 22); if (i < 0 || i >= o.n) throw new RunError(`Elementul ${i} nu există: tabloul are ${o.n} elemente, de la 0 la ${o.n - 1}.`, o.line); return; }
        case 'div0': if (this.get('long', 18) === 0) throw new RunError('Împărțire la zero.', o.line); return;
        case 'blob': c.data.set(o.d, o.a); c.cycles += o.d.length * 4; return;
        case 'copy': c.data.copyWithin(this.get('uint', 22) & 0xFFFF, this.get('uint', 18) & 0xFFFF, (this.get('uint', 18) & 0xFFFF) + o.n); return;
        case 'save': { const n = o.r.reduce((s, [a, b]) => s + b - a, 0); this.deep = (this.deep || 0) + n + 8; if (o.ram + this.deep > 0x8A0 || c.SP < o.ram + 40) throw new RunError('Funcția se apelează pe ea însăși fără să se oprească: s-a umplut memoria.', o.line); this.frames.push([n + 8, o.r.map(([a, b]) => [a, c.data.slice(a, b)])]); c.cycles += n * 4; return; }
        case 'rest': { const [n, l] = this.frames.pop(); this.deep -= n; l.forEach(([a, d]) => c.data.set(d, a)); return; }
        case 'isr': { const [[p, m]] = this.pop(2); if (p === 0 || p === 1) this.irq[p] = { pc: o.pc, m, was: null }; else this.note('attachInterrupt merge doar pe pinii 2 și 3.'); return; }
      }
    }
    busy(us) { this.cpu.cycles += us * 16; }
    rnd() { this.seed = (Math.imul(this.seed, 1103515245) + 12345) & 0x7fffffff; return (this.seed >>> 8) / 0x800000; }
    tx(s) { if (!this.serialOn) { this.note('Scrie Serial.begin(9600); în setup() ca să vezi mesajele.'); return; } const per = 160e6 / (this.baud || 9600), c = this.cpu; this.txFree = Math.max(this.txFree, c.cycles) + s.length * per; if (this.txFree - c.cycles > 64 * per) c.cycles = Math.round(this.txFree - 64 * per); for (const b of new TextEncoder().encode(s)) this.out(b); }
    setTone(p, f, ms) { const t = this.tones; if (!f) delete t[p]; else { const q = t[p] = { f }; if (ms) this.at(this.cpu.cycles + ms * 16000, () => { if (t[p] === q) delete t[p]; }); } }
    at(t, f) { this.ev.push({ t: Math.round(t), f }); this.next = Math.min(this.next, Math.round(t)); }
    note(m) { this.notes.set(m, this.time); }
    // ---- legătura bibliotecilor cu piesele ----
    dev(p) { return this.d[p.id] ||= {}; } dp(n) { return n < 14 ? 'D' + n : 'A' + (n - 14); } ctl(p, k) { return this.st.flt ? Circuit.sense(this.st, p, k) : p.c[k]; }
    pl(n) { return n.replace(/^D/, 'pinul '); }
    net(p, q) { return Circuit.net(p, q); }
    same(p, q, pin) { return this.f(Circuit.net(p, q)) === this.f('uno.' + pin); }
    partOn(types, map, what) {
      const l = this.st.parts.filter(p => [].concat(types).includes(p.type)); let bad = null;
      for (const p of l) { const w = Object.keys(map).find(q => map[q] && !this.same(p, q, map[q])); if (!w && this.pw[p.id]) return p; bad ||= w ? `${what}: pinul ${w} trebuie legat la ${this.pl(map[w])}, ca în program.` : `${what} ${this.st.flt && Circuit.fltOf(this.st, p.id) ? 'nu răspunde' : 'nu e alimentat'}.`; }
      if (what) this.note(bad || `${what} lipsește din circuit.`); return null;
    }
    i2cAt(a) { const p = this.st.parts.find(q => DEF[q.type].i2c === a || (q.type === 'rtc' && a === 0x68)); return !!p && this.pw[p.id] && this.same(p, 'SDA', 'A4') && this.same(p, 'SCL', 'A5'); }
    keyAt(k) { const i = Parts_KEY.indexOf(k); return [i >> 2, i & 3]; }
    pos(d) { const m = d.mv; if (m) { const u = m.t1 > m.t0 ? Math.min(1, (this.time - m.t0) / (m.t1 - m.t0)) : 1; d.at = m.a + (m.b - m.a) * u; if (u >= 1) d.mv = null; } return d.at || 0; }
    act(p, k) { DEF[p.type].act(p, k, this); }
    // ---- circuit ----
    rewire() { this.cache.clear(); this.f = Circuit.nets(this.st); if (this.dc5 !== undefined) this.f.dc5 = this.dc5; this.pw = {}; this.live = false; this.capV ||= {}; this.hasCap = this.st.parts.some(p => DEF[p.type].dyn); this.sys = null; if (this.hasCap) this.live = true; this.gen(); for (const p of this.st.parts) { this.pw[p.id] = Circuit.powered(this.st, p, this.f); if (DEF[p.type].live) this.live = true; } this.seqs = this.st.parts.filter(p => DEF[p.type].seq); this.outp = this.st.parts.filter(p => DEF[p.type].outs); this.notes.clear(); this.settle(); if (this.live && !this.ticking) { this.ticking = true; const tick = () => { if (this.live) this.at(this.cpu.cycles + (this.hasCap ? 24000 : 64000), tick); else this.ticking = false; }; tick(); } }
    // generatoarele de semnal cer pași dese de timp: 40 pe perioadă
    gen() { const g = this.st.parts.filter(p => p.type === 'gen'), me = this.genId = (this.genId || 0) + 1; if (!g.length) return; const f = Math.max(1, ...g.map(p => p.c.f)), dt = Math.max(this.esp ? 16127 : 1613, 16e6 / (40 * f)), go = () => { if (this.genId !== me) return; this.dirty = true; this.at(this.cpu.cycles + dt, go); }; this.at(this.cpu.cycles + 1, go); if (f > (this.esp ? 100 : 1000)) this.slowGen = f; else this.slowGen = 0; }
    // același sistem de ecuații se refolosește cât timp pinii și ieșirile modulelor nu se schimbă
    dynSys(io, outs) { const k = Object.values(io).join() + JSON.stringify(outs) + this.burnt.size; if (!this.sys || this.sysK !== k) { this.sys = Circuit.system(this.st, io, this.burnt, outs, this.pw, this.f); this.sysK = k; } return this.sys; }
    // condensatoarele se încarcă în timp: avansează cu starea dinainte de schimbare
    charge() {
      if (!this.hasCap) return; const t = this.cpu.cycles, h = (t - (this.capT ?? t)) / HZ; this.capT = t; if (h <= 0 || !this.capIo) return;
      const S = this.dynSys(this.capIo, this.capOuts), T = t / HZ, n = Math.min(12, Math.max(1, Math.ceil(h / .002))); for (let i = 1; i <= n; i++) this.capV = S.step(this.capV, h / n, T - h + h * i / n).caps;
    }
    level(io, outs, ok) {
      const key = Object.values(io).join('') + ok; let r = !this.live && !this.hasCap && this.cache.get(key);
      while (!r) { const s = this.hasCap ? this.dynSys(io, outs).step(this.capV, 0, this.cpu.cycles / HZ) : Circuit.solve(this.st, io, this.burnt, outs, this.pw, this.f), hot = s.leds.filter(d => !this.burnt.has(d.k) && s.cur[d.k] > .06 && d.p.type !== 'diode'); if (hot.length) { hot.forEach(d => this.burnt.add(d.k)); this.cache.clear(); } else { r = s; if (this.cache.size > 600) this.cache.clear(); this.cache.set(key, r); } }
      return r;
    }
    settle() {
      this.charge();
      for (let k = 0; k < 4; k++) {
        const io = {}; this.map.forEach(([n, p, b]) => { io[n] = p.pinState(b); }); const outs = {}; for (const p of this.outp) outs[p.id] = DEF[p.type].outs(p, this.dev(p), this); const ok = JSON.stringify(outs);
        const pw = Object.keys(this.pwm).map(q => [this.map[q] && this.map[q][0], this.pwm[q] / 255]).filter(([n]) => n && io[n] < 2), cut = this.hasCap ? [0, 1] : [...new Set([0, ...pw.map(x => x[1]), 1])].sort((a, b) => a - b);
        this.mix = []; for (let i = 1; i < cut.length; i++) { const s = { ...io }; pw.forEach(([n, d]) => s[n] = this.hasCap ? d : d > cut[i - 1] ? 1 : 0); if (this.hasCap) { this.capIo = s; this.capOuts = outs; } this.mix.push({ r: this.level(s, outs, ok), w: cut[i] - cut[i - 1], s }); }
        this.now = this.mix[0].r; this.io = this.mix[0].s; let again = false;
        for (const p of this.seqs) if (DEF[p.type].seq(p, q => this.now.volt(Circuit.net(p, q)), this.dev(p), this)) again = true; if (!again) break;
      }
      const V = n => this.mix.reduce((a, m) => a + m.w * m.r.volt(n), 0);
      this.map.forEach((m, i) => this.feed(m, i, V('uno.' + m[0])));
      if (this.rec) this.record(V); this.dirty = false;
    }
    // analizorul logic: [timp, nivel, fel, valoare]; fel 'p' = PWM cu factorul de umplere, 't' = ton cu frecvența
    record(V) { const R = this.rec, t = this.time; this.map.forEach((m, i) => { const n = m[0], c = R[n] ||= [], z = c[c.length - 1], q = this.tones[i], d = this.pwm[i]; let e; if (q && q.f) e = [t, 1, 't', q.f]; else if (d > 0 && d < 255) e = [t, 1, 'p', d / 255]; else e = [t, V('uno.' + n) > Circuit.vdd / 2 ? 1 : 0]; if (!z || z[1] !== e[1] || z[2] !== e[2] || z[3] !== e[3]) { c.push(e); if (c.length > 20000) c.splice(0, 5000); } }); }
    feed([n, p, b], i, v) { if (p.pinState(b) > 1) p.setPin(b, v > 2.5); if (i > 13) this.adc.channelValues[i - 14] = Math.max(0, Math.min(5, v)); if (i === 2 || i === 3) this.edge(i - 2, v > 2.5); }
    edge(i, hi) { const q = this.irq[i]; if (!q) return; if (q.was !== null && q.was !== hi && (q.m === 1 || (q.m === 2 && !hi) || (q.m === 3 && hi)) && !this.isrq.includes(q)) this.isrq.push(q); q.was = hi; }
    volt(n) { return this.mix.reduce((a, m) => a + m.w * m.r.volt(n), 0); }
    // ---- depanare: oprire la o linie, pas cu pas, valorile variabilelor ----
    go(mode) { if (!this.paused) return; this.from = this.paused.line; this.paused = null; this.over = true; this.mode = mode; }
    vars() { const q = this.paused; if (!q) return []; const seen = new Set(), o = []; q.sc.slice().reverse().forEach((m, i) => m.forEach((v, id) => { if (seen.has(id) || !v || id[0] === '$') return; seen.add(id); if (v.obj) return; let a = v.a, t = v.ty; if (v.ref) { a = this.cpu.dataView.getUint16(a, true); } o.push({ id, v: this.peek(a, t), global: i === q.sc.length - 1 }); })); return o; }
    peek(a, t) { const D = this.cpu.dataView, S = Compiler_size; if (typeof t === 'object') { if (t.k === 'arr') { if (t.of === 'char') { let s = ''; for (let i = 0; i < t.n && this.cpu.data[a + i]; i++) s += String.fromCharCode(this.cpu.data[a + i]); return JSON.stringify(s); } const n = S(t.of), l = []; for (let i = 0; i < Math.min(t.n, 12); i++) l.push(this.peek(a + i * n, t.of)); return '{' + l.join(', ') + (t.n > 12 ? ', …' : '') + '}'; } if (t.k === 'struct') return '{' + Object.entries(t.fields).map(([k, f]) => k + ': ' + this.peek(a + f.off, f.ty)).join(', ') + '}'; return 'adresa ' + D.getUint16(a, true); }
      switch (t) { case 'float': return LX.fmt(D.getFloat32(a, true), 'float', 3); case 'String': return JSON.stringify(this.strs[D.getUint32(a, true)] ?? ''); case 'bool': return this.cpu.data[a] ? 'true' : 'false'; case 'char': { const c = D.getInt8(a); return c > 31 ? `'${String.fromCharCode(c)}' (${c})` : String(c); } case 'byte': return String(this.cpu.data[a]); case 'uint': return String(D.getUint16(a, true)); case 'int': return String(D.getInt16(a, true)); case 'long': return String(D.getInt32(a, true)); default: return String(D.getUint32(a, true)); } }
    // rulează dt secunde de timp simulat, cel mult `budget` ms de timp real
    run(dt, budget = 12) { if (this.paused) return dt;
      const cpu = this.cpu, t0 = performance.now(), start = cpu.cycles, end = start + Math.round(dt * HZ), acc = {}, dpc = this.bin.delayPC; let last = start, n = 0;
      const book = () => { const d = cpu.cycles - last; last = cpu.cycles; if (d > 0) for (const { r, w } of this.mix) for (const k in r.cur) acc[k] = (acc[k] || 0) + r.cur[k] * d * w; };
      const stops = this.bps.size || this.mode !== 'run' ? this.stops : null;
      while (cpu.cycles < end) {
        if (stops) { const q = stops.get(cpu.pc); if (q && !this.over) { const sp = cpu.dataView.getUint16(93, true), m = this.mode; if (this.bps.has(q.line) && !(m !== 'run' && q.line === this.from && sp === this.sp) || m === 'step' || (m === 'next' && sp >= this.sp) || (m === 'out' && sp > this.sp)) { this.paused = q; this.mode = 'run'; this.sp = sp; break; } } this.over = false; }
        if (cpu.pc === dpc && !this.isrq.length) { const ms = cpu.dataView.getUint32(22, true), k = Math.min(ms, Math.floor((Math.min(end, this.next, cpu.nextClockEvent ? cpu.nextClockEvent.cycles : Infinity) - cpu.cycles) / 16000)); if (k > 0) { cpu.dataView.setUint32(22, ms - k, true); cpu.cycles += k * 16000; } }
        if (this.isrq.length && cpu.data[95] & 128) { const q = this.isrq.shift(), sp = cpu.dataView.getUint16(93, true); cpu.data[sp] = cpu.pc & 255; cpu.data[sp - 1] = cpu.pc >> 8 & 255; cpu.dataView.setUint16(93, sp - 2, true); cpu.data[95] &= 127; cpu.pc = q.pc; cpu.cycles += 4; }
        avrInstruction(cpu); cpu.tick();
        if (cpu.cycles >= this.next) { const t = cpu.cycles, go = this.ev.filter(e => e.t <= t).sort((a, b) => a.t - b.t); this.ev = this.ev.filter(e => e.t > t); this.next = Infinity; this.ev.forEach(e => { if (e.t < this.next) this.next = e.t; }); go.forEach(e => e.f()); this.dirty = true; }
        if (this.dirty) { book(); this.settle(); }
        if ((++n & 1023) === 0 && performance.now() - t0 > budget) break;
      }
      book(); const span = cpu.cycles - start || 1; this.avg = {}; for (const k in acc) this.avg[k] = acc[k] / span; return span / HZ;
    }
  };
  const Compiler_size = t => typeof t === 'string' ? { bool: 1, char: 1, byte: 1, int: 2, uint: 2, long: 4, ulong: 4, float: 4, String: 4 }[t] || 4 : t.k === 'arr' ? t.n * Compiler_size(t.of) : t.k === 'struct' ? t.size : 2;
  const Parts_KEY = (typeof Parts !== 'undefined' ? Parts : require('./parts.js')).KEY;
  cls.RunError = RunError; return cls;
})();
if (typeof module !== 'undefined') module.exports = Sim;
