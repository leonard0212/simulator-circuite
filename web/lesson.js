// Lecția 1: fiecare pas are o verificare automată. O verificare întoarce true sau explicația greșelii.
var Lesson = (() => {
  const G = 'uno.GND', ledOf = c => c.st.parts.filter(p => p.type === 'led');
  const only = (c, k, v) => { const io = {}; for (let i = 0; i < 20; i++) io[i < 14 ? 'D' + i : 'A' + (i - 14)] = 2; io[k] = v; return Circuit.solve(c.st, io, new Set()); };
  // rulează codul elevului pe un procesor separat și notează când se aprinde LED-ul
  function trace(c, secs, pressed) {
    const st = JSON.parse(JSON.stringify(c.st)); st.parts.forEach(p => { if (p.type === 'btn') p.on = !!pressed; });
    const s = new Sim(Compiler.compile(c.code), st, () => {}), ch = [], t0 = performance.now(), id = ledOf(c)[0].id; let was = null, sum = 0, n = 0;
    while (s.time < secs && performance.now() - t0 < 600) { s.run(.005, 600); const i = s.avg[id] || 0, on = i > .001; sum += i; n++; if (on !== was) { if (was !== null) ch.push({ t: s.time, on }); was = on; } }
    return { ch, avg: sum / n, burnt: s.burnt.size > 0, first: was };
  }
  const drive = c => {
    if (!ledOf(c).length) return 'LED-ul lipsește din circuit.'; const p = ledOf(c)[0], r = only(c, 'D13', 1), i = r.cur[p.id];
    if (r.info[p.id].v < -1) return 'LED-ul e montat invers. Rotește-l de două ori: piciorul + spre pinul 13.';
    if (i > .02) return 'Curentul e prea mare. Verifică să treacă prin rezistor și ca acesta să aibă cel puțin 220 Ω.';
    return i > .0008 || 'Circuitul nu e închis de la pinul 13 până la GND.';
  };
  const START = 'void setup() {\n  pinMode(13, OUTPUT);\n}\n\nvoid loop() {\n  // scrie aici\n\n}\n';
  const steps = [
    { t: 'Adaugă un LED pe breadboard. Îl găsești în lista „Adaugă piesă”.', h: 'LED-ul are două picioare. Curentul intră prin cel marcat cu + și iese prin celălalt.', c: c => ledOf(c).length > 0 || '' },
    { t: 'Adaugă un rezistor și leagă-l de LED. Găurile din aceeași coloană (a-e sau f-j) sunt deja legate între ele.', h: 'Pune un capăt al rezistorului în aceeași coloană cu un picior al LED-ului, sau unește-le cu un fir. Rezistorul limitează curentul, ca LED-ul să nu se ardă.',
      c: c => c.st.parts.some(r => { if (r.type !== 'res') return false; const a = Circuit.legs(r).map(l => c.f(l.net)); return a[0] !== a[1] && ledOf(c).some(d => { const b = Circuit.legs(d).map(l => c.f(l.net)); return b[0] !== b[1] && a.some(x => b.includes(x)); }); }) || '' },
    { t: 'Leagă partea dinspre piciorul − al LED-ului la un pin GND de pe placă.', h: 'Atinge o gaură liberă din coloana piciorului −, apoi un pin GND. Dacă rezistorul e pe partea −, leagă capătul lui liber.',
      c: c => ledOf(c).some(d => { const k = c.f(Circuit.legs(d)[1].net), g = c.f(G); return k === g || c.st.parts.some(r => { if (r.type !== 'res') return false; const a = Circuit.legs(r).map(l => c.f(l.net)); return a.includes(k) && a.includes(g) && a[0] !== a[1]; }); }) || '' },
    { t: 'Leagă capătul rămas liber la pinul 13. Pinul va da 5 V când îi cere programul.', h: 'Drumul complet este: pin 13, rezistor, LED, GND. Ordinea rezistorului și a LED-ului nu contează.', c: c => { const d = drive(c), used = c.st.wires.some(w => w.a === 'uno.D13' || w.b === 'uno.D13'); return d === true || (used ? d : ''); } },
    { code: true, t: 'Scrie în loop() un program care face LED-ul să clipească, apoi apasă Rulează.', h: 'digitalWrite(13, HIGH);\ndelay(500);\ndigitalWrite(13, LOW);\ndelay(500);',
      c: c => { const d = drive(c); if (d !== true) return d; const r = trace(c, 4); if (r.burnt) return 'LED-ul s-a ars. Verifică rezistorul.'; if (!r.ch.length) return r.first || r.avg > .0005 ? 'LED-ul e aprins tot timpul sau se schimbă prea repede ca să se vadă. Ai pus câte un delay() după fiecare digitalWrite?' : 'LED-ul nu se aprinde deloc. Ai scris digitalWrite(13, HIGH)?'; return r.ch.length >= 3 || 'LED-ul se schimbă prea rar. Încearcă pauze mai scurte de o secundă.'; } },
    { code: true, t: 'Schimbă timpii: aprins 200 ms, stins 800 ms. Apoi rulează din nou.', h: 'delay() după HIGH stabilește cât stă aprins, iar delay() după LOW cât stă stins.',
      c: c => { const d = drive(c); if (d !== true) return d; const { ch } = trace(c, 4), m = on => { const l = []; for (let i = 1; i < ch.length; i++) if (ch[i - 1].on === on) l.push(ch[i].t - ch[i - 1].t); return l.length ? Math.round(l.reduce((a, b) => a + b) / l.length * 1000) : 0; }, a = m(true), b = m(false); if (!a || !b) return 'Nu văd LED-ul clipind destul de des.'; return Math.abs(a - 200) < 30 && Math.abs(b - 800) < 60 || `Am măsurat aprins ${a} ms și stins ${b} ms.`; } },
    { t: 'Adaugă un buton. Leagă o parte a lui la pinul 2 și cealaltă parte la GND.', h: 'Butonul stă peste canalul din mijloc. Cele două picioare din aceeași coloană sunt legate mereu; apăsarea unește coloana din stânga cu cea din dreapta.',
      c: c => c.st.parts.some((b, i) => { if (b.type !== 'btn') return false; const t = on => { const s = JSON.parse(JSON.stringify(c.st)); s.parts.forEach(p => { if (p.type === 'btn') p.on = false; }); s.parts[i].on = on; const f = Circuit.nets(s); return f('uno.D2') === f(G); }; return !t(false) && t(true); }) ? drive(c) === true || 'Butonul e legat bine, dar atinge și circuitul LED-ului. Mută-l în coloane libere.' : '' },
    { code: true, t: 'Fă LED-ul să lumineze doar cât ții butonul apăsat. Rulează, apoi încearcă-l.', h: 'În setup() adaugă:\npinMode(2, INPUT_PULLUP);\n\nÎn loop() lasă doar:\ndigitalWrite(13, !digitalRead(2));\n\nCu INPUT_PULLUP, pinul citește HIGH când butonul e liber și LOW când e apăsat.',
      c: c => { const d = drive(c); if (d !== true) return d; const a = trace(c, .3, false), b = trace(c, .3, true); if (a.avg > .0005 && b.avg < .0005) return 'Merge invers: LED-ul se stinge la apăsare. Inversează valoarea cu semnul !'; if (a.avg > .0005) return 'LED-ul luminează și când butonul e liber. Ai folosit INPUT_PULLUP pentru pinul 2?'; return b.avg > .0008 || 'LED-ul nu se aprinde când butonul e apăsat. Citești pinul 2 cu digitalRead(2)?'; } }
  ];
  const check = (i, st, code) => { try { return steps[i].c({ st, code, f: Circuit.nets(st) }); } catch (e) { return e instanceof Compiler.SketchError ? `Linia ${e.line}: ${e.message}` : (console.error(e), 'Verificarea nu a mers.'); } };
  return { steps, check, START };
})();
if (typeof module !== 'undefined') module.exports = Lesson;
