// Compilator Arduino C++ -> cod mașină AVR (ATmega328P).
// Întregii, pinii, buclele și apelurile devin instrucțiuni AVR. Numerele zecimale, textele și
// bibliotecile trec printr-un „apel către simulator” (scriere la adresa 0xF0), tratat în libs.js.
// Valorile stau în r25..r22, al doilea operand în r21..r18; variabilele sunt alocate static.
var Compiler = (() => {
  const LX = typeof Libs !== 'undefined' ? Libs : require('./libs.js');
  const CONST = { HIGH: 1, LOW: 0, INPUT: 0, OUTPUT: 1, INPUT_PULLUP: 2, LED_BUILTIN: 13, A0: 14, A1: 15, A2: 16, A3: 17, A4: 18, A5: 19, SDA: 18, SCL: 19, CHANGE: 1, FALLING: 2, RISING: 3, DEC: 10, HEX: 16, OCT: 8, BIN: 2, MSBFIRST: 1, LSBFIRST: 0, DEFAULT: 1, NULL: 0, nullptr: 0 };
  const ALIAS = { boolean: 'bool', uint8_t: 'byte', int8_t: 'char', int16_t: 'int', uint16_t: 'uint', word: 'uint', int32_t: 'long', uint32_t: 'ulong', short: 'int', size_t: 'uint', double: 'float' };
  const PRIM = new Set(['int', 'bool', 'byte', 'char', 'void', 'long', 'float', 'String', 'DateTime', 'File', ...Object.keys(ALIAS)]);
  const QUAL = new Set(['const', 'unsigned', 'signed', 'static', 'volatile', 'PROGMEM', 'constexpr', 'inline', 'struct', 'enum']);
  const SIZE = { bool: 1, byte: 1, char: 1, int: 2, uint: 2, long: 4, ulong: 4, float: 4, String: 4, DateTime: 4, File: 4 };
  const INTS = ['bool', 'byte', 'char', 'int', 'uint', 'long', 'ulong'];
  // scrise chiar în Arduino și compilate doar dacă sunt folosite
  // ---- registrele lui ATmega328P, ca în foaia de catalog ----
  const REG = {}, BIT = {}, VEC = {}, IO16 = new Set();
  Object.entries({ PINB: 0x23, DDRB: 0x24, PORTB: 0x25, PINC: 0x26, DDRC: 0x27, PORTC: 0x28, PIND: 0x29, DDRD: 0x2A, PORTD: 0x2B, TIFR0: 0x35, TIFR1: 0x36, TIFR2: 0x37, PCIFR: 0x3B, EIFR: 0x3C, EIMSK: 0x3D, GTCCR: 0x43, TCCR0A: 0x44, TCCR0B: 0x45, TCNT0: 0x46, OCR0A: 0x47, OCR0B: 0x48, SMCR: 0x53, MCUSR: 0x54, MCUCR: 0x55, SREG: 0x5F, PRR: 0x64, PCICR: 0x68, EICRA: 0x69, PCMSK0: 0x6B, PCMSK1: 0x6C, PCMSK2: 0x6D, TIMSK0: 0x6E, TIMSK1: 0x6F, TIMSK2: 0x70, ADCL: 0x78, ADCH: 0x79, ADCSRA: 0x7A, ADCSRB: 0x7B, ADMUX: 0x7C, DIDR0: 0x7E, TCCR1A: 0x80, TCCR1B: 0x81, TCCR1C: 0x82, TCCR2A: 0xB0, TCCR2B: 0xB1, TCNT2: 0xB2, OCR2A: 0xB3, OCR2B: 0xB4 }).forEach(([k, a]) => { REG[k] = { a, ty: 'byte', id: k, io: 1 }; });
  Object.entries({ TCNT1: 0x84, ICR1: 0x86, OCR1A: 0x88, OCR1B: 0x8A, ADC: 0x78, ADCW: 0x78 }).forEach(([k, a]) => { REG[k] = { a, ty: 'uint', id: k, io: 1 }; IO16.add(a); });
  for (const P of 'BCD') for (let i = 0; i < 8; i++) for (const n of ['P', 'PORT', 'DD', 'PIN']) BIT[n + P + i] = i;
  for (const t of [0, 1, 2]) { Object.assign(BIT, { [`CS${t}0`]: 0, [`CS${t}1`]: 1, [`CS${t}2`]: 2, [`WGM${t}0`]: 0, [`WGM${t}1`]: 1, [`WGM${t}2`]: 3, [`COM${t}B0`]: 4, [`COM${t}B1`]: 5, [`COM${t}A0`]: 6, [`COM${t}A1`]: 7, [`TOIE${t}`]: 0, [`OCIE${t}A`]: 1, [`OCIE${t}B`]: 2, [`TOV${t}`]: 0, [`OCF${t}A`]: 1, [`OCF${t}B`]: 2 }); }
  Object.assign(BIT, { WGM13: 4, ICES1: 6, ICNC1: 7, ICIE1: 5, ICF1: 5, INT0: 0, INT1: 1, ISC00: 0, ISC01: 1, ISC10: 2, ISC11: 3, PCIE0: 0, PCIE1: 1, PCIE2: 2, ADPS0: 0, ADPS1: 1, ADPS2: 2, ADIE: 3, ADIF: 4, ADATE: 5, ADSC: 6, ADEN: 7, MUX0: 0, MUX1: 1, MUX2: 2, MUX3: 3, ADLAR: 5, REFS0: 6, REFS1: 7, PSRSYNC: 0, TSM: 7 }); for (let i = 0; i < 24; i++) BIT['PCINT' + i] = i & 7;
  'INT0 INT1 PCINT0 PCINT1 PCINT2 WDT TIMER2_COMPA TIMER2_COMPB TIMER2_OVF TIMER1_CAPT TIMER1_COMPA TIMER1_COMPB TIMER1_OVF TIMER0_COMPA TIMER0_COMPB TIMER0_OVF SPI_STC USART_RX USART_UDRE USART_TX ADC'.split(' ').forEach((n, i) => { VEC[n + '_vect'] = i + 1; });
  const LIB = `unsigned long pulseIn(int p,int s,unsigned long lim=1000000UL){unsigned long t=micros();while(digitalRead(p)==s)if(micros()-t>lim)return 0;while(digitalRead(p)!=s)if(micros()-t>lim)return 0;unsigned long q=micros();while(digitalRead(p)==s)if(micros()-t>lim)return 0;return micros()-q;}
void shiftOut(int d,int c,int o,byte v){for(int i=0;i<8;i++){if(o==0)digitalWrite(d,(v>>i)&1);else digitalWrite(d,(v>>(7-i))&1);digitalWrite(c,1);digitalWrite(c,0);}}
byte shiftIn(int d,int c,int o){byte v=0;for(int i=0;i<8;i++){digitalWrite(c,1);if(o==0)v|=digitalRead(d)<<i;else v|=digitalRead(d)<<(7-i);digitalWrite(c,0);}return v;}`;
  class SketchError extends Error { constructor(m, line) { super(m); this.line = line; } }
  const err = (m, t) => { throw new SketchError(m, t && t.line); };
  const say = t => typeof t === 'string' ? ({ uint: 'unsigned int', ulong: 'unsigned long' }[t] || t) : t.k === 'arr' ? 'tablou' : t.k === 'ptr' ? 'adresă' : t.cls || t.name;

  // ---------------- lexer ----------------
  function lex(src, defs = {}, consts = {}, line0 = 1) {
    const out = []; let i = 0, line = line0;
    const re = /\s+|\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])+'|0[xX][\da-fA-F]+[uUlL]*|0[bB][01]+|(?:\d+\.\d*|\.\d+)(?:[eE][-+]?\d+)?[fF]?|\d+[eE][-+]?\d+|\d+[uUlL]*|[A-Za-z_]\w*|<<=|>>=|\+\+|--|&&|\|\||<<|>>|->|::|[-+*\/%&|^=!<>]=|[-+*\/%&|^=!<>~?:;,.(){}\[\]]/y;
    const esc = q => q.slice(1, -1).replace(/\\(x[\da-fA-F]{1,2}|[0-7]{1,3}|.)/g, (_, c) => c[0] === 'x' ? String.fromCharCode(parseInt(c.slice(1), 16)) : /^[0-7]/.test(c) ? String.fromCharCode(parseInt(c, 8)) : ({ n: '\n', t: '\t', r: '\r' }[c] ?? c));
    while (i < src.length) {
      if (src[i] === '#') {
        let e = src.indexOf('\n', i); if (e < 0) e = src.length; const l = src.slice(i, e).replace(/\/\/.*$/, '').trim(); let m;
        if ((m = l.match(/^#\s*include\s*[<"]([^>"]+)[>"]/))) { const h = LX.headers[m[1]]; if (!h) err(`Biblioteca <${m[1]}> nu e disponibilă. Sunt: ${Object.keys(LX.headers).filter(x => !LX.headers[x].alias).join(', ')}.`, { line }); consts.$inc ||= new Set(); consts.$inc.add(m[1]); Object.assign(consts, h.consts); (h.classes || []).forEach(c => { (consts.$cls ||= new Set()).add(c); }); }
        else if ((m = l.match(/^#\s*define\s+(\w+)\(([^)]*)\)\s*(.*)$/))) defs[m[1]] = { params: m[2].split(',').map(s => s.trim()), body: lex(m[3], {}, consts, line).slice(0, -1) };
        else if ((m = l.match(/^#\s*define\s+(\w+)\s*(.*)$/))) defs[m[1]] = { body: lex(m[2], {}, consts, line).slice(0, -1) };
        else if (!/^#\s*(pragma|ifndef|ifdef|endif|undef)/.test(l)) err(`Nu înțeleg directiva ${l.split(/\s/)[0]}.`, { line });
        i = e; continue;
      }
      re.lastIndex = i; const m = re.exec(src);
      if (!m) err(src[i] === '"' || src[i] === "'" ? 'Text neterminat: lipsesc ghilimelele de la sfârșit.' : /[„”“’‘]/.test(src[i]) ? `Ghilimelele „${src[i]}” nu sunt valide în cod. Folosește ".` : `Caracter neașteptat: ${src[i]}`, { line });
      const s = m[0]; i += s.length;
      if (/^(\s|\/\/|\/\*)/.test(s)) { line += s.split('\n').length - 1; continue; }
      if (s[0] === '"') { const l = out[out.length - 1]; if (l && l.k === 'str') l.v += esc(s); else out.push({ k: 'str', v: esc(s), line }); }
      else if (s[0] === "'") out.push({ k: 'num', v: esc(s).charCodeAt(0), ty: 'char', line });
      else if (/^[\d.]/.test(s) && s.length > 0 && /\d/.test(s)) {
        if (!/^0[xXbB]/.test(s) && /[.eE]/.test(s)) out.push({ k: 'num', v: parseFloat(s), ty: 'float', line });
        else { const v = Number(s.replace(/[uUlL]+$/, '')); if (v > 4294967295) err('Numărul e prea mare: maximum 4294967295.', { line }); const u = /u/i.test(s) || (/^0[xXbB]/.test(s) && v > 32767 && v < 65536), L = /l/i.test(s) || v > (u ? 65535 : 32767); out.push({ k: 'num', v, ty: (u ? 'u' : '') + (L ? 'long' : 'int'), line }); }
      }
      else if (/^B[01]{1,8}$/.test(s)) out.push({ k: 'num', v: parseInt(s.slice(1), 2), ty: 'int', line });
      else out.push({ k: /^[A-Za-z_]/.test(s) ? 'id' : 'op', v: s, line });
    }
    out.push({ k: 'eof', v: 'sfârșitul programului', line }); return out;
  }
  function expand(T, defs, depth = 0) {
    if (depth > 20) err('Un #define se folosește pe el însuși.', T[0]); const out = [];
    for (let i = 0; i < T.length; i++) {
      const t = T[i], d = t.k === 'id' && Object.prototype.hasOwnProperty.call(defs, t.v) ? defs[t.v] : null;
      if (!d) { out.push(t); continue; }
      if (!d.params) { out.push(...expand(d.body.map(x => ({ ...x, line: t.line })), { ...defs, [t.v]: undefined }, depth + 1)); continue; }
      if (!T[i + 1] || T[i + 1].v !== '(') { out.push(t); continue; }
      const args = [[]]; let n = 1; i += 2; for (; i < T.length && n; i++) { const x = T[i]; if (x.v === '(' && x.k === 'op') n++; if (x.v === ')' && x.k === 'op' && !--n) break; if (n === 1 && x.v === ',' && x.k === 'op') args.push([]); else args[args.length - 1].push(x); }
      out.push(...expand(d.body.flatMap(x => { const k = x.k === 'id' ? d.params.indexOf(x.v) : -1; return k < 0 ? [{ ...x, line: t.line }] : args[k] || []; }), { ...defs, [t.v]: undefined }, depth + 1));
    }
    return out;
  }

  // ---------------- parser ----------------
  function parse(src, consts) {
    const defs = {}, T = expand(lex(src, defs, consts), defs); let p = 0;
    const structs = {}, enums = {}, cls = consts.$cls || new Set();
    const is = (v, o = 0) => T[p + o] && T[p + o].v === v && T[p + o].k !== 'str' && T[p + o].k !== 'num', eat = v => is(v) && (p++, true);
    const need = v => { if (!eat(v)) err(`Lipsește „${v}” ${p ? `după „${T[p - 1].v}”` : 'la început'}.`, T[Math.max(0, p - 1)]); };
    const ident = () => T[p].k === 'id' ? T[p++] : err(`Aștept un nume, nu „${T[p].v}”.`, T[p]);
    const isType = (o = 0) => { const t = T[p + o]; if (!t || t.k !== 'id') return false; if (PRIM.has(t.v) || QUAL.has(t.v) || t.v === 'auto') return !(t.v === 'DateTime' && is('(', o + 1)); if (structs[t.v] || t.v in enums || LX.classes[t.v] && !LX.classes[t.v].single) { const n = T[p + o + 1]; return !!n && (n.k === 'id' || n.v === '*' || n.v === '&'); } return false; };
    let Q = {};
    function type() {
      let t = null, u = false; Q = {};
      while (T[p].k === 'id' && (PRIM.has(T[p].v) || QUAL.has(T[p].v) || T[p].v === 'auto' || (!t && (structs[T[p].v] || T[p].v in enums || LX.classes[T[p].v])))) {
        const k = T[p++], v = k.v;
        if (v === 'const' || v === 'constexpr') Q.c = true; else if (v === 'static') Q.s = true; else if (v === 'unsigned') u = true; else if (QUAL.has(v)) continue;
        else if (v === 'auto') err('„auto” nu e disponibil. Scrie tipul variabilei.', k);
        else if (structs[v]) t = structs[v]; else if (v in enums) t = 'int'; else if (PRIM.has(v)) { if (!(v === 'int' && t)) t = ALIAS[v] || v; }
        else { const c = LX.classes[v]; if (!cls.has(v)) err(`Pentru ${v} adaugă la început: #include <${c.h}>`, k); t = { k: 'obj', cls: v }; }
      }
      t = t || 'int'; return u && typeof t === 'string' ? { int: 'uint', long: 'ulong', char: 'byte' }[t] || t : t;
    }
    const LV = [['||'], ['&&'], ['|'], ['^'], ['&'], ['==', '!='], ['<', '>', '<=', '>='], ['<<', '>>'], ['+', '-'], ['*', '/', '%']];
    const bin = l => { if (l === LV.length) return unary(); let a = bin(l + 1); while (T[p].k === 'op' && LV[l].includes(T[p].v)) { const t = T[p++]; a = { n: 'bin', op: t.v, a, b: bin(l + 1), line: t.line }; } return a; };
    function args() { const l = []; if (!eat(')')) { do l.push(is('{') ? init() : expr()); while (eat(',')); need(')'); } return l; }
    function unary() {
      const t = T[p];
      if (t.k === 'op' && ['!', '-', '~', '+', '&', '*'].includes(t.v)) { p++; return { n: 'un', op: t.v, a: unary(), line: t.line }; }
      if (is('++') || is('--')) { p++; return { n: 'inc', d: t.v === '++' ? '+' : '-', a: unary(), post: false, line: t.line }; }
      if (is('(') && isType(1)) { const q = p; p++; let ty = type(); while (eat('*')) ty = ty === 'char' ? 'String' : { k: 'ptr', of: ty }; if (eat(')')) return { n: 'cast', ty, e: unary(), line: t.line }; p = q; }
      if (t.k === 'id' && t.v === 'sizeof') { p++; need('('); let r; if (isType()) r = { n: 'sizeof', ty: type() }; else r = { n: 'sizeof', e: expr() }; need(')'); return { ...r, line: t.line }; }
      return postfix();
    }
    function postfix() {
      const t = T[p]; let e;
      if (eat('(')) { e = expr(); need(')'); }
      else if (t.k === 'num') { p++; e = { n: 'num', v: t.v, ty: t.ty, line: t.line }; }
      else if (t.k === 'str') { p++; e = { n: 'str', v: t.v, line: t.line }; }
      else if (t.k === 'id' && PRIM.has(t.v) && is('(', 1) && t.v !== 'DateTime') { const ty = type(); need('('); const a = args(); e = ty === 'String' ? { n: 'call', f: { n: 'var', id: 'String', line: t.line }, args: a, line: t.line } : { n: 'cast', ty, e: a[0], line: t.line }; }
      else if (t.k === 'id') { p++; if (eat('::')) { e = { n: 'var', id: ident().v, line: t.line }; } else e = { n: 'var', id: t.v, line: t.line }; }
      else err(`Aștept o valoare, nu „${t.v}”.`, t);
      for (;;) {
        const q = T[p];
        if (eat('[')) { e = { n: 'idx', a: e, i: expr(), line: q.line }; need(']'); }
        else if (eat('(')) e = { n: 'call', f: e, args: args(), line: q.line };
        else if (eat('.')) e = { n: 'mem', a: e, f: ident().v, line: q.line };
        else if (eat('->')) e = { n: 'mem', a: { n: 'un', op: '*', a: e, line: q.line }, f: ident().v, line: q.line };
        else if (is('++') || is('--')) { p++; e = { n: 'inc', d: q.v[0], a: e, post: true, line: q.line }; }
        else return e;
      }
    }
    function expr() {
      const a = bin(0), t = T[p];
      if (eat('?')) { const b = expr(); need(':'); return { n: 'tern', c: a, a: b, b: expr(), line: t.line }; }
      if (t.k === 'op' && /^([-+*\/%&|^]|<<|>>)?=$/.test(t.v)) { p++; return { n: 'set', a, op: t.v.slice(0, -1), e: expr(), line: t.line }; }
      return a;
    }
    const exprs = () => { const l = [expr()]; while (eat(',')) l.push(expr()); return l.length > 1 ? { n: 'comma', l } : l[0]; };
    function init() { if (!is('{')) return expr(); const line = T[p++].line, l = []; while (!is('}')) { l.push(init()); if (!eat(',')) break; } need('}'); return { n: 'list', l, line }; }
    function decl(top) {
      const base = type(), q = Q, l = [];
      do {
        let ty = base, ref = false; while (is('*') || is('&') || is('const')) { if (eat('*')) ty = ty === 'char' ? 'String' : { k: 'ptr', of: ty }; else if (eat('&')) ref = true; else p++; }
        const id = ident(), dims = []; while (eat('[')) { dims.push(is(']') ? null : expr()); need(']'); } eat('PROGMEM');
        const d = { n: 'decl', ty, dims, id: id.v, c: q.c, s: q.s, line: id.line };
        if (eat('=')) d.e = init(); else if (is('(') || is('{')) { if (eat('(')) d.ctor = args(); else { const L = init(); if (ty.k === 'obj') d.ctor = L.l; else d.e = L; } }
        l.push(d);
      } while (eat(','));
      need(';'); return { n: 'seq', b: l };
    }
    function stmt() {
      const t = T[p];
      if (eat('{')) { const b = []; while (!eat('}')) { if (T[p].k === 'eof') err('Lipsește o acoladă „}”.', t); b.push(stmt()); } return { n: 'block', b }; }
      if (eat(';')) return { n: 'seq', b: [] };
      if (is('struct') && is('{', 2)) err('Definește structurile în afara funcțiilor.', t);
      if (isType()) return decl();
      if (eat('if')) { need('('); const c = expr(); need(')'); if (c.n === 'set' && !c.op) err('În if ai scris = (atribuire). Pentru comparație folosește ==.', c); const a = stmt(); return { n: 'if', c, a, b: eat('else') ? stmt() : null }; }
      if (eat('while')) { need('('); const c = expr(); need(')'); return { n: 'for', c, a: stmt() }; }
      if (eat('do')) { const a = stmt(); if (!eat('while')) err('Lipsește while după do { }.', t); need('('); const c = expr(); need(')'); need(';'); return { n: 'do', c, a }; }
      if (eat('for')) {
        need('('); const i = is(';') ? (p++, null) : isType() ? decl() : (() => { const e = { n: 'ex', e: exprs() }; need(';'); return e; })();
        const c = is(';') ? null : expr(); need(';'); const s = is(')') ? null : exprs(); need(')'); return { n: 'block', b: [...(i ? [i] : []), { n: 'for', c, s, a: stmt() }] };
      }
      if (eat('switch')) {
        need('('); const e = expr(); need(')'); need('{'); const b = [];
        while (!eat('}')) { const q = T[p]; if (q.k === 'eof') err('Lipsește „}” la switch.', t); if (eat('case')) { b.push({ n: 'case', e: bin(0), line: q.line }); need(':'); } else if (is('default')) { p++; need(':'); b.push({ n: 'case', line: q.line }); } else b.push(stmt()); }
        return { n: 'switch', e, b, line: t.line };
      }
      if (eat('return')) { const e = is(';') ? null : expr(); need(';'); return { n: 'ret', e, line: t.line }; }
      if (eat('break')) { need(';'); return { n: 'brk', line: t.line }; }
      if (eat('continue')) { need(';'); return { n: 'cont', line: t.line }; }
      if (is('goto') || is('try') || is('new') || is('delete')) err(`„${t.v}” nu e disponibil.`, t);
      const e = exprs(); need(';'); return { n: 'ex', e };
    }
    const globals = [], funcs = {}, K = {};
    const cev = e => constEval(e, { ...CONST, ...consts, ...K });
    while (T[p].k !== 'eof') {
      const t = T[p];
      if (is('typedef') || is('class') || is('template') || is('namespace') || is('using')) err(`„${t.v}” nu e disponibil. Folosește struct și funcții.`, t);
      if (eat(';')) continue;
      if (is('struct') && is('{', 2)) {
        p++; const name = ident().v, S = structs[name] = { k: 'struct', name, fields: {}, size: 0 }; need('{');
        while (!eat('}')) { const d = decl(); for (const f of d.b) { let ty = f.ty; if (ty === S || ty.k === 'obj') err('Într-un struct pot fi doar numere, texte și tablouri.', f); for (const n of [...f.dims].reverse()) { const k = cev(n); if (k === null) err('Dimensiunea trebuie să fie un număr constant.', f); ty = { k: 'arr', of: ty, n: k }; } S.fields[f.id] = { off: S.size, ty }; S.size += size(ty); } }
        if (T[p].k === 'id') { p--; T[p] = { k: 'id', v: name, line: t.line }; globals.push(decl()); } else need(';'); continue;
      }
      if (eat('enum')) { eat('class'); if (T[p].k === 'id') enums[ident().v] = 1; need('{'); let v = 0; while (!is('}')) { const n = ident().v; if (eat('=')) v = cev(expr()); K[n] = v++; if (!eat(',')) break; } need('}'); need(';'); continue; }
      if (t.k === 'id' && t.v === 'ISR' && is('(', 1)) { p += 2; const n = ident(); if (!(n.v in VEC)) err(`Întreruperea „${n.v}” nu există la ATmega328P.`, n); while (!eat(')')) p++; if (!is('{')) need('{'); const nm = '$' + n.v; if (funcs[nm]) err(`Ai scris de două ori ISR(${n.v}).`, n); funcs[nm] = { name: nm, params: [], ty: 'void', isr: true, vec: VEC[n.v], body: stmt(), line: t.line }; continue; }
      if (!isType() && !(t.k === 'id' && structs[t.v])) err(LX.classes[t.v] ? `Pentru ${t.v} lipsește numele obiectului.` : t.v === '}' ? 'O acoladă „}” în plus.' : is('(', 1) ? `Apelul ${t.v}(...) trebuie pus într-o funcție, de exemplu în setup().` : `Nu înțeleg „${t.v}” aici. În afara funcțiilor pot fi doar variabile și funcții.`, t);
      const s = p; let ty = type(); while (eat('*')) ty = ty === 'char' ? 'String' : { k: 'ptr', of: ty }; const id = ident();
      if (is('(') && !(typeof ty === 'object' && ty.k === 'obj') && (is(')', 1) || isType(1))) {
        p++; const params = [];
        if (!eat(')')) { do { let t = type(), ref = false; if (t === 'void' && is(')')) break; while (is('*') || is('&')) if (eat('*')) t = t === 'char' ? 'String' : { k: 'ptr', of: t }; else { p++; ref = true; } const n = T[p].k === 'id' ? ident().v : '$' + params.length; if (eat('[')) { while (!eat(']')) p++; const dm = []; while (eat('[')) { dm.push(cev(expr())); need(']'); } for (const k of dm.reverse()) t = { k: 'arr', of: t, n: k }; t = { k: 'ptr', of: t }; } params.push({ ty: t, ref, id: n, def: eat('=') ? expr() : null }); } while (eat(',')); need(')'); }
        if (eat(';')) continue; if (!is('{')) need('{');
        if (funcs[id.v]) err(`Funcția ${id.v} e definită de două ori.`, id); if (typeof ty === 'object' && ty.k !== 'ptr') err('O funcție nu poate întoarce o structură. Trimite-o ca parametru cu &.', id);
        funcs[id.v] = { name: id.v, ty, params, body: stmt(), line: id.line };
      } else { p = s; globals.push(decl()); }
    }
    return { globals, funcs, K };
  }
  const size = t => typeof t === 'string' ? SIZE[t] ?? 0 : t.k === 'arr' ? t.n * size(t.of) : t.k === 'struct' ? t.size : t.k === 'ptr' ? 2 : 0;
  function constEval(e, K) {
    if (!e) return null; const f = x => constEval(x, K);
    if (e.n === 'num') return e.v; if (e.n === 'var') return e.id === 'true' ? 1 : e.id === 'false' ? 0 : typeof K[e.id] === 'number' ? K[e.id] : null;
    if (e.n === 'cast') { const v = f(e.e); return v === null ? null : e.ty === 'float' ? v : Math.trunc(v); }
    if (e.n === 'un') { const a = f(e.a); return a === null ? null : e.op === '-' ? -a : e.op === '~' ? ~a : e.op === '!' ? +!a : e.op === '+' ? a : null; }
    if (e.n === 'bin') { const a = f(e.a), b = f(e.b); if (a === null || b === null) return null; const i = Number.isInteger(a) && Number.isInteger(b); return { '+': a + b, '-': a - b, '*': a * b, '/': i ? Math.trunc(a / b) : a / b, '%': a % b, '<<': a << b, '>>': a >> b, '|': a | b, '&': a & b, '^': a ^ b, '==': +(a === b), '<': +(a < b), '>': +(a > b) }[e.op] ?? null; }
    return null;
  }
  const walk = (o, f) => { if (!o || typeof o !== 'object') return; if (Array.isArray(o)) return o.forEach(x => walk(x, f)); if (o.k) return; if (o.n) f(o); for (const k in o) if (typeof o[k] === 'object') walk(o[k], f); };

  // ---------------- generator de cod ----------------
  function compile(src) {
    const consts = {}, P = parse(src, consts), { globals, funcs } = P, K = { ...CONST, ...BIT, ...consts, ...P.K, true: 1, false: 0 };
    for (const f of ['setup', 'loop']) if (!funcs[f]) err(`Lipsește funcția void ${f}().`, { line: 1 });
    const W = [], L = {}, fix = [], sites = [], siteKey = new Map(), strs = [''], strId = new Map([['', 0]]), objs = [], pre = [], lineAt = [];
    let nl = 0, ram = 0x100, scope = [new Map()], cur = null, loops = [];
    const lab = () => 'L' + nl++, at = l => { L[l] = W.length; }, w = (...x) => W.push(...x);
    const rr = o => (d, r) => w(o | ((r & 16) << 5) | (d << 4) | (r & 15));
    const mov = rr(0x2C00), add = rr(0x0C00), adc = rr(0x1C00), sub = rr(0x1800), sbc = rr(0x0800), and = rr(0x2000), or = rr(0x2800), eor = rr(0x2400), cp = rr(0x1400), cpc = rr(0x0400), mul = rr(0x9C00);
    const im = o => (d, k) => w(o | ((k & 0xF0) << 4) | ((d - 16) << 4) | (k & 15)), ldi = im(0xE000), cpi = im(0x3000), subi = im(0x5000), sbci = im(0x4000), andi = im(0x7000), ori = im(0x6000);
    const movw = (d, r) => w(0x0100 | (d >> 1) << 4 | r >> 1), one = o => d => w(0x9400 | d << 4 | o), com = one(0), inc = one(3), dec = one(10), asr = one(5), lsr = one(6), ror = one(7);
    const push = d => w(0x920F | d << 4), pop = d => w(0x900F | d << 4), lds = (d, a) => w(0x9000 | d << 4, a), sts = (a, d) => w(0x9200 | d << 4, a);
    const zq = (o, d, q) => w(o | d << 4 | (q & 7) | (q & 24) << 7 | (q & 32) << 8), ldz = (d, q = 0) => zq(0x8000, d, q), stz = (d, q = 0) => zq(0x8200, d, q);
    const jmp = l => { w(0x940C, 0); fix.push([W.length - 1, l]); }, call = l => { w(0x940E, 0); fix.push([W.length - 1, l]); }, ret = () => w(0x9508);
    const skip = (flag, set, n) => w((set ? 0xF000 : 0xF400) | n << 3 | flag), C = 0, Z = 1, S = 4, br = (flag, set, l) => { skip(flag, !set, 2); jmp(l); };
    const four = f => [0, 1, 2, 3].forEach(f), pushA = () => four(i => push(22 + i)), popA = () => four(i => pop(25 - i));
    const tst = () => { mov(18, 22); or(18, 23); or(18, 24); or(18, 25); }, jz = l => { tst(); br(Z, true, l); };
    const cmp = (flag, set) => { ldi(22, 1); skip(flag, set, 1); ldi(22, 0); ldi(23, 0); ldi(24, 0); ldi(25, 0); };
    const lit = (v, b = 22) => four(i => ldi(b + i, Math.floor(v / 2 ** (8 * i)) & 255)), F32 = new DataView(new ArrayBuffer(4)), flit = v => { F32.setFloat32(0, v); lit(F32.getUint32(0)); };
    const sid = s => { if (!strId.has(s)) { strId.set(s, strs.length); strs.push(s); } return strId.get(s); };
    // apel către simulator
    const host = o => { const k = JSON.stringify(o); let i = o.pc ? undefined : siteKey.get(k); if (i === undefined) { i = sites.length; sites.push(o); siteKey.set(k, i); } ldi(30, i & 255); ldi(31, i >> 8); sts(0xF0, 30); };
    const extend = (t, b = 22) => {
      const s8 = d => { mov(d, d - 1); add(d, d); sbc(d, d); };
      if (t === 'bool' || t === 'byte') { ldi(b + 1, 0); ldi(b + 2, 0); ldi(b + 3, 0); } else if (t === 'char') { s8(b + 1); mov(b + 2, b + 1); mov(b + 3, b + 1); }
      else if (t === 'int') { s8(b + 2); mov(b + 3, b + 2); } else if (t === 'uint' || t.k === 'ptr') { ldi(b + 2, 0); ldi(b + 3, 0); }
    };
    const up = t => ['bool', 'byte', 'char'].includes(t) ? 'int' : t, RANK = ['int', 'uint', 'long', 'ulong', 'float'];
    const isPtr = t => typeof t === 'object' && t.k === 'ptr', isC = t => isPtr(t) && t.of === 'char', isText = t => t === 'String' || isC(t), isNum = t => INTS.includes(t) || t === 'float';
    const tag = t => typeof t === 'string' ? t : isC(t) ? 'cstr' : 'ptr:' + (typeof t.of === 'string' ? t.of : 'x');
    const common = (a, b, l) => { a = up(a); b = up(b); if (isPtr(a)) a = 'uint'; if (isPtr(b)) b = 'uint'; const i = Math.max(RANK.indexOf(a), RANK.indexOf(b)); if (RANK.indexOf(a) < 0 || RANK.indexOf(b) < 0) err(`Nu pot combina ${say(a)} cu ${say(b)}.`, l); return RANK[i]; };
    function convert(f, t, l) {
      if (f === t || (isPtr(f) && isPtr(t))) return;
      if (t === 'void') err('void nu ține o valoare.', l);
      if (t === 'String') { if (isNum(f) || isC(f) || f === 'DateTime') return host({ op: 'cv', f: tag(f), t: 'String' }); err(`Nu pot face text din ${say(f)}.`, l); }
      if (isText(f)) err(`Nu pot pune un text într-un ${say(t)}.${isNum(t) ? ' Pentru numere din text folosește .toInt() sau .toFloat().' : ''}`, l);
      if (t === 'File') err('Aștept un fișier deschis cu SD.open().', l); if (f === 'File' && t === 'bool') { tst(); return cmp(Z, false); }
      if (t === 'DateTime') { if (isNum(f)) return; err('Aștept o dată de tip DateTime.', l); }
      if (f === 'void') err('Funcția nu întoarce o valoare.', l);
      if (t === 'float') { if (!INTS.includes(f)) err(`Nu pot face un număr din ${say(f)}.`, l); return host({ op: 'cv', f, t }); }
      if (f === 'float') { if (!INTS.includes(t)) err(`Nu pot folosi un număr zecimal ca ${say(t)}.`, l); if (t === 'bool') { tst(); return cmp(Z, false); } host({ op: 'cv', f, t: 'long' }); return extend(t); }
      if (t === 'bool') { tst(); return cmp(Z, false); }
      if (typeof t === 'object' && !isPtr(t)) err(`Nu pot pune ${say(f)} într-un ${say(t)}.`, l);
      if (typeof f === 'object' && !isPtr(f)) err(`Nu pot folosi ${say(f)} ca ${say(t)}.`, l);
      extend(t);
    }
    const slot = n => { const a = ram; ram += n; if (ram > 0x850) err(`Variabilele nu mai încap în memoria plăcii Uno (2048 de octeți). Micșorează tablourile.`, cur || { line: 1 }); return a; };
    const find = id => { for (let i = scope.length; i--;) if (scope[i].has(id)) return scope[i].get(id); if (REG[id]) { usesIO = true; return REG[id]; } return null; }; let usesIO = false;
    const LATER = { analogReadResolution: 1, dacWrite: 1, ledcWrite: 1 };
    const need = e => find(e.id) || err(funcs[e.id] ? `${e.id} e o funcție. Pentru apel scrie ${e.id}().` : LX.classes[e.id] ? `Pentru ${e.id} adaugă la început: #include <${LX.classes[e.id].h}>` : `Variabila „${e.id}” nu e declarată.`, e);
    const def = (id, v, l) => { const s = scope[scope.length - 1]; if (s.has(id)) err(`„${id}” e declarată de două ori.`, l); if (id in CONST) err(`„${id}” e un nume rezervat.`, l); s.set(id, v); return v; };
    const objOf = e => { if (e.n !== 'var') return null; const c = LX.classes[e.id]; if (c && c.single && !find(e.id)) { if (c.h && !(consts.$cls && consts.$cls.has(e.id))) err(`Pentru ${e.id} adaugă la început: #include <${c.h}>`, e); let o = objs.find(x => x.id === e.id); if (!o) { o = { id: e.id, cls: e.id, i: objs.length }; objs.push(o); } return o; } const v = find(e.id); return v && v.obj ? v.obj : null; };

    // tipul unei locații, fără să emită cod
    function ltype(e) {
      if (e.n === 'var') { const v = need(e); return v.ty; }
      if (e.n === 'idx') { const t = ltype(e.a); if (t === 'String') return 'char'; if (typeof t === 'object' && (t.k === 'arr' || t.k === 'ptr')) return t.of; err('Parantezele [ ] merg doar la tablouri și texte.', e); }
      if (e.n === 'mem') { const t = ltype(e.a); if (t.k !== 'struct') err(`„${e.f}” nu există aici.`, e); const f = t.fields[e.f]; if (!f) err(`Structura ${t.name} nu are câmpul „${e.f}”.`, e); return f.ty; }
      if (e.n === 'un' && e.op === '*') { const t = ltype(e.a); if (!isPtr(t)) err('* merge doar la adrese.', e); return t.of; }
      err('În stânga lui = trebuie să fie o variabilă.', e);
    }
    const isLv = e => e.n === 'var' ? !!find(e.id) && !find(e.id).obj : e.n === 'idx' || e.n === 'mem' ? isLv(e.a) : e.n === 'un' && e.op === '*';
    const root = e => e.n === 'var' ? find(e.id) : e.a && e.op !== '*' ? root(e.a) : null;
    function loc(e) { // adresă cunoscută la compilare
      if (e.n === 'var') { const v = need(e); return v.ref ? null : { a: v.a, ty: v.ty }; }
      if (e.n === 'idx') { const b = isLv(e.a) && loc(e.a); if (!b || b.ty.k !== 'arr') return null; const i = constEval(e.i, K); if (i === null) return null; if (i < 0 || i >= b.ty.n) err(`Tabloul are ${b.ty.n} elemente, numerotate de la 0 la ${b.ty.n - 1}. Elementul ${i} nu există.`, e); return { a: b.a + i * size(b.ty.of), ty: b.ty.of }; }
      if (e.n === 'mem') { const b = loc(e.a), ty = ltype(e); return b && { a: b.a + ltype(e.a).fields[e.f].off, ty }; }
      return null;
    }
    const addk = n => { if (n) { subi(22, -n & 255); sbci(23, -n >> 8 & 255); } };
    function addr(e) {
      const q = loc(e); if (q) { lit(q.a); return q.ty; }
      if (e.n === 'var') { const v = find(e.id); lds(22, v.a); lds(23, v.a + 1); extend('uint'); return v.ty; }
      if (e.n === 'idx') {
        const bt = ltype(e.a); if (bt.k === 'arr') addr(e.a); else gen(e.a); push(22); push(23); convert(gen(e.i), 'int', e);
        if (bt.k === 'arr') host({ op: 'chk', n: bt.n, line: e.line });
        const s = size(bt.of); if (s > 1) { lit(s, 18); call('mul'); } pop(19); pop(18); add(22, 18); adc(23, 19); extend('uint'); return bt.of;
      }
      if (e.n === 'mem') { const bt = addr(e.a); addk(bt.fields[e.f].off); return bt.fields[e.f].ty; }
      if (e.n === 'un') { gen(e.a); return ltype(e); }
      err('Nu pot lua adresa.', e);
    }
    const load = (t, a) => { const n = size(t); for (let i = 0; i < n; i++) a === undefined ? ldz(22 + i, i) : lds(22 + i, a + i); extend(t); }, save = (t, a) => { const n = size(t); if (IO16.has(a)) { sts(a + 1, 23); sts(a, 22); return; } for (let i = 0; i < n; i++) a === undefined ? stz(22 + i, i) : sts(a + i, 22 + i); };
    function read(e) {
      const t = ltype(e);
      if (e.n === 'idx' && ltype(e.a) === 'String') { gen(e.a); host({ op: 'arg', t: 'String' }); host({ op: 'arg', t: tag(gen(e.i)) }); host({ op: 'val', ty: 'String', m: 'charAt', n: 1, ret: 'char' }); return 'char'; }
      if (t.k === 'arr') { addr(e); return { k: 'ptr', of: t.of }; } if (t.k === 'struct') err('Folosește câmpurile structurii, de exemplu a.x.', e);
      const q = loc(e); if (q) load(t, q.a); else { addr(e); movw(30, 22); load(t); } return t;
    }
    function assign(e, op, rhs, l) {
      const t = ltype(e), r = root(e); if (r && r.c) err(`„${r.id}” e const, deci nu poate fi schimbată.`, l); if (t.k === 'arr') err('Un tablou nu poate fi copiat cu =. Copiază element cu element.', l);
      if (e.n === 'idx' && ltype(e.a) === 'String') err('Pentru a schimba o literă folosește setCharAt().', l);
      if (t.k === 'struct') { if (op || !isLv(rhs.e) || ltype(rhs.e) !== t) err('Pot copia doar o structură de același tip.', l); addr(rhs.e); push(22); push(23); addr(e); pop(19); pop(18); host({ op: 'copy', n: t.size }); return t; }
      const q = loc(e);
      if (q) { const x = op ? bin(op, () => { load(t, q.a); return t; }, rhs.g, l) : rhs.g(); convert(x, t, l); save(t, q.a); return t; }
      addr(e); push(22); push(23);
      const x = op ? bin(op, () => { pop(31); pop(30); push(30); push(31); load(t); return t; }, rhs.g, l) : rhs.g();
      convert(x, t, l); pop(31); pop(30); save(t); return t;
    }
    function bin(o, fa, fb, l) {
      const x = fa(); pushA(); const y = fb(); movw(18, 22); movw(20, 24); popA();
      if (isPtr(x) && INTS.includes(y) && (o === '+' || o === '-')) { for (let k = size(x.of); k > 1; k >>= 1) { add(18, 18); adc(19, 19); } (o === '+' ? (add(22, 18), adc(23, 19)) : (sub(22, 18), sbc(23, 19))); extend(x); return x; }
      const rel = /^([<>]=?|[!=]=)$/.test(o);
      if (isText(x) || isText(y)) {
        if (o === '+') { host({ op: 'cat', a: tag(x), b: tag(y) }); return 'String'; }
        if (rel) { host({ op: 'scmp', a: tag(x), b: tag(y), o }); return 'bool'; } err(`Textele nu se pot combina cu ${o}.`, l);
      }
      const dt = t => t === 'DateTime' ? 'ulong' : t, a = dt(x), b = dt(y), sh = o === '<<' || o === '>>', t = sh ? up(a) : common(a, b, l);
      if (t === 'float' || (sh && b === 'float')) {
        if (!rel && !'+-*/'.includes(o)) err(`Operația ${o} merge doar cu numere întregi.`, l);
        if (a !== 'float') host({ op: 'cv', f: a, t }); if (b !== 'float') host({ op: 'cv', f: b, t, b: 1 }); host({ op: 'fl', o }); return rel ? 'bool' : 'float';
      }
      const un = t[0] === 'u'; if (t === 'uint' && !sh) { extend('uint'); extend('uint', 18); }
      const each = (f, g, r) => four(i => r ? (i ? g : f)(18 + i, 22 + i) : (i ? g : f)(22 + i, 18 + i));
      if (rel) { const lt = un ? C : S; each(cp, cpc, o === '>' || o === '<='); cmp(...{ '==': [Z, true], '!=': [Z, false], '<': [lt, true], '>': [lt, true], '>=': [lt, false], '<=': [lt, false] }[o]); return 'bool'; }
      if (o === '+') each(add, adc); else if (o === '-') each(sub, sbc); else if (o === '&') each(and, and); else if (o === '|') each(or, or); else if (o === '^') each(eor, eor);
      else { if (o === '/' || o === '%') host({ op: 'div0', line: l.line }); call({ '*': 'mul', '/': un ? 'udiv' : 'sdiv', '%': un ? 'umod' : 'smod', '<<': 'shl', '>>': un ? 'shr' : 'sar' }[o]); }
      extend(t); return t;
    }
    function truth(e) { const t = gen(e); if (!isNum(t) && !isPtr(t) && t !== 'File') err(`Condiția nu poate fi ${say(t)}.`, e); }
    function gen(e) {
      switch (e.n) {
        case 'num': if (e.ty === 'float') flit(e.v); else lit(e.v); return e.ty;
        case 'str': lit(sid(e.v)); return 'String';
        case 'comma': { let t; e.l.forEach(x => t = gen(x)); return t; }
        case 'var': {
          if (!find(e.id)) { if (e.id === 'true' || e.id === 'false') { lit(K[e.id]); return 'bool'; } if (e.id in K && typeof K[e.id] === 'number') { const v = K[e.id]; if (Number.isInteger(v)) { lit(v); return v > 32767 || v < -32768 ? v > 2147483647 ? 'ulong' : 'long' : 'int'; } flit(v); return 'float'; } if (typeof K[e.id] === 'string') { lit(sid(K[e.id])); return 'String'; } const o = objOf(e); if (o) { lit(1); return 'bool'; } }
          const v = need(e); if (v.obj) err(`„${e.id}” e un obiect ${v.obj.cls}. Folosește una din funcțiile lui, cu punct.`, e); return read(e);
        }
        case 'idx': case 'mem': { const path = []; let b = e, ix = null; if (b.n === 'idx') { ix = b.i; b = b.a; } while (b.n === 'mem') { path.unshift(b.f); b = b.a; } const o = path.length && objOf(b); if (!o) return read(e); const m = path.join('.'), d = LX.classes[o.cls].m['.' + m]; if (!d) err(`${o.cls} nu are „${m}”.`, e); if (ix) host({ op: 'arg', t: tag(gen(ix)) }); host({ op: 'call', o: o.i, m: '.' + m, n: ix ? 1 : 0, ret: d.r, line: e.line }); return d.r; }
        case 'set': return assign(e.a, e.op, { e: e.e, g: () => gen(e.e) }, e);
        case 'inc': { const o1 = () => { lit(1); return 'int'; }, t = assign(e.a, e.d, { g: o1 }, e); if (e.post) convert(bin(e.d === '+' ? '-' : '+', () => t, o1, e), t, e); return t; }
        case 'cast': { convert(gen(e.e), e.ty, e); return e.ty; }
        case 'sizeof': { lit(e.ty ? size(e.ty) : size(ltype(e.e))); return 'uint'; }
        case 'list': return err('Lista { } merge doar la declararea unui tablou.', e);
        case 'un': {
          if (e.op === '&') { const o = objOf(e.a); if (o) { lit(o.i); return 'int'; } if (!isLv(e.a)) err('& merge doar la variabile.', e); return { k: 'ptr', of: addr(e.a) }; }
          if (e.op === '*') { if (isLv(e.a) && isPtr(ltype(e.a))) return read(e); const t = gen(e.a); if (!isPtr(t)) err('* merge doar la adrese.', e); movw(30, 22); load(t.of); return t.of; }
          const t = gen(e.a); if (!isNum(t) && !(t === 'File' && e.op === '!')) err(`Semnul ${e.op} nu merge la ${say(t)}.`, e);
          if (e.op === '!') { tst(); cmp(Z, true); return 'bool'; } if (t === 'float') { if (e.op === '-') host({ op: 'fneg' }); if (e.op === '~') err('~ merge doar cu întregi.', e); return t; }
          const u = up(t); if (e.op === '-') { call('neg'); extend(u); } if (e.op === '~') { four(i => com(22 + i)); extend(u); } return u;
        }
        case 'tern': { // ambele ramuri ajung la același tip
          const ty = x => { const n = W.length, f = fix.length, r = ram, ln = list.length; const t = gen(x); W.length = n; fix.length = f; if (list.length === ln) ram = r; return t; }, x = ty(e.a), y = ty(e.b), t = isText(x) || isText(y) ? 'String' : x === y ? x : common(x, y, e), a = lab(), b = lab();
          truth(e.c); jz(a); convert(gen(e.a), t, e); jmp(b); at(a); convert(gen(e.b), t, e); at(b); return t;
        }
        case 'call': return callx(e);
        case 'bin': {
          if (e.op === '&&' || e.op === '||') { const A = e.op === '&&', f = lab(), d = lab(), j = x => { truth(x); tst(); br(Z, A, f); }; j(e.a); j(e.b); lit(A ? 1 : 0); jmp(d); at(f); lit(A ? 0 : 1); at(d); return 'bool'; }
          return bin(e.op, () => gen(e.a), () => gen(e.b), e);
        }
      }
    }
    const argh = a => { const o = objOf(a); if (o) { lit(o.i); host({ op: 'arg', t: 'int' }); } else host({ op: 'arg', t: tag(gen(a)) }); };
    const arity = (n, A, lo, hi, e) => { if (A.length < lo || A.length > hi) err(`${n} cere ${lo === hi ? lo === 1 ? 'un argument' : lo + ' argumente' : `între ${lo} și ${hi} argumente`}, nu ${A.length}.`, e); };
    function callx(e) {
      const A = e.args;
      if (e.f.n === 'mem') {
        const m = e.f.f, path = [m]; let b = e.f.a; while (b.n === 'mem' && !isLv(b)) { path.unshift(b.f); b = b.a; } const o = objOf(b);
        if (o) {
          const c = LX.classes[o.cls], n = path.join('.'), d = c.m[n]; if (!d) err(`${o.id}.${n} nu există. ${o.cls} are: ${Object.keys(c.m).filter(k => k[0] !== '.').slice(0, 14).join(', ')}.`, e);
          if (d.a) arity(`${o.id}.${n}`, A, d.a[0], d.a[1], e); A.forEach(argh); host({ op: 'call', o: o.i, m: n, n: A.length, ret: d.r || 'void', line: e.line }); if (d.wait) { call('delay'); return 'void'; } return d.r || 'void';
        }
        const inPlace = LX.inPlace.has(m), t = isLv(b) ? ltype(b) : gen(b), ty = isC(t) || (t.k === 'arr' && t.of === 'char') ? 'String' : t, d = (LX.values[ty] || {})[m];
        if (!d) err(LX.values[ty] ? `${say(ty)} nu are funcția ${m}().` : `„${m}” nu există aici.`, e); arity('.' + m, A, d.a ? d.a[0] : 0, d.a ? d.a[1] : 0, e);
        if (isLv(b)) gen(b); host({ op: 'arg', t: tag(t.k === 'arr' ? { k: 'ptr', of: t.of } : t) }); A.forEach(argh); host({ op: 'val', ty, m, n: A.length, ret: d.r });
        if (inPlace) { if (!isLv(b)) err(`${m}() schimbă o variabilă, deci are nevoie de una.`, e); assign(b, '', { g: () => 'String' }, e); return 'void'; } return d.r;
      }
      if (e.f.n !== 'var') err('Aici nu poate fi apelată o funcție.', e); const n = e.f.id;
      if (!funcs[n]) {
        if (n === 'F' || n === 'PSTR') return gen(A[0]);
        if (/^pgm_read_/.test(n)) { arity(n, A, 1, 1, e); const q = A[0].n === 'un' && A[0].op === '&' ? A[0].a : { n: 'un', op: '*', a: A[0], line: e.line }; return gen(q); }
        if (n === 'pinMode' || n === 'digitalWrite' || n === 'analogWrite') { arity(n, A, 2, 2, e); convert(gen(A[0]), 'int', e); pushA(); convert(gen(A[1]), 'int', e); movw(18, 22); popA(); call(n); return 'void'; }
        if (n === 'digitalRead' || n === 'analogRead') { arity(n, A, 1, 1, e); convert(gen(A[0]), 'int', e); call(n); return 'int'; }
        if (n === 'delay' || n === 'delayMicroseconds') { arity(n, A, 1, 1, e); convert(gen(A[0]), 'ulong', e); call(n); return 'void'; }
        if (n === 'interrupts' || n === 'sei') { w(0x9478); return 'void'; } if (n === 'noInterrupts' || n === 'cli') { w(0x94F8); return 'void'; }
        if (n === 'attachInterrupt') { arity(n, A, 3, 3, e); const f = A[1].n === 'var' && funcs[A[1].id]; if (!f || f.params.length) err('Al doilea argument trebuie să fie numele unei funcții fără parametri.', e); f.isr = true; argh(A[0]); argh(A[2]); host({ op: 'isr', pc: f.name }); return 'void'; }
        const x = A[0], bit = i => ({ n: 'bin', op: '<<', a: { n: 'num', v: 1, ty: 'ulong' }, b: A[i], line: e.line }), B = (op, a, b) => ({ n: 'bin', op, a, b, line: e.line });
        if (n === 'bitSet') { gen({ n: 'set', a: x, op: '|', e: bit(1), line: e.line }); return 'void'; } if (n === 'bitClear') { gen({ n: 'set', a: x, op: '&', e: { n: 'un', op: '~', a: bit(1) }, line: e.line }); return 'void'; }
        if (n === 'bitWrite') { gen({ n: 'set', a: x, op: '', e: { n: 'tern', c: A[2], a: B('|', x, bit(1)), b: B('&', x, { n: 'un', op: '~', a: bit(1) }), line: e.line }, line: e.line }); return 'void'; }
        if (n === 'bitRead') { convert(gen(B('&', B('>>', x, A[1]), { n: 'num', v: 1, ty: 'int' })), 'int', e); return 'int'; }
        const h = LX.fn[n];
        if (h) { arity(n, A, h.a[0], h.a[1], e); let t = null; const ts = A.map(a => { const y = gen(a); host({ op: 'arg', t: tag(y) }); return y; }); if (h.r === 'common') { t = ts.map(up).reduce((a, b) => common(a, b, e)); } else t = h.r; host({ op: 'fn', m: n, n: A.length, ret: t }); return t; }
        if (lib[n]) { funcs[n] = lib[n]; enter(funcs[n]); }
        else if (LATER[n]) err(`${n} nu există pe Arduino Uno.`, e);
        else { const all = [...Object.keys(funcs), ...Object.keys(LX.fn), 'pinMode', 'digitalWrite', 'digitalRead', 'analogRead', 'analogWrite', 'delay', 'delayMicroseconds'], g = all.find(x => x.toLowerCase() === n.toLowerCase()); err(`Funcția „${n}” nu există.${g ? ` Ai vrut să scrii ${g}?` : ' Verifică literele mari și mici.'}`, e); }
      }
      const f = funcs[n], full = f.params.map((q, i) => A[i] || q.def); if (A.length > f.params.length || full.some(x => !x)) arity(n, A, f.params.filter(q => !q.def).length, f.params.length, e);
      full.forEach((a, i) => { const q = f.params[i]; if (q.ref) { if (!isLv(a) || (q.ty.k !== 'struct' && ltype(a) !== q.ty)) { if (q.ty === 'String' && !isLv(a)) { convert(gen(a), 'String', e); const s = slot(4); save('String', s); lit(s); } else err(`Parametrul &${q.id} are nevoie de o variabilă de tip ${say(q.ty)}.`, e); } else addr(a); } else if (q.ty.k === 'struct') err(`Trimite structura cu &: ${say(q.ty)} &${q.id}.`, e); else { const t = gen(a); if (isPtr(q.ty) && !isPtr(t)) err(`${n} așteaptă un tablou la „${q.id}”.`, e); convert(t, q.ty, e); } pushA(); });
      const rec = cur && reach(n, cur.name); if (rec) host({ op: 'save', r: [[cur.p0, cur.p1], [cur.base, ram]], ram, line: e.line });
      [...f.params].reverse().forEach(q => { popA(); save(q.ref ? { k: 'ptr' } : q.ty, q.v.a); });
      call('f_' + n); if (rec) host({ op: 'rest' }); return f.ty;
    }
    function setup(a, ty, e, l) { // inițializare la adresă fixă
      if (ty.k === 'arr') {
        if (e.n === 'str' && ty.of === 'char') { if (e.v.length + 1 > ty.n) err(`Textul are nevoie de ${e.v.length + 1} locuri, cu tot cu cel de final.`, l); return host({ op: 'blob', a, d: [...e.v].map(c => c.charCodeAt(0)).concat(Array(ty.n - e.v.length).fill(0)) }); }
        if (e.n !== 'list') err('Un tablou se inițializează cu { }.', l); if (e.l.length > ty.n) err(`Ai pus ${e.l.length} valori într-un tablou de ${ty.n}.`, l);
        const b = bytes(ty, e); if (b) return host({ op: 'blob', a, d: b }); const s = size(ty.of); if (e.l.length < ty.n) host({ op: 'blob', a, d: Array(size(ty)).fill(0) }); return e.l.forEach((x, i) => setup(a + i * s, ty.of, x, l));
      }
      if (ty.k === 'struct') { if (e.n !== 'list') { if (isLv(e) && ltype(e) === ty) { addr(e); movw(18, 22); lit(a); return host({ op: 'copy', n: ty.size }); } err('O structură se inițializează cu { }.', l); } const f = Object.values(ty.fields); host({ op: 'blob', a, d: Array(ty.size).fill(0) }); return e.l.forEach((x, i) => { if (!f[i]) err(`Structura ${ty.name} are doar ${f.length} câmpuri.`, l); setup(a + f[i].off, f[i].ty, x, l); }); }
      convert(gen(e), ty, l); save(ty, a);
    }
    function bytes(ty, e) { // valori constante -> octeți
      if (ty.k === 'arr') { if (e.n === 'str' && ty.of === 'char') return [...e.v].map(c => c.charCodeAt(0)).concat(Array(Math.max(0, ty.n - e.v.length)).fill(0)); if (e.n !== 'list') return null; const o = []; for (const x of e.l) { const b = bytes(ty.of, x); if (!b) return null; o.push(...b); } while (o.length < size(ty)) o.push(0); return o; }
      if (ty.k === 'struct') return null; if (ty === 'String') { if (e.n !== 'str') return null; const s = sid(e.v); return [s & 255, s >> 8 & 255, 0, 0]; }
      if (e.n === 'str') return null; const v = constEval(e, K); if (v === null) return null; if (ty === 'float') { F32.setFloat32(0, v); const u = F32.getUint32(0); return [0, 1, 2, 3].map(i => u >>> 8 * i & 255); }
      const x = ty === 'bool' ? +!!v : Math.trunc(v); return Array.from({ length: size(ty) }, (_, i) => Math.floor(x / 2 ** (8 * i)) & 255);
    }
    function declare(s) {
      if (s.ty === 'void') err('O variabilă nu poate fi void.', s);
      if (s.ty.k === 'obj') {
        const o = { id: s.id, cls: s.ty.cls, i: objs.length }, D = LX.classes[o.cls]; objs.push(o); let A = s.ctor || []; if (s.e && s.e.n === 'call' && s.e.f.id === o.cls) A = s.e.args; else if (s.e) err(`Creează obiectul așa: ${o.cls} ${s.id}(...);`, s); if (s.dims.length) err('Tablourile de obiecte nu sunt disponibile.', s);
        arity(o.cls, A, D.a ? D.a[0] : 0, D.a ? D.a[1] : 0, s); A.forEach(argh); host({ op: 'new', o: o.i, n: A.length, line: s.line }); def(s.id, { obj: o, ty: s.ty, id: s.id }, s); return;
      }
      let ty = s.ty, e = s.e, dims = s.dims.map(d => d && constEval(d, K)); if (s.ctor) e = s.ctor[0];
      s.dims.forEach((d, i) => { if (d && dims[i] === null) err('Dimensiunea unui tablou trebuie să fie un număr constant (const int sau #define).', s); if (d && dims[i] <= 0) err('Tabloul trebuie să aibă cel puțin un element.', s); });
      if (dims[0] === null) { if (!e) err('Scrie câte elemente are tabloul sau dă-i valori cu { }.', s); dims[0] = e.n === 'str' ? e.v.length + 1 : e.l.length; }
      for (const n of [...dims].reverse()) ty = { k: 'arr', of: ty, n };
      if (ty.k === 'ptr' && e && e.n === 'list') err('Folosește [ ] pentru tablouri.', s);
      const a = slot(size(ty)), v = { a, ty, id: s.id, c: s.c };
      if (s.s && cur) { const b = e ? bytes(ty, e) : null; if (e && !b) err('O variabilă static trebuie să pornească de la o valoare constantă.', s); if (b) pre.push([a, b]); def(s.id, v, s); return; }
      if (e) setup(a, ty, e, s); else if (cur) { if (typeof ty === 'object') host({ op: 'blob', a, d: Array(size(ty)).fill(0) }); else { lit(0); save(ty, a); } }
      def(s.id, v, s); if (s.c && !s.dims.length && e && isNum(ty)) { const k = constEval(e, K); if (k !== null && !cur) K[s.id] = ty === 'float' ? k : Math.trunc(k); }
    }
    const dbg = [];
    function st(s) {
      if (!s) return; const ln = s.line || [s.e, s.c, s.i, s.b && s.b[0]].map(x => x && x.line).find(Boolean); if (cur && ln && lib[cur.name] !== cur && !['seq', 'block'].includes(s.n)) dbg.push([W.length, ln, cur.name, scope.slice()]);
      switch (s.n) {
        case 'seq': return s.b.forEach(st);
        case 'block': scope.push(new Map()); s.b.forEach(st); scope.pop(); return;
        case 'decl': return declare(s);
        case 'ex': if (s.e.n === 'bin' && s.e.op === '==') err('== compară. Pentru a da o valoare folosește un singur =.', s.e); if (s.e.n === 'var' && (funcs[s.e.id] || LX.fn[s.e.id])) err(`Pentru a apela funcția scrie ${s.e.id}();`, s.e); gen(s.e); return;
        case 'if': { const a = lab(), b = lab(); truth(s.c); jz(a); st(s.a); if (s.b) jmp(b); at(a); st(s.b); at(b); return; }
        case 'for': { const t = lab(), c = lab(), d = lab(); at(t); if (s.c) { truth(s.c); jz(d); } loops.push([c, d]); st(s.a); loops.pop(); at(c); if (s.s) gen(s.s); jmp(t); at(d); return; }
        case 'do': { const t = lab(), c = lab(), d = lab(); at(t); loops.push([c, d]); st(s.a); loops.pop(); at(c); truth(s.c); jz(d); jmp(t); at(d); return; }
        case 'switch': {
          const d = lab(), a = slot(4), t = gen(s.e); if (!INTS.includes(t)) err('switch merge doar cu numere întregi și litere.', s); save('long', a); const cs = s.b.filter(x => x.n === 'case'); cs.forEach(c => c.l = lab());
          for (const c of cs) if (c.e) { load('long', a); push(22); push(23); push(24); push(25); convert(gen(c.e), 'long', c); movw(18, 22); movw(20, 24); popA(); four(i => (i ? cpc : cp)(22 + i, 18 + i)); br(Z, true, c.l); }
          const f = cs.find(c => !c.e); jmp(f ? f.l : d); scope.push(new Map()); loops.push([loops.length ? loops[loops.length - 1][0] : null, d]); s.b.forEach(x => x.n === 'case' ? at(x.l) : st(x)); loops.pop(); scope.pop(); at(d); return;
        }
        case 'ret': if (s.e) { if (cur.ty === 'void') err(`Funcția ${cur.name} e void, deci nu poate întoarce o valoare.`, s); convert(gen(s.e), cur.ty, s); } return ret();
        case 'brk': case 'cont': { const l = loops.length && loops[loops.length - 1][s.n === 'brk' ? 1 : 0]; if (!l) err('break și continue merg doar într-o buclă.', s); return jmp(l); }
      }
    }
    const lib = parse(LIB, {}).funcs, list = [];
    const enter = f => { list.push(f); f.p0 = ram; for (const q of f.params) q.v = { a: slot(q.ref ? 2 : size(q.ty)), ty: q.ty, ref: q.ref, id: q.id }; f.p1 = ram; }, cg = {}, callsOf = n => cg[n] ||= (() => { const s = new Set(), f = funcs[n] || lib[n]; if (f) walk(f.body, x => { if (x.n === 'call' && x.f.n === 'var') s.add(x.f.id); }); return s; })();
    const reach = (a, b, seen = new Set()) => { if (a === b) return true; if (seen.has(a)) return false; seen.add(a); return [...callsOf(a)].some(x => reach(x, b, seen)); };
    Object.values(funcs).forEach(enter);
    const vecs = Object.values(funcs).filter(f => f.vec); if (vecs.length) { usesIO = true; jmp('start'); for (let i = 1; i < 26; i++) { const f = vecs.find(x => x.vec === i); if (f) jmp('i_' + f.name); else w(0x9518, 0); } at('start'); }
    eor(2, 2); w(0x9478); globals.forEach(st);
    call('f_setup'); const main = lab(); at(main); call('f_loop'); jmp(main);
    for (let i = 0; i < list.length; i++) { const f = cur = list[i]; at('f_' + f.name); const own = scope; f.base = ram; scope = [lib[f.name] === f ? new Map() : own[0], new Map(f.params.map(q => [q.id, q.v]))]; st(f.body); scope = own; ret(); }
    list.filter(f => f.isr).forEach(f => { at('i_' + f.name); push(24); w(0xB78F); push(24); for (let r = 0; r < 32; r++) if (r !== 24) push(r); call('f_' + f.name); for (let r = 31; r >= 0; r--) if (r !== 24) pop(r); pop(24); w(0xBF8F); pop(24); w(0x9518); });

    // ---------------- rutine de bază ----------------
    at('port'); mov(24, 22); ldi(31, 0); ldi(30, 0x2B); cpi(24, 8); br(C, true, 'pm'); subi(24, 8); ldi(30, 0x25); cpi(24, 6); br(C, true, 'pm'); subi(24, 6); ldi(30, 0x28); cpi(24, 6); br(C, true, 'pm'); ldi(30, 0xF8); ldi(24, 0);
    at('pm'); ldi(20, 1); at('pl'); and(24, 24); br(Z, true, 'pe'); add(20, 20); dec(24); jmp('pl'); at('pe'); ret();
    at('bitw'); ldz(19); or(19, 20); and(18, 18); br(Z, false, 'bs'); eor(19, 20); at('bs'); stz(19); ret();
    at('digitalWrite'); sts(0xEC, 22); or(18, 19); call('port'); jmp('bitw');
    at('pinMode'); mov(21, 18); call('port'); ldi(18, 0); cpi(21, 2); skip(Z, false, 1); ldi(18, 1); cpi(21, 1); br(Z, true, 'po'); call('bitw'); ldi(18, 0); at('pd'); subi(30, 1); jmp('bitw'); at('po'); ldi(18, 1); jmp('pd');
    at('digitalRead'); call('port'); subi(30, 2); ldz(24); and(24, 20); cmp(Z, false); ret();
    at('analogWrite'); sts(0xEA, 18); sts(0xEB, 22); ldi(18, 1); jmp('pinMode');
    at('analogRead'); cpi(22, 14); br(C, true, 'ar'); subi(22, 14); at('ar'); andi(22, 7); ori(22, 0x40); sts(0x7C, 22); ldi(22, 0xC7); sts(0x7A, 22);
    at('aw'); lds(18, 0x7A); andi(18, 0x40); br(Z, false, 'aw'); lds(22, 0x78); lds(23, 0x79); ldi(24, 0); ldi(25, 0); ret();
    at('delay'); tst(); skip(Z, false, 1); ret(); ldi(30, 3996 & 255); ldi(31, 3996 >> 8); w(0x9731); w(0xF7F1); subi(22, 1); sbci(23, 0); sbci(24, 0); sbci(25, 0); jmp('delay');
    at('delayMicroseconds'); movw(30, 22); or(22, 23); skip(Z, false, 1); ret(); for (let i = 0; i < 12; i++) w(0); w(0x9731); w(0xF400 | (-14 & 127) << 3 | 1); ret();
    const negAt = (n, b) => { at(n); four(i => com(b + i)); ldi(16, 1); add(b, 16); adc(b + 1, 2); adc(b + 2, 2); adc(b + 3, 2); ret(); }; negAt('neg', 22); negAt('negB', 18);
    at('shl'); andi(18, 31); br(Z, true, 'she'); add(22, 22); adc(23, 23); adc(24, 24); adc(25, 25); dec(18); jmp('shl'); at('she'); ret();
    at('sar'); andi(18, 31); br(Z, true, 'she'); asr(25); ror(24); ror(23); ror(22); dec(18); jmp('sar');
    at('shr'); andi(18, 31); br(Z, true, 'she'); lsr(25); ror(24); ror(23); ror(22); dec(18); jmp('shr');
    at('mul'); for (let i = 4; i < 8; i++) eor(i, i); for (let i = 0; i < 4; i++) for (let j = 0; i + j < 4; j++) { mul(22 + i, 18 + j); add(4 + i + j, 0); for (let k = 5 + i + j; k < 8; k++) adc(k, k === 5 + i + j ? 1 : 2); } movw(22, 4); movw(24, 6); ret();
    at('udiv'); for (let i = 4; i < 8; i++) eor(i, i); ldi(16, 32); at('ud'); add(22, 22); for (const i of [23, 24, 25, 4, 5, 6, 7]) adc(i, i); cp(4, 18); cpc(5, 19); cpc(6, 20); cpc(7, 21); br(C, true, 'us'); sub(4, 18); sbc(5, 19); sbc(6, 20); sbc(7, 21); inc(22); at('us'); dec(16); br(Z, false, 'ud'); ret();
    at('umod'); call('udiv'); movw(22, 4); movw(24, 6); ret();
    at('abs2'); and(25, 25); skip(S, false, 2); call('neg'); and(21, 21); skip(S, false, 2); call('negB'); ret();
    at('sdiv'); mov(17, 25); eor(17, 21); push(17); call('abs2'); call('udiv'); at('sg'); pop(17); and(17, 17); br(S, false, 'she'); jmp('neg');
    at('smod'); push(25); call('abs2'); call('umod'); jmp('sg');

    if (W.length > 0x3F00) err('Programul e prea mare pentru Uno (32 KB).', { line: 1 });
    for (const [i, l] of fix) W[i] = L[l]; for (const s of sites) if (s.pc) s.pc = L['i_' + s.pc];
    const prog = new Uint16Array(0x4000); prog.set(W);
    return { prog, delayPC: L.delay, bytes: W.length * 2, ram: ram - 0x100, sites, strs, objs, pre, io: usesIO, dbg: dbg.map(([pc, line, fn, sc]) => ({ pc, line, fn, sc })) };
  }
  return { compile, SketchError };
})();
if (typeof module !== 'undefined') module.exports = Compiler;
