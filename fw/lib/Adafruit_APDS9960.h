// Generat din catalogul simulatorului.
#pragma once
#include "sim_bridge.h"
#include <Wire.h>
#ifndef APDS9960_UP
#define APDS9960_UP 1
#endif
#ifndef APDS9960_DOWN
#define APDS9960_DOWN 2
#endif
#ifndef APDS9960_LEFT
#define APDS9960_LEFT 3
#endif
#ifndef APDS9960_RIGHT
#define APDS9960_RIGHT 4
#endif
class Adafruit_APDS9960 : public sb::Obj {
 public:
  template <class... A> Adafruit_APDS9960(const A &...a) : sb::Obj("Adafruit_APDS9960", a...) {}
  template <class... A> bool begin(const A &...a) { return get<bool>("begin", a...); }
  template <class... A> void enableProximity(const A &...a) { tell("enableProximity", a...); }
  template <class... A> void enableGesture(const A &...a) { tell("enableGesture", a...); }
  template <class... A> bool gestureValid(const A &...a) { return get<bool>("gestureValid", a...); }
  template <class... A> int readGesture(const A &...a) { return get<int>("readGesture", a...); }
};
