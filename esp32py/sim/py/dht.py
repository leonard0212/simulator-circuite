import _simb


class DHTBase:
    T = 22

    def __init__(self, pin):
        self.o = _simb.new("DHT", pin.n, self.T)
        self.t = self.h = 0

    def measure(self):
        t, h = _simb.ask(self.o, "readTemperature"), _simb.ask(self.o, "readHumidity")
        if t == b"nan" or h == b"nan" or not t:
            raise OSError(116)
        self.t, self.h = float(t), float(h)

    def temperature(self):
        return self.t

    def humidity(self):
        return self.h


class DHT11(DHTBase):
    T = 11


class DHT22(DHTBase):
    pass
