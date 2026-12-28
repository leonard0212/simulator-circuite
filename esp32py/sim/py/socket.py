# Socket TCP: conexiunile sunt deschise de programul de pe calculator
import _simb, io, time

AF_INET, AF_INET6, SOCK_STREAM, SOCK_DGRAM, SOCK_RAW, IPPROTO_TCP, IPPROTO_UDP, SOL_SOCKET, SO_REUSEADDR = 2, 10, 1, 2, 3, 6, 17, 4095, 4


def getaddrinfo(host, port, *a, **k):
    return [(AF_INET, SOCK_STREAM, 0, "", (host, port))]


class socket(io.IOBase):
    def __init__(self, af=2, type=1, proto=0, _h=None):
        if type == SOCK_DGRAM:
            raise OSError("UDP nu e disponibil in simulator")
        self.h, self.to, self.b, self.tls, self.adr, self.srv = _h, None, b"", False, None, False

    def connect(self, adr):
        self.adr = adr
        if adr[1] not in (443, 8883):
            self._open()

    def _open(self):
        if self.h is None and self.adr:
            h = _simb.num(0, "net.open", self.adr[0], self.adr[1], self.tls)
            if h < 0:
                raise OSError(113)
            self.h = h

    def setblocking(self, v):
        self.to = None if v else 0

    def settimeout(self, v):
        self.to = v

    def setsockopt(self, *a):
        pass

    def bind(self, adr):
        self.port = adr[1]

    def listen(self, n=2):
        self.srv = True
        _simb.ask(0, "net.listen", self.port)

    def accept(self):
        t = time.ticks_ms()
        while True:
            h = _simb.num(0, "net.accept")
            if h >= 0:
                return socket(_h=h), ("192.168.1.2", 50000)
            if self.to is not None and time.ticks_diff(time.ticks_ms(), t) >= self.to * 1000:
                raise OSError(11 if self.to == 0 else 116)
            time.sleep_ms(20)

    def _fill(self, n):
        self._open()
        if self.h is None:
            raise OSError(128)
        t = time.ticks_ms()
        while not self.b:
            self.b = _simb.ask(0, "net.take", self.h, min(2048, max(n, 512)))
            if self.b:
                break
            if _simb.ask(0, "net.alive", self.h) != b"1":
                return False
            if self.to is not None and time.ticks_diff(time.ticks_ms(), t) >= self.to * 1000:
                raise OSError(11 if self.to == 0 else 116)
            time.sleep_ms(10)
        return True

    def recv(self, n):
        if not self._fill(n):
            return b""
        r, self.b = self.b[:n], self.b[n:]
        return r

    def read(self, n=-1):
        r = b""
        while n < 0 or len(r) < n:
            try:
                d = self.recv(2048 if n < 0 else n - len(r))
            except OSError as e:
                if e.errno == 11:
                    return r or None
                raise
            if not d:
                break
            r += d
        return r

    def readinto(self, buf, n=None):
        d = self.recv(min(len(buf), n or len(buf)))
        buf[:len(d)] = d
        return len(d)

    def readline(self):
        r = b""
        while not r.endswith(b"\n"):
            if not self._fill(512):
                break
            i = self.b.find(b"\n") + 1 or len(self.b)
            r += self.b[:i]
            self.b = self.b[i:]
        return r

    def write(self, d, a=None, z=None):
        self._open()
        if self.h is None:
            raise OSError(128)
        d = d.encode() if isinstance(d, str) else bytes(d)
        if z is not None:  # write(date, de la, câți)
            d = d[a : a + z]
        elif a is not None:  # write(date, câți)
            d = d[:a]
        for i in range(0, len(d), 1024):
            if _simb.num(0, "net.write", self.h, d[i:i + 1024]) <= 0:
                raise OSError(104)
        return len(d)

    def send(self, d, f=0):
        return self.write(d)

    def sendall(self, d):
        self.write(d)

    def makefile(self, *a, **k):
        return self

    def close(self):
        if self.h is not None:
            _simb.call(0, "net.close", self.h)
            self.h = None

    def ioctl(self, op, arg):
        if op == 3:
            r = arg & 4
            if self.srv:
                if _simb.num(0, "net.pending"):
                    r |= arg & 1
            elif self.h is not None and arg & 1:
                if not self.b:
                    self.b = _simb.ask(0, "net.take", self.h, 1024)
                if self.b or _simb.ask(0, "net.alive", self.h) != b"1":
                    r |= 1
            return r
        if op == 4:
            self.close()
        return 0

    def __enter__(self):
        return self

    def __exit__(self, *a):
        self.close()
