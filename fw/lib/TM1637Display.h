// Generat din catalogul simulatorului.
#pragma once
#include "sim_bridge.h"
#ifndef SEG_A
#define SEG_A 1
#endif
#ifndef SEG_B
#define SEG_B 2
#endif
#ifndef SEG_C
#define SEG_C 4
#endif
#ifndef SEG_D
#define SEG_D 8
#endif
#ifndef SEG_E
#define SEG_E 16
#endif
#ifndef SEG_F
#define SEG_F 32
#endif
#ifndef SEG_G
#define SEG_G 64
#endif
class TM1637Display : public sb::Obj {
 public:
  template <class... A> TM1637Display(const A &...a) : sb::Obj("TM1637Display", a...) {}
  template <class... A> void setBrightness(const A &...a) { tell("setBrightness", a...); }
  template <class... A> void clear(const A &...a) { tell("clear", a...); }
  template <class... A> void showNumberDec(const A &...a) { tell("showNumberDec", a...); }
  template <class... A> void showNumberDecEx(const A &...a) { tell("showNumberDecEx", a...); }
  uint8_t encodeDigit(uint8_t d) { static const uint8_t t[] = {63, 6, 91, 79, 102, 109, 125, 7, 127, 111, 119, 124, 57, 94, 121, 113}; return t[d & 15]; }
  void setSegments(const uint8_t *p, int n = 4, int pos = 0) { tell("setSegments", sb::Blob{p, (size_t)n}, n, pos); }
};
