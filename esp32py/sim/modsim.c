// Puntea dintre MicroPython pe ESP32 emulat și circuitul din simulator: același protocol pe linii ca la programele Arduino.
#pragma GCC diagnostic ignored "-Wmisleading-indentation"
#include <string.h>
#include <stdlib.h>
#include <stdio.h>
#include "py/runtime.h"
#include "py/mphal.h"
#include "py/mpprint.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "freertos/semphr.h"
#include "soc/uart_reg.h"
#include "soc/dport_reg.h"
#include "soc/interrupts.h"
#include "esp_intr_alloc.h"
#include "esp_timer.h"
#ifndef traceISR_EXIT_TO_SCHEDULER
#define traceISR_EXIT_TO_SCHEDULER()
#endif
#define U 2
#define PINS 40
#define FIFO UART_FIFO_AHB_REG(U)
MP_REGISTER_ROOT_POINTER(mp_obj_t sim_irq[40]);
MP_REGISTER_ROOT_POINTER(mp_obj_t sim_pin[40]);
static int64_t zero; static SemaphoreHandle_t mx; static TaskHandle_t pumper; static volatile bool go, on; static volatile uint32_t ackd, got; static uint32_t sent, seq;
static char answer[8300]; static volatile size_t alen; static volatile uint32_t waitMs; static volatile uint8_t in[PINS]; static volatile uint16_t raw[PINS]; static int8_t last[PINS]; static uint8_t trig[PINS]; static bool dirty; static volatile uint32_t lastOut;
static volatile uint32_t bps[64]; static volatile int nbp, step;
static void tx(const char *p, size_t n) { while (n) { uint32_t used = REG_GET_FIELD(UART_STATUS_REG(U), UART_TXFIFO_CNT); if (used >= 120) continue; for (size_t k = 120 - used; k && n; k--, n--) WRITE_PERI_REG(FIFO, *p++); } }
static void line(const char *p, size_t n) { if (!on) return; xSemaphoreTakeRecursive(mx, portMAX_DELAY); tx(p, n); tx("\n", 1); sent++; xSemaphoreGiveRecursive(mx); }
static uint32_t now_us(void) { return (uint32_t)(esp_timer_get_time() - zero); }
// fronturile ajung la programul Python în ordine și cu momentul lor: în funcția de întrerupere, ticks_us() și ticks_ms() dau
// timpul la care s-a schimbat pinul, nu timpul la care mesajul a trecut prin punte
static struct { uint32_t t; uint8_t p; } edge[512]; static volatile uint32_t eh, et; static volatile bool sched, inh; static int64_t shift; static TaskHandle_t inTask;
static mp_obj_t deliver(mp_obj_t u) { sched = false; if (inh) return mp_const_none; inh = true; inTask = xTaskGetCurrentTaskHandle(); while (et != eh) { int p = edge[et & 511].p; int64_t z = esp_timer_get_time(), a = zero + edge[et & 511].t; et = et + 1; mp_obj_t h = MP_STATE_PORT(sim_irq)[p]; if (h == MP_OBJ_NULL || h == mp_const_none) continue; shift = z > a ? z - a : 0; mp_call_function_1_protected(h, MP_STATE_PORT(sim_pin)[p]); shift = 0; } inh = false; return mp_const_none; }
static MP_DEFINE_CONST_FUN_OBJ_1(deliver_obj, deliver);
static void wakeEdges(void) { if (et != eh && !sched && !inh) { sched = true; if (!mp_sched_schedule(MP_OBJ_FROM_PTR(&deliver_obj), mp_const_none)) sched = false; else mp_hal_wake_main_task(); } }
uint32_t __real_mp_hal_ticks_us(void); uint32_t __real_mp_hal_ticks_ms(void);
uint32_t __wrap_mp_hal_ticks_us(void) { return shift && xTaskGetCurrentTaskHandle() == inTask ? esp_timer_get_time() - shift : esp_timer_get_time(); }
uint32_t __wrap_mp_hal_ticks_ms(void) { return (shift && xTaskGetCurrentTaskHandle() == inTask ? esp_timer_get_time() - shift : esp_timer_get_time()) / 1000; }
static void fire(int p, int v, uint32_t t) { int was = last[p]; last[p] = v; if (was < 0 || was == v || !(trig[p] & (v ? 1 : 2))) return; if (eh - et < 512) { edge[eh & 511].t = t; edge[eh & 511].p = p; eh = eh + 1; } wakeEdges(); }
static void rx(char *s, size_t n) {
  char k = s[0], *a = s + 2;
  if (k == 'I') { int p = strtol(a, &a, 10), v = strtol(a, &a, 10); uint32_t t = *a ? strtoul(a, 0, 10) : now_us(); if (p < PINS) { in[p] = v; fire(p, v, t); } }
  else if (k == 'V') { int p = strtol(a, &a, 10); if (p < PINS) raw[p] = strtol(a, 0, 10); }
  else if (k == 'K') ackd = strtoul(a, 0, 10);
  else if (k == 'G' && !go) { zero = esp_timer_get_time(); go = true; }
  else if (k == 'B') { step = strtol(a, &a, 10); int c = 0; while (*a && c < 64) { if (*a == ',' || *a == '\t') a++; if (*a >= '0' && *a <= '9') bps[c++] = strtoul(a, &a, 10); else break; } nbp = c; }
  else if (k == 'R') { uint32_t q = strtoul(a, &a, 10), w = strtoul(a, &a, 10); if (q == seq) { if (*a) a++; size_t m = 0; for (; *a && m < sizeof answer - 1; a++) { if (*a == '\\') { a++; answer[m++] = *a == 'n' ? '\n' : *a == 't' ? '\t' : *a == 'r' ? '\r' : *a == '0' ? 0 : *a; } else answer[m++] = *a; } alen = m; waitMs = w; got = q; mp_hal_wake_main_task(); } }
}
static char ring[8192]; static volatile uint32_t head, tail;
static void IRAM_ATTR drain(void *u) { BaseType_t w = pdFALSE; bool some = false; WRITE_PERI_REG(UART_INT_CLR_REG(U), 0xFFFFFFFF); while (REG_GET_FIELD(UART_STATUS_REG(U), UART_RXFIFO_CNT)) { char c = READ_PERI_REG(FIFO) & 255; if (c) { ring[head & 8191] = c; head = head + 1; some = true; } } if (some && pumper) vTaskNotifyGiveFromISR(pumper, &w); if (w) portYIELD_FROM_ISR(); }
static void pump(void *x) {
  static char b[9000]; size_t n = 0; uint32_t beat = 0;
  for (;;) {
    while (tail != head) { char c = ring[tail & 8191]; tail = tail + 1; if (c == '\n') { b[n] = 0; if (n > 1 || b[0] == 'G') rx(b, n); n = 0; } else if (n < sizeof b - 1) b[n++] = c; }
    wakeEdges(); uint32_t t = esp_timer_get_time() / 1000; if (go && t - beat > 20 && now_us() - lastOut > 5000) { beat = t; char m[24]; int k = snprintf(m, sizeof m, "T\t%lu", (unsigned long)now_us()); line(m, k); sent--; } ulTaskNotifyTake(pdTRUE, 1);
  }
}
static mp_obj_t sim_start(void) {
  if (pumper) return mp_const_none; for (int i = 0; i < PINS; i++) { last[i] = -1; MP_STATE_PORT(sim_irq)[i] = mp_const_none; MP_STATE_PORT(sim_pin)[i] = mp_const_none; }
  DPORT_SET_PERI_REG_MASK(DPORT_PERIP_CLK_EN_REG, DPORT_UART2_CLK_EN); DPORT_CLEAR_PERI_REG_MASK(DPORT_PERIP_RST_EN_REG, DPORT_UART2_RST); WRITE_PERI_REG(UART_CLKDIV_REG(U), 8);
  mx = xSemaphoreCreateRecursiveMutex(); on = true; xTaskCreatePinnedToCore(pump, "punte", 6144, 0, 5, &pumper, 0);
  WRITE_PERI_REG(UART_CONF1_REG(U), 1); WRITE_PERI_REG(UART_INT_CLR_REG(U), 0xFFFFFFFF); esp_intr_alloc(ETS_UART2_INTR_SOURCE, 0, drain, 0, 0); WRITE_PERI_REG(UART_INT_ENA_REG(U), UART_RXFIFO_FULL_INT_ENA);
  for (int k = 0; !go && k < 20000; k++) { if (k % 25 == 0) { char m[24]; int n = snprintf(m, sizeof m, "H\t%d", k / 25); line(m, n); } vTaskDelay(1); } return mp_const_none;
}
static MP_DEFINE_CONST_FUN_OBJ_0(start_obj, sim_start);
static void flow(void) { for (int k = 0; sent - ackd > 400 && k < 2000; k++) mp_hal_delay_ms(1); }
static mp_obj_t sim_send(mp_obj_t s) { mp_buffer_info_t b; mp_get_buffer_raise(s, &b, MP_BUFFER_READ); line(b.buf, b.len); dirty = true; flow(); return mp_const_none; }
static MP_DEFINE_CONST_FUN_OBJ_1(send_obj, sim_send);
static void wait_reply(uint32_t n) { for (;;) { if (got == n) break; MP_THREAD_GIL_EXIT(); ulTaskNotifyTake(pdFALSE, 1); MP_THREAD_GIL_ENTER(); mp_handle_pending(true); } }
static mp_obj_t sim_ask(mp_obj_t s) {
  mp_buffer_info_t b; mp_get_buffer_raise(s, &b, MP_BUFFER_READ); uint32_t n = ++seq; char m[20]; int k = snprintf(m, sizeof m, "Q\t%lu", (unsigned long)n);
  xSemaphoreTakeRecursive(mx, portMAX_DELAY); tx(m, k); tx(b.buf, b.len); tx("\n", 1); sent++; xSemaphoreGiveRecursive(mx); wait_reply(n); dirty = false; mp_obj_t r = mp_obj_new_bytes((const byte *)answer, alen); if (waitMs) mp_hal_delay_ms(waitMs); return r;
}
static MP_DEFINE_CONST_FUN_OBJ_1(ask_obj, sim_ask);
static void settle(void) { if (!dirty) return; dirty = false; uint32_t n = ++seq; char m[24]; int k = snprintf(m, sizeof m, "Q\t%lu\t0\t", (unsigned long)n); line(m, k); wait_reply(n); }
// mesajele despre pini poartă momentul de pe placă
static mp_obj_t sim_out(mp_obj_t k, mp_obj_t p, mp_obj_t v) { char m[40]; int n = snprintf(m, sizeof m, "%c\t%d\t%d\t%lu", (char)mp_obj_get_int(k), (int)mp_obj_get_int(p), (int)mp_obj_get_int(v), (unsigned long)(lastOut = now_us())); line(m, n); dirty = true; flow(); return mp_const_none; }
static MP_DEFINE_CONST_FUN_OBJ_3(out_obj, sim_out);
static mp_obj_t sim_pwm(mp_obj_t p, mp_obj_t d, mp_obj_t f) { char m[60]; int u = mp_obj_get_int(d); int n = snprintf(m, sizeof m, "P\t%d\t%d.%05d\t%d\t%lu", (int)mp_obj_get_int(p), u / 65535, (int)((int64_t)(u % 65535) * 100000 / 65535), (int)mp_obj_get_int(f), (unsigned long)now_us()); line(m, n); dirty = true; flow(); return mp_const_none; }
static MP_DEFINE_CONST_FUN_OBJ_3(pwm_obj, sim_pwm);
static mp_obj_t sim_in(mp_obj_t p) { settle(); int i = mp_obj_get_int(p); return MP_OBJ_NEW_SMALL_INT(i >= 0 && i < PINS ? in[i] : 0); }
static MP_DEFINE_CONST_FUN_OBJ_1(in_obj, sim_in);
static mp_obj_t sim_raw(mp_obj_t p) { settle(); int i = mp_obj_get_int(p); return MP_OBJ_NEW_SMALL_INT(i >= 0 && i < PINS ? raw[i] : 0); }
static MP_DEFINE_CONST_FUN_OBJ_1(raw_obj, sim_raw);
static mp_obj_t sim_irq(size_t n, const mp_obj_t *a) { int i = mp_obj_get_int(a[0]); if (i < 0 || i >= PINS) return mp_const_none; settle(); MP_STATE_PORT(sim_irq)[i] = a[1]; MP_STATE_PORT(sim_pin)[i] = a[2]; last[i] = in[i]; trig[i] = a[1] == mp_const_none ? 0 : mp_obj_get_int(a[3]); return mp_const_none; }
static MP_DEFINE_CONST_FUN_OBJ_VAR_BETWEEN(irq_obj, 4, 4, sim_irq);
static mp_obj_t sim_us(void) { return mp_obj_new_int_from_uint(now_us()); }
static MP_DEFINE_CONST_FUN_OBJ_0(us_obj, sim_us);
// procesorul emulat e mai lent decât cel real: un impuls așteptat imediat după o ieșire se numără de la momentul ei
static mp_obj_t sim_us0(void) { uint32_t n = now_us(); return mp_obj_new_int_from_uint(n - lastOut < 4000 ? lastOut + 20 : n); }
static MP_DEFINE_CONST_FUN_OBJ_0(us0_obj, sim_us0);
static mp_obj_t sim_brk(mp_obj_t o) { uint32_t n = mp_obj_get_int(o); if (step) return mp_const_true; for (int i = 0; i < nbp; i++) if (bps[i] == n) return mp_const_true; return mp_const_false; }
static MP_DEFINE_CONST_FUN_OBJ_1(brk_obj, sim_brk);
static mp_obj_t sim_sp(void) { volatile int x; return mp_obj_new_int_from_uint((uint32_t)&x); }
static MP_DEFINE_CONST_FUN_OBJ_0(sp_obj, sim_sp);
static const mp_rom_map_elem_t T[] = { { MP_ROM_QSTR(MP_QSTR___name__), MP_ROM_QSTR(MP_QSTR__sim) }, { MP_ROM_QSTR(MP_QSTR_start), MP_ROM_PTR(&start_obj) }, { MP_ROM_QSTR(MP_QSTR_send), MP_ROM_PTR(&send_obj) }, { MP_ROM_QSTR(MP_QSTR_ask), MP_ROM_PTR(&ask_obj) }, { MP_ROM_QSTR(MP_QSTR_out), MP_ROM_PTR(&out_obj) }, { MP_ROM_QSTR(MP_QSTR_pwm), MP_ROM_PTR(&pwm_obj) }, { MP_ROM_QSTR(MP_QSTR_inp), MP_ROM_PTR(&in_obj) }, { MP_ROM_QSTR(MP_QSTR_raw), MP_ROM_PTR(&raw_obj) }, { MP_ROM_QSTR(MP_QSTR_irq), MP_ROM_PTR(&irq_obj) }, { MP_ROM_QSTR(MP_QSTR_us), MP_ROM_PTR(&us_obj) }, { MP_ROM_QSTR(MP_QSTR_us0), MP_ROM_PTR(&us0_obj) }, { MP_ROM_QSTR(MP_QSTR_brk), MP_ROM_PTR(&brk_obj) }, { MP_ROM_QSTR(MP_QSTR_sp), MP_ROM_PTR(&sp_obj) } };
static MP_DEFINE_CONST_DICT(G, T);
const mp_obj_module_t sim_module = { .base = { &mp_type_module }, .globals = (mp_obj_dict_t *)&G };
MP_REGISTER_MODULE(MP_QSTR__sim, sim_module);
extern void *__wrap_memp_malloc(int); extern void __wrap_memp_free(int, void *); void *const sim_keep[] __attribute__((used)) = { (void *)__wrap_memp_malloc, (void *)__wrap_memp_free };
