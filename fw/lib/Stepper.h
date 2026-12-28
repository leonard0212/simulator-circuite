// Generat din catalogul simulatorului.
#pragma once
#include "sim_bridge.h"
class Stepper : public sb::Obj {
 public:
  template <class... A> Stepper(const A &...a) : sb::Obj("Stepper", a...) {}
  template <class... A> void setSpeed(const A &...a) { tell("setSpeed", a...); }
  template <class... A> void step(const A &...a) { delay(get<unsigned long>("step", a...)); }
};
