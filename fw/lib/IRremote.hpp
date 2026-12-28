// Generat din catalogul simulatorului.
#pragma once
#include "sim_bridge.h"
struct IRData { uint16_t address, command; uint8_t flags; uint32_t decodedRawData; };
class IRrecvSim : public sb::Obj { public: IRData decodedIRData = {}; IRrecvSim() : Obj("IrReceiver") {} template <class... A> void begin(const A &...a) { tell("begin", a...); } void enableIRIn() { tell("enableIRIn"); } bool decode() { if (!get<bool>("decode")) return false; decodedIRData.command = get<int>(".decodedIRData.command"); decodedIRData.address = get<int>(".decodedIRData.address"); return true; } void resume() { tell("resume"); } };
inline IRrecvSim IrReceiver;
#ifndef ENABLE_LED_FEEDBACK
#define ENABLE_LED_FEEDBACK 1
#endif
#ifndef DISABLE_LED_FEEDBACK
#define DISABLE_LED_FEEDBACK 0
#endif
