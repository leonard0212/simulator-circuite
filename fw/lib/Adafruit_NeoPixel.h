// Generat din catalogul simulatorului.
#pragma once
#include "sim_bridge.h"
#ifndef NEO_GRB
#define NEO_GRB 82
#endif
#ifndef NEO_RGB
#define NEO_RGB 6
#endif
#ifndef NEO_KHZ800
#define NEO_KHZ800 0
#endif
class Adafruit_NeoPixel : public sb::Obj {
 public:
  template <class... A> Adafruit_NeoPixel(const A &...a) : sb::Obj("Adafruit_NeoPixel", a...) { cnt = first(a...); }
  int cnt; static int first() { return 0; } template <class X, class... R> static int first(const X &x, const R &...) { return (int)x; }
  int numPixels() { return cnt; }
  template <class... A> void begin(const A &...a) { tell("begin", a...); }
  template <class... A> void setBrightness(const A &...a) { tell("setBrightness", a...); }
  template <class... A> void setPixelColor(const A &...a) { tell("setPixelColor", a...); }
  template <class... A> unsigned long getPixelColor(const A &...a) { return get<unsigned long>("getPixelColor", a...); }
  static uint32_t Color(uint8_t r, uint8_t g, uint8_t b, uint8_t = 0) { return ((uint32_t)(uint8_t)r << 16 | (uint32_t)(uint8_t)g << 8 | (uint8_t)b); }
  static uint32_t ColorHSV(uint16_t h, uint8_t s = 255, uint8_t v = 255) { float H = h / 65536.f * 6, S = s / 255.f, V = v / 255.f; auto k = [&](int n) { float q = fmodf(n + H, 6); return (int)lroundf(255 * (V - V * S * max(0.f, min(min(q, 4 - q), 1.f)))); }; int r = k(5), g = k(3), b = k(1); return ((uint32_t)(uint8_t)r << 16 | (uint32_t)(uint8_t)g << 8 | (uint8_t)b); }
  static uint32_t gamma32(uint32_t c) { return c; }
  template <class... A> void clear(const A &...a) { tell("clear", a...); }
  template <class... A> void fill(const A &...a) { tell("fill", a...); }
  template <class... A> void show(const A &...a) { tell("show", a...); }
};
