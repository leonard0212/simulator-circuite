// Despărțitoare trase cu mouse-ul: program, circuit, unealtă, monitor serial, 2D și 3D. Dublu clic le aduce la loc.
var Split = (() => {
  const KEY = 'sim-panouri', B = document.body, $ = id => document.getElementById(id), side = () => B.dataset.dock === 'side' && innerWidth >= 1200;
  let M = {}; try { M = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { /* fără stocare */ }
  const clamp = (v, a, b) => Math.max(a, Math.min(Math.max(a, b), v)), kind = () => B.dataset.kind === 'blocks' ? 'sb' : 'sc';
  // fiecare despărțitor: unde stă, ce variabilă schimbă, pe ce axă, limitele și mărimea de acum
  const D = [
    { id: 'side', in: () => $('side'), t: 'Lățimea programului', v: '--sw', key: kind, x: () => true, dir: 1, now: () => $('side').offsetWidth, lim: () => [260, innerWidth - 380 - (side() && !$('dock').hidden ? $('dock').offsetWidth : 0)] },
    { id: 'dock', in: () => $('dock'), t: 'Mărimea uneltei', v: () => side() ? '--dw' : '--dh', key: () => side() ? 'dw' : 'dh', x: side, dir: -1, now: () => side() ? $('dock').offsetWidth : $('dock').offsetHeight, lim: () => side() ? [280, innerWidth - $('side').offsetWidth - 320] : [96, $('dock').offsetHeight + document.querySelector('main').offsetHeight - 90] },
    { id: 'serial', in: () => document.querySelector('#side>.sh'), t: 'Înălțimea monitorului serial', v: '--sh', key: () => 'sh', x: () => false, dir: -1, now: () => ($('serial').hidden ? $('plot') : $('serial')).offsetHeight, lim: () => [48, $('side').offsetHeight - 330] },
    { id: 'mid', in: () => document.querySelector('main'), t: 'Împărțirea între 2D și 3D', v: '--pv', key: () => 'pv', x: () => true, dir: 1, pct: true, now: () => $('p2').offsetWidth, lim: () => { const w = document.querySelector('main').offsetWidth; return [w * .15, w * .85]; } }
  ];
  const V = d => typeof d.v === 'function' ? d.v() : d.v;
  function put() { // aplică mărimile păstrate
    for (const [v, k] of [['--sw', kind()], ['--dw', 'dw'], ['--dh', 'dh'], ['--sh', 'sh'], ['--pv', 'pv']]) if (M[k]) B.style.setProperty(v, M[k]); else B.style.removeProperty(v); for (const d of D) if (d.e) { const x = d.x(); d.e.classList.toggle('v', x); d.e.setAttribute('aria-orientation', x ? 'vertical' : 'horizontal'); }
  }
  let raf = 0; const tell = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; window.dispatchEvent(new Event('resize')); }); };
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(M)); } catch (e) { /* fără stocare */ } };
  function set(d, px) { const [a, b] = d.lim(), v = Math.round(clamp(px, a, b)); M[d.key()] = d.pct ? (v / document.querySelector('main').offsetWidth * 100).toFixed(2) + '%' : v + 'px'; put(); d.e.setAttribute('aria-valuenow', v); tell(); }
  function init() {
    for (const d of D) {
      const e = d.e = document.createElement('div'); e.className = 'split'; e.id = 'split-' + d.id; e.tabIndex = 0; e.title = 'Trage ca să redimensionezi. Dublu clic: mărimea inițială.'; e.setAttribute('role', 'separator'); e.setAttribute('aria-label', d.t); d.in().append(e);
      e.onpointerdown = ev => { if (ev.button) return; ev.preventDefault(); e.setPointerCapture(ev.pointerId); const x = d.x(), p0 = x ? ev.clientX : ev.clientY, s0 = d.now(); e.classList.add('on'); B.classList.add(x ? 'rsx' : 'rsy'); e.onpointermove = m => set(d, s0 + d.dir * ((x ? m.clientX : m.clientY) - p0)); };
      e.onpointerup = e.onpointercancel = e.onlostpointercapture = () => { if (!e.onpointermove) return; e.onpointermove = null; e.classList.remove('on'); B.classList.remove('rsx', 'rsy'); save(); };
      e.ondblclick = () => { delete M[d.key()]; put(); save(); tell(); };
      e.onkeydown = ev => { const x = d.x(), s = { [x ? 'ArrowRight' : 'ArrowDown']: 1, [x ? 'ArrowLeft' : 'ArrowUp']: -1 }[ev.key]; if (ev.key === 'Home') e.ondblclick(); else if (s) set(d, d.now() + s * d.dir * (ev.shiftKey ? 60 : 16)); else return; ev.preventDefault(); ev.stopPropagation(); save(); };
    }
    // „Mărește” pornește de la mărimile obișnuite, nu de la cea trasă cu mouse-ul
    $('dockt').addEventListener('click', () => { delete M.dh; put(); save(); tell(); });
    new MutationObserver(() => { put(); tell(); }).observe(B, { attributes: true, attributeFilter: ['data-dock', 'data-kind'] }); let w = innerWidth; addEventListener('resize', () => { if (w !== innerWidth) { w = innerWidth; put(); } }); put(); if (Object.keys(M).length) tell();
  }
  return { init, put };
})();
