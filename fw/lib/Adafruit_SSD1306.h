// Generat din catalogul simulatorului.
#pragma once
#include "sim_bridge.h"
#include <Wire.h>
#ifndef SSD1306_WHITE
#define SSD1306_WHITE 1
#endif
#ifndef SSD1306_BLACK
#define SSD1306_BLACK 0
#endif
#ifndef SSD1306_INVERSE
#define SSD1306_INVERSE 2
#endif
#ifndef WHITE
#define WHITE 1
#endif
#ifndef BLACK
#define BLACK 0
#endif
#ifndef INVERSE
#define INVERSE 2
#endif
#ifndef SSD1306_SWITCHCAPVCC
#define SSD1306_SWITCHCAPVCC 2
#endif
class Adafruit_SSD1306 : public sb::Out {
 public:
  template <class... A> Adafruit_SSD1306(const A &...a) : sb::Out("Adafruit_SSD1306", a...) {}
  template <class... A> bool begin(const A &...a) { return get<bool>("begin", a...); }
  template <class... A> void clearDisplay(const A &...a) { tell("clearDisplay", a...); }
  template <class... A> void display(const A &...a) { tell("display", a...); }
  template <class... A> void setTextSize(const A &...a) { tell("setTextSize", a...); }
  template <class... A> void setTextColor(const A &...a) { tell("setTextColor", a...); }
  template <class... A> void setCursor(const A &...a) { tell("setCursor", a...); }
  template <class... A> void setTextWrap(const A &...a) { tell("setTextWrap", a...); }
  template <class... A> void invertDisplay(const A &...a) { tell("invertDisplay", a...); }
  template <class... A> int width(const A &...a) { return get<int>("width", a...); }
  template <class... A> int height(const A &...a) { return get<int>("height", a...); }
  template <class... A> void drawPixel(const A &...a) { tell("drawPixel", a...); }
  template <class... A> void drawLine(const A &...a) { tell("drawLine", a...); }
  template <class... A> void fillScreen(const A &...a) { tell("fillScreen", a...); }
  template <class... A> void drawFastHLine(const A &...a) { tell("drawFastHLine", a...); }
  template <class... A> void drawFastVLine(const A &...a) { tell("drawFastVLine", a...); }
  template <class... A> void fillRect(const A &...a) { tell("fillRect", a...); }
  template <class... A> void drawRect(const A &...a) { tell("drawRect", a...); }
  template <class... A> void drawRoundRect(const A &...a) { tell("drawRoundRect", a...); }
  template <class... A> void drawCircle(const A &...a) { tell("drawCircle", a...); }
  template <class... A> void fillCircle(const A &...a) { tell("fillCircle", a...); }
  template <class... A> void drawTriangle(const A &...a) { tell("drawTriangle", a...); }
  void drawBitmap(int x, int y, const uint8_t *p, int w, int h, int c) { tell("drawBitmap", x, y, sb::Blob{p, (size_t)((w + 7) / 8 * h)}, w, h, c); }
};
