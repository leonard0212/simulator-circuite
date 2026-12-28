{
  const $ = i => document.getElementById(i), KEY = 'sim-2d3d-v1', phone = () => innerWidth < 900;
  const WIRE = ['#f08a1d', '#e0392b', '#24222b', '#2763d8', '#2f9e4c', '#f5cf25', '#8a43b8', '#ffffff'];
  const DEMO = {
    blink: ['blink', 'int led = 13;\n\nvoid setup() {\n  pinMode(led, OUTPUT);\n  Serial.begin(9600);\n}\n\nvoid loop() {\n  digitalWrite(led, HIGH);\n  Serial.println("aprins");\n  delay(700);\n  digitalWrite(led, LOW);\n  Serial.println("stins");\n  delay(700);\n}\n'],
    sos: ['blink', '// Semnal SOS în cod Morse\nint led = 13;\n\nvoid semnal(int durata) {\n  digitalWrite(led, HIGH);\n  delay(durata);\n  digitalWrite(led, LOW);\n  delay(200);\n}\n\nvoid setup() {\n  pinMode(led, OUTPUT);\n}\n\nvoid loop() {\n  for (int i = 0; i < 3; i++) semnal(200);\n  for (int i = 0; i < 3; i++) semnal(600);\n  for (int i = 0; i < 3; i++) semnal(200);\n  delay(1500);\n}\n'],
    dim: ['dim', '// LED-ul „respiră”: analogWrite dă putere între 0 și 255\nint led = 9;\n\nvoid setup() {\n  pinMode(led, OUTPUT);\n}\n\nvoid loop() {\n  for (int p = 0; p <= 255; p += 5) {\n    analogWrite(led, p);\n    delay(20);\n  }\n  for (int p = 255; p >= 0; p -= 5) {\n    analogWrite(led, p);\n    delay(20);\n  }\n}\n'],
    btn: ['btn', '// Ține apăsat butonul roșu din circuit\nint buton = 2;\nint led = 13;\n\nvoid setup() {\n  pinMode(buton, INPUT_PULLUP);\n  pinMode(led, OUTPUT);\n}\n\nvoid loop() {\n  // cu INPUT_PULLUP, apăsat înseamnă LOW\n  if (digitalRead(buton) == LOW) {\n    digitalWrite(led, HIGH);\n  } else {\n    digitalWrite(led, LOW);\n  }\n}\n'],
    pot: ['pot', '// Potențiometrul reglează luminozitatea\nint led = 9;\n\nvoid setup() {\n  pinMode(led, OUTPUT);\n  Serial.begin(9600);\n}\n\nvoid loop() {\n  int citire = analogRead(A0);   // 0 ... 1023\n  int putere = map(citire, 0, 1023, 0, 255);\n  analogWrite(led, putere);\n  Serial.println(citire);\n  delay(100);\n}\n'],
    servo: ['servo', '// Potențiometrul rotește servomotorul\n#include <Servo.h>\n\nServo motor;\n\nvoid setup() {\n  motor.attach(9);\n  Serial.begin(9600);\n}\n\nvoid loop() {\n  int unghi = map(analogRead(A0), 0, 1023, 0, 180);\n  motor.write(unghi);\n  Serial.println(unghi);\n  delay(100);\n}\n'],
    sonar: ['sonar', '// LED-ul se aprinde când un obiect e la mai puțin de 30 cm\nint trig = 7;\nint echo = 6;\nint led = 13;\n\nvoid setup() {\n  pinMode(trig, OUTPUT);\n  pinMode(echo, INPUT);\n  pinMode(led, OUTPUT);\n  Serial.begin(9600);\n}\n\nvoid loop() {\n  digitalWrite(trig, HIGH);\n  delayMicroseconds(10);\n  digitalWrite(trig, LOW);\n\n  long durata = pulseIn(echo, HIGH);\n  int cm = durata / 58;\n  Serial.print("cm: ");\n  Serial.println(cm);\n\n  digitalWrite(led, cm < 30);\n  delay(200);\n}\n']
  };
  const UI = { on: {}, emit(e) { (this.on[e] || []).forEach(f => { try { f(); } catch (x) { console.error(x); } }); }, when(e, f) { (this.on[e] ||= []).push(f); } };
  const app = { ang: {}, st: Circuit.example(), sel: null, pend: null, target: null, cursor: null, glow: [], dragging: null, badDrop: false, moved: false, running: false, sim: null, wireColor: WIRE[0], led13: 1, desk: '#e6ebef', shade: '#0000002e', dark: false,
    boardLed() { const S = this.sim, off = [0, '#ffb52e']; if (!this.running || !S) return off; if (S.nap) return off; if (Circuit.board === 'esp32s3') { const c = S.rgb, m = c ? Math.max(...c) : 0; return m ? [Math.min(1, .35 + m / 160), '#' + c.map(v => Math.round(v / m * 255).toString(16).padStart(2, '0')).join('')] : off; } if (Circuit.board === 'bluepill') return [S.io.PC13 === 0 ? this.led13 : 0, '#4be37a']; return Circuit.board === 'pico' ? [S.ps[25] === 1 ? this.led13 : (S.pwm[25] || 0) / 255, '#4be37a'] : Circuit.board === 'esp32cam' ? [S.ps[4] === 1 ? 1 : (S.pwm[4] || 0) / 255, '#fff6dc'] : /^esp32(py)?$/.test(Circuit.board) ? [S.io.G2 === 1 ? this.led13 : 0, '#4aa3ff'] : Circuit.board === 'uno' ? [S.io.D13 === 1 ? this.led13 : 0, '#ffb52e'] : off; }, powerLed() { return this.running && Circuit.board !== 'pico' ? 1 : 0; },
    dev(p) { return this.sim && this.sim.d[p.id]; }, on(p) { return !!(this.running && this.sim && this.sim.pw[p.id]); }, angle(p) { const d = Circuit.DEF[p.type]; return this.ang[p.id] ?? (d.rest ? d.rest(p) : 0); },
    lamp(p, k) { const d = Circuit.DEF[p.type]; return d.glow ? d.glow(p, k, this) : [(d.cols && d.cols[k]) || d.col || '#ff3b2f', this.bright(p.id + '.' + k)]; },
    bright(id) { if (!this.running || !this.sim) return 0; const i = this.sim.avg[id] || 0; return Math.min(1, Math.pow(i / .013, .55)); } };
  let files = {}, cur = '', pname = 'Proiect nou'; const main = () => cur ? files[''] : $('code').value;
  const undo = [], redo = []; let bnew = false, bpl = {}, mode = 'both', code = DEMO.blink[1], step = -1, old = false, kind = 'code', bstate, muted = false, lit = {}, last = 0, seen = '', hold = 0, wiredAt = 0, serial = '', full = '', xmap = [], serialDirty = false, slow = 1;

  const load = s => { if (s && s.st && Array.isArray(s.st.parts)) { s.st.parts = s.st.parts.filter(p => Circuit.DEF[p.type]).map(Parts.init); app.st = s.st; kind = s.kind || 'code'; bstate = s.blocks; bnew = true; code = s.code ?? code; files = { ...(s.files || {}) }; cur = ''; pname = s.name || pname; bpl = s.bpl || {}; if (s.mode) mode = s.mode; step = s.step ?? -1; } };
  try { load(JSON.parse(localStorage.getItem(KEY))); } catch (e) { /* fără stocare */ }
  const extra = () => { const o = {}; for (const f in files) if (f) o[f] = f === cur ? $('code').value : files[f]; return o; };
  const keep = () => ({ st: app.st, code: main(), files: extra(), name: pname, bpl, mode, step, kind, blocks: bstate });
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(keep())); } catch (e) { /* fără stocare */ } };
  if (phone() && !localStorage_has()) mode = '2d';
  function localStorage_has() { try { return !!localStorage.getItem(KEY); } catch (e) { return false; } }

  const v2 = new View2D($('c2'), app); let v3 = null;
  try { v3 = new View3D($('c3'), app); } catch (e) { $('no3').hidden = false; }
  const views = v3 ? [v2, v3] : [v2];
  const paint = () => { v2.draw(); if (v3) v3.overlay(); };
  // placa ține de circuit: la schimbare se redesenează pinii în ambele vederi
  function board() { const was = Circuit.board; Circuit.use(app.st.board); $('board').value = Circuit.board; if (was === Circuit.board) return; app.pend = app.target = null; app.glow = []; if (v3) v3.board(); views.forEach(v => v.fitted && v.w && v.fit()); if (Blocks.ws) { const c = Blocks.board(); if (kind === 'blocks' && c) { bfiles(); gencode = c; setCode(c); } } const py = isPy(); document.body.dataset.lang = py ? 'py' : 'c'; tabs(); paintCode(); if (!tool()) $('esp').hidden = true; else espPanel(); UI.emit('board'); }
  // plăcile care au nevoie de compilatorul din aplicația locală: toate, în afară de Pico și de Uno cu compilatorul din pagină
  function tool() { return Circuit.board !== 'pico' && (Circuit.board !== 'uno' || !!app.st.real && LOCAL); } const native = () => Circuit.board === 'bluepill' || Circuit.board === 'uno' && tool();
  // Pico se programează în Python: la trecerea între limbaje se păstrează câte un program pentru fiecare
  const isPy = b => !!Circuit.BOARDS[b || Circuit.board].py, PY0 = '# Program MicroPython\nfrom machine import Pin\nimport time\n\nled = Pin(25, Pin.OUT)      # LED-ul de pe placă\n\nwhile True:\n    led.toggle()\n    time.sleep(0.5)\n', C0 = 'void setup() {\n\n}\n\nvoid loop() {\n\n}\n', alt = {};
  function toBoard(b) {
    if (b === Circuit.board) return; snap(true); if (app.running) stop(); app.sim = null; const lost = () => b === 'esp32cam' && app.st.lost ? ` ESP32-CAM are puțini pini liberi: ${app.st.lost === 1 ? 'un fir nu a avut loc și a fost scos' : app.st.lost + ' fire nu au avut loc și au fost scoase'}.` : ''; const from = Circuit.board, sw = isPy(b) !== isPy(), keepC = { code: main(), files: extra(), st: JSON.parse(cap()).st, b: Circuit.board }, types = app.st.parts.map(p => p.type), q = Circuit.convert({ st: app.st, code: sw || isPy() ? '' : main() }, from, b); if (!sw && isPy()) q.code = PyEx.move(main(), from, b, types); app.st = q.st;
    if (sw) { alt[isPy() ? 'py' : 'c'] = keepC; const o = alt[isPy(b) ? 'py' : 'c'], led = isPy(b) && !o && app.st.wires.some(w => [w.a, w.b].includes(b === 'pico' ? 'uno.G15' : 'uno.G2')) && app.st.parts.some(p => p.type === 'led'); files = { ...(o ? o.files : {}) }; cur = ''; const x = o ? (o.b === b ? o.code : isPy(b) ? PyEx.move(o.code, o.b, b, types) : Circuit.convert({ st: o.st, code: o.code }, o.b, b).code) : led ? PyEx.get('led', b).code : isPy(b) ? (b === 'pico' ? PY0 : PY0.replace('Pin(25,', 'Pin(2, ')) : C0; if (kind === 'code') setCode(x); } else if (kind === 'code') setCode(q.code);
    step = -1; changed(); say(sw && kind === 'blocks' ? (isPy(b) ? `Am mutat firele pe ${Circuit.BOARDS[b].n}. Blocurile rămân aceleași și se traduc acum în Python.` : `Am mutat firele pe ${Circuit.BOARDS[b].n}. Blocurile se traduc din nou în C++.`) : sw ? (isPy(b) ? `Am mutat firele pe ${Circuit.BOARDS[b].n}. Placa se programează în Python; programul Arduino îl găsești când revii la placa dinainte.` : `Am mutat firele pe ${Circuit.BOARDS[b].n}. Programul Python rămâne păstrat.`) : `Am mutat firele și pinii din program pe ${Circuit.BOARDS[b].n}. Verifică-le, apoi apasă Rulează.${lost()}`, 'ok'); hold = performance.now() + 6000;
  }
  function changed(keepSel) { board(); Route.update(app.st); if (!keepSel) app.sel = null; if (app.sim) { app.sim.st = app.st; app.sim.rewire(); wiredAt = app.sim.time; seen = ''; } if (v3) v3.rebuild(); paint(); inspector(); status(); save(); lesson(); foot(); UI.emit('circuit'); $('undo').disabled = !undo.length; $('redo').disabled = !redo.length; }
  const cap = c => JSON.stringify({ st: app.st, code: c ? main() : undefined }), snap = c => { undo.push(cap(c)); if (undo.length > 100) undo.shift(); redo.length = 0; };
  const back = (a, b) => { if (!a.length) return; const s = JSON.parse(a.pop()); b.push(cap(s.code !== undefined)); app.st = s.st; app.st.parts.forEach(Parts.init); app.sel = null; board(); if (s.code !== undefined) setCode(s.code); app.pend = null; app.glow = []; changed(); };
  const select = id => { app.sel = id; if (v3) v3.rebuild(); paint(); inspector(); };
  const item = () => app.st.parts.find(p => p.id === app.sel) || app.st.wires.find(w => w.id === app.sel);

  // ---- alegere comună pentru 2D și 3D: totul se face pe proiecția vederii ----
  function pick(v, x, y, touch, only) {
    const used = Circuit.used(app.st), U = v.unit(v.unproject(x, y)), near = { d: 1e9 }, dist = p => { const q = v.project(p); return Math.hypot(q.x - x, q.y - y); };
    const seg = (a, b) => { a = v.project(a); b = v.project(b); const dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(a.x + dx * t - x, a.y + dy * t - y); };
    for (const p of Circuit.allPins(app.st)) { if (used.has(p.id) || (app.pend && p.id === app.pend.id)) continue; const d = dist(p); if (d < near.d) { near.d = d; near.pin = p; } }
    if (!only) {
      for (const p of app.st.parts) if (!Circuit.isMod(p) && p.type !== 'led' && p.type !== 'res') {
        const D = Circuit.DEF[p.type], e = Draw.extent(D), zs = v === v3 ? [6.5, 5, 4] : [3.35], pad = touch ? 6 / U : 0; if (!D.art) { const L = Circuit.legs(p); if (dist({ x: L.reduce((s, l) => s + l.x, 0) / L.length, y: L.reduce((s, l) => s + l.y, 0) / L.length, z: 4.8 }) < Math.max(U * (p.type === 'btn' ? 1.3 : 1.9), touch ? 14 : 6)) return { part: p }; continue; }
        for (const z of zs) { const q = v.unproject(x, y, z), a = -(p.rot || 0) * Math.PI / 2, X = q.x - p.x, Y = q.y - p.y, lx = X * Math.cos(a) - Y * Math.sin(a), ly = X * Math.sin(a) + Y * Math.cos(a), h = D.art.reduce((m, r) => Math.max(m, 'bc'.includes(r[0]) ? (r[0] === 'b' ? r[6] : r[5]) : 0), 0); if (z - 3.35 <= h + .3 && lx > e[0] - pad && lx < e[2] + pad && ly > e[1] + (D.art ? 0 : 0) - pad && ly < e[3] + pad) return { part: p }; }
      }
      for (const p of app.st.parts) if (p.type === 'led' || p.type === 'res') { const [A, B] = Circuit.legs(p), z = v === v3 ? (p.type === 'led' ? 6.2 : 4.1) : 3.35, m = { x: (A.x + B.x) / 2, y: (A.y + B.y) / 2, z }, f = p.type === 'led' ? 0 : .33, e = s => ({ x: m.x + (B.x - A.x) * f * s, y: m.y + (B.y - A.y) * f * s, z }); const up = t => ({ x: m.x + (B.y - A.y) * t, y: m.y - (B.x - A.x) * t, z }), d = Math.min(p.type === 'led' && v !== v3 ? seg(up(.3), up(1.7)) : seg(e(-1), e(1)), p.type === 'led' && v === v3 ? seg({ ...m, z: 5 }, { ...m, z: 7.5 }) : 1e9); if (d < Math.max(U * (p.type === 'led' ? 1 : .6), touch ? 13 : 5)) return { part: p }; }
      if (near.d < U * .25) return { pin: near.pin }; // atins exact în gaură, chiar dacă trece un fir pe deasupra
      for (const w of app.st.wires) { const pts = Circuit.wirePts(Circuit.find(app.st, w.a), Circuit.find(app.st, w.b), w.id, 26, w.r); let d = 1e9; for (let i = 1; i < pts.length; i++) d = Math.min(d, seg(pts[i - 1], pts[i])); if (d < Math.max(U * .3, touch ? 5 : 3)) return { wire: w }; }
    }
    if (near.d < Math.max(U * .75, touch ? 16 : 7)) return { pin: near.pin };
    if (!only) for (const p of app.st.parts) if (Circuit.isMod(p)) { const D = Circuit.DEF[p.type]; const top = p.type === 'servo' ? 11 : p.type === 'sonar' ? 6 : D.art.reduce((m, r) => Math.max(m, r[0] === 'b' ? r[6] : r[0] === 'c' ? r[5] : r[0] === 's' ? r[4] + r[3] : 0), 1); for (const z of v === v3 ? [10, 8, 6, 4, 2.5, 1] : [0]) { if (z > top + .5) continue; const q = v.unproject(x, y, z); if (q.x > p.x && q.x < p.x + D.w && q.y > p.y && q.y < p.y + D.h) return { part: p, lx: q.x - p.x, ly: q.y - p.y }; } }
    return {};
  }
  const sameNet = p => { if (!p) return []; const f = Circuit.nets(app.st), n = f(p.net), a = Circuit.allPins(app.st).filter(q => f(q.net) === n); return a.length > 1 ? a : []; };

  function bind(v) {
    const cv = v.cv; let down = null, n = 0, multi = false;
    cv.addEventListener('pointerdown', e => {
      n++; if (n > 1) { multi = true; if (app.dragging) drop(false); return; } multi = false; app.moved = false;
      const touch = e.pointerType !== 'mouse', hit = app.pend ? {} : pick(v, e.offsetX, e.offsetY, touch); down = { x: e.offsetX, y: e.offsetY, hit, touch };
      if (hit.part && e.button === 0) { const p = hit.part, at = v.unproject(e.offsetX, e.offsetY); down.grab = { dx: p.x - at.x, dy: p.y - at.y, x: p.x, y: p.y, json: cap() }; app.dragging = p.id; press(p, hit); if (v === v3) v3.ctl.enabled = false; }
      try { cv.setPointerCapture(e.pointerId); } catch (_) { /* nimic */ }
    }, true);
    cv.addEventListener('pointermove', e => {
      const x = e.offsetX, y = e.offsetY; if (down && Math.hypot(x - down.x, y - down.y) > (down.touch ? 9 : 4)) { app.moved = true; release(); }
      if (down && down.grab && app.dragging && app.moved) {
        const p = app.st.parts.find(q => q.id === app.dragging), at = v.unproject(x, y), gx = at.x + down.grab.dx, gy = at.y + down.grab.dy; let best = null, bd = 9;
        if (Circuit.isMod(p)) { best = { x: Math.round(gx), y: Math.round(gy) }; if (!Circuit.fits(app.st, { ...p, ...best })) best = null; }
        else for (const q of Object.values(Circuit.byXY)) { const d = Math.hypot(q.x - gx, q.y - gy); if (d < bd && Circuit.fits(app.st, { ...p, x: q.x, y: q.y })) { bd = d; best = q; } }
        if (best && (best.x !== p.x || best.y !== p.y)) { p.x = best.x; p.y = best.y; if (v3) v3.rebuild(); paint(); }
        return;
      }
      if (down && app.moved && !app.pend) return;
      if (e.pointerType === 'mouse' || app.pend) {
        const h = pick(v, x, y, e.pointerType !== 'mouse', !!app.pend); app.target = h.pin || null; app.cursor = app.pend ? v.unproject(x, y) : null; app.glow = app.pend ? sameNet(app.pend) : sameNet(h.pin); foot(h.pin || null);
        cv.style.cursor = h.part ? 'grab' : h.pin ? 'crosshair' : h.wire ? 'pointer' : 'default'; tip(cv, h, x, y); paint();
      }
    }, true);
    const drop = ok => { release(); const g = down && down.grab; app.dragging = null; if (v3) v3.ctl.enabled = true; if (g && app.moved) { const p = app.st.parts.find(q => q.id === down.hit.part.id); if (ok && (p.x !== g.x || p.y !== g.y)) { undo.push(g.json); redo.length = 0; } else { p.x = g.x; p.y = g.y; } app.sel = p.id; changed(true); } };
    cv.addEventListener('pointerup', e => {
      n = Math.max(0, n - 1); if (!down) return; const d = down;
      if (app.dragging) { drop(true); if (app.moved) { down = null; return; } }
      if (!multi && !app.moved) tap(v, e.offsetX, e.offsetY, d.touch, d.hit); if (n === 0) down = null;
    }, true);
    cv.addEventListener('pointercancel', () => { n = 0; if (app.dragging) drop(false); down = null; }, true);
    cv.addEventListener('pointerleave', () => { if (down) return; $('tip').hidden = true; app.target = app.cursor = null; if (!app.pend) app.glow = []; paint(); });
  }
  // schimbări „pe viu”: buton apăsat, potențiometru rotit, obiect mutat
  function live() { if (app.sim) { app.sim.rewire(); seen = ''; } if (v3) v3.live(); v2.draw(); }
  let pressed = 0; const pkey = p => (Circuit.DEF[p.type].ctl || []).find(c => c.p);
  function press(p, h) { const D = Circuit.DEF[p.type], c = pkey(p); if (p.type === 'btn') { if (p.on) return; p.on = true; app.press = () => { p.on = false; }; } else if (D.hit) { const k = D.hit(p, h.lx, h.ly); if (!k) return; p.key = k; app.press = () => { delete p.key; }; } else if (c) { p.c[c.k] = 1; app.press = () => { p.c[c.k] = 0; }; } else return; pressed = performance.now(); live(); }
  // o atingere scurtă ține piesa apăsată destul cât să o vadă programul
  function release() { const f = app.press; if (!f) return; app.press = null; setTimeout(() => { f(); live(); }, Math.max(0, 140 - (performance.now() - pressed))); }
  function tap(v, x, y, touch, hit) {
    if (UI.probe) { const { pin } = pick(v, x, y, touch, true), f = UI.probe; if (pin) { UI.probe = null; hold = 0; say(''); status(); f(pin); } return; }
    if (app.pend) {
      const { pin } = pick(v, x, y, touch, true);
      if (pin) { snap(); const w = { id: app.st.next++, a: app.pend.id, b: pin.id, color: /GND|T-|B-/.test(app.pend.id + pin.id) ? '#24222b' : /5V|3V3|T\+|B\+/.test(app.pend.id + pin.id) ? '#e0392b' : app.wireColor }; app.st.wires.push(w); app.pend = app.target = app.cursor = null; app.glow = []; app.sel = null; changed(); }
      else { app.pend = app.target = app.cursor = null; app.glow = []; paint(); status(); }
    } else if (hit.part || hit.wire) select((hit.part || hit.wire).id);
    else if (hit.pin) { app.sel = null; app.pend = hit.pin; app.target = null; app.glow = sameNet(hit.pin); if (v3) v3.rebuild(); paint(); inspector(); status(); }
    else select(null);
    $('tip').hidden = true;
  }
  function tip(cv, h, x, y) {
    const t = $('tip'), r = cv.getBoundingClientRect(), s = h.pin ? h.pin.label : h.part ? name(h.part) : ''; t.hidden = !s; if (!s) return; t.textContent = s; t.style.left = Math.min(innerWidth - 120, r.left + x + 14) + 'px'; t.style.top = Math.max(4, r.top + y - 38) + 'px';
  }
  const ohm = o => o >= 1e6 ? (o / 1e6).toLocaleString('ro') + ' MΩ' : o >= 1000 ? (o / 1000).toLocaleString('ro') + ' kΩ' : o + ' Ω', name = p => p.type === 'res' ? 'Rezistor ' + ohm(p.ohm) : p.type === 'led' ? 'LED ' + Circuit.LED[p.color].ro : Circuit.DEF[p.type].n, mA = i => (i * 1000).toLocaleString('ro', { maximumFractionDigits: 1 }) + ' mA';

  // ---- acțiuni ----
  function addPart(type) {
    if (Circuit.DEF[type].pins) {
      const base = Parts.init({ id: app.st.next, type });
      for (let y = 47; y < 88; y++) for (let x = 0; x + Circuit.DEF[type].w <= 34; x++) { const p = { ...base, x, y }; if (Circuit.fits(app.st, p)) { snap(); app.st.next++; app.st.parts.push(p); app.sel = p.id; views.forEach(v => v.fitted && v.fit()); return changed(true); } }
      say('Nu mai e loc pe masă.', 'bad'); hold = performance.now() + 2500; return;
    }
    const base = Parts.init({ type, color: type === 'led' ? ['red', 'green', 'blue', 'yellow'][app.st.parts.filter(p => p.type === 'led').length % 4] : undefined }), ys = type === 'btn' || type === 'ic595' ? [9] : type === 'pot' ? [14, 7] : [7, 8, 6, 5, 9, 14, 13, 15, 12, 16];
    // întâi caută coloane complet libere, ca piesa nouă să nu se lege singură de altceva
    const busy = new Set([...Circuit.used(app.st)].map(i => Circuit.find(app.st, i).net));
    for (const clean of [true, false]) for (const y of ys) for (let x = 2; x < 32; x++) for (const k of [x + 15 > 31 ? x - 14 : x + 15]) { const p = { ...base, c: base.c && { ...base.c }, id: app.st.next, x: k, y: Circuit.BY + y, rot: 0 }; if (Circuit.fits(app.st, p) && !(clean && Circuit.legs(p).some(l => busy.has(l.net)))) { snap(); app.st.next++; app.st.parts.push(p); app.sel = p.id; return changed(true); } }
    say('Nu mai e loc pe breadboard.', 'bad'); hold = performance.now() + 2500;
  }
  function turn() { const p = item(); if (!p || !p.type || Circuit.isMod(p)) return; for (let r = 1; r < 4; r++) for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [4, 0], [-4, 0], [0, 4], [0, -4], [0, 3], [0, -3]]) { const q = { ...p, rot: p.rot + r & 3, x: p.x + dx, y: p.y + dy }; if (Circuit.fits(app.st, q)) { snap(); Object.assign(p, q); return changed(true); } } say('Nu are loc să se rotească aici.', 'bad'); hold = performance.now() + 2500; }
  function del() { if (!item()) return; snap(); app.st.parts = app.st.parts.filter(p => p.id !== app.sel); app.st.wires = app.st.wires.filter(w => w.id !== app.sel && ![w.a, w.b].some(q => q.startsWith('m' + app.sel + '.'))); views.forEach(v => v.fitted && v.fit()); changed(); }
  function inspector() {
    const p = item(), box = $('insp'); box.replaceChildren(); box.hidden = !p; if (!p) return;
    const el = (t, o, ...k) => { const e = Object.assign(document.createElement(t), o); e.append(...k); box.append(e); return e; };
    const set = f => { snap(); f(); changed(true); };
    // valori cu prefixe: 100n, 4,7k, 10 µF
    const si = (l, v, u, min, max, done, focus) => { const w = Object.assign(document.createElement('label'), { className: 'rg' }), i = Object.assign(document.createElement('input'), { className: 'si', value: Chart.SI(v, u), ariaLabel: l, title: 'Poți scrie 100n, 4,7k sau 10µ', autocomplete: 'off' }); if (u !== 'Ω') w.append(l); w.append(i); i.onfocus = () => i.select(); i.onchange = () => { const x = Chart.parse(i.value); if (!(x >= min && x <= max)) { i.classList.add('no'); say(`${l}: scrie o valoare între ${Chart.SI(min, u)} și ${Chart.SI(max, u)}.`, 'warn'); hold2(); return; } i.classList.remove('no'); i.value = Chart.SI(x, u); done(x); }; if (focus) setTimeout(() => i.focus()); return w; };
    el('strong', { textContent: p.type ? name(p) : `Fir ${Circuit.find(app.st, p.a).label} → ${Circuit.find(app.st, p.b).label}` });
    if (p.type === 'res') { const s = el('select', { id: 'ohm', ariaLabel: 'Valoarea rezistorului' }); Circuit.OHMS.forEach(o => s.append(new Option(ohm(o), o, false, o === p.ohm))); if (!Circuit.OHMS.includes(p.ohm)) s.append(new Option(ohm(p.ohm), p.ohm, true, true)); s.append(new Option('Altă valoare…', 'x')); s.onchange = () => { if (s.value !== 'x') return set(() => p.ohm = +s.value); s.replaceWith(si('Valoarea rezistorului', p.ohm, 'Ω', .1, 1e8, v => set(() => p.ohm = v), true)); }; }
    else if (p.type === 'btn') { const b = el('button', { id: 'latch', textContent: 'Ține apăsat', ariaPressed: !!p.on }); b.onclick = () => { p.on = !p.on; live(); b.ariaPressed = p.on; }; }
    else if (p.type && p.type !== 'led') {
      const D = Circuit.DEF[p.type], many = (D.ctl || []).filter(c => !c.t && !c.p).length > 1, hold = (b, on, off) => { const up = () => { off(); live(); b.classList.remove('dn'); }; b.onpointerdown = e => { on(); live(); b.classList.add('dn'); try { b.setPointerCapture(e.pointerId); } catch (_) { /* nimic */ } }; b.onpointerup = b.onpointercancel = up; b.onkeydown = e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { on(); live(); } }; b.onkeyup = up; };
      for (const c of D.ctl || []) {
        if (c.t) { const b = el('button', { className: 'tg', textContent: c.l, ariaPressed: !!p.c[c.k] }); b.onclick = () => { p.c[c.k] = p.c[c.k] ? 0 : 1; b.ariaPressed = !!p.c[c.k]; live(); save(); }; continue; }
        if (c.si) { box.append(si(c.l, p.c[c.k], c.si, c.min, c.max, v => { p.c[c.k] = v; live(); save(); })); continue; }
        if (c.names) { const e = el('select', { ariaLabel: c.l }); c.names.forEach((x, i) => e.append(new Option(x[0].toUpperCase() + x.slice(1), i, false, i === (p.c[c.k] | 0)))); e.onchange = () => { p.c[c.k] = +e.value; live(); save(); }; continue; }
        if (c.p) { hold(el('button', { textContent: c.l }), () => { p.c[c.k] = 1; }, () => { p.c[c.k] = 0; }); continue; }
        const i = Object.assign(document.createElement('input'), { type: 'range', id: 'val' + (c === D.ctl[0] ? '' : '-' + c.k), min: c.min, max: c.max, step: c.st || (c.max - c.min > 20 ? 1 : .1), value: p.c[c.k], ariaLabel: c.l }), o = document.createElement('output'), t = () => o.textContent = (+p.c[c.k]).toLocaleString('ro') + (c.u && !'%°'.includes(c.u[0]) ? ' ' : '') + c.u; t();
        const w = el('label', { className: 'rg' }); if (many || p.type !== 'pot') w.append(c.l); w.append(i, o); i.oninput = () => { p.c[c.k] = +i.value; t(); live(); }; i.onchange = save;
      }
      for (const [k, l] of D.keys || []) hold(el('button', { textContent: l, className: 'ky' }), () => { p.key = k; }, () => { delete p.key; });
      if (D.chat) { const f = el('form', { className: 'chat' }), i = Object.assign(document.createElement('input'), { id: 'say', placeholder: D.chat, ariaLabel: D.chat, autocomplete: 'off' }), o = Object.assign(document.createElement('output'), { id: 'heard' }); f.append(i, Object.assign(document.createElement('button'), { textContent: 'Trimite' }), o); f.onsubmit = e => { e.preventDefault(); if (app.sim && i.value) { D.say(p, i.value, app.sim); i.value = ''; } }; }
      for (const [k, l] of D.acts || []) el('button', { textContent: l, className: 'ky', onclick: () => { if (app.sim) app.sim.act(p, k); else { say('Pornește programul, apoi folosește piesa.', 'warn'); hold2(); } } });
    }
    else { const g = el('span', { className: 'sw' }), list = p.type ? Object.entries(Circuit.LED).map(([k, v]) => [k, v.hex, v.ro]) : WIRE.map(c => [c, c, 'Culoare ' + c]); list.forEach(([k, c, l]) => { const b = document.createElement('button'); b.style.setProperty('--c', c); b.ariaLabel = l; b.ariaPressed = k === p.color; b.onclick = () => set(() => { p.color = k; if (!p.type) app.wireColor = k; }); g.append(b); }); }
    if (p.type) el('button', { textContent: 'Fișa piesei', onclick: () => Dock.T('sheet').pick(p.type) });
    if (p.type && !Circuit.isMod(p)) el('button', { textContent: 'Rotește', onclick: turn });
    el('button', { textContent: 'Șterge', onclick: del }); el('button', { textContent: 'Gata', onclick: () => select(null) });
  }
  const hold2 = () => { hold = performance.now() + 2500; };
  function say(t, k = '') { const s = $('status'); if (s.textContent !== t) s.textContent = t; s.className = k; }
  function status() {
    if (performance.now() < hold) return; if (UI.probe) return say('Atinge gaura sau pinul unde vrei să măsori tensiunea.', 'wire');
    if (app.pend) return say(`Fir din ${app.pend.label}: alege unde se termină. Găurile roz sunt deja legate între ele.`, 'wire');
    if (!app.running) return say('Atinge o gaură ca să începi un fir. Trage piesele ca să le muți, în oricare vedere.');
    if (app.sim.nap) return say(`Placa doarme${app.sim.nap.pin ? ' până se schimbă pinul ' + app.sim.L + app.sim.nap.pin : ''}: ${app.sim.nap.deep ? 'somn adânc' : 'somn ușor'}${app.sim.nap.ms > app.sim.nap.vis ? ', restul timpului e sărit' : ''}.`, 'ok'); if (app.sim.paused) return say(`Oprit la linia ${where(app.sim.paused)[1]}. Folosește butoanele depanatorului.`, 'warn');
    if ((app.sim.esp || app.sim.pico) && !app.sim.ready || app.sim.py && !app.sim.started) return say('Pornesc placa…'); if (app.sim.ended) return say('Programul s-a terminat. Poți scrie comenzi Python în monitorul serial.', 'ok'); const S = app.sim, n = S.now, leds = app.st.parts.filter(p => p.type === 'led');
    if (n.short) return say('Scurtcircuit: plusul ajunge direct la GND. Scoate firul care le leagă.', 'bad');
    const dead = [...S.burnt][0]; if (dead !== undefined) { const p = app.st.parts.find(q => q.id === (typeof dead === 'number' ? dead : +dead.split('.')[0])); if (p) return say(`${name(p)} s-a ars: a trecut prea mult curent. Pune un rezistor în serie și repornește.`, 'bad'); }
    const over = n.src.find(s => s.r === 25 && Math.abs(s.i) > .04); if (over) return say(`Pinul ${over.name} dă ${mA(Math.abs(over.i))}, peste limita de 40 mA. ${app.st.parts.some(p => 'i' in (Circuit.DEF[p.type].mot ? { i: 1 } : {})) ? 'Motoarele se comandă printr-un tranzistor sau driver.' : 'Pune un rezistor mai mare.'}`, 'bad');
    const note = [...S.notes].filter(([, t]) => S.time - t < 1.5).pop(); if (note) return say(note[0], 'warn');
    if (S.slowGen) return say(`Generatorul are ${Chart.SI(S.slowGen, 'Hz')}, prea repede ca să fie urmărit în timpul rulării. Vezi semnalul exact în Unelte, la Analize.`, 'warn');
    if (S.dc5 === 0) { const f0 = Circuit.nets(app.st), at = q => f0(q) === f0('uno.DC5'); if (app.st.wires.some(w => /^uno\.DC5$/.test(w.a) || /^uno\.DC5$/.test(w.b)) && app.st.parts.every(p => !Circuit.DEF[p.type].pw || S.pw[p.id] || at(Circuit.net(p, Circuit.DEF[p.type].pw[0])))) return say('Ieșirea DC5 e oprită acum din program, deci piesele legate la ea nu primesc curent. Se pornește cu PMU.enableDC5().'); }
    for (const p of app.st.parts) if (Circuit.DEF[p.type].pw && !S.pw[p.id] && !Circuit.fltOf(app.st, p.id)) { const w = Circuit.DEF[p.type].pw; return say(`${name(p)}: nu are alimentare. Leagă ${w[0]} la ${w[0] === '3V3' ? (Circuit.board === 'lilygo' ? 'DC1' : '3V3') : { uno: '5V', pico: '3V3 sau VBUS', bluepill: '3V3 sau 5V', esp32cam: '3V3 sau 5V', esp32: '3V3 sau VIN', esp32py: '3V3 sau VIN', esp32s3: '3V3 sau 5V', lilygo: 'DC1 sau VSYS' }[Circuit.board]} și ${w[1]} la GND.`, 'warn'); }
    for (const p of leds) { const m = lit[p.id] || {}; if (m.i > .021) return say(`${name(p)}: ${mA(m.i)}, peste cei 20 mA recomandați. Pune un rezistor mai mare.`, 'warn'); }
    for (const p of leds) { const i = n.info[p.id], m = lit[p.id] || {}; if (i && i.same) return say(`${name(p)} are ambele picioare în aceeași coloană, deci e scurtcircuitat.`, 'warn'); if (m.rev) return say(`${name(p)} e montat invers. Selectează-l și rotește-l de două ori.`, 'warn'); }
    for (const p of app.st.parts) { if (p.type === 'servo') return p.id in goal ? say(`Servomotorul e la ${Math.round(app.ang[p.id] ?? 90)}°.`, 'ok') : say('Servomotorul are alimentare, dar pinul lui SIG nu primește comenzi. Verifică pinul din attach().', 'warn'); if (Circuit.DEF[p.type].mot && (p.id + '.i') in S.avg) { const i = S.avg[p.id + '.i']; if (Math.abs(i) > .002) return say(`${name(p)}: ${mA(Math.abs(i))} în medie${i < 0 ? ', se rotește invers' : ''}.`, 'ok'); } }
    for (const p of leds) { const m = lit[p.id] || {}; if (m.i > .0003) return say(`${name(p)}: ${mA(m.i)} când e aprins. Circuitul e în regulă.`, 'ok'); }
    if (leds.length && S.time - wiredAt < 3) return say('Verific circuitul…');
    if (leds.length && !app.st.scene) return say('Programul rulează, dar prin LED nu trece curent. Urmărește drumul: pin, rezistor, LED, GND.', 'warn');
    say(app.st.parts.length ? 'Programul rulează.' : (app.sim.esp || app.sim.pico || app.sim.stm ? 'Programul rulează. Urmărește monitorul serial; restul e în Unelte, la Placa.' : 'Programul rulează. Adaugă o piesă ca să vezi ceva.'), app.st.parts.length ? 'ok' : '');
  }
  let goal = {};
  function fail(e) {
    const known = e instanceof Compiler.SketchError || e instanceof Sim.RunError, er = $('err'); if (!known) console.error(e);
    hang(); app.running = false; app.sim = null; er.hidden = false; const fl = e.file || (e.line && !e.esp ? where(e.line)[0] : ''); if (e.line && !e.esp) e = Object.assign(Object.create(Object.getPrototypeOf(e)), { line: where(e.line)[1], message: e.message }); if (kind === 'code' && known && e.line && fl !== cur && (fl === '' || files[fl] !== undefined)) openFile(fl); er.textContent = known ? `${fl ? fl + ', ' : ''}${e.line ? `${fl ? 'linia' : 'Linia'} ${e.line}: ` : ''}${e.message}` : 'Codul nu a putut fi compilat.'; errLine = known ? e.line || 0 : 0; paintCode();
    if (phone()) show('code'); if (kind === 'code' && e.line) { const l = $('code').value.split('\n'); $('code').scrollTop = Math.max(0, (e.line - 4) * 24); }
  }
  // ---- ESP32: compilat și emulat de programul local ----
  const LOCAL = location.protocol === 'http:' && /^(127\.0\.0\.1|localhost)$/.test(location.hostname); let sock = null, busy = 0, poll = 0;
  const api = (p, body) => fetch('/api/' + p, body === undefined ? undefined : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(r => r.json());
  const mb = n => (n / 1e6).toLocaleString('ro', { maximumFractionDigits: 0 }) + ' MB';
  async function espPanel() {
    clearTimeout(poll); const bd = Circuit.board, on = tool(), t = (x, b) => { $('espt').textContent = x; $('espb').textContent = b || ''; $('espb').hidden = !b; $('esp').hidden = !on; }; if (!on) { $('esp').hidden = true; return false; }
    if (!LOCAL) { $('espp').hidden = true; if (bd === 'esp32py') { t('Aici poți construi circuitul și scrie programul în Python. Rularea pe ESP32 se face cu aplicația gratuită pentru Windows.'); return false; } t(`Aici poți construi circuitul și scrie programul pentru ${bd === 'bluepill' ? 'STM32' : 'ESP32'}. Rularea se face cu aplicația gratuită pentru Windows, care compilează programul pe calculatorul tău.`); return false; }
    let s; try { s = await api('status?board=' + bd); } catch (e) { $('espp').hidden = true; t('Aplicația s-a închis. Pornește din nou SimulatorESP32.exe și reîncarcă pagina.'); return false; }
    if (bd !== Circuit.board) return false; if (s.ready) { $('esp').hidden = true; return true; } $('espp').hidden = !s.busy;
    if (s.busy) { $('espp').value = s.total ? 100 * s.done / s.total : 0; t(`${s.step}. ${mb(s.done)} din ${mb(s.total)}. Poți lucra între timp cu Arduino Uno.`); poll = setTimeout(async () => { if (await espPanel()) { say('Placa e gata de folosit. Apasă Rulează.', 'ok'); hold2(); } }, 700); }
    else t(`${s.error ? 'Instalarea s-a oprit: ' + s.error + '. Reia de unde a rămas.' : bd === 'uno' ? 'Pentru bibliotecile originale e nevoie de compilatorul avr-gcc.' : bd === 'bluepill' ? 'Pentru această placă e nevoie de compilatorul GCC pentru ARM.' : bd === 'esp32py' ? 'Pentru această placă e nevoie de emulatorul oficial Espressif.' : 'Pentru această placă e nevoie de compilatorul și emulatorul oficial Espressif.'} Se descarcă ${mb(s.size)}, o singură dată, în ${s.folder}. După instalare ocupă de aproximativ patru ori mai mult.`, s.error ? 'Încearcă din nou' : 'Descarcă și instalează');
    return false;
  }
  $('espb').onclick = async () => { try { await api('install?board=' + Circuit.board, {}); } catch (e) { /* espPanel arată motivul */ } setTimeout(espPanel, 200); };
  async function runEsp() {
    if (!(await espPanel())) { if (phone()) show('code'); return; } const me = ++busy; hang(); app.running = false; app.sim = null; sound(null); if (v3) v3.rebuild(); paint(); say(`Compilez programul pentru ${Circuit.BOARDS[Circuit.board].n}…`); hold = performance.now() + 60000; serial = ''; $('serial').textContent = ''; $('run').textContent = 'Compilez…'; $('info').textContent = ''; let b;
    try { b = await api('build', { code: main(), files: extra(), board: Circuit.board, debug: Object.values(bpl).some(l => l.length) }); } catch (e) { b = { ok: false, problem: { line: 0, msg: 'Aplicația locală nu răspunde. Pornește din nou SimulatorESP32.exe.' } }; } if (me !== busy) return; hold = 0; if (b.install) { btn(); return espPanel(); }
    if (!b.ok) { fail(Object.assign(new Sim.RunError(b.problem.msg, b.problem.line), { esp: true, file: b.problem.file })); $('err').title = b.problem.raw || ''; return btn(); }
    $('info').textContent = `${Math.round(b.size / 1024)} KB, compilat în ${(b.ms / 1000).toLocaleString('ro', { maximumFractionDigits: 1 })} s`; lit = {}; wiredAt = 0; seen = ''; slow = 1;
    const w = sock = new WebSocket(`ws://${location.host}/ws?id=${b.id}&board=${Circuit.board}${b.debug ? '&dbg=1' : ''}`), tx = (k, t) => { if (w.readyState === 1) w.send(Uint8Array.from(k + t, c => c.charCodeAt(0))); }; w.binaryType = 'arraybuffer';
    const S = app.sim = new EspSim(app.st, t => tx('B', t), null, u => w.readyState === 1 && w.send(u)); S.sock.lan = !!app.lan; S.sock.onport = () => UI.emit('net'); S.photo = UI.photo; if (UI.rec) S.rec = UI.rec(); S.http = q => api('http', q); S.send = t => tx('S', String.fromCharCode(...new TextEncoder().encode(t))); app.running = true; old = false; last = performance.now(); if (b.debug) { S.debug(b.debug, t => { if (w.readyState === 1) w.send(new TextEncoder().encode(t)); }); w.onopen = () => { S.first = true; setBps(); S.first = false; }; }
    w.onmessage = e => { if (w !== sock) return; if (typeof e.data === 'string') { if (e.data[0] === 'G') return void S.gdb(e.data.slice(1)); if (e.data[0] === 'X') { fail(Object.assign(new Sim.RunError(e.data.slice(1), 0), { esp: true })); btn(); } return; } const u = new Uint8Array(e.data); let t = ''; for (let i = 1; i < u.length; i += 8192) t += String.fromCharCode(...u.subarray(i, i + 8192)); if (u[0] === 66) safe(() => S.data(t)); else if (u[0] === 83) { serial += t; full += t; if (full.length > 2e5) full = full.slice(-1e5); serialDirty = true; } else S.sock.recv(u); };
    w.onclose = () => { if (w === sock && app.running && app.sim === S) { stop(); say('Emulatorul s-a oprit.', 'warn'); hold2(); } }; btn();
  }
  function hang() { const w = sock; sock = null; if (w) w.close(); }
  function run() {
    $('err').hidden = true; errLine = 0; paintCode(); audio(); full = ''; if (Circuit.board === 'esp32py') return void runEspPy(false); if (isPy()) return void runPico(); if (native()) return void runFw(); if (Circuit.board !== 'uno') return void runEsp();
    try {
      const X = Runner.expand(main(), extra()); xmap = X.map; const bin = Compiler.compile(X.code); serial = ''; $('serial').textContent = ''; lit = {}; wiredAt = 0; seen = '';
      app.sim = new Sim(bin, app.st, b => { serial += String.fromCharCode(b); full += String.fromCharCode(b); if (full.length > 2e5) full = full.slice(-1e5); serialDirty = true; }); if (UI.rec) app.sim.rec = UI.rec(); setBps(); app.running = true; last = performance.now(); old = false; if (step >= 0 && Lesson.steps[step] && Lesson.steps[step].code) lesson(true);
      $('info').textContent = `${(bin.bytes / 1024).toLocaleString('ro', { maximumFractionDigits: 1 })} KB cod, ${bin.ram} B RAM`;
    } catch (e) { fail(e); if (LOCAL && e instanceof Compiler.SketchError) $('err').append(' ', Object.assign(document.createElement('button'), { textContent: 'Rulează cu bibliotecile originale', onclick: () => { app.st.real = true; save(); UI.emit('board'); run(); } })); }
    btn();
  }
  // ESP32 cu MicroPython: nimic de compilat, programul ajunge pe placa emulată prin portul serial
  async function runEspPy(again) {
    if (!(await espPanel())) { btn(); if (phone()) show('code'); return; } const me = ++busy; hang(); if (app.sim && app.sim.keep) app.sim.keep(); app.running = false; sound(null); hold = 0; serial = ''; $('serial').textContent = ''; lit = {}; wiredAt = 0; seen = ''; slow = 1; old = false;
    const w = sock = new WebSocket(`ws://${location.host}/ws?id=0000000000000000&board=esp32py`), tx = k => t => { if (w.readyState === 1) w.send(Uint8Array.from(k + t, c => c.charCodeAt(0))); }; w.binaryType = 'arraybuffer';
    const S = app.sim = new EspPy(app.st, tx('B'), tx('S'), main(), extra(), put, e => { const er = Object.assign(new Sim.RunError(e.msg, e.line), { esp: true, file: e.file }); setTimeout(() => { if (me !== busy) return; fail(er); $('err').title = e.raw; btn(); }); }, u => w.readyState === 1 && w.send(u), Object.values(bpl).some(l => l.length)); S.sock.lan = !!app.lan; S.sock.onport = () => UI.emit('net'); if (UI.rec) S.rec = UI.rec(); S.http = q => api('http', q); if (S.bpf) { setBps(); S.onstart = setBps; } app.running = true; last = performance.now(); $('info').textContent = 'MicroPython 1.24';
    w.onmessage = e => { if (w !== sock) return; if (typeof e.data === 'string') { if (e.data[0] === 'X') { fail(Object.assign(new Sim.RunError(e.data.slice(1), 0), { esp: true })); btn(); } return; } const u = new Uint8Array(e.data); let t = ''; for (let i = 1; i < u.length; i += 8192) t += String.fromCharCode(...u.subarray(i, i + 8192)); if (u[0] === 66) safe(() => S.data(t)); else if (u[0] === 83) safe(() => S.serial(t)); else S.sock.recv(u); };
    // o memorie rămasă stricată după o oprire bruscă blochează placa la primul fișier: se șterge și se pornește din nou
    let last1 = ''; const guard = setInterval(async () => { if (w !== sock || S.started) return clearInterval(guard); const k = S.phase + S.i + S.rb.length; if (S.phase === 'boot' || k !== last1) { last1 = k; S.stall = 0; return; } if (++S.stall > 6) { clearInterval(guard); if (again) return; stop(); await new Promise(r => setTimeout(r, 1800)); await api('erase?board=esp32py', {}); say('Memoria plăcii era stricată și a fost ștearsă. Pornesc din nou.', 'warn'); hold2(); runEspPy(true); } }, 1000); S.stall = 0;
    w.onclose = () => { if (w === sock && app.running && app.sim === S) { stop(); say('Emulatorul s-a oprit.', 'warn'); hold2(); } }; btn();
  }
  // Uno cu bibliotecile originale și STM32: programul adevărat, compilat local și rulat instrucțiune cu instrucțiune în pagină
  async function runFw() {
    if (!(await espPanel())) { btn(); if (phone()) show('code'); return; } const me = ++busy, bd = Circuit.board, dbgOn = Object.values(bpl).some(l => l.length); hang(); if (app.sim && app.sim.keep) app.sim.keep(); app.running = false; app.sim = null; sound(null); if (v3) v3.rebuild(); paint(); say(`Compilez programul pentru ${Circuit.BOARDS[bd].n}…`); hold = performance.now() + 60000; serial = ''; $('serial').textContent = ''; $('run').textContent = 'Compilez…'; $('info').textContent = ''; let b;
    try { b = await api('firmware', { code: main(), files: extra(), board: bd, debug: dbgOn }); } catch (e) { b = { ok: false, problem: { line: 0, msg: 'Aplicația locală nu răspunde. Pornește din nou SimulatorESP32.exe.' } }; } if (me !== busy) return; hold = 0; if (b.install) { btn(); return espPanel(); }
    if (!b.ok) { fail(Object.assign(new Sim.RunError(b.problem.msg, b.problem.line), { esp: true, file: b.problem.file })); $('err').title = b.problem.raw || ''; return btn(); }
    lit = {}; wiredAt = 0; seen = ''; slow = 1; old = false; const img = Uint8Array.from(atob(b.parts[0].data), c => c.charCodeAt(0)), S = app.sim = new (bd === 'uno' ? AvrSim : StmSim)(img, app.st, put); if (b.debug) { S.debug(b.debug); setBps(); } if (UI.rec) S.rec = UI.rec(); app.running = true; last = performance.now(); if (step >= 0 && Lesson.steps[step] && Lesson.steps[step].code) lesson(true);
    $('info').textContent = `${(b.size / 1024).toLocaleString('ro', { maximumFractionDigits: 1 })} KB${(b.libs || []).length ? ', ' + b.libs.map(x => x.split('.').pop()).join(', ') : ''}`; btn();
  }
  const put = b => { serial += String.fromCharCode(b); full += String.fromCharCode(b); if (full.length > 2e5) full = full.slice(-1e5); serialDirty = true; };
  async function runPico() {
    const me = ++busy; hang(); if (app.sim && app.sim.keep) app.sim.keep(); app.running = false; app.sim = null; sound(null); $('esp').hidden = true; if (typeof PicoLib === 'undefined') { say('Încarc emulatorul pentru Pico…'); $('run').textContent = 'Încarc…'; }
    try { await PicoSim.load(); } catch (e) { fail(Object.assign(new Sim.RunError(e.message, 0), { esp: true })); return btn(); } if (me !== busy || !isPy()) return; hold = 0; serial = ''; $('serial').textContent = ''; lit = {}; wiredAt = 0; seen = ''; slow = 1; old = false;
    app.sim = new PicoSim(app.st, main(), extra(), b => { serial += String.fromCharCode(b); full += String.fromCharCode(b); if (full.length > 2e5) full = full.slice(-1e5); serialDirty = true; }, e => { const er = Object.assign(new Sim.RunError(e.msg, e.line), { esp: true, file: e.file }); setTimeout(() => { if (me !== busy) return; app.sim.keep(); fail(er); $('err').title = e.raw; btn(); }); }, Object.values(bpl).some(l => l.length)); setBps();
    if (UI.rec) app.sim.rec = UI.rec(); app.running = true; last = performance.now(); $('info').textContent = 'MicroPython 1.24'; btn();
  }
  function stop() { if (app.sim && app.sim.keep) app.sim.keep(); busy++; hang(); app.running = false; app.sim = null; sound(null); dbg(); btn(); UI.emit('stop'); }
  function btn() { $('run').textContent = app.running ? 'Oprește' : 'Rulează'; $('run').classList.toggle('on', app.running); if (v3) v3.rebuild(); paint(); status(); UI.emit('run'); }
  function frame(t) {
    requestAnimationFrame(frame);
    if (app.running) {
      const dt = Math.min(.05, (t - last) / 1000); last = t;
      if (dt > 0) {
        const S = app.sim; if (S.paused) { if (pausedAt !== S.paused) { pausedAt = S.paused; dbg(); status(); v2.draw(); } } else { if (pausedAt) { pausedAt = null; dbg(); } } const b0 = S.burnt.size, got = safe(() => S.run(dt)); if (got === null) return; if (UI.onframe) UI.onframe(S); slow = slow * .95 + .05 * got / dt;
        for (const p of app.st.parts) if (p.type === 'led') { const m = lit[p.id] ||= { i: 0 }; if (!S.cache.size) continue; m.i = Math.max(0, ...[...S.cache.values()].map(r => r.cur[p.id] || 0)); m.rev = S.time - wiredAt > 3 && m.i < 1e-4 && [...S.cache.values()].some(r => r.info[p.id] && r.info[p.id].v < -1.2); }
        if (S.burnt.size !== b0 && v3) v3.rebuild(); goal = {}; let f = null; for (const p of app.st.parts) if (p.type === 'servo') {
          f ||= Circuit.nets(app.st); const pin = Object.keys(S.servo).find(n => S.map[n] && f('uno.' + S.map[n][0]) === f(Circuit.net(p, 'SIG'))); if (pin === undefined || !Circuit.powered(app.st, p, f)) continue;
          const g = goal[p.id] = S.servo[pin], a = app.ang[p.id] ?? 90; app.ang[p.id] = Math.abs(g - a) < .1 ? g : a + Math.max(-600 * dt, Math.min(600 * dt, g - a)); 
        }
        for (const p of app.st.parts) { const m = Circuit.DEF[p.type].mot; if (m) app.ang[p.id] = m(p, S, dt, app.ang[p.id] || 0); }
        sound(S);
        const k = JSON.stringify([Object.entries(S.avg).map(([q, v]) => /\D/.test(q) ? v.toFixed(3) : 0), Object.values(S.d).map(d => [d.ver, d.k]), Object.values(S.now.cs), app.ang, app.boardLed(), app.st.parts.map(p => app.bright(p.id).toFixed(2))]); if (k !== seen) { seen = k; v2.draw(); if (v3) { v3.live(); v3.light(); } }
      }
      if (serialDirty) { serialDirty = false; serial = serial.slice(-4000); $('serial').textContent = new TextDecoder().decode(Uint8Array.from(serial, c => c.charCodeAt(0))); $('serial').scrollTop = 1e6; if (!$('plot').hidden) plot(); }
      if (!((frame.n = (frame.n || 0) + 1) % 12)) { status(); UI.emit('tick'); const h = $('heard'), q = item(); if (h && q) { const l = ((app.sim.d[q.id] || {}).log || '').trim().split('\r\n').pop(); h.textContent = l ? 'Placa: ' + l : ''; } $('clock').textContent = `${app.sim.time.toFixed(1).replace('.', ',')} s` + (slow < .9 && !app.sim.esp ? `, viteză ${Math.round(slow * 100)}%` : ''); }
    }
    if (v3 && Scene.tick(t, UI)) { v3.dirty = true; v3.dim(Scene.w.sun); } else if (v3) v3.dim(); $('fit2').hidden = v2.fitted; if (v3) { $('fit3').hidden = v3.fitted; if (v3.cv.offsetParent) v3.draw(); }
  }
  // ---- lecția ----
  function lesson(ran) {
    const box = $('lesson'), n = Lesson.steps.length; box.hidden = step < 0; $('start').hidden = step >= 0; if (step < 0) return;
    let msg = '', from = step;
    while (step < n) { const s = Lesson.steps[step]; if (s.code && !ran) break; const r = Lesson.check(step, app.st, main()); if (r === true) { step++; ran = false; } else { msg = r; break; } }
    if (step !== from) { $('hint').hidden = true; msg = 'ok'; save(); }
    if (step >= n) { $('lt').textContent = 'Lecția 1 e gata'; $('lx').textContent = 'Ai construit un circuit cu LED și buton și l-ai controlat din cod. Continuă liber: schimbă programul sau adaugă piese.'; $('lm').textContent = ''; $('ask').hidden = $('hint').hidden = true; $('lp').value = n; $('quit').textContent = 'Închide'; return; }
    $('ask').hidden = false; $('quit').textContent = 'Ieși'; $('lp').max = n; $('lp').value = step; $('lt').textContent = `Lecția 1, pasul ${step + 1} din ${n}`; $('lx').textContent = Lesson.steps[step].t; $('hint').textContent = Lesson.steps[step].h;
    if (msg || step !== from) { $('lm').textContent = msg === 'ok' ? `Corect! Pasul ${step} e gata.` : msg; $('lm').className = msg === 'ok' ? 'ok' : 'bad'; } else if (!Lesson.steps[step].code && $('lm').className === 'bad') $('lm').textContent = '';
  }
  $('start').onclick = () => { snap(true); stop(); app.st = { next: 1, parts: [], wires: [] }; app.pend = null; app.ang = {}; setKind('code'); setCode(Lesson.START); step = 0; $('lm').textContent = ''; $('hint').hidden = true; if (phone()) show('2d'); views.forEach(v => v.fit()); changed(); };
  $('quit').onclick = () => { step = -1; lesson(); save(); }; $('ask').onclick = () => { $('hint').hidden = !$('hint').hidden; };
  // ---- sunet ----
  let ac = null, osc = null, gain = null;
  function audio() { if (ac || !app.st.parts.some(p => p.type === 'buz')) return; try { ac = new AudioContext(); osc = ac.createOscillator(); osc.type = 'square'; gain = ac.createGain(); gain.gain.value = 0; osc.connect(gain).connect(ac.destination); osc.start(); } catch (e) { ac = null; } }
  function sound(S) { const bz = app.st.parts.find(p => p.type === 'buz'); $('mute').hidden = !bz; if (!ac) return; let f = 0; if (bz && S && app.running) { const N = q => S.f(Circuit.net(bz, q)), pin = Object.keys(S.tones).find(p => S.map[p] && S.f('uno.' + S.map[p][0]) === N('+')); if (pin !== undefined && N('−') === S.f('uno.GND')) f = S.tones[pin].f; else if (Math.abs(S.volt(Circuit.net(bz, '+')) - S.volt(Circuit.net(bz, '−'))) > 2.5) f = 2300; } if (f) osc.frequency.setValueAtTime(Math.min(12000, f), ac.currentTime); gain.gain.setTargetAtTime(f && !muted ? .035 : 0, ac.currentTime, .004); }
  const safe = f => { try { return f(); } catch (e) { fail(e); btn(); return null; } };

  // ---- editorul de cod: culori, numere de linii, indentare ----
  let errLine = 0; const esc = t => t.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  const KW = new Set('void int long float double bool boolean byte char String unsigned const static volatile struct enum if else for while do switch case default break continue return true false HIGH LOW INPUT OUTPUT INPUT_PULLUP LED_BUILTIN uint8_t uint16_t uint32_t int8_t int16_t int32_t PROGMEM sizeof'.split(' ')), FN = new Set(['setup', 'loop', 'pinMode', 'digitalWrite', 'digitalRead', 'analogWrite', 'analogRead', 'delay', 'delayMicroseconds', 'attachInterrupt', 'pulseIn', 'shiftOut', 'Serial', 'Wire', ...Object.keys(Libs.fn), ...Object.keys(Libs.classes)]);
  const PK = new Set('and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield True False None'.split(' ')), PF = new Set('print range len int float str list dict tuple set bytes bytearray abs min max sum round sorted enumerate zip open input ord chr hex divmod isinstance Pin ADC PWM I2C SoftI2C SPI UART Timer RTC time machine sleep sleep_ms sleep_us ticks_ms ticks_us ticks_diff neopixel dht'.split(' '));
  function paintCode() {
    const v = $('code').value; $('hl').innerHTML = (isPy() ? v.replace(/#[^\n]*|(?:[bfr]?)(?:"""[\s\S]*?(?:"""|$)|"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?)|@\w[\w.]*|\b\d[\w.]*|[A-Za-z_]\w*|[^]/g, t => { const c = t[0] === '#' ? 'c' : /^[bfr]?["']/.test(t) ? 's' : t[0] === '@' ? 'p' : /^\d/.test(t) ? 'n' : PK.has(t) ? 'k' : PF.has(t) ? 'f' : ''; return c ? `<i class="${c}">${esc(t)}</i>` : esc(t); }) : v.replace(/\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$)|"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?|^[ \t]*#[^\n]*|\b\d[\w.]*|[A-Za-z_]\w*|[^]/gm, t => { const c = /^\/[\/*]/.test(t) ? 'c' : /^["']/.test(t) ? 's' : /^\s*#/.test(t) ? 'p' : /^\d/.test(t) ? 'n' : KW.has(t) ? 'k' : FN.has(t) ? 'f' : ''; return c ? `<i class="${c}">${esc(t)}</i>` : esc(t); }) )+ '\n';
    const n = v.split('\n').length, bp = new Set(bpl[cur] || []), P = app.sim && app.sim.paused ? where(app.sim.paused) : null, pl = P && P[0] === cur ? P[1] : 0; $('ln').innerHTML = Array.from({ length: n }, (_, i) => i + 1 === errLine ? `<b>${i + 1}</b>` : bp.has(i + 1) ? `<u>${i + 1}</u>` : i + 1).join('\n'); $('pc').hidden = !pl; $('pc').style.top = 12 + 24 * (pl - 1) + 'px'; scrollCode();
  }
  const scrollCode = () => { const c = $('code'); $('hl').style.transform = `translate(${-c.scrollLeft}px,${-c.scrollTop}px)`; $('ln').style.transform = $('pc').style.transform = `translateY(${-c.scrollTop}px)`; };
  const setCode = t => { if (cur) { cur = ''; delete files['']; } tabs();  $('code').value = t; $('code').scrollLeft = 0; errLine = 0; paintCode(); };
  function format() { let d = 0; setCode($('code').value.split('\n').map(l => { const t = l.trim(), q = t.replace(/"(\\.|[^"])*"|'(\\.|[^'])*'|\/\/.*/g, ''), a = (q.match(/^[}\])]+/) || [''])[0].length; const ind = Math.max(0, d - a - (/^(case\b|default\s*:)/.test(q) ? 0 : 0)); d = Math.max(0, d + (q.match(/[{(\[]/g) || []).length - (q.match(/[})\]]/g) || []).length); return t ? '  '.repeat(ind) + t : ''; }).join('\n')); edited(); }
  const edited = () => { save(); $('err').hidden = true; if (errLine) errLine = 0; paintCode(); if (app.running) { $('info').textContent = 'Cod modificat'; old = true; $('run').textContent = 'Repornește'; } };

  // ---- fișiere suplimentare: .h și .cpp ----
  function tabs() { const b = $('tabs'), l = Object.keys(files).filter(f => f); b.hidden = !l.length || kind === 'blocks'; b.replaceChildren(...['', ...l].map(f => Object.assign(document.createElement('button'), { textContent: f || (isPy() ? 'main.py' : 'program.ino'), ariaPressed: f === cur, onclick: () => openFile(f) }))); }
  function openFile(f) { if (f === cur) return; files[cur] = $('code').value; $('code').value = files[f] ?? ''; cur = f; if (!cur) delete files['']; errLine = 0; $('code').scrollTop = 0; paintCode(); tabs(); }
  function addFile(f, t = '') { files[f] = t; tabs(); openFile(f); edited(); } function dropFile(f) { if (f === cur) openFile(''); delete files[f]; delete bpl[f]; tabs(); edited(); }

  // ---- depanator ----
  let pausedAt = null; const where = l => typeof l === 'object' ? l.file !== undefined ? [l.file, l.line] : where(l.line) : (Circuit.board === 'uno' && xmap[l - 1]) || ['', l], fnName = P => typeof P.fn === 'object' ? P.fn && P.fn.n : P.fn;
  function setBps() { const S = app.sim; if (S && S.bpf) { S.bpf.clear(); const ok = S.lines ? S.lines() : new Set([...S.stopAt.values()].map(q => q.file + ':' + q.line)); for (const f in bpl) for (const l of bpl[f]) for (let k = l; k < l + 9; k++) if (ok.has(f + ':' + k)) { S.bpf.add(f + ':' + k); break; } if (S.bpsync) S.bpsync(S.first); return; } if (!S || !S.bps) return; S.bps.clear(); const ok = new Set([...S.stops.values()].map(q => q.line)); xmap.forEach(([f, l], i) => { if ((bpl[f] || []).includes(l)) for (let k = i + 1; k < i + 9 && k <= xmap.length; k++) if (ok.has(k)) { S.bps.add(k); break; } }); }
  function toggleBp(l) { const a = bpl[cur] ||= []; const i = a.indexOf(l); i < 0 ? a.push(l) : a.splice(i, 1); if (!a.length) delete bpl[cur]; setBps(); paintCode(); dbg(); save(); }
  function dbg() {
    const S = app.sim && app.sim.go ? app.sim : null, P = app.running && S && S.paused, any = Object.keys(bpl).length > 0; $('dbg').hidden = kind === 'blocks' || !(any || P); if (P && kind === 'code') { const [f, l] = where(P); if (f !== cur && (f === '' || files[f] !== undefined)) openFile(f); const y = (l - 1) * 24, c = $('code'); if (y < c.scrollTop + 24 || y > c.scrollTop + c.clientHeight - 60) c.scrollTop = Math.max(0, y - c.clientHeight / 3); if (phone() && mode !== 'code') show('code'); } paintCode();
    ['dgo', 'dstep', 'dnext', 'dout'].forEach(i => { $(i).disabled = !P; }); $('dmsg').textContent = P ? `Oprit la linia ${where(P)[1]}${fnName(P) ? ', în ' + fnName(P) + '()' : ''}` : app.running && !(app.sim.bpf || app.sim.bps) ? 'Repornește programul ca să se oprească la liniile marcate.' : app.running ? 'Programul rulează până la prima linie marcată.' : 'Apasă Rulează. Programul se oprește la liniile marcate.';
    $('dvars').hidden = !P; if (P) { const V = S.vars(); $('dvars').replaceChildren(...V.map(v => { const r = document.createElement('tr'), t = String(v.v); r.append(Object.assign(document.createElement('td'), { textContent: v.id }), Object.assign(document.createElement('td'), { textContent: t }), Object.assign(document.createElement('td'), { textContent: v.global ? 'globală' : 'locală' })); if (dbg.was && dbg.was[v.id] !== undefined && dbg.was[v.id] !== t) r.className = 'chg'; return r; })); dbg.was = Object.fromEntries(V.map(v => [v.id, String(v.v)])); if (!V.length) $('dvars').textContent = 'Nicio variabilă aici.'; } else if (!app.running) dbg.was = null;
  }
  const goDbg = m => { if (app.sim && app.sim.paused) { app.sim.go(m); pausedAt = null; paintCode(); } };

  // ---- blocuri ----
  let gencode = null;
  // pe Pico, blocurile pentru ecrane au nevoie de fișierul bibliotecii lor
  const bfiles = () => { if (isPy()) Object.assign(files, Blocks.libs); };
  async function setKind(k, force) {
    if (k === 'blocks' && !force && kind === 'code' && main().trim() && main() !== gencode) { $('swap').hidden = false; return; }
    $('swap').hidden = true; kind = k; document.body.dataset.kind = k; $('kcode').ariaPressed = k === 'code'; $('kblocks').ariaPressed = k === 'blocks'; $('code').readOnly = k === 'blocks'; tabs(); dbg(); views.forEach(v => v.size());
    if (k === 'blocks') { if (cur) openFile(''); $('bwait').hidden = false; try { const first = !Blocks.ws; gencode = await Blocks.open($('blocks'), first || bnew ? bstate || Blocks.START : undefined, (c, st) => { bstate = st; if (kind !== 'blocks') return; bfiles(); const same = c === $('code').value; gencode = c; if (!same) { setCode(c); edited(); } else save(); }, app.dark); bnew = false; bfiles(); setCode(gencode); if (app.running) edited(); $('bwait').hidden = true; } catch (e) { console.error(e); $('bwait').textContent = 'Editorul de blocuri nu s-a încărcat. Reîncarcă pagina.'; } }
    save();
  }

  // ---- catalogul de piese ----
  function catalog() {
    const box = $('list'); if (!box.childElementCount) {
      for (const c of Parts.CATS) { const l = Object.entries(Parts.D).filter(([, d]) => d.cat === c); if (!l.length) continue; const s = document.createElement('section'), g = document.createElement('div'); s.append(Object.assign(document.createElement('h3'), { textContent: c }), g);
        for (const [t, d] of l) { const it = document.createElement('article'), cv = document.createElement('canvas'), add = Object.assign(document.createElement('button'), { textContent: d.n, className: 'add' }); add.prepend(cv); thumb(cv, t, d); add.onclick = () => { closeCat(); addPart(t); }; it.dataset.q = plain(d.n + ' ' + t + ' ' + c); it.append(add); if (d.ex || d.div || t === 'btn' || t === 'pot' || t === 'led') { const b = Object.assign(document.createElement('button'), { textContent: 'Exemplu', className: 'ex', ariaLabel: 'Exemplu cu ' + d.n }); b.onclick = () => { closeCat(); openExample(t); }; it.append(b); } g.append(it); } box.append(s); } }
    $('cat').hidden = false; $('find').value = ''; filter(); if (!phone()) $('find').focus();
  }
  const plain = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), closeCat = () => { $('cat').hidden = true; };
  function filter() { const q = plain($('find').value.trim()).split(/\s+/); let n = 0; document.querySelectorAll('#list article').forEach(a => { a.hidden = !q.every(w => a.dataset.q.includes(w)); if (!a.hidden) n++; }); document.querySelectorAll('#list section').forEach(s => { s.hidden = !s.querySelector('article:not([hidden])'); }); $('none').hidden = n > 0; }
  function thumb(cv, t, d) {
    const W = 104, H = 76, k = Math.min(3, devicePixelRatio || 1); cv.width = W * k; cv.height = H * k; const c = cv.getContext('2d'), v = Object.create(View2D.prototype), p = Parts.init({ id: -1, type: t, x: d.pins ? 0 : 10, y: d.pins ? 0 : Circuit.BY + 7, color: 'red' }); if (t === 'btn') p.y = Circuit.BY + 9; let b = d.art && !d.pins ? Draw.extent(d) : d.pins ? [-.3, -.3, d.w + .3, d.h + .3] : { led: [-.9, -2.6, 1.9, .6], res: [-.4, -1.6, 4.4, 1.6], btn: [-.6, -.3, 2.6, 3.3], pot: [-.8, -2, 4.8, 2] }[t];
    const z = Math.min(W / (b[2] - b[0] + 1), H / (b[3] - b[1] + 1), 15); c.setTransform(k * z, 0, 0, k * z, k * (W / 2 - z * ((b[0] + b[2]) / 2 + p.x)), k * (H / 2 - z * ((b[1] + b[3]) / 2 + p.y))); v.c = c; v.app = { st: app.st, sel: null, shade: '#0002', ang: {}, dark: false, bright: () => 0, lamp: () => ['#fff', 0], dev: () => null, on: () => false, angle: () => 0 }; try { v.item(p); } catch (e) { console.error(t, e); }
  }
  function openExample(t) {
    let st, src; if (DEMO[t] || t === 'led') { const d = DEMO[t === 'led' ? 'blink' : t]; st = Circuit.example(d[0]); src = d[1]; } else { const e = Circuit.exampleOf(t); if (!e || e.demo) return e && openExample(e.demo); st = e.st; src = e.code; }
    const py = isPy() && PyEx.get(t, Circuit.board); if (isPy() && !py) { say('Exemplul acestei piese e scris numai pentru plăcile Arduino și ESP32. Alege altă placă și deschide-l din nou.', 'warn'); hold = performance.now() + 5000; return; }
    if (Circuit.board !== 'uno') ({ st, code: src } = Circuit.toEsp({ st, code: isPy() ? '' : src }, Circuit.board)); files = {}; cur = ''; if (py) { src = py.code; files = { ...py.files }; } pname = 'Proiect nou'; hang(); snap(true); app.st = st; setKind('code'); setCode(src); $('code').scrollTop = 0; app.pend = null; app.ang = {}; app.sim = null; app.running = false; step = -1; views.forEach(v => v.fit()); changed(); UI.emit('project'); run(); const c = app.st.parts.find(p => ['pot', 'btn'].includes(p.type)) || app.st.parts.find(p => { const D = Circuit.DEF[p.type]; return (D.ctl && D.ctl.length) || D.keys || D.acts || D.chat; }); if (c) select(c.id);
  }

  // ---- grafic pentru valorile din monitorul serial ----
  function plot() {
    const cv = $('plot'), r = cv.getBoundingClientRect(), k = devicePixelRatio || 1; if (!r.width) return; cv.width = r.width * k; cv.height = r.height * k; const c = cv.getContext('2d'); c.scale(k, k); const rows = serial.split(/\r?\n/).slice(0, -1).map(l => (l.match(/-?\d+(\.\d+)?/g) || []).map(Number)).filter(a => a.length).slice(-160);
    c.fillStyle = '#c3ced6'; c.font = '13px "IBM Plex Sans", sans-serif'; if (rows.length < 2) { c.fillText('Graficul apare când programul scrie numere cu Serial.println.', 12, 24); return; }
    const all = rows.flat(), lo = Math.min(...all), hi = Math.max(...all), sp = hi - lo || 1, X = i => 48 + i * (r.width - 60) / (rows.length - 1), Y = v => 12 + (hi - v) / sp * (r.height - 26); c.strokeStyle = '#34434f'; [lo, (lo + hi) / 2, hi].forEach(v => { c.beginPath(); c.moveTo(46, Y(v)); c.lineTo(r.width - 8, Y(v)); c.stroke(); c.fillText(+v.toFixed(1), 6, Y(v) + 4); });
    ['#f6c426', '#5bd1ff', '#ff7ab8', '#7be08a'].forEach((col, j) => { c.strokeStyle = col; c.lineWidth = 2; c.beginPath(); let on = false; rows.forEach((a, i) => { if (a[j] === undefined) return; on ? c.lineTo(X(i), Y(a[j])) : c.moveTo(X(i), Y(a[j])); on = true; }); c.stroke(); });
  }
  function show(m) { if (m === 'code' && !phone()) m = 'both'; mode = m; if (Blocks.ws) setTimeout(Blocks.resize, 0); document.body.dataset.mode = m; document.querySelectorAll('#modes button').forEach(b => b.ariaPressed = b.dataset.m === m); views.forEach(v => v.size()); save(); }
  // bara de stare: placa, mărimea circuitului, punctul de sub cursor
  function foot(pin) {
    if (phone()) return; const st = app.st, D = Circuit.BOARDS[Circuit.board], put = (i, t) => { const e = $(i); if (e.textContent !== t) e.textContent = t; }; put('fb', `${D.n}, ${String(D.v).replace('.', ',')} V`);
    if (pin === undefined) { const pl = (n, a, z) => `${n} ${n === 1 ? a : z}`; put('fc', `${pl(st.parts.length, 'piesă', 'piese')}, ${pl(st.wires.length, 'fir', 'fire')}`); return; }
    if (!pin) return put('fp', 'Niciun pin sub cursor'); const m = pin.mod && st.parts.find(p => p.id === pin.mod), n = sameNet(pin).length; put('fp', `${pin.id.startsWith('bb.') ? 'gaura ' : m ? Circuit.DEF[m.type].n + ', ' : 'pinul '}${pin.label}${n > 1 ? `, același nod cu alte ${n - 1} puncte` : ''}`);
  }
  function theme() { const c = getComputedStyle(document.body); app.desk = c.getPropertyValue('--desk').trim(); app.dark = c.getPropertyValue('--night').trim() === '1'; app.shade = app.dark ? '#00000066' : '#0000002e'; if (v3) v3.theme(); v2.draw(); if (Blocks.theme) Blocks.theme(app.dark); }

  $('code').value = code; views.forEach(bind);
  $('code').addEventListener('input', edited); $('code').addEventListener('scroll', scrollCode);
  $('code').addEventListener('keydown', e => {
    const c = e.target; if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); return run(); } if (c.readOnly) return;
    const ins = (t, m = 0) => { e.preventDefault(); if (!document.execCommand('insertText', false, t)) { c.setRangeText(t, c.selectionStart, c.selectionEnd, 'end'); } if (m) c.selectionStart = c.selectionEnd = c.selectionEnd - m; edited(); }, a = c.value.slice(0, c.selectionStart), z = c.value[c.selectionEnd];
    if (e.key === 'Tab' && !e.shiftKey) ins(isPy() ? '    ' : '  '); else if (isPy() && e.key === 'Enter') { const l = a.slice(a.lastIndexOf('\n') + 1), i = l.match(/^\s*/)[0]; ins('\n' + (/:\s*(#.*)?$/.test(l) ? i + '    ' : /^\s*(return|break|continue|pass|raise)\b/.test(l) ? i.slice(4) : i)); } else if (isPy() && e.key === 'Backspace' && c.selectionStart === c.selectionEnd && /(^|\n)( {4})+$/.test(a)) { e.preventDefault(); c.selectionStart -= 4; c.setRangeText('', c.selectionStart, c.selectionEnd, 'end'); edited(); } else if (e.key === 'Escape') c.blur(); else if (e.key === 'Enter') { const l = a.slice(a.lastIndexOf('\n') + 1), i = l.match(/^\s*/)[0]; if (/\{\s*$/.test(l)) z === '}' ? ins('\n' + i + '  \n' + i, i.length + 1) : ins('\n' + i + '  '); else ins('\n' + i); } else if (e.key === '}' && /^\s+$/.test(a.slice(a.lastIndexOf('\n') + 1)) && a.endsWith('  ')) { c.selectionStart -= 2; ins('}'); }
  });
  $('ln').onclick = e => { const y = e.clientY - $('ed').getBoundingClientRect().top + $('code').scrollTop - 13, l = Math.floor(y / 24) + 1; if (l >= 1 && l <= $('code').value.split('\n').length) toggleBp(l); };
  $('dgo').onclick = () => goDbg('run'); $('dstep').onclick = () => goDbg('step'); $('dnext').onclick = () => goDbg('next'); $('dout').onclick = () => goDbg('out'); $('dclr').onclick = () => { bpl = {}; setBps(); if (app.sim && app.sim.paused) goDbg('run'); if (app.sim && app.sim.bpsync) app.sim.bpsync(); paintCode(); dbg(); save(); };
  $('fmt').onclick = format; $('kcode').onclick = () => setKind('code'); $('kblocks').onclick = () => setKind('blocks'); $('swapy').onclick = () => setKind('blocks', true); $('swapn').onclick = () => { $('swap').hidden = true; }; $('bout').onclick = () => Blocks.zoom(-1); $('bin').onclick = () => Blocks.zoom(1); $('bundo').onclick = () => Blocks.undo(false);
  $('add').onclick = catalog; $('catx').onclick = closeCat; $('find').oninput = filter; $('cat').addEventListener('pointerdown', e => { if (e.target === $('cat')) closeCat(); }); $('cat').addEventListener('keydown', e => { if (e.key === 'Escape') closeCat(); });
  $('mute').onclick = () => { muted = !muted; $('mute').textContent = muted ? 'Sunet oprit' : 'Sunet pornit'; $('mute').ariaPressed = !muted; };
  $('sform').onsubmit = e => { e.preventDefault(); const i = $('sin'); if (app.sim && app.running) { UI.tell(i.value + '\n'); i.value = ''; } else { say('Pornește programul ca să trimiți mesaje.', 'warn'); hold2(); } };
  $('splot').onclick = () => { const p = $('plot'), on = p.hidden; p.hidden = !on; $('serial').hidden = on; $('splot').ariaPressed = on; if (on) plot(); };
  $('board').onchange = e => toBoard(e.target.value);
  $('demo').onchange = e => { const v = e.target.value; e.target.value = ''; if (v.startsWith('esp:')) { loadProject(Examples.start(v.slice(4))); if (LOCAL || Circuit.board === 'pico') run(); else espPanel(); } else if (v) openExample(v); };
  for (const b of ['bluepill', 'pico', 'esp32py', 'esp32', 'esp32cam', 'esp32s3', 'lilygo']) { const g = Object.assign(document.createElement('optgroup'), { label: Circuit.BOARDS[b].n }); Object.entries(Examples).forEach(([k, e]) => e.b === b && g.append(new Option(e.n, 'esp:' + k))); $('demo').append(g); }
  $('tidy').onclick = () => { if (!app.st.wires.length) { say('Nu există fire de ordonat.', 'warn'); hold = performance.now() + 4000; return; } snap(true); app.pend = null; Route.tidy(app.st); changed(); say('Am ordonat firele: trasee în unghi drept, roșu la alimentare, negru la masă. Conexiunile sunt aceleași. „Anulează” le readuce ca înainte.', 'ok'); hold = performance.now() + 7000; };
  $('run').onclick = () => app.running && !old ? stop() : run(); $('undo').onclick = () => back(undo, redo); $('redo').onclick = () => back(redo, undo);
  $('empty').onclick = () => { snap(); app.st.parts = []; app.st.wires = []; app.pend = null; views.forEach(v => v.fit()); changed(); };
  $('fit2').onclick = () => { v2.fit(); v2.draw(); }; $('fit3').onclick = () => v3 && v3.fit();
  document.querySelectorAll('#modes button').forEach(b => b.onclick = () => show(b.dataset.m));
  addEventListener('keydown', e => { if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return; const k = e.key.toLowerCase(); if (v3 && v3.cv.offsetParent && !e.ctrlKey && !e.metaKey && !e.altKey && !/BUTTON/.test(e.target.tagName) && v3.key(k)) { e.preventDefault(); return; } if (k === 'delete' || k === 'backspace') del(); else if (k === 'r' && !e.ctrlKey && !e.metaKey) turn(); else if (k === 'escape') { app.pend = app.target = null; app.glow = []; select(null); status(); } else if (k === 'z' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); e.shiftKey ? back(redo, undo) : back(undo, redo); } });
  const ro = new ResizeObserver(() => views.forEach(v => v.size())); ro.observe($('p2')); ro.observe($('p3'));
  const mo = new MutationObserver(theme); mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] }); matchMedia('(prefers-color-scheme:dark)').addEventListener('change', theme);
  UI.tell = t => { if (app.sim && app.running) app.sim.pico ? app.sim.send(t.replace(/\n/g, '\r')) : app.sim.esp ? app.sim.send(t) : app.sim.rx += t; };
  window.__app = { toBoard, get serial() { return serial; }, openExample, setKind, addPart, get step() { return step; }, app, v2, v3, run, stop, pick, changed };
  const glue = (o, ...l) => l.forEach(q => Object.defineProperties(o, Object.getOwnPropertyDescriptors(q))); glue(UI, window.__app, { app, get st() { return app.st; }, get code() { return main(); }, get files() { return extra(); }, get name() { return pname; }, set name(v) { pname = v || 'Proiect nou'; save(); }, get kind() { return kind; }, get sim() { return app.sim; }, get running() { return app.running; }, get full() { return full; }, state: () => JSON.parse(JSON.stringify(keep())), open: loadProject, setCode, addFile, dropFile, openFile, api, LOCAL, phone, show, say, hold2, select, live, name1: name, refresh: () => changed(true), v3, paused: () => !!(app.sim && app.sim.paused), touch: () => { if (app.sim && app.running) app.sim.rewire(); seen = ''; if (v3) v3.live(); v2.draw(); }, panel: () => { tool() ? espPanel() : ($('esp').hidden = true); }, stop, ohm, item, WIRE, save, edited, extra, paint, snap, views, audio });
  function loadProject(s, keepStep) { stop(); snap(true); load({ ...s, st: JSON.parse(JSON.stringify(s.st)), mode: undefined }); app.sel = null; board(); if (!keepStep) step = -1; app.pend = null; app.ang = {}; app.sim = null; serial = full = ''; $('serial').textContent = ''; $('info').textContent = ''; $('err').hidden = true; if (s.kind === 'blocks') { gencode = s.code; setCode(s.code); setKind('blocks', true); } else { setKind('code'); setCode(s.code || ''); $('code').scrollTop = 0; } board(); views.forEach(v => v.fit()); changed(); dbg(); UI.emit('project'); }
  const hot = window.claude && window.claude.hot, start = s => { load(s); board(); setCode(code); dbg(); app.sim = null; theme(); document.body.dataset.kind = 'code'; show(mode); changed(); if (kind === 'blocks') { gencode = code; setKind('blocks', true).then(() => Circuit.board === 'uno' && !app.st.real && run()); } else if (Circuit.board === 'uno' && !app.st.real || Circuit.board === 'pico' || native() && LOCAL) run(); $('wait').remove(); Dock.init(UI); Split.init(); Tema.init(); UI.thumb = thumb; Meniu.init(UI); window.__app.UI = UI; { const g = new URLSearchParams(location.search).get('proiect'); if (g && Scene.of(g)) { Circuit.board === 'uno' || UI.toBoard('uno'); Scene.start(UI, g); } } requestAnimationFrame(frame); document.fonts && document.fonts.ready.then(() => { v2.draw(); }); };
  if (hot) hot.snapshot(keep); if (hot && hot.ready) hot.ready(start); else start(hot && hot.data);
}
