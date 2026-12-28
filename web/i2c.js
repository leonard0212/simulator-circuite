// Dispozitivele I2C văzute la nivel de registre: aceleași adrese și formate ca în foile de catalog.
// tx(s, p, octeți) scrie, rx(s, p, n) citește; p e piesa din circuit, starea stă în s.dev(p).
var I2CDev = (() => {
  const bcd = v => (v / 10 | 0) << 4 | v % 10, unb = v => (v >> 4) * 10 + (v & 15), i16 = v => { v = Math.max(-32768, Math.min(32767, Math.round(v))) & 65535; return [v >> 8, v & 255]; }, RAD = Math.PI / 180;
  // dispozitiv cu registre: primul octet scris alege registrul, apoi se scrie sau se citește în continuare
  const regs = (read, write, wide) => ({
    tx(s, p, b, d) { if (!b.length) return; d.rp = b[0]; for (let i = 1; i < b.length; i++) { (d.rg ||= {})[d.rp] = b[i]; if (write) write(s, p, d.rp, b[i], d); d.rp = d.rp + 1 & 255; } if (wide && b.length === 3) { d.rg[b[0] + 'w'] = b[1] << 8 | b[2]; d.rp = b[0]; } },
    rx(s, p, n, d) { const o = []; for (let i = 0; i < n; i++) { const v = read(s, p, d.rp ?? 0, d, i); o.push((v ?? (d.rg || {})[d.rp] ?? 0) & 255); if (!wide) d.rp = (d.rp ?? 0) + 1 & 255; } return o; }
  });
  // ---- Bosch BMP280 și BME280: constantele de calibrare din foaia de catalog; valoarea brută se găsește prin înjumătățire ----
  const T = [27504, 26435, -1000], P = [36477, -10685, 3024, 2855, 140, -7, 15500, -14600, 6000], H = [75, 362, 0, 313, 50, 30], le = v => [v & 255, v >> 8 & 255];
  const tf = a => { const x = (a / 16384 - T[0] / 1024) * T[1], y = (a / 131072 - T[0] / 8192) ** 2 * T[2]; return x + y; };
  const pf = (a, t) => { let x = t / 2 - 64000, y = x * x * P[5] / 32768; y += x * P[4] * 2; y = y / 4 + P[3] * 65536; x = (P[2] * x * x / 524288 + P[1] * x) / 524288; x = (1 + x / 32768) * P[0]; let q = 1048576 - a; q = (q - y / 4096) * 6250 / x; const u = P[8] * q * q / 2147483648, v = q * P[7] / 32768; return q + (u + v + P[6]) / 16; };
  const hf = (a, t) => { let h = t - 76800; h = (a - (H[3] * 64 + H[4] / 16384 * h)) * (H[1] / 65536 * (1 + H[5] / 67108864 * h * (1 + H[2] / 67108864 * h))); return h * (1 - H[0] * h / 524288); };
  const inv = (f, want, lo, hi) => { const up = f(hi) > f(lo); for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (f(m) < want === up) lo = m; else hi = m; } return Math.round((lo + hi) / 2); };
  const bosch = id => regs((s, p, r, d) => {
    if (r === 0xD0) return id; if (r === 0xF3) return 0; if (r >= 0x88 && r <= 0x9F) return [...T, ...P].flatMap(le)[r - 0x88]; if (r === 0xA1) return H[0]; if (r >= 0xE1 && r <= 0xE7) return [...le(H[1]), H[2], H[3] >> 4, (H[3] & 15) | (H[4] & 15) << 4, H[4] >> 4, H[5]][r - 0xE1];
    if (r < 0xF7 || r > 0xFE) return; const at = inv(tf, s.ctl(p, 't') * 5120, 0, 1048575), t = tf(at); if (r < 0xFA) { const a = inv(x => pf(x, t), s.ctl(p, 'p') * 100, 0, 1048575); return [a >> 12, a >> 4, (a & 15) << 4][r - 0xF7]; } if (r < 0xFD) return [at >> 12, at >> 4, (at & 15) << 4][r - 0xFA]; const h = inv(x => hf(x, t), s.ctl(p, 'h') ?? 0, 0, 65535); return [h >> 8, h][r - 0xFD];
  });
  const M = {
    bmp280: bosch(0x58), bme280: bosch(0x60),
    mpu: regs((s, p, r, d) => { if (r === 0x75) return 0x68; if (r === 0x3A) return 1; if (r < 0x3B || r > 0x48) return; const x = s.ctl(p, 'x') * RAD, y = s.ctl(p, 'y') * RAD, k = 16384 >> ((d.rg || {})[0x1C] >> 3 & 3); return [...i16(-Math.sin(y) * k), ...i16(Math.sin(x) * k), ...i16(Math.cos(x) * Math.cos(y) * k), ...i16((24 - 36.53) * 340), 0, 0, 0, 0, 0, 0][r - 0x3B]; }),
    rtc: regs((s, p, r) => { if (r > 6) return r === 0x11 ? 24 : r === 0x0F ? 0 : undefined; const t = new Date((s.clock + s.time) * 1000); return [bcd(t.getUTCSeconds()), bcd(t.getUTCMinutes()), bcd(t.getUTCHours()), t.getUTCDay() || 7, bcd(t.getUTCDate()), bcd(t.getUTCMonth() + 1), bcd(t.getUTCFullYear() % 100)][r]; },
      (s, p, r, v, d) => { if (r > 6) return; const t = new Date(Math.floor(s.clock + s.time) * 1000), n = unb(v & (r === 5 ? 31 : 127)); [() => t.setUTCSeconds(n), () => t.setUTCMinutes(n), () => t.setUTCHours(unb(v & 63)), () => {}, () => t.setUTCDate(n), () => t.setUTCMonth(n - 1), () => t.setUTCFullYear(2000 + unb(v))][r](); s.clock = t / 1000 - s.time; }),
    bh1750: { tx(s, p, b, d) { if (b.length) d.op = b[0]; }, rx(s, p) { return i16(Math.min(27000, s.ctl(p, 'x')) * 1.2); } },
    ina219: regs((s, p, r, d, i) => { const I = s.now ? s.now.cur[p.id + '.i'] || 0 : 0, V = s.now ? s.now.volt(s.net(p, 'VIN-')) : 0, cal = (d.rg || {})['5w'] || 0; const w = [0x399F, I * .1 / 1e-5, (Math.round(V / .004) << 3) | 2, V * I * 1000 / 2, I * 1000 * 10 * (cal ? 1 : 0), cal][r] ?? 0; return i16(w)[i & 1]; }, null, true),
    tcs: { tx(s, p, b, d) { if (b.length) { d.rp = b[0] & 31; if (b.length > 1) (d.rg ||= {})[d.rp] = b[1]; } }, rx(s, p, n, d) { const c = ['r', 'g', 'b'].map(k => Math.round(s.ctl(p, k) * 4)), w = [c[0] + c[1] + c[2], ...c].flatMap(le); return Array.from({ length: n }, (_, i) => { const r = d.rp + i; return r === 0x12 ? 0x44 : r === 0x13 ? 0x11 : r >= 0x14 && r < 0x1C ? w[r - 0x14] : (d.rg || {})[r] ?? 0; }); } },
    mag: regs((s, p, r) => { if (r === 6) return 1; if (r > 5) return; const a = s.ctl(p, 'a') * RAD, v = [Math.cos(a) * 3000, Math.sin(a) * 3000, -1200].flatMap(x => i16(x).reverse()); return v[r]; }),
    // SSD1306: comenzi și date, adresare orizontală sau pe pagini
    oled: { tx(s, p, b, d) {
      const o = d.ox ||= { g: new Uint8Array(1024), c: 0, p: 0, c0: 0, c1: 127, p0: 0, p1: 7, m: 2, need: 0, cmd: 0, a: [] }, N = { 0x20: 1, 0x21: 2, 0x22: 2, 0x81: 1, 0xA8: 1, 0xD3: 1, 0xD5: 1, 0xD9: 1, 0xDA: 1, 0xDB: 1, 0x8D: 1, 0x26: 6, 0x27: 6 }; if (!b.length) return; const data = b[0] & 0x40;
      for (const v of b.slice(1)) {
        if (data) { o.g[o.p * 128 + o.c] = v; if (++o.c > o.c1) { o.c = o.m === 2 ? 0 : o.c0; if (o.m === 0 && ++o.p > o.p1) o.p = o.p0; } d.b = o.g; continue; }
        if (o.need) { o.a.push(v); if (--o.need) continue; if (o.cmd === 0x20) o.m = v & 3; else if (o.cmd === 0x21) { [o.c0, o.c1] = o.a; o.c = o.c0; } else if (o.cmd === 0x22) { [o.p0, o.p1] = o.a; o.p = o.p0; } continue; }
        o.cmd = v; o.a = []; o.need = N[v] || 0; if (v === 0xAF) d.on = true; else if (v === 0xAE) d.on = false; else if (v === 0xA6) d.inv = false; else if (v === 0xA7) d.inv = true; else if (v >= 0xB0 && v < 0xB8) o.p = v & 7; else if (v < 16) o.c = o.c & 0x70 | v; else if (v < 0x18) o.c = o.c & 15 | (v & 7) << 4;
      } d.ver = (d.ver || 0) + 1; if (d.on === undefined) d.on = true;
    }, rx: () => [0] },
    // ecran LCD prin PCF8574: P0 = RS, P2 = E, P3 = lumină, P4..P7 = date pe 4 biți
    lcd: { tx(s, p, b, d) {
      const h = d.hd ||= { e: 0, four: false, hi: null, cg: -1 }; if (!d.t) Object.assign(d, { t: [' ', ' ', ' ', ' '].map(c => c.repeat(40)), x: 0, y: 0, sh: 0, bl: false, on: true, cg: [], init: true });
      const put = (rs, v) => { if (rs) { if (h.cg >= 0) { (d.cg[h.cg >> 3] ||= [])[h.cg & 7] = v; h.cg = h.cg + 1 & 63; return; } const l = d.t[d.y & 3]; d.t[d.y & 3] = l.slice(0, d.x) + String.fromCharCode(v) + l.slice(d.x + 1, 40); d.x = Math.min(39, d.x + 1); return; }
        if (v & 128) { const a = v & 127; h.cg = -1; d.y = (a & 64 ? 1 : 0) + ((a & 63) >= 20 ? 2 : 0); d.x = (a & 63) % 20; } else if (v & 64) h.cg = v & 63; else if (v & 32) h.four = !(v & 16); else if (v & 8) { d.on = !!(v & 4); d.cur = !!(v & 3); } else if (v === 1) { d.t = d.t.map(() => ' '.repeat(40)); d.x = d.y = d.sh = 0; h.cg = -1; } else if ((v & 254) === 2) { d.x = d.y = d.sh = 0; } };
      for (const v of b) { d.bl = !!(v & 8); const e = v & 4; if (h.e && !e) { const n = h.last >> 4, rs = h.last & 1; if (!h.four) put(rs, n << 4); else if (h.hi === null) h.hi = n; else { put(rs, h.hi << 4 | n); h.hi = null; } } h.e = e; h.last = v; } d.ver = (d.ver || 0) + 1;
    }, rx: () => [255] },
    // AXP2101 de pe placa LILYGO: alimentările pornite din registre chiar alimentează modemul, camera și cardul
    axp: regs((s, p, r, d) => { const e = s.env, mv = Math.round(3300 + e.bat * 8.5); if (r === 3) return 0x4A; if (r === 0) return 0x28; if (r === 1) return e.bat < 100 ? 0x21 : 0x04; if (r === 0x34) return mv >> 8 & 0x1F; if (r === 0x35) return mv; if (r === 0x38) return 5000 >> 8; if (r === 0x39) return 5000 & 255; if (r === 0x3A) return 5000 >> 8; if (r === 0x3B) return 5000 & 255; if (r === 0xA4) return e.bat; if (r === 0x3C || r === 0x3D) { const x = Math.round(7274 - ((e.temp ?? 24) - 22) * 20); return r === 0x3C ? x >> 8 & 63 : x & 255; } if (r >= 0x48 && r <= 0x4A) return 0; }, (s, p, r, v, d) => { if (r === 0x80 || r === 0x90 || r === 0x86) s.power(); })
  };
  // VL53L0X: cât cere biblioteca Pololu; o măsurătoare nouă la 33 ms
  M.vl53 = regs((s, p, r, d) => { const v = Math.round(s.ctl(p, 'd')), w = (d.rg || {})[r]; if (r === 0xC0) return 0xEE; if (r === 0xC1) return 0xAA; if (r === 0xC2) return 0x10; if (r === 0x83) return 1; if (r === 0x92) return 0x0C; if (r === 0x00) return (w || 0) & ~1; if (r === 0x13) return s.time - (d.clr ?? -1) > .03 ? 7 : 0; if (r === 0x1E) return v >> 8; if (r === 0x1F) return v; if (r === 0xF8 || r === 0xF9) return r === 0xF8 ? 6 : 0; }, (s, p, r, v, d) => { if (r === 0x0B && v & 1) d.clr = s.time; });
  // APDS9960: un gest înseamnă două seturi de citiri, întâi pe o latură, apoi pe cealaltă
  M.apds = regs((s, p, r, d, i) => { if (r === 0x92) return 0xAB; if (r === 0x9C) return 20; if (d.g && !d.gq) { const a = { 1: [90, 30, 60, 60], 2: [30, 90, 60, 60], 3: [60, 60, 90, 30], 4: [60, 60, 30, 90] }[d.g]; d.gq = [...a, a[1], a[0], a[3], a[2]]; d.gi = -1; d.g = 0; } if (r === 0xAF) { if (d.gq && d.gi > 0 && !i) d.gq = null; return d.gq ? 1 : 0; } if (r === 0xAE && !i) { if (d.gq) d.gi++; return d.gq && d.gi < 2 ? 4 : 0; } if (r >= 0xFC) return d.gq ? d.gq[d.gi * 4 + r - 0xFC] : 0; });
  M.lcd20 = M.lcd;
  const at = (s, addr, sda, scl) => s.st.parts.find(q => { const d = Circuit.DEF[q.type]; return (d.i2c === addr || (q.type === 'rtc' && addr === 0x68)) && s.pw[q.id] && s.same(q, 'SDA', sda) && s.same(q, 'SCL', scl); });
  return { M, at };
})();
if (typeof module !== 'undefined') module.exports = I2CDev;
