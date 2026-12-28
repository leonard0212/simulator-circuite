// Placa reală: programul ajunge prin USB pe plăci adevărate.
// Pico primește fișierele prin MicroPython; ESP32 prin esptool-js; Arduino Uno prin protocolul STK500 al încărcătorului.
var Real = (() => {
  let port = null, rd = null, wr = null, buf = '', out = '', on = false, watch = null, busy = false; const enc = new TextEncoder(), nap = ms => new Promise(r => setTimeout(r, ms)), b64 = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));
  const pick = async () => port || (port = await navigator.serial.requestPort());
  // ---- monitorul serial al plăcii ----
  async function listen(baud) { await pick(); if (on) return; await port.open({ baudRate: baud, bufferSize: 16384 }); wr = port.writable.getWriter(); rd = port.readable.getReader(); on = true; const p = port, r = rd; (async () => { const d = new TextDecoder(); try { while (on) { const { value, done } = await r.read(); if (done) break; const t = d.decode(value, { stream: true }); buf = (buf + t).slice(-4000); out = (out + t).slice(-8000); if (watch) watch(); } } catch (e) { if (port === p) { port = null; } } on = false; if (watch) watch(); })(); }
  async function hush() { if (!on) return; on = false; try { await rd.cancel(); } catch (e) { /* cablul a fost scos */ } try { rd.releaseLock(); wr.releaseLock(); await port.close(); } catch (e) { /* deja închis */ } }
  async function close() { await hush(); port = null; }
  const send = async t => { const u = enc.encode(t); for (let i = 0; i < u.length; i += 128) { await wr.write(u.subarray(i, i + 128)); await nap(4); } };

  // ---- Pico: modul „raw REPL” ----
  const wait = async (re, ms, what) => { const t = performance.now(); while (!re.test(buf)) { if (!on) throw new Error('Placa s-a deconectat.'); if (performance.now() - t > ms) throw new Error(what); await nap(15); } };
  const exec = async t => { buf = ''; await send(t + '\x04'); await wait(/OK[^]*\x04[^]*\x04>?/, 8000, 'Placa nu a răspuns la timp.'); const e = /OK([^]*?)\x04([^]*?)\x04/.exec(buf); if (e && e[2].trim()) throw new Error('Placa a refuzat fișierul: ' + e[2].trim().split('\n').pop()); };
  async function pico(files, step) {
    await listen(115200); step('Opresc programul de pe placă…'); buf = ''; await send('\r\x03\x03'); await nap(200); await send('\x01'); await wait(/raw REPL[^]*>/, 4000, 'Placa nu răspunde. Are MicroPython instalat?');
    for (const [f, t] of files) { step(`Scriu ${f}…`); const u = enc.encode(t); for (let i = 0; i < Math.max(1, u.length); i += 192) await exec(`with open('${f}','${i ? 'ab' : 'wb'}') as f:\n f.write(b'${[...u.subarray(i, i + 192)].map(b => '\\x' + b.toString(16).padStart(2, '0')).join('')}')\n`); }
    out = ''; await send('\x02'); await nap(80); out = ''; await send('\x04');
  }

  // ---- ESP32: aceleași adrese ca în Arduino IDE ----
  const load = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('Programul de încărcare nu a putut fi deschis.')); document.head.append(s); });
  async function esp(parts, chip, step, rom = esp.rom) {
    if (typeof EspTool === 'undefined') await load('flash-vendor.js'); await pick(); await hush(); const tr = new EspTool.Transport(port, false); let log = ''; const terminal = { clean() {}, writeLine: t => { log += t + '\n'; }, write: t => { log += t; } };
    try {
      step('Caut placa…'); const L = new EspTool.ESPLoader({ transport: tr, baudrate: esp.baud, terminal, debugLogging: false }); if (rom) L.runStub = async () => L.chip; const det = L.detectChip.bind(L); L.detectChip = async m => { await det(m); if (chip === 'esp32s3' && L.chip) L.chip.getChipRevision = undefined; }; let name; try { name = await L.main(); } catch (e) { if (!rom && /Running stub/.test(log)) throw e; log += '\n' + (e.message || e); throw new Error('Placa nu intră în modul de încărcare. Ține apăsat BOOT, apasă scurt RST și încearcă din nou.'); }
      const s3 = /S3/.test(name); if (s3 !== (chip === 'esp32s3') || !/ESP32(-S3|-D|-U|-P|\b)/.test(name)) throw new Error(`Placa legată are procesorul ${name.split(' ')[0]}, iar programul e făcut pentru ${chip === 'esp32s3' ? 'ESP32-S3' : 'ESP32'}. Alege placa potrivită din bara de sus.`);
      if (rom) { const u = (...n) => new Uint8Array(new Uint32Array(n).buffer); L.FLASH_WRITE_SIZE = 0x400; await L.checkCommand('spi', L.ESP_SPI_ATTACH, u(0, 0)); await L.checkCommand('flash', 0x0b, u(0, 4 << 20, 65536, 4096, 256, 0xffff)); }
      const all = parts.reduce((s, p) => s + p.d.length, 0); let base = 0; await L.writeFlash({ fileArray: parts.map(p => ({ data: p.d, address: p.addr })), flashMode: 'keep', flashFreq: 'keep', flashSize: 'keep', eraseAll: false, compress: true, reportProgress: (i, w, t) => { base = parts.slice(0, i).reduce((s, p) => s + p.d.length, 0) + parts[i].d.length * w / t; step(`Scriu pe placă: ${Math.round(100 * base / all)}%`); } });
      await L.after('hard_reset');
    } catch (e) { e.log = log; e.weak = !rom && /Running stub/.test(log) && !/Stub running/.test(log); if (!e.weak) throw e; rom = null; } finally { try { await tr.disconnect(); } catch (e) { /* portul e deja închis */ } }
    // unele plăci nu pornesc programul ajutător din RAM: a doua încercare merge direct cu cel din fabrică
    if (rom === null) return esp(parts, chip, step, true);
  }
  esp.baud = 460800;

  // ---- Arduino Uno: STK500 versiunea 1, cum face Arduino IDE ----
  async function uno(img, step) {
    await pick(); await hush(); let q = [], r = null, live = false; const start = async baud => { await port.open({ baudRate: baud, bufferSize: 4096 }); r = port.readable.getReader(); live = true; q = []; (async () => { try { while (live) { const { value, done } = await r.read(); if (done) break; q.push(...value); } } catch (e) { /* cablul a fost scos */ } })(); }, end = async () => { live = false; try { await r.cancel(); r.releaseLock(); await port.close(); } catch (e) { /* deja închis */ } };
    const tx = async l => { const w = port.writable.getWriter(); try { await w.write(Uint8Array.from(l)); } finally { w.releaseLock(); } }, get = async (n, ms) => { const t = performance.now(); while (q.length < n) { if (performance.now() - t > ms) return null; await nap(2); } return q.splice(0, n); };
    const cmd = async (l, n = 0, ms = 1000) => { q.length = 0; await tx([...l, 0x20]); const a = await get(n + 2, ms); if (!a || a[0] !== 0x14 || a[n + 1] !== 0x10) return null; return a.slice(1, n + 1); };
    const reset = async () => { try { await port.setSignals({ dataTerminalReady: false, requestToSend: false }); await nap(250); await port.setSignals({ dataTerminalReady: true, requestToSend: true }); } catch (e) { /* portul nu are linii de control */ } await nap(60); };
    try {
      let ok = false; for (const baud of [115200, 57600]) { step('Caut placa…'); await start(baud); await reset(); for (let i = 0; i < 12 && !ok; i++) ok = !!(await cmd([0x30], 0, 150)); if (ok) { await nap(160); ok = !!(await cmd([0x30], 0, 500)); } if (ok) break; await end(); await nap(100); } if (!ok) throw new Error('Placa nu răspunde. Verifică să fie un Arduino Uno sau Nano și portul ales.');
      const sig = await cmd([0x75], 3); if (!sig) throw new Error('Placa nu a răspuns la timp.'); if (sig[0] !== 0x1E || sig[1] !== 0x95 || ![0x0F, 0x14, 0x16].includes(sig[2])) throw new Error('Procesorul plăcii nu este un ATmega328.'); if (!(await cmd([0x50]))) throw new Error('Placa nu intră în modul de încărcare.');
      const at = a => cmd([0x55, a >> 1 & 255, a >> 9 & 255]), N = 128, pages = Math.ceil(img.length / N); for (const verify of [false, true]) for (let p = 0; p < pages; p++) { const d = [...img.subarray(p * N, p * N + N)]; while (d.length < N) d.push(255); if (!(await at(p * N))) throw new Error('Placa nu a răspuns la timp.'); if (!verify) { if (!(await cmd([0x64, 0, N, 0x46, ...d]))) throw new Error('Scrierea s-a oprit. Încearcă din nou.'); } else { const g = await cmd([0x74, 0, N, 0x46], N); if (!g || g.some((x, i) => x !== d[i])) throw new Error('Verificarea a găsit diferențe. Încearcă din nou.'); } if (p % 4 === 0) step(`${verify ? 'Verific' : 'Scriu pe placă'}: ${Math.round(100 * p / pages)}%`); }
      await cmd([0x51]);
    } finally { if (live) await end(); }
  }

  // ---- STM32: bootloaderul din fabrică, pe USART1 (nota de aplicație AN3155) ----
  async function stm(img, step) {
    await pick(); await hush(); let q = [], live = true, r; await port.open({ baudRate: stm.baud, parity: 'even', bufferSize: 4096 }); r = port.readable.getReader(); (async () => { try { while (live) { const { value, done } = await r.read(); if (done) break; q.push(...value); } } catch (e) { /* cablul a fost scos */ } })();
    const tx = async l => { const w = port.writable.getWriter(); try { await w.write(Uint8Array.from(l)); } finally { w.releaseLock(); } }, get = async (n, ms) => { const t = performance.now(); while (q.length < n) { if (performance.now() - t > ms) return null; await nap(2); } return q.splice(0, n); }, ack = async (ms = 1000) => (await get(1, ms) || [])[0] === 0x79, x = l => l.reduce((a, b) => a ^ b, 0), stopped = () => new Error('Placa nu a răspuns la timp. Apasă RESET și încearcă din nou.');
    const cmd = async (c, ms) => { q.length = 0; await tx([c, c ^ 255]); if (!(await ack(ms))) throw stopped(); }, adr = async a => { const b = [a >>> 24, a >> 16 & 255, a >> 8 & 255, a & 255]; await tx([...b, x(b)]); if (!(await ack())) throw stopped(); };
    try {
      step('Caut placa…'); let ok = false; for (let i = 0; i < 8 && !ok; i++) { q.length = 0; await tx([0x7F]); const a = await get(1, 300); ok = !!a && (a[0] === 0x79 || a[0] === 0x1F); } if (!ok) throw new Error('Placa nu răspunde. Pune BOOT0 pe 1, apasă RESET și încearcă din nou.');
      await cmd(0x02); const id = await get(4, 500); if (!id || (id[1] << 8 | id[2]) !== 0x410) throw new Error('Procesorul plăcii nu este un STM32F103 de mărime medie.');
      step('Șterg memoria…'); await cmd(0x43); const pg = Math.ceil(img.length / 1024), l = [pg - 1, ...Array.from({ length: pg }, (_, i) => i)]; await tx([...l, x(l)]); if (!(await ack(20000))) throw new Error('Memoria nu a putut fi ștearsă. Poate e protejată la scriere.');
      for (const verify of [false, true]) for (let i = 0; i < img.length; i += 256) { const d = [...img.subarray(i, i + 256)]; while (d.length & 3) d.push(255); if (!verify) { await cmd(0x31); await adr(0x08000000 + i); const b = [d.length - 1, ...d]; await tx([...b, x(b)]); if (!(await ack(2000))) throw new Error('Scrierea s-a oprit. Încearcă din nou.'); } else { await cmd(0x11); await adr(0x08000000 + i); const n = d.length - 1; await tx([n, n ^ 255]); const g = await ack() && await get(d.length, 2000); if (!g || g.some((v, k) => v !== d[k])) throw new Error('Verificarea a găsit diferențe. Încearcă din nou.'); } if (i % 1024 === 0) step(`${verify ? 'Verific' : 'Scriu pe placă'}: ${Math.round(100 * i / img.length)}%`); }
      await cmd(0x21); await adr(0x08000000);
    } finally { live = false; try { await r.cancel(); r.releaseLock(); await port.close(); } catch (e) { /* deja închis */ } }
  }
  stm.baud = 115200;

  // ---- compilarea pentru placa reală, în aplicația locală ----
  const mb = n => (n / 1e6).toLocaleString('ro', { maximumFractionDigits: 0 }) + ' MB';
  async function build(UI, step) {
    const bd = Circuit.board; for (;;) {
      step('Compilez pentru placa reală…'); let live = true; (async () => { while (live) { await nap(900); try { const s = await UI.api('status?board=' + bd); if (live && s.step) step(s.step + '…'); } catch (e) { /* încă o dată */ } } })();
      let r; try { r = await UI.api('firmware', { code: UI.code, files: UI.files, board: bd }); } finally { live = false; } if (r.ok) return { ...r, parts: r.parts.map(p => ({ addr: p.addr, d: b64(p.data) })) };
      if (!r.install) { const e = new Error((r.problem.file ? r.problem.file + ', ' : '') + (r.problem.line ? (r.problem.file ? 'linia ' : 'Linia ') + r.problem.line + ': ' : '') + r.problem.msg); e.log = r.problem.raw; throw e; }
      const s0 = await UI.api('status?board=' + bd); step(`Descarc compilatorul, ${mb(s0.size)}, o singură dată…`); await UI.api('install?board=' + bd, {}); for (;;) { await nap(700); const s = await UI.api('status?board=' + bd); if (s.ready) break; if (!s.busy) throw new Error('Instalarea s-a oprit: ' + (s.error || 'încearcă din nou') + '.'); step(`${s.step}: ${mb(s.done)} din ${mb(s.total)}`); }
    }
  }
  const baudOf = c => +(/Serial\s*\.\s*begin\s*\(\s*(\d+)/.exec(c) || [0, 115200])[1];
  const words = x => x.name === 'NotFoundError' ? 'Nu ai ales nicio placă.' : x.name === 'SecurityError' ? 'Browserul nu permite accesul la USB din această pagină. Folosește aplicația pentru Windows.' : x.name === 'NetworkError' || x.name === 'InvalidStateError' ? 'Portul e folosit de alt program. Închide Arduino IDE, Thonny sau monitorul lor serial și încearcă din nou.' : x.message;
  async function upload(UI, step) {
    const bd = Circuit.board; if (busy) return; busy = true; try {
      await pick(); if (isPy(bd)) { await pico([...Object.entries(UI.files).filter(([f]) => /\.py$/.test(f)), ['main.py', UI.code]], step); step('Programul rulează pe placă și pornește singur la alimentare.'); return; }
      const b = await build(UI, step); if (bd === 'uno') await uno(b.parts[0].d, step); else if (bd === 'bluepill') await stm(b.parts[0].d, step); else await esp(b.parts, /^esp32(cam)?$/.test(bd) ? 'esp32' : 'esp32s3', step);
      out = ''; if (bd === 'lilygo') { port = null; step(`Programul e pe placă (${(b.size / 1024).toFixed(0)} KB). Placa s-a reconectat la USB; apasă „Ascultă placa” ca să vezi mesajele ei.`); return; } await nap(200); await listen(baudOf(UI.code)); step(`Programul rulează pe placă (${(b.size / 1024).toFixed(b.size < 1e5 ? 1 : 0).replace('.', ',')} KB).`);
    } finally { busy = false; }
  }
  const isPy = b => !!Circuit.BOARDS[b].py, NOTE = { esp32py: 'Leagă prin USB un ESP32 care are deja MicroPython. Programul din editor și fișierele lui se scriu pe placă, cu numele main.py, peste cel existent.', bluepill: 'Leagă un adaptor USB-serial de 3,3 V: TX la A10, RX la A9, GND la GND. Pune BOOT0 pe 1 și apasă RESET. După încărcare pune BOOT0 înapoi pe 0.', pico: 'Leagă prin USB un Pico care are deja MicroPython. Programul din editor și fișierele lui se scriu pe placă, cu numele main.py, peste cel existent.', uno: 'Leagă prin USB un Arduino Uno sau Nano cu ATmega328P. Programul e compilat cu avr-gcc și cu bibliotecile originale, apoi scris peste cel existent.', esp32: 'Leagă prin USB un ESP32 DevKit. Programul e compilat cu nucleul oficial Espressif și scris peste cel existent.', esp32cam: 'ESP32-CAM nu are USB: folosește suportul ei cu USB sau un adaptor USB-serial (TX la U0R, RX la U0T, GND la GND, 5 V la 5V). Leagă IO0 la GND, apasă RST și apoi încarcă. După încărcare scoate firul de la IO0 și apasă din nou RST.', esp32s3: 'Leagă prin USB placa, la portul marcat UART. Programul e compilat cu nucleul oficial Espressif și scris peste cel existent.', lilygo: 'Leagă placa prin USB-C. Modemul, camera și cartela sunt acum cele adevărate: verifică antena și alimentarea înainte.' };
  function panel(UI) {
    const bd = Circuit.board, box = h('div', {}, h('h3', { textContent: 'Placa ta reală' })), msg = h('p', { role: 'status' }), log = h('pre', { cls: 'log', textContent: out }), inp = h('input', { placeholder: 'Trimite plăcii', ariaLabel: 'Trimite plăcii' }), det = h('details', { hidden: true }, h('summary', { textContent: 'Detalii tehnice' }), h('pre', { cls: 'log' })); watch = () => { log.textContent = out; log.hidden = !out; log.scrollTop = 1e6; }; watch();
    if (!isPy(bd) && !UI.LOCAL) { box.append(h('p', { textContent: 'Încărcarea pe o placă reală cere un compilator, deci se face din aplicația pentru Windows. Proiectul se mută acolo cu un fișier .simproj, din Proiecte.' })); return box; }
    if (!('serial' in navigator)) { box.append(h('p', { textContent: 'Încărcarea pe o placă reală merge în Chrome sau Edge, pe calculator.' + (isPy(bd) ? ' Altfel descarcă main.py din Fișiere și copiază-l cu Thonny.' : '') })); return box; }
    const say = (t, bad) => { msg.textContent = t; msg.className = bad ? 'bad-t' : 'ok-t'; }, act = f => async e => { const b = e.target; b.disabled = true; det.hidden = true; try { await f(); } catch (x) { say(words(x), 1); if (x.log) { det.hidden = false; det.lastChild.textContent = x.log; } } b.disabled = false; };
    box.append(h('p', { textContent: NOTE[bd] }), h('div', { cls: 'row' }, h('button', { cls: 'prim', textContent: 'Încarcă pe placă', onclick: act(() => upload(UI, say)) }), h('button', { textContent: 'Ascultă placa', onclick: act(async () => { await listen(isPy(bd) ? 115200 : baudOf(UI.code)); say('Mesajele plăcii apar mai jos.'); }) }), isPy(bd) ? h('button', { textContent: 'Oprește programul', onclick: act(async () => { if (on) await send('\x03'); }) }) : h('button', { textContent: 'Descarcă fișierul compilat', onclick: act(async () => { const b = await build(UI, say); save(UI, b, bd); say(`Compilat: ${(b.size / 1024).toFixed(1).replace('.', ',')} KB${(b.libs || []).length ? ', cu ' + b.libs.map(x => x.split('.').pop()).join(', ') : ''}.`); }) }), h('button', { textContent: 'Deconectează', onclick: act(async () => { if (port) { await close(); say('Placa e deconectată.'); } }) })), msg, det, log, h('form', { cls: 'row', onsubmit: e => { e.preventDefault(); if (on) { send(inp.value + (isPy(bd) ? '\r' : '\n')).catch(() => {}); inp.value = ''; } else say('Apasă întâi „Ascultă placa”.', 1); } }, inp, h('button', { textContent: 'Trimite' }))); return box;
  }
  function save(UI, b, bd) { const n = Dock.slug(UI.name); if (bd === 'uno') { const d = b.parts[0].d, L = []; for (let i = 0; i < d.length; i += 16) { const r = [...d.subarray(i, i + 16)], a = [r.length, i >> 8 & 255, i & 255, 0, ...r]; L.push(':' + [...a, -a.reduce((s, x) => s + x) & 255].map(x => x.toString(16).toUpperCase().padStart(2, '0')).join('')); } Dock.save(n + '.hex', L.join('\r\n') + '\r\n:00000001FF\r\n', 'text/plain'); return; } const end = Math.max(...b.parts.map(p => p.addr + p.d.length)), z = bd === 'bluepill' ? 0x08000000 : 0, o = new Uint8Array(end - z).fill(255); b.parts.forEach(p => o.set(p.d, p.addr - z)); Dock.save(n + (z ? '.bin' : '-0x0.bin'), o, 'application/octet-stream'); }
  return { panel, upload, build, uno, esp, stm, get out() { return out; }, close };
})();
Dock.add({ id: 'real', t: 'Încarcă pe placa reală', g: 'Placă', board: () => Dock.draw(), open(b, UI) { b.append(Real.panel(UI)); } });
