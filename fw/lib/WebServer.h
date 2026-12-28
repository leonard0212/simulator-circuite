// Server web pe placă. Pagina se deschide în browser la adresa arătată de simulator.
#pragma once
#include <WiFi.h>
#include <functional>
#include <vector>
#ifndef HTTP_GET
enum HTTPMethod { HTTP_ANY, HTTP_GET, HTTP_POST, HTTP_PUT, HTTP_DELETE };
#endif
class WebServer {
 public:
  typedef std::function<void()> Fn;
 private:
  struct Route { String u; int m; Fn f; }; struct KV { String k, v; }; WiFiServer srv; WiFiClient c; std::vector<Route> R; std::vector<KV> A, H, X; Fn nf; String u; int m = HTTP_GET; bool sent = false;
  static String dec(const String &s) { String r; for (size_t i = 0; i < s.length(); i++) { if (s[i] == '+') r += ' '; else if (s[i] == '%' && i + 2 < s.length()) { char t[3] = {s[i + 1], s[i + 2], 0}; r += (char)strtol(t, 0, 16); i += 2; } else r += s[i]; } return r; }
  void parse(const String &q) { int i = 0; while (i < (int)q.length()) { int e = q.indexOf('&', i); if (e < 0) e = q.length(); String p = q.substring(i, e); int k = p.indexOf('='); if (p.length()) A.push_back({dec(k < 0 ? p : p.substring(0, k)), k < 0 ? "" : dec(p.substring(k + 1))}); i = e + 1; } }
 public:
  WebServer(int p = 80) : srv(p) {} void begin(int p = 0) { srv.begin(p); } void stop() {} void close() {}
  void on(const String &p, Fn f) { R.push_back({p, HTTP_ANY, f}); } void on(const String &p, int me, Fn f) { R.push_back({p, me, f}); } void onNotFound(Fn f) { nf = f; }
  void handleClient() {
    c = srv.available(); if (!c) return; c.setTimeout(800); String l = c.readStringUntil('\n'); l.trim(); int a = l.indexOf(' '), b = l.indexOf(' ', a + 1); if (a < 0) { c.stop(); return; } String me = l.substring(0, a); u = l.substring(a + 1, b); m = me == "POST" ? HTTP_POST : me == "PUT" ? HTTP_PUT : me == "DELETE" ? HTTP_DELETE : HTTP_GET;
    A.clear(); H.clear(); X.clear(); sent = false; int q = u.indexOf('?'); if (q >= 0) { parse(u.substring(q + 1)); u = u.substring(0, q); } u = dec(u); size_t len = 0; String ct;
    for (;;) { l = c.readStringUntil('\n'); l.trim(); if (!l.length()) break; int k = l.indexOf(':'); String n = l.substring(0, k), v = l.substring(k + 1); v.trim(); if (n.equalsIgnoreCase("Content-Length")) len = v.toInt(); if (n.equalsIgnoreCase("Content-Type")) ct = v; H.push_back({n, v}); }
    if (len) { String bd; uint32_t t = millis(); while (bd.length() < len && millis() - t < 2000) { int ch = c.read(); if (ch >= 0) bd += (char)ch; else delay(1); } if (ct.startsWith("application/x-www-form")) parse(bd); A.push_back({"plain", bd}); }
    for (auto &r : R) if (r.u == u && (r.m == HTTP_ANY || r.m == m)) { r.f(); goto end; } if (nf) nf(); else send(404, "text/plain", "Not found: " + u);
  end: c.stop();
  }
  void sendHeader(const String &k, const String &v, bool = false) { X.push_back({k, v}); }
  void send(int code, const char *type = "text/html", const String &body = "") { String h = "HTTP/1.1 " + String(code) + (code == 200 ? " OK" : code == 404 ? " Not Found" : code == 302 || code == 303 ? " Found" : " X") + "\r\nContent-Type: " + type + "\r\nContent-Length: " + String(body.length()) + "\r\nConnection: close\r\n"; for (auto &x : X) h += x.k + ": " + x.v + "\r\n"; c.print(h + "\r\n"); c.write((const uint8_t *)body.c_str(), body.length()); sent = true; }
  void send(int code, const String &type, const String &body) { send(code, type.c_str(), body); } void send_P(int code, const char *type, const char *b) { send(code, type, b); }
  void send_P(int code, const char *type, const char *b, size_t n) { String h = "HTTP/1.1 " + String(code) + " OK\r\nContent-Type: " + type + "\r\nContent-Length: " + String(n) + "\r\nConnection: close\r\n\r\n"; c.print(h); c.write((const uint8_t *)b, n); }
  String uri() { return u; } int method() { return m; } int args() { return A.size(); } String arg(int i) { return i < (int)A.size() ? A[i].v : ""; } String argName(int i) { return i < (int)A.size() ? A[i].k : ""; } String arg(const String &k) { for (auto &a : A) if (a.k == k) return a.v; return ""; } bool hasArg(const String &k) { for (auto &a : A) if (a.k == k) return true; return false; } String header(const String &k) { for (auto &a : H) if (a.k.equalsIgnoreCase(k)) return a.v; return ""; }
  WiFiClient client() { return c; } void enableCORS(bool = true) { sendHeader("Access-Control-Allow-Origin", "*"); }
};
