// Generează antetele C++ ale bibliotecilor din catalogul libs.js al simulatorului.
const fs = require('fs'), S = '/home/claude/proto/src/'; global.Parts = require(S + 'parts.js'); const L = require(S + 'libs.js');
const T = { int: 'int', uint: 'unsigned', long: 'long', ulong: 'unsigned long', byte: 'uint8_t', bool: 'bool', char: 'char', float: 'float', String: 'String', DateTime: 'DateTime' };
const SKIP = new Set(['Serial', 'RTC_DS1307', 'SD', 'EEPROM', 'MFRC522', 'IrReceiver', 'Keypad', 'SoftwareSerial', 'Wire', 'SPI']);
const col = '((uint32_t)(uint8_t)r << 16 | (uint32_t)(uint8_t)g << 8 | (uint8_t)b)';
const OWN = { // metode scrise direct în C++: rapide sau cu indicatori
  createChar: 'void createChar(uint8_t n, const uint8_t *p) { tell("createChar", (int)n, sb::Blob{p, 8}); }',
  drawBitmap: 'void drawBitmap(int x, int y, const uint8_t *p, int w, int h, int c) { tell("drawBitmap", x, y, sb::Blob{p, (size_t)((w + 7) / 8 * h)}, w, h, c); }',
  setSegments: 'void setSegments(const uint8_t *p, int n = 4, int pos = 0) { tell("setSegments", sb::Blob{p, (size_t)n}, n, pos); }',
  encodeDigit: 'uint8_t encodeDigit(uint8_t d) { static const uint8_t t[] = {63, 6, 91, 79, 102, 109, 125, 7, 127, 111, 119, 124, 57, 94, 121, 113}; return t[d & 15]; }',
  color565: 'uint16_t color565(uint8_t r, uint8_t g, uint8_t b) { return (r & 0xF8) << 8 | (g & 0xFC) << 3 | b >> 3; }',
  Color: `static uint32_t Color(uint8_t r, uint8_t g, uint8_t b, uint8_t = 0) { return ${col}; }`,
  ColorHSV: `static uint32_t ColorHSV(uint16_t h, uint8_t s = 255, uint8_t v = 255) { float H = h / 65536.f * 6, S = s / 255.f, V = v / 255.f; auto k = [&](int n) { float q = fmodf(n + H, 6); return (int)lroundf(255 * (V - V * S * max(0.f, min(min(q, 4 - q), 1.f)))); }; int r = k(5), g = k(3), b = k(1); return ${col}; }`,
  gamma32: 'static uint32_t gamma32(uint32_t c) { return c; }',
  getRawData: 'void getRawData(uint16_t *r, uint16_t *g, uint16_t *b, uint16_t *c) { String s = get<String>("raw4"); unsigned v[4] = {}; sscanf(s.c_str(), "%u %u %u %u", v, v + 1, v + 2, v + 3); *r = v[0]; *g = v[1]; *b = v[2]; *c = v[3]; }',
};
const cls = (n, c) => {
  const out = 'print' in c.m, base = out ? 'sb::Out' : 'sb::Obj'; let b = `class ${n} : public ${base} {\n public:\n  template <class... A> ${n}(const A &...a) : ${base}("${n}", a...) {${n === 'Adafruit_NeoPixel' ? ' cnt = first(a...); ' : ''}}\n`; const nest = {};
  if (n === 'Adafruit_NeoPixel') b += '  int cnt; static int first() { return 0; } template <class X, class... R> static int first(const X &x, const R &...) { return (int)x; }\n  int numPixels() { return cnt; }\n';
  for (const [k, m] of Object.entries(c.m)) {
    if (['print', 'println', 'write'].includes(k) && out) continue; if (n === 'Adafruit_NeoPixel' && k === 'numPixels') continue; if (OWN[k]) { b += '  ' + OWN[k] + '\n'; continue; }
    const f = (nm, o) => m.wait ? `template <class... A> void ${nm}(const A &...a) { delay(${o}get<unsigned long>("${k}", a...)); }` : m.r && m.r !== 'void' ? m.r === 'DateTime' ? `template <class... A> DateTime ${nm}(const A &...a) { return DateTime((uint32_t)${o}get<unsigned long>("${k}", a...)); }` : `template <class... A> ${T[m.r]} ${nm}(const A &...a) { return ${o}get<${T[m.r]}>("${k}", a...); }` : `template <class... A> void ${nm}(const A &...a) { ${o}tell("${k}", a...); }`;
    if (k.includes('.')) { const [g, q] = k.split('.'); (nest[g] ||= []).push(f(q, 'o->')); } else b += '  ' + f(k, '') + '\n';
  }
  for (const g in nest) b += `  struct { sb::Obj *o; ${nest[g].join(' ')} } ${g}{this};\n`;
  return b + '};\n';
};
const HAND = {
  'RTClib.h': `class DateTime { uint32_t t; tm g() const { time_t x = t; tm r; gmtime_r(&x, &r); return r; } static uint32_t mk(int y, int m, int d, int h, int i, int s) { tm r = {}; r.tm_year = y - 1900; r.tm_mon = m - 1; r.tm_mday = d; int a = (14 - m) / 12, Y = y + 4800 - a, M = m + 12 * a - 3; long j = d + (153 * M + 2) / 5 + 365L * Y + Y / 4 - Y / 100 + Y / 400 - 32045; return (uint32_t)((j - 2440588) * 86400L + h * 3600L + i * 60 + s); }
 public:
  DateTime(uint32_t u = 0) : t(u) {} DateTime(int y, int m, int d, int h = 0, int i = 0, int s = 0) : t(mk(y, m, d, h, i, s)) {}
  DateTime(const char *d, const char *h) { int dd = 1, y = 2026, H = 0, M = 0, S = 0; char mo[4] = ""; sscanf(d, "%3s %d %d", mo, &dd, &y); sscanf(h, "%d:%d:%d", &H, &M, &S); const char *l = "JanFebMarAprMayJunJulAugSepOctNovDec", *q = strstr(l, mo); t = mk(y, q ? (q - l) / 3 + 1 : 1, dd, H, M, S); }
  DateTime(const __FlashStringHelper *d, const __FlashStringHelper *h) : DateTime((const char *)d, (const char *)h) {}
  int year() const { return g().tm_year + 1900; } int month() const { return g().tm_mon + 1; } int day() const { return g().tm_mday; } int hour() const { return g().tm_hour; } int minute() const { return g().tm_min; } int second() const { return g().tm_sec; } int dayOfTheWeek() const { return g().tm_wday; } uint32_t unixtime() const { return t; }
};
namespace sb { inline void put(String &s, const DateTime &d) { s += "\\td"; s += (unsigned long)d.unixtime(); } }
`,
  'Keypad.h': `#define makeKeymap(x) ((char *)x)
class Keypad : public sb::Obj { public: Keypad(const char *k, const byte *r, const byte *c, byte R, byte C) : Obj("Keypad", sb::Blob{k, (size_t)(R * C)}, sb::Blob{r, R}, sb::Blob{c, C}, (int)R, (int)C) {} char getKey() { return (char)get<int>("getKey"); } bool isPressed(char k) { return get<bool>("isPressed", k); } void setDebounceTime(unsigned) {} };
`,
  'MFRC522.h': `class MFRC522 : public sb::Obj { public: struct Uid { byte size; byte uidByte[10]; byte sak; } uid = {}; template <class... A> MFRC522(const A &...a) : Obj("MFRC522", a...) {} void PCD_Init() { tell("PCD_Init"); } bool PICC_IsNewCardPresent() { return get<bool>("PICC_IsNewCardPresent"); }
  bool PICC_ReadCardSerial() { if (!get<bool>("PICC_ReadCardSerial")) return false; uid.size = get<int>(".uid.size"); for (int i = 0; i < uid.size && i < 10; i++) uid.uidByte[i] = get<int>(".uid.uidByte", i); return true; } void PICC_HaltA() { tell("PICC_HaltA"); } void PCD_StopCrypto1() { tell("PCD_StopCrypto1"); } };
`,
  'IRremote.hpp': `struct IRData { uint16_t address, command; uint8_t flags; uint32_t decodedRawData; };
class IRrecvSim : public sb::Obj { public: IRData decodedIRData = {}; IRrecvSim() : Obj("IrReceiver") {} template <class... A> void begin(const A &...a) { tell("begin", a...); } void enableIRIn() { tell("enableIRIn"); } bool decode() { if (!get<bool>("decode")) return false; decodedIRData.command = get<int>(".decodedIRData.command"); decodedIRData.address = get<int>(".decodedIRData.address"); return true; } void resume() { tell("resume"); } };
inline IRrecvSim IrReceiver;
`,
  'EEPROM.h': `class EEPROMSim : public sb::Obj { public: EEPROMSim() : Obj("EEPROM") {} bool begin(int = 0) { return true; } bool commit() { return true; } int length() { return 1024; } uint8_t read(int a) { return get<int>("read", a); } void write(int a, uint8_t v) { tell("update", a, v); } void update(int a, uint8_t v) { tell("update", a, v); }
  template <class T> T &get(int a, T &v) { for (size_t i = 0; i < sizeof(T); i++) ((uint8_t *)&v)[i] = read(a + i); return v; } template <class T> const T &put(int a, const T &v) { for (size_t i = 0; i < sizeof(T); i++) update(a + i, ((const uint8_t *)&v)[i]); return v; } using sb::Obj::get; };
inline EEPROMSim EEPROM;
`,
  'Wire.h': `class TwoWire : public sb::Obj { public: TwoWire(int = 0) : Obj("Wire") {} bool begin() { return true; } bool begin(int d, int c, uint32_t = 0) { tell("pins", d, c); return true; } bool setPins(int d, int c) { return begin(d, c); } void setClock(uint32_t) {} void beginTransmission(int a) { tell("beginTransmission", a); } size_t write(uint8_t) { return 1; } size_t write(const uint8_t *, size_t n) { return n; } int endTransmission(bool = true) { return get<int>("endTransmission"); } int requestFrom(int, int, bool = true) { return 0; } int available() { return 0; } int read() { return -1; } };
inline TwoWire Wire;
`,
  'SPI.h': `class SPIClass : public sb::Obj { public: SPIClass(int = 0) : Obj("SPI") {} void begin(int c = 18, int i = 19, int o = 23, int s = 5) { tell("pins", c, i, o); } uint8_t transfer(uint8_t) { return 0; } };
inline SPIClass SPI;
`,
  'SD.h': `#include <SPI.h>
#define FILE_READ "r"
#define FILE_WRITE "w"
#define FILE_APPEND "a"
class File : public Print { public: int h = 0; File(int x = 0) : h(x) {} operator bool() const { return h > 0; } using Print::write; size_t write(uint8_t c) override { return write(&c, 1); }
  template <class T, class... A> T q(const char *m, const A &...a) { String s = "\\t0\\tFile."; s += m; sb::args(s, h, a...); return sb::conv<T>(sb::ask(s)); }
  size_t write(const uint8_t *b, size_t n) override { String s = "C\\t0\\tFile.print\\ti"; s += h; s += "\\ts"; sb::esc(s, (const char *)b, n); sb::send(s); return n; } void close() { h = 0; } void flush() {} int available() { return q<int>("available"); } int read() { return q<int>("read"); } String readStringUntil(char c) { return q<String>("readStringUntil", c); } size_t size() { return q<long>("size"); } };
class SDSim : public sb::Obj { public: SDSim() : Obj("SD") {} template <class... A> bool begin(int cs = 5, const A &...) { return get<bool>("begin", cs); } File open(const String &n, const char *m = FILE_READ) { return File(get<int>("open", n, m[0] == 'w' ? 2 : m[0] == 'a' ? 1 : 0)); } bool exists(const String &n) { return get<bool>("exists", n); } bool remove(const String &n) { return get<bool>("remove", n); } };
inline SDSim SD;
`,
  'SoftwareSerial.h': '',
  'WiFi.h': `typedef enum { WL_IDLE_STATUS = 0, WL_NO_SSID_AVAIL = 1, WL_SCAN_COMPLETED = 2, WL_CONNECTED = 3, WL_CONNECT_FAILED = 4, WL_CONNECTION_LOST = 5, WL_DISCONNECTED = 6 } wl_status_t;
#define WIFI_STA 1
#define WIFI_AP 2
#define WIFI_AP_STA 3
#define WIFI_OFF 0
class WiFiSim : public sb::Obj { public: WiFiSim() : Obj("WiFi") {} void mode(int) {} wl_status_t begin(const String &s, const String &p = "") { tell("begin", s, p); return WL_DISCONNECTED; } wl_status_t status() { return (wl_status_t)get<int>("status"); } bool isConnected() { return status() == WL_CONNECTED; } void disconnect(bool = false) { tell("disconnect"); } bool reconnect() { tell("reconnect"); return true; } void setSleep(bool) {} void setAutoReconnect(bool) {}
  IPAddress localIP() { IPAddress a; a.fromString(status() == WL_CONNECTED ? "192.168.1.50" : "0.0.0.0"); return a; } String SSID() { return get<String>("SSID"); } String SSID(int i) { return get<String>("SSID", i); } int RSSI() { return get<int>("RSSI"); } int RSSI(int i) { return get<int>("RSSI", i); } int scanNetworks() { return get<int>("scanNetworks"); } String macAddress() { return "24:6F:28:00:00:01"; } int waitForConnectResult() { for (int i = 0; i < 100 && !isConnected(); i++) delay(100); return status(); } };
inline WiFiSim WiFi;
class WiFiClient { public: void setInsecure() {} void setCACert(const char *) {} void stop() {} };
typedef WiFiClient WiFiClientSecure;
`,
  'HTTPClient.h': `#include <WiFi.h>
#define HTTP_CODE_OK 200
class HTTPClient : public sb::Obj { public: HTTPClient() : Obj("HTTPClient") {} bool begin(const String &u) { tell("begin", u); return u.startsWith("http"); } bool begin(WiFiClient &, const String &u) { return begin(u); } void addHeader(const String &k, const String &v) { tell("addHeader", k, v); } void setTimeout(int) {} void setFollowRedirects(int) {} int GET() { return get<int>("send", "GET", ""); } int POST(const String &b) { return get<int>("send", "POST", b); } int PUT(const String &b) { return get<int>("send", "PUT", b); } String getString() { return get<String>("getString"); } int getSize() { return get<int>("getSize"); } void end() { tell("end"); } static String errorToString(int c) { return c == -1 ? "connection refused" : String(c); } };
`,
};
const uart = `class SoftwareSerial : public Stream { public: sb::Obj o; int rx, tx; int pk = -1; SoftwareSerial(int r, int t, bool = false) : o("SoftwareSerial", r, t), rx(r), tx(t) {} void begin(unsigned long, int = 0, int r = -1, int t = -1) { if (r >= 0) { rx = r; tx = t; } o.tell("pins", rx, tx); } void end() {} void listen() {} using Print::write; size_t write(uint8_t c) override { return write(&c, 1); }
  size_t write(const uint8_t *b, size_t n) override { String s((const char *)b, n); o.tell("print", s); return n; } int available() override { return pk >= 0 ? 1 : buf.length() ? (int)buf.length() : (fill(), (int)buf.length()); } int read() override { if (!buf.length()) fill(); if (!buf.length()) return -1; int c = (uint8_t)buf[0]; buf.remove(0, 1); return c; } int peek() override { if (!buf.length()) fill(); return buf.length() ? (uint8_t)buf[0] : -1; } void flush() override {}
 private: String buf; uint32_t at = 0; void fill() { if (at && millis() - at < 15) return; at = millis(); if (!at) at = 1; buf = o.get<String>("take"); } };
`;
fs.rmSync('fw/lib', { recursive: true, force: true }); fs.mkdirSync('fw/lib'); fs.mkdirSync('fw/lib/avr');
const G = '// Generat din catalogul simulatorului.\n#pragma once\n#include "sim_bridge.h"\n';
for (const [h, d] of Object.entries(L.headers)) {
  if (['Arduino.h', 'math.h', 'string.h', 'stdlib.h', 'stdint.h', 'stdio.h', 'util.h'].includes(h) || h.includes('/')) continue; let b = G + (HAND[h] || '');
  if (h !== 'SD.h') for (const [k, v] of Object.entries(d.consts)) if (!k.startsWith('__')) b += `#ifndef ${k}\n#define ${k} ${v}\n#endif\n`;
  for (const c of d.classes) if (!SKIP.has(c)) b += cls(c, L.classes[c]); if (h === 'RTClib.h') b += 'typedef RTC_DS3231 RTC_DS1307;\n';
  if (/SSD1306|BMP280|BME280|LiquidCrystal_I2C|RTClib|MPU|INA219|BH1750|VL53|TCS|APDS|QMC/.test(h)) b = b.replace(G, G + '#include <Wire.h>\n'); if (/ST7735|ILI9341|MFRC/.test(h)) b = b.replace(G, G + '#include <SPI.h>\n');
  if (h === 'IRremote.h') b = G + '#include "IRremote.hpp"\n'; if (h === 'TinyGPS++.h') b = G + '#include "TinyGPSPlus.h"\n'; if (h === 'SoftwareSerial.h') b = G; fs.writeFileSync('fw/lib/' + h, b);
}
for (const h of ['WiFi.h', 'HTTPClient.h']) fs.writeFileSync('fw/lib/' + h, G + HAND[h]); fs.writeFileSync('fw/lib/WiFiClientSecure.h', G + '#include <WiFi.h>\n'); fs.writeFileSync('fw/lib/ESP32Servo.h', G + '#include <Servo.h>\n'); fs.writeFileSync('fw/lib/avr/pgmspace.h', '#pragma once\n#include <pgmspace.h>\n');
fs.writeFileSync('fw/sim_prelude.h', `// Inclus automat înaintea fiecărui program.\n#pragma once\n#include <Arduino.h>\n#include "sim_bridge.h"\n#if CONFIG_IDF_TARGET_ESP32S3\n#define SIM_S3 1\n#else\n#define SIM_S3 0\n#endif\n#ifndef LED_BUILTIN\n#define LED_BUILTIN 2\n#endif\n${uart}#define HardwareSerial SimUart\n#define Serial1 SimSerial1\n#define Serial2 SimSerial2\nclass SimUart : public SoftwareSerial { public: SimUart(int n) : SoftwareSerial(n == 2 ? 16 : SIM_S3 ? 15 : 9, n == 2 ? 17 : SIM_S3 ? 16 : 10) {} };\ninline SimUart Serial1(1), Serial2(2);\n`);
for (const h of fs.readdirSync('fw/extra')) fs.copyFileSync('fw/extra/' + h, 'fw/lib/' + h);
console.log(fs.readdirSync('fw/lib').length, 'antete');
