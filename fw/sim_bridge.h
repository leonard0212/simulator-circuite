// Puntea dintre programul care rulează pe ESP32-ul emulat și circuitul din simulator.
#pragma once
#include <Arduino.h>
#include <vector>
#include <type_traits>
namespace sb {
  struct Obj;
  struct Blob { const void *p; size_t n; };
  void esc(String &s, const char *p, size_t n);
  inline void put(String &s, bool v) { s += v ? "\tb1" : "\tb0"; }
  inline void put(String &s, char v) { s += "\tc"; s += (int)(uint8_t)v; }
  inline void put(String &s, uint8_t v) { s += "\ty"; s += (int)v; }
  inline void put(String &s, signed char v) { s += "\ti"; s += (int)v; }
  inline void put(String &s, short v) { s += "\ti"; s += (int)v; }
  inline void put(String &s, unsigned short v) { s += "\tu"; s += (unsigned)v; }
  inline void put(String &s, int v) { s += "\ti"; s += v; }
  inline void put(String &s, long v) { s += "\ti"; s += v; }
  inline void put(String &s, unsigned v) { s += "\tu"; s += v; }
  inline void put(String &s, unsigned long v) { s += "\tu"; s += v; }
  inline void put(String &s, long long v) { s += "\ti"; s += v; }
  inline void put(String &s, unsigned long long v) { s += "\tu"; s += v; }
  inline void put(String &s, double v) { char b[32]; snprintf(b, sizeof b, "\tf%.9g", v); s += b; }
  inline void put(String &s, float v) { put(s, (double)v); }
  inline void put(String &s, const char *v) { s += "\ts"; if (v) esc(s, v, strlen(v)); }
  inline void put(String &s, char *v) { put(s, (const char *)v); }
  inline void put(String &s, const String &v) { s += "\ts"; esc(s, v.c_str(), v.length()); }
  inline void put(String &s, const __FlashStringHelper *v) { put(s, (const char *)v); }
  void put(String &s, const Blob &b);
  void put(String &s, const Obj &o);
  inline void put(String &s, const Obj *o) { if (o) put(s, *o); else s += "\ti0"; }
  inline void put(String &s, const uint8_t *) { s += "\ti0"; }
  inline void args(String &) {}
  template <class T, class... A> void args(String &s, const T &a, const A &...r) { if constexpr (std::is_array_v<T>) put(s, &a[0]); else if constexpr (std::is_enum_v<T>) put(s, (int)a); else put(s, a); args(s, r...); }
  void send(const String &line);          // mesaj fără răspuns
  String ask(const String &body);         // mesaj cu răspuns
  template <class T> T conv(const String &s) { if constexpr (std::is_floating_point_v<T>) return s == "nan" ? (T)NAN : (T)strtod(s.c_str(), 0); else if constexpr (std::is_same_v<T, String>) return s; else return (T)strtoll(s.c_str(), 0, 10); }
  struct Obj {
    int id; const char *cls; Obj *next = 0; mutable bool up = false; String ini;
    template <class... A> explicit Obj(const char *c, const A &...a) : cls(c) { sb::args(ini, a...); reg(); }
    Obj(const Obj &) = delete; void reg();
    void ready() const;
    template <class... A> void tell(const char *m, const A &...a) const { ready(); String s; s.reserve(48); s = "C\t"; s += id; s += '\t'; s += m; sb::args(s, a...); send(s); }
    template <class T, class... A> T get(const char *m, const A &...a) const { ready(); String s; s.reserve(48); s = "\t"; s += id; s += '\t'; s += m; sb::args(s, a...); return conv<T>(ask(s)); }
  };
  // obiecte pe care se poate scrie text: print, println și printf sunt cele native din nucleul ESP32
  struct Out : Obj, Print {
    using Obj::Obj; using Print::write;
    size_t write(uint8_t c) override { return write(&c, 1); }
    size_t write(const uint8_t *b, size_t n) override { ready(); String s = "C\t"; s += id; s += "\tprint\ts"; esc(s, (const char *)b, n); send(s); return n; }
  };
}
