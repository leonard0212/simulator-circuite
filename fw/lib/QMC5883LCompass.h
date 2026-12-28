// Generat din catalogul simulatorului.
#pragma once
#include "sim_bridge.h"
#include <Wire.h>
class QMC5883LCompass : public sb::Obj {
 public:
  template <class... A> QMC5883LCompass(const A &...a) : sb::Obj("QMC5883LCompass", a...) {}
  template <class... A> void init(const A &...a) { tell("init", a...); }
  template <class... A> void read(const A &...a) { tell("read", a...); }
  template <class... A> int getAzimuth(const A &...a) { return get<int>("getAzimuth", a...); }
};
