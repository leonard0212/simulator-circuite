// Generat din catalogul simulatorului.
#pragma once
#include "sim_bridge.h"
#include <SPI.h>
class MFRC522 : public sb::Obj { public: struct Uid { byte size; byte uidByte[10]; byte sak; } uid = {}; template <class... A> MFRC522(const A &...a) : Obj("MFRC522", a...) {} void PCD_Init() { tell("PCD_Init"); } bool PICC_IsNewCardPresent() { return get<bool>("PICC_IsNewCardPresent"); }
  bool PICC_ReadCardSerial() { if (!get<bool>("PICC_ReadCardSerial")) return false; uid.size = get<int>(".uid.size"); for (int i = 0; i < uid.size && i < 10; i++) uid.uidByte[i] = get<int>(".uid.uidByte", i); return true; } void PICC_HaltA() { tell("PICC_HaltA"); } void PCD_StopCrypto1() { tell("PCD_StopCrypto1"); } };
