// Schema electrică generată din circuit, lista de piese și exportul SPICE.
var Schema = (() => {
  const D = () => Circuit.DEF, esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const PRE = { res: 'R', pot: 'RP', ldr: 'R', ntc: 'R', fsr: 'R', flex: 'R', cap: 'C', capc: 'C', ind: 'L', led: 'LED', rgb: 'LED', diode: 'D', zen: 'D', npn: 'Q', pnp: 'Q', mos: 'Q', btn: 'S', sw: 'S', tilt: 'S', reed: 'S', dip: 'S', buz: 'BZ', gen: 'G', dc: 'M' };
  const TWO = { res: 'R', ldr: 'R', ntc: 'R', fsr: 'R', flex: 'R', cap: 'CE', capc: 'C', ind: 'L', led: 'LED', diode: 'D', zen: 'Z', btn: 'S', tilt: 'S', reed: 'S', buz: 'B' };
  const ends = t => t === 'btn' ? ['1a', '2a'] : D()[t].names.slice(0, 2);
  const val = p => { const t = p.type; if (t === 'res') return Chart.SI(p.ohm, 'Ω'); if (t === 'cap') return Chart.SI(p.c.u * 1e-6, 'F'); if (t === 'capc') return Chart.SI(p.c.c, 'F'); if (t === 'ind') return Chart.SI(p.c.h, 'H'); if (t === 'led') return Circuit.LED[p.color].ro; if (t === 'zen') return (+p.c.v).toLocaleString('ro') + ' V'; if (t === 'pot') return ''; if (t === 'gen') return `${Chart.SI(p.c.f, 'Hz')}, ${(+p.c.a).toLocaleString('ro')} V`; return { diode: '1N4007', npn: '2N2222', pnp: '2N2907', mos: 'IRLZ44N', opamp: 'LM358', ldr: 'fotorezistor', ntc: 'NTC 10 kΩ', fsr: 'forță', flex: 'îndoire' }[t] || ''; };
  // noduri cu nume: pinii plăcii au prioritate, restul primesc N1, N2…
  function analyse(st) {
    const q = { ...st, flt: undefined, parts: st.parts.map(p => p.type === 'btn' ? { ...p, on: false } : p) }, f = Circuit.nets(q), n = {}, refs = {}, T = new Map(), put = (id, x) => { const k = f(id); if (!T.has(k)) T.set(k, []); T.get(k).push(x); };
    for (const p of st.parts) { const k = PRE[p.type] || 'U'; n[k] = (n[k] || 0) + 1; refs[p.id] = k + n[k]; }
    const term = p => TWO[p.type] ? ends(p.type) : D()[p.type].pins ? D()[p.type].pins.map(x => x[0]) : D()[p.type].names; for (const p of st.parts) for (const t of term(p)) put(Circuit.net(p, t), { p, t });
    const names = new Map(), pins = new Map(), used = new Set(st.wires.flatMap(w => [w.a, w.b]).filter(x => x.startsWith('uno.'))), rail = { 'uno.GND': 'GND', 'uno.5V': '5V', 'uno.3V3': '3V3', 'uno.VIN': 'VIN' };
    for (const r in rail) names.set(f(r), rail[r]); if (Circuit.board === 'lilygo') names.set(f('uno.5V'), 'VSYS');
    for (const id of used) { const u = Circuit.byId[id], k = f(u.net); if (!names.has(k)) names.set(k, u.label); (pins.get(k) || pins.set(k, []).get(k)).push(u.label); }
    let i = 0; for (const [k, l] of T) if (!names.has(k) && l.length > 1) names.set(k, 'N' + ++i); const cnt = k => (T.get(k) || []).length;
    return { f, refs, term, T, names, pins, cnt, net: (p, t) => f(Circuit.net(p, t)), nm: k => names.get(k) || '', isPin: k => pins.has(k) || Object.values(rail).includes(names.get(k)) };
  }
  function svg(st, dark) {
    const A = analyse(st), out = [], ink = '#111a21', pur = '#0b4f7c', W = 1000, done = new Set(); let y = 34; const line = (...p) => out.push(`<polyline points="${p.join(' ')}" fill="none" stroke="${ink}" stroke-width="2"/>`), tx = (x, Y, t, o = '') => out.push(`<text x="${x}" y="${Y}" ${o}>${esc(t)}</text>`);
    const flag = (x, Y, k, side) => { const t = A.nm(k), s = side < 0 ? 'end' : 'start'; if (!t) { out.push(`<circle cx="${x}" cy="${Y}" r="3.5" fill="none" stroke="${ink}" stroke-width="1.6"/>`); return; }
      if (t === 'GND') { const X = x + side * 10; line(x, Y, X, Y, X, Y + 9); line(X - 11, Y + 9, X + 11, Y + 9); line(X - 6, Y + 13, X + 6, Y + 13); line(X - 2, Y + 17, X + 2, Y + 17); return; }
      if (/V/.test(t) && A.nm(k) === t && /^(5V|3V3|VIN|VSYS)$/.test(t)) { const X = x + side * 10; line(x, Y, X, Y, X, Y - 10); line(X - 8, Y - 10, X + 8, Y - 10); tx(X, Y - 15, t === '5V' ? '+5 V' : t === '3V3' ? '+3,3 V' : t, 'text-anchor="middle" class="n"'); return; }
      const w = t.length * 9.5 + 14, a = side > 0 ? [x, Y, x + 8, Y - 11, x + 8 + w, Y - 11, x + 8 + w, Y + 11, x + 8, Y + 11] : [x, Y, x - 8, Y - 11, x - 8 - w, Y - 11, x - 8 - w, Y + 11, x - 8, Y + 11]; out.push(`<polygon points="${a.join(' ')}" fill="#eef2f5" stroke="${pur}" stroke-width="1.6"/>`); tx(x + side * 13, Y + 5, t, `text-anchor="${s}" class="n"`); };
    // simbol cu două borne, desenat orizontal în intervalul [x, x+90]
    const two = (p, x, Y, flip) => {
      const c = x + 45, S = TWO[p.type], s = flip ? -1 : 1; if (S === 'R') { line(x, Y, c - 22, Y); line(c + 22, Y, x + 90, Y); out.push(`<rect x="${c - 22}" y="${Y - 9}" width="44" height="18" fill="#fff" stroke="${ink}" stroke-width="2"/>`); if (p.type !== 'res') line(c - 26, Y + 16, c + 20, Y - 15); }
      else if (S[0] === 'C') { line(x, Y, c - 5, Y); line(c + 5, Y, x + 90, Y); line(c - 5, Y - 14, c - 5, Y + 14); line(c + 5, Y - 14, c + 5, Y + 14); if (S === 'CE') tx(c - 18 * s, Y - 6, '+', 'text-anchor="middle"'); }
      else if (S === 'L') { line(x, Y, c - 24, Y); line(c + 24, Y, x + 90, Y); out.push(`<path d="M${c - 24} ${Y}${' a6 6 0 0 1 12 0'.repeat(4)}" fill="none" stroke="${ink}" stroke-width="2"/>`); }
      else if (S === 'S') { line(x, Y, c - 16, Y); line(c + 16, Y, x + 90, Y); line(c - 16, Y - 12, c + 16, Y - 12); line(c, Y - 12, c, Y - 20); for (const q of [-16, 16]) out.push(`<circle cx="${c + q}" cy="${Y}" r="3" fill="#fff" stroke="${ink}" stroke-width="2"/>`); }
      else if (S === 'B') { line(x, Y, c - 14, Y); line(c + 14, Y, x + 90, Y); out.push(`<circle cx="${c}" cy="${Y}" r="14" fill="#fff" stroke="${ink}" stroke-width="2"/>`); tx(c - 8 * s, Y + 5, '+', 'text-anchor="middle"'); }
      else { line(x, Y, x + 90, Y); out.push(`<polygon points="${c - 11 * s},${Y - 11} ${c - 11 * s},${Y + 11} ${c + 11 * s},${Y}" fill="${p.type === 'led' ? Circuit.LED[p.color].hex : '#fff'}" stroke="${ink}" stroke-width="2"/>`); line(c + 11 * s, Y - 11, c + 11 * s, Y + 11); if (S === 'Z') { line(c + 11 * s, Y - 11, c + 5 * s, Y - 14); line(c + 11 * s, Y + 11, c + 17 * s, Y + 14); } if (S === 'LED') for (const q of [0, 8]) { line(c - 2 + q, Y - 15, c + 6 + q, Y - 24); line(c + 1 + q, Y - 24, c + 6 + q, Y - 24, c + 6 + q, Y - 19); } }
      tx(c, Y + 29, A.refs[p.id] + (val(p) ? ', ' + val(p) : ''), 'text-anchor="middle"');
    };
    // înlănțuie piesele cu două borne: un nod liber cu exact două capete continuă drumul
    const pt = st.parts.filter(p => TWO[p.type] && A.net(p, ends(p.type)[0]) !== A.net(p, ends(p.type)[1])), link = k => !A.isPin(k) && A.cnt(k) === 2, chains = [];
    const grow = (p, from) => { const ch = []; let k = from, q = p; while (q && !done.has(q.id)) { const [a, b] = ends(q.type), flip = A.net(q, a) !== k; done.add(q.id); ch.push({ p: q, flip }); k = A.net(q, flip ? a : b); q = link(k) ? (A.T.get(k).find(x => x.p.id !== q.id && TWO[x.p.type] && !done.has(x.p.id)) || {}).p : null; } return { ch, from, to: k }; };
    const wt = k => A.nm(k) === 'GND' ? 0 : /^(5V|3V3|VIN|VSYS)$/.test(A.nm(k)) ? 3 : A.pins.has(k) ? 2 : link(k) ? -1 : 1; const cand = pt.flatMap(p => ends(p.type).map(e => ({ p, k: A.net(p, e) }))).sort((a, b) => wt(b.k) - wt(a.k));
    for (const c of cand) if (!done.has(c.p.id) && !link(c.k)) chains.push(grow(c.p, c.k)); for (const c of cand) if (!done.has(c.p.id)) chains.push(grow(c.p, c.k));
    // blocuri: placa, circuitele integrate, modulele
    const blocks = [], pinsOf = [...A.pins].filter(([k]) => A.cnt(k)); if (pinsOf.length) blocks.push({ t: Circuit.BOARDS[Circuit.board].n, s: '', p: pinsOf.flatMap(([k, l]) => [...new Set(l)].map(n => [n, k])) });
    for (const p of st.parts) if (!TWO[p.type]) blocks.push({ t: A.refs[p.id], s: D()[p.type].n + (val(p) && !['opamp'].includes(p.type) ? ', ' + val(p) : ''), sym: p, p: A.term(p).map(t => [t, A.net(p, t)]) });
    y += 6; const col = [y, y], CW = 500; blocks.forEach(b => {
      const j = col[0] <= col[1] ? 0 : 1, X = j * CW + 150, n = b.p.length, half = Math.ceil(n / 2), w = 200, H = half * 30 + 22, Y = col[j]; const bw = k => A.nm(k) === 'GND' ? -5 : /^(5V|3V3|VIN|VSYS)$/.test(A.nm(k)) ? 5 : 0; b.p.sort((q, r) => bw(r[1]) - bw(q[1])); if (!b.s) tx(X + w / 2, Y - 2, b.t, 'text-anchor="middle" class="b"'); else { tx(X + w / 2, Y - 2, `${b.t}, ${b.s}`, 'text-anchor="middle" class="b"'); } out.push(`<rect x="${X}" y="${Y + 9}" width="${w}" height="${H}" rx="4" fill="#fbfcfd" stroke="${ink}" stroke-width="2"/>`);
      b.p.forEach(([t, k], i) => { const L = i < half, yy = Y + 37 + (i % half) * 30, x = L ? X : X + w; tx(L ? x + 9 : x - 9, yy + 5, t, `text-anchor="${L ? 'start' : 'end'}"`); line(x, yy, x + (L ? -16 : 16), yy); flag(x + (L ? -16 : 16), yy, k, L ? -1 : 1); }); col[j] += H + 58;
    }); y = Math.max(...col) + (chains.length ? 14 : 0);
    let X = 130, row = false; for (const c of chains) { const w = c.ch.length * 90 + 250; if (X > 130 && X + w - 130 > W) { X = 130; y += 82; } let x = X; flag(x, y, c.from, -1); c.ch.forEach(q => { two(q.p, x, y, q.flip); x += 90; }); flag(x, y, c.to, 1); X = x + 270; row = true; } y += row ? 60 : 0;
    const H = Math.max(120, y); if (!st.parts.length) tx(W / 2, 60, 'Adaugă piese ca să apară schema.', 'text-anchor="middle"');
    return `<svg class="schema" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Schema electrică"><style>text{font:15px 'IBM Plex Sans',Arial,sans-serif;fill:${ink}}.b{font-weight:600}.n{font-weight:600;fill:${pur};font-size:14px}</style><rect width="${W}" height="${H}" fill="#fff"/>${out.join('')}</svg>`;
  }
  function bom(st) { const g = new Map(), A = analyse(st); g.set('board', { n: Circuit.BOARDS[Circuit.board].n, v: '', c: 1, r: [] }); g.set('bb', { n: 'Breadboard 400 de puncte', v: '', c: 1, r: [] }); for (const p of st.parts) { const v = p.type === 'gen' ? '' : val(p), k = p.type + v; if (!g.has(k)) g.set(k, { n: D()[p.type].n, v, c: 0, r: [] }); const q = g.get(k); q.c++; q.r.push(A.refs[p.id]); } if (st.wires.length) g.set('w', { n: 'Fir de conexiune', v: '', c: st.wires.length, r: [] }); return [...g.values()]; }
  const csv = rows => '\ufeff' + rows.map(r => r.map(c => /[;"\n]/.test(c) ? '"' + String(c).replace(/"/g, '""') + '"' : c).join(';')).join('\r\n');
  function spice(st, name) {
    const A = analyse(st), ids = new Map(), N = k => A.nm(k) === 'GND' ? '0' : ids.get(k) || ids.set(k, (A.nm(k) || 'X' + (ids.size + 1)).replace(/[^\w]/g, '_')).get(k), o = [`* ${name}, exportat din simulator`], no = []; let op = 0; const use = new Set(), e = v => Number(v).toExponential(4).replace(/\.?0+e/, 'e').replace('e+0', '');
    for (const p of st.parts) {
      const r = A.refs[p.id], n = t => N(A.net(p, t)); switch (p.type) {
        case 'res': o.push(`${r} ${n('1')} ${n('2')} ${p.ohm}`); break; case 'pot': o.push(`${r}a ${n('1')} ${n('M')} ${10 + 100 * p.c.v}`, `${r}b ${n('M')} ${n('3')} ${10 + 100 * (100 - p.c.v)}`); break;
        case 'cap': o.push(`${r} ${n('+')} ${n('-')} ${e(p.c.u * 1e-6)}`); break; case 'capc': o.push(`${r} ${n('1')} ${n('2')} ${e(p.c.c)}`); break; case 'ind': o.push(`${r} ${n('1')} ${r}x ${e(p.c.h)}`, `R${r} ${r}x ${n('2')} ${p.c.r}`); break;
        case 'led': use.add('LED_' + p.color); o.push(`D${r} ${n('+')} ${n('−')} LED_${p.color}`); break; case 'diode': use.add('D1N4007'); o.push(`${r} ${n('A')} ${n('K')} D1N4007`); break; case 'zen': o.push(`${r} ${n('A')} ${n('K')} ZEN${r}`, `.model ZEN${r} D(Is=1e-14 Rs=2 Bv=${p.c.v} Ibv=5m)`); break;
        case 'npn': use.add('Q2N2222'); o.push(`${r} ${n('C')} ${n('B')} ${n('E')} Q2N2222`); break; case 'pnp': use.add('Q2N2907'); o.push(`${r} ${n('C')} ${n('B')} ${n('E')} Q2N2907`); break; case 'mos': use.add('IRLZ44N'); o.push(`M${r} ${n('D')} ${n('G')} ${n('S')} ${n('S')} IRLZ44N`); break;
        case 'opamp': use.add('LM358S'); for (const i of [1, 2]) o.push(`X${r}${i} ${n('IN' + i + '+')} ${n('IN' + i + '-')} ${n('VCC')} ${n('GND')} ${n('OUT' + i)} LM358S`); op++; break;
        case 'gen': { const c = p.c, T = 1 / c.f; o.push(`V${r} ${r}x ${n('GND')} DC ${c.o} AC 1 ` + (c.w === 0 || !c.w ? `SIN(${c.o} ${c.a} ${c.f})` : c.w === 1 ? `PULSE(${c.o - c.a} ${+c.o + +c.a} 0 ${e(T / 1000)} ${e(T / 1000)} ${e(T / 2)} ${e(T)})` : `PULSE(${c.o - c.a} ${+c.o + +c.a} ${e(-T / 4)} ${e(T / 2)} ${e(T / 2)} ${e(T / 1e4)} ${e(T)})`), `R${r} ${r}x ${n('OUT')} 50`); break; }
        case 'btn': o.push(p.on ? `RS${r} ${n('1a')} ${n('2a')} 0.05` : `* ${r}: buton deschis între ${n('1a')} și ${n('2a')}`); break; case 'buz': o.push(`R${r} ${n('+')} ${n('−')} 150`); break; default: no.push(`${r} (${D()[p.type].n})`);
      }
    }
    if (ids.has(A.f('uno.5V'))) o.push(`V5V ${N(A.f('uno.5V'))} 0 5`); if (ids.has(A.f('uno.3V3'))) o.push(`V3V3 ${N(A.f('uno.3V3'))} 0 3.3`); const seen = new Set(); for (const [k, l] of A.pins) if (ids.has(k) && /^A\d|^V[NP]$/.test(l[0])) o.push(`* pinul ${l[0]} citește nodul ${ids.get(k)}`); else if (ids.has(k) && !/^(5V|3V3|GND|VIN|VSYS)$/.test(A.nm(k)) && !seen.has(k)) { seen.add(k); o.push(`* pinul ${l[0]}: înlocuiește 0 cu tensiunea dată de program`, `V${ids.get(k)} P${ids.get(k)} 0 0`, `R${ids.get(k)}o P${ids.get(k)} ${ids.get(k)} 25`); }
    const M = { D1N4007: 'D(Is=7.03n Rs=0.034 N=1.8 Bv=1000)', Q2N2222: 'NPN(Is=1e-14 Bf=200 Vaf=74 Rb=10 Rc=0.3)', Q2N2907: 'PNP(Is=6.5e-16 Bf=200 Vaf=115 Rb=10 Rc=0.7)', IRLZ44N: 'NMOS(Vto=1.8 Kp=30 Rd=15m)', LED_red: 'D(Is=1e-19 N=1.9 Rs=3)', LED_yellow: 'D(Is=1e-20 N=1.95 Rs=3)', LED_green: 'D(Is=1e-21 N=1.95 Rs=3)', LED_blue: 'D(Is=1e-26 N=2.1 Rs=4)' };
    use.forEach(m => M[m] && o.push(`.model ${m} ${M[m]}`)); if (op) o.push('.subckt LM358S p n vcc vee out', 'Rin p n 2meg', 'G1 vee a p n 1', 'R1 a vee 100k', 'C1 a vee 159n', 'B1 b vee V=min(max(V(a,vee),0.02),V(vcc,vee)-1.5)', 'Ro b out 50', '.ends');
    if (no.length) o.push(...no.map(x => `* fără model SPICE: ${x}`)); const g = st.parts.find(p => p.type === 'gen'); o.push(g ? `.tran ${e(1 / g.c.f / 200)} ${e(5 / g.c.f)}` : '.op', '.end'); return o.join('\n') + '\n';
  }
  return { svg, bom, csv, spice, analyse, val };
})();
if (typeof module !== 'undefined') module.exports = Schema; else Dock.add({
  id: 'schema', t: 'Schema electrică și lista de piese', m: 'Schemă electrică și piese', g: 'Circuit', tall: true, circuit: () => Dock.draw(), project: () => Dock.draw(), open(b, UI) {
    const n = Dock.slug(UI.name), s = Schema.svg(UI.st), d = h('div', { cls: 'sw-x' }), B = Schema.bom(UI.st); d.innerHTML = s;
    b.append(h('div', { cls: 'row' }, h('button', { textContent: 'Descarcă schema (.svg)', onclick: () => Dock.save(n + '-schema.svg', s, 'image/svg+xml') }), h('button', { textContent: 'Lista de piese (.csv)', onclick: () => Dock.save(n + '-piese.csv', Schema.csv([['Piesă', 'Valoare', 'Bucăți', 'Repere'], ...B.map(x => [x.n, x.v, x.c, x.r.join(', ')])]), 'text/csv') }), h('button', { textContent: 'Fișier SPICE (.cir)', onclick: () => Dock.save(n + '.cir', Schema.spice(UI.st, UI.name), 'text/plain') }), h('button', { textContent: 'KiCad, schema (.kicad_sch)', onclick: () => Dock.save(n + '.kicad_sch', Kicad.sch(UI.st, UI.name), 'text/plain') }), h('button', { textContent: 'KiCad, noduri (.net)', onclick: () => Dock.save(n + '.net', Kicad.net(UI.st, UI.name), 'text/plain') })), d,
      h('p', { textContent: 'Schema se deschide în KiCad 7 sau mai nou, cu amprente din bibliotecile standard, și poate fi trecută direct în editorul de cablaje. Modulele apar ca rânduri de pini.' }), h('h3', { textContent: 'Lista de piese' }), h('div', { cls: 'x' }, h('table', {}, h('tr', {}, h('th', { textContent: 'Piesă' }), h('th', { textContent: 'Valoare' }), h('th', { cls: 'r', textContent: 'Bucăți' }), h('th', { textContent: 'Repere' })), ...B.map(x => h('tr', {}, h('td', { textContent: x.n }), h('td', { textContent: x.v }), h('td', { cls: 'r', textContent: x.c }), h('td', { textContent: x.r.join(', ') }))))));
  }
});
