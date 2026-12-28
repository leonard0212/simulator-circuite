import _simb


class DS18X20:
    def __init__(self, ow):
        o = _simb.new("OneWire", ow.pin.n)
        self.p = ow.pin.n

    def scan(self):
        r = _simb.ask(0, "ds", self.p)
        return [bytearray(r[i:i + 8]) for i in range(0, len(r), 8)]

    def convert_temp(self):
        self.t = {bytes(a): _simb.ask(0, "dst", self.p, a) for a in self.scan()}

    def read_temp(self, a):
        v = self.t.get(bytes(a), b"")
        if not v:
            raise OSError(116)
        return float(v)
