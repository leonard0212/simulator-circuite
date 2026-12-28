// Generat din catalogul simulatorului.
#pragma once
#include "sim_bridge.h"
#include <Wire.h>
class Adafruit_INA219 : public sb::Obj {
 public:
  template <class... A> Adafruit_INA219(const A &...a) : sb::Obj("Adafruit_INA219", a...) {}
  template <class... A> bool begin(const A &...a) { return get<bool>("begin", a...); }
  template <class... A> float getCurrent_mA(const A &...a) { return get<float>("getCurrent_mA", a...); }
  template <class... A> float getBusVoltage_V(const A &...a) { return get<float>("getBusVoltage_V", a...); }
  template <class... A> float getPower_mW(const A &...a) { return get<float>("getPower_mW", a...); }
  template <class... A> float getShuntVoltage_mV(const A &...a) { return get<float>("getShuntVoltage_mV", a...); }
};
