// Generat din catalogul simulatorului.
#pragma once
#include "sim_bridge.h"
#include <Wire.h>
class DateTime { uint32_t t; tm g() const { time_t x = t; tm r; gmtime_r(&x, &r); return r; } static uint32_t mk(int y, int m, int d, int h, int i, int s) { tm r = {}; r.tm_year = y - 1900; r.tm_mon = m - 1; r.tm_mday = d; int a = (14 - m) / 12, Y = y + 4800 - a, M = m + 12 * a - 3; long j = d + (153 * M + 2) / 5 + 365L * Y + Y / 4 - Y / 100 + Y / 400 - 32045; return (uint32_t)((j - 2440588) * 86400L + h * 3600L + i * 60 + s); }
 public:
  DateTime(uint32_t u = 0) : t(u) {} DateTime(int y, int m, int d, int h = 0, int i = 0, int s = 0) : t(mk(y, m, d, h, i, s)) {}
  DateTime(const char *d, const char *h) { int dd = 1, y = 2026, H = 0, M = 0, S = 0; char mo[4] = ""; sscanf(d, "%3s %d %d", mo, &dd, &y); sscanf(h, "%d:%d:%d", &H, &M, &S); const char *l = "JanFebMarAprMayJunJulAugSepOctNovDec", *q = strstr(l, mo); t = mk(y, q ? (q - l) / 3 + 1 : 1, dd, H, M, S); }
  DateTime(const __FlashStringHelper *d, const __FlashStringHelper *h) : DateTime((const char *)d, (const char *)h) {}
  int year() const { return g().tm_year + 1900; } int month() const { return g().tm_mon + 1; } int day() const { return g().tm_mday; } int hour() const { return g().tm_hour; } int minute() const { return g().tm_min; } int second() const { return g().tm_sec; } int dayOfTheWeek() const { return g().tm_wday; } uint32_t unixtime() const { return t; }
};
namespace sb { inline void put(String &s, const DateTime &d) { s += "\td"; s += (unsigned long)d.unixtime(); } }
class RTC_DS3231 : public sb::Obj {
 public:
  template <class... A> RTC_DS3231(const A &...a) : sb::Obj("RTC_DS3231", a...) {}
  template <class... A> bool begin(const A &...a) { return get<bool>("begin", a...); }
  template <class... A> bool lostPower(const A &...a) { return get<bool>("lostPower", a...); }
  template <class... A> void adjust(const A &...a) { tell("adjust", a...); }
  template <class... A> DateTime now(const A &...a) { return DateTime((uint32_t)get<unsigned long>("now", a...)); }
  template <class... A> float getTemperature(const A &...a) { return get<float>("getTemperature", a...); }
};
typedef RTC_DS3231 RTC_DS1307;
