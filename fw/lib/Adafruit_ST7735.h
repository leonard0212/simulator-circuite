// Generat din catalogul simulatorului.
#pragma once
#include "sim_bridge.h"
#include <SPI.h>
#ifndef ST77XX_BLACK
#define ST77XX_BLACK 0
#endif
#ifndef ST77XX_WHITE
#define ST77XX_WHITE 65535
#endif
#ifndef ST77XX_RED
#define ST77XX_RED 63488
#endif
#ifndef ST77XX_GREEN
#define ST77XX_GREEN 2016
#endif
#ifndef ST77XX_BLUE
#define ST77XX_BLUE 31
#endif
#ifndef ST77XX_CYAN
#define ST77XX_CYAN 2047
#endif
#ifndef ST77XX_MAGENTA
#define ST77XX_MAGENTA 63519
#endif
#ifndef ST77XX_YELLOW
#define ST77XX_YELLOW 65504
#endif
#ifndef ST77XX_ORANGE
#define ST77XX_ORANGE 64512
#endif
#ifndef ST7735_BLACK
#define ST7735_BLACK 0
#endif
#ifndef ST7735_WHITE
#define ST7735_WHITE 65535
#endif
#ifndef ST7735_RED
#define ST7735_RED 63488
#endif
#ifndef ST7735_GREEN
#define ST7735_GREEN 2016
#endif
#ifndef ST7735_BLUE
#define ST7735_BLUE 31
#endif
#ifndef ST7735_CYAN
#define ST7735_CYAN 2047
#endif
#ifndef ST7735_MAGENTA
#define ST7735_MAGENTA 63519
#endif
#ifndef ST7735_YELLOW
#define ST7735_YELLOW 65504
#endif
#ifndef ST7735_ORANGE
#define ST7735_ORANGE 64512
#endif
#ifndef INITR_BLACKTAB
#define INITR_BLACKTAB 2
#endif
#ifndef INITR_GREENTAB
#define INITR_GREENTAB 0
#endif
#ifndef INITR_REDTAB
#define INITR_REDTAB 1
#endif
class Adafruit_ST7735 : public sb::Out {
 public:
  template <class... A> Adafruit_ST7735(const A &...a) : sb::Out("Adafruit_ST7735", a...) {}
  template <class... A> void begin(const A &...a) { tell("begin", a...); }
  template <class... A> void initR(const A &...a) { tell("initR", a...); }
  template <class... A> void init(const A &...a) { tell("init", a...); }
  template <class... A> void setRotation(const A &...a) { tell("setRotation", a...); }
  template <class... A> void invertDisplay(const A &...a) { tell("invertDisplay", a...); }
  template <class... A> int width(const A &...a) { return get<int>("width", a...); }
  template <class... A> int height(const A &...a) { return get<int>("height", a...); }
  template <class... A> void setTextSize(const A &...a) { tell("setTextSize", a...); }
  template <class... A> void setTextColor(const A &...a) { tell("setTextColor", a...); }
  template <class... A> void setCursor(const A &...a) { tell("setCursor", a...); }
  template <class... A> void setTextWrap(const A &...a) { tell("setTextWrap", a...); }
  uint16_t color565(uint8_t r, uint8_t g, uint8_t b) { return (r & 0xF8) << 8 | (g & 0xFC) << 3 | b >> 3; }
  template <class... A> void fillScreen(const A &...a) { tell("fillScreen", a...); }
  template <class... A> void drawPixel(const A &...a) { tell("drawPixel", a...); }
  template <class... A> void drawLine(const A &...a) { tell("drawLine", a...); }
  template <class... A> void drawFastHLine(const A &...a) { tell("drawFastHLine", a...); }
  template <class... A> void drawFastVLine(const A &...a) { tell("drawFastVLine", a...); }
  template <class... A> void fillRect(const A &...a) { tell("fillRect", a...); }
  template <class... A> void drawRect(const A &...a) { tell("drawRect", a...); }
  template <class... A> void fillRoundRect(const A &...a) { tell("fillRoundRect", a...); }
  template <class... A> void drawCircle(const A &...a) { tell("drawCircle", a...); }
  template <class... A> void fillCircle(const A &...a) { tell("fillCircle", a...); }
  template <class... A> void drawTriangle(const A &...a) { tell("drawTriangle", a...); }
  template <class... A> void fillTriangle(const A &...a) { tell("fillTriangle", a...); }
};
