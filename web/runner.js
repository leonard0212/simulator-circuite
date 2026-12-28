// Rulează un proiect fără interfață și verifică cerințe: același motor pentru laboratoare, teme și evaluarea predărilor.
var Runner = (() => {
  const plain = t => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, ''), rx = r => new RegExp(r, 'im');
  const nth = (st, type, i = 0) => st.parts.filter(p => p.type === type)[i];
  // înlocuiește #include "fișier.h" cu textul lui (Uno); map spune din ce fișier vine fiecare linie
  function expand(code, files = {}) { const out = [], map = [], seen = new Set(), go = (t, f) => t.split('\n').forEach((l, i) => { const m = /^\s*#\s*include\s*"([^"]+)"/.exec(l); if (m && files[m[1]] !== undefined) { if (!seen.has(m[1])) { seen.add(m[1]); go(files[m[1]].replace(/^\s*#pragma once.*$/m, ''), m[1]); } return; } out.push(l); map.push([f, i + 1]); }); go(code, ''); for (const f in files) if (/\.cpp$/.test(f)) go(files[f], f); return { code: out.join('\n'), map }; }
  function act(S, st, a, send) { if (a.serial !== undefined) return send(a.serial + '\n'); const p = nth(st, a.part, a.i); if (!p) return; if ('on' in a) p.on = !!a.on; if (a.c) Object.assign(p.c, a.c); if ('key' in a) { if (a.key) p.key = a.key; else delete p.key; } if (a.act) { S.act(p, a.act); return; } S.rewire(); S.dirty = true; }
  const screen = (S, st) => plain(st.parts.map(p => { const d = S.d[p.id]; return d && Array.isArray(d.t) ? d.t.join('\n') : ''; }).join('\n'));
  function cond(S, st, c, h) {
    if (c.serial) return rx(c.serial).test(h.out) || `Monitorul serial nu arată ce trebuie. Ultimul text: „${h.out.trim().split('\n').slice(-1)[0].slice(0, 60)}”.`;
    if ('led' in c) { const p = st.parts.filter(q => q.type === 'led' && (!c.color || q.color === c.color))[c.led]; if (!p) return 'Lipsește LED-ul.'; const i = (S.avg[p.id] || 0) * 1000, on = i > .5; return c.on === undefined || on === !!c.on ? !c.mA || !on || (i >= c.mA[0] && i <= c.mA[1]) || `Prin LED trec ${i.toFixed(1)} mA, trebuie între ${c.mA[0]} și ${c.mA[1]} mA.` : `LED-ul ar trebui să fie ${c.on ? 'aprins' : 'stins'}.`; }
    if (c.i) { const p = nth(st, c.i[0], c.i[1]), k = p && Math.abs(S.avg[p.id + '.i'] || 0) * 1000; return p ? (k >= c.i[2] && k <= c.i[3]) || `Prin ${Circuit.DEF[p.type].n} trec ${k.toFixed(0)} mA, trebuie între ${c.i[2]} și ${c.i[3]} mA.` : `Lipsește piesa ${Circuit.DEF[c.i[0]].n}.`; }
    if (c.freq) { const l = h.rec[c.freq[0]] || [], T = c.span || 2, e = l.filter(x => x[1] && !x[2] && x[0] > S.time - T), f = e.length > 1 ? (e.length - 1) / (e[e.length - 1][0] - e[0][0]) : 0; return (f >= c.freq[1] && f <= c.freq[2]) || `Pe ${c.freq[0]} semnalul are ${f.toFixed(2)} Hz, trebuie între ${c.freq[1]} și ${c.freq[2]} Hz.`; }
    if (c.duty) { const n = c.duty[0], i = S.map.findIndex(m => m && m[0] === n), d = i in S.pwm ? S.pwm[i] / 255 * 100 : S.io[n] === 1 ? 100 : 0; return (d >= c.duty[1] && d <= c.duty[2]) || `Pinul ${n} are factorul de umplere ${d.toFixed(0)}%, trebuie între ${c.duty[1]} și ${c.duty[2]}%.`; }
    if (c.servo) { const v = Object.values(S.servo)[0]; return (v !== undefined && v >= c.servo[0] && v <= c.servo[1]) || `Servomotorul e la ${v === undefined ? 'nicio poziție' : Math.round(v) + '°'}, trebuie între ${c.servo[0]}° și ${c.servo[1]}°.`; }
    if (c.screen) return rx(plain(c.screen)).test(screen(S, st)) || 'Ecranul nu arată textul cerut.';
    if (c.lit) { const n = st.parts.reduce((m, p) => { const b = (S.d[p.id] || {}).b; return Math.max(m, b ? b.reduce((x, v) => x + (v ? 1 : 0), 0) : 0); }, 0); return n >= c.lit || 'Ecranul nu arată nimic sau arată prea puțin. Ai apelat show()?'; }
    if (c.dev) { const p = nth(st, c.dev[0]), v = p && S.dev(p)[c.dev[1]]; return (v >= c.dev[2] && v <= c.dev[3]) || `${c.txt || 'Valoarea'} este ${(+v || 0).toFixed(1)}, trebuie între ${c.dev[2]} și ${c.dev[3]}.`; }
    if (c.net) return S.sock && S.sock.port ? true : 'Serverul web al plăcii nu a pornit.'; if (c.naps) return (S.naps || 0) >= c.naps || 'Placa nu a intrat în somn.'; if (c.pdp) return !!(S.modem && S.modem.pdp) || 'Modemul nu are conexiune de date.';
    return true;
  }
  // rulează scenariul: do = [[t, acțiune]], expect = [[t, condiție, text]]
  async function scenario(state, q, env = {}) {
    const st = JSON.parse(JSON.stringify(state.st)); st.parts.forEach(Parts.init); const bd = st.board || 'uno', was = Circuit.board, h = { out: '', rec: {} }, res = [], evs = [...(q.do || []).map(([t, a]) => ({ t, a })), ...(q.expect || []).map(([t, c, txt]) => ({ t, c, txt }))].sort((a, b) => a.t - b.t || (a.c ? 1 : -1)), end = Math.max(q.t || 0, ...evs.map(e => e.t)) + .05;
    const mots = (S, dt) => st.parts.forEach(p => { const m = Circuit.DEF[p.type].mot; if (m) m(p, S, dt, 0); }), step = (S, dt, send) => { while (evs.length && evs[0].t <= S.time) { const e = evs.shift(); if (e.a) act(S, st, e.a, send); else { S.settle(); const r = cond(S, st, e.c, h); res.push({ ok: r === true, msg: r === true ? '' : r, txt: e.txt }); } } };
    Circuit.use(bd);
    try {
      if (bd === 'bluepill' || bd === 'uno' && state.st.real && env.fw) { // programul adevărat, compilat local
        if (!env.fw) return { err: 'Verificarea pentru STM32 se face în aplicația pentru Windows.' }; const b = await env.fw(state, bd); if (b.err) return b; const bytes = [], S = new (bd === 'uno' ? AvrSim : StmSim)(b.img, st, x => { bytes.push(x); }); S.rec = h.rec; const t0 = performance.now(); let turn = t0;
        try { while (S.time < end) { const w = S.run(.02, 60); mots(S, w); h.out = new TextDecoder().decode(Uint8Array.from(bytes)); step(S, w, t => { S.send(t); }); if (performance.now() - turn > 40) { Circuit.use(was); await new Promise(r => setTimeout(r)); Circuit.use(bd); turn = performance.now(); } if (performance.now() - t0 > 120000) return { err: 'Programul rulează prea greu ca să fie verificat.' }; } } catch (e) { return { err: `Programul s-a oprit${e.line ? ' la linia ' + e.line : ''}: ${e.message}`, out: h.out }; }
        return { res, out: h.out, S };
      }
      if (bd === 'uno') {
        const x = expand(state.code, state.files); let bin; try { bin = Compiler.compile(x.code); } catch (e) { return { err: `Programul nu se compilează${e.line ? `, linia ${(x.map[e.line - 1] || [])[1] || e.line}` : ''}: ${e.message}` }; }
        const S = new Sim(bin, st, b => { h.out += String.fromCharCode(b); }); S.rec = h.rec; let n = 0; const t0 = performance.now();
        try { while (S.time < end) { S.run(.02, 1e9); mots(S, .02); step(S, .02, t => { S.rx += t; }); if (++n % 10 === 0) { Circuit.use(was); await new Promise(r => setTimeout(r)); Circuit.use(bd); } if (performance.now() - t0 > 120000) return { err: 'Programul rulează prea greu ca să fie verificat.' }; } } catch (e) { return { err: `Programul s-a oprit${e.line ? ' la linia ' + e.line : ''}: ${e.message}`, out: h.out }; }
        return { res, out: h.out, S };
      }
      if (bd === 'pico') {
        await PicoSim.load(); let bad = null; const bytes = [], S = new PicoSim(st, state.code, state.files, b => { bytes.push(b); }, e => { bad = e; }), t0 = performance.now(), text = () => { h.out = new TextDecoder().decode(Uint8Array.from(bytes)); }; S.rec = h.rec; let n = 0, turn = performance.now();
        while (!S.ready || S.time < end) { const was2 = S.time; S.run(.02, 200); if (S.ready) { mots(S, S.time - was2); text(); step(S, .02, t => S.send(t.replace(/\n/g, '\r'))); } if (bad) return { err: `Programul s-a oprit${bad.line ? `, ${bad.file ? bad.file + ' ' : ''}linia ${bad.line}` : ''}: ${bad.msg}`, out: h.out }; if (performance.now() - turn > 40) { Circuit.use(was); await new Promise(r => setTimeout(r)); Circuit.use(bd); turn = performance.now(); } if (performance.now() - t0 > 120000) return { err: 'Programul rulează prea greu ca să fie verificat.' }; }
        return { res, out: h.out, S };
      }
      if (!env.esp) return { err: 'Verificarea pentru ESP32 se face în aplicația pentru Windows.' };
      return await env.esp(state, st, S => { S.rec = h.rec; }, (S, send) => { S.run(.02); mots(S, .02); step(S, .02, send); return S.time >= end; }, t => { h.out += t; }, end).then(r => r && r.err ? r : { res, out: h.out, S: r.S });
    } finally { Circuit.use(was); }
  }
  const nodeOf = (st, a) => { if (Array.isArray(a)) { const p = nth(st, a[0], a[1]); return p && Circuit.net(p, a[2]); } return a; };
  async function check(state, c, env) {
    const st = state.st;
    switch (c.k) {
      case 'part': { const n = st.parts.filter(p => p.type === c.type).length; return n >= (c.n || 1) || `Ai ${n} din ${c.n || 1} buc. ${Circuit.DEF[c.type].n}.`; }
      case 'flt': { const n = Circuit.flt(st).length; return !n || (n === 1 ? 'A mai rămas un defect.' : `Au mai rămas ${n} defecte.`); }
      case 'code': { const t = state.code.replace(Circuit.BOARDS[st.board || 'uno'].py ? /#.*/g : /\/\/.*|\/\*[\s\S]*?\*\//g, ''), ok = rx(c.re).test(t) !== !!c.not; return ok || (c.msg || (c.not ? 'Programul folosește ceva ce cerința nu permite.' : 'Programului îi lipsește ceva din cerință.')); }
      case 'run': { const r = await scenario(state, c, env); if (r.err) return r.err; const b = r.res.find(x => !x.ok); return !b || (b.txt ? b.txt + ' ' : '') + b.msg; }
      case 'ac': case 'op': {
        const was = Circuit.board; Circuit.use(st.board); try { const sys = Circuit.system(st, {}, new Set()), r = sys.step(null, 0, 0, true); const n = nodeOf(st, c.at); if (!n) return 'Lipsește o piesă din circuit.'; if (c.k === 'op') { const v = r.volt(n); return (v >= c.v[0] && v <= c.v[1]) || `Măsor ${v.toFixed(2)} V, trebuie între ${c.v[0]} și ${c.v[1]} V.`; }
          if (!sys.gens.length) return 'Lipsește generatorul de semnal.'; const g = sys.gens[0], db = f => { const X = sys.ac(f, p => p === g ? 1 : 0)(n); return 20 * Math.log10(Math.max(1e-9, Math.hypot(...X))); }; const d = db(c.f) - (c.ref ? db(c.ref) : 0); return (d >= c.db[0] && d <= c.db[1]) || `La ${c.f} Hz câștigul este ${d.toFixed(1)} dB, trebuie între ${c.db[0]} și ${c.db[1]} dB.`; } catch (e) { return 'Circuitul nu poate fi calculat.'; } finally { Circuit.use(was); }
      }
    }
    return 'Cerință necunoscută.';
  }
  async function grade(state, checks, env, each) { const o = []; for (const c of checks) { let r; try { r = await check(state, c, env); } catch (e) { r = 'Verificarea a eșuat: ' + e.message; } const x = { ok: r === true, msg: r === true ? '' : r, pts: c.pts || 1, txt: c.txt }; o.push(x); if (each) each(o); } const max = o.reduce((s, x) => s + x.pts, 0), got = o.reduce((s, x) => s + (x.ok ? x.pts : 0), 0); return { list: o, got, max }; }
  // asemănarea a două programe, pe secvențe de cuvinte
  const toks = t => t.replace(/\/\/.*|\/\*[\s\S]*?\*\//g, '').match(/[A-Za-z_]\w*|\d+|[^\s\w]/g) || [], grams = t => { const w = toks(t).map(x => /^[A-Za-z_]/.test(x) && !/^(if|for|while|int|void|float|return|else|digitalWrite|digitalRead|analogRead|analogWrite|pinMode|delay|Serial|print|println|begin|setup|loop)$/.test(x) ? 'v' : x), s = new Set(); for (let i = 0; i + 6 <= w.length; i++) s.add(w.slice(i, i + 6).join(' ')); return s; };
  const alike = (a, b) => { const x = grams(a), y = grams(b); if (x.size < 12 || y.size < 12) return 0; let n = 0; x.forEach(g => { if (y.has(g)) n++; }); return n / Math.min(x.size, y.size); };
  return { expand, scenario, check, grade, alike, nth };
})();
if (typeof module !== 'undefined') module.exports = Runner;
