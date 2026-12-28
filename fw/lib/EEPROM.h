// Generat din catalogul simulatorului.
#pragma once
#include "sim_bridge.h"
class EEPROMSim : public sb::Obj { public: EEPROMSim() : Obj("EEPROM") {} bool begin(int = 0) { return true; } bool commit() { return true; } int length() { return 1024; } uint8_t read(int a) { return get<int>("read", a); } void write(int a, uint8_t v) { tell("update", a, v); } void update(int a, uint8_t v) { tell("update", a, v); }
  template <class T> T &get(int a, T &v) { for (size_t i = 0; i < sizeof(T); i++) ((uint8_t *)&v)[i] = read(a + i); return v; } template <class T> const T &put(int a, const T &v) { for (size_t i = 0; i < sizeof(T); i++) update(a + i, ((const uint8_t *)&v)[i]); return v; } using sb::Obj::get; };
inline EEPROMSim EEPROM;
