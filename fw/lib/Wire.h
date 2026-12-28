// Magistrala I2C la nivel de octeți: adresele, registrele și răspunsurile sunt cele din foile de catalog.
#pragma once
#include "sim_bridge.h"
class TwoWire : public sb::Obj, public Stream {
 public:
  TwoWire(int n = 0) : Obj("Wire", n) {}
  bool begin() { get<int>("start"); return true; }
  bool begin(int d, int c, uint32_t = 0) { if (d >= 0) get<int>("pins", d, c); return true; }
  bool begin(uint8_t) { return begin(); }
  bool setPins(int d, int c) { return begin(d, c); } bool end() { return true; }
  bool setClock(uint32_t) { return true; } uint32_t getClock() { return 100000; } void setTimeOut(uint16_t) {} size_t setBufferSize(size_t n) { return n; }
  void beginTransmission(int a) { ad = a; tn = 0; }
  size_t write(uint8_t v) override { if (tn >= sizeof tb) return 0; tb[tn++] = v; return 1; }
  size_t write(const uint8_t *p, size_t n) override { size_t k = 0; while (k < n && write(p[k])) k++; return k; }
  using Print::write;
  uint8_t endTransmission(bool = true) { return get<int>("tx", ad, sb::Blob{tb, tn}); }
  size_t requestFrom(int a, int n, int = 1) { String r = get<String>("rx", a, n); rn = min((size_t)r.length(), sizeof rb); memcpy(rb, r.c_str(), rn); ri = 0; return rn; }
  int available() override { return rn - ri; } int read() override { return ri < rn ? rb[ri++] : -1; } int peek() override { return ri < rn ? rb[ri] : -1; } void flush() override {}
  using Obj::get;
 private:
  uint8_t tb[256], rb[256]; int ad = 0; size_t tn = 0, rn = 0, ri = 0;
};
inline TwoWire Wire(0), Wire1(1);
