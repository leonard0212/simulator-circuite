class View3D {
  constructor(cv, app) {
    this.cv = cv; this.app = app; const T = THREE, r = this.r = new T.WebGLRenderer({ canvas: cv, antialias: true });
    r.shadowMap.enabled = true; r.shadowMap.type = T.PCFShadowMap; r.toneMapping = T.NeutralToneMapping; r.info.autoReset = true;
    const s = this.s = new T.Scene(), env = s.environment = Look.studio(r); void env;
    this.cam = new T.PerspectiveCamera(32, 1, 1, 400);
    const sun = this.sun = new T.DirectionalLight('#fffaf2', 2.1); sun.position.set(-26, 46, 14); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 5; sun.shadow.bias = -.0006; sun.shadow.normalBias = .05; Object.assign(sun.shadow.camera, { left: -46, right: 46, top: 46, bottom: -46, near: 5, far: 110 }); s.add(sun);
    this.floor = this.mesh(new T.PlaneGeometry(600, 600), new T.MeshStandardMaterial({ roughness: .95, envMapIntensity: .3 }), 0, 0, 0); this.floor.rotation.x = -Math.PI / 2; this.floor.castShadow = false;
    this.root = new T.Group(); this.root.position.set(-16.5, 0, -22.5); s.add(this.root); this.static();
    this.dyn = new T.Group(); this.root.add(this.dyn); this.over = new T.Group(); this.root.add(this.over);
    this.smoke = new Look.Smoke(this.root); this.puffed = new Set(); this.lights = [0, 1, 2, 3].map(() => { const l = new T.PointLight('#fff', 0, 24, 1.7); this.root.add(l); return l; });
    this.sprite = this.glowTex(); this.leds = new Map(); this.movers = new Map(); this.v = new T.Vector3(); this.ray = new T.Raycaster();
    this.ctl = new Vendor.OrbitControls(this.cam, cv); Object.assign(this.ctl, { maxPolarAngle: 1.45, minDistance: 14, maxDistance: 170, enableDamping: true, dampingFactor: .12 }); this.ctl.addEventListener('change', () => this.dirty = true); this.dirty = true; this.fitted = true; this.ctl.addEventListener('start', () => this.fitted = false);
    this.theme();
  }
  mat(c, o) { return Look.mat(c, o); }
  mesh(g, m, x, y, z, par) { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; (par || this.s).add(o); return o; }
  // cutie cu colț (x,y) în planul circuitului și z de jos în sus
  box(x, y, z, w, d, h, m, par = this.root) { return this.mesh(Look.boxGeo(w, h, d, !Array.isArray(m)), m, x + w / 2, z + h / 2, y + d / 2, par); }
  tex(w, h, f, k = 44) { const c = document.createElement('canvas'); c.width = w * k; c.height = h * k; const x = c.getContext('2d'); x.scale(k, k); f(x); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = this.r.capabilities.getMaxAnisotropy(); return t; }
  slab(x, y, z, w, d, h, side, t, o) { const m = this.mat(side), b = this.mesh(new THREE.BoxGeometry(w, h, d), [m, m, Look.board(t.image, t, o), m, m, m], x + w / 2, z + h / 2, y + d / 2, this.root); if (z < .5) { const s = Look.contact(w, d); s.position.x += x; s.position.z += y; this.root.add(s); } return b; }
  glowTex() { return this.tex(1, 1, c => { const g = c.createRadialGradient(.5, .5, 0, .5, .5, .5); g.addColorStop(0, '#fff'); g.addColorStop(.25, '#ffffff88'); g.addColorStop(1, '#ffffff00'); c.fillStyle = g; c.fillRect(0, 0, 1, 1); }, 128); }
  static() {
    const all = this.root; this.root = this.base = new THREE.Group(); all.add(this.base);
    const T = THREE, UX = Circuit.UX, blk = this.mat('#2a2831'), met = this.mat('#cfd3d9', { metalness: .9, roughness: .28 }), pcb = z => 1.03 + z, up = 1.03;
this.boardName = Circuit.board; const E = /^esp32(py)?$/.test(Circuit.board), SH = Draw.SHAPES[Circuit.board], LY = Circuit.board === 'lilygo'; if (LY) this.slab(-5, 4, .4, 43.5, 12, .63, '#17161c', this.tex(43.5, 12, c => { c.translate(8, -4); Draw.lilygo(c, false); }, 40)); else this.slab(UX, 0, .4, 27, 21, .63, '#b9a673', this.tex(27, 21, c => Draw[Circuit.board](c, false)));
    this.slab(0, Circuit.BY, 0, 33, 21, 3.3, '#f3f1ea', this.tex(33, 21, c => Draw.board(c), 40), { bumpScale: 2.2, metalness: 0 });
    const B = (x, y, w, d, h, m, z = up) => this.box(UX + x, y, z, w, d, h, m);
    if (SH) {
      const mm = {}, mt = q => mm[q.f] ||= this.mat(q.f, q.m ? { metalness: .85, roughness: .35 } : {});
      for (const q of SH) { const h = q.z1 - q.z0, m = mt(q); if (q.r) { this.mesh(new T.CylinderGeometry(q.r, q.r, h, 32), m, UX + q.x, q.z0 + h / 2, q.y, this.root); continue; } if (q === SH[0] && !LY) { this.slab(UX + q.x, q.y, q.z0, q.w, q.d, h, q.f, this.tex(q.w, q.d, c => { c.translate(-q.x, -q.y); Draw[Circuit.board](c); })); continue; }
        if (!q.t) { B(q.x, q.y, q.w, q.d, h, m, q.z0); continue; } const t = this.tex(q.w, q.d, c => { c.fillStyle = q.f; c.fillRect(0, 0, q.w, q.d); Draw.text(c, q.t[0], q.w / 2, q.d / 2 - (q.t[2] ? .8 : 0), q.t[1], q.tc || '#4b5058', 'center', 0, 800); if (q.t[2]) Draw.text(c, q.t[2], q.w / 2, q.d / 2 + 1, q.t[3], '#4b5058'); }); this.box(UX + q.x, q.y, q.z0, q.w, q.d, h, [m, m, new T.MeshStandardMaterial({ map: t, metalness: q.m ? .5 : 0, roughness: .45 }), m, m, m]); }
      const [lx, ly, lr, px, py, pc] = Draw.LAMP[Circuit.board], z = LY ? 1.03 : 4.03, lm = c => this.mat('#e9e4f5', { emissive: c, emissiveIntensity: 0 }); this.l13 = lr ? B(lx - .7, ly - .7, 1.4, 1.4, .5, lm('#fff'), z) : { material: lm('#fff') }; this.lon = B(px - .4, py - .25, .8, .5, .3, lm(pc), z);
      if (!LY) for (const p of Circuit.BOARDS[Circuit.board].pins) this.mesh(new T.CylinderGeometry(.13, .13, .7, 8), this.mat('#d9b35c', { metalness: .8, roughness: .35 }), p.x, 4.2, p.y < 10 ? (['pico', 'bluepill'].includes(Circuit.board) ? 6.5 : 5.2) : ['pico', 'bluepill'].includes(Circuit.board) ? 14.5 : 15.8, this.root);
    } else if (E) {
      const dk = this.mat('#1d1b24'), au = this.mat('#d9b35c', { metalness: .8, roughness: .35 }), Z = 3.4; B(5.4, 2.45, 15.2, 1.1, 3.3, blk); B(5.4, 17.45, 15.2, 1.1, 3.3, blk); B(5.4, 4.7, 15.2, 1, 2.3, blk); B(5.4, 15.3, 15.2, 1, 2.3, blk);
      this.slab(UX + 3.6, 4.6, Z, 19.6, 11.8, .63, '#1d1b24', this.tex(19.6, 11.8, c => { c.translate(-3.6, -4.6); Draw.esp32(c); })); for (let i = 0; i < 15; i++) for (const y of [5.2, 15.8]) this.mesh(new T.CylinderGeometry(.13, .13, .7, 8), au, UX + 6 + i, Z + .8, y, this.root);
      B(2.6, 8.6, 3, 3.8, 1.1, met, Z + .63); const can = this.tex(7.4, 7.2, c => { c.fillStyle = '#c3c8cf'; c.fillRect(0, 0, 8, 8); Draw.text(c, 'ESP32', 3.7, 3, 1.6, '#4b5058', 'center', 0, 800); Draw.text(c, 'WROOM-32', 3.7, 4.8, .95, '#4b5058'); }); const cs = this.mat('#c3c8cf', { metalness: .85, roughness: .35 }); this.box(UX + 13.9, 6.9, Z + .63, 7.4, 7.2, 1, [cs, cs, new T.MeshStandardMaterial({ map: can, metalness: .5, roughness: .45 }), cs, cs, cs]);
      B(8.2, 9.2, 2.6, 2.6, .5, blk, Z + .63); for (const y of [6.6, 13.2]) { B(7, y, 1.5, 1.2, .7, met, Z + .63); this.mesh(new T.CylinderGeometry(.32, .32, .3, 16), blk, UX + 7.75, Z + 1.45, y + .6, this.root); }
      this.l13 = B(12, 7.2, .8, .5, .3, this.mat('#e9e4f5', { emissive: '#2f8bff', emissiveIntensity: 0 }), Z + .63); this.lon = B(12, 11.8, .8, .5, .3, this.mat('#e9e4f5', { emissive: '#ff3b2f', emissiveIntensity: 0 }), Z + .63);
    } else {
    B(-2.4, 3.2, 6.4, 4.7, 4.2, met); B(-2.44, 3.7, .1, 3.7, 3.2, blk, 1.5); B(-.8, 15.2, 5.6, 3.6, 4.2, blk);
    const j = this.mesh(new T.CylinderGeometry(1.25, 1.25, .1, 28), this.mat('#0c0b10'), UX - .84, 3.2, 17, this.root); j.rotation.z = Math.PI / 2;
    B(11.6, 11.5, 14, 3, 1.4, blk, 1.4); for (let i = 0; i < 14; i++) { B(12 + i, 11.1, .45, .4, .9, met); B(12 + i, 14.5, .45, .4, .9, met); } this.mesh(new T.CylinderGeometry(.4, .4, .04, 20), this.mat('#0f0e13'), UX + 12.4, 2.81, 13, this.root);
    const lbl = this.tex(9, 1.6, c => Draw.text(c, 'ATMEGA328P', 4.5, .8, 1.15, '#bdb8ca')), lp = this.mesh(new T.PlaneGeometry(9, 1.6), new T.MeshBasicMaterial({ map: lbl, transparent: true }), UX + 18.6, 2.83, 13, this.root); lp.rotation.x = -Math.PI / 2; lp.castShadow = false;
    for (const [x, y, w, d, c] of [[6.2, 9.4, .95, .5, '#1b1c20'], [6.2, 10.4, .95, .5, '#1b1c20'], [4.9, 9.4, .5, .95, '#a98a63'], [10.2, 12.2, .5, .95, '#a98a63'], [10.2, 14, .5, .95, '#a98a63'], [4.6, 11.4, 1.6, 1.6, '#1b1c20'], [22.6, 9.4, .95, .5, '#1b1c20'], [24, 9.4, .95, .5, '#a98a63'], [5.4, 14.2, 1.3, .9, '#1b1c20']]) B(x, y, w, d, w * d > 1 ? .5 : .28, this.mat(c)); const xt = this.mesh(new T.CapsuleGeometry(.95, 1.9, 6, 20), met, UX + 8, 1.6, 13.1, this.root); xt.rotation.x = Math.PI / 2; xt.scale.set(1, 1, .75);
    B(1.2, .7, 2.2, 2, 1, met); this.mesh(new T.CylinderGeometry(.6, .6, .5, 24), this.mat('#d6402f'), UX + 2.3, 2.2, 1.7, this.root);
    for (const x of [6.4, 9]) { this.mesh(new T.CylinderGeometry(1.05, 1.05, 2.1, 28), met, UX + x, 2.1, 17.2, this.root); const t = this.mesh(new T.CylinderGeometry(1.06, 1.06, .5, 28, 1, true, 0, 2), blk, UX + x, 2.8, 17.2, this.root); t.castShadow = false; }
    B(6.9, .4, 10.1, 1.2, 3.3, blk); B(17.5, .4, 8, 1.2, 3.3, blk); B(11.5, 19.4, 7, 1.2, 3.3, blk); B(19.5, 19.4, 6, 1.2, 3.3, blk);
    }
    const un = Circuit.pins.filter(p => p.id.startsWith('uno.')), im = new T.InstancedMesh(new T.PlaneGeometry(.46, .46).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ color: '#9a94aa', roughness: .5, metalness: .6 }), un.length); un.forEach((p, i) => im.setMatrixAt(i, new T.Matrix4().makeTranslation(p.x, p.z - .005, p.y))); this.root.add(im);
    const im2 = new T.InstancedMesh(new T.PlaneGeometry(.28, .28).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#0b0a0e' }), un.length); un.forEach((p, i) => im2.setMatrixAt(i, new T.Matrix4().makeTranslation(p.x, p.z + .005, p.y))); this.root.add(im2);
    if (!E && !SH) { this.l13 = B(13.15, 5, .9, .6, .35, this.mat('#e9e4f5', { emissive: '#ffab1a', emissiveIntensity: 0 })); this.lon = B(24, 5.1, .8, .6, .35, this.mat('#e9e4f5', { emissive: '#36e062', emissiveIntensity: 0 })); }
    this.root = all;
  }
  // macheta proiectului ghidat, în spatele plăcii
  scenery() { if (this.prop && this.prop.parent) { this.clear(this.prop); this.root.remove(this.prop); } this.prop = Scene.build(this); this.root.add(this.prop); this.dirty = true; if (this.fitted) this.fit(); }
  dim(k) { const e = k ?? 1; if (this.dk === e) return; this.dk = e; this.sun.intensity = 2.1 * e; this.s.environmentIntensity = .25 + .75 * e; this.floor.material.color.set(this.app.dark ? this.app.desk : '#c4ced6').multiplyScalar(.18 + .82 * e); this.s.background && this.s.background.isColor && (this.bg0 ||= this.s.background.clone(), this.s.background.copy(this.bg0).multiplyScalar(.18 + .82 * e)); this.dirty = true; }
  board() { if (this.boardName === Circuit.board) return; this.clear(this.base); this.root.remove(this.base); this.static(); this.dirty = true; }
  tube(pts, r, m, par, seg) { const T = THREE, o = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p => new T.Vector3(p.x, p.z, p.y))), seg || pts.length * 2, r, 10), m); o.castShadow = o.receiveShadow = true; par.add(o); return o; }
  clear(g) { g.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) [].concat(o.material).forEach(m => { if (!m.keep) m.dispose(); }); }); g.clear(); }
  rebuild() {
    const T = THREE, a = this.app, g = this.dyn; this.clear(g); this.leds.clear(); this.movers.clear(); (this.screens || []).forEach(s => s.t.dispose()); this.screens = []; this.lamps = []; const pink = '#e8308c';
    for (const p of a.st.parts) {
      if (!['led', 'res', 'btn', 'pot', 'servo', 'sonar'].includes(p.type)) { this.art(p, a.sel === p.id); continue; }
      if (!['led', 'res'].includes(p.type)) { this.extra(p, a.sel === p.id ? { emissive: pink, emissiveIntensity: .16 } : {}); continue; }
      const [A, B] = Circuit.legs(p), sel = a.sel === p.id, mx = (A.x + B.x) / 2, my = (A.y + B.y) / 2, an = Math.atan2(B.y - A.y, B.x - A.x), z = A.z, leg = this.mat('#c9cdd3', { metalness: .9, roughness: .3 }), em = sel ? { emissive: pink, emissiveIntensity: .45 } : {};
      if (p.type === 'res') {
        const h = z + .75, at = t => ({ x: A.x + (B.x - A.x) * t, y: A.y + (B.y - A.y) * t });
        this.tube([{ ...at(0), z: z - .5 }, { ...at(0), z: h - .25 }, { ...at(.06), z: h }, { ...at(.5), z: h }, { ...at(.94), z: h }, { ...at(1), z: h - .25 }, { ...at(1), z: z - .5 }], .1, leg, g, 60);
        const b = new T.Group(); b.position.set(mx, h, my); b.rotation.y = -an; g.add(b);
        const prof = [[0, -1.4], [.3, -1.38], [.46, -1.2], [.46, -.85], [.38, -.7], [.38, .7], [.46, .85], [.46, 1.2], [.3, 1.38], [0, 1.4]].map(q => new T.Vector2(...q)), bd = this.mesh(new T.LatheGeometry(prof, 28), this.mat('#dfbd88', em), 0, 0, 0, b); bd.rotation.z = -Math.PI / 2;
        Draw.bands(p.ohm).forEach((c, i) => { const k = this.mesh(new T.CylinderGeometry(i % 3 ? .395 : .475, i % 3 ? .395 : .475, .24, 28, 1), this.mat(c), [-1, -.42, .02, 1][i], 0, 0, b); k.rotation.z = Math.PI / 2; });
      } else {
        const L = Circuit.LED[p.color], dead = a.sim && a.sim.burnt.has(p.id), hq = this.q > 1, m = new T.MeshPhysicalMaterial({ color: dead ? '#2c2826' : L.hex, roughness: dead ? .7 : .07, clearcoat: 1, clearcoatRoughness: .08, ...(hq && !dead ? { transmission: .92, thickness: 1.6, ior: 1.52, attenuationColor: L.hex, attenuationDistance: 1.9 } : { transparent: true, opacity: dead ? 1 : .74 }), emissive: sel ? pink : L.hex, emissiveIntensity: sel ? .35 : 0 }), b = z + 1.5;
        for (const [q, s] of [[A, -.3], [B, .3]]) this.tube([{ x: q.x, y: q.y, z: z - .5 }, { x: q.x, y: q.y, z: z + .5 }, { x: mx + (q.x - mx) * .6, y: my + (q.y - my) * .6, z: b + .2 }], .1, leg, g, 14);
        const G = new T.Group(); G.position.set(mx, b, my); G.rotation.y = -an; g.add(G);
        { const P = (x, y) => new T.Vector2(x, y), pr = [P(0, 0), P(1.14, 0), P(1.16, .05), P(1.16, .36), P(1.12, .42), P(1, .44), P(.98, .5), P(.98, 2.1)]; for (let i = 1; i <= 14; i++) { const u = i / 14 * Math.PI / 2; pr.push(P(.98 * Math.cos(u), 2.1 + .98 * Math.sin(u))); } this.mesh(new T.LatheGeometry(pr, 44), m, 0, 0, 0, G); } if (dead && !this.puffed.has(p.id)) { this.puffed.add(p.id); this.smoke.puff(mx, my, b + 2.6); } else if (!dead) this.puffed.delete(p.id);
        this.box(-.62, -.12, .5, .34, .24, 1.1, leg, G); this.box(-.08, -.12, .5, .6, .24, 1.35, leg, G);
        const sp = new T.Sprite(new T.SpriteMaterial({ map: this.sprite, color: L.hex, blending: T.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 })); sp.position.set(0, 1.9, 0); sp.scale.setScalar(9); G.add(sp);
        const core = new T.Sprite(new T.SpriteMaterial({ map: this.sprite, blending: T.AdditiveBlending, depthTest: false, transparent: true, opacity: 0 })); core.position.set(0, 1.7, 0); core.scale.setScalar(3); G.add(core);
        this.box(-.42, -.1, 1.6, .3, .2, .05, this.mat('#ffe9a8', { roughness: .3 }), G); this.tube([{ x: -.28, y: 0, z: 1.66 }, { x: -.05, y: 0, z: 2.02 }, { x: .2, y: 0, z: 1.86 }], .018, this.mat('#d9b35c'), G, 10); this.leds.set(p.id, { m, sp, core, sel, pos: [mx, b + 3.2, my], hex: L.hex });
      }
    }
    for (const w of a.st.wires) this.wire(Circuit.find(a.st, w.a), Circuit.find(a.st, w.b), w.id, w.color, a.sel === w.id, g, w.r);
    this.live(); this.light(); this.dirty = true;
  }
  live() { for (const s of this.screens) this.paint(s); for (const p of this.app.st.parts) { const m = this.movers.get(p.id); if (!m) continue; if (p.type === 'btn') m.position.y = p.on ? 4.95 : 5.35; else if (p.type === 'pot') m.rotation.y = -(-135 + 2.7 * p.c.v) * Math.PI / 180; else m.rotation.y = (p.type === 'servo' ? this.app.ang[p.id] ?? 90 : this.app.angle(p)) * Math.PI / 180; } this.dirty = true; }
  paint(s, force) { const a = this.app, d = a.dev(s.p) || {}, on = a.on(s.p), k = (d.ver || 0) + '|' + on; if (!force && k === s.k) return; s.k = k; s.c.save(); s.c.scale(s.s, s.s); s.d.scr(s.c, s.p, d, on); s.c.restore(); s.t.needsUpdate = true; }
  label(t, size, col) { const k = t + '|' + col, w = Math.max(1, t.length * .72); this.labs ||= new Map(); if (!this.labs.has(k)) this.labs.set(k, this.tex(w, 1.2, c => Draw.text(c, t, w / 2, .6, 1, col, 'center', 0, 700), 64)); return [this.labs.get(k), w * size, 1.2 * size]; }
  // aceeași listă de forme ca în 2D, construită în volum
  art(p, sel) {
    const T = THREE, d = Circuit.DEF[p.type], G = new T.Group(), mod = !!d.pins, z = mod ? 0 : 3.35; this.dyn.add(G); G.position.set(p.x, z, p.y); if (!mod) G.rotation.y = -(p.rot || 0) * Math.PI / 2;
    const em = sel ? { emissive: '#e8308c', emissiveIntensity: .07 } : {}, M = {}, mt = c => M[c] ||= this.mat(c, { ...(['#cdd2d9', '#d9b35c', '#cfd3d9', '#c9a24a'].includes(c) ? { metalness: .75, roughness: .32 } : {}), ...em }), flat = [];
    if (!mod) d.legs.forEach(([x, y]) => this.tube([{ x, y, z: -.5 }, { x, y, z: .2 }, { x, y, z: .7 }], .1, this.mat('#c9cdd3', { metalness: .9, roughness: .3 }), G, 8));
    const inst = {}, pc = Look.isPcb(p.type, d), cyl = (x, y, r, z0, z1, m, g) => this.mesh(Look.cylGeo(r, Math.max(.01, z1 - z0), Math.min(48, 14 + r * 8 | 0)), m, x, (z0 + z1) / 2, y, g);
    const add = (l, g) => { for (const q of l) switch (q[0]) {
      case 'b': { if (q[9] === 'smd') { (inst[q[7]] ||= []).push(q); break; } const m = this.box(q[1], q[2], q[5], q[3], q[4], Math.max(.01, q[6] - q[5]), mt(q[7]), g); if (q[8]) { const w = new T.Group(); w.rotation.y = -q[8] * Math.PI / 180; g.add(w); w.add(m); } break; }
      case 'c': cyl(q[1], q[2], q[3], q[4], q[5], mt(q[6]), g); break;
      case 's': { const m = this.mesh(new T.SphereGeometry(q[3], 32, 14, 0, 7, 0, Math.PI / 2), mt(q[5]), q[1], q[4], q[2], g); m.scale.y = .85; break; }
      case 't': if (q[6] === undefined) flat.push(q); else { const [t, w, h] = this.label(q[1], q[4], q[5]), m = this.mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: t, transparent: true, toneMapped: false }), q[2], q[6] + .02, q[3], g); m.rotation.x = -Math.PI / 2; m.castShadow = false; } break;
      case 'g': case 'l': { const lamp = q[0] === 'g', off = lamp ? q[6] : q[7], key = lamp ? q[7] : q[8], m = this.mat(off, { roughness: .3, emissive: off, emissiveIntensity: 0 }), o = lamp ? cyl(q[1], q[2], q[3], q[4], q[5], m, g) : this.box(q[1], q[2], q[5], q[3], q[4], .06, m, g); o.castShadow = false; let sp = null; if (lamp) { sp = new T.Sprite(new T.SpriteMaterial({ map: this.sprite, blending: T.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 })); sp.position.set(q[1], q[5] + .3, q[2]); sp.scale.setScalar(2 + q[3] * 4); g.add(sp); } this.lamps.push({ p, key, m, sp, off }); break; }
      case 'x': { const s = 640 / q[6] | 0, cv = document.createElement('canvas'); cv.width = q[6] * s; cv.height = q[7] * s; const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; const m = this.mesh(new T.PlaneGeometry(q[3], q[4]), new T.MeshBasicMaterial({ map: t, toneMapped: false }), q[1] + q[3] / 2, q[5] + .02, q[2] + q[4] / 2, g); m.rotation.x = -Math.PI / 2; m.castShadow = false; const S = { p, d, c: cv.getContext('2d'), t, s, k: '' }; this.screens.push(S); this.paint(S, true); break; }
      case 'm': { const w = new T.Group(); w.position.set(q[1], 0, q[2]); g.add(w); add(q[3], w); this.movers.set(p.id, w); break; }
    } };
    add(pc ? d.art.slice(1) : d.art, G);
    // componentele mici se desenează dintr-o singură geometrie, multiplicată
    for (const c in inst) { const l = inst[c], im = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), mt(c), l.length), M4 = new T.Matrix4(); l.forEach((q, i) => im.setMatrixAt(i, M4.makeScale(q[3], q[6] - q[5], q[4]).setPosition(q[1] + q[3] / 2, (q[5] + q[6]) / 2, q[2] + q[4] / 2))); im.castShadow = im.receiveShadow = true; G.add(im); }
    if (pc) { this.pcbs ||= new Map(); if (!this.pcbs.has(p.type)) { const cv = Look.flat(p.type, d), t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; const m = Look.board(cv, t); this.pcbs.set(p.type, m); m.keep = true; } const tm = this.pcbs.get(p.type), fr = mt('#b9a673'), b = this.mesh(new T.BoxGeometry(d.w, .55, d.h), [fr, fr, sel ? tm.clone() : tm, fr, fr, fr], d.w / 2, .675, d.h / 2, G); if (sel) { b.material[2].emissive.set('#e8308c'); b.material[2].emissiveIntensity = .12; } }
    if (mod && !d.bare) { G.add(Look.contact(d.w, d.h)); const n = d.pins.length, pi = new T.InstancedMesh(new T.BoxGeometry(.24, 1.1, .24), mt('#d9b35c'), n), so = new T.InstancedMesh(new T.ConeGeometry(.4, .3, 14), mt('#cdd2d9'), n), M4 = new T.Matrix4(); d.pins.forEach(([, x, y], i) => { pi.setMatrixAt(i, M4.makeTranslation(x, d.z - .45, y)); so.setMatrixAt(i, M4.makeTranslation(x, .3, y)); }); G.add(pi, so); }
    if (mod) { const k = Math.min(48, 1400 / Math.max(d.w, d.h)), key = p.type; this.tops ||= new Map(); if (!this.tops.has(key)) this.tops.set(key, this.tex(d.w, d.h, c => { flat.forEach(q => Draw.text(c, q[1], q[2], q[3], q[4], q[5], 'center', 0, 700)); if (!d.bare) d.pins.forEach(([n, x, y]) => Draw.text(c, n, x, y + 1, .72, '#fff', 'right', -Math.PI / 2)); }, k)); const m = this.mesh(new T.PlaneGeometry(d.w, d.h), new T.MeshBasicMaterial({ map: this.tops.get(key), transparent: true, toneMapped: false }), d.w / 2, .975, d.h / 2, G); m.rotation.x = -Math.PI / 2; m.castShadow = false; d.pins.forEach(([, x, y]) => this.box(x - .2, y - .2, d.z, .4, .4, .02, this.mat('#a39db3'), G)); }
  }
  extra(p, em) {
    const T = THREE, G = new T.Group(), met = this.mat('#cdd2d9', { metalness: .85, roughness: .3 }), blk = this.mat('#2a2831'), B = (x, y, z, w, d, h, m) => this.box(x, y, z, w, d, h, m, G), cyl = (r, h, m, x, z, y, par = G) => this.mesh(new T.CylinderGeometry(r, r, h, 36), m, x, z, y, par); this.dyn.add(G);
    if (Circuit.isMod(p)) G.position.set(p.x, 0, p.y);
    else { const L = Circuit.legs(p), cx = L.reduce((s, l) => s + l.x, 0) / L.length, cy = L.reduce((s, l) => s + l.y, 0) / L.length; G.position.set(cx, 0, cy); L.forEach(l => { const x = l.x - cx, y = l.y - cy; this.tube([{ x, y, z: 2.9 }, { x, y, z: 3.5 }, { x: x * .8, y: y * .75, z: 3.9 }], .1, met, G, 10); }); }
    if (p.type === 'btn') { B(-1.25, -1.25, 3.42, 2.5, 2.5, 1.2, this.mat('#33303c', em)); B(-1.12, -1.12, 4.62, 2.24, 2.24, .12, met); this.movers.set(p.id, cyl(.72, 1.2, this.mat('#d6402f'), 0, 5.35, 0)); }
    if (p.type === 'pot') { const q = p.rot % 2, w = q ? 3.2 : 5, d = q ? 5 : 3.2; B(-w / 2, -d / 2, 3.6, w, d, 1.8, this.mat('#1f58c4', em)); const k = new T.Group(); k.position.y = 5.4; G.add(k); cyl(1.45, 1.7, this.mat('#e9edf3'), 0, .85, 0, k); this.box(-.15, -1.42, .7, .3, 1.25, 1.06, this.mat('#e0392b'), k); this.movers.set(p.id, k); }
    if (p.type === 'servo') {
      const bl = this.mat('#2f74e8', { roughness: .35, ...em }); B(2, 1, 0, 9, 4.8, 8.9, bl); B(.2, 1, 6, 12.6, 4.8, 1, bl); cyl(2.2, 1.7, bl, 4.4, 9.7, 3.4); cyl(1, 1.7, bl, 7, 9.7, 3.4); cyl(.8, .9, met, 4.4, 10.9, 3.4);
      ['#7a4322', '#d92b26', '#f07f1c'].forEach((c, i) => this.tube([{ x: 9 + i * .45, y: 5.7, z: 1 }, { x: 9 + i * .45, y: 7.2, z: .5 }, { x: 7 + i * .7, y: 7.6, z: .4 }, { x: 5 + i, y: 8, z: .6 }, { x: 5 + i, y: 8.6, z: .6 }], .24, this.mat(c), G, 30)); B(4.4, 8.3, 0, 3.2, 1.4, 1.3, blk);
      const h = new T.Group(); h.position.set(4.4, 11.4, 3.4); G.add(h); const s = new T.Shape(); s.absarc(0, 0, .85, Math.PI / 2, Math.PI * 1.5); s.absarc(4.3, 0, .5, -Math.PI / 2, Math.PI / 2); this.mesh(new T.ExtrudeGeometry(s, { depth: .5, bevelEnabled: true, bevelSize: .08, bevelThickness: .08, bevelSegments: 2 }).rotateX(-Math.PI / 2), this.mat('#fff', { roughness: .35 }), 0, 0, 0, h); cyl(.4, .2, met, 0, .65, 0, h); this.movers.set(p.id, h);
    }
    if (p.type === 'sonar') {
      B(0, 0, .8, 18, 8, .6, this.mat('#1565a8', em)); for (const x of [4, 14]) { cyl(3.1, 4.6, met, x, 3.7, 3.5); cyl(2.6, .1, this.mat('#4a4f5a', { roughness: .8 }), x, 6.01, 3.5); this.mesh(new T.CylinderGeometry(2.45, 2.45, .06, 24), new T.MeshStandardMaterial({ color: '#a9afba', wireframe: true }), x, 6.1, 3.5, G); }
      const t = this.mesh(new T.PlaneGeometry(4, 1), new T.MeshBasicMaterial({ map: this.lab ||= this.tex(4, 1, c => Draw.text(c, 'HC-SR04', 2, .5, .7, '#fff')), transparent: true }), 9, 1.42, 2.7, G); t.rotation.x = -Math.PI / 2; t.castShadow = false; B(7.7, .6, 1.4, 2.6, 1.1, .8, met); B(6.5, 6.4, 1.4, 4, 1.2, 1.2, blk);
    }
    if (Circuit.isMod(p)) Circuit.DEF[p.type].pins.forEach(([, x, y]) => { const z = Circuit.DEF[p.type].z; B(x - .2, y - .2, z, .4, .4, .02, this.mat('#a39db3')); });
  }
  wire(A, B, id, col, sel, g, r) {
    const ok = r && r.k === Route.key(A, B), l = Circuit.wirePts(A, B, id, 26, r); this.tube(l, sel ? .34 : ok ? .2 : .24, this.mat(col, { roughness: .42, emissive: '#e8308c', emissiveIntensity: sel ? .6 : 0 }), g, ok ? l.length * 3 : 48);
    if (!ok) for (const q of [A, B]) if (!q.free) this.box(q.x - .36, q.y - .36, q.z, .72, .72, 1.5, this.mat('#201e27'), g);
  }
  overlay() {
    const T = THREE, a = this.app; this.clear(this.over);
    const ring = (p, r, w) => { const o = new T.Mesh(new T.RingGeometry(r, r + w, 24).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#e8308c', depthTest: false, transparent: true })); o.position.set(p.x, p.z + .04, p.y); o.renderOrder = 5; this.over.add(o); };
    a.glow.forEach(p => ring(p, .34, .16)); if (a.pend) { ring(a.pend, .6, .3); const q = a.target || a.cursor; if (q) this.wire(a.pend, { z: 3.35, ...q, free: !a.target }, 1, a.wireColor, false, this.over); } if (a.target) ring(a.target, .6, .3);
    this.dirty = true;
  }
  light() {
    const a = this.app; let i = 0; this.lights.forEach(l => l.intensity = 0);
    this.leds.forEach((o, id) => { const I = a.bright(id); o.m.emissiveIntensity = o.sel && I < .05 ? .35 : I * (this.q > 1 ? 1.9 : 1.5); if (o.sel) o.m.emissive.set(I > .05 ? o.hex : '#e8308c'); o.sp.material.opacity = I * .85; o.core.material.opacity = I; if (I > .02 && i < 3) { const l = this.lights[i++]; l.color.set(o.hex); l.intensity = I * 26; l.position.set(...o.pos); } });
    for (const l of this.lamps) { const [f, I] = a.lamp(l.p, l.key), on = I > .02; l.m.color.set(on ? f : l.off); l.m.emissive.set(on ? f : l.off); l.m.emissiveIntensity = on ? (.3 + I * .75) * (this.q > 1 ? 6 : 1) : 0; if (l.sp) { l.sp.material.opacity = on ? I * .8 : 0; l.sp.material.color.set(f); if (on && i < 4) { const L = this.lights[i++]; L.color.set(f); L.intensity = I * 16; l.sp.getWorldPosition(this.v); L.position.copy(this.root.worldToLocal(this.v)); L.position.y += 1.2; } } }
    const [li, lc] = a.boardLed(); this.l13.material.emissive.set(lc); this.l13.material.emissiveIntensity = (this.q > 1 ? 9 : 2.2) * li; this.lon.material.emissiveIntensity = (this.q > 1 ? 7 : 1.6) * a.powerLed(); this.dirty = true;
  }
  theme() { const a = this.app, g = document.createElement('canvas'); g.width = g.height = 320; const c = g.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, 320, 320); c.strokeStyle = a.dark ? '#ffffff' : '#dbe3ea'; c.fillStyle = a.dark ? '#d3dbe2' : '#fff'; c.fillRect(0, 0, 320, 320); c.lineWidth = 1.5; for (let i = 64; i < 320; i += 64) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, 320); c.moveTo(0, i); c.lineTo(320, i); c.stroke(); } c.strokeStyle = a.dark ? '#ffffff' : '#b9c7d2'; c.lineWidth = 6; c.strokeRect(0, 0, 320, 320);
    const T = THREE, t = new T.CanvasTexture(g); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(120, 120); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; const m = this.floor.material; if (m.map) m.map.dispose(); m.map = t; m.needsUpdate = true; this.floor.material.color.set(a.dark ? a.desk : '#c4ced6'); this.s.background = new THREE.Color(a.desk); this.s.fog = new THREE.Fog(a.desk, 150, 330); this.sun.intensity = a.dark ? .8 : 2.2; this.s.environmentIntensity = a.dark ? .36 : .95; this.dirty = true; }
  // 1 = ușor, 2 = detaliat (sticlă, strălucire, corecție de culoare); automat după cât de repede desenează calculatorul
  quality(v) { if (v !== undefined) { this.qs = v; try { localStorage.setItem('q3d', v); } catch (e) { /* fără memorie locală */ } this.slowN = 0; } const s = this.qs ?? (() => { try { return localStorage.getItem('q3d'); } catch (e) { return null; } })() ?? 'auto'; this.qs = s; const gl = this.r.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info'), soft = /swiftshader|llvmpipe|software|basic render/i.test(x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : ''), q = s === '1' ? 1 : s === '2' ? 2 : soft || matchMedia('(pointer:coarse)').matches || (navigator.hardwareConcurrency || 4) < 4 ? 1 : 2; if (q !== this.q) { this.q = q; this.post = null; if (this.leds) this.rebuild(); } return s; }
  photo(w = 1920) { // imagine cu profunzime de câmp, focalizată pe centrul privirii
    const h = Math.round(w * this.h / this.w), q = this.q; this.q = 2; this.rebuild(); const pr = this.r.getPixelRatio(); this.r.setPixelRatio(1); this.r.setSize(w, h, false); const C = Look.composer(this.r, this.s, this.cam, w, h, 1, { dof: this.cam.position.distanceTo(this.ctl.target), vig: .3 }); C.render(); const u = this.cv.toDataURL('image/png'); C.dispose(); this.r.setPixelRatio(pr); this.q = q; this.rebuild(); this.size(); return u;
  }
  size() { const r = this.cv.getBoundingClientRect(); if (!r.width) return; this.w = r.width; this.h = r.height; this.r.setPixelRatio(Math.min(2, devicePixelRatio || 1)); this.r.setSize(r.width, r.height, false); this.cam.aspect = r.width / r.height; this.cam.updateProjectionMatrix(); this.post = null; if (this.q === undefined) this.quality(); if (this.fitted) this.fit(); this.dirty = true; }
  fit() { const v = 32 * Math.PI / 360, h = Math.atan(Math.tan(v) * this.cam.aspect), t = this.ctl.target.set(0, 1, .5); let d = 60, X, Y; const hi = this.app.st.scene, nr = hi && this.near, [x0, yb, x1, y1] = nr ? [-2, 0, 35, -4] : Circuit.bounds(this.app.st), y0 = hi ? -30 : yb;
    const put = () => { hi ? this.cam.position.set(t.x - d * .08, t.y + d * .7, t.z + d * .71) : this.cam.position.set(t.x - d * .12, t.y + d * .84, t.z + d * .53); this.cam.lookAt(t); this.cam.updateMatrixWorld(); const q = [[x0, y0], [x1, y0], [x0, y1], [x1, y1]].flatMap(([x, y]) => (hi && y === y0 ? [0, 22] : [0, 5]).map(z => this.project({ x, y, z }))); X = q.map(p => p.x / this.w * 2 - 1); Y = q.map(p => 1 - p.y / this.h * 2); };
    for (let i = 0; i < 12; i++) { put(); const f = Math.max(Math.max(...X) - Math.min(...X), Math.max(...Y) - Math.min(...Y)) / 2 / .93, cx = (Math.max(...X) + Math.min(...X)) / 2, cy = (Math.max(...Y) + Math.min(...Y)) / 2; t.x += cx * d * Math.tan(h); t.z -= cy * d * Math.tan(v) / (hi ? .7 : .84); d *= f; }
    put(); this.ctl.update(); this.fitted = true; this.dirty = true; }
  // camera din taste: WASD mută, Q și E rotesc, + și − apropie, F încadrează
  key(k) {
    const T = THREE, c = this.cam.position, t = this.ctl.target, o = c.clone().sub(t), d = o.length(), f = new T.Vector3(-o.x, 0, -o.z).normalize(), r = new T.Vector3(-f.z, 0, f.x), m = { w: [f, 1], s: [f, -1], d: [r, 1], a: [r, -1] }[k];
    if (m) { const v = m[0].clone().multiplyScalar(m[1] * d * .05); c.add(v); t.add(v); } else if (k === 'q' || k === 'e') c.copy(t).add(o.applyAxisAngle(new T.Vector3(0, 1, 0), k === 'q' ? -.1 : .1)); else if (k === '+' || k === '=' || k === '-') c.copy(t).add(o.multiplyScalar(k === '-' ? 1.1 : .9)); else if (k === 'f') { this.fit(); return true; } else return false;
    this.fitted = false; this.dirty = true; return true;
  }
  // fotografia făcută de o cameră din machetă: imagine liniară, trecută prin expunere automată și zgomot de senzor
  snap(pos, at, roll, fov, w, h, flash) {
    const T = THREE, c = this.eye ||= new T.PerspectiveCamera(60, 1, .3, 120), rt = this.eyeRT && this.eyeRT.width === w && this.eyeRT.height === h ? this.eyeRT : (this.eyeRT && this.eyeRT.dispose(), this.eyeRT = new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, samples: 4 })), vis = this.eyeHide || []; c.fov = fov; c.aspect = w / h; c.updateProjectionMatrix(); c.position.copy(pos); c.up.set(0, 1, 0); c.lookAt(at); c.rotateZ(roll);
    const old = vis.map(o => o.visible), fl = this.eyeFlash, fi = fl && fl.intensity; vis.forEach(o => { o.visible = false; }); if (fl) fl.intensity = flash; const e = this.dk ?? 1, env = this.s.environmentIntensity, li = []; if (e < 1) { this.s.traverse(o => { if (o.isLight && o !== fl && o !== this.sun) li.push([o, o.intensity]); }); li.forEach(q => { q[0].intensity *= e; }); this.s.environmentIntensity = e; } const bg = this.s.background, bi = this.s.fog; this.s.background = new T.Color('#b9c1c6').multiplyScalar(e); this.s.fog = null; this.s.updateMatrixWorld(); this.r.setRenderTarget(rt); this.r.render(this.s, c); const buf = new Uint16Array(w * h * 4); this.r.readRenderTargetPixels(rt, 0, 0, w, h, buf); this.r.setRenderTarget(null); this.s.environmentIntensity = env; this.s.background = bg; this.s.fog = bi; li.forEach(q => { q[0].intensity = q[1]; }); vis.forEach((o, i) => { o.visible = old[i]; }); if (fl) fl.intensity = fi; this.dirty = true;
    const F = T.DataUtils.fromHalfFloat, n = w * h, L = new Float32Array(n * 3); let m = 0; for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) m += L[i * 3 + k] = F(buf[i * 4 + k]); m /= n * 3; const gain = Math.min(4, .3 / Math.max(.001, m)), nz = .006 * gain, cv = document.createElement('canvas'); cv.width = w; cv.height = h; const x = cv.getContext('2d', { willReadFrequently: true }), d = x.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let X = 0; X < w; X++) { const i = (h - 1 - y) * w + X, j = (y * w + X) * 4, e = (Math.random() + Math.random() - 1) * nz; for (let k = 0; k < 3; k++) { const v = Math.max(0, Math.min(1, L[i * 3 + k] * gain + e)); d.data[j + k] = 255 * (v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055); } d.data[j + 3] = 255; } x.putImageData(d, 0, 0); return cv;
  }
  project(p) { this.v.set(p.x - 16.5, p.z ?? 3.35, p.y - 22.5).project(this.cam); return { x: (this.v.x + 1) * this.w / 2, y: (1 - this.v.y) * this.h / 2 }; }
  unproject(x, y, z = 3.35) { this.ray.setFromCamera(new THREE.Vector2(x / this.w * 2 - 1, 1 - y / this.h * 2), this.cam); const q = this.ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -z), new THREE.Vector3()); return q ? { x: q.x + 16.5, y: q.z + 22.5, z } : { x: 16, y: 35, z }; }
  unit(p) { const a = this.project(p), b = this.project({ ...p, x: p.x + 1 }), c = this.project({ ...p, y: p.y + 1 }); return Math.min(Math.hypot(a.x - b.x, a.y - b.y), Math.hypot(a.x - c.x, a.y - c.y)); }
  draw() { if (!this.w) return; this.ctl.update(); const now = performance.now(), dt = Math.min(.1, (now - (this.tl || now)) / 1000); this.tl = now; if (this.smoke.step(dt)) this.dirty = true;
    if (this.dirty) { this.dirty = false; if (this.q > 1) { this.post ||= Look.composer(this.r, this.s, this.cam, this.w, this.h, Math.min(1.75, this.r.getPixelRatio())); this.post.render(); if (this.qs === 'auto') { this.slowN = dt > .045 ? (this.slowN || 0) + 1 : Math.max(0, (this.slowN || 0) - 1); if (this.slowN > 40) { this.qs = 'auto'; this.q = 1; this.post = null; this.rebuild(); } } } else this.r.render(this.s, this.cam); } }
}
