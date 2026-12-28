// WiFi: conectarea la rețea e simulată, traficul TCP e real și trece prin calculator.
#pragma once
#include "sim_bridge.h"
#include <sys/time.h>
#include <time.h>
typedef enum { WL_IDLE_STATUS = 0, WL_NO_SSID_AVAIL = 1, WL_SCAN_COMPLETED = 2, WL_CONNECTED = 3, WL_CONNECT_FAILED = 4, WL_CONNECTION_LOST = 5, WL_DISCONNECTED = 6 } wl_status_t;
#define WIFI_OFF 0
#define WIFI_STA 1
#define WIFI_AP 2
#define WIFI_AP_STA 3
class WiFiSim : public sb::Obj {
 public:
  WiFiSim() : Obj("WiFi") {}
  bool mode(int) { return true; }
  wl_status_t begin(const String &s, const String &p = "") { tell("begin", s, p); return WL_DISCONNECTED; }
  wl_status_t status() { return (wl_status_t)get<int>("status"); } bool isConnected() { return status() == WL_CONNECTED; }
  bool disconnect(bool = false, bool = false) { tell("disconnect"); return true; } bool reconnect() { tell("reconnect"); return true; }
  void setSleep(bool) {} void setAutoReconnect(bool) {} void persistent(bool) {} bool setHostname(const char *) { return true; } bool config(IPAddress, IPAddress, IPAddress, IPAddress = IPAddress(), IPAddress = IPAddress()) { return true; }
  IPAddress localIP() { return status() == WL_CONNECTED ? IPAddress(192, 168, 1, 50) : IPAddress(0, 0, 0, 0); } IPAddress gatewayIP() { return IPAddress(192, 168, 1, 1); } IPAddress subnetMask() { return IPAddress(255, 255, 255, 0); }
  String SSID() { return get<String>("SSID"); } String SSID(int i) { return get<String>("SSID", i); } int RSSI() { return get<int>("RSSI"); } int RSSI(int i) { return get<int>("RSSI", i); }
  int scanNetworks() { return get<int>("scanNetworks"); } void scanDelete() {} int encryptionType(int) { return 3; } int channel() { return 6; }
  String macAddress() { return "24:6F:28:00:00:01"; }
  int waitForConnectResult() { for (int i = 0; i < 100 && !isConnected(); i++) delay(100); return status(); }
  bool softAP(const String &s, const String & = "") { tell("softAP", s); return true; } IPAddress softAPIP() { return IPAddress(192, 168, 4, 1); } int softAPgetStationNum() { return 1; } bool softAPdisconnect(bool = false) { return true; }
  using Obj::get;
};
inline WiFiSim WiFi;
class WiFiClient : public Client {
 protected:
  int h = -1; bool tls = false; uint8_t b[512]; size_t n = 0, i = 0; uint32_t at = 0;
  template <class T, class... A> static T net(const char *m, const A &...a) { String s = "\t0\tnet."; s += m; sb::args(s, a...); return sb::conv<T>(sb::ask(s)); }
  void fill() { if (i < n || h < 0) return; if (at && millis() - at < 5) return; at = millis() | 1; String r = net<String>("take", h, (int)sizeof b); n = min((size_t)r.length(), sizeof b); memcpy(b, r.c_str(), n); i = 0; if (n) at = 0; }
 public:
  WiFiClient(int x = -1) : h(x) {}
  int connect(const char *host, uint16_t port) override { stop(); h = net<int>("open", host, (int)port, tls); return h >= 0; }
  int connect(const char *host, uint16_t port, int32_t) { return connect(host, port); }
  int connect(IPAddress ip, uint16_t port) override { return connect(ip.toString().c_str(), port); }
  size_t write(uint8_t c) override { return write(&c, 1); }
  size_t write(const uint8_t *p, size_t k) override { if (h < 0) return 0; size_t s = 0; while (s < k) { size_t m = min((size_t)1000, k - s); if (!net<int>("write", h, sb::Blob{p + s, m})) break; s += m; } return s; }
  using Print::write;
  int available() override { fill(); return n - i; } int read() override { fill(); return i < n ? b[i++] : -1; } int peek() override { fill(); return i < n ? b[i] : -1; }
  int read(uint8_t *p, size_t k) override { size_t s = 0; while (s < k) { int c = read(); if (c < 0) break; p[s++] = c; } return s ? (int)s : -1; }
  void flush() override {} void stop() override { if (h >= 0) net<int>("close", h); h = -1; n = i = 0; }
  uint8_t connected() override { if (h < 0) return 0; if (i < n) return 1; return net<int>("alive", h); } operator bool() override { return h >= 0; }
  void setNoDelay(bool) {} int setTimeout(uint32_t t) { Stream::setTimeout(t); return 0; } IPAddress remoteIP() { return IPAddress(127, 0, 0, 1); }
};
class WiFiClientSecure : public WiFiClient { public: WiFiClientSecure() { tls = true; } void setInsecure() {} void setCACert(const char *) {} void setCertificate(const char *) {} void setPrivateKey(const char *) {} void setHandshakeTimeout(unsigned long) {} };
class WiFiServer {
  int port;
 public:
  WiFiServer(int p = 80) : port(p) {} void begin(int p = 0) { if (p) port = p; String s = "\t0\tnet.listen"; sb::args(s, port); sb::ask(s); } void setNoDelay(bool) {} void end() {} void stop() {}
  WiFiClient available() { String s = "\t0\tnet.accept"; return WiFiClient(sb::conv<int>(sb::ask(s))); } WiFiClient accept() { return available(); } bool hasClient() { String s = "\t0\tnet.pending"; return sb::conv<int>(sb::ask(s)); }
};
typedef WiFiClient NetworkClient; typedef WiFiClientSecure NetworkClientSecure; typedef WiFiServer NetworkServer;
// ora exactă vine de la calculator
inline void simConfigTime(long gmt, int dst, const char * = 0, const char * = 0, const char * = 0) { String s = "\t0\tnow"; timeval t = {(time_t)sb::conv<unsigned long>(sb::ask(s)), 0}; settimeofday(&t, 0); char z[24]; long o = -(gmt + dst); snprintf(z, sizeof z, "SIM%ld:%02ld", o / 3600, labs(o) / 60 % 60); setenv("TZ", z, 1); tzset(); }
inline void simConfigTzTime(const char *tz, const char * = 0, const char * = 0, const char * = 0) { simConfigTime(0, 0); setenv("TZ", tz, 1); tzset(); }
#define configTime simConfigTime
#define configTzTime simConfigTzTime
