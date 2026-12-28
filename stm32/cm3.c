// Nucleu ARMv7-M (Cortex-M3) scris pentru simulator: setul Thumb-2 fără virgulă mobilă, NVIC, SysTick, bit-banding.
// Se compilează cu clang pentru WebAssembly; perifericele sunt cerute din JavaScript.
typedef unsigned char u8; typedef unsigned short u16; typedef unsigned int u32; typedef int i32; typedef unsigned long long u64; typedef long long i64;
#define EX __attribute__((visibility("default")))
#ifdef __wasm__
__attribute__((import_module("e"), import_name("rd"))) extern u32 io_rd(u32 a, u32 n);
__attribute__((import_module("e"), import_name("wr"))) extern void io_wr(u32 a, u32 v, u32 n);
#else
extern u32 io_rd(u32 a, u32 n); extern void io_wr(u32 a, u32 v, u32 n);
#endif
#ifndef FL
#define FL 0x20000
#endif
#define RM 0x5000
EX u8 flash[FL]; EX u8 ram[RM]; EX u8 bps[FL / 16 + 1]; EX u32 R[16];
EX u32 N, Z, C, V, Q; EX u32 primask, basepri, faultmask, control, ipsr, other; // other = SP-ul nefolosit
EX double cyc, limit; EX u32 stop, sleeping, usebp, skipbp, fault, faultpc;
static u32 it, changed, lastT, snap[15]; static double nextEv;
// NVIC și SysTick
EX u32 en[3], pend[3], act[3]; EX u8 pri[80], shp[12]; EX u32 vtor, aircr, sysPend, sysAct, scr; // sysPend: bit = numărul excepției
EX u32 stcsr, strvr; static double stnext; static u32 stcal = 9000;
#ifdef __wasm__
void *memset(void *p, int v, unsigned long n) { volatile u8 *q = p; while (n--) *q++ = v; return p; }
#endif
static int raise_fault(u32 pc) { fault = 1; faultpc = pc; stop = 1; return 0; }

static void sched(void) { nextEv = limit; if ((stcsr & 1) && stnext < nextEv) nextEv = stnext; }
static double per(void) { return (double)((strvr & 0xFFFFFF) + 1) * ((stcsr & 4) ? 1 : 8); }
static u32 stval(void) { if (!(stcsr & 1)) return 0; double d = (stnext - cyc) / ((stcsr & 4) ? 1 : 8); if (d < 0) d = 0; u32 v = (u32)d; return v > strvr ? strvr : v; }
static u32 priof(u32 x) { return x >= 16 ? pri[x - 16] >> 4 : x >= 4 ? shp[x - 4] >> 4 : 0; }
static u32 curpri(void) {
  u32 p = 256; for (u32 i = 11; i < 16; i++) if (sysAct >> i & 1 && priof(i) < p) p = priof(i);
  for (u32 w = 0; w < 3; w++) for (u32 m = act[w]; m; m &= m - 1) { u32 q = priof(16 + w * 32 + __builtin_ctz(m)); if (q < p) p = q; }
  if (basepri && (basepri >> 4) < p) p = basepri >> 4; if (primask && p > 0) p = 0; if (faultmask) p = 0; return p;
}
static u32 best(u32 *bp) { u32 b = 0, p = 256; for (u32 i = 11; i < 16; i++) if (sysPend >> i & 1 && priof(i) < p) { p = priof(i); b = i; } for (u32 w = 0; w < 3; w++) for (u32 m = pend[w] & en[w]; m; m &= m - 1) { u32 i = 16 + w * 32 + __builtin_ctz(m), q = priof(i); if (q < p) { p = q; b = i; } } *bp = p; return b; }
static u32 irqchk = 1;
static u32 lvl[3];
// liniile de întrerupere ale perifericelor sunt active cât timp cauza lor există
EX void irq(u32 n, u32 on) { if (on) lvl[n >> 5] |= 1u << (n & 31); else lvl[n >> 5] &= ~(1u << (n & 31)); if (on) pend[n >> 5] |= 1u << (n & 31); else pend[n >> 5] &= ~(1u << (n & 31)); irqchk = 1; }

