# Rețeaua simulată: conectarea la „Atelier”, „Laborator” sau „Vecinii”; internetul e cel al calculatorului
import _simb, time
from unetwork import *

STA_IF, AP_IF = 0, 1
_o = None


def _w():
    global _o
    if _o is None:
        _o = _simb.new("WiFi")
    return _o


class WLAN:
    IF_STA, IF_AP = 0, 1
    _a = [False, False]

    def __init__(self, iface=0):
        self.i = iface

    def active(self, v=None):
        if v is not None:
            WLAN._a[self.i] = bool(v)
        return WLAN._a[self.i]

    def connect(self, ssid=None, key=None, **k):
        if not WLAN._a[0]:
            raise OSError("Wifi Not Started")
        _simb.call(_w(), "begin", ssid, key or "")

    def disconnect(self):
        _simb.call(_w(), "disconnect")

    def isconnected(self):
        return self.i == 0 and _o is not None and _simb.num(_o, "status") == 3

    def status(self, what=None):
        if what == "rssi":
            return _simb.num(_w(), "RSSI")
        return 1010 if self.isconnected() else 1001

    def scan(self):
        w, l = _w(), []
        for i in range(_simb.num(w, "scanNetworks")):
            l.append((_simb.ask(w, "SSID", i), b"\x02\x00\x00\x00\x00" + bytes((i,)), 1 + 5 * i, _simb.num(w, "RSSI", i), 3, False))
        time.sleep_ms(800)
        return l

    def ifconfig(self, v=None):
        if self.i:
            return ("192.168.4.1", "255.255.255.0", "192.168.4.1", "192.168.4.1")
        return ("192.168.1.50", "255.255.255.0", "192.168.1.1", "192.168.1.1") if self.isconnected() else ("0.0.0.0",) * 4

    def ipconfig(self, k):
        c = self.ifconfig()
        return (c[0], c[1]) if k == "addr4" else c[2]

    def config(self, *a, **k):
        if "ssid" in k or "essid" in k:
            _simb.call(_w(), "softAP", k.get("ssid") or k.get("essid"))
        if a:
            return {"mac": b"\x24\x0a\xc4\x00\x01\x02", "hostname": "esp32-sim", "ssid": _simb.ask(_w(), "SSID").decode(), "channel": 6}.get(a[0])
