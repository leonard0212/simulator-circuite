// Inclus automat înaintea fiecărui program.
#pragma once
#include <Arduino.h>
#include "sim_bridge.h"
#if CONFIG_IDF_TARGET_ESP32S3
#define SIM_S3 1
#else
#define SIM_S3 0
#endif
#ifndef LED_BUILTIN
#define LED_BUILTIN 2
#endif
class SoftwareSerial : public Stream { public: sb::Obj o; int rx, tx; int pk = -1; SoftwareSerial(int r, int t, bool = false) : o("SoftwareSerial", r, t), rx(r), tx(t) {} void begin(unsigned long, int = 0, int r = -1, int t = -1) { if (r >= 0) { rx = r; tx = t; } o.tell("pins", rx, tx); } void end() {} void listen() {} using Print::write; size_t write(uint8_t c) override { return write(&c, 1); }
  size_t write(const uint8_t *b, size_t n) override { String s((const char *)b, n); o.tell("print", s); return n; } int available() override { return pk >= 0 ? 1 : buf.length() ? (int)buf.length() : (fill(), (int)buf.length()); } int read() override { if (!buf.length()) fill(); if (!buf.length()) return -1; int c = (uint8_t)buf[0]; buf.remove(0, 1); return c; } int peek() override { if (!buf.length()) fill(); return buf.length() ? (uint8_t)buf[0] : -1; } void flush() override {}
 private: String buf; uint32_t at = 0; void fill() { if (at && millis() - at < 15) return; at = millis(); if (!at) at = 1; buf = o.get<String>("take"); } };
#define HardwareSerial SimUart
#define Serial1 SimSerial1
#define Serial2 SimSerial2
class SimUart : public SoftwareSerial { public: SimUart(int n) : SoftwareSerial(n == 2 ? 16 : SIM_S3 ? 15 : 9, n == 2 ? 17 : SIM_S3 ? 16 : 10) {} };
inline SimUart Serial1(1), Serial2(2);
