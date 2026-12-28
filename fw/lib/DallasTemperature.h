// Generat din catalogul simulatorului.
#pragma once
#include "sim_bridge.h"
#ifndef DEVICE_DISCONNECTED_C
#define DEVICE_DISCONNECTED_C -127
#endif
class DallasTemperature : public sb::Obj {
 public:
  template <class... A> DallasTemperature(const A &...a) : sb::Obj("DallasTemperature", a...) {}
  template <class... A> void begin(const A &...a) { tell("begin", a...); }
  template <class... A> int getDeviceCount(const A &...a) { return get<int>("getDeviceCount", a...); }
  template <class... A> void requestTemperatures(const A &...a) { tell("requestTemperatures", a...); }
  template <class... A> float getTempCByIndex(const A &...a) { return get<float>("getTempCByIndex", a...); }
  template <class... A> float getTempFByIndex(const A &...a) { return get<float>("getTempFByIndex", a...); }
};
