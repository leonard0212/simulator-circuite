// Circuitul unic pe care îl afișează ambele vederi. Unitatea = 0,1 inch (2,54 mm), y în jos, z în sus.
var Circuit = (() => {
  const UX = 3, BY = 24, BBZ = 3.35, HZ = 4.35;
  const pins = [], byId = {}, byXY = {};
  const pin = (id, x, y, z, net, label) => { const p = { id, x, y, z, net, label }; pins.push(p); byId[id] = p; if (z === BBZ) byXY[x + ',' + y] = p; };
  const U = (n, x, y, net, label) => pin('uno.' + n, UX + x, 21 - y, HZ, 'uno.' + (net || n), label || n);
  ['SCL', 'SDA', 'AREF', 'GND3', 'D13', 'D12', 'D11', 'D10', 'D9', 'D8'].forEach((n, i) => U(n, 7.4 + i, 20, { GND3: 'GND', SCL: 'A5', SDA: 'A4' }[n], n === 'GND3' ? 'GND' : n));
  for (let i = 0; i < 8; i++) U('D' + (7 - i), 18 + i, 20);
  ['IOREF', 'RESET', '3V3', '5V', 'GND1', 'GND2', 'VIN'].forEach((n, i) => U(n, 12 + i, 1, { GND1: 'GND', GND2: 'GND', IOREF: '5V' }[n], n.replace(/GND./, 'GND')));
  for (let i = 0; i < 6; i++) U('A' + i, 20 + i, 1);
  // ---- plăcile: se schimbă doar pinii din dreptunghiul de sus; numele intern al plăcii rămâne „uno.” ----
  const unoPins = pins.slice(); let vdd = 5, board = 'uno';
  const espPins = (() => { const l = [], P = (n, x, y, net, label) => l.push({ id: 'uno.' + n, x: UX + x, y: 21 - y, z: HZ, net: 'uno.' + (net || n), label: label || n });
    ['5V', 'GND1', 'G13', 'G12', 'G14', 'G27', 'G26', 'G25', 'G33', 'G32', 'G35', 'G34', 'G39', 'G36', 'EN'].forEach((n, i) => P(n, 6 + i, 18, n === 'GND1' ? 'GND' : n, { '5V': 'VIN', GND1: 'GND', G39: 'VN', G36: 'VP' }[n] || n.replace('G', 'D')));
    ['3V3', 'GND2', 'G15', 'G2', 'G4', 'G16', 'G17', 'G5', 'G18', 'G19', 'G21', 'G3', 'G1', 'G22', 'G23'].forEach((n, i) => P(n, 6 + i, 3, n === 'GND2' ? 'GND' : n, { GND2: 'GND', G16: 'RX2', G17: 'TX2', G3: 'RX0', G1: 'TX0' }[n] || n.replace('G', 'D'))); return l; })();
  // rânduri de pini de la stânga la dreapta; [nume, etichetă, net]
  const rows = (x0, ya, yb, top, bot) => [[top, ya], [bot, yb]].flatMap(([l, y]) => l.map((q, i) => { const [n, label, net] = Array.isArray(q) ? q : [q, q.replace(/^G/, '')]; return { id: 'uno.' + n, x: x0 + i, y, z: HZ, net: 'uno.' + (net || n), label }; }));
  const s3Pins = rows(UX + 3, 3, 18, [['GND1', 'GND', 'GND'], ['5V', '5V'], 'G14', 'G13', 'G12', 'G11', 'G10', 'G9', 'G46', 'G3', 'G8', 'G18', 'G17', 'G16', 'G15', 'G7', 'G6', 'G5', 'G4', ['EN', 'RST'], ['3V3b', '3V3', '3V3'], ['3V3', '3V3']],
    [['GND3', 'GND', 'GND'], ['GND4', 'GND', 'GND'], 'G19', 'G20', 'G21', 'G47', 'G48', 'G45', 'G0', 'G35', 'G36', 'G37', 'G38', 'G39', 'G40', 'G41', 'G42', 'G2', 'G1', ['G44', 'RX'], ['G43', 'TX'], ['GND2', 'GND', 'GND']]);
  // LILYGO T-SIM7080G-S3: ordinea din schema oficială (P1 și P2) și din desenul plăcii
  const lilyPins = rows(21, 5, 15, [['DC5', 'DC5'], ['GND1', 'GND', 'GND'], 'G14', 'G13', 'G12', 'G11', 'G10', 'G9', 'G46', 'G3', 'G8', 'G18', 'G17', 'G16', ['GND3', 'GND', 'GND'], ['3V3b', 'DC1', '3V3']],
    [['5V', 'VSYS'], ['GND2', 'GND', 'GND'], 'G21', 'G47', 'G48', 'G45', 'G0', 'G35', 'G36', 'G37', ['G44', 'RXD'], ['G43', 'TXD'], 'G2', 'G1', ['3V3c', 'DC1', '3V3'], ['3V3', 'DC1']]);
  // Raspberry Pi Pico cu USB-ul în stânga: sus pinii 40-21, jos pinii 1-20
  const picoPins = rows(UX + 3, 3, 18, [['5V', 'VBUS'], ['VSYS', 'VSYS'], ['GND1', 'GND', 'GND'], ['EN3', 'EN'], ['3V3', '3V3'], ['VREF', 'VREF', '3V3'], 'G28', ['GND4', 'GND', 'GND'], 'G27', 'G26', ['RUN', 'RUN'], 'G22', ['GND5', 'GND', 'GND'], 'G21', 'G20', 'G19', 'G18', ['GND6', 'GND', 'GND'], 'G17', 'G16'],
    ['G0', 'G1', ['GND2', 'GND', 'GND'], 'G2', 'G3', 'G4', 'G5', ['GND3', 'GND', 'GND'], 'G6', 'G7', 'G8', 'G9', ['GND7', 'GND', 'GND'], 'G10', 'G11', 'G12', 'G13', ['GND8', 'GND', 'GND'], 'G14', 'G15']);
  // „Blue Pill” cu USB-ul în stânga
  const PN = (p, l) => l.map(i => ['P' + p + i, p + i]), pillPins = rows(UX + 3, 3, 18, [['GND1', 'GND', 'GND'], ['GND2', 'GND', 'GND'], ['3V3', '3V3'], ['NRST', 'R'], ...PN('B', [11, 10, 1, 0]), ...PN('A', [7, 6, 5, 4, 3, 2, 1, 0]), ...PN('C', [15, 14, 13]), ['VBAT', 'VB']], [...PN('B', [12, 13, 14, 15]), ...PN('A', [8, 9, 10, 11, 12, 15]), ...PN('B', [3, 4, 5, 6, 7, 8, 9]), ['5V', '5V'], ['GND4', 'GND', 'GND'], ['3V3b', '3V3', '3V3']]);
  // ESP32-CAM (AI-Thinker): opt pini pe fiecare latură, ca pe placa reală; restul sunt ocupați de cameră și de memorie
  const camPins = rows(UX + 9, 3, 18, [['3V3', '3V3'], 'G16', 'G0', ['GND1', 'GND', 'GND'], ['3V3b', 'VCC', '3V3'], ['G3', 'U0R'], ['G1', 'U0T'], ['GND3', 'GND', 'GND']], [['5V', '5V'], ['GND2', 'GND', 'GND'], 'G12', 'G13', 'G15', 'G14', 'G2', 'G4']);
  const BOARDS = { bluepill: { n: 'STM32 Blue Pill', v: 3.3, stm: true, pins: pillPins, i2c: ['PB7', 'PB6'], spi: ['PA5', 'PA6', 'PA7'], adc: ['PA0', 'PA1', 'PA2', 'PA3', 'PA4', 'PA5', 'PA6', 'PA7', 'PB0', 'PB1'], l: '' }, pico: { n: 'Raspberry Pi Pico', v: 3.3, py: true, pins: picoPins, i2c: [4, 5], spi: [18, 16, 19], adc: [26, 27, 28], l: 'GP' }, uno: { n: 'Arduino Uno', v: 5, pins: unoPins }, esp32: { n: 'ESP32 DevKit', v: 3.3, pins: espPins, i2c: [21, 22], spi: [18, 19, 23], adc: [32, 33, 34, 35, 36, 39, 0, 2, 4, 12, 13, 14, 15, 25, 26, 27], l: 'D' }, esp32s3: { n: 'ESP32-S3 DevKitC', v: 3.3, pins: s3Pins, i2c: [8, 9], spi: [12, 13, 11], adc: [...Array(20)].map((_, i) => i + 1), l: 'IO' }, lilygo: { n: 'LILYGO T-SIM7080G-S3', v: 3.3, pins: lilyPins, i2c: [8, 9], spi: [12, 13, 11], adc: [...Array(20)].map((_, i) => i + 1), l: 'IO', box: [-5, 38.5] } };
  BOARDS.esp32cam = { n: 'ESP32-CAM', v: 3.3, pins: camPins, i2c: [14, 15], spi: [14, 2, 15], adc: [4, 2, 14, 15, 13, 12, 0], l: 'IO' };
  BOARDS.esp32py = { ...BOARDS.esp32, n: 'ESP32 cu MicroPython', py: true };
  function use(b) { b = BOARDS[b] ? b : 'uno'; if (b === board) return; for (let i = pins.length; i--;) if (pins[i].id.startsWith('uno.')) { delete byId[pins[i].id]; pins.splice(i, 1); } BOARDS[b].pins.forEach(p => { pins.push(p); byId[p.id] = p; }); board = b; vdd = BOARDS[b].v; }
  const ROWS = { j: 5, i: 6, h: 7, g: 8, f: 9, e: 12, d: 13, c: 14, b: 15, a: 16 };
  for (let c = 1; c <= 30; c++) {
    for (const r in ROWS) pin('bb.' + r + c, c + 1, BY + ROWS[r], BBZ, 'bb.' + c + (ROWS[r] < 10 ? 't' : 'b'), r + c);
    if (c % 6) for (const [k, y, l] of [['T+', 1, '+ sus'], ['T-', 2, '− sus'], ['B+', 19, '+ jos'], ['B-', 20, '− jos']]) pin('bb.' + k + c, c + 1, BY + y, BBZ, 'bb.' + k, 'șina ' + l);
  }
  const PT = typeof Parts !== 'undefined' ? Parts : require('./parts.js'), DEF = PT.D;
  const isMod = p => !!DEF[p.type].pins, modPins = p => DEF[p.type].pins.map(([n, x, y]) => { const id = 'm' + p.id + '.' + n; return { id, x: p.x + x, y: p.y + y, z: DEF[p.type].z, net: id, label: n, mod: p.id }; });
  const allPins = st => [...pins, ...st.parts.filter(isMod).flatMap(modPins)];
  const find = (st, id) => byId[id] || modPins(st.parts.find(p => 'm' + p.id === id.split('.')[0])).find(q => q.id === id);
  const LED = { red: { hex: '#f0342b', vf: 1.9, ro: 'roșu' }, yellow: { hex: '#ffc21a', vf: 2.05, ro: 'galben' }, green: { hex: '#2fcf5b', vf: 2.2, ro: 'verde' }, blue: { hex: '#2f7bff', vf: 3.0, ro: 'albastru' }, white: { hex: '#f2f6ff', vf: 2.95, ro: 'alb' } };
  const OHMS = [15, 47, 100, 220, 330, 470, 1000, 2200, 4700, 10000, 47000, 100000, 1000000];
  const rot = ([x, y], r) => [[x, y], [-y, x], [-x, -y], [y, -x]][r & 3];
  const legs = p => isMod(p) ? [] : DEF[p.type].legs.map(l => { const [a, b] = rot(l, p.rot); return byXY[(p.x + a) + ',' + (p.y + b)]; });

  const used = (st, exceptPart, exceptWire) => {
    const s = new Set();
    st.parts.forEach(p => p.id !== exceptPart && legs(p).forEach(l => l && s.add(l.id)));
    st.wires.forEach(w => w.id !== exceptWire && (s.add(w.a), s.add(w.b)));
    return s;
  };
  const free = (st, p) => { const d = DEF[p.type], hit = (x, y, w, h) => p.x < x + w && p.x + d.w > x && p.y < y + h && p.y + d.h > y; const B = BOARDS[board].box; return !hit(0, 0, 33, 45) && !(B && hit(B[0], 0, B[1] - B[0], 17)) && Math.abs(p.x) < 70 && Math.abs(p.y) < 90 && !st.parts.some(o => o.id !== p.id && isMod(o) && hit(o.x, o.y, DEF[o.type].w, DEF[o.type].h)); };
  const bounds = st => { const B = BOARDS[board].box || [0, 33], b = [Math.min(0, B[0]), 0, Math.max(33, B[1]), 45]; st.parts.filter(isMod).forEach(p => { b[0] = Math.min(b[0], p.x); b[1] = Math.min(b[1], p.y); b[2] = Math.max(b[2], p.x + DEF[p.type].w); b[3] = Math.max(b[3], p.y + DEF[p.type].h); }); return b; };
  const fits = (st, p) => { if (isMod(p)) return free(st, p); const l = legs(p), u = used(st, p.id); return l.every(x => x && !u.has(x.id)); };

  // aceeași curbă pentru fir în 2D și în 3D
  function wirePts(a, b, id = 0, n = 26, r = null) {
    if (r && r.k === Route.key(a, b)) return Route.pts(a, b, r); if (typeof n !== 'number') n = 26;
    const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || .01, bow = (id % 2 ? 1 : -1) * Math.min(2.2, len * .1) * (1 + (id % 3) * .25), h = 2.2 + len * .28;
    const cx = -dy / len * bow, cy = dx / len * bow, za = a.z + 1.1, zb = b.z + (b.free ? .2 : 1.1), out = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, u = 1 - t, k0 = u * u * u, k1 = 3 * u * u * t, k2 = 3 * u * t * t, k3 = t * t * t;
      out.push({ x: k0 * a.x + k1 * (a.x + dx * .12 + cx) + k2 * (b.x - dx * .12 + cx) + k3 * b.x, y: k0 * a.y + k1 * (a.y + dy * .12 + cy) + k2 * (b.y - dy * .12 + cy) + k3 * b.y, z: k0 * za + k1 * (za + h) + k2 * (zb + h) + k3 * zb });
    }
    return out;
  }

  const net = (p, n) => { const d = DEF[p.type]; if (d.pins) return 'm' + p.id + '.' + n; const i = d.names.indexOf(n); return i < 0 ? 'x' + p.id + '.' + n : legs(p)[i].net; };
  // defectele ascunse într-un circuit de exersat: fir întrerupt, pin ars, piesă arsă sau cu altă valoare, senzor decalibrat
  let fS = '', fL = []; const flt = st => { if (!st.flt) return []; if (st.flt !== fS) { fS = st.flt; try { fL = JSON.parse(decodeURIComponent(atob(st.flt))); } catch (e) { fL = []; } } return fL.filter(x => x.k === 'wire' ? st.wires.some(w => w.id === x.id) : x.k === 'pin' ? st.wires.some(w => w.a === x.n || w.b === x.n) : st.parts.some(p => p.id === x.id)); };
  const fltOf = (st, id) => st.flt ? flt(st).find(x => x.k === 'part' && x.id === id) : undefined, setFlt = (st, l) => { if (l.length) st.flt = btoa(encodeURIComponent(JSON.stringify(l))); else delete st.flt; };
  // ce citește un senzor: valoarea reglată, sau una greșită dacă e decalibrat
  const sense = (st, p, k) => { const v = p.c[k], x = fltOf(st, p.id); if (!x || x.m !== 'gain' || typeof v !== 'number') return v; const c = (DEF[p.type].ctl || []).find(q => q.k === k); return c && c.max !== undefined && !c.p && !c.t ? Math.max(c.min, Math.min(c.max, v + (c.max - c.min) * .18)) : v; };
  function nets(st) {
    const par = {}, f = x => { while (par[x] !== undefined && par[x] !== x) x = par[x]; return x; };
    const join = (a, b) => { a = f(a); b = f(b); if (a !== b) par[a] = b; };
    const F = flt(st), cut = new Set(F.filter(x => x.k === 'wire').map(x => x.id)), bad = new Set(F.filter(x => x.k === 'pin').map(x => x.n));
    st.wires.forEach(w => { if (!cut.has(w.id) && !bad.has(w.a) && !bad.has(w.b)) join(find(st, w.a).net, find(st, w.b).net); });
    st.parts.forEach(p => { const j = DEF[p.type].join, x = F.length && fltOf(st, p.id); if (x && x.m === 'open') return; if (j) j(x && x.m === 'stuck' ? { ...p, on: true, c: { ...p.c, on: 1 } } : p).forEach(([a, b]) => join(net(p, a), net(p, b))); });
    return f;
  }
  // alimentare: plusul la 5V, 3.3V sau baterie, minusul la GND sau la minusul bateriei
  function powered(st, p, f = nets(st)) {
    const w = DEF[p.type].pw; if (!w) return true; if (st.flt) { const x = fltOf(st, p.id); if (x && x.m === 'dead') return false; } const pos = ['uno.5V', 'uno.3V3', 'uno.VIN', ...(f.dc5 === 0 ? [] : ['uno.DC5'])], neg = ['uno.GND']; st.parts.forEach(q => { if (DEF[q.type].supply) { pos.push(net(q, '+')); neg.push(net(q, '-')); } });
    const a = f(net(p, w[0])), b = f(net(p, w[1])); return a !== b && pos.some(x => f(x) === a) && neg.some(x => f(x) === b);
  }

  // Calcul electric (analiză nodală cu Newton pentru LED-uri, diode și tranzistoare).
  // io: { D0..D13, A0..A5: 0 low, 1 high, 2 intrare, 3 pull-up }; burnt: LED-uri arse; outs: ieșirile modulelor; pw: ce e alimentat
  // dyn: tensiunea condensatoarelor și curentul bobinelor; h: pasul de timp (0 = o clipă, dc = regim permanent); t: timpul pentru generatoare
  function solve(st, io, burnt, outs = {}, pw = null, fn = null, dyn = null, h = 0, t = 0) { return system(st, io, burnt, outs, pw, fn).step(dyn, h, t); }
  const wave = { 0: x => Math.sin(2 * Math.PI * x), 1: x => (x - Math.floor(x)) < .5 ? 1 : -1, 2: x => { x -= Math.floor(x); return x < .25 ? 4 * x : x < .75 ? 2 - 4 * x : 4 * x - 4; } };
  const genV = (p, t) => p.c.o + p.c.a * wave[p.c.w | 0](p.c.f * t);
  function system(st, io, burnt, outs = {}, pw = null, fn = null) {
    const f = fn || nets(st), idx = new Map(), N = n => { n = f(n); if (!idx.has(n)) idx.set(n, idx.size); return idx.get(n); };
    const src = [], bat = [], R = [], D = [], Q = [], M = [], CP = [], IN = [], OA = [], GS = [], wired = new Set(), add = (n, v, r, name) => src.push({ n: N(n), v, r, name, i: 0 });
    st.wires.forEach(w => wired.add(f(find(st, w.a).net)));
    if (st.board !== 'none') { add('uno.GND', 0, .05, 'GND'); add('uno.5V', 5, .05, '5V'); if (wired.has(f('uno.3V3'))) add('uno.3V3', 3.3, .3, '3V3'); if (st.board === 'lilygo' && wired.has(f('uno.DC5'))) f.dc5 === 0 ? (N('uno.DC5'), R.push({ a: N('uno.DC5'), b: N('uno.GND'), g: 1e-4 })) : add('uno.DC5', f.dc5 || 3.3, .15, 'DC5'); } else N('uno.GND');
    for (const k in io) { if (!wired.has(f('uno.' + k))) continue; if (io[k] < 2) add('uno.' + k, io[k] * vdd, 25, k); else if (io[k] === 3) add('uno.' + k, vdd, 35000, k); else if (io[k] === 4) add('uno.' + k, 0, 45000, k); else N('uno.' + k); }
    const vd = vf => .02 * Math.exp(-vf / .05), ok = p => pw ? pw[p.id] : powered(st, p, f), combs = [];
    for (let p of st.parts) { const x = st.flt && fltOf(st, p.id); if (x && x.m === 'open') continue; if (x && x.m === 'value') p = { ...p, ohm: x.v }; const gain = x && x.m === 'gain' ? .72 : 1;
      const d = DEF[p.type], n = q => N(net(p, q)), key = k => k === undefined ? undefined : p.id + '.' + k, X = k => N('x' + p.id + '.' + k);
      if (p.type === 'led') { D.push({ k: p.id, p, a: n('+'), b: n('−'), is: vd(LED[p.color].vf), v: 0, off: burnt.has(p.id) }); continue; }
      const E = {
        R: (a, b, ohm, k) => R.push({ k: k === 'abs' ? p.id : key(k), abs: k === 'abs', a: n(a), b: n(b), g: 1 / ohm }),
        D: (a, b, vf, k, rs) => { let A = n(a); if (rs) { const x = X(k); R.push({ a: A, b: x, g: 1 / rs }); A = x; } D.push({ k: key(k), p, a: A, b: n(b), is: vd(vf), v: 0, off: burnt.has(key(k)) }); },
        src: (a, v, r = 100) => add(net(p, a), v, r, null), bat: (a, b, v, r) => bat.push({ a: n(a), b: n(b), v, r, k: p.id, p }),
        cap: (a, b, C) => CP.push({ id: p.id, a: n(a), b: n(b), C }), npn: (c, b, e) => Q.push({ c: n(c), b: n(b), e: n(e), be: 0, bc: 0, s: 1 }), pnp: (c, b, e) => Q.push({ c: n(c), b: n(b), e: n(e), be: 0, bc: 0, s: -1 }), nmos: (a, g, s) => M.push({ d: n(a), g: n(g), s: n(s), on: false }),
        ind: (a, b, L, r) => { const x = X('l'); R.push({ k: key('i'), a: n(a), b: x, g: 1 / r }); IN.push({ id: p.id, a: x, b: n(b), L }); },
        gen: (a, b, r) => GS.push({ p, a: n(a), b: n(b), r, v: 0 }), zen: (a, k, vz) => { D.push({ p, k: key('f'), a: n(a), b: n(k), is: vd(.7), v: 0 }); const x = X('z'), y = X('y'); D.push({ p, k: key('z'), a: n(k), b: x, is: vd(.1), v: 0 }); bat.push({ a: x, b: y, v: vz - .1, r: 2 }); R.push({ a: y, b: n(a), g: 1 }); },
        opa: (o, p1, n1, vp, vn, id) => OA.push({ o: n(o), p: n(p1), n: n(n1), vp: n(vp), vn: n(vn), v: 0, id: p.id + id })
      };
      if (outs[p.id] && ok(p)) { const k3 = d.pw && !d.abs && [f('uno.3V3'), f('uno.DC5')].includes(f(net(p, d.pw[0]))) ? .66 : 1; for (const q in outs[p.id]) if (outs[p.id][q] !== null) add(net(p, q), outs[p.id][q] * k3 * gain, 100, null); }
      if (d.comb && ok(p)) combs.push({ p, d, E, pins: (d.need || []).concat((d.pins || []).map(x => x[0])).map(q => (n(q), q)) }); else if (d.el) d.el(E, p, null);
      if (d.need || d.seq) (d.pins ? d.pins.map(x => x[0]) : d.names).forEach(n);
    }
    const n = () => idx.size, VT = .05, IS = 1e-8, BF = 150, BR = 2, AO = 1e5; let V = new Float64Array(n()), cs = {};
    const lim = (v, o, is) => { const vc = VT * Math.log(VT / (1.414 * is)); return v > vc && Math.abs(v - o) > 2 * VT ? o > 0 ? (1 + (v - o) / VT > 0 ? o + VT * Math.log(1 + (v - o) / VT) : vc) : vc : v; };
    // amplificator operațional: câștig mare, ieșirea limitată de alimentare (ca LM358: până la 0 V jos, cu 1,5 V sub plus)
    const sat = (o, x) => { const lo = V[o.vn] + .02, hi = Math.max(lo + .01, V[o.vp] - 1.5), c = (lo + hi) / 2, w = (hi - lo) / 2, y = Math.tanh(AO * x / w); return { v: c + w * y, k: Math.max(AO * (1 - y * y), 1e-3), on: V[o.vp] - V[o.vn] > 2.5 }; };
    // matricea liniarizată în jurul soluției curente; aceeași formă o folosesc rezolvarea în timp și cea în frecvență
    const stamp = (g2, vc, nl) => {
      src.forEach(s => g2(s.n, -1, 1 / s.r)); bat.forEach(b => g2(b.a, b.b, 1 / b.r)); R.forEach(r => g2(r.a, r.b, r.g)); GS.forEach(g => g2(g.a, g.b, 1 / g.r)); M.forEach(q => { if (q.on) g2(q.d, q.s, 20); });
      D.forEach(d => { if (!d.off) g2(d.a, d.b, d.is * Math.exp(Math.min(d.v, 4.5) / VT) / VT + 1e-12); });
      Q.forEach(q => { const gf = IS * Math.exp(Math.min(q.be, 1.2) / VT) / VT + 1e-12, gr = IS * Math.exp(Math.min(q.bc, 1.2) / VT) / VT + 1e-12; g2(q.b, q.e, gf / BF); g2(q.b, q.c, gr / BR); vc(q.c, q.b, gf - gr); vc(q.c, q.e, -gf); vc(q.c, q.c, gr); vc(q.e, q.b, -(gf - gr)); vc(q.e, q.e, gf); vc(q.e, q.c, -gr); });
    };
    const lu = (G, m) => { for (let c = 0; c < m; c++) { let b = c; for (let r = c + 1; r < m; r++) if (Math.abs(G[r][c]) > Math.abs(G[b][c])) b = r; if (b !== c) [G[c], G[b]] = [G[b], G[c]]; const pc = G[c]; for (let r = c + 1; r < m; r++) { const k = G[r][c] / pc[c]; if (k) for (let j = c; j <= m; j++) G[r][j] -= k * pc[j]; } } const X = new Float64Array(m); for (let r = m; r--;) { let s = G[r][m]; for (let j = r + 1; j < m; j++) s -= G[r][j] * X[j]; X[r] = s / G[r][r]; } return X; };
    const run = (dyn, h, t, dc) => {
      const m = n(); GS.forEach(g => { g.v = genV(g.p, t); }); if (V.length !== m) { const o = V; V = new Float64Array(m); V.set(o.subarray(0, m)); } let conv = false;
      for (let it = 0; it < 200; it++) {
        const G = Array.from({ length: m }, () => new Float64Array(m + 1)); for (let i = 0; i < m; i++) G[i][i] = 1e-9;
        const g2 = (a, b, g) => { G[a][a] += g; if (b < 0) return; G[b][b] += g; G[a][b] -= g; G[b][a] -= g; }, inj = (a, b, i) => { G[a][m] -= i; G[b][m] += i; }, vc = (a, b, g) => { G[a][b] += g; };
        stamp(g2, vc); src.forEach(s => { G[s.n][m] += s.v / s.r; }); bat.forEach(b => inj(b.b, b.a, b.v / b.r)); GS.forEach(g => inj(g.b, g.a, g.v / g.r));
        // condensator și bobină: pas implicit în timp (h > 0), valoare fixă pe moment (h = 0) sau regim permanent (dc)
        CP.forEach(c => { if (dc) return; const g = h > 0 ? c.C / h : 2, v = (dyn && dyn[c.id]) || 0; g2(c.a, c.b, g); inj(c.b, c.a, g * v); });
        IN.forEach(l => { const g = dc ? 1e3 : h > 0 ? h / l.L : 0; if (g) g2(l.a, l.b, g); if (!dc) inj(l.a, l.b, (dyn && dyn[l.id]) || 0); });
        D.forEach(d => { if (d.off) return; const e = Math.exp(Math.min(d.v, 4.5) / VT), g = d.is * e / VT + 1e-12; inj(d.a, d.b, d.is * (e - 1) - g * d.v); });
        Q.forEach(q => { const eb = Math.exp(Math.min(q.be, 1.2) / VT), ec = Math.exp(Math.min(q.bc, 1.2) / VT), gf = IS * eb / VT + 1e-12, gr = IS * ec / VT + 1e-12, If = IS * (eb - 1) - gf * q.be, Ir = IS * (ec - 1) - gr * q.bc, I = (a, b, i) => inj(a, b, i * q.s); I(q.b, q.e, If / BF); I(q.b, q.c, Ir / BR); I(q.c, q.e, If - Ir); });
        OA.forEach(o => { const s = sat(o, o.v); if (!s.on) { G[o.o][o.o] += 1e-6; return; } const go = .02; G[o.o][o.o] += go; G[o.o][o.p] -= go * s.k; G[o.o][o.n] += go * s.k; G[o.o][m] += go * (s.v - s.k * o.v); });
        const X = lu(G, m); let mv = 0;
        D.forEach(d => { if (d.off) return; const v = lim(X[d.a] - X[d.b], d.v, d.is); mv = Math.max(mv, Math.abs(v - d.v)); d.v = v; });
        Q.forEach(q => { const a = lim(q.s * (X[q.b] - X[q.e]), q.be, IS), b = lim(q.s * (X[q.b] - X[q.c]), q.bc, IS); mv = Math.max(mv, Math.abs(a - q.be), Math.abs(b - q.bc)); q.be = a; q.bc = b; });
        M.forEach(q => { const on = X[q.g] - X[q.s] > 2.2; if (on !== q.on && it < 60) { q.on = on; mv = 1; } });
        OA.forEach(o => { const w = Math.max(.5, (V[o.vp] - V[o.vn]) / 2) / AO * 3, d = X[o.p] - X[o.n], v = Math.abs(d - o.v) > w ? o.v + Math.sign(d - o.v) * Math.max(w, it < 25 ? Math.abs(o.v) * .6 : 0) : d, c = Math.max(-w * 3, Math.min(w * 3, v)); mv = Math.max(mv, Math.abs(c - o.v) / w * 1e-2); o.v = c; for (const q of [o.vp, o.vn]) mv = Math.max(mv, Math.abs(X[q] - V[q]) > 1e-3 ? 1 : 0); });
        V = X; if (mv < 1e-5) { conv = true; break; }
      } return conv;
    };
    const r0 = R.length, s0 = src.length;
    const step = (dyn = null, h = 0, t = 0, dc = false) => {
      let conv; for (let k = 0; k < 6; k++) { // module cu logică internă: releu, driver de motor
        R.length = r0; src.length = s0; combs.forEach(c => c.d.el && c.d.el(c.E, c.p, cs[c.p.id])); conv = run(dyn, h, t, dc); if (!combs.length) break;
        const nx = {}; combs.forEach(c => { nx[c.p.id] = c.d.comb(c.p, q => V[N(net(c.p, q))]); }); const same = JSON.stringify(nx) === JSON.stringify(cs); cs = nx; if (same) break;
      }
      src.forEach(s => s.i = (s.v - V[s.n]) / s.r); const X = V;
      const cur = {}, info = {}, nc = {}; let tot = 0; src.forEach(s => { if (s.name && s.name !== 'GND' && s.i > 0) tot += s.i; }); if (tot > 1e-6) cur['+'] = tot; CP.forEach(c => { nc[c.id] = X[c.a] - X[c.b]; }); IN.forEach(l => { nc[l.id] = dc ? (X[l.a] - X[l.b]) * 1e3 : ((dyn && dyn[l.id]) || 0) + (h > 0 ? h / l.L * (X[l.a] - X[l.b]) : 0); });
      D.forEach(d => { cur[d.k] = Math.max(0, d.off ? 0 : d.is * (Math.exp(Math.min(d.v, 4.5) / VT) - 1)); info[d.k] = { v: X[d.a] - X[d.b], same: d.a === d.b }; });
      R.forEach(r => { if (r.k !== undefined) { const i = (X[r.a] - X[r.b]) * r.g; cur[r.k] = r.abs ? Math.abs(i) : i; } });
      const level = k => { const q = f(k); if (idx.has(q)) return X[idx.get(q)]; const s = io[k.slice(4)]; return s === 1 || s === 3 ? vdd : 0; };
      return { cur, info, src: src.slice(), cs, caps: nc, leds: D.filter(d => d.p), volt: level, conv, short: src.some(s => s.r < 1 && Math.abs(s.i) > .8) };
    };
    // răspunsul în frecvență, pentru semnal mic în jurul punctului de funcționare; întoarce un nod ca pereche [real, imaginar]
    const ac = (hz, amp = null) => {
      const m = n(), w = 2 * Math.PI * hz, A = Array.from({ length: m }, () => new Float64Array(2 * (m + 1))), ad = (a, b, re, im = 0) => { A[a][2 * b] += re; A[a][2 * b + 1] += im; }, g2 = (a, b, g, im = 0) => { ad(a, a, g, im); if (b < 0) return; ad(b, b, g, im); ad(a, b, -g, -im); ad(b, a, -g, -im); };
      for (let i = 0; i < m; i++) ad(i, i, 1e-9); stamp(g2, (a, b, g) => ad(a, b, g)); CP.forEach(c => g2(c.a, c.b, 0, w * c.C)); IN.forEach(l => g2(l.a, l.b, 0, -1 / (w * l.L)));
      OA.forEach(o => { const s = sat(o, o.v), go = .02; if (!s.on) return ad(o.o, o.o, 1e-6); const fp = 1e6 / AO, d = 1 + (hz / fp) ** 2, re = s.k / d, im = -s.k * hz / fp / d; ad(o.o, o.o, go); ad(o.o, o.p, -go * re, -go * im); ad(o.o, o.n, go * re, go * im); });
      GS.forEach(g => { const x = (amp ? amp(g.p) : 1) / g.r; ad(g.a, m, x); ad(g.b, m, -x); });
      for (let c = 0; c < m; c++) { let b = c, bv = -1; for (let r = c; r < m; r++) { const v = A[r][2 * c] ** 2 + A[r][2 * c + 1] ** 2; if (v > bv) { bv = v; b = r; } } if (b !== c) [A[c], A[b]] = [A[b], A[c]]; const P = A[c], pr = P[2 * c], pi = P[2 * c + 1], pd = pr * pr + pi * pi || 1e-30; for (let r = c + 1; r < m; r++) { const L = A[r], x = L[2 * c], y = L[2 * c + 1]; if (!x && !y) continue; const kr = (x * pr + y * pi) / pd, ki = (y * pr - x * pi) / pd; for (let j = c; j <= m; j++) { const u = P[2 * j], v = P[2 * j + 1]; L[2 * j] -= kr * u - ki * v; L[2 * j + 1] -= kr * v + ki * u; } } }
      const X = Array(m); for (let r = m; r--;) { let x = A[r][2 * m], y = A[r][2 * m + 1]; for (let j = r + 1; j < m; j++) { const u = A[r][2 * j], v = A[r][2 * j + 1]; x -= u * X[j][0] - v * X[j][1]; y -= u * X[j][1] + v * X[j][0]; } const pr = A[r][2 * r], pi = A[r][2 * r + 1], pd = pr * pr + pi * pi || 1e-30; X[r] = [(x * pr + y * pi) / pd, (y * pr - x * pi) / pd]; }
      return k => { const q = f(k); return idx.has(q) ? X[idx.get(q)] : [0, 0]; };
    };
    return { step, ac, gens: GS.map(g => g.p), get size() { return n(); } };
  }

  // ---- exemple: circuit + program ----
  const K = '#24222b', RR = '#e0392b', COL = ['#f08a1d', '#2763d8', '#2f9e4c', '#f5cf25', '#8a43b8', '#ffffff', '#2bb3a3', '#e06aa8'], OO = COL[0], BL = COL[1], GN = COL[2];
  const mk = (parts, wires) => { const st = { next: 1, parts: [], wires: [] }; parts.forEach(p => st.parts.push(PT.init({ id: st.next++, rot: 0, ...p, y: DEF[p.type].pins ? p.y : p.y + BY }))); let c = 0; wires.forEach(([a, b, color]) => st.wires.push({ id: st.next++, a, b, color: color || (/GND|T-|B-|\.-$/.test(a + ' ' + b) ? K : /5V|3V3|VCC|T\+|B\+/.test(a + b) ? RR : COL[c++ % COL.length]) })); return st; };
  const ledOn = pin => [[{ type: 'res', x: 9, y: 7, ohm: 220 }, { type: 'led', x: 13, y: 9, color: 'red' }], [['uno.' + pin, 'bb.j8', OO], ['bb.i13', 'bb.T-13', K], ['uno.GND1', 'bb.T-17', K]]];
  const example = (n = 'blink') => {
    const [p, w] = ledOn(n === 'pot' || n === 'dim' ? 'D9' : 'D13');
    if (n === 'btn') return mk([...p, { type: 'btn', x: 22, y: 9 }], [...w, ['uno.D2', 'bb.j21', BL], ['bb.i23', 'bb.T-23', K]]);
    const pot = { type: 'pot', x: 20, y: 14, c: { v: 35 } }, pw = [['bb.a19', 'bb.T-19', K], ['bb.a23', 'bb.T+23', RR], ['uno.5V', 'bb.T+15', RR], ['uno.A0', 'bb.a21', GN]];
    if (n === 'pot') return mk([...p, pot], [...w, ...pw]);
    if (n === 'servo') return mk([pot, { type: 'servo', x: 1, y: 47 }], [...pw, ['uno.GND1', 'bb.T-17', K], ['uno.D9', 'm2.SIG', OO], ['bb.T+8', 'm2.V+', RR], ['bb.T-7', 'm2.GND', K]]);
    if (n === 'sonar') return mk([...p, { type: 'sonar', x: 14, y: 47 }], [...w, ['uno.5V', 'bb.T+21', RR], ['bb.T+22', 'm3.VCC', RR], ['uno.D7', 'm3.TRIG', BL], ['uno.D6', 'm3.ECHO', GN], ['bb.T-26', 'm3.GND', K]]);
    return mk(p, w);
  };
  // exemplul unei piese din catalog
  function exampleOf(type) {
    const d = DEF[type], e = d.ex || {};
    if (e.demo) return { st: example(e.demo), demo: e.demo };
    if (d.div) return { st: mk([{ type, x: 11, y: 8 }, { type: 'res', x: 13, y: 6, ohm: 10000 }], [['uno.5V', 'bb.j10'], ['uno.A0', 'bb.j12'], ['bb.j16', 'bb.T-16'], ['uno.GND1', 'bb.T-17']]), code: d.div };
    if (!e.code) return null;
    if (!d.pins) return { st: mk([{ type, x: e.x, y: e.y, c: e.c }, ...(e.parts || []).map(([t, x, y, o]) => ({ type: t, x, y, ...o }))], e.wires), code: e.code };
    const X = Math.max(0, Math.round((33 - d.w - (e.extra ? DEF[e.extra].w + 2 : 0)) / 2)), ps = [{ type, x: X, y: 47 }];
    if (e.wires) return { st: mk([...ps, ...e.parts.map(([t, x, y, o]) => ({ type: t, x, y, ...o }))], e.wires.map(w => w.map(q => q.replace(/^M\./, 'm1.')))), code: e.code };
    if (e.extra) ps.push({ type: e.extra, x: X + d.w + 2, y: 47 });
    const W = [], rail = { '5V': 0, GND: 0 }, free = [3, 4, 5, 7, 8, 9, 10, 11, 13, 14, 15, 16, 17, 19, 20, 21, 22, 23, 25, 26, 27, 28, 29], P = {}; if (d.pw) { P[d.pw[0]] = '5V'; P[d.pw[1]] = 'GND'; } if (DEF[type].pins.some(q => q[0] === 'GND')) P.GND = 'GND'; Object.assign(P, e.w);
    const at = (k, x) => { const c = free.filter(c => !rail[k + c]).sort((a, b) => Math.abs(a + 1 - x) - Math.abs(b + 1 - x))[0]; rail[k + c] = 1; return 'bb.B' + (k === '5V' ? '+' : '-') + c; };
    rail['5V17'] = rail.GND19 = 1; W.push(['uno.5V', 'bb.B+17'], ['uno.GND1', 'bb.B-19']);
    for (const [q, x] of d.pins) { const t = P[q]; if (!t) continue; if (t === '5V' || t === 'GND') W.push([at(t, X + x), 'm1.' + q]); else W.push(['uno.' + t, 'm1.' + q]); }
    (e.join || []).forEach(([a, b]) => { if (a === 'GND') W.push([at('GND', ps[1].x + DEF[e.extra].w / 2), 'm2.' + b]); else W.push(['m1.' + a, 'm2.' + b, a === 'O1' || a === 'NO' ? RR : K]); });
    return { st: mk(ps, W), code: e.code };
  }
  // un exemplu scris pentru Uno, mutat pe ESP32: alți pini, 3,3 V, citire analogică pe 12 biți
  const NEED5 = new Set(['servo', 'lcd', 'lcd20', 'lcdp', 'relay', 'l298', 'stepper', 'fan', 'pump', 'lock', 'nema', 'neo8', 'neo12', 'reg', 'motor', 'dcm', 'bat9', 'psu']);
  const PM = { D0: 3, D1: 1, D2: 27, D3: 26, D4: 25, D5: 33, D6: 32, D7: 14, D8: 4, D9: 16, D10: 5, D11: 23, D12: 19, D13: 2, A0: 34, A1: 35, A2: 36, A3: 39, A4: 21, A5: 22 };
  const PMS = { bluepill: { D0: 'PA10', D1: 'PA9', D2: 'PB12', D3: 'PB0', D4: 'PB13', D5: 'PB1', D6: 'PB8', D7: 'PB14', D8: 'PB15', D9: 'PB9', D10: 'PA8', D11: 'PA7', D12: 'PA6', D13: 'PA5', A0: 'PA0', A1: 'PA1', A2: 'PA2', A3: 'PA3', A4: 'PB7', A5: 'PB6' }, pico: { D0: 0, D1: 1, D2: 2, D3: 3, D4: 6, D5: 7, D6: 8, D7: 9, D8: 10, D9: 11, D10: 12, D11: 13, D12: 14, D13: 15, A0: 26, A1: 27, A2: 28, A3: 22, A4: 4, A5: 5 }, esp32: PM, esp32s3: { D0: 44, D1: 43, D2: 4, D3: 5, D4: 6, D5: 7, D6: 15, D7: 16, D8: 17, D9: 18, D10: 10, D11: 11, D12: 13, D13: 21, A0: 1, A1: 2, A2: 3, A3: 14, A4: 8, A5: 9 }, lilygo: { D0: 44, D1: 43, D2: 16, D3: 17, D4: 18, D5: 21, D6: 47, D7: 48, D8: 45, D9: 46, D10: 10, D11: 11, D12: 13, D13: 14, A0: 1, A1: 2, A2: 3, A3: 12, A4: 8, A5: 9 } };
  PMS.esp32cam = { D2: 13, D3: 12, D9: 15, D10: 2, D13: 4, A0: 14, A4: 14, A5: 15 }; PMS.esp32py = PM; const gn = v => typeof v === 'number' ? 'G' + v : v, SCK = { esp32cam: 14, esp32py: 18, bluepill: 'PA5', pico: 18, esp32: 18, esp32s3: 12, lilygo: 12 };
  function convert(e, from, to) { from ||= 'uno'; if (from !== 'uno') e = toUno(e, from); return to === 'uno' ? e : toEsp(e, to); }
  // pe plăcile cu Python, piesele cu SPI și port serial stau pe pinii circuitelor din procesor
  const over = (bd, has) => { const spi = has('tft18', 'tft24', 'rfid', 'sd'); return bd === 'esp32py' ? (spi ? { D13: 18 } : has('bt') ? { D10: 16, D11: 17 } : has('gps', 'a02') ? { D4: 16, D3: 17 } : {}) : bd !== 'pico' ? {} : spi ? { D13: 18, D11: 19, D12: 16 } : has('bt') ? { D10: 9, D11: 8 } : has('gps', 'a02') ? { D4: 9, D3: 8 } : {}; };
  function toEsp({ st, code }, bd = 'esp32') { const PM = PMS[bd];
    st = JSON.parse(JSON.stringify(st)); code = code || ''; const spi = /ST7735|ILI9341|MFRC522|<SD\.h>/.test(code), has = (...l) => st.parts.some(p => l.includes(p.type)), pm = { ...PM, ...(spi ? { D13: SCK[bd] } : {}), ...over(bd, has) }, used = new Set(), own = {}, five = st.parts.some(p => NEED5.has(p.type)), div = st.parts.some(p => p.type === 'pot' || DEF[p.type].div);
    const to = q => { const m = /^uno\.(D\d+|A\d)$/.exec(q); if (m) { const k = gn(pm[m[1]]); if (bd === 'esp32cam') { if (!k || (own[k] ||= m[1]) !== m[1]) return null; } used.add(m[1]); return 'uno.' + k; } if (q === 'uno.5V' || q === 'uno.IOREF') return five && !div ? 'uno.5V' : 'uno.3V3'; return { 'uno.GND3': 'uno.GND2', 'uno.VIN': 'uno.5V', 'uno.SDA': 'uno.' + gn(PM.A4), 'uno.SCL': 'uno.' + gn(PM.A5) }[q] || q; };
    st.wires.forEach(w => { w.a = to(w.a); w.b = to(w.b); }); if (bd === 'esp32cam') { const n = st.wires.length; st.wires = st.wires.filter(w => w.a && w.b); st.lost = n - st.wires.length; } const srv = st.parts.find(p => p.type === 'servo'); if (srv && div) { const id = 'm' + srv.id + '.V+', w = st.wires.find(w => w.a === id || w.b === id); if (w) { w.a = 'uno.5V'; w.b = id; } }
    if (/B = 9;/.test(code)) used.add('D9'); const pins = s => s.replace(/\bA([0-5])\b/g, (_, n) => pm['A' + n]).replace(/(?<![\w.])(\d+)(?![\w.])/g, (x, n) => used.has('D' + n) ? pm['D' + n] : x); let depth = 0;
    code = code.split('\n').map(l => { const g = depth === 0; depth += (l.match(/{/g) || []).length - (l.match(/}/g) || []).length; if (/^\s*#|Keypad\(/.test(l)) return l; const [, c, rest] = /^(.*?)(\/\/.*)?$/.exec(l), k = (rest || '').replace(/\b5 V/g, '3,3 V');
      const y = g && /^\s*int [xy] =/.test(c) ? c : g ? c.replace(/^(.*?)([=({].*)$/, (_, a, b) => a + (/^\s*(void|int|float|long|bool|String)\s+\w+\s*\(/.test(c) ? b : pins(b))) : c.replace(/\b(pinMode|digitalWrite|digitalRead|analogRead|analogWrite|tone|noTone|pulseIn|digitalPinToInterrupt|shiftOut|attach|begin)\(([^,()]*(?:,[^,()]*(?=[,)]))?)/g, (_, f, a) => { const q = a.split(','); if (f === 'begin' && !/IrReceiver|SD\.|scale|cantar/.test(c)) return _; q[0] = pins(q[0]); if (/shiftOut/.test(f) || (f === 'begin' && /scale|cantar/.test(c))) q[1] = q[1] && pins(q[1]); return f + '(' + q.join(','); });
      return y.replace(/\* 5\.0/g, '* 3.3').replace(/\b(Serial\.begin\()9600/, '$1115200') + k; }).join('\n');
    if (/for \(int p = 2; p <= /.test(code)) code = code.replace(/\b(pinMode|digitalWrite)\(p,/g, '$1(pini[p - 2],').replace(/\b([si]) \+ (?:2|27|PB12)\b/g, 'pini[$1]').replace(/^(?=void setup)/m, 'const int pini[] = {' + [...used].map(k => pm[k]).join(', ') + '};\n\n');
    if (/analogRead/.test(code) && bd !== 'bluepill') code = code.replace(/void setup\(\) \{/, 'void setup() {\n  analogReadResolution(10);   // citiri între 0 și 1023, ca la Arduino Uno');
    st.board = bd; return { st, code };
  }
  const BACK = { 'uno.3V3': 'uno.5V', 'uno.3V3b': 'uno.3V3', 'uno.3V3c': 'uno.IOREF', 'uno.EN': null, 'uno.DC5': null, 'uno.GND4': null, 'uno.GND5': null, 'uno.GND6': null, 'uno.GND7': null, 'uno.GND8': null, 'uno.VSYS': 'uno.VIN', 'uno.EN3': null, 'uno.VREF': null, 'uno.RUN': 'uno.RESET', 'uno.NRST': 'uno.RESET', 'uno.VBAT': null };
  // înapoi pe Uno: aceleași corespondențe, inversate; firele pinilor fără corespondent se scot
  function toUno({ st, code }, bd = 'esp32') { const PM = PMS[bd];
    st = JSON.parse(JSON.stringify(st)); code = code || ''; const inv = {}, used = new Set(); for (const k in PM) if (bd !== 'esp32cam' || !(gn(PM[k]) in inv) || st.parts.some(p => DEF[p.type].pins && DEF[p.type].pins.some(q => q[0] === 'SDA'))) inv[gn(PM[k])] = k; if (/^esp32(py)?$/.test(bd)) inv.G18 = 'D13'; else inv[gn(SCK[bd])] ||= 'D13';
    const to = q => { const m = /^uno\.(G\d+|P[ABC]\d+)$/.exec(q); if (m) { const k = inv[m[1]]; if (!k) return null; used.add(m[1]); return 'uno.' + k; } return q in BACK ? BACK[q] : q; };
    const busy = new Set(); st.wires = st.wires.filter(w => { w.a = to(w.a); w.b = to(w.b); if (!w.a || !w.b) return false; for (const q of [w.a, w.b]) if (q.startsWith('uno.') && busy.has(q)) return false; [w.a, w.b].forEach(q => busy.add(q)); return true; });
    const num = s => bd === 'bluepill' ? s.replace(/\bP[ABC]\d+\b/g, n => { const k = used.has(n) && inv[n]; return k ? k[0] === 'A' ? k : k.slice(1) : n; }) : s.replace(/(?<![\w.])(\d+)(?![\w.])/g, (x, n) => { const k = used.has('G' + n) && inv['G' + n]; return k ? k[0] === 'A' ? k : k.slice(1) : x; });
    code = code.split('\n').filter(l => !/analogReadResolution\(10\)/.test(l)).map(l => /^\s*#/.test(l) ? l : l.replace(/^(\s*(?:const )?(?:int|byte|DHT|Stepper|TM1637Display|LedControl|OneWire|MFRC522|SoftwareSerial|Adafruit_ST7735|Adafruit_ILI9341|MAX6675|LiquidCrystal)\s[^=({]*)([=({].*)$/, (x, a, b) => a + num(b)).replace(/\b(pinMode|digitalWrite|digitalRead|analogRead|analogWrite|tone|noTone|pulseIn|digitalPinToInterrupt|attach)\(([^,()]*)/g, (_, f, a) => f + '(' + num(a)).replace(/\b(Serial\.begin\()115200/, '$19600')).join('\n');
    delete st.board; return { st, code };
  }
  return { mk, flt, fltOf, setFlt, sense, PMS, over, convert, toUno, toEsp, use, BOARDS, get board() { return board; }, get vdd() { return vdd; }, isMod, allPins, find, bounds, powered, net, pins, byId, byXY, legs, fits, used, wirePts, nets, solve, system, genV, example, exampleOf, DEF, LED, OHMS, UX, BY, BBZ, HZ, W: 33, H: 45 };
})();
if (typeof module !== 'undefined') module.exports = Circuit;
