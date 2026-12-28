// ESP32 cu MicroPython: același emulator QEMU și aceeași punte ca la programele Arduino. Programul ajunge pe placă prin
// portul serial, în modul „raw paste”, care confirmă fiecare bucată.
var EspPy = (() => {
  const E0 = typeof EspSim !== 'undefined' ? EspSim : require('./esim.js'), B = () => typeof Bus !== 'undefined' ? Bus : require('./bus.js'), PS = () => typeof PicoSim !== 'undefined' ? PicoSim : require('./pico.js'), C = Circuit, enc = new TextEncoder();
  const WIRE = new Set(['tm1637', 'matrix', 'hx711', 'lcdp', 'max6675', 'tft18', 'tft24', 'sd', 'rfid', 'irrx']);
  // tx(text) trimite pe portul serial al plăcii; link(text) pe punte
  function EspPy(st, link, tx, code, files, onSerial, onError, raw, dbg) {
    this.py = true; this.tE = {}; this.dir = {}; this.ext = {}; this.wired = []; const me = this; this.clk = { get nanos() { return me.cpu.cycles * 62.5; }, createAlarm: f => ({ schedule: ns => { const id = this.k = (this.k || 0) + 1, t = me.cpu.cycles + ns * .016; me.at(t, () => { if (id === this.k) f(); }); } }) };
    E0.call(this, st, link, onSerial, raw); this.tx = tx; this.onError = onError; const l0 = this.link; this.link = t => l0(t[0] === 'I' && this.heard && t.indexOf('\n') === t.length - 1 ? t.slice(0, -1) + '\t' + Math.max(0, Math.round((this.cpu.cycles - (this.off0 || 0)) / 16)) + '\n' : t); this.prog = { code, files: files || {} }; this.phase = 'boot'; this.rb = ''; this.win = 0; this.q = [];
    if (dbg) { const D = typeof PyDbg !== 'undefined' ? PyDbg : require('./pydbg.js'), x = D.all(code, this.prog.files); this.maps = x.maps; for (const f in x.files) x.files[f] = x.files[f].replace('from __main__ import _d, _v', 'pass'); this.prog = { code: x.code.replace('from __main__ import _d, _v', 'pass'), files: x.files }; this.stopsPy = x.stops; this.bpf = new Set(); this.mode = 'run'; this.vtx = ''; ['ask', 'stopped', 'lines', 'vars'].forEach(k => { this[k] = D.ctl[k]; }); this.go = m => { if (!this.paused) return; D.ctl.go.call(this, m); this.bpsync(); const f = this.wake1; this.wake1 = null; this.skipT = true; if (f) f(1); }; this.bpsync = () => this.link(`B\t${this.mode === 'run' ? 0 : 1}\t${[...this.stopsPy].filter(([, q]) => this.bpf.has(q.file + ':' + q.line)).slice(0, 60).map(([n]) => n).join(',')}\n`); }
  }
  EspPy.prototype = Object.assign(Object.create(E0.prototype), {
    nm(b) { return 'G' + b; },
    rewire() { if (this.wired) { const f = this.f = C.nets(this.st), at = {}; this.map.forEach((m, b) => (at[f('uno.' + m[0])] ||= []).push(b)); const st = this.st; this.pw ||= {}; this.st = { ...st, parts: st.parts.filter(p => WIRE.has(p.type)) }; this.dir = B().bind(this, at, this.dir); this.st = st; const on = (t, q) => new Set(st.parts.filter(p => p.type === t).flatMap(p => at[f(C.net(p, q))] || [])); this.buz = on('buz', '+'); this.srv = on('servo', 'SIG'); } E0.prototype.rewire.call(this); },
    drive(b, v) { if (b === undefined) return; this.ext[b] = v; this.level1(b); }, level1(b) { const h = this.ps[b] !== 0 && (this.ext[b] ?? 1) ? 1 : 0; if (this.lv[b] !== h) { this.lv[b] = h; if (this.ready) this.link(`I\t${b}\t${h}\n`); } },
    feed(m, i, v) { if (this.dir && this.dir[m[2]]) { this.level1(m[2]); return; } E0.prototype.feed.call(this, m, i, v); },
    upto(us) { if (this.paused) return; if (this.skipT) { this.off0 = this.cpu.cycles - us * 16; this.skipT = false; } E0.prototype.upto.call(this, us); },
    line(l) {
      const k = l[0]; if ((k === 'W' || k === 'M') && this.dir) { const f = l.split('\t'), p = +f[1], h = this.dir[p]; if (h) { if (++this.n % 64 === 0) this.link(`K\t${this.n}\n`); this.heard = true; this.upto(+f[3]); const o = this.ps[p] ?? 2; if (k === 'W') { this.lat ||= {}; this.lat[p] = +f[2]; if (o < 2) this.ps[p] = +f[2]; } else this.ps[p] = [2, (this.lat || {})[p] || 0, 3, 4][+f[2]]; const a = o ? 1 : 0, b = this.ps[p] ? 1 : 0; if (a !== b) h.edge(p, b); this.level1(p); return; } }
      E0.prototype.line.call(this, l); if (k === 'P') { const f = l.split('\t'), p = +f[1], d = +f[2], q = +f[3]; if (this.srv.has(p) && q > 30 && q < 400 && d > 0) this.servo[p] = Math.max(0, Math.min(180, (d / q * 1e6 - 500) / 2000 * 180)); if (this.buz.has(p)) { if (d > .002 && d < .998 && q < 20000) this.tones[p] = { f: q }; else delete this.tones[p]; } }
    },
    call(o, m, a, t) {
      if (!o) switch (m) {
        case 'spi': { const h = this.dir[a[0]], b = this.blobs[a[1] >> 16] || []; return Uint8Array.from(b, h && h.hw ? v => h.hw(v) : () => 255); }
        case 'neo': { const b = this.blobs[a[2] >> 16] || [], f = this.f; for (const p of this.st.parts) if (/^neo/.test(p.type) && f(C.net(p, 'DIN')) === f('uno.G' + a[0]) && this.pw[p.id]) { const d = this.dev(p); d.px = []; for (let i = 0; i + 2 < b.length; i += a[1]) d.px.push([b[i + 1], b[i], b[i + 2]]); d.ver = (d.ver || 0) + 1; } return 0; }
        case 'ds': case 'dst': { const l = this.st.parts.filter(p => p.type === 'ds18b20' && this.pw[p.id] && this.f(C.net(p, 'DQ')) === this.f('uno.G' + a[0])), crc = r => { let c = 0; for (let x of r) for (let i = 0; i < 8; i++) { const k = (c ^ x) & 1; c >>= 1; if (k) c ^= 0x8C; x >>= 1; } return c; }, rom = p => { const r = [0x28, 0xA1, p.id & 255, p.id >> 8 & 255, 0x16, 3, 0]; return [...r, crc(r)]; }; if (m === 'ds') return Uint8Array.from(l.flatMap(rom)); const w = [...this.blobs[a[1] >> 16] || []].join(), p = l.find(q => rom(q).join() === w); return p ? String(Math.round(this.ctl(p, 't') * 16) / 16) : ''; }
        case 'dbg': return this.ask(a[0], a[1]) ? 1 : 0; case 'dbgv': this.vtx += a[0] + '\x01' + a[1] + '\x02'; return 0; case 'dbgw': this.stopped(); return new Promise(f => { this.wake1 = f; });
      } return E0.prototype.call.call(this, o, m, a, t);
    },
    reset() { const n = this.nap; E0.prototype.reset.call(this); this.phase = 'boot'; this.rb = ''; if (!n && this.stopping) this.notes.clear(); },
    // ---- consola plăcii ----
    send(t) { this.tx(t.replace(/\r?\n/g, '\r')); },
    paste(t, then) { this.phase = 'ask'; this.then = then; this.u = enc.encode(t); this.i = 0; this.win = 0; this.rb = ''; this.tx('\x05A\x01'); },
    more() { let n = Math.min(this.win, this.u.length - this.i); while (n > 0) { const k = Math.min(n, 64); this.tx(String.fromCharCode(...this.u.subarray(this.i, this.i + k))); this.i += k; this.win -= k; n -= k; } if (this.i >= this.u.length && !this.fin) { this.fin = true; this.tx('\x04'); } },
    serial(s) {
      for (const ch of s) {
        const c = ch.charCodeAt(0), P = this.phase; if (P === 'run') { if (c === 4) { this.phase = 'err'; this.rb = ''; } else this.out(c); continue; } if (P === 'repl') { this.out(c); continue; }
        if (P === 'err') { if (c === 4) { const e = this.rb; this.rb = ''; if (this.then) { const f = this.then; this.then = null; this.phase = 'end1'; if (e.trim()) this.onError({ line: 0, file: '', msg: 'Fișierele nu au putut fi scrise pe placă.', raw: e }); else this.after1 = f; } else { this.phase = 'end'; this.ended = true; this.done(e); } } else this.rb += ch; continue; }
        if (P === 'end1') { if (ch === '>') this.after1(); continue; } if (P === 'end') { if (ch === '>') { this.phase = 'repl0'; this.rb = ''; this.tx('\x02'); } continue; }
        if (P === 'win') { if (c === 1) { this.win += this.inc; this.more(); } else if (c === 4) { if (!this.fin) this.tx('\x04'); this.phase = this.then ? 'quiet' : 'run'; this.rb = ''; if (!this.then) this.began(); } continue; } if (P === 'quiet') { if (c === 4) { this.phase = 'err'; this.rb = ''; } continue; }
        this.rb = (this.rb + ch).slice(-200);
        if (P === 'boot' && this.rb.endsWith('>>> ')) { this.phase = 'raw'; this.rb = ''; this.tx('\x03\x01'); } else if (P === 'raw' && this.rb.endsWith('exit\r\n>')) this.upload(); else if (P === 'repl0' && this.rb.endsWith('>>> ')) { this.phase = 'repl'; for (const x of '>>> ') this.out(x.charCodeAt(0)); }
        else if (P === 'ask') { const m = /R([\x00\x01])([^]?)([^]?)/.exec(this.rb); if (m && m[1] === '\x01' && m[3] !== '') { this.inc = this.win = m[2].charCodeAt(0) | m[3].charCodeAt(0) << 8; this.phase = 'win'; this.fin = false; this.more(); } }
      }
    },
    upload() {
      const F = Object.entries(this.prog.files).filter(([f]) => /\.py$/.test(f)), n = new Date(), q = s => "b'" + [...enc.encode(s)].map(b => b > 31 && b < 127 && b !== 39 && b !== 92 ? String.fromCharCode(b) : '\\x' + b.toString(16).padStart(2, '0')).join('') + "'", T = `import os,umachine\numachine.RTC().datetime((${n.getFullYear()},${n.getMonth() + 1},${n.getDate()},${(n.getDay() + 6) % 7},${n.getHours()},${n.getMinutes()},${n.getSeconds()},0))\nfor f in os.listdir():\n if f.endswith('.py') and f not in ('boot.py',${F.map(([f]) => `'${f}'`).join(',')}):os.remove(f)\n`;
      const steps = [T]; for (const [f, t] of F) { const crc = u8 => { let c = -1; for (const x of u8) { c ^= x; for (let k = 0; k < 8; k++) c = c & 1 ? c >>> 1 ^ 0xEDB88320 : c >>> 1; } return ~c >>> 0; };
        // un fișier care e deja pe placă, neschimbat, nu se mai scrie
        steps.push(`import binascii\ntry:\n with open('${f}','rb') as _f:_k=binascii.crc32(_f.read())&0xffffffff==${crc(enc.encode(t))}\nexcept OSError:_k=False\n`);
        for (let i = 0; i < Math.max(1, t.length); i += 700) steps.push(`if not _k:\n with open('${f}','${i ? 'ab' : 'wb'}') as f:f.write(${q(t.slice(i, i + 700))})\n`); } const go = () => { const s = steps.shift(); if (s) this.paste(s, go); else this.paste(this.prog.code, null); }; go();
    },
    began() { this.started = true; if (this.bpf) this.bpsync(); if (this.onstart) this.onstart(); },
    done(e) { PS().prototype.done.call(this, e); }, keep() {}
  });
  Object.defineProperty(EspPy.prototype, 'time', { get() { return this.cpu.cycles / 16e6; } }); return EspPy;
})();
if (typeof module !== 'undefined') module.exports = EspPy;
