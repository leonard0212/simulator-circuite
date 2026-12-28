// Generat din catalogul simulatorului.
#pragma once
#include "sim_bridge.h"
#include <Wire.h>
class Adafruit_BMP280 : public sb::Obj {
 public:
  template <class... A> Adafruit_BMP280(const A &...a) : sb::Obj("Adafruit_BMP280", a...) {}
  template <class... A> bool begin(const A &...a) { return get<bool>("begin", a...); }
  template <class... A> float readTemperature(const A &...a) { return get<float>("readTemperature", a...); }
  template <class... A> float readPressure(const A &...a) { return get<float>("readPressure", a...); }
  template <class... A> float readAltitude(const A &...a) { return get<float>("readAltitude", a...); }
};
