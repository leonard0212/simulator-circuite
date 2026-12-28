#include "sim_bridge.h"
#include "soc/uart_reg.h"
#include "soc/uart_struct.h"
#include "sdkconfig.h"
#if CONFIG_IDF_TARGET_ESP32
#include "soc/dport_reg.h"
#define SIM_FIFO(n) UART_FIFO_AHB_REG(n)
#else
#include "esp_private/periph_ctrl.h"
#define SIM_FIFO(n) UART_FIFO_REG(n)
#endif
#include "esp_sleep.h"
#include "esp_system.h"
#include "esp_attr.h"
#include "esp_ipc.h"
#include "esp_cpu.h"
#include "esp_timer.h"
#include "esp_intr_alloc.h"
#include "soc/interrupts.h"
#include "freertos/semphr.h"
namespace {
  
#if CONFIG_IDF_TARGET_ESP32
  const int U = 2, PINS = 40;
#else
  const int U = 1, PINS = 49; // emulatorul ESP32-S3 are numai două porturi seriale legate
#endif
  // puntea folosește al treilea port serial al emulatorului
  int64_t zero = 0; // ceasul programului pornește de la zero când începe setup()
  SemaphoreHandle_t mx, qx; TaskHandle_t pumper; volatile bool go = false; bool on = false;
  volatile uint32_t ackd = 0, got = 0; uint32_t sent = 0, seq = 0; String answer; volatile uint32_t waitMs = 0;
  volatile uint8_t in[PINS]; volatile uint16_t raw[PINS]; int8_t out[PINS]; uint8_t mode[PINS]; bool dirty = false; int bits = 12, pwmBits[PINS];
  struct Irq { void (*f)(void *); void *a; int m; bool any; } irq[PINS]; int last[PINS];
  void tx(const char *p, size_t n) { while (n) { uint32_t used = REG_GET_FIELD(UART_STATUS_REG(U), UART_TXFIFO_CNT); if (used >= 120) continue; for (size_t k = 120 - used; k && n; k--, n--) WRITE_PERI_REG(SIM_FIFO(U), *p++); } }
  void line(const char *p, size_t n) { if (!on) return; xSemaphoreTakeRecursive(mx, portMAX_DELAY); tx(p, n); tx("\n", 1); sent++; xSemaphoreGiveRecursive(mx); }
  void flow() { if (xTaskGetCurrentTaskHandle() != pumper) for (int k = 0; sent - ackd > 400 && k < 400; k++) vTaskDelay(1); } // nu lăsa programul să o ia înaintea circuitului
  void fire(int p, int v) { int was = last[p]; last[p] = v; Irq &q = irq[p]; if (!q.f || was < 0 || was == v) return; if (q.m == CHANGE || (q.m == RISING && v) || (q.m == FALLING && !v)) q.f(q.a); }
  void rx(char *s) {
    char k = s[0]; char *a = s + 2; if (k == 'I') { int p = strtol(a, &a, 10), v = strtol(a, 0, 10); if (p < PINS) { in[p] = v; fire(p, v); } }
    else if (k == 'V') { int p = strtol(a, &a, 10); if (p < PINS) raw[p] = strtol(a, 0, 10); }
    else if (k == 'K') ackd = strtoul(a, 0, 10);
    else if (k == 'G') { zero = esp_timer_get_time(); go = true; }
    else if (k == 'R') { uint32_t n = strtoul(a, &a, 10), w = strtoul(a, &a, 10); if (n == seq) { if (*a) a++; String t; for (; *a; a++) { if (*a == '\\') { a++; t += *a == 'n' ? '\n' : *a == 't' ? '\t' : *a == 'r' ? '\r' : *a == '0' ? '\0' : *a; } else t += *a; } answer = t; waitMs = w; got = n; } }
  }
  // octeții punții se adună prin întrerupere, ca să nu se piardă și să ajungă repede
  char ring[8192]; volatile uint32_t head = 0, tail = 0;
  void IRAM_ATTR drain(void *u) {
    int n = (int)u; BaseType_t w = pdFALSE; bool some = false;
    while (REG_GET_FIELD(UART_STATUS_REG(n), UART_RXFIFO_CNT)) { char c = READ_PERI_REG(SIM_FIFO(n)) & 255; if (c) { ring[head & 8191] = c; head = head + 1; some = true; } }
    WRITE_PERI_REG(UART_INT_CLR_REG(n), 0xFFFFFFFF); if (some && pumper) vTaskNotifyGiveFromISR(pumper, &w); if (w) portYIELD_FROM_ISR();
  }
  void listen(void *u) { int n = (int)u; WRITE_PERI_REG(UART_CONF1_REG(n), 1); WRITE_PERI_REG(UART_INT_CLR_REG(n), 0xFFFFFFFF); esp_intr_alloc(U == 1 ? ETS_UART1_INTR_SOURCE : ETS_UART2_INTR_SOURCE, 0, drain, u, 0); WRITE_PERI_REG(UART_INT_ENA_REG(n), UART_RXFIFO_FULL_INT_ENA); }
  void poll() {
    static char b[6200]; static size_t n = 0;
    while (tail != head) { char c = ring[tail & 8191]; tail = tail + 1; if (c == '\n') { b[n] = 0; size_t k = n; n = 0; if (k > 1 || b[0] == 'G') { if (b[0] == 'I') { char t[40]; strlcpy(t, b, sizeof t); rx(t); } else rx(b); } } else if (n < sizeof b - 1) b[n++] = c; }
  }
  void pump(void *) {
    uint32_t beat = 0;
    for (;;) { poll(); uint32_t t = millis(); if (go && t - beat > 20) { beat = t; char m[24]; int k = snprintf(m, sizeof m, "T\t%lu", (unsigned long)micros()); line(m, k); sent--; } ulTaskNotifyTake(pdTRUE, 1); }
  }
  int his = 0;
  void hi() { char m[24]; line(m, snprintf(m, sizeof m, "H\t%d", his++)); }
  void pinMsg(char k, int p, int v) { char m[40]; int n = snprintf(m, sizeof m, "%c\t%d\t%d\t%lu", k, p, v, (unsigned long)micros()); line(m, n); dirty = true; flow(); }
  void pwm(int p, float d, uint32_t f) { char m[60]; int n = snprintf(m, sizeof m, "P\t%d\t%.4f\t%lu\t%lu", p, d, (unsigned long)f, (unsigned long)micros()); if (p < PINS) out[p] = -1; line(m, n); dirty = true; flow(); }
  void settle_() { if (!dirty || xTaskGetCurrentTaskHandle() == pumper) return; dirty = false; sb::ask("\t0\t"); } // citire după scriere: așteaptă ca circuitul să se așeze
}
// ---- somn adânc: memoria RTC se păstrează, iar trezirea e o repornire, ca pe placa reală ----
extern int _rtc_data_start, _rtc_data_end, _rtc_bss_start, _rtc_bss_end;
namespace {
  struct Nap { uint32_t magic, cause, nd, nb; uint64_t us; uint8_t mem[4096]; }; RTC_NOINIT_ATTR Nap nap;
  uint64_t wakeUs = 0; esp_sleep_wakeup_cause_t cause = ESP_SLEEP_WAKEUP_UNDEFINED; int wakePin = -1, wakeLevel = 0; uint64_t wakeMask = 0;
  void restore() { if (nap.magic != 0x50A7E11Au) return; cause = (esp_sleep_wakeup_cause_t)nap.cause; memcpy(&_rtc_data_start, nap.mem, nap.nd); memcpy(&_rtc_bss_start, nap.mem + nap.nd, nap.nb); nap.magic = 0; }
}
namespace sb {
  void esc(String &s, const char *p, size_t n) { s.reserve(s.length() + n + 8); for (; n--; p++) switch (*p) { case '\n': s += "\\n"; break; case '\t': s += "\\t"; break; case '\r': s += "\\r"; break; case '\\': s += "\\\\"; break; case 0: s += "\\0"; break; default: s += *p; } }
  void put(String &s, const Blob &b) { s += "\tp"; const uint8_t *q = (const uint8_t *)b.p; char h[3]; s.reserve(s.length() + b.n * 2 + 4); for (size_t i = 0; i < b.n; i++) { snprintf(h, 3, "%02x", q[i]); s += h; } }
  void put(String &s, const Obj &o) { o.ready(); s += "\to"; s += o.id; }
  static Obj *first = 0, *tail = 0; static int count = 0;
  void Obj::reg() { id = ++count; if (go) return ready(); if (tail) tail->next = this; else first = this; tail = this; } // cele globale se anunță după pornire
  void announce() { for (Obj *o = first; o; o = o->next) o->ready(); }
  void Obj::ready() const { if (up || !go) return; up = true; String s = "N\t"; s += id; s += '\t'; s += cls; s += ini; send(s); }
  void send(const String &l) { if (!go) return; line(l.c_str(), l.length()); dirty = true; flow(); }
  String ask(const String &body) {
    bool own = xTaskGetCurrentTaskHandle() == pumper; if (!go || !xSemaphoreTakeRecursive(qx, own ? 0 : portMAX_DELAY)) return ""; uint32_t n = ++seq; String s = "Q\t"; s += n; s += body; line(s.c_str(), s.length());
    for (int k = 0; got != n && k < 15000; k++) { if (own) poll(); if (got != n) { vTaskDelay(1); } } String r = got == n ? answer : String(); uint32_t w = got == n ? waitMs : 0; xSemaphoreGiveRecursive(qx); if (w && !own) vTaskDelay(w); return r;
  }
}
extern "C" void __wrap_rgbLedWrite(uint8_t, uint8_t, uint8_t, uint8_t);
extern "C" {
  void initVariant() {
    for (int i = 0; i < PINS; i++) { out[i] = -1; last[i] = -1; pwmBits[i] = 8; }
#if CONFIG_IDF_TARGET_ESP32
    DPORT_SET_PERI_REG_MASK(DPORT_PERIP_CLK_EN_REG, DPORT_UART2_CLK_EN); DPORT_CLEAR_PERI_REG_MASK(DPORT_PERIP_RST_EN_REG, DPORT_UART2_RST);
#else
    periph_module_enable(PERIPH_UART1_MODULE);
#endif

    WRITE_PERI_REG(UART_CLKDIV_REG(U), 8); mx = xSemaphoreCreateRecursiveMutex(); qx = xSemaphoreCreateRecursiveMutex(); on = true;
    xTaskCreatePinnedToCore(pump, "punte", 8192, 0, 5, &pumper, 0); listen((void *)U); hi(); for (int k = 0; !go && k < 20000; k++) { vTaskDelay(1); if (k % 200 == 199) hi(); }
    restore(); sb::announce();
  }
  void pinMode(uint8_t p, uint8_t m) { if (p >= PINS) return; int k = m == OUTPUT || (m & 0x03) == 0x03 ? 1 : m == INPUT_PULLUP ? 2 : m == INPUT_PULLDOWN ? 3 : 0; if (mode[p] == k + 1) return; mode[p] = k + 1; pinMsg('M', p, k); }
  void digitalWrite(uint8_t p, uint8_t v) { if (p >= PINS) { if (p == PINS + 48) __wrap_rgbLedWrite(48, v ? 64 : 0, v ? 64 : 0, v ? 64 : 0); return; } v = v ? 1 : 0; if (out[p] == v) return; out[p] = v; pinMsg('W', p, v); }
  int digitalRead(uint8_t p) { if (p >= PINS) return 0; if (mode[p] == 2) return out[p] > 0; settle_(); return in[p]; }
  uint16_t analogRead(uint8_t p) { if (p >= PINS) return 0; if (!(mode[p] & 0x40)) { mode[p] |= 0x40; pinMsg('A', p, 0); } settle_(); esp_rom_delay_us(60); return bits >= 12 ? raw[p] << (bits - 12) : raw[p] >> (12 - bits); }
  int32_t analogReadMilliVolts(uint8_t p) { int b = bits; bits = 12; int32_t v = analogRead(p) * 3300u / 4095; bits = b; return v; }
  void analogReadResolution(uint8_t b) { bits = b; }
  void analogSetAttenuation(adc_attenuation_t) {}
  void analogSetPinAttenuation(uint8_t, adc_attenuation_t) {}
  touch_value_t touchRead(uint8_t p) { String q = "\t0\ttouch"; sb::args(q, (int)p); return sb::conv<unsigned long>(sb::ask(q)); }
#if CONFIG_IDF_TARGET_ESP32
  bool dacWrite(uint8_t p, uint8_t v) { if (p != 25 && p != 26) return false; pwm(p, v / 255.f, 0); return true; }
  bool dacDisable(uint8_t p) { digitalWrite(p, 0); return true; }
#endif
  static void plain(void *f) { ((void (*)())f)(); }
  void attachInterruptArg(uint8_t p, void (*f)(void *), void *a, int m) { if (p >= PINS) return; settle_(); last[p] = in[p]; irq[p] = { f, a, m & 7, true }; }
  void attachInterrupt(uint8_t p, void (*f)(void), int m) { attachInterruptArg(p, plain, (void *)f, m); }
  void detachInterrupt(uint8_t p) { if (p < PINS) irq[p].f = 0; }
  // PWM (LEDC): funcțiile din nucleu sunt înlocuite la legare
  static uint32_t fq[PINS]; static int8_t chan[16];
  bool __wrap_ledcAttach(uint8_t p, uint32_t f, uint8_t b) { if (p >= PINS) return false; fq[p] = f; pwmBits[p] = b; pwm(p, 0, f); return true; }
  bool __wrap_ledcAttachChannel(uint8_t p, uint32_t f, uint8_t b, uint8_t c) { if (c < 16) chan[c] = p; return __wrap_ledcAttach(p, f, b); }
  bool __wrap_ledcWrite(uint8_t p, uint32_t d) { if (p >= PINS) return false; pwm(p, min(1.f, d / (float)((1u << pwmBits[p]) - 1)), fq[p]); return true; }
  bool __wrap_ledcWriteChannel(uint8_t c, uint32_t d) { return c < 16 && __wrap_ledcWrite(chan[c], d); }
  bool __wrap_ledcDetach(uint8_t p) { pwm(p, 0, 0); return true; }
  uint32_t __wrap_ledcWriteTone(uint8_t p, uint32_t f) { pinMsg('S', p, f); return f; }
  void __wrap_analogWrite(uint8_t p, int v) { if (p < PINS) pwm(p, constrain(v / (float)((1u << pwmBits[p]) - 1), 0.f, 1.f), 1000); }
  void __wrap_analogWriteResolution(uint8_t p, uint8_t b) { if (p < PINS) pwmBits[p] = b; }
  void __wrap_analogWriteFrequency(uint8_t, uint32_t) {}
}
extern "C" {
  esp_err_t __wrap_esp_sleep_enable_timer_wakeup(uint64_t us) { wakeUs = us; return ESP_OK; }
  esp_err_t __wrap_esp_sleep_enable_ext0_wakeup(gpio_num_t p, int l) { wakePin = p; wakeLevel = l; return ESP_OK; }
  esp_err_t __wrap_esp_sleep_enable_ext1_wakeup(uint64_t m, int l) { wakeMask = m; wakeLevel = l; return ESP_OK; }
  esp_sleep_wakeup_cause_t __wrap_esp_sleep_get_wakeup_cause() { return cause; }
  static bool woke() { if (wakePin >= 0 && in[wakePin] == wakeLevel) return true; if (wakeMask) for (int i = 0; i < PINS; i++) if (wakeMask >> i & 1 && in[i] == (wakeLevel ? 1 : 0)) return true; return false; }
  static int doze(int deep) { // gazda sare peste timpul de somn; aici așteptăm puțin, ca să se vadă
    String q = "\t0\tsleep"; sb::args(q, deep, (unsigned long)(wakeUs / 1000), wakePin >= 0 || wakeMask); uint32_t ms = sb::conv<uint32_t>(sb::ask(q)); bool pin = wakePin >= 0 || wakeMask;
    for (uint32_t t = 0; (wakeUs && t < ms) || (!wakeUs && pin) || (!wakeUs && !pin); t += 5) { vTaskDelay(5); if (pin && woke()) { String e = "C\t0\twoke"; sb::send(e); return wakePin >= 0 ? ESP_SLEEP_WAKEUP_EXT0 : ESP_SLEEP_WAKEUP_EXT1; } } if (wakeUs / 1000 > ms) { struct timeval tv; gettimeofday(&tv, 0); tv.tv_sec += (wakeUs / 1000 - ms) / 1000; settimeofday(&tv, 0); }   // ceasul plăcii sare și el
    String e = "C\t0\twoke"; sb::send(e); return ESP_SLEEP_WAKEUP_TIMER;
  }
  void __wrap_esp_deep_sleep_start() {
    Serial.flush(); int c = doze(1); size_t d = (char *)&_rtc_data_end - (char *)&_rtc_data_start, b = (char *)&_rtc_bss_end - (char *)&_rtc_bss_start; vTaskDelay(20);
    if (d + b <= sizeof nap.mem) { memcpy(nap.mem, &_rtc_data_start, d); memcpy(nap.mem + d, &_rtc_bss_start, b); nap.nd = d; nap.nb = b; nap.cause = c; nap.magic = 0x50A7E11Au; } esp_restart();
  }
  void __wrap_esp_deep_sleep(uint64_t us) { wakeUs = us; __wrap_esp_deep_sleep_start(); }
  esp_err_t __wrap_esp_light_sleep_start() { cause = (esp_sleep_wakeup_cause_t)doze(0); return ESP_OK; }
  void __wrap_rgbLedWrite(uint8_t, uint8_t r, uint8_t g, uint8_t b) { char m[48]; line(m, snprintf(m, sizeof m, "L\t%d\t%d\t%d", r, g, b)); }
}
extern "C" unsigned long IRAM_ATTR __wrap_micros() { return (unsigned long)(esp_timer_get_time() - zero); }
extern "C" unsigned long IRAM_ATTR __wrap_millis() { return (unsigned long)((esp_timer_get_time() - zero) / 1000); }
extern "C" void __wrap__Z4tonehjm(uint8_t p, unsigned int f, unsigned long d) { pinMsg('S', p, f); if (d) { char m[40]; int n = snprintf(m, sizeof m, "D\t%d\t%lu", p, d); line(m, n); } }
extern "C" void __wrap__Z6noToneh(uint8_t p) { pinMsg('S', p, 0); }
extern "C" unsigned long __wrap_pulseIn(uint8_t p, uint8_t s, unsigned long t) { String q = "\t0\tpulseIn"; sb::args(q, (int)p, (int)s, t, (unsigned long)micros()); return sb::conv<unsigned long>(sb::ask(q)); }
extern "C" unsigned long __wrap_pulseInLong(uint8_t p, uint8_t s, unsigned long t) { return __wrap_pulseIn(p, s, t); }
