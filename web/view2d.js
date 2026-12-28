// Vederea 2D. draw.uno și draw.board sunt folosite și ca texturi în 3D.
var Draw = (() => {
  const box = (c, x, y, w, h, r, f) => { c.fillStyle = f; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); };
  const text = (c, s, x, y, size, col, al = 'center', rot = 0, wgt = 600) => { c.save(); c.translate(x, y); c.rotate(rot); c.scale(.1, .1); c.font = `${wgt} ${size * 10}px "IBM Plex Sans", sans-serif`; c.fillStyle = col; c.textAlign = al; c.textBaseline = 'middle'; c.fillText(s, 0, 0); c.restore(); };
  function uno(c, parts = true) { // origine: colțul plăcii, 27 x 21
    box(c, 0, 0, 27, 21, .8, '#0e5a6b'); c.strokeStyle = '#ffffff22'; c.lineWidth = .12; c.beginPath(); c.roundRect(.35, .35, 26.3, 20.3, .6); c.stroke();
    for (const [x, y] of [[5.5, .9], [26, 6], [26, 17], [6, 20]]) { c.fillStyle = '#d9b35c'; c.beginPath(); c.arc(x, y, .85, 0, 7); c.fill(); c.fillStyle = '#0a3440'; c.beginPath(); c.arc(x, y, .55, 0, 7); c.fill(); }
    c.strokeStyle = '#3a8fa1'; c.lineWidth = .14; c.beginPath();
    for (let i = 0; i < 8; i++) { c.moveTo(15 + i, 2.2); c.lineTo(15 + i * .8, 6 + i * .3); c.lineTo(14 + i * .9, 11.6); } for (let i = 0; i < 6; i++) { c.moveTo(20 + i, 18.6); c.lineTo(16 + i * 1.1, 15.6); } c.stroke();
    text(c, 'UNO', 11.6, 7.2, 2.6, '#fff', 'center', 0, 800); text(c, 'compatibil R3', 11.6, 9.2, .95, '#c9e2e8');
    Circuit.pins.forEach(p => { if (!p.id.startsWith('uno.')) return; const x = p.x - Circuit.UX, top = p.y < 5; text(c, p.label.replace(/^D/, ''), x, top ? 2.35 : 18.6, .78, '#fff', top ? 'right' : 'left', -Math.PI / 2); });
    text(c, 'DIGITAL', 18.5, 4.9, .8, '#c9e2e8'); text(c, 'ALIMENTARE', 13, 15.7, .72, '#c9e2e8'); text(c, 'ANALOG', 22.5, 15.7, .72, '#c9e2e8'); text(c, 'L', 12.5, 5.3, .8, '#fff'); text(c, 'ON', 24.4, 6.4, .8, '#fff');
    if (!parts) return;
    box(c, -2.4, 3.2, 6.4, 4.7, .25, '#b9bec6'); box(c, -2.4, 3.5, 5.9, 1, .1, '#e4e7eb'); box(c, -.8, 15.2, 5.6, 3.6, .3, '#24222b'); box(c, -.8, 15.5, 5.4, .7, .1, '#45424f');
    box(c, 11.6, 11.5, 14, 3, .2, '#24222b'); c.fillStyle = '#45424f'; c.beginPath(); c.arc(12, 13, .5, -1.57, 1.57); c.fill(); text(c, 'ATMEGA328P', 18.6, 13, 1, '#a9a5b5');
    c.fillStyle = '#c7ccd3'; for (let i = 0; i < 14; i++) { c.fillRect(12.0 + i, 11.1, .45, .4); c.fillRect(12 + i, 14.5, .45, .4); }
    box(c, 7, 11.2, 2, 3.8, 1, '#d5d9de'); box(c, 1.2, .7, 2.2, 2, .2, '#d5d9de'); c.fillStyle = '#d6402f'; c.beginPath(); c.arc(2.3, 1.7, .65, 0, 7); c.fill();
    box(c, 6.9, .4, 10.1, 1.2, .1, '#24222b'); box(c, 17.5, .4, 8, 1.2, .1, '#24222b'); box(c, 11.5, 19.4, 7, 1.2, .1, '#24222b'); box(c, 19.5, 19.4, 6, 1.2, .1, '#24222b');
  }
  function esp32(c, parts = true) { // placă de extensie cu un ESP32 DevKit în ea, 27 x 21
    box(c, 0, 0, 27, 21, .8, '#0e5a6b'); c.strokeStyle = '#ffffff22'; c.lineWidth = .12; c.beginPath(); c.roundRect(.35, .35, 26.3, 20.3, .6); c.stroke();
    for (const [x, y] of [[1.6, 1.6], [25.4, 1.6], [1.6, 19.4], [25.4, 19.4]]) { c.fillStyle = '#d9b35c'; c.beginPath(); c.arc(x, y, .85, 0, 7); c.fill(); c.fillStyle = '#0a3440'; c.beginPath(); c.arc(x, y, .55, 0, 7); c.fill(); }
    Circuit.pins.forEach(p => { if (!p.id.startsWith('uno.')) return; const x = p.x - Circuit.UX, top = p.y < 5; text(c, p.label, x, top ? 1.9 : 19.1, .78, '#fff', top ? 'left' : 'right', -Math.PI / 2); });
    if (!parts) return;
    box(c, 5.4, 2.45, 15.2, 1.1, .1, '#24222b'); box(c, 5.4, 17.45, 15.2, 1.1, .1, '#24222b');
    box(c, 3.6, 4.6, 19.6, 11.8, .4, '#1d1b24'); for (let i = 0; i < 15; i++) { c.fillStyle = '#d9b35c'; for (const y of [5.2, 15.8]) { c.beginPath(); c.arc(6 + i, y, .3, 0, 7); c.fill(); } }
    box(c, 2.6, 8.6, 3, 3.8, .3, '#c3c8cf'); box(c, 13.6, 6.6, 8, 7.8, .2, '#c3c8cf'); c.strokeStyle = '#8f959e'; c.lineWidth = .1; c.strokeRect(13.9, 6.9, 7.4, 7.2); text(c, 'ESP32', 17.6, 9.6, 1.5, '#4b5058', 'center', 0, 800); text(c, 'WROOM-32', 17.6, 11.4, .9, '#4b5058');
    c.strokeStyle = '#d9b35c'; c.lineWidth = .16; c.beginPath(); for (let i = 0; i < 6; i++) { const y = 7 + i * 1.3; c.moveTo(21.9, y); c.lineTo(22.8, y); c.lineTo(22.8, y + .65); c.lineTo(21.9, y + .65); c.lineTo(21.9, y + 1.3); } c.stroke();
    box(c, 8.2, 9.2, 2.6, 2.6, .15, '#34313d'); box(c, 7, 6.6, 1.5, 1.2, .2, '#d5d9de'); box(c, 7, 13.2, 1.5, 1.2, .2, '#d5d9de'); text(c, 'EN', 9.3, 7.3, .7, '#bdb8ca'); text(c, 'BOOT', 9.8, 13.9, .7, '#bdb8ca'); text(c, 'D2', 12.4, 8.4, .65, '#bdb8ca'); text(c, 'ON', 12.4, 12.9, .65, '#bdb8ca');
  }
  // plăcile noi: aceeași listă de forme pentru 2D și pentru volumele din 3D; coordonate față de colțul (UX, 0)
  const K = '#24222b', M = '#c3c8cf', AU = '#d9b35c', SHAPES = {
    pico: [{ x: 2.4, y: 6, w: 20.2, d: 9, z0: 3.4, z1: 4.03, f: '#1f7a4d' }, { x: 2.45, y: 2.45, w: 20.1, d: 1.1, z0: 1.03, z1: 4.33, f: K }, { x: 2.45, y: 17.45, w: 20.1, d: 1.1, z0: 1.03, z1: 4.33, f: K },
      { x: 1.7, y: 9, w: 2.4, d: 3, z0: 4.03, z1: 5.1, f: M, m: 1 }, { x: 11.6, y: 9, w: 3, d: 3, z0: 4.03, z1: 4.45, f: '#24222b', t: ['RP2040', .62], tc: '#c9c4d6' }, { x: 8, y: 8.6, w: 1.7, d: 1.3, z0: 4.03, z1: 4.7, f: '#e9ecef', b: 'BOOTSEL' }, { x: 15.6, y: 9.3, w: 1.9, d: 1.5, z0: 4.03, z1: 4.35, f: '#34313d' }, { x: 7.6, y: 11.6, w: 1.5, d: 1.2, z0: 4.03, z1: 4.35, f: '#34313d' }],
    bluepill: [{ x: 2.4, y: 6, w: 20.8, d: 9, z0: 3.4, z1: 4.03, f: '#14508c' }, { x: 2.45, y: 2.45, w: 20.1, d: 1.1, z0: 1.03, z1: 4.33, f: K }, { x: 2.45, y: 17.45, w: 20.1, d: 1.1, z0: 1.03, z1: 4.33, f: K },
      { x: 1.6, y: 9, w: 2.8, d: 3, z0: 4.03, z1: 5.1, f: M, m: 1 }, { x: 13.2, y: 8.9, w: 3.2, d: 3.2, z0: 4.03, z1: 4.5, f: '#24222b', t: ['STM32', .75, 'F103', .7], tc: '#c9c4d6' }, { x: 5.4, y: 8.2, w: 5.4, d: 1.1, z0: 4.03, z1: 5, f: '#efc22d', b: 'BOOT0  BOOT1' }, { x: 18.6, y: 9.6, w: 1.6, d: 1.6, z0: 4.03, z1: 4.8, f: '#e9ecef', b: 'RESET' }, { x: 10.2, y: 11.2, w: 2.2, d: 1, z0: 4.03, z1: 4.6, f: M, m: 1 }, { x: 11.2, y: 13.1, w: 1.2, d: .6, z0: 4.03, z1: 4.3, f: M, m: 1 }],
    esp32cam: [{ x: 6.4, y: 4.4, w: 15.6, d: 12.2, z0: 3.4, z1: 4.03, f: '#17161c' }, { x: 8.45, y: 2.45, w: 8.1, d: 1.1, z0: 1.03, z1: 4.33, f: K }, { x: 8.45, y: 17.45, w: 8.1, d: 1.1, z0: 1.03, z1: 4.33, f: K },
      { x: 17.4, y: 7.6, w: 4.3, d: 5.8, z0: 4.03, z1: 4.5, f: M, m: 1, t: ['microSD', .8] }, { x: 15.7, y: 7.2, w: .9, d: 6.6, z0: 4.03, z1: 4.7, f: '#efe9dc' }, { x: 9.6, y: 8.2, w: 5, d: 4.6, z0: 4.03, z1: 5.2, f: '#17151c' }, { x: 12, y: 10.5, r: 1.7, z0: 5.2, z1: 6.9, f: '#2c2935' }, { x: 12, y: 10.5, r: .8, z0: 6.9, z1: 6.94, f: '#3c5fa8' }],
    esp32s3: [{ x: 1, y: 4.6, w: 25, d: 11.8, z0: 3.4, z1: 4.03, f: '#1d1b24' }, { x: 2.45, y: 2.45, w: 22.1, d: 1.1, z0: 1.03, z1: 4.33, f: K }, { x: 2.45, y: 17.45, w: 22.1, d: 1.1, z0: 1.03, z1: 4.33, f: K },
      { x: 15.2, y: 6.4, w: 7.4, d: 8.2, z0: 4.03, z1: 5.05, f: M, m: 1, t: ['ESP32-S3', 1.25, 'WROOM-1', .85] }, { x: .2, y: 6, w: 3, d: 3.4, z0: 4.03, z1: 5.2, f: M, m: 1 }, { x: .2, y: 11.6, w: 3, d: 3.4, z0: 4.03, z1: 5.2, f: M, m: 1 },
      { x: 8.2, y: 6.6, w: 2.2, d: 2.2, z0: 4.03, z1: 4.4, f: '#34313d' }, { x: 5, y: 7, w: 1.5, d: 1.2, z0: 4.03, z1: 4.8, f: '#d5d9de', b: 'BOOT' }, { x: 5, y: 12.6, w: 1.5, d: 1.2, z0: 4.03, z1: 4.8, f: '#d5d9de', b: 'RST' }],
    lilygo: [{ x: -1.5, y: 6.6, w: 2.6, d: 6.8, z0: 1.03, z1: 1.6, f: M, m: 1, t: ['SIM', 1, 'nano', .8] }, { x: 2, y: 5.3, w: 7.6, d: 8.6, z0: 1.03, z1: 2, f: M, m: 1, t: ['SIM7080G', 1.15, 'Cat-M / NB-IoT', .78] }, { x: 10.4, y: 5.2, w: 5, d: 4.8, z0: 1.03, z1: 1.7, f: '#b3b9c1', m: 1, t: ['microSD', .8] },
      { x: 10.8, y: 11.4, w: 2.2, d: 2.2, z0: 1.03, z1: 1.35, f: '#34313d', b: 'PMU' }, { x: 17.4, y: 4.5, w: 16.2, d: 1, z0: 1.03, z1: 4.33, f: K }, { x: 17.4, y: 14.5, w: 16.2, d: 1, z0: 1.03, z1: 4.33, f: K },
      { x: 25.6, y: 7.2, w: 7, d: 5.6, z0: 1.03, z1: 2.05, f: M, m: 1, t: ['ESP32-S3', 1.2, 'WROOM-1', .8] }, { x: 22.4, y: 8, w: 1.1, d: 5, z0: 1.03, z1: 1.6, f: '#efe9dc' }, { x: 17.6, y: 8.1, w: 4.4, d: 4.8, z0: 1.03, z1: 2.2, f: '#17151c' }, { x: 19.8, y: 10.6, r: 1.6, z0: 2.2, z1: 3.8, f: '#2c2935' }, { x: 19.8, y: 10.6, r: .8, z0: 3.8, z1: 3.84, f: '#3c5fa8' },
      { x: -7.7, y: 8.2, w: 2.8, d: 3.6, z0: 1.03, z1: 2.3, f: M, m: 1 }, { x: -4.3, y: 4.8, w: 1.4, d: 1.4, z0: 1.03, z1: 1.5, f: AU, m: 1 }, { x: -4.3, y: 13.8, w: 1.4, d: 1.4, z0: 1.03, z1: 1.5, f: AU, m: 1 }, { x: 14, y: 11.2, w: 1.4, d: 1.1, z0: 1.03, z1: 1.7, f: '#d5d9de' }, { x: 14, y: 13.4, w: 1.4, d: 1.1, z0: 1.03, z1: 1.7, f: '#d5d9de' }]
  };
  const shapes = (c, l) => l.forEach(q => { if (q.r) { c.fillStyle = q.f; c.beginPath(); c.arc(q.x, q.y, q.r, 0, 7); c.fill(); return; } box(c, q.x, q.y, q.w, q.d, q.f === K ? .1 : .2, q.f); if (q.t) { const X = q.x + q.w / 2, Y = q.y + q.d / 2; text(c, q.t[0], X, Y - (q.t[2] ? .8 : 0), q.t[1], q.tc || '#4b5058', 'center', 0, 800); if (q.t[2]) text(c, q.t[2], X, Y + 1, q.t[3], '#4b5058'); } if (q.b) text(c, q.b, q.x + q.w / 2, q.y + q.d + .65, .65, '#bdb8ca'); });
  const names = (c, ty, tl, by, bl) => Circuit.pins.forEach(p => { if (p.id.startsWith('uno.')) { const top = p.y < 10; text(c, p.label, p.x - Circuit.UX, top ? ty : by, .74, '#fff', top ? tl : bl, -Math.PI / 2); } });
  const zig = (c, x, y, n, h, w = .9) => { c.strokeStyle = AU; c.lineWidth = .16; c.beginPath(); for (let i = 0; i < n; i++) { const Y = y + i * h; c.moveTo(x, Y); c.lineTo(x + w, Y); c.lineTo(x + w, Y + h / 2); c.lineTo(x, Y + h / 2); c.lineTo(x, Y + h); } c.stroke(); };
  function esp32s3(c, parts = true) {
    box(c, 0, 0, 27, 21, .8, '#0e5a6b'); c.strokeStyle = '#ffffff22'; c.lineWidth = .12; c.beginPath(); c.roundRect(.35, .35, 26.3, 20.3, .6); c.stroke();
    names(c, 1.95, 'left', 19.05, 'right'); if (!parts) return; shapes(c, SHAPES.esp32s3); zig(c, 23.3, 6.8, 6, 1.2, 1.6); text(c, 'RGB', 12.4, 13.1, .65, '#bdb8ca'); text(c, 'USB', 4.2, 10.3, .65, '#bdb8ca'); for (let i = 0; i < 22; i++) for (const y of [5.2, 15.8]) { c.fillStyle = AU; c.beginPath(); c.arc(3 + i, y, .28, 0, 7); c.fill(); }
  }
  function esp32cam(c, parts = true) {
    box(c, 0, 0, 27, 21, .8, '#0e5a6b'); c.strokeStyle = '#ffffff22'; c.lineWidth = .12; c.beginPath(); c.roundRect(.35, .35, 26.3, 20.3, .6); c.stroke();
    names(c, 1.95, 'left', 19.05, 'right'); if (!parts) return; shapes(c, SHAPES.esp32cam); text(c, 'ESP32-CAM', 12, 14.4, .9, '#fff', 'center', 0, 800); text(c, 'OV2640', 12, 7.5, .65, '#bdb8ca'); text(c, 'IO4', 7.7, 13.6, .6, '#bdb8ca'); for (let i = 0; i < 8; i++) for (const y of [5.2, 15.8]) { c.fillStyle = AU; c.beginPath(); c.arc(9 + i, y, .28, 0, 7); c.fill(); }
  }
  function pico(c, parts = true) {
    box(c, 0, 0, 27, 21, .8, '#0e5a6b'); c.strokeStyle = '#ffffff22'; c.lineWidth = .12; c.beginPath(); c.roundRect(.35, .35, 26.3, 20.3, .6); c.stroke();
    names(c, 1.95, 'left', 19.05, 'right'); if (!parts) return; shapes(c, SHAPES.pico); text(c, 'Pico', 19.3, 9.6, 1.3, '#fff', 'center', 0, 800); text(c, 'MicroPython', 19.3, 11.4, .72, '#d8f3e4'); text(c, 'LED', 5.4, 8.5, .6, '#d8f3e4'); for (let i = 0; i < 20; i++) for (const y of [6.5, 14.5]) { c.fillStyle = AU; c.beginPath(); c.arc(3 + i, y, .28, 0, 7); c.fill(); }
  }
  function bluepill(c, parts = true) {
    box(c, 0, 0, 27, 21, .8, '#0e5a6b'); c.strokeStyle = '#ffffff22'; c.lineWidth = .12; c.beginPath(); c.roundRect(.35, .35, 26.3, 20.3, .6); c.stroke();
    names(c, 1.95, 'left', 19.05, 'right'); if (!parts) return; shapes(c, SHAPES.bluepill); text(c, 'PC13', 21.6, 9.2, .6, '#cfe0f2'); text(c, 'PWR', 21.6, 13.9, .6, '#cfe0f2'); for (let i = 0; i < 20; i++) for (const y of [6.5, 14.5]) { c.fillStyle = AU; c.beginPath(); c.arc(3 + i, y, .28, 0, 7); c.fill(); }
  }
  function lilygo(c, parts = true) { // x de la -8 la 35,5 față de UX
    box(c, -8, 4, 43.5, 12, .5, '#17161c'); for (const [x, y] of [[-7, 5], [-7, 15], [34.6, 5], [34.6, 15]]) { c.fillStyle = '#d9b35c'; c.beginPath(); c.arc(x, y, .6, 0, 7); c.fill(); c.fillStyle = '#6b6878'; c.beginPath(); c.arc(x, y, .36, 0, 7); c.fill(); }
    if (!parts) names(c, 5.75, 'right', 14.25, 'left'); text(c, 'LILYGO', 5.8, 14.95, 1, '#fff', 'center', 0, 800); text(c, 'NB-IoT', -3.6, 7, .66, '#bdb8ca'); text(c, 'GPS', -3.6, 13, .66, '#bdb8ca'); text(c, 'T-SIM7080G-S3', 12.9, 15.1, .7, '#bdb8ca');
    if (!parts) return; shapes(c, SHAPES.lilygo); zig(c, 33, 7.4, 4, 1.3, 1.4); Circuit.pins.forEach(p => { if (p.id.startsWith('uno.')) { const top = p.y < 10; text(c, p.label, p.x - Circuit.UX, top ? 3.6 : 16.4, .74, '#17161c', top ? 'left' : 'right', -Math.PI / 2); } });
  }
  // becurile de pe placă: [LED programabil x, y, r, LED de alimentare x, y, culoare]
  const LAMP = { esp32cam: [7.7, 12.2, .55, 7.7, 8, '#ff5a4a'], esp32py: [12.4, 7.5, .4, 12.4, 12, '#ff5a4a'], bluepill: [21.6, 8.2, .42, 21.6, 12.9, '#ff5a4a'], pico: [5.4, 7.6, .42, 5.4, 12.8, '#ff5a4a'], uno: [13.6, 5.3, .45, 24.4, 5.4, '#5be37d'], esp32: [12.4, 7.5, .4, 12.4, 12, '#ff5a4a'], esp32s3: [12.4, 11.6, .7, 7.9, 13.2, '#ff5a4a'], lilygo: [14.7, 10.4, 0, 9, 14.9, '#4aa3ff'] };
  function board(c) { // 33 x 21
    box(c, 0, 0, 33, 21, .5, '#fbfaf6'); box(c, 0, 10.15, 33, .7, 0, '#e2dfd6'); box(c, 0, 3.3, 33, .1, 0, '#e2dfd6'); box(c, 0, 17.6, 33, .1, 0, '#e2dfd6');
    for (const [y, col, s] of [[.35, '#e0392b', '+'], [2.65, '#2763d8', '−'], [18.35, '#e0392b', '+'], [20.65, '#2763d8', '−']]) { box(c, 1.4, y - .06, 30.2, .12, 0, col); const ty = y < 1 || (y > 18 && y < 19) ? y + .65 : y - .65; text(c, s, .85, ty, 1.3, col); text(c, s, 32.2, ty, 1.3, col); }
    for (let i = 1; i <= 30; i++) if (i === 1 || i % 5 === 0) { text(c, i, i + 1, 4.05, .72, '#8b867a'); text(c, i, i + 1, 16.95, .72, '#8b867a'); }
    for (const [r, y] of Object.entries({ j: 5, i: 6, h: 7, g: 8, f: 9, e: 12, d: 13, c: 14, b: 15, a: 16 })) { text(c, r, 1.05, y, .75, '#8b867a'); text(c, r, 32, y, .75, '#8b867a'); }
    Circuit.pins.forEach(p => { if (p.id.startsWith('bb.')) { box(c, p.x - .24, p.y - Circuit.BY - .24, .48, .48, .08, '#b9b4a6'); box(c, p.x - .17, p.y - Circuit.BY - .15, .34, .34, .05, '#3b3843'); } });
  }
  const DIG = ['#1b1a1e', '#7a4322', '#d92b26', '#f07f1c', '#f5cf25', '#2f9e4c', '#2b5fd6', '#8a43b8', '#8b8b8f', '#fff'];
  const bands = o => { const s = String(o); return [DIG[+s[0]], DIG[+s[1]], DIG[s.length - 2], '#c79a3a']; };
  const extent = d => { const b = [9, 9, -9, -9], g = (x0, y0, x1, y1) => { b[0] = Math.min(b[0], x0); b[1] = Math.min(b[1], y0); b[2] = Math.max(b[2], x1); b[3] = Math.max(b[3], y1); }; if (d.pins) return [0, 0, d.w, d.h]; d.legs.forEach(([x, y]) => g(x - .3, y - .3, x + .3, y + .3)); (d.art || []).forEach(q => q[0] === 'b' ? g(q[1], q[2], q[1] + q[3], q[2] + q[4]) : 'csg'.includes(q[0]) ? g(q[1] - q[3], q[2] - q[3], q[1] + q[3], q[2] + q[3]) : 0); return b; };
  return { bluepill, esp32cam, esp32py: esp32, box, text, uno, esp32, esp32s3, pico, lilygo, SHAPES, LAMP, board, bands, extent };
})();

