// Depanare după informațiile DWARF scoase din programul compilat: unde se poate opri și ce valori au variabilele.
var Dbg = (() => {
  class Dbg {
    constructor(info) {
      this.f = info.funcs.slice().sort((a, b) => a.lo - b.lo); this.g = info.globals.filter(v => v.a); this.at = new Map(); const seen = new Set();
      // la intrarea într-o funcție se sare peste pregătirea cadrului: prima linie a funcției apare de două ori
      const L = info.lines; for (let i = 0; i < L.length; i++) { const [pc, file, line] = L[i], fn = this.fn(pc); if (!fn || /^(_GLOBAL__|__static_init|_Z41__static)/.test(fn.n)) continue; if (pc === fn.lo) { if (L[i + 1] && L[i + 1][0] < fn.hi) seen.add(fn); if (L[i + 1] && L[i + 1][0] < fn.hi) continue; } if (this.at.has(pc)) this.at.get(pc).line = line; else this.at.set(pc, { pc, file, line, fn }); }
    }
    fn(pc) { return this.f.find(f => pc >= f.lo && pc < f.hi); }
    cfa(fn, pc, reg) { let r = null; for (const c of fn.c || []) if (c[0] <= pc) r = c; return r ? reg(r[1]) + r[2] : 0; }
    // M: rd(adresă, octeți) → Uint8Array, reg(n) → valoarea registrului
    vars(pc, M) {
      const fn = this.fn(pc), o = [], names = new Set(), put = (v, a, global) => { if (names.has(v.n)) return; names.add(v.n); let t; try { t = a === null ? this.val(v.t, M.regb(v.r, v.t.s), M, 0) : this.peek(v.t, a, M, 0); } catch (e) { t = '?'; } o.push({ id: v.n, v: t, global, t: v.t, a }); };
      if (fn) { const cfa = this.cfa(fn, pc, M.reg), fb = fn.fb >= 0 ? M.reg(fn.fb) : cfa; for (const v of (fn.v || []).slice().reverse()) { if (v.hi && !(pc >= v.lo && pc < v.hi)) continue; put(v, !v.l ? v.a : v.r >= 256 ? M.reg(v.r & 255) + v.a : v.r >= 0 ? null : fb + v.a, !v.l); } }
      this.g.forEach(v => put(v, v.a, true)); return o;
    }
    peek(t, a, M, d) {
      if (t.k === 'struct') {
        const F = Object.fromEntries((t.f || []).map(f => [f.n, f])); if (t.t === 'String') { const s = this.str(t, F, a, M); if (s !== null) return s; }
        if (d > 1) return '{…}'; const l = (t.f || []).slice(0, 10).map(f => f.n + ': ' + this.peek(f.t, a + f.a, M, d + 1)); return '{' + l.join(', ') + ((t.f || []).length > 10 ? ', …' : '') + '}';
      }
      if (t.k === 'arr') { if (t.o.k === 'char') return this.text(M.rd(a, Math.min(64, t.n > 0 ? t.n : 64))); const l = []; for (let i = 0; i < Math.min(t.n, 12); i++) l.push(this.peek(t.o, a + i * t.o.s, M, d + 1)); return '{' + l.join(', ') + (t.n > 12 ? ', …' : '') + '}'; }
      return this.val(t, M.rd(a, t.s), M, d);
    }
    text(b) { let n = b.indexOf(0); if (n < 0) n = b.length; return JSON.stringify(new TextDecoder().decode(b.subarray(0, n))); }
    str(t, F, a, M) {
      const w = (q, n) => { const b = M.rd(q, n); let v = 0; for (let i = n - 1; i >= 0; i--) v = v * 256 + b[i]; return v; };
      if (F.buffer && F.len) { const p = w(a + F.buffer.a, F.buffer.t.s), n = w(a + F.len.a, F.len.t.s); return p ? this.text(new Uint8Array([...M.rd(p, Math.min(64, n)), 0])) : '""'; }
      const b = M.rd(a, t.s); if (b.length < 16) return null; const last = b[b.length - 1]; if (last & 0x80) { const n = last & 0x7F; return this.text(new Uint8Array([...b.subarray(0, n), 0])); } const p = w(a, 4), n = w(a + 8, 4); return p ? this.text(new Uint8Array([...M.rd(p, Math.min(64, n)), 0])) : '""'; // String din arduino-esp32
    }
    val(t, b, M, d) {
      const D = new DataView(b.buffer, b.byteOffset, b.length), n = t.s; let u = 0; for (let i = Math.min(n, 6) - 1; i >= 0; i--) u = u * 256 + b[i];
      switch (t.k) { case 'float': { const x = n === 8 ? D.getFloat64(0, true) : D.getFloat32(0, true); return String(+x.toPrecision(6)); } case 'bool': return u ? 'true' : 'false'; case 'uint': return String(u);
        case 'int': return n === 8 ? String(D.getBigInt64(0, true)) : String(u >= 2 ** (8 * n - 1) ? u - 2 ** (8 * n) : u); case 'char': { const c = u > 127 ? u - 256 : u; return c > 31 && c < 127 ? `'${String.fromCharCode(c)}' (${c})` : String(c); }
        case 'enum': return (t.e && t.e[u]) || String(u); case 'ptr': if (u && t.o && t.o.k === 'char' && d < 2) return this.text(M.rd(u, 48)); return u ? '0x' + u.toString(16) : 'null'; } return '?';
    }
  }
  return Dbg;
})();
if (typeof module !== 'undefined') module.exports = Dbg;
