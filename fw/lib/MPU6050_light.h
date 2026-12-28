// Generat din catalogul simulatorului.
#pragma once
#include "sim_bridge.h"
#include <Wire.h>
class MPU6050 : public sb::Obj {
 public:
  template <class... A> MPU6050(const A &...a) : sb::Obj("MPU6050", a...) {}
  template <class... A> uint8_t begin(const A &...a) { return get<uint8_t>("begin", a...); }
  template <class... A> void calcOffsets(const A &...a) { tell("calcOffsets", a...); }
  template <class... A> void update(const A &...a) { tell("update", a...); }
  template <class... A> float getAngleX(const A &...a) { return get<float>("getAngleX", a...); }
  template <class... A> float getAngleY(const A &...a) { return get<float>("getAngleY", a...); }
  template <class... A> float getAngleZ(const A &...a) { return get<float>("getAngleZ", a...); }
  template <class... A> float getAccX(const A &...a) { return get<float>("getAccX", a...); }
  template <class... A> float getAccY(const A &...a) { return get<float>("getAccY", a...); }
  template <class... A> float getAccZ(const A &...a) { return get<float>("getAccZ", a...); }
  template <class... A> float getGyroX(const A &...a) { return get<float>("getGyroX", a...); }
  template <class... A> float getGyroY(const A &...a) { return get<float>("getGyroY", a...); }
  template <class... A> float getGyroZ(const A &...a) { return get<float>("getGyroZ", a...); }
  template <class... A> float getTemp(const A &...a) { return get<float>("getTemp", a...); }
};
