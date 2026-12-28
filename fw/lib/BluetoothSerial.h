#pragma once
#include "sim_bridge.h"
class BluetoothSerial : public Stream {
  sb::Obj o; String buf; uint32_t at = 0; void fill() { if (buf.length() || (at && millis() - at < 20)) return; at = millis() | 1; buf = o.get<String>("take"); }
 public:
  BluetoothSerial() : o("BluetoothSerial") {} bool begin(const String &n = "ESP32", bool = false) { o.tell("begin", n); return true; } void end() {} bool hasClient() { return o.get<int>("client"); } bool connected(int = 0) { return hasClient(); }
  int available() override { fill(); return buf.length(); } int read() override { fill(); if (!buf.length()) return -1; int c = (uint8_t)buf[0]; buf.remove(0, 1); return c; } int peek() override { fill(); return buf.length() ? (uint8_t)buf[0] : -1; } void flush() override {}
  using Print::write; size_t write(uint8_t c) override { return write(&c, 1); } size_t write(const uint8_t *b, size_t n) override { String s((const char *)b, n); o.tell("print", s); return n; }
};
