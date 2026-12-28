// Depanare pentru MicroPython: înaintea fiecărei instrucțiuni se pune o întrebare către simulator, „mă opresc aici?”.
// Placa răspunde cu valorile variabilelor numai când chiar se oprește, deci programul rămâne aproape la fel de rapid.
var PyDbg = (() => {
  const KW = new Set('and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield True False None self print'.split(' '));
  // liniile logice: [prima linie, ultima linie, spații, text fără șiruri și comentarii]
  function logical(src) {
    const L = src.split('\n'), out = []; let i = 0; while (i < L.length) {
      const a = i, ind = /^[ \t]*/.exec(L[i])[0]; let depth = 0, q = null, t = ''; for (;;) { const s = L[i] + '\n'; let cont = false; for (let j = 0; j < s.length; j++) { const c = s[j]; if (q) { if (c === '\\') { j++; continue; } if (s.startsWith(q, j)) { j += q.length - 1; q = null; t += '""'; } continue; } if (c === '#') break; if (c === '"' || c === "'") { q = s.startsWith(c.repeat(3), j) ? c.repeat(3) : c; j += q.length - 1; continue; } if ('([{'.includes(c)) depth++; if (')]}'.includes(c)) depth--; if (c === '\\' && s[j + 1] === '\n') { cont = true; break; } if (c !== '\n') t += c; } if (q && q.length === 1) q = null; i++; if (!(q || depth > 0 || cont) || i >= L.length) break; }
      if (t.trim()) out.push([a, i - 1, ind.replace(/\t/g, '        ').length, t.trim(), ind]);
    } return out;
  }
  // numele cărora li se dă o valoare într-o linie
  function names(t) {
    const o = [], add = s => (s.match(/[A-Za-z_]\w*/g) || []).forEach(n => { if (!KW.has(n) && n[0] !== '_') o.push(n); }); let m; if ((m = /^(?:async\s+)?for\s+(.+?)\s+in\b/.exec(t))) add(m[1]); if ((m = /^(?:async\s+)?with\b.*?\bas\s+(.+?)\s*:/.exec(t))) add(m[1]);
    if (!/^(if|elif|while|return|assert|def|class|for|with|import|from|async|print)\b/.test(t)) { const p = t.replace(/\([^()]*\)|\[[^\[\]]*\]/g, x => x[0] + x.slice(-1)).split(/(?<![=!<>+\-*\/%&|^:])=(?!=)/); for (const s of p.slice(0, -1)) if (!/[.\[(]/.test(s)) add(s.replace(/:.*$/, '')); else s.split(',').forEach(x => /^\s*\(?\s*[A-Za-z_]\w*\s*\)?\s*$/.test(x) && add(x)); if ((m = /^([A-Za-z_]\w*)\s*(?:[+\-*\/%&|^]|\/\/|\*\*|<<|>>)=/.exec(t))) add(m[1]); } return o;
  }
  // întoarce programul cu întrebări, harta liniilor și liniile unde se poate opri
  function add(src, file) {
    const S = logical(src), L = src.split('\n'), fns = [], at = [], glob = new Set(); S.forEach((s, i) => {
      while (fns.length && s[2] <= fns[fns.length - 1].ind) fns.pop(); const m = /^(?:async\s+)?def\s+(\w+)\s*\((.*)\)/.exec(s[3]), dec = i && S[i - 1][3][0] === '@' && S[i - 1][3]; at[i] = fns[fns.length - 1] || null;
      if (m) { const f = { ind: s[2], n: m[1], v: new Set(), g: new Set(), skip: !!dec && /asm_pio|asm_thumb|native|viper/.test(dec) || !!(at[i] && at[i].skip), up: at[i] }; m[2].split(',').forEach(a => { const x = /^\s*\**([A-Za-z_]\w*)/.exec(a); if (x) f.v.add(x[1]); }); fns.push(f); } else if (/^class\b/.test(s[3])) fns.push({ ind: s[2], n: '', cls: true, v: new Set(), g: new Set(), up: at[i], skip: at[i] && at[i].skip });
      else { const f = at[i], g = /^(?:global|nonlocal)\s+(.+)/.exec(s[3]); if (g) g[1].split(',').forEach(n => f && f.g.add(n.trim())); else if (!f) names(s[3]).forEach(n => glob.add(n)); else if (!f.cls) names(s[3]).forEach(n => f.v.add(n)); }
    });
    const out = [], map = [], stops = new Map(); let k = 0; const push = (t, l) => { out.push(t); map.push(l); };
    push('from __main__ import _d, _v', 1); S.forEach((s, i) => {
      while (k < s[0]) { push(L[k], k + 1); k++; } const f = at[i], prev = i && S[i - 1][3][0] === '@'; if (!(f && (f.skip || f.cls)) && !prev && !/^(else|elif|except|finally|global|nonlocal|case)\b/.test(s[3]) && !/^""$/.test(s[3])) {
        const v = new Map(); if (f) for (let u = f; u; u = u.up) if (!u.cls) u.v.forEach(n => { if (!u.g.has(n) && !v.has(n)) v.set(n, 0); }); glob.forEach(n => { if (!v.has(n)) v.set(n, 1); }); const l = s[0] + 1; stops.set(l, { line: l, file, fn: f ? f.n : '' }); push(`${s[4]}if _d(${file ? '%F' : ''}${l}): _v(${[...v].slice(0, 24).map(([n, g]) => `('${g ? '*' : ''}${n}', lambda: ${n})`).join(', ')})`, l);
      }
      while (k <= s[1]) { push(L[k], k + 1); k++; }
    }); while (k < L.length) { push(L[k], k + 1); k++; } return { code: out.join('\n'), map, stops };
  }
  // tot programul: fișierele primesc numere, 65536 pe fișier
  function all(code, files) {
    const F = [['', code], ...Object.entries(files).filter(([f]) => /\.py$/.test(f))], o = { files: {}, maps: {}, stops: new Map() }; F.forEach(([f, t], i) => { const own = !i || !(typeof PyEx !== 'undefined' && PyEx.L[f] === t), r = own ? add(t, f) : { code: t, map: null, stops: new Map() }; r.code = r.code.replace(/_d\(%F/g, `_d(${i * 65536} + `); if (!i) o.code = r.code; else o.files[f] = r.code; o.maps[f] = r.map; r.stops.forEach((s, l) => o.stops.set(i * 65536 + l, s)); }); return o;
  }
  // hotărârea de oprire, aceeași pentru toate plăcile cu Python; sp = adâncimea apelurilor, mai mic înseamnă mai adânc
  const ctl = {
    ask(n, sp) { const q = this.stopsPy.get(n); if (!q) return false; const k = q.file + ':' + q.line, m = this.mode, same = k === this.from && sp === this.sp1; if (this.bpf.has(k) || m === 'step' || (m === 'next' && sp >= this.sp1) || (m === 'out' && sp > this.sp1)) { this.atq = q; this.sp1 = sp; this.vtx = ''; return true; } void same; return false; },
    stopped() { const t = this.vtx; this.vv1 = t.split('\x02').filter(Boolean).map(x => { const [n, v] = x.split('\x01'); return { id: n.replace(/^\*/, ''), v, global: n[0] === '*' }; }).filter(x => x.v !== undefined && !/^<(function|module|class|generator|bound_method|closure)/.test(x.v)); this.paused = this.atq; this.mode = 'run'; },
    lines() { return new Set([...this.stopsPy.values()].map(q => q.file + ':' + q.line)); }, vars() { return this.vv1 || []; },
    go(mode) { if (!this.paused) return; this.from = this.paused.file + ':' + this.paused.line; this.paused = null; this.mode = mode; }
  };
  return { add, all, ctl, logical };
})();
if (typeof module !== 'undefined') module.exports = PyDbg;
