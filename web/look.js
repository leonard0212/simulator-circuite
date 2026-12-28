// Aspectul pieselor: cablaj imprimat desenat procedural, componente SMD presărate, materiale cu relief și rugozitate variată,
// lumină de studio, sticlă la LED-uri, fum la piesele arse și prelucrarea finală a imaginii.
var Look = (() => {
  const seed = s => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => { h = Math.imul(h ^ h >>> 15, 2246822507); h = Math.imul(h ^ h >>> 13, 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; }; };
  const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), mix = (c, t, k) => { const a = hex(c), b = hex(t); return '#' + a.map((v, i) => Math.round(v + (b[i] - v) * k).toString(16).padStart(2, '0')).join(''); };
  const PLASTIC = new Set(['dht22', 'dht11', 'mm', 'scope', 'psu', 'gen', 'a02', 'flow', 'nema', 'servo', 'keypad', 'pulse', 'rain']), isPcb = (t, d) => !!d.pins && !d.bare && !!d.art && !PLASTIC.has(t);

  // ---- 04: componente SMD așezate în locurile libere ale fiecărei plăci, mereu la fel ----
  const rects = (d, m) => d.art.slice(1).filter(q => q[9] !== 'smd').map(q => q[0] === 'b' || q[0] === 'l' || q[0] === 'x' ? [q[1] - m, q[2] - m, q[1] + q[3] + m, q[2] + q[4] + m] : q[0] === 't' ? [q[2] - q[1].length * q[4] * .32 - m, q[3] - q[4] * .6 - m, q[2] + q[1].length * q[4] * .32 + m, q[3] + q[4] * .6 + m] : q[0] === 'm' ? [q[1] - 2 - m, q[2] - 2 - m, q[1] + 2 + m, q[2] + 2 + m] : [q[1] - q[3] - m, q[2] - q[3] - m, q[1] + q[3] + m, q[2] + q[3] + m]);
  function scatter(t, d) {
    const R = seed('smd' + t), out = [], used = rects(d, .35), names = Math.max(...d.pins.map(p => String(p[0]).length)) * .5 + 1.7; used.push([d.pins[0][1] - .8, 0, d.pins[d.pins.length - 1][1] + .8, names + .6]); const want = Math.min(12, Math.round(d.w * d.h / 22)); let n = 0; d.smd = [];
    for (let k = 0; k < 500 && n < want; k++) {
      const kind = R() < .55 ? 'r' : R() < .75 ? 'c' : 'q', v = R() < .5, [w, h] = kind === 'q' ? [1.1, 1.3] : v ? [.45, .95] : [.95, .45], x = .7 + R() * (d.w - w - 1.4), y = .7 + R() * (d.h - h - 1.4), X = Math.round(x * 4) / 4, Y = Math.round(y * 4) / 4; if (used.some(b => X < b[2] && X + w > b[0] && Y < b[3] && Y + h > b[1])) continue; used.push([X - .45, Y - .45, X + w + .45, Y + h + .45]); n++; d.smd.push([X + w / 2, Y + h / 2, kind]);
      const S = '#cdd2d9', b = (a, c, e, f, z, q) => out.push(['b', X + a, Y + c, e, f, .95, z, q, 0, 'smd']); if (kind === 'q') { b(.15, .3, .8, .7, 1.4, '#1b1c20'); b(.2, 0, .2, .32, 1.05, S); b(.7, 0, .2, .32, 1.05, S); b(.45, .98, .2, .32, 1.05, S); } else { const f = kind === 'r' ? '#1b1c20' : '#a98a63', z = kind === 'r' ? 1.12 : 1.28; if (v) { b(.02, .2, .41, .55, z, f); b(0, 0, .45, .22, z + .01, S); b(0, .73, .45, .22, z + .01, S); } else { b(.2, .02, .55, .41, z, f); b(0, 0, .22, .45, z + .01, S); b(.73, 0, .22, .45, z + .01, S); } }
    }
    d.art.push(...out);
  }
  for (const t in Parts.D) if (isPcb(t, Parts.D[t])) scatter(t, Parts.D[t]);

  // ---- cablajul: mască de lipire, trasee la 45°, treceri metalizate, pastile, serigrafie ----
  function pcb(c, t, d) {
    const R = seed('pcb' + t), col = d.art[0][7], W = d.w, H = d.h, cu = mix(col, '#ffffff', .13), dk = mix(col, '#000000', .22); c.save(); c.beginPath(); c.roundRect(0, 0, W, H, .4); c.clip(); c.fillStyle = col; c.fillRect(0, 0, W, H);
    for (let i = 0; i < W * H / 6; i++) { c.fillStyle = R() < .5 ? '#ffffff05' : '#00000009'; c.beginPath(); c.arc(R() * W, R() * H, .6 + R() * 2.4, 0, 7); c.fill(); }
    c.strokeStyle = cu; c.lineCap = c.lineJoin = 'round'; const big = d.art.slice(1).filter(q => q[0] === 'b' && q[9] !== 'smd' && q[3] * q[4] > 2), goals = [...d.smd.map(q => [q[0], q[1]]), ...big.map(q => [q[1] + q[3] / 2, q[2] + q[4] / 2])], vias = [];
    const go = (x, y, a, b, w) => { const dx = a - x, dy = b - y, m = Math.min(Math.abs(dx), Math.abs(dy)); c.lineWidth = w; c.beginPath(); c.moveTo(x, y); if (Math.abs(dy) > Math.abs(dx)) { const s = (Math.abs(dy) - m) * (.25 + .5 * R()) * Math.sign(dy); c.lineTo(x, y + s); c.lineTo(a, y + s + m * Math.sign(dy)); } else { const s = (Math.abs(dx) - m) * (.25 + .5 * R()) * Math.sign(dx); c.lineTo(x + s, y); c.lineTo(x + s + m * Math.sign(dx), b); } c.lineTo(a, b); c.stroke(); };
    d.pins.forEach(([n, x, y]) => { const g = goals.length ? goals[R() * goals.length | 0] : [R() * W, H * .7]; go(x, y, g[0], g[1], /VCC|GND|V\+|5V|3V3/.test(n) ? .3 : .15); }); d.smd.forEach(q => { const g = goals[R() * goals.length | 0]; go(q[0], q[1], g[0], g[1], .13); if (R() < .6) vias.push([Math.min(W - .6, q[0] + .9), q[1] + (R() - .5)]); }); for (let i = 0; i < W * H / 40; i++) vias.push([.8 + R() * (W - 1.6), 2.6 + R() * (H - 3.4)]);
    for (const [x, y] of vias) { c.fillStyle = cu; c.beginPath(); c.arc(x, y, .2, 0, 7); c.fill(); c.fillStyle = dk; c.beginPath(); c.arc(x, y, .09, 0, 7); c.fill(); }
    d.pins.forEach(([, x, y], i) => { c.fillStyle = '#d9b35c'; c.beginPath(); if (i) c.arc(x, y, .42, 0, 7); else c.rect(x - .42, y - .42, .84, .84); c.fill(); });
    const busy = rects(d, .3); for (const [x, y] of [[1.1, H - 1.1], [W - 1.1, H - 1.1]]) if (W > 6 && !busy.some(b => x > b[0] - .7 && x < b[2] + .7 && y > b[1] - .7 && y < b[3] + .7)) { c.fillStyle = '#d9b35c'; c.beginPath(); c.arc(x, y, .8, 0, 7); c.fill(); c.fillStyle = '#20262c'; c.beginPath(); c.arc(x, y, .5, 0, 7); c.fill(); }
    c.strokeStyle = '#ffffffa8'; c.lineWidth = .07; big.forEach(q => c.strokeRect(q[1] - .14, q[2] - .14, q[3] + .28, q[4] + .28)); d.smd.forEach(([x, y, k], i) => { c.fillStyle = '#c9ccd2'; for (const s of [-.42, .42]) c.fillRect(x + s - .16, y - .26, .32, .52); Draw.text(c, ({ r: 'R', c: 'C', q: 'Q' })[k] + (i + 1), x, y - .82, .42, '#ffffffb0', 'center', 0, 600); }); c.restore();
  }
  const cache = new Map(), flat = (t, d) => { if (!cache.has(t)) { const k = Math.min(30, 900 / Math.max(d.w, d.h)), cv = document.createElement('canvas'); cv.width = d.w * k; cv.height = d.h * k; const c = cv.getContext('2d'); c.scale(k, k); pcb(c, t, d); cache.set(t, cv); } return cache.get(t); };

  // ---- 01: zgomot procedural fără cusătură ----
  function noise(n, oct, sx, sy, id) {
    const out = new Float32Array(n * n), R = seed(id); let amp = 1, sum = 0; for (let o = 0; o < oct; o++) { const fx = sx << o, fy = sy << o, g = Float32Array.from({ length: fx * fy }, R), s = t => t * t * (3 - 2 * t); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const u = x / n * fx, v = y / n * fy, i = u | 0, j = v | 0, a = s(u - i), b = s(v - j), p = (X, Y) => g[(Y % fy) * fx + X % fx]; out[y * n + x] += amp * ((p(i, j) * (1 - a) + p(i + 1, j) * a) * (1 - b) + (p(i, j + 1) * (1 - a) + p(i + 1, j + 1) * a) * b); } sum += amp; amp *= .55; } for (let i = 0; i < out.length; i++) out[i] /= sum; return out;
  }
  let T = null, TX = null; const grey = (a, n, f, rep) => { const d = new Uint8Array(n * n * 4); for (let i = 0; i < a.length; i++) { const [r, g, b] = f(a[i]); d[i * 4] = r; d[i * 4 + 1] = g; d[i * 4 + 2] = b; d[i * 4 + 3] = 255; } const t = new T.DataTexture(d, n, n); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rep, rep); t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t; };
  const c1 = v => Math.max(0, Math.min(255, v * 255 | 0));
  function textures() { if (TX) return TX; T = THREE; const n = 256, fine = noise(n, 3, 48, 48, 'granulat'), soft = noise(n, 4, 6, 6, 'pete'), br = noise(n, 3, 3, 90, 'periat');
    // 03 și 05: granulația plasticului turnat, metalul periat, amprentele fine care schimbă luciul
    TX = { grain: grey(fine, n, v => [c1(v), c1(v), c1(v)], 1), rough: grey(soft.map((v, i) => .62 + .5 * (v - .5) + .22 * (fine[i] - .5)), n, v => [255, c1(v), 255], .5), brush: grey(br, n, v => [c1(v), c1(v), c1(v)], 1), brushR: grey(br.map((v, i) => .55 + .7 * (v - .5) + .3 * (soft[i] - .5)), n, v => [255, c1(v), 255], 1) }; for (const k in TX) TX[k].keep = true; return TX; }
  // materialul potrivit pentru o culoare: metal periat, sticlă sau plastic turnat
  const METAL = new Set(['#cdd2d9', '#d9b35c', '#cfd3d9', '#c9a24a', '#c3c8cf', '#c9cdd3', '#b3b9c1', '#8d949e', '#d5d9de', '#c7a24f']);
  function mat(c, o = {}) { const X = textures(), m = o.metalness > .5 || (METAL.has(c) && o.metalness === undefined); return new T.MeshStandardMaterial(m ? { color: c, metalness: .92, roughness: .42, roughnessMap: X.brushR, bumpMap: X.brush, bumpScale: .035, ...o, ...(o.roughness !== undefined ? { roughness: Math.min(1, o.roughness * 1.45) } : {}) } : { color: c, roughness: .72, roughnessMap: X.rough, bumpMap: X.grain, bumpScale: .22, ...o, ...(o.roughness !== undefined ? { roughness: Math.min(1, o.roughness * 1.45) } : {}) }); }
  // coordonatele de textură urmează mărimea piesei, ca granulația să fie la fel peste tot
  const uv = (g, a, b) => { const u = g.attributes.uv; if (u) for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * a, u.getY(i) * b); return g; };
  const boxGeo = (w, h, d, round) => { const m = Math.min(w, h, d); return uv(round && m > .3 ? new Vendor.RoundedBoxGeometry(w, h, d, 2, Math.min(.14, m * .22)) : new THREE.BoxGeometry(w, h, d), Math.max(w, d) / 4, Math.max(h, Math.min(w, d)) / 4); };
  const cylGeo = (r, h, n) => { const k = Math.min(.12, r * .2, h * .25), P = (x, y) => new THREE.Vector2(x, y); return uv(r > .5 && h > .3 ? new THREE.LatheGeometry([P(0, -h / 2), P(r - k * .3, -h / 2), P(r, -h / 2 + k * .3), P(r, h / 2 - k), P(r - k * .3, h / 2 - k * .3), P(r - k, h / 2), P(0, h / 2)], n) : new THREE.CylinderGeometry(r, r, h, n), r * 1.6, Math.max(.3, h / 4)); };
  // relief și luciu scoase din desen: cositorul și aurul sunt metalice, serigrafia e mată și puțin ridicată
  function relief(cv) {
    textures(); const w = Math.min(1024, cv.width), h = Math.round(cv.height * w / cv.width), a = document.createElement('canvas'), b = document.createElement('canvas'); a.width = b.width = w; a.height = b.height = h; const x = a.getContext('2d', { willReadFrequently: true }); x.drawImage(cv, 0, 0, w, h); const I = x.getImageData(0, 0, w, h), M = new ImageData(w, h), p = I.data, m = M.data, R = seed('luciu');
    for (let i = 0; i < p.length; i += 4) { const r = p[i], g = p[i + 1], z = p[i + 2], hi = Math.max(r, g, z), lo = Math.min(r, g, z), sat = hi ? (hi - lo) / hi : 0, gold = r > 150 && g > 110 && r - z > 60 && sat > .3 && sat < .8, silk = lo > 175; m[i] = 255; m[i + 1] = gold ? 70 : silk ? 200 : 96 + R() * 26; m[i + 2] = gold ? 235 : 0; m[i + 3] = 255; const l = gold ? 170 : silk ? 215 : 110 + (r * .3 + g * .59 + z * .11) * .45; p[i] = p[i + 1] = p[i + 2] = l; } x.putImageData(I, 0, 0); b.getContext('2d').putImageData(M, 0, 0);
    const tx = q => { const t = new T.CanvasTexture(q); t.anisotropy = 8; return t; }; return { bumpMap: tx(a), bumpScale: 1.1, roughnessMap: tx(b), metalnessMap: null, metalness: 0, roughness: 1, mr: 1 };
  }
  function board(cv, map, o = {}) { const { mr, ...r } = relief(cv); r.metalnessMap = r.roughnessMap; r.metalness = 1; return new T.MeshStandardMaterial({ map, ...r, ...o }); }

  // ---- 02: lumină de studio, cu panouri softbox reflectate de metal și plastic ----
  // fundal cu orizont: tavan luminos, perete, podea; fără el metalul pare plat
  const sky = T => { const c = document.createElement('canvas'); c.width = 4; c.height = 256; const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 256); for (const [p, k] of [[0, '#aab4bd'], [.3, '#8a949d'], [.47, '#59626b'], [.5, '#2b3036'], [.56, '#4b5258'], [1, '#a5abaf']]) g.addColorStop(p, k); x.fillStyle = g; x.fillRect(0, 0, 4, 256); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return new T.MeshBasicMaterial({ map: t, side: T.BackSide }); };
  function studio(r) {
    const T = THREE, s = new T.Scene(), P = (w, h, k, x, y, z, c = '#ffffff') => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(k), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); }; s.add(new T.Mesh(new T.SphereGeometry(30, 32, 16), sky(T)));
    P(14, 9, 9, -10, 15, 6, '#fff6ea'); P(4, 16, 5, 17, 9, 3, '#e6f0ff'); P(18, 3, 6, 0, 9, -18); P(60, 60, .55, 0, -12, 0, '#dfe5ea'); P(5, 5, 4, 6, 18, -4); P(2.2, 15, 7, -19, 7, -4, '#f3f7ff'); P(1.2, 12, .02, 13, 7, 9, '#000000'); P(1.5, 14, .02, -14, 6, 9, '#000000'); P(26, 1.6, 5, 0, 13, 17, '#fff8ee'); const pm = new T.PMREMGenerator(r), t = pm.fromScene(s, .02).texture; s.traverse(o => { if (o.geometry) { o.geometry.dispose(); o.material.dispose(); } }); return t;
  }
  // umbră de contact sub plăci
  let sh = null; const contact = (w, d) => { if (!sh) { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.filter = 'blur(9px)'; x.fillStyle = '#000'; x.fillRect(22, 22, 84, 84); sh = new THREE.CanvasTexture(c); sh.keep = true; } const m = new THREE.Mesh(new THREE.PlaneGeometry(w * 128 / 84 * 1.02, d * 128 / 84 * 1.02), new THREE.MeshBasicMaterial({ map: sh, transparent: true, opacity: .5, depthWrite: false, color: '#0a1118' })); m.rotation.x = -Math.PI / 2; m.position.set(w / 2, .02, d / 2); m.renderOrder = -1; return m; };

  // ---- 08: fumul unei piese arse ----
  class Smoke {
    constructor(par) { const T = THREE, n = noise(64, 4, 4, 4, 'fum'), c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), I = x.createImageData(64, 64); for (let i = 0; i < 4096; i++) { const u = (i % 64 - 31.5) / 32, v = ((i >> 6) - 31.5) / 32, a = Math.max(0, 1 - Math.hypot(u, v)); I.data.set([255, 255, 255, 255 * a * a * Math.max(0, n[i] * 2.2 - .45)], i * 4); } x.putImageData(I, 0, 0); this.t = new T.CanvasTexture(c); this.l = []; this.par = par; }
    puff(x, y, z) { for (let i = 0; i < 16; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.t, color: '#8d9096', transparent: true, depthWrite: false, opacity: 0 })); s.material.rotation = i * 2.4; this.par.add(s); this.l.push({ s, t: -i * .16, x, y, z, a: i * 2.1 }); } }
    step(dt) { if (!this.l.length) return false; this.l = this.l.filter(p => { p.t += dt; const u = p.t / 3.4; if (u >= 1) { this.par.remove(p.s); p.s.material.dispose(); return false; } if (u > 0) { const k = 1.4 + u * 6; p.s.position.set(p.x + Math.sin(p.a + p.t * 1.3) * u * 1.8 + u * 1.2, p.z + u * 11, p.y + Math.cos(p.a + p.t) * u * 1.4); p.s.scale.setScalar(k); p.s.material.rotation += dt * .25; p.s.material.opacity = .5 * Math.min(1, u * 6) * (1 - u) ** 1.5; } return true; }); return true; }
  }

  // ---- ocluzie ambientală: întunecă rosturile și locurile de contact, calculată din adâncimea imaginii ----
  const FS = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}', DZ = 'uniform sampler2D d;uniform mat4 pi;varying vec2 u;vec3 P(vec2 q){vec4 c=pi*vec4(vec3(q,texture2D(d,q).r)*2.-1.,1.);return c.xyz/c.w;}';
  class Scena { // desenează scena cu adâncime și aplică ocluzia înaintea celorlalte prelucrări
    constructor(s, cam) { const T = THREE; this.s = s; this.cam = cam; this.enabled = true; this.needsSwap = true; this.clear = false; this.renderToScreen = false; this.o = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.q = new T.Mesh(new T.PlaneGeometry(2, 2)); this.q.frustumCulled = false; const M = (f, u) => new T.ShaderMaterial({ vertexShader: FS, fragmentShader: f, uniforms: u, depthTest: false, depthWrite: false, toneMapped: false }), V = v => ({ value: v });
      this.ao = M(DZ + `uniform vec2 r;uniform mat4 p;varying vec2 w;float h(vec2 q){return fract(52.9829189*fract(dot(q,vec2(.06711056,.00583715))));}
        void main(){float z=texture2D(d,u).r;if(z>.9999){gl_FragColor=vec4(1.);return;}vec3 c=P(u),a=P(u+vec2(r.x,0.))-c,a2=c-P(u-vec2(r.x,0.)),b=P(u+vec2(0.,r.y))-c,b2=c-P(u-vec2(0.,r.y));vec3 n=normalize(cross(abs(a.z)<abs(a2.z)?a:a2,abs(b.z)<abs(b2.z)?b:b2));
        float o=0.,R=1.9,f=h(gl_FragCoord.xy)*6.2832;for(int i=0;i<14;i++){float t=(float(i)+.5)/14.,g=float(i)*2.39996+f,l=R*t*t+.05;vec2 k=vec2(cos(g),sin(g))*l*vec2(p[0][0],p[1][1])*.5/-c.z;vec3 v=P(u+k)-c;float q=length(v);o+=max(0.,dot(n,v)/(q+1e-4)-.1)*smoothstep(R*1.6,0.,q);}
        gl_FragColor=vec4(vec3(clamp(1.-o/14.*2.3*smoothstep(160.,95.,-c.z),0.,1.)),1.);}`, { d: V(null), r: V(new T.Vector2()), pi: V(cam.projectionMatrixInverse), p: V(cam.projectionMatrix) });
      this.bl = M(DZ + 'uniform sampler2D a;uniform vec2 r;void main(){float z=P(u).z,s=0.,w=0.;for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){vec2 q=u+vec2(x,y)*r;float k=exp(-abs(P(q).z-z)*3.);s+=texture2D(a,q).r*k;w+=k;}gl_FragColor=vec4(vec3(s/w),1.);}', { d: V(null), a: V(null), r: V(new T.Vector2()), pi: V(cam.projectionMatrixInverse) });
      this.mx = M('uniform sampler2D c,a;varying vec2 u;void main(){vec4 q=texture2D(c,u);float o=texture2D(a,u).r,l=clamp(dot(q.rgb,vec3(.3,.59,.11))-1.,0.,1.);gl_FragColor=vec4(q.rgb*mix(mix(vec3(o),vec3(1.),q.rgb*.25*(1.-o)),vec3(1.),l),q.a);}', { c: V(null), a: V(null) }); }
    setSize(w, h) { const T = THREE; this.drop(); this.rt = new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, samples: 4 }); this.rt.depthTexture = new T.DepthTexture(w, h, T.UnsignedIntType); const a = Math.ceil(w * .6), b = Math.ceil(h * .6), o = { type: T.UnsignedByteType, depthBuffer: false }; this.A = new T.WebGLRenderTarget(a, b, o); this.B = new T.WebGLRenderTarget(a, b, o); this.ao.uniforms.r.value.set(1 / w, 1 / h); this.bl.uniforms.r.value.set(1 / a, 1 / b); }
    go(r, m, t) { this.q.material = m; r.setRenderTarget(t); r.render(this.q, this.o); }
    render(r, wr) { const sh = r.shadowMap.autoUpdate; r.setRenderTarget(this.rt); r.clear(); r.render(this.s, this.cam); r.shadowMap.autoUpdate = false; this.ao.uniforms.d.value = this.bl.uniforms.d.value = this.rt.depthTexture; this.go(r, this.ao, this.A); this.bl.uniforms.a.value = this.A.texture; this.go(r, this.bl, this.B); this.mx.uniforms.c.value = this.rt.texture; this.mx.uniforms.a.value = this.B.texture; this.go(r, this.mx, wr); r.shadowMap.autoUpdate = sh; }
    drop() { for (const t of [this.rt, this.A, this.B]) if (t) { if (t.depthTexture) t.depthTexture.dispose(); t.dispose(); } }
    dispose() { this.drop(); this.ao.dispose(); this.bl.dispose(); this.mx.dispose(); this.q.geometry.dispose(); }
  }

  // ---- 09 și 10: profunzime de câmp (doar la fotografie), strălucire și corecție de culoare ----
  const GRADE = { uniforms: { tDiffuse: { value: null }, v: { value: .16 } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform sampler2D tDiffuse;uniform float v;varying vec2 u;void main(){vec4 c=texture2D(tDiffuse,u);vec3 x=c.rgb;x=mix(x,x*x*(3.-2.*x),.22);float l=dot(x,vec3(.3,.59,.11));x=mix(vec3(l),x,1.07);x+=vec3(-.006,.0,.010)*(1.-l)+vec3(.008,.003,-.006)*l;vec2 q=u-.5;x*=1.-v*dot(q,q)*2.;gl_FragColor=vec4(x,c.a);}' };
  function composer(r, s, cam, w, h, pr, o = {}) {
    const V = Vendor, T = THREE, rt = new T.WebGLRenderTarget(w * pr, h * pr, { type: T.HalfFloatType }), c = new V.EffectComposer(r, rt); c.setPixelRatio(pr); c.setSize(w, h); c.addPass(new Scena(s, cam)); if (o.dof) { const b = new V.BokehPass(s, cam, { focus: o.dof, aperture: o.ap ?? .00022, maxblur: .008 }); c.addPass(b); } c.addPass(new V.UnrealBloomPass(new T.Vector2(w / 2, h / 2), .42, .5, 5)); c.addPass(new V.OutputPass()); const g = new V.ShaderPass(GRADE); g.uniforms.v.value = o.vig ?? .12; c.addPass(g); return c;
  }
  return { isPcb, flat, mat, boxGeo, cylGeo, board, studio, contact, Smoke, composer, uv, textures, noise };
})();
