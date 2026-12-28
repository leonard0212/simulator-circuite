// Generat din catalogul simulatorului.
#pragma once
#include "sim_bridge.h"
class LedControl : public sb::Obj {
 public:
  template <class... A> LedControl(const A &...a) : sb::Obj("LedControl", a...) {}
  template <class... A> void shutdown(const A &...a) { tell("shutdown", a...); }
  template <class... A> void setIntensity(const A &...a) { tell("setIntensity", a...); }
  template <class... A> void clearDisplay(const A &...a) { tell("clearDisplay", a...); }
  template <class... A> void setLed(const A &...a) { tell("setLed", a...); }
  template <class... A> void setRow(const A &...a) { tell("setRow", a...); }
  template <class... A> void setColumn(const A &...a) { tell("setColumn", a...); }
};
