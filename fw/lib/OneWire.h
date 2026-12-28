// Generat din catalogul simulatorului.
#pragma once
#include "sim_bridge.h"
class OneWire : public sb::Obj {
 public:
  template <class... A> OneWire(const A &...a) : sb::Obj("OneWire", a...) {}
  template <class... A> int reset(const A &...a) { return get<int>("reset", a...); }
};
