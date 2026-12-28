// Generat din catalogul simulatorului.
#pragma once
#include "sim_bridge.h"
class MAX6675 : public sb::Obj {
 public:
  template <class... A> MAX6675(const A &...a) : sb::Obj("MAX6675", a...) {}
  template <class... A> float readCelsius(const A &...a) { return get<float>("readCelsius", a...); }
  template <class... A> float readFahrenheit(const A &...a) { return get<float>("readFahrenheit", a...); }
};
