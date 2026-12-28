// Generat din catalogul simulatorului.
#pragma once
#include "sim_bridge.h"
class TinyGPSPlus : public sb::Obj {
 public:
  template <class... A> TinyGPSPlus(const A &...a) : sb::Obj("TinyGPSPlus", a...) {}
  template <class... A> bool encode(const A &...a) { return get<bool>("encode", a...); }
  struct { sb::Obj *o; template <class... A> float lat(const A &...a) { return o->get<float>("location.lat", a...); } template <class... A> float lng(const A &...a) { return o->get<float>("location.lng", a...); } template <class... A> bool isValid(const A &...a) { return o->get<bool>("location.isValid", a...); } template <class... A> bool isUpdated(const A &...a) { return o->get<bool>("location.isUpdated", a...); } } location{this};
  struct { sb::Obj *o; template <class... A> int value(const A &...a) { return o->get<int>("satellites.value", a...); } } satellites{this};
  struct { sb::Obj *o; template <class... A> float meters(const A &...a) { return o->get<float>("altitude.meters", a...); } } altitude{this};
  struct { sb::Obj *o; template <class... A> int hour(const A &...a) { return o->get<int>("time.hour", a...); } template <class... A> int minute(const A &...a) { return o->get<int>("time.minute", a...); } template <class... A> int second(const A &...a) { return o->get<int>("time.second", a...); } } time{this};
};
