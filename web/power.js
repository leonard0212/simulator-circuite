// Consumul de curent și autonomia pe baterie: ce arată calculul circuitului, plus consumul tipic al modulelor și al plăcii.
var Power = (() => {
  // plăcile: mA în funcționare, radio pornit, somn ușor, somn adânc; conv = regulatorul de pe placă
  const BD = { uno: [45, 0, 45, 45], pico: [25, 0, 25, 25], bluepill: [36, 0, 36, 36], esp32: [50, 80, 11, 10], esp32py: [50, 80, 11, 10], esp32cam: [160, 80, 11, 6], esp32s3: [48, 90, 8, 7], lilygo: [45, 90, 2, .4] }, SW = { lilygo: 1, pico: 1 };
  const BAT = { li: ['Li-ion 18650, 3000 mAh', 3.7, 3000], lipo: ['LiPo, 1000 mAh', 3.7, 1000], li2: ['2 × 18650 în serie, 3000 mAh', 7.4, 3000], aa4: ['4 × AA alcaline, 2400 mAh', 6, 2400], v9: ['Baterie de 9 V, 500 mAh', 9, 500], pb: ['Baterie externă USB, 10 000 mAh', 3.7, 10000] };
  // modulele cu electronică proprie, în mA; funcția primește starea piesei
  const px = d => (d.px || []).reduce((s, c) => s + c.reduce((a, v) => a + v, 0) / 255 * 12 + .6, 0), MA = {
    neo8: (p, d) => Math.max(5, px(d)), neo12: (p, d) => Math.max(7, px(d)), lcd: 25, lcd20: 40, lcdp: 22, oled: (p, d) => 5 + (d.b ? d.b.reduce((a, x) => a + (x ? 1 : 0), 0) / (d.b.length || 1) * 25 : 0), tm1637: 30, matrix: (p, d) => 8 + (d.m ? [...d.m].reduce((a, x) => a + (x.toString(2).match(/1/g) || []).length, 0) * 2.5 : 0),
    servo: (p, d, S, U) => { const a = U.app.ang[p.id], m = d.lastA !== undefined && Math.abs(a - d.lastA) > .05; d.lastA = a; return m ? 180 : 8; }, stepper: 160, l298: 36, relay: (p, d, S) => 5 + (S.now.cs[p.id] && S.now.cs[p.id].on ? 70 : 0), sonar: 8, dht22: 1.2, dht11: 1, ds18b20: 1, bmp280: .1, bme280: .2, mq2: 150, flame: 8, sound: 5, uv: 1, pir: .06, irobs: 20, line: 15, hall: 5, touch: .1, pulse: 4, soil: 5, rain: 4, water: 10, tcs: 20, hx711: 1.6, mpu: 3.9, rtc: .2, rfid: 20, irrx: .4, tmp36: .05, ic595: .1, tft18: 35, tft24: 90, bh1750: .2, a02: 8, vl53: 19, max6675: .7, ina219: 1, apds: 5, mag: .3, flow: 8, nema: 800, bt: 25, gps: 45, sd: (p, d) => { const w = d.ver !== d.lastV; d.lastV = d.ver; return w ? 60 : 1; }, ne555: 5, mencod: 5
  };
  const f = (v, n = 1) => v.toLocaleString('ro', { maximumFractionDigits: v < 1 ? 3 : v < 10 ? 2 : n }), D = Circuit.DEF; let M = null, UIx, box = null;
  const cfg = UI => { const c = UI.st.pwr ||= {}; const b = BD[Circuit.board]; return { bat: 'li', cap: 0, ...c, run: c.run ?? b[0], deep: c.deep ?? b[3], set: (k, v) => { c[k] = v; UI.save(); } }; };
  const fresh = S => ({ S, t0: S.time, t: S.time, T: 0, q: 0, sleep: 0, naps0: S.naps || 0, by: {}, pts: [], at: 0, acc: 0, accT: 0, now: 0 });
  // un pas: dt secunde de timp al plăcii
  function frame(S, UI) {
    if (!M || M.S !== S) { M = fresh(S); return; } const t = S.time, dt = t - M.t; M.t = t; if (!(dt > 0) || S.paused || (S.esp && !S.ready && !S.nap)) return; const B = BD[Circuit.board], C = cfg(UI), nap = S.nap && S.nap.t !== undefined, jump = dt > 2, sl = nap || jump, by = {};
    const w = S.objs && Object.values(S.objs).some(o => o && o.cls === 'WiFi' && o.t !== undefined); by.board = sl ? (S.nap && !S.nap.deep ? B[2] : C.deep) : C.run + (w ? B[1] : 0); if (S.modem && S.modem.on) by.modem = sl ? 1.2 : S.modem.pdp ? 60 : 15;
    by.pins = (S.avg['+'] || 0) * 1000; for (const p of UI.st.parts) { const m = MA[p.type]; if (m === undefined || !S.pw[p.id]) continue; by[p.id] = typeof m === 'number' ? m : m(p, S.dev(p), S, UI); }
    let I = 0; for (const k in by) { I += by[k]; M.by[k] = (M.by[k] || 0) + by[k] * dt; } M.q += I * dt; M.T += dt; if (sl) M.sleep += dt; M.now = I; M.acc += I * dt; M.accT += dt; if (M.accT > .1 || jump) { M.pts.push([M.t - M.t0, M.acc / M.accT / 1000]); if (M.pts.length > 1500) M.pts = M.pts.filter((_, i) => i % 2); M.acc = M.accT = 0; }
  }
  // curentul tras din baterie: regulatorul liniar lasă să treacă același curent, convertorul păstrează puterea
  function battery(I, c, vb) { const v = Circuit.board === 'uno' ? 5 : 3.3, need = Circuit.board === 'uno' ? 6.5 : 3.5, sw = SW[Circuit.board] || vb < need; return { I: sw ? I * v / (vb * .88) : I, sw }; }
  const span = h => h < 1 ? `${Math.round(h * 60)} minute` : h < 48 ? `${f(h)} ore` : h < 24 * 60 ? `${f(h / 24, 0)} zile` : h < 24 * 730 ? `${f(h / 24 / 30.4)} luni` : 'peste doi ani';
  function draw() {
    const UI = UIx; if (!box || !M || !M.T) return; const C = cfg(UI), b = BAT[C.bat] || BAT.li, cap = C.cap || b[2], avg = M.q / M.T, bt = battery(avg, C, b[1]), h1 = cap * .85 / bt.I, A = typeof Schema !== 'undefined' ? Schema.analyse(UI.st).refs : {};
    box.now.textContent = f(M.now) + ' mA'; box.avg.textContent = f(avg) + ' mA'; box.life.textContent = span(h1); box.per.textContent = `${f(M.T, 0)} s${M.sleep > 1 ? `, din care ${f(M.sleep, 0)} s în somn` : ''}`;
    box.how.textContent = `Din baterie se trag în medie ${f(bt.I)} mA${bt.sw ? ', printr-un convertor cu randament de 88%' : ', printr-un regulator liniar'}. Calculul folosește 85% din capacitate.` + (Circuit.board === 'lilygo' && M.sleep > 1 && (UI.sim && UI.sim.naps || 0) - M.naps0 > 0 ? ` Un ciclu complet consumă ${f(M.q / 3600 / Math.max(1, (UI.sim.naps || 0) - M.naps0))} mAh.` : '');
    const nm = { board: `Placa ${Circuit.BOARDS[Circuit.board].n}`, modem: 'Modemul', pins: 'Pinii și piesele simple, din calculul circuitului' }, rows = Object.entries(M.by).sort((a, z) => z[1] - a[1]).map(([k, q]) => { const p = UI.st.parts.find(x => x.id === +k); return [nm[k] || (p ? `${A[p.id] ? A[p.id] + ', ' : ''}${D[p.type].n}` : 'piesă scoasă'), q / M.T, q / M.q]; });
    box.tab.replaceChildren(h('tr', {}, h('th', { textContent: 'Consumator' }), h('th', { cls: 'r', textContent: 'Medie' }), h('th', { cls: 'r', textContent: 'Parte' })), ...rows.map(([n, i, q]) => h('tr', {}, h('td', { textContent: n }), h('td', { cls: 'r', textContent: f(i) + ' mA' }), h('td', { cls: 'r', textContent: q < .01 ? 'sub 1%' : Math.round(q * 100) + '%' }))));
    if (M.pts.length > 1) Chart.draw(box.cv, { series: [{ n: 'Curent', pts: M.pts }], x: { u: 's' }, y: { u: 'A', min: 0 } }, null);
  }
  const API = { frame, battery, BD, get m() { return M; }, reset: () => { M = null; } };
  if (typeof Dock !== 'undefined') Dock.add({
    id: 'power', t: 'Consum și autonomie', g: 'Circuit', init(UI) { UIx = UI; UI.onframe = S => frame(S, UI); }, tick: draw, size: draw, run: draw, board: () => Dock.draw(), close() { box = null; },
    open(b, UI) {
      UIx = UI; const C = cfg(UI), o = () => h('dd'), sel = h('select', { ariaLabel: 'Bateria', onchange: () => { C.set('bat', sel.value); C.set('cap', 0); cap.value = BAT[sel.value][2]; draw(); } }, ...Object.entries(BAT).map(([k, v]) => new Option(v[0], k))); sel.value = C.bat; const num = (k, v, l, u) => { const i = h('input', { type: 'number', cls: 'sm', min: 0, step: 'any', value: v, onchange: () => { const x = +i.value; if (x >= 0) { C.set(k, x); if (k !== 'cap') M = null; draw(); } } }); i.lab = h('label', {}, l, i, u); return i; };
      const cap = num('cap', C.cap || BAT[C.bat][2], 'Capacitate ', ' mAh'), run = num('run', C.run, 'Placa pornită ', ' mA'), deep = num('deep', C.deep, 'Placa în somn adânc ', ' mA'); box = { now: o(), avg: o(), life: o(), per: o(), how: h('p'), tab: h('table'), cv: h('canvas', { cls: 'ch' }) };
      b.append(h('div', { cls: 'row' }, h('label', {}, 'Baterie ', sel), cap.lab, h('button', { textContent: 'Măsoară din nou', onclick: () => { M = null; } })), h('div', { cls: 'two' }, h('div', {}, h('dl', { cls: 'kv' }, h('dt', { textContent: 'Autonomie estimată' }), box.life, h('dt', { textContent: 'Curent mediu' }), box.avg, h('dt', { textContent: 'Curent acum' }), box.now, h('dt', { textContent: 'Timp măsurat' }), box.per), box.how, box.cv), h('div', {}, h('div', { cls: 'x' }, box.tab), h('div', { cls: 'row' }, run.lab, Circuit.BOARDS[Circuit.board].py || !/^(esp|lily)/.test(Circuit.board) ? null : deep.lab), h('p', { textContent: 'Valorile modulelor și ale plăcii sunt cele tipice din foile de catalog. Le poți înlocui cu ce ai măsurat pe placa ta.' }))));
      if (!UI.running) box.how.textContent = 'Pornește programul. Estimarea se îmbunătățește cu cât rulează mai mult; la un nod care doarme, lasă cel puțin un ciclu complet.'; draw();
    }
  });
  return API;
})();
if (typeof module !== 'undefined') module.exports = Power;