static u32 r32(u8 *p) { return *(u32 *)p; }
static u32 scs_rd(u32 a) {
  if (a == 0xE000E010) { u32 v = stcsr; stcsr &= ~0x10000u; return v; } if (a == 0xE000E014) return strvr; if (a == 0xE000E018) return stval(); if (a == 0xE000E01C) return stcal;
  if (a >= 0xE000E100 && a < 0xE000E10C) return en[(a >> 2) & 3]; if (a >= 0xE000E180 && a < 0xE000E18C) return en[(a >> 2) & 3]; if (a >= 0xE000E200 && a < 0xE000E20C) return pend[(a >> 2) & 3]; if (a >= 0xE000E280 && a < 0xE000E28C) return pend[(a >> 2) & 3]; if (a >= 0xE000E300 && a < 0xE000E30C) return act[(a >> 2) & 3];
  if (a >= 0xE000E400 && a < 0xE000E44C) return *(u32 *)&pri[a - 0xE000E400]; if (a >= 0xE000ED18 && a < 0xE000ED24) return *(u32 *)&shp[a - 0xE000ED18];
  if (a == 0xE000ED00) return 0x411FC231; if (a == 0xE000ED04) return ipsr | (sysPend >> 15 & 1) << 26 | (sysPend >> 14 & 1) << 28; if (a == 0xE000ED08) return vtor; if (a == 0xE000ED0C) return 0xFA050000 | (aircr & 0x700); if (a == 0xE000ED10) return scr; if (a == 0xE000ED14) return 0x200;
  if (a == 0xE0001004) return (u32)(u64)cyc; return 0;
}
static void scs_wr(u32 a, u32 v) {
  irqchk = 1; u32 i = (a >> 2) & 3;
  if (a == 0xE000E010) { u32 o = stcsr; stcsr = (stcsr & 0x10000) | (v & 7); if ((v & 1) && !(o & 1)) stnext = cyc + per(); sched(); } else if (a == 0xE000E014) { strvr = v & 0xFFFFFF; } else if (a == 0xE000E018) { stnext = cyc + per(); sched(); }
  else if (a >= 0xE000E100 && a < 0xE000E10C) en[i] |= v; else if (a >= 0xE000E180 && a < 0xE000E18C) en[i] &= ~v; else if (a >= 0xE000E200 && a < 0xE000E20C) pend[i] |= v; else if (a >= 0xE000E280 && a < 0xE000E28C) pend[i] &= ~v;
  else if (a >= 0xE000E400 && a < 0xE000E44C) *(u32 *)&pri[a - 0xE000E400] = v; else if (a >= 0xE000ED18 && a < 0xE000ED24) *(u32 *)&shp[a - 0xE000ED18] = v;
  else if (a == 0xE000ED04) { if (v >> 28 & 1) sysPend |= 1 << 14; if (v >> 27 & 1) sysPend &= ~(1 << 14); if (v >> 26 & 1) sysPend |= 1 << 15; if (v >> 25 & 1) sysPend &= ~(1 << 15); }
  else if (a == 0xE000ED08) vtor = v; else if (a == 0xE000ED0C) { if (v >> 16 == 0x05FA) { aircr = v & 0x700; if (v & 5) { stop = 2; } } } else if (a == 0xE000ED10) scr = v; else if (a == 0xE000EF00) { pend[(v & 0x7F) >> 5] |= 1u << (v & 31); irqchk = 1; }
}
static u32 rd(u32 a, u32 n) {
  u8 *p; if (a < FL) p = flash + a; else if (a - 0x08000000u < FL) p = flash + (a - 0x08000000u); else if (a - 0x20000000u < RM) p = ram + (a - 0x20000000u);
  else if (a - 0x22000000u < RM * 32) { u32 o = a - 0x22000000u; return ram[o >> 5] >> (o >> 2 & 7) & 1; }
  else { changed = 1; if (a >= 0xE0000000u) { u32 w = scs_rd(a & ~3u) >> 8 * (a & 3); return n == 1 ? w & 255 : n == 2 ? w & 65535 : w; } if (a - 0x42000000u < 0x2000000u) { u32 o = a - 0x42000000u, b = 0x40000000u + (o >> 5); return io_rd(b & ~3u, 4) >> ((b & 3) * 8 + (o >> 2 & 7)) & 1; } if (a - 0x40000000u < 0x30000 || a - 0x1FFFF000u < 0x1000) return io_rd(a, n); raise_fault(R[15]); return 0; }
  return n == 4 ? *(u32 *)p : n == 2 ? *(u16 *)p : *p;
}
static void wr(u32 a, u32 v, u32 n) {
  u32 o = a - 0x20000000u; if (o < RM) { u8 *p = ram + o; if (n == 4) { if (*(u32 *)p != v) { *(u32 *)p = v; changed = 1; } } else if (n == 2) { if (*(u16 *)p != (u16)v) { *(u16 *)p = v; changed = 1; } } else if (*p != (u8)v) { *p = v; changed = 1; } return; }
  changed = 1; o = a - 0x22000000u; if (o < RM * 32) { u8 b = 1 << (o >> 2 & 7); if (v & 1) ram[o >> 5] |= b; else ram[o >> 5] &= ~b; return; }
  if (a >= 0xE0000000u) { if (n == 4) scs_wr(a, v); else { u32 s = 8 * (a & 3), m = (n == 1 ? 255u : 65535u) << s; scs_wr(a & ~3u, (scs_rd(a & ~3u) & ~m) | (v << s & m)); } return; }
  if (a - 0x42000000u < 0x2000000u) { o = a - 0x42000000u; u32 b = 0x40000000u + (o >> 5), w = b & ~3u, s = (b & 3) * 8 + (o >> 2 & 7), q = io_rd(w, 4); io_wr(w, (q & ~(1u << s)) | (v & 1) << s, 4); irqchk = 1; return; }
  if (a - 0x40000000u < 0x30000) { io_wr(a, v, n); irqchk = 1; return; } if (a - 0x08000000u < FL) { io_wr(a, v, n); return; } raise_fault(R[15]);
}
static u32 xpsr(void) { return N << 31 | Z << 30 | C << 29 | V << 28 | Q << 27 | (it & 3) << 25 | (it >> 2) << 10 | 1 << 24 | ipsr; }
static void setpsr(u32 v) { N = v >> 31; Z = v >> 30 & 1; C = v >> 29 & 1; V = v >> 28 & 1; Q = v >> 27 & 1; }
static void swapsp(void) { u32 t = R[13]; R[13] = other; other = t; }
static void enter(u32 x) {
  u32 lr = 0xFFFFFFF1u; u32 fr; if (!ipsr) lr = control & 2 ? 0xFFFFFFFDu : 0xFFFFFFF9u; u32 sp = R[13] - 32, al = sp & 4; sp &= ~7u; fr = xpsr() | (al ? 1 << 9 : 0);
  wr(sp, R[0], 4); wr(sp + 4, R[1], 4); wr(sp + 8, R[2], 4); wr(sp + 12, R[3], 4); wr(sp + 16, R[12], 4); wr(sp + 20, R[14], 4); wr(sp + 24, R[15], 4); wr(sp + 28, fr, 4); R[13] = sp;
  if (lr == 0xFFFFFFFDu) swapsp(); R[14] = lr; ipsr = x; it = 0; u32 pc = rd(vtor + 4 * x, 4); R[15] = pc & ~1u; if (x >= 16) { u32 i = x - 16; pend[i >> 5] &= ~(1u << (i & 31)); act[i >> 5] |= 1u << (i & 31); } else { sysPend &= ~(1u << x); sysAct |= 1u << x; } cyc += 12;
}
static void leave(u32 lr) {
  u32 x = ipsr; if (x >= 16) { u32 i = x - 16, b = 1u << (i & 31); act[i >> 5] &= ~b; if (lvl[i >> 5] & b) pend[i >> 5] |= b; } else sysAct &= ~(1u << x); faultmask = 0; if ((lr & 15) == 13) { swapsp(); control |= 2; } else if ((lr & 15) == 9) control &= ~2u;
  u32 sp = R[13]; R[0] = rd(sp, 4); R[1] = rd(sp + 4, 4); R[2] = rd(sp + 8, 4); R[3] = rd(sp + 12, 4); R[12] = rd(sp + 16, 4); R[14] = rd(sp + 20, 4); R[15] = rd(sp + 24, 4) & ~1u; u32 p = rd(sp + 28, 4); setpsr(p); ipsr = p & 0x1FF; it = (p >> 25 & 3) | (p >> 10 & 63) << 2; R[13] = sp + 32 + (p >> 9 & 1) * 4; irqchk = 1; cyc += 12;
}
static void bx(u32 v) { if (ipsr && (v >> 28) == 15) { leave(v); return; } if (!(v & 1)) { raise_fault(R[15]); return; } R[15] = v & ~1u; cyc += 2; }
static u32 addc(u32 a, u32 b, u32 c, u32 s) { u64 r = (u64)a + b + c; u32 q = (u32)r; if (s) { N = q >> 31; Z = !q; C = r >> 32 & 1; V = ((a ^ q) & (b ^ q)) >> 31; } return q; }
#define NZ(r) (N = (r) >> 31, Z = !(r))
static u32 shc; // transportul din deplasare
static u32 shift(u32 v, u32 t, u32 n) { // t: 0 LSL, 1 LSR, 2 ASR, 3 ROR; n deja decodat (0..255)
  shc = C; if (!n) return v; switch (t) { case 0: if (n < 32) { shc = v >> (32 - n) & 1; return v << n; } shc = n == 32 ? v & 1 : 0; return 0; case 1: if (n < 32) { shc = v >> (n - 1) & 1; return v >> n; } shc = n == 32 ? v >> 31 : 0; return 0; case 2: if (n > 31) { shc = v >> 31; return (i32)v >> 31; } shc = v >> (n - 1) & 1; return (i32)v >> n; default: n &= 31; if (n) v = v >> n | v << (32 - n); shc = v >> 31; return v; }
}
static u32 ishift(u32 v, u32 t, u32 n) { if (t == 3 && !n) { u32 o = C; shc = v & 1; return o << 31 | v >> 1; } if (!n && t) n = 32; return shift(v, t, n); }
static u32 timm(u32 x) { // constanta „modificată” pe 12 biți
  shc = C; u32 b = x & 255; if (!(x >> 10)) switch (x >> 8 & 3) { case 0: return b; case 1: return b | b << 16; case 2: return b << 8 | b << 24; default: return b * 0x01010101u; } u32 v = 0x80 | (x & 127), n = x >> 7; v = v >> n | v << (32 - n); shc = v >> 31; return v;
}
static u32 cond(u32 c) { u32 r; switch (c >> 1) { case 0: r = Z; break; case 1: r = C; break; case 2: r = N; break; case 3: r = V; break; case 4: r = C && !Z; break; case 5: r = N == V; break; case 6: r = !Z && N == V; break; default: return 1; } return r ^ (c & 1); }
// o buclă care nu schimbă nimic așteaptă o întrerupere: timpul sare până la evenimentul următor
static void back(u32 t) { if (t == lastT && !changed) { u32 same = 1; for (u32 i = 0; i < 15; i++) if (snap[i] != R[i]) { same = 0; break; } if (same && !irqchk && nextEv > cyc) { cyc = nextEv; return; } } else { lastT = t; } for (u32 i = 0; i < 15; i++) snap[i] = R[i]; changed = 0; }
static u32 dp(u32 op, u32 rn, u32 a, u32 b, u32 s, u32 *w) { // prelucrări de date pe 32 de biți; *w = 0 dacă nu se scrie rezultatul
  u32 r; switch (op) {
    case 0: r = a & b; goto L; case 1: r = a & ~b; goto L; case 2: r = rn == 15 ? b : a | b; goto L; case 3: r = rn == 15 ? ~b : a | ~b; goto L; case 4: r = a ^ b; goto L;
    case 8: return addc(a, b, 0, s); case 10: return addc(a, b, C, s); case 11: return addc(a, ~b, C, s); case 13: return addc(a, ~b, 1, s); case 14: return addc(~a, b, 1, s); default: raise_fault(R[15]); return 0; }
L: if (s) { NZ(r); C = shc; } return r;
}
static void op32(u32 h, u32 pc) {
  u32 l = *(u16 *)(flash + ((pc + 2) & (FL - 1))), rn = h & 15, rd_ = l >> 8 & 15, rt = l >> 12, rm = l & 15, w = 1, r; if (pc - 0x20000000u < RM) l = *(u16 *)(ram + (pc + 2 - 0x20000000u)), rd_ = l >> 8 & 15, rt = l >> 12, rm = l & 15; R[15] = pc + 4;
  switch (h >> 9 & 15) { // biții 12..9
    case 4: { // LDM/STM, LDRD/STRD, exclusive, TBB
      if (!(h & 0x40)) { u32 ld = h >> 4 & 1, wb = h >> 5 & 1, a = R[rn], n = __builtin_popcount(l), pcv = 0, hp = 0; if (h & 0x100) { a -= 4 * n; if (wb) { if (!(ld && l >> rn & 1)) R[rn] = a; } } u32 b = a; for (u32 i = 0; i < 16; i++) if (l >> i & 1) { if (ld) { u32 v = rd(a, 4); if (i == 15) { pcv = v; hp = 1; } else R[i] = v; } else wr(a, R[i], 4); a += 4; } (void)b; if (!(h & 0x100) && wb && !(ld && l >> rn & 1)) R[rn] = a; cyc += n; if (hp) bx(pcv); return; }
      u32 P = h >> 8 & 1, U = h >> 7 & 1, W = h >> 5 & 1, ld = h >> 4 & 1; if (P || W) { u32 im = (l & 255) * 4, b = rn == 15 ? (pc + 4) & ~3u : R[rn], o = U ? b + im : b - im, a = P ? o : b; if (ld) { u32 x = rd(a, 4), y = rd(a + 4, 4); if (W) R[rn] = o; R[rt] = x; R[rd_] = y; } else { u32 x = R[rt], y = R[rd_]; wr(a, x, 4); wr(a + 4, y, 4); if (W) R[rn] = o; } cyc += 2; return; }
      if (!U) { u32 a = R[rn] + (l & 255) * 4; if (ld) { R[rt] = rd(a, 4); } else { wr(a, R[rt], 4); R[rd_] = 0; } cyc += 1; return; } u32 o = l >> 4 & 15; if (o < 2) { u32 b = rn == 15 ? pc + 4 : R[rn], v = o ? rd(b + 2 * R[rm], 2) : rd(b + R[rm], 1); R[15] = pc + 4 + 2 * v; cyc += 3; return; } u32 n = o & 3 ? 2 : 1; if (ld) R[rt] = rd(R[rn], n); else { wr(R[rn], R[rt], n); R[rm] = 0; } return; }
    case 5: { // prelucrări cu registru deplasat
      u32 op = h >> 5 & 15, s = h >> 4 & 1, n = (l >> 12 & 7) << 2 | (l >> 6 & 3), b = ishift(R[rm], l >> 4 & 3, n), a = R[rn]; r = dp(op, rn, a, b, s, &w); if (rd_ == 15) return; R[rd_] = r; return; }
    case 8: case 10: case 9: case 11: { // imediate și ramificații
      if (l & 0x8000) {
        if (l & 0x1000) { u32 S = h >> 10 & 1, j1 = l >> 13 & 1, j2 = l >> 11 & 1, i1 = !(j1 ^ S), i2 = !(j2 ^ S); i32 o = (i32)(S << 31 | i1 << 30 | i2 << 29 | (h & 0x3FF) << 19 | (l & 0x7FF) << 8) >> 7; if (l & 0x4000) { R[14] = (pc + 4) | 1; } R[15] = pc + 4 + o; cyc += 2; if (!(l & 0x4000) && o < 0) back(R[15]); return; }
        if ((h >> 7 & 7) != 7) { u32 S = h >> 10 & 1; i32 o = (i32)(S << 31 | (l >> 11 & 1) << 30 | (l >> 13 & 1) << 29 | (h & 63) << 23 | (l & 0x7FF) << 12) >> 11; if (cond(h >> 6 & 15)) { R[15] = pc + 4 + o; cyc += 2; if (o < 0) back(R[15]); } return; }
        if ((h & 0xFFF0) == 0xF3B0 || (h & 0xFFF0) == 0xF3A0) return; // bariere, NOP
        u32 sy = l & 255; if ((h & 0xFFE0) == 0xF3E0) { switch (sy) { case 8: r = control & 2 && !ipsr ? other : R[13]; break; case 9: r = control & 2 && !ipsr ? R[13] : other; break; case 16: r = primask; break; case 17: case 18: r = basepri; break; case 19: r = faultmask; break; case 20: r = control; break; default: r = sy < 4 ? (sy & 4 ? 0 : xpsr() & 0xF8000000) | (sy & 1 ? ipsr : 0) : sy == 5 ? ipsr : 0; } R[rd_] = r; return; }
        if ((h & 0xFFE0) == 0xF380) { u32 v = R[rn]; irqchk = 1; switch (sy) { case 8: if (control & 2 && !ipsr) other = v & ~3u; else R[13] = v & ~3u; break; case 9: if (control & 2 && !ipsr) R[13] = v & ~3u; else other = v & ~3u; break; case 16: primask = v & 1; break; case 17: basepri = v & 0xF0; break; case 18: if (v && (!basepri || v < basepri)) basepri = v & 0xF0; break; case 19: faultmask = v & 1; break; case 20: if (!ipsr && ((control ^ v) & 2)) swapsp(); control = v & 3; break; default: if (sy < 4) setpsr(v); } return; }
        raise_fault(pc); return; }
      u32 im = (h >> 10 & 1) << 11 | (l >> 12 & 7) << 8 | (l & 255);
      if (!(h & 0x200)) { u32 op = h >> 5 & 15, b = timm(im); r = dp(op, rn, R[rn], b, h >> 4 & 1, &w); if (rd_ == 15) return; R[rd_] = r; return; }
      u32 b = rn == 15 ? (pc + 4) & ~3u : R[rn]; switch (h >> 4 & 31) { case 0: R[rd_] = b + im; return; case 10: R[rd_] = b - im; return; case 4: R[rd_] = im | rn << 12; return; case 12: R[rd_] = (R[rd_] & 0xFFFF) | (im | rn << 12) << 16; return;
        case 16: case 18: case 24: case 26: { u32 n = (l >> 12 & 7) << 2 | (l >> 6 & 3), sb = l & 31, uns = h >> 7 & 1, v = R[rn]; if ((h & 0x20) && !n) { if (uns) { u32 lo = v & 0xFFFF, hi = v >> 16, m = (1u << sb) - 1; if ((i32)(short)lo < 0) { lo = 0; Q = 1; } else if (lo > m) { lo = m; Q = 1; } if ((i32)(short)hi < 0) { hi = 0; Q = 1; } else if (hi > m) { hi = m; Q = 1; } R[rd_] = lo | hi << 16; } else { i32 lo = (short)v, hi = (short)(v >> 16), m = (1 << sb) - 1; if (lo > m) { lo = m; Q = 1; } if (lo < ~m) { lo = ~m; Q = 1; } if (hi > m) { hi = m; Q = 1; } if (hi < ~m) { hi = ~m; Q = 1; } R[rd_] = (lo & 0xFFFF) | (u32)hi << 16; } return; }
          i32 x = h & 0x20 ? (i32)v >> n : (i32)(v << n); if (uns) { u32 m = sb == 32 ? 0xFFFFFFFFu : (1u << sb) - 1; if (x < 0) { x = 0; Q = 1; } else if ((u32)x > m) { x = m; Q = 1; } } else { i32 m = (i32)((1u << sb) - 1); if (x > m) { x = m; Q = 1; } else if (x < ~m) { x = ~m; Q = 1; } } R[rd_] = x; return; }
        case 20: { u32 lb = (l >> 12 & 7) << 2 | (l >> 6 & 3), k = l & 31; R[rd_] = (i32)(R[rn] << (31 - lb - k)) >> (31 - k); return; } case 28: { u32 lb = (l >> 12 & 7) << 2 | (l >> 6 & 3), k = l & 31; R[rd_] = R[rn] << (31 - lb - k) >> (31 - k); return; }
        case 22: { u32 lb = (l >> 12 & 7) << 2 | (l >> 6 & 3), mb = l & 31; if (mb < lb) return; u32 m = (0xFFFFFFFFu >> (31 - mb + lb)) << lb; R[rd_] = (R[rd_] & ~m) | (rn == 15 ? 0 : R[rn] << lb & m); return; } }
      raise_fault(pc); return; }
    case 12: { // încărcări și memorări
      u32 sz = h >> 5 & 3, ld = h >> 4 & 1, sg = h >> 8 & 1, n = 1u << sz, a, o = 0, wb = 0; if (sz == 3) { raise_fault(pc); return; }
      if (rn == 15) { u32 b = (pc + 4) & ~3u; a = h & 0x80 ? b + (l & 0xFFF) : b - (l & 0xFFF); } else if (h & 0x80) a = R[rn] + (l & 0xFFF); else if (l & 0x800) { u32 im = l & 255, P = l >> 10 & 1, U = l >> 9 & 1; o = U ? R[rn] + im : R[rn] - im; a = P ? o : R[rn]; wb = l >> 8 & 1; } else a = R[rn] + (R[rm] << (l >> 4 & 3));
      cyc += 1; if (ld) { if (rt == 15 && sz < 2) return; u32 v = rd(a, n); if (sg) v = sz ? (u32)(i32)(short)v : (u32)(i32)(signed char)v; if (wb) R[rn] = o; if (rt == 15) { bx(v); return; } R[rt] = v; } else { wr(a, R[rt], n); if (wb) R[rn] = o; } return; }
    case 13: { // deplasări, extensii, înmulțiri
      if (h & 0x100) { u32 a = R[rn], b = R[rm], o = h >> 4 & 7, x = l >> 4 & 15; cyc += 1;
        if (h & 0x80) { u64 q; switch (o) { case 0: q = (u64)((i64)(i32)a * (i32)b); break; case 2: q = (u64)a * b; break; case 1: R[rd_] = b ? (a == 0x80000000u && b == 0xFFFFFFFFu ? a : (u32)((i32)a / (i32)b)) : 0; cyc += 5; return; case 3: R[rd_] = b ? a / b : 0; cyc += 5; return; case 4: q = ((u64)R[rd_] << 32 | R[rt]) + (u64)((i64)(i32)a * (i32)b); break; case 6: if (x == 6) q = (u64)a * b + R[rt] + R[rd_]; else q = ((u64)R[rd_] << 32 | R[rt]) + (u64)a * b; break; default: raise_fault(pc); return; } R[rt] = (u32)q; R[rd_] = (u32)(q >> 32); cyc += 2; return; }
        if (o == 0) { r = a * b; if (x == 1) r = R[rt] - r; else if (rt != 15) r += R[rt]; R[rd_] = r; return; } raise_fault(pc); return; }
      if (!(l & 0x80)) { r = shift(R[rn], h >> 5 & 3, R[rm] & 255); if (h & 16) { NZ(r); C = shc; } R[rd_] = r; return; }
      if (h & 0x80) { u32 o = h >> 4 & 3, x = l >> 4 & 3, v = R[rm]; if (o == 1) { switch (x) { case 0: v = __builtin_bswap32(v); break; case 1: v = (v & 0x00FF00FF) << 8 | (v >> 8 & 0x00FF00FF); break; case 2: { u32 q = 0; for (u32 i = 0; i < 32; i++) q |= (v >> i & 1) << (31 - i); v = q; break; } default: v = (u32)(i32)(short)((v & 255) << 8 | (v >> 8 & 255)); } R[rd_] = v; return; } if (o == 3) { R[rd_] = v ? __builtin_clz(v) : 32; return; } raise_fault(pc); return; }
      u32 v = R[rm], k = (l >> 4 & 3) * 8; if (k) v = v >> k | v << (32 - k); switch (h >> 4 & 7) { case 0: v = (u32)(i32)(short)v; break; case 1: v &= 0xFFFF; break; case 4: v = (u32)(i32)(signed char)v; break; case 5: v &= 255; break; default: raise_fault(pc); return; } R[rd_] = rn == 15 ? v : R[rn] + v; return; }
  }
  raise_fault(pc);
}
static void op16(u32 h, u32 pc) {
  u32 s = !it, a, b, r, d = h & 7, n = h >> 3 & 7; R[15] = pc + 2;
  switch (h >> 11) {
    case 0: case 1: case 2: r = ishift(R[n], h >> 11, h >> 6 & 31); R[d] = r; if (s) { NZ(r); if (h >> 6) C = shc; } return;
    case 3: b = h & 0x400 ? h >> 6 & 7 : R[h >> 6 & 7]; R[d] = h & 0x200 ? addc(R[n], ~b, 1, s) : addc(R[n], b, 0, s); return;
    case 4: d = h >> 8 & 7; r = R[d] = h & 255; if (s) NZ(r); return; case 5: addc(R[h >> 8 & 7], ~(h & 255), 1, 1); return; case 6: d = h >> 8 & 7; R[d] = addc(R[d], h & 255, 0, s); return; case 7: d = h >> 8 & 7; R[d] = addc(R[d], ~(h & 255), 1, s); return;
    case 8: if (h & 0x400) { d |= h >> 4 & 8; u32 m = h >> 3 & 15; b = m == 15 ? pc + 4 : R[m]; switch (h >> 8 & 3) { case 0: a = d == 15 ? pc + 4 : R[d]; a += b; if (d == 15) { R[15] = a & ~1u; cyc += 2; } else R[d] = a; return; case 1: addc(R[d], ~b, 1, 1); return; case 2: if (d == 15) { R[15] = b & ~1u; cyc += 2; } else R[d] = b; return; default: if (h & 128) R[14] = (pc + 2) | 1; bx(b); return; } }
      a = R[d]; b = R[n]; switch (h >> 6 & 15) { case 0: r = a & b; break; case 1: r = a ^ b; break; case 2: r = shift(a, 0, b & 255); goto S; case 3: r = shift(a, 1, b & 255); goto S; case 4: r = shift(a, 2, b & 255); goto S; case 5: R[d] = addc(a, b, C, s); return; case 6: R[d] = addc(a, ~b, C, s); return; case 7: r = shift(a, 3, b & 255); goto S; case 8: r = a & b; NZ(r); return; case 9: R[d] = addc(~b, 0, 1, s); return; case 10: addc(a, ~b, 1, 1); return; case 11: addc(a, b, 0, 1); return; case 12: r = a | b; break; case 13: r = a * b; break; case 14: r = a & ~b; break; default: r = ~b; } R[d] = r; if (s) NZ(r); return;
      S: R[d] = r; if (s) { NZ(r); C = shc; } return;
    case 9: R[h >> 8 & 7] = rd(((pc + 4) & ~3u) + (h & 255) * 4, 4); cyc += 1; return;
    case 10: case 11: a = R[n] + R[h >> 6 & 7]; cyc += 1; switch (h >> 9 & 7) { case 0: wr(a, R[d], 4); return; case 1: wr(a, R[d], 2); return; case 2: wr(a, R[d], 1); return; case 3: R[d] = (u32)(i32)(signed char)rd(a, 1); return; case 4: R[d] = rd(a, 4); return; case 5: R[d] = rd(a, 2); return; case 6: R[d] = rd(a, 1); return; default: R[d] = (u32)(i32)(short)rd(a, 2); return; }
    case 12: wr(R[n] + (h >> 6 & 31) * 4, R[d], 4); cyc += 1; return; case 13: R[d] = rd(R[n] + (h >> 6 & 31) * 4, 4); cyc += 1; return; case 14: wr(R[n] + (h >> 6 & 31), R[d], 1); cyc += 1; return; case 15: R[d] = rd(R[n] + (h >> 6 & 31), 1); cyc += 1; return; case 16: wr(R[n] + (h >> 6 & 31) * 2, R[d], 2); cyc += 1; return; case 17: R[d] = rd(R[n] + (h >> 6 & 31) * 2, 2); cyc += 1; return;
    case 18: wr(R[13] + (h & 255) * 4, R[h >> 8 & 7], 4); cyc += 1; return; case 19: R[h >> 8 & 7] = rd(R[13] + (h & 255) * 4, 4); cyc += 1; return; case 20: R[h >> 8 & 7] = ((pc + 4) & ~3u) + (h & 255) * 4; return; case 21: R[h >> 8 & 7] = R[13] + (h & 255) * 4; return;
    case 22: case 23: switch (h >> 8 & 15) {
      case 0: if (h & 128) R[13] -= (h & 127) * 4; else R[13] += (h & 127) * 4; return; case 1: case 3: case 9: case 11: if (!R[d] == !(h & 0x800)) { R[15] = pc + 4 + ((h >> 9 & 1) << 6 | (h >> 3 & 31) << 1); cyc += 2; } return;
      case 2: switch (h >> 6 & 3) { case 0: R[d] = (u32)(i32)(short)R[n]; return; case 1: R[d] = (u32)(i32)(signed char)R[n]; return; case 2: R[d] = R[n] & 0xFFFF; return; default: R[d] = R[n] & 255; return; }
      case 4: case 5: { u32 l = (h & 255) | (h & 256) << 6, k = __builtin_popcount(l); a = R[13] - 4 * k; b = a; for (u32 i = 0; i < 15; i++) if (l >> i & 1) { wr(b, R[i], 4); b += 4; } R[13] = a; cyc += k; return; }
      case 6: if ((h & 0xFFE0) == 0xB660) { if (h & 2) primask = h >> 4 & 1; if (h & 1) faultmask = h >> 4 & 1; irqchk = 1; return; } break;
      case 10: { u32 v = R[n]; switch (h >> 6 & 3) { case 0: R[d] = __builtin_bswap32(v); return; case 1: R[d] = (v & 0x00FF00FF) << 8 | (v >> 8 & 0x00FF00FF); return; case 3: R[d] = (u32)(i32)(short)((v & 255) << 8 | (v >> 8 & 255)); return; } break; }
      case 12: case 13: { u32 l = h & 255, pcv = 0; a = R[13]; for (u32 i = 0; i < 8; i++) if (l >> i & 1) { R[i] = rd(a, 4); a += 4; cyc += 1; } if (h & 256) { pcv = rd(a, 4); a += 4; } R[13] = a; if (h & 256) { cyc += 1; bx(pcv); } return; }
      case 14: stop = 3; R[15] = pc; return; case 15: if (h & 15) { it = h & 255; return; } if ((h >> 4 & 15) == 3 || (h >> 4 & 15) == 2) { sleeping = 1; } return; } raise_fault(pc); return;
    case 24: a = R[h >> 8 & 7]; for (u32 i = 0; i < 8; i++) if (h >> i & 1) { wr(a, R[i], 4); a += 4; cyc += 1; } R[h >> 8 & 7] = a; return; case 25: { u32 q = h >> 8 & 7; a = R[q]; for (u32 i = 0; i < 8; i++) if (h >> i & 1) { R[i] = rd(a, 4); a += 4; cyc += 1; } if (!(h >> q & 1)) R[q] = a; return; }
    case 26: case 27: { u32 c = h >> 8 & 15; if (c == 15) { sysPend |= 1 << 11; irqchk = 1; return; } if (c == 14) { raise_fault(pc); return; } if (cond(c)) { i32 o = (i32)(signed char)(h & 255) * 2; R[15] = pc + 4 + o; cyc += 2; if (o < 0) back(R[15]); } return; }
    case 28: { i32 o = (i32)(h << 21) >> 20; R[15] = pc + 4 + o; cyc += 2; if (o < 0) back(R[15]); return; }
  }
  raise_fault(pc);
}
EX void reset(void) { u8 *z; for (u32 i = 0; i < 16; i++) R[i] = 0; N = Z = C = V = Q = it = primask = basepri = faultmask = control = ipsr = other = 0; for (u32 i = 0; i < 3; i++) en[i] = pend[i] = act[i] = 0; for (u32 i = 0; i < 80; i++) pri[i] = 0; for (u32 i = 0; i < 12; i++) shp[i] = 0; vtor = 0; sysPend = sysAct = scr = 0; stcsr = strvr = 0; stop = sleeping = fault = 0; (void)z; R[13] = r32(flash); R[14] = 0xFFFFFFFFu; R[15] = r32(flash + 4) & ~1u; irqchk = 1; lastT = 0; }
EX u32 run(double lim) {
  limit = lim; stop = 0; sched();
  while (!stop) {
    if (cyc >= nextEv) { if ((stcsr & 1) && cyc >= stnext) { double p = per(); while (stnext <= cyc) stnext += p; stcsr |= 0x10000; if (stcsr & 2) { sysPend |= 1 << 15; irqchk = 1; } } if (cyc >= limit) break; sched(); }
    if (irqchk) { irqchk = 0; u32 p, x = best(&p); if (x) { sleeping = 0; if (p < curpri()) { enter(x); irqchk = 1; lastT = 0; } } }
    if (sleeping) { cyc = nextEv > cyc ? nextEv : cyc; continue; }
    u32 pc = R[15], h; if (usebp) { u32 i = (pc & (FL - 1)) >> 1; if (bps[i >> 3] >> (i & 7) & 1 && !skipbp) { stop = 4; break; } skipbp = 0; }
    if (pc - 0x08000000u < FL) h = *(u16 *)(flash + (pc - 0x08000000u)); else if (pc < FL) h = *(u16 *)(flash + pc); else if (pc - 0x20000000u < RM) h = *(u16 *)(ram + (pc - 0x20000000u)); else { raise_fault(pc); break; }
    cyc += 1; if (it) { u32 c = it >> 4, w = h >= 0xE800, go = cond(c); u32 ni = it & 7 ? (it & 0xE0) | (it << 1 & 0x1F) : 0; if (go) { if (w) { op32(h, pc); } else { op16(h, pc); } } else R[15] = pc + (w ? 4 : 2); if (it) it = ni; }
    else if (h >= 0xE800) op32(h, pc); else op16(h, pc);
  }
  return stop;
}
EX u32 mr(u32 a, u32 n) { u32 c = changed, v = rd(a, n); changed = c; return v; }
