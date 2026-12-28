// Generat din catalogul simulatorului.
#pragma once
#include "sim_bridge.h"
class SPIClass : public sb::Obj { public: SPIClass(int = 0) : Obj("SPI") {} void begin(int c = 18, int i = 19, int o = 23, int s = 5) { tell("pins", c, i, o); } uint8_t transfer(uint8_t) { return 0; } };
inline SPIClass SPI;
