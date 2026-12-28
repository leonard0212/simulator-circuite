// Ordonarea firelor: capete mutate în găuri libere mai apropiate (același nod), trasee în unghi drept și culori după rol.
var Route = (() => {
  const C = typeof Circuit !== 'undefined' ? Circuit : require('./circuit.js'), SIG = ['#f08a1d', '#2763d8', '#2f9e4c', '#f5cf25', '#8a43b8', '#ffffff', '#12a3b4', '#a8642f'], RED = '#e0392b', BLACK = '#24222b';
  const key = (a, b) => [a.x, a.y, b.x, b.y].map(v => Math.round(v * 10)).join(), ends = (st, w) => [C.find(st, w.a), C.find(st, w.b)];
  // zonele ocupate de piese: firele le ocolesc când se poate
  const boxes = st => st.parts.map(p => { const d = C.DEF[p.type]; if (C.isMod(p)) return [p.x, p.y, p.x + d.w, p.y + d.h, 9]; const l = C.legs(p).filter(Boolean); if (!l.length) return null; const xs = l.map(q => q.x), ys = l.map(q => q.y), m = p.type === 'led' ? .8 : .45; return [Math.min(...xs) - m, Math.min(...ys) - m, Math.max(...xs) + m, Math.max(...ys) + m, 6]; }).filter(Boolean);

  function shift(st) { // mută capetele de pe placa de probă fără să schimbe nodul
    const B = boxes(st), hid = q => B.some(b => q.x > b[0] && q.x < b[2] && q.y > b[1] && q.y < b[3]), by = {}; C.pins.forEach(q => { if (q.id.startsWith('bb.')) (by[q.net] ||= []).push(q); });
    for (let pass = 0; pass < 2; pass++) for (const w of st.wires) {
      const u = C.used(st, null, w.id), [a, b] = ends(st, w), opt = q => q.id.startsWith('bb.') ? by[q.net].filter(x => x.id === q.id || !u.has(x.id)) : [q]; let best = null;
      for (const p of opt(a)) for (const q of opt(b)) { if (p.id === q.id) continue; const dx = Math.abs(p.x - q.x), dy = Math.abs(p.y - q.y), c = dx + dy + (dx > .2 && dy > .2 ? 1.5 : 0) + (hid(p) ? 4 : 0) + (hid(q) ? 4 : 0) + (p.id !== a.id ? .2 : 0) + (q.id !== b.id ? .2 : 0); if (!best || c < best.c - 1e-6) best = { c, p, q }; }
      if (best) { w.a = best.p.id; w.b = best.q.id; }
    }
  }
  function colors(st) {
    const f = C.nets(st), role = {}, D = C.BOARDS[C.board], i2c = C.board === 'uno' ? ['A4', 'A5'] : D.i2c.map(n => typeof n === 'number' ? 'G' + n : n); C.pins.forEach(p => { const n = p.net.slice(4); if (!p.net.startsWith('uno.')) return; const r = f(p.net); if (n === 'GND') role[r] = BLACK; else if (/^(5V|3V3|VIN|VSYS|DC5)$/.test(n)) role[r] = RED; });
    i2c.forEach((n, i) => { const r = f('uno.' + n), has = st.parts.some(p => C.DEF[p.type].i2c || p.type === 'rtc'); if (has) role[r] ||= ['#2763d8', '#f5cf25'][i]; }); let k = 0; const free = SIG.filter(c => !Object.values(role).includes(c)); for (const w of st.wires) { const r = f(C.find(st, w.a).net); w.color = role[r] ||= free[k++ % free.length]; }
  }

  // ---- traseul cel mai ieftin pe o rețea cu pasul de jumătate de unitate ----
  function field(st) {
    const b = C.bounds(st), x0 = Math.floor(b[0]) - 5, y0 = Math.floor(b[1]) - 5, W = Math.ceil(b[2] - x0 + 5) * 2, H = Math.ceil(b[3] - y0 + 5) * 2, base = new Float32Array(W * H).fill(1), oc = [new Uint8Array(W * H), new Uint8Array(W * H)];
    const rect = (q, v) => { for (let j = Math.max(0, Math.ceil((q[1] - y0) * 2)); j <= Math.min(H - 1, (q[3] - y0) * 2); j++) for (let i = Math.max(0, Math.ceil((q[0] - x0) * 2)); i <= Math.min(W - 1, (q[2] - x0) * 2); i++) base[j * W + i] = Math.max(base[j * W + i], v); }; const X = C.BOARDS[C.board].box; rect(X ? [X[0], 4, X[1], 16.6] : [3, 1.6, 30, 19.4], 2.2); boxes(st).forEach(q => rect(q, q[4]));
    const at = q => Math.max(0, Math.min(H - 1, Math.round((q.y - y0) * 2))) * W + Math.max(0, Math.min(W - 1, Math.round((q.x - x0) * 2))), pin = new Uint8Array(W * H); C.used(st).forEach(id => { pin[at(C.find(st, id))] = 1; }); return { x0, y0, W, H, base, oc, at, pin };
  }
  function mark(F, a, pts, b) { const l = [a, ...pts.map(([x, y]) => ({ x, y })), b]; for (let i = 1; i < l.length; i++) { const p = l[i - 1], q = l[i], v = Math.abs(p.x - q.x) < Math.abs(p.y - q.y) ? 1 : 0, n = Math.max(1, Math.round(Math.hypot(p.x - q.x, p.y - q.y) * 2)); for (let k = 0; k <= n; k++) { const c = F.at({ x: p.x + (q.x - p.x) * k / n, y: p.y + (q.y - p.y) * k / n }); if (F.oc[v][c] < 250) F.oc[v][c]++; } } }
  function path(F, a, b) {
    const { W, H, base, oc, pin, x0, y0 } = F, s = F.at(a), t = F.at(b), tx = t % W, ty = t / W | 0, N = W * H, G = new Float32Array(N * 2).fill(1e9), P = new Int32Array(N * 2).fill(-1), hk = [], hv = [];
    const push = (k, v) => { let i = hk.length; hk.push(k); hv.push(v); while (i) { const p = i - 1 >> 1; if (hk[p] <= k) break; hk[i] = hk[p]; hv[i] = hv[p]; i = p; } hk[i] = k; hv[i] = v; }, pop = () => { const r = hv[0], k = hk.pop(), v = hv.pop(), n = hk.length; if (n) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && hk[c + 1] < hk[c]) c++; if (hk[c] >= k) break; hk[i] = hk[c]; hv[i] = hv[c]; i = c; } hk[i] = k; hv[i] = v; } return r; };
    const est = c => Math.abs(c % W - tx) + Math.abs((c / W | 0) - ty); G[s] = G[s + N] = 0; push(est(s), s); push(est(s), s + N); let end = -1; const done = new Uint8Array(N * 2);
    while (hk.length) {
      const q = pop(); if (done[q]) continue; done[q] = 1; const c = q % N, d = q >= N ? 1 : 0; if (c === t) { end = q; break; } const cx = c % W, cy = c / W | 0;
      for (const [nx, ny, v] of [[cx + 1, cy, 0], [cx - 1, cy, 0], [cx, cy + 1, 1], [cx, cy - 1, 1]]) {
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; const n = ny * W + nx, e = n + v * N; if (done[e]) continue; const near = Math.abs(nx - tx) + Math.abs(ny - ty) < 5 || Math.abs(nx - s % W) + Math.abs(ny - (s / W | 0)) < 5; let k = near ? 1 : base[n]; if (v !== d && c !== s) k += 5;
        if (((v ? nx : ny) & 1) === 0 && !near) k += .7; if (oc[v][n]) k += 40; else { const o = v ? 1 : W; if (oc[v][n + o] || oc[v][n - o]) k += 1.6; } if (oc[1 - v][n]) k += 1.5; if (pin[n] && n !== t) k += 14; const g = G[q] + k; if (g < G[e]) { G[e] = g; P[e] = q; push(g + est(n), e); }
      }
    }
    const l = []; for (let q = end; q >= 0; q = P[q]) { const c = q % N; l.push([x0 + (c % W) / 2, y0 + (c / W | 0) / 2]); } l.reverse(); const m = l.filter((p, i) => i && i < l.length - 1 && !((p[0] === l[i - 1][0] && p[0] === l[i + 1][0]) || (p[1] === l[i - 1][1] && p[1] === l[i + 1][1])));
    // pinii care nu cad pe rețea: primul și ultimul tronson pornesc exact din pin
    const fix = (p, z, o) => { if (!p) return; const v = Math.abs(p[1] - z.y) > Math.abs(p[0] - z.x); if (v) p[0] = z.x; else p[1] = z.y; }; if (m.length > 1) { fix(m[0], a); fix(m[m.length - 1], b); } else if (m.length) { const v = Math.abs(m[0][1] - a.y) > Math.abs(m[0][0] - a.x); m[0] = v ? [a.x, b.y] : [b.x, a.y]; } return m;
  }
  function lay(st, all) {
    const F = field(st), todo = []; for (const w of st.wires) { const [a, b] = ends(st, w), k = key(a, b); if (!all && w.r && w.r.k === k) mark(F, a, w.r.p, b); else todo.push({ w, a, b, k, d: Math.abs(a.x - b.x) + Math.abs(a.y - b.y) }); }
    todo.sort((x, y) => x.d - y.d).forEach(({ w, a, b, k }) => { const p = path(F, a, b); w.r = { k, p }; mark(F, a, p, b); }); return todo.length;
  }
  const same = (st, l) => l.length === st.wires.length;
  return {
    tidy(st) { const f0 = C.nets(st), S = st.wires.map(w => [f0(C.find(st, w.a).net), w]); shift(st); colors(st); st.tidy = 1; lay(st, true); return same(st, S); },
    update(st) { if (st.tidy) lay(st, false); }, loose(st) { delete st.tidy; st.wires.forEach(w => { delete w.r; }); },
    // punctele firului în spațiu: tronsoanele orizontale trec pe dedesubt, cele verticale pe deasupra
    pts(a, b, r) {
      const l = [a, ...r.p.map(([x, y]) => ({ x, y })), b], z = Math.max(a.z, b.z) + .45, o = [{ x: a.x, y: a.y, z: a.z + .1 }]; const lvl = i => z + (Math.abs(l[i].x - l[i + 1].x) < Math.abs(l[i].y - l[i + 1].y) ? .45 : 0); o.push({ x: a.x, y: a.y, z: lvl(0) - .15 });
      for (let i = 0; i < l.length - 1; i++) { const p = l[i], q = l[i + 1], len = Math.hypot(q.x - p.x, q.y - p.y) || .01, ux = (q.x - p.x) / len, uy = (q.y - p.y) / len, c = Math.min(.45, len / 2), h = lvl(i), n = Math.max(1, Math.ceil((len - 2 * c) / 1.5)); for (let k = 0; k <= n; k++) { const s = c + (len - 2 * c) * k / n; o.push({ x: p.x + ux * s, y: p.y + uy * s, z: h }); } if (i < l.length - 2) { const w = l[i + 2], L2 = Math.hypot(w.x - q.x, w.y - q.y) || .01, d = Math.min(.45, L2 / 2), e = { x: q.x + (w.x - q.x) / L2 * d, y: q.y + (w.y - q.y) / L2 * d }, s = { x: q.x - ux * c, y: q.y - uy * c }; for (const t of [.33, .67]) { const v = 1 - t; o.push({ x: v * v * s.x + 2 * v * t * q.x + t * t * e.x, y: v * v * s.y + 2 * v * t * q.y + t * t * e.y, z: h + (lvl(i + 1) - h) * t }); } } }
      o.push({ x: b.x, y: b.y, z: lvl(l.length - 2) - .15 }, { x: b.x, y: b.y, z: b.z + .1 }); return o;
    }, key
  };
})();
if (typeof module !== 'undefined') module.exports = Route;
