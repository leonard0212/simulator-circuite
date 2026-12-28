// Generat din catalogul simulatorului.
#pragma once
#include "sim_bridge.h"
#define makeKeymap(x) ((char *)x)
class Keypad : public sb::Obj { public: Keypad(const char *k, const byte *r, const byte *c, byte R, byte C) : Obj("Keypad", sb::Blob{k, (size_t)(R * C)}, sb::Blob{r, R}, sb::Blob{c, C}, (int)R, (int)C) {} char getKey() { return (char)get<int>("getKey"); } bool isPressed(char k) { return get<bool>("isPressed", k); } void setDebounceTime(unsigned) {} };
#ifndef NO_KEY
#define NO_KEY 0
#endif
