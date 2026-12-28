// Generat din catalogul simulatorului.
#pragma once
#include "sim_bridge.h"
#include <Wire.h>
#ifndef TCS34725_INTEGRATIONTIME_24MS
#define TCS34725_INTEGRATIONTIME_24MS 246
#endif
#ifndef TCS34725_INTEGRATIONTIME_50MS
#define TCS34725_INTEGRATIONTIME_50MS 235
#endif
#ifndef TCS34725_GAIN_1X
#define TCS34725_GAIN_1X 0
#endif
#ifndef TCS34725_GAIN_4X
#define TCS34725_GAIN_4X 1
#endif
class Adafruit_TCS34725 : public sb::Obj {
 public:
  template <class... A> Adafruit_TCS34725(const A &...a) : sb::Obj("Adafruit_TCS34725", a...) {}
  template <class... A> bool begin(const A &...a) { return get<bool>("begin", a...); }
  void getRawData(uint16_t *r, uint16_t *g, uint16_t *b, uint16_t *c) { String s = get<String>("raw4"); unsigned v[4] = {}; sscanf(s.c_str(), "%u %u %u %u", v, v + 1, v + 2, v + 3); *r = v[0]; *g = v[1]; *b = v[2]; *c = v[3]; }
};