class View2D {
  constructor(cv, app) { this.cv = cv; this.app = app; this.c = cv.getContext('2d'); this.k = 10; this.ox = 0; this.oy = 0; this.fitted = true; this.ptr = new Map(); this.bind(); }
  size() {
    const r = this.cv.getBoundingClientRect(); if (!r.width) return; this.w = r.width; this.h = r.height; this.d = Math.min(3, devicePixelRatio || 1);
    this.cv.width = r.width * this.d; this.cv.height = r.height * this.d; if (this.fitted) this.fit(); this.draw();
  }
  fit() { const [x, y, X, Y] = Circuit.bounds(this.app.st); this.k = Math.min(this.w / (X - x + 3.5), (this.h - 70) / (Y - y + 2.4)); this.ox = (this.w - (x + X) * this.k) / 2; this.oy = (this.h - 64 - (y + Y) * this.k) / 2; this.fitted = true; }
  project(p) { return { x: this.ox + p.x * this.k, y: this.oy + p.y * this.k }; }
  unproject(x, y) { return { x: (x - this.ox) / this.k, y: (y - this.oy) / this.k }; }
  unit() { return this.k; }
  zoom(f, x, y) { const n = Math.max(4, Math.min(60, this.k * f)); f = n / this.k; this.ox = x - (x - this.ox) * f; this.oy = y - (y - this.oy) * f; this.k = n; this.fitted = false; this.draw(); }
  bind() {
    const cv = this.cv, P = this.ptr;
    cv.addEventListener('wheel', e => { e.preventDefault(); this.zoom(Math.exp(-e.deltaY * .0016), e.offsetX, e.offsetY); }, { passive: false });
    cv.addEventListener('pointerdown', e => P.set(e.pointerId, { x: e.offsetX, y: e.offsetY }));
    cv.addEventListener('pointermove', e => {
      const o = P.get(e.pointerId); if (!o) return; const n = { x: e.offsetX, y: e.offsetY };
      if (P.size === 1) { if (this.app.dragging || !this.app.moved) return; this.ox += n.x - o.x; this.oy += n.y - o.y; this.fitted = false; }
      else if (P.size === 2) { const q = [...P].find(([i]) => i !== e.pointerId)[1], a = Math.hypot(o.x - q.x, o.y - q.y), b = Math.hypot(n.x - q.x, n.y - q.y); this.ox += (n.x - o.x) / 2; this.oy += (n.y - o.y) / 2; if (a > 10) this.zoom(b / a, (n.x + q.x) / 2, (n.y + q.y) / 2); }
      P.set(e.pointerId, n); this.draw();
    });
    for (const t of ['pointerup', 'pointercancel']) cv.addEventListener(t, e => P.delete(e.pointerId));
  }
  line(pts, w, col) { const c = this.c; c.lineWidth = w; c.strokeStyle = col; c.lineCap = c.lineJoin = 'round'; c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)); c.stroke(); }
  draw() {
    if (!this.w) return; const c = this.c, a = this.app, st = a.st, d = this.d, k = this.k;
    c.setTransform(d, 0, 0, d, 0, 0); c.fillStyle = a.desk; c.fillRect(0, 0, this.w, this.h);
    c.setTransform(d * k, 0, 0, d * k, d * this.ox, d * this.oy);
    this.grid(c, a, d, k); c.fillStyle = a.shade; c.beginPath(); const B = Circuit.BOARDS[Circuit.board].box; B ? c.roundRect(B[0] + .5, 4.6, B[1] - B[0], 12, .5) : c.roundRect(3.5, .6, 27, 21, .8); c.roundRect(.5, 24.6, 33, 21, .5); c.fill();
    c.save(); c.translate(Circuit.UX, 0); Draw[Circuit.board](c); c.restore(); c.save(); c.translate(0, Circuit.BY); Draw.board(c); c.restore();
    Circuit.pins.forEach(p => { if (p.id.startsWith('uno.')) Draw.box(c, p.x - .2, p.y - .2, .4, .4, .05, '#8f8a9c'); });
    const [lx, ly, lr, px, py, pc] = Draw.LAMP[Circuit.board], [li, lc] = a.boardLed(); if (lr) this.dot(Circuit.UX + lx, ly, lr, li, lc); this.dot(Circuit.UX + px, py, .38, a.powerLed(), pc);
    a.glow.forEach(p => { c.strokeStyle = '#e8308c'; c.lineWidth = .16; c.beginPath(); c.arc(p.x, p.y, .42, 0, 7); c.stroke(); });
    for (const p of st.parts) this.item(p);
    for (const w of st.wires) {
      const pts = Circuit.wirePts(Circuit.find(st, w.a), Circuit.find(st, w.b), w.id, 26, w.r), tidy = w.r && w.r.k === Route.key(Circuit.find(st, w.a), Circuit.find(st, w.b)), e = tidy ? .25 : .34, sel = a.sel === w.id;
      c.save(); c.translate(.18, .28); this.line(pts, .42, '#00000030'); c.restore();
      if (sel) this.line(pts, .95, '#e8308c'); this.line(pts, .46, w.color); this.line(pts, .12, '#ffffff66');
      for (const p of [w.a, w.b]) { const q = Circuit.find(st, p); Draw.box(c, q.x - e, q.y - e, 2 * e, 2 * e, tidy ? e : .12, tidy ? '#4a4757' : '#24222b'); }
    }
    if (a.pend) { const p = a.pend, q = a.target || a.cursor; c.strokeStyle = '#e8308c'; c.lineWidth = .3; c.beginPath(); c.arc(p.x, p.y, .7, 0, 7); c.stroke(); if (q) { this.line(Circuit.wirePts(p, { ...q, free: !a.target }, 1), .46, a.wireColor); } }
    if (a.target) { c.strokeStyle = '#e8308c'; c.lineWidth = .3; c.beginPath(); c.arc(a.target.x, a.target.y, .7, 0, 7); c.stroke(); }
  }
  control(p) {
    const c = this.c, L = Circuit.legs(p), sel = this.app.sel === p.id, x = L.reduce((s, l) => s + l.x, 0) / L.length, y = L.reduce((s, l) => s + l.y, 0) / L.length, q = p.rot % 2;
    c.save(); c.translate(x, y); c.strokeStyle = '#9aa0a8'; c.lineWidth = .24; L.forEach(l => { c.beginPath(); c.moveTo(l.x - x, l.y - y); c.lineTo((l.x - x) * .7, (l.y - y) * .5); c.stroke(); });
    const w = p.type === 'btn' ? 2.5 : q ? 3.2 : 5, h = p.type === 'btn' ? 2.5 : q ? 5 : 3.2; Draw.box(c, -w / 2 + .2, -h / 2 + .25, w, h, .3, '#00000030'); if (sel) { c.strokeStyle = '#e8308c'; c.lineWidth = .6; c.beginPath(); c.roundRect(-w / 2, -h / 2, w, h, .3); c.stroke(); }
    if (p.type === 'btn') { Draw.box(c, -1.25, -1.25, 2.5, 2.5, .3, '#33303c'); Draw.box(c, -1.05, -1.05, 2.1, 2.1, .2, '#c3c8d0'); c.fillStyle = p.on ? '#8e1d14' : '#d6402f'; c.beginPath(); c.arc(0, 0, p.on ? .62 : .75, 0, 7); c.fill(); if (!p.on) { c.fillStyle = '#ffffff55'; c.beginPath(); c.arc(-.2, -.25, .25, 0, 7); c.fill(); } }
    else { Draw.box(c, -w / 2, -h / 2, w, h, .3, '#1f58c4'); c.fillStyle = '#e9edf3'; c.beginPath(); c.arc(0, 0, 1.45, 0, 7); c.fill(); c.rotate((-135 + 2.7 * p.c.v) * Math.PI / 180); Draw.box(c, -.17, -1.35, .34, 1.2, .1, '#e0392b'); }
    c.restore();
  }
  dot(x, y, r, i, col) { const c = this.c; Draw.box(c, x - r, y - r * .6, r * 2, r * 1.2, .1, i > .05 ? col : '#e9e4f5'); if (i > .05) { c.globalAlpha = Math.min(1, i); const g = c.createRadialGradient(x, y, 0, x, y, 1.8); g.addColorStop(0, col); g.addColorStop(1, col + '00'); c.fillStyle = g; c.fillRect(x - 2, y - 2, 4, 4); c.globalAlpha = 1; } }
  // hârtie milimetrică: un pas = 2,54 mm, linii groase din 5 în 5
  grid(c, a, d, k) {
    const x0 = Math.floor(-this.ox / k), y0 = Math.floor(-this.oy / k), x1 = x0 + this.w / k + 2, y1 = y0 + this.h / k + 2, px = 1 / k; for (const [st, col] of k > 7 ? [[1, a.dark ? '#ffffff0b' : '#0b4f7c12'], [5, a.dark ? '#ffffff1c' : '#0b4f7c2b']] : [[5, a.dark ? '#ffffff14' : '#0b4f7c22']]) { c.beginPath(); for (let x = Math.ceil(x0 / st) * st; x < x1; x += st) { c.moveTo(x, y0); c.lineTo(x, y1); } for (let y = Math.ceil(y0 / st) * st; y < y1; y += st) { c.moveTo(x0, y); c.lineTo(x1, y); } c.strokeStyle = col; c.lineWidth = px; c.stroke(); }
  }
  item(p) { const t = p.type; if (t === 'servo' || t === 'sonar') this.module(p); else if (['led', 'res', 'btn', 'pot'].includes(t)) this.part(p); else this.art(p); }
  // desen generic din lista de forme a piesei
  art(p) {
    const c = this.c, a = this.app, d = Circuit.DEF[p.type], mod = !!d.pins, sel = a.sel === p.id, L = mod ? null : Circuit.legs(p); c.save();
    if (mod) { c.translate(p.x, p.y); if (!d.bare) Draw.box(c, .5, .6, d.w, d.h, .4, a.shade); } else { c.strokeStyle = '#9aa0a8'; c.lineWidth = .22; c.translate(p.x, p.y); c.rotate((p.rot || 0) * Math.PI / 2); d.legs.forEach(([x, y]) => { c.beginPath(); c.arc(x, y, .16, 0, 7); c.stroke(); }); }
    const pc = typeof Look !== 'undefined' && Look.isPcb(p.type, d); if (pc) c.drawImage(Look.flat(p.type, d), 0, 0, d.w, d.h); this.prims((pc ? d.art.slice(1) : [...d.art]).sort((x, y) => this.top(x) - this.top(y)), p, d);
    if (sel) { c.strokeStyle = '#e8308c'; c.lineWidth = .4; c.beginPath(); if (mod) c.roundRect(-.3, -.3, d.w + .6, d.h + .6, .6); else { const b = Draw.extent(d); c.roundRect(b[0] - .3, b[1] - .3, b[2] - b[0] + .6, b[3] - b[1] + .6, .5); } c.stroke(); }
    if (mod) d.pins.forEach(([n, x, y]) => { Draw.box(c, x - .2, y - .2, .4, .4, .05, '#b9b4c6'); Draw.text(c, n, x, y + 1, .72, d.bare ? (a.dark ? '#fff' : '#14212e') : '#fff', 'right', -Math.PI / 2); });
    c.restore();
  }
  top(q) { return { b: q[6], c: q[5], s: q[4] + q[3], t: q[6] ?? 1, g: q[5] + .01, l: q[6] + .01, x: q[5] + .01, m: 0 }[q[0]] || (q[0] === 'm' ? Math.max(...q[3].map(x => this.top(x))) : 0); }
  prims(l, p, d) {
    const c = this.c, a = this.app, dot = (x, y, r, f) => { c.fillStyle = f; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };
    for (const q of l) switch (q[0]) {
      case 'b': { c.save(); if (q[8]) c.rotate(q[8] * Math.PI / 180); const [, x, y, w, h, z0, z1, f] = q, H = Math.min(1.2, (z1 - z0) * .14); if (H > .1) Draw.box(c, x + H, y + H * 1.2, w, h, .15, '#00000026'); Draw.box(c, x, y, w, h, Math.min(.25, w / 4, h / 4), f); if (H > .1) Draw.box(c, x + .08, y + .08, w - .16, Math.min(.22, h / 5), .06, '#ffffff2e'); c.restore(); break; }
      case 'c': { const [, x, y, r, z0, z1, f] = q, H = Math.min(1.2, (z1 - z0) * .14); if (H > .1) dot(x + H, y + H * 1.2, r, '#00000026'); dot(x, y, r, f); if (H > .1) { c.strokeStyle = '#ffffff30'; c.lineWidth = .1; c.beginPath(); c.arc(x, y, r - .06, 3.2, 5.6); c.stroke(); } break; }
      case 's': { const [, x, y, r, , f] = q; dot(x, y, r, f); const g = c.createRadialGradient(x - r * .35, y - r * .4, 0, x, y, r); g.addColorStop(0, '#ffffff88'); g.addColorStop(.5, '#ffffff10'); g.addColorStop(1, '#00000030'); dot(x, y, r, g); break; }
      case 't': Draw.text(c, q[1], q[2], q[3], q[4], q[5], 'center', 0, 700); break;
      case 'g': { const [, x, y, r, , , off, k] = q, [f, I] = a.lamp(p, k); dot(x, y, r, I > .02 ? f : off); if (I > .02) { const R = r + .8 + r * 1.6 * I, g = c.createRadialGradient(x, y, r * .3, x, y, R); g.addColorStop(0, f + 'cc'); g.addColorStop(1, f + '00'); dot(x, y, R, g); dot(x, y, r * .55, `rgba(255,255,255,${.75 * I})`); } break; }
      case 'l': { const [, x, y, w, h, , , off, k] = q, [f, I] = a.lamp(p, k); Draw.box(c, x, y, w, h, .2, off); if (I > .02) { c.globalAlpha = Math.min(1, .3 + I); Draw.box(c, x, y, w, h, .2, f); c.globalAlpha = 1; } break; }
      case 'x': { const [, x, y, w, h, , pw, ph] = q; c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.translate(x, y); c.scale(w / pw, h / ph); d.scr(c, p, a.dev(p) || {}, a.on(p)); c.restore(); break; }
      case 'm': c.save(); c.translate(q[1], q[2]); c.rotate(-(a.angle(p)) * Math.PI / 180); this.prims([...q[3]].sort((x, y) => this.top(x) - this.top(y)), p, d); c.restore(); break;
    }
  }
  module(p) {
    const c = this.c, a = this.app, sel = a.sel === p.id, d = Circuit.DEF[p.type]; c.save(); c.translate(p.x, p.y);
    const S = (x, y, w, h, r) => { Draw.box(c, x + .5, y + .6, w, h, r, a.shade); if (sel) { c.strokeStyle = '#e8308c'; c.lineWidth = .5; c.beginPath(); c.roundRect(x, y, w, h, r); c.stroke(); } };
    if (p.type === 'servo') {
      ['#7a4322', '#d92b26', '#f07f1c'].forEach((k, i) => { c.strokeStyle = k; c.lineWidth = .5; c.beginPath(); c.moveTo(9.6 + i * .45, 5.4); c.bezierCurveTo(9.6 + i * .45, 8.4, 5 + i, 6, 5 + i, 8.6); c.stroke(); });
      S(.2, 1, 12.6, 4.8, .5); Draw.box(c, .2, 1, 12.6, 4.8, .5, '#1f58c4'); Draw.box(c, 2, 1, 9, 4.8, .3, '#2f74e8'); for (const x of [1.1, 11.9]) { c.fillStyle = '#153c86'; c.beginPath(); c.arc(x, 3.4, .5, 0, 7); c.fill(); }
      c.fillStyle = '#1f58c4'; c.beginPath(); c.arc(4.4, 3.4, 2.2, 0, 7); c.fill(); c.save(); c.translate(4.4, 3.4); c.rotate(-(a.ang[p.id] ?? 90) * Math.PI / 180); c.save(); c.translate(.2, .3); Draw.box(c, -.8, -.75, 5.3, 1.5, .75, '#00000040'); c.restore(); Draw.box(c, -.8, -.75, 5.3, 1.5, .75, '#fff'); c.fillStyle = '#8b8f97'; for (const x of [0, 1.8, 2.8, 3.8]) { c.beginPath(); c.arc(x, 0, x ? .2 : .45, 0, 7); c.fill(); } c.restore();
      Draw.box(c, 4.4, 8.3, 3.2, 1.4, .15, '#24222b');
    } else {
      S(0, 0, 18, 8, .4); Draw.box(c, 0, 0, 18, 8, .4, '#1565a8'); for (const x of [4, 14]) { c.fillStyle = '#c9ced6'; c.beginPath(); c.arc(x, 3.5, 3.1, 0, 7); c.fill(); c.fillStyle = '#5b606b'; c.beginPath(); c.arc(x, 3.5, 2.5, 0, 7); c.fill(); c.strokeStyle = '#8c929e'; c.lineWidth = .12; for (let i = -2; i < 3; i++) { const h = Math.sqrt(6.2 - i * i); c.beginPath(); c.moveTo(x + i, 3.5 - h); c.lineTo(x + i, 3.5 + h); c.moveTo(x - h, 3.5 + i); c.lineTo(x + h, 3.5 + i); c.stroke(); } }
      Draw.box(c, 7.7, .6, 2.6, 1.1, .5, '#d5d9de'); Draw.text(c, 'HC-SR04', 9, 2.7, .62, '#fff'); Draw.box(c, 6.5, 6.4, 4, 1.2, .1, '#24222b');
    }
    d.pins.forEach(([n, x, y]) => { Draw.box(c, x - .2, y - .2, .4, .4, .05, '#b9b4c6'); Draw.text(c, n, x + (p.type === 'servo' ? 0 : .05), p.type === 'servo' ? y + 1.15 : y - 1.05, .8, p.type === 'servo' ? (a.dark ? '#fff' : '#14212e') : '#fff', p.type === 'servo' ? 'right' : 'left', -Math.PI / 2); });
    c.restore();
  }
  part(p) {
    if (p.type === 'btn' || p.type === 'pot') return this.control(p);
    const c = this.c, a = this.app, [A, B] = Circuit.legs(p), sel = a.sel === p.id, mx = (A.x + B.x) / 2, my = (A.y + B.y) / 2, an = Math.atan2(B.y - A.y, B.x - A.x);
    c.save(); c.translate(mx, my); c.rotate(an); if (a.dragging === p.id && a.badDrop) c.globalAlpha = .5;
    if (p.type === 'res') {
      if (sel) { c.strokeStyle = '#e8308c'; c.lineWidth = .3; c.beginPath(); c.roundRect(-1.75, -.75, 3.5, 1.5, .7); c.stroke(); }
      Draw.box(c, -1.4, -.2, 3.1, 1, .5, '#00000026'); c.strokeStyle = '#9aa0a8'; c.lineWidth = .18; c.beginPath(); c.moveTo(-2, 0); c.lineTo(2, 0); c.stroke();
      Draw.box(c, -1.4, -.45, 2.8, .9, .4, '#e2c391'); Draw.box(c, -1.2, -.36, 2.4, .2, .1, '#f3dfba'); Draw.bands(p.ohm).forEach((b, i) => Draw.box(c, [-1.02, -.55, -.08, .75][i], -.45, .26, .9, 0, b));
    } else {
      // LED văzut din față, aplecat peste placă: piciorul lung (+) și cel scurt (−) rămân la vedere până în găuri
      const L = Circuit.LED[p.color], I = a.bright(p.id), dead = a.sim && a.sim.burnt.has(p.id), col = dead ? '#3a3533' : L.hex, Y = -1.62, body = () => { c.beginPath(); c.moveTo(-.76, -.86); c.lineTo(-.76, -1.62); c.arc(0, -1.62, .76, Math.PI, 0); c.lineTo(.76, -.86); c.closePath(); };
      if (I > .02) { const R = 1.5 + 2.6 * I, g = c.createRadialGradient(0, Y, .3, 0, Y, R); g.addColorStop(0, L.hex + 'ee'); g.addColorStop(.4, L.hex + '66'); g.addColorStop(1, L.hex + '00'); c.fillStyle = g; c.beginPath(); c.arc(0, Y, R, 0, 7); c.fill(); }
      if (sel) { c.strokeStyle = '#e8308c'; c.lineWidth = .3; c.beginPath(); c.roundRect(-1.12, -2.68, 2.24, 2.36, .9); c.stroke(); }
      c.lineCap = c.lineJoin = 'round'; for (const [w, q] of [[.32, '#3d434b'], [.2, '#d3d8de']]) { c.strokeStyle = q; c.lineWidth = w; c.beginPath(); c.moveTo(-.5, 0); c.lineTo(-.5, -.28); c.lineTo(-.3, -.44); c.lineTo(-.3, -.7); c.moveTo(.5, 0); c.lineTo(.5, -.22); c.lineTo(.3, -.5); c.lineTo(.3, -.7); c.stroke(); }
      for (const x of [-.5, .5]) { c.beginPath(); c.arc(x, 0, .25, 0, 7); c.fillStyle = '#d3d8de'; c.fill(); c.strokeStyle = '#3d434b'; c.lineWidth = .09; c.stroke(); }
      Draw.box(c, -.8, -2.2, 1.9, 1.7, .5, '#00000022'); c.globalAlpha *= dead ? 1 : .93; c.fillStyle = col; body(); c.fill(); c.strokeStyle = '#00000055'; c.lineWidth = .08; c.stroke(); c.beginPath(); c.roundRect(-.98, -.92, 1.84, .32, .08); c.fill(); c.stroke(); c.globalAlpha = a.dragging === p.id && a.badDrop ? .5 : 1;
      if (!dead) { c.strokeStyle = '#00000038'; c.lineWidth = .13; c.beginPath(); c.moveTo(-.3, -.92); c.lineTo(-.3, -1.5); c.moveTo(.3, -.92); c.lineTo(.3, -1.3); c.lineTo(-.02, -1.62); c.stroke(); } c.strokeStyle = '#ffffff99'; c.lineWidth = .13; c.beginPath(); c.arc(0, -1.62, .54, Math.PI * 1.02, Math.PI * 1.42); c.stroke();
      if (I > .05) { c.fillStyle = `rgba(255,255,255,${.35 + .6 * I})`; c.beginPath(); c.arc(0, Y, .42, 0, 7); c.fill(); }
      for (const [x, q, t] of [[-1.12, '#c4271b', '+'], [1.12, '#24222b', '−']]) { c.save(); c.translate(x, .04); c.beginPath(); c.arc(0, 0, .37, 0, 7); c.fillStyle = '#fff'; c.fill(); c.strokeStyle = q; c.lineWidth = .07; c.stroke(); c.lineCap = 'butt'; c.lineWidth = .13; c.rotate(-an); c.beginPath(); c.moveTo(-.2, 0); c.lineTo(.2, 0); if (t === '+') { c.moveTo(0, -.2); c.lineTo(0, .2); } c.stroke(); c.restore(); }
    }
    c.restore();
  }
}
