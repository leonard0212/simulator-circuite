// Generat din catalogul simulatorului.
#pragma once
#include "sim_bridge.h"
#include <SPI.h>
#define FILE_READ "r"
#define FILE_WRITE "w"
#define FILE_APPEND "a"
class File : public Print { public: int h = 0; File(int x = 0) : h(x) {} operator bool() const { return h > 0; } using Print::write; size_t write(uint8_t c) override { return write(&c, 1); }
  template <class T, class... A> T q(const char *m, const A &...a) { String s = "\t0\tFile."; s += m; sb::args(s, h, a...); return sb::conv<T>(sb::ask(s)); }
  size_t write(const uint8_t *b, size_t n) override { String s = "C\t0\tFile.print\ti"; s += h; s += "\ts"; sb::esc(s, (const char *)b, n); sb::send(s); return n; } void close() { h = 0; } void flush() {} int available() { return q<int>("available"); } int read() { return q<int>("read"); } String readStringUntil(char c) { return q<String>("readStringUntil", c); } size_t size() { return q<long>("size"); } };
class SDSim : public sb::Obj { public: SDSim() : Obj("SD") {} template <class... A> bool begin(int cs = 5, const A &...) { return get<bool>("begin", cs); } File open(const String &n, const char *m = FILE_READ) { return File(get<int>("open", n, m[0] == 'w' ? 2 : m[0] == 'a' ? 1 : 0)); } bool exists(const String &n) { return get<bool>("exists", n); } bool remove(const String &n) { return get<bool>("remove", n); } };
inline SDSim SD;
