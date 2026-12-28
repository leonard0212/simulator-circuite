// Generat din catalogul simulatorului.
#pragma once
#include "sim_bridge.h"
class AccelStepper : public sb::Obj {
 public:
  template <class... A> AccelStepper(const A &...a) : sb::Obj("AccelStepper", a...) {}
  template <class... A> void setMaxSpeed(const A &...a) { tell("setMaxSpeed", a...); }
  template <class... A> void setSpeed(const A &...a) { tell("setSpeed", a...); }
  template <class... A> void setAcceleration(const A &...a) { tell("setAcceleration", a...); }
  template <class... A> void moveTo(const A &...a) { tell("moveTo", a...); }
  template <class... A> void move(const A &...a) { tell("move", a...); }
  template <class... A> bool run(const A &...a) { return get<bool>("run", a...); }
  template <class... A> long distanceToGo(const A &...a) { return get<long>("distanceToGo", a...); }
  template <class... A> long currentPosition(const A &...a) { return get<long>("currentPosition", a...); }
  template <class... A> void setCurrentPosition(const A &...a) { tell("setCurrentPosition", a...); }
  template <class... A> void runToPosition(const A &...a) { delay(get<unsigned long>("runToPosition", a...)); }
};
