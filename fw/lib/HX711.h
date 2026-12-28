// Generat din catalogul simulatorului.
#pragma once
#include "sim_bridge.h"
class HX711 : public sb::Obj {
 public:
  template <class... A> HX711(const A &...a) : sb::Obj("HX711", a...) {}
  template <class... A> void begin(const A &...a) { tell("begin", a...); }
  template <class... A> bool is_ready(const A &...a) { return get<bool>("is_ready", a...); }
  template <class... A> long read(const A &...a) { return get<long>("read", a...); }
  template <class... A> long read_average(const A &...a) { return get<long>("read_average", a...); }
  template <class... A> void set_scale(const A &...a) { tell("set_scale", a...); }
  template <class... A> void tare(const A &...a) { tell("tare", a...); }
  template <class... A> void set_offset(const A &...a) { tell("set_offset", a...); }
  template <class... A> float get_units(const A &...a) { return get<float>("get_units", a...); }
};
