// Generat din catalogul simulatorului.
#pragma once
#include "sim_bridge.h"
#include <Wire.h>
class BH1750 : public sb::Obj {
 public:
  template <class... A> BH1750(const A &...a) : sb::Obj("BH1750", a...) {}
  template <class... A> bool begin(const A &...a) { return get<bool>("begin", a...); }
  template <class... A> float readLightLevel(const A &...a) { return get<float>("readLightLevel", a...); }
};
