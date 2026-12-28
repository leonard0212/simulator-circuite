// Generat din catalogul simulatorului.
#pragma once
#include "sim_bridge.h"
#include <Wire.h>
class LiquidCrystal_I2C : public sb::Out {
 public:
  template <class... A> LiquidCrystal_I2C(const A &...a) : sb::Out("LiquidCrystal_I2C", a...) {}
  template <class... A> void init(const A &...a) { tell("init", a...); }
  template <class... A> void begin(const A &...a) { tell("begin", a...); }
  template <class... A> void clear(const A &...a) { tell("clear", a...); }
  template <class... A> void home(const A &...a) { tell("home", a...); }
  template <class... A> void setCursor(const A &...a) { tell("setCursor", a...); }
  void createChar(uint8_t n, const uint8_t *p) { tell("createChar", (int)n, sb::Blob{p, 8}); }
  template <class... A> void backlight(const A &...a) { tell("backlight", a...); }
  template <class... A> void noBacklight(const A &...a) { tell("noBacklight", a...); }
  template <class... A> void display(const A &...a) { tell("display", a...); }
  template <class... A> void noDisplay(const A &...a) { tell("noDisplay", a...); }
  template <class... A> void scrollDisplayLeft(const A &...a) { tell("scrollDisplayLeft", a...); }
  template <class... A> void scrollDisplayRight(const A &...a) { tell("scrollDisplayRight", a...); }
  template <class... A> void cursor(const A &...a) { tell("cursor", a...); }
  template <class... A> void noCursor(const A &...a) { tell("noCursor", a...); }
  template <class... A> void blink(const A &...a) { tell("blink", a...); }
  template <class... A> void noBlink(const A &...a) { tell("noBlink", a...); }
};
