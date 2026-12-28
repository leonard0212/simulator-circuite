  // mută pinii unui program Python de pe o placă pe alta; piesele spun ce pini sunt legați la circuitele SPI și UART
  function move(code, from, to, types) {
    if (from === to) return code; const has = (...l) => types.some(t => l.includes(t)), pm = b => ({ ...Circuit.PMS[b], ...Circuit.over(b, has) }), a = pm(from), z = pm(to), m = {}; for (const k in a) m[a[k]] = z[k]; for (const k of Object.keys({ ...Circuit.over(from, has), ...Circuit.over(to, has) })) m[a[k]] = z[k]; if (from === 'pico') m[25] = 2; else if (from === 'esp32py' && to === 'pico' && has('bt')) m[2] = 25;
    const e = to === 'esp32py'; return code.split('\n').map(l => { const i = l.indexOf('#'), h = i >= 0 ? l.slice(i) : ''; let c = i >= 0 ? l.slice(0, i) : l; const P = n => m[n] ?? n;
      if (e) c = c.replace(/\bADC\((26|27|28)\)/g, 'ADC(Pin($1), atten=ADC.ATTN_11DB)').replace(/\bSPI\(0,/g, 'SPI(2,').replace(/\bUART\([01],/g, 'UART(2,'); c = c.replace(/\bPin\((\d+)/g, (_, n) => 'Pin(' + P(n)); if (/\bPin\([a-z_]+\b/.test(c)) c = c.replace(/\bin \(([\d, ]+)\)/g, (_, q) => 'in (' + q.replace(/\d+/g, P) + ')');
      if (!e) c = c.replace(/\bADC\(Pin\((\d+)\)(?:, *atten=ADC\.ATTN_11DB)?\)/g, 'ADC($1)').replace(/\bSPI\(2,/g, 'SPI(0,').replace(/\bUART\(2,/g, 'UART(1,'); return c + h; }).join('\n');
  }
  const get = (t, b = 'pico') => { const e = X[t]; return e && { code: move(e.c, 'pico', b, [t]), files: Object.fromEntries((e.f || []).map(f => [f, L[f]])) }; };
  return { L, X, get, move };
})();
if (typeof module !== 'undefined') module.exports = PyEx;
