#pragma once
#include <WiFi.h>
#define HTTP_CODE_OK 200
class HTTPClient : public sb::Obj {
 public:
  HTTPClient() : Obj("HTTPClient") {} bool begin(const String &u) { tell("begin", u); return u.startsWith("http"); } bool begin(WiFiClient &, const String &u) { return begin(u); }
  void addHeader(const String &k, const String &v) { tell("addHeader", k, v); } void setTimeout(int) {} void setConnectTimeout(int) {} void setReuse(bool) {} void setFollowRedirects(int) {} void setUserAgent(const String &) {} void setAuthorization(const char *, const char *) {}
  int GET() { return get<int>("send", "GET", ""); } int POST(const String &b) { return get<int>("send", "POST", b); } int PUT(const String &b) { return get<int>("send", "PUT", b); } int PATCH(const String &b) { return get<int>("send", "PATCH", b); }
  int POST(const uint8_t *p, size_t n) { for (size_t i = 0; i < n; i += 2000) get<int>("part", sb::Blob{p + i, min((size_t)2000, n - i)}); return get<int>("send", "POST", ""); }
  String getString() { String r; for (int i = 0;; i++) { String p = get<String>("chunk", i); if (!p.length()) break; r += p; } return r; } int getSize() { return get<int>("getSize"); } void end() { tell("end"); } static String errorToString(int c) { return c == -1 ? "connection refused" : String(c); }
};
