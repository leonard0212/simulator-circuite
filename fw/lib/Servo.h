// Generat din catalogul simulatorului.
#pragma once
#include "sim_bridge.h"
class Servo : public sb::Obj {
 public:
  template <class... A> Servo(const A &...a) : sb::Obj("Servo", a...) {}
  template <class... A> int attach(const A &...a) { return get<int>("attach", a...); }
  template <class... A> void write(const A &...a) { tell("write", a...); }
  template <class... A> void writeMicroseconds(const A &...a) { tell("writeMicroseconds", a...); }
  template <class... A> int read(const A &...a) { return get<int>("read", a...); }
  template <class... A> bool attached(const A &...a) { return get<bool>("attached", a...); }
  template <class... A> void detach(const A &...a) { tell("detach", a...); }
};
