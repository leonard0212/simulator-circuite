// testele care nu au nevoie de aplicația pornită
const { spawnSync } = require('child_process'); let bad = 0;
const run = (f, ok, args = []) => { const t = Date.now(), r = spawnSync(process.execPath, [f, ...args], { env: { ...process.env, NODE_PATH: require('path').join(__dirname, 'node_modules') }, encoding: 'utf8', timeout: 6e5, maxBuffer: 1 << 26 }), o = r.stdout + r.stderr, why = ok(o); if (why) { bad++; console.log(`NU  ${f}: ${why}\n${o.slice(-1500)}`); } else console.log(`da  ${f} (${((Date.now() - t) / 1000).toFixed(0)} s)`); };
run('tl.js', o => { const l = [...o.matchAll(/^(\w+) gol (\d+)\/(\d+) rezolvat (\d+)\/(\d+)/gm)]; if (l.length < 10) return 'laboratoarele nu au rulat'; const x = l.find(m => m[4] !== m[5] || m[2] === m[3]); return x ? 'laboratorul ' + x[1] : ''; });
run('picoall.js', o => /PROBLEME 0/.test(o) ? '' : 'exemple Python cu erori');
run('pdb.js', o => /gata 7 \[2, 3, 4, 5\] 4/.test(o) && /ajutor\.py:12 pune {2}self=.* n=0/.test(o) ? '' : 'depanatorul Python');
run('stmf.js', o => /scris și verificat true/.test(o) ? '' : 'încărcarea pe STM32');
run('conv.js', o => /Error/.test(o) ? 'mutarea circuitelor între plăci' : '');
process.exit(bad ? 1 : 0);
