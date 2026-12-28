// Generat din catalogul simulatorului.
#pragma once
#include "sim_bridge.h"
#include <Wire.h>
class VL53L0X : public sb::Obj {
 public:
  template <class... A> VL53L0X(const A &...a) : sb::Obj("VL53L0X", a...) {}
  template <class... A> bool init(const A &...a) { return get<bool>("init", a...); }
  template <class... A> void setTimeout(const A &...a) { tell("setTimeout", a...); }
  template <class... A> void startContinuous(const A &...a) { tell("startContinuous", a...); }
  template <class... A> unsigned readRangeContinuousMillimeters(const A &...a) { return get<unsigned>("readRangeContinuousMillimeters", a...); }
  template <class... A> unsigned readRangeSingleMillimeters(const A &...a) { return get<unsigned>("readRangeSingleMillimeters", a...); }
  template <class... A> bool timeoutOccurred(const A &...a) { return get<bool>("timeoutOccurred", a...); }
};
