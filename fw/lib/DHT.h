// Generat din catalogul simulatorului.
#pragma once
#include "sim_bridge.h"
#ifndef DHT11
#define DHT11 11
#endif
#ifndef DHT22
#define DHT22 22
#endif
#ifndef DHT21
#define DHT21 21
#endif
class DHT : public sb::Obj {
 public:
  template <class... A> DHT(const A &...a) : sb::Obj("DHT", a...) {}
  template <class... A> void begin(const A &...a) { tell("begin", a...); }
  template <class... A> float readTemperature(const A &...a) { return get<float>("readTemperature", a...); }
  template <class... A> float readHumidity(const A &...a) { return get<float>("readHumidity", a...); }
};
