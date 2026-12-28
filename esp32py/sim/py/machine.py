# Modulul machine pentru placa simulată: pinii, convertorul, PWM, I2C, SPI și UART lucrează cu circuitul din simulator
from umachine import *
import _sim, _simb, time, umachine


class Pin:
    IN = 1
    OUT = 3
    OPEN_DRAIN = 7
    PULL_DOWN = 1
    PULL_UP = 2
    IRQ_RISING = 1
    IRQ_FALLING = 2
    WAKE_LOW = 4
    WAKE_HIGH = 5
    DRIVE_0, DRIVE_1, DRIVE_2, DRIVE_3 = 0, 1, 2, 3
    _all = {}

    def __new__(cls, id, *a, **k):
        if isinstance(id, Pin):
            p = id
        else:
            if not isinstance(id, int) or not 0 <= id < 40 or id in (24, 28, 29, 30, 31):
                raise ValueError("invalid pin")
            p = Pin._all.get(id)
            if p is None:
                p = object.__new__(cls)
                p.n, p.m, p.pl, p.o = id, None, None, 0
                Pin._all[id] = p
        return p

    def __init__(self, id, mode=-1, pull=-1, value=None, drive=None, hold=None):
        self.init(mode, pull, value)

    def init(self, mode=-1, pull=-1, value=None, drive=None, hold=None):
        if mode != -1:
            self.m = mode
        if pull != -1:
            self.pl = pull
        if value is not None:
            self.o = 1 if value else 0
        if mode == -1 and pull == -1 and value is None:
            return
        if self.m == Pin.OUT:
            if self.n > 33:
                raise ValueError("pin can only be input")
            _sim.out(87, self.n, self.o)
            _sim.out(77, self.n, 1)
        elif self.m == Pin.OPEN_DRAIN:
            self._od()
        else:
            _sim.out(77, self.n, 2 if self.pl == Pin.PULL_UP else 3 if self.pl == Pin.PULL_DOWN else 0)

    def _od(self):
        if self.o:
            _sim.out(77, self.n, 2 if self.pl == Pin.PULL_UP else 0)
        else:
            _sim.out(87, self.n, 0)
            _sim.out(77, self.n, 1)

    def value(self, v=None):
        if v is None:
            if self.m == Pin.OUT:
                return self.o
            if self.m is None:
                _sim.out(77, self.n, 0)
                self.m = Pin.IN
            return _sim.inp(self.n)
        self.o = 1 if v else 0
        if self.m == Pin.OPEN_DRAIN:
            self._od()
        else:
            _sim.out(87, self.n, self.o)

    __call__ = value

    def on(self):
        self.value(1)

    def off(self):
        self.value(0)

    def toggle(self):
        self.value(not self.o)

    def irq(self, handler=None, trigger=3, wake=None, hard=False):
        _sim.irq(self.n, handler, self, trigger)

    def __repr__(self):
        return "Pin(%d)" % self.n


def _pin(p):
    return p.n if isinstance(p, Pin) else p


class Signal:
    def __init__(self, pin, *a, invert=False):
        self.p = pin if isinstance(pin, Pin) else Pin(pin, *a)
        self.i = invert

    def value(self, v=None):
        if v is None:
            return self.p.value() ^ self.i
        self.p.value((not v) if self.i else v)

    __call__ = value

    def on(self):
        self.value(1)

    def off(self):
        self.value(0)


class ADC:
    ATTN_0DB, ATTN_2_5DB, ATTN_6DB, ATTN_11DB = 0, 1, 2, 3
    WIDTH_9BIT, WIDTH_10BIT, WIDTH_11BIT, WIDTH_12BIT = 9, 10, 11, 12
    _MAX = (1.0, 1.34, 2.0, 3.3)

    def __init__(self, pin, atten=None, sample_ns=None):
        self.n = _pin(pin)
        if self.n not in (32, 33, 34, 35, 36, 37, 38, 39, 0, 2, 4, 12, 13, 14, 15, 25, 26, 27):
            raise ValueError("invalid pin")
        self.a = 0 if atten is None else atten
        self.b = 12
        _sim.out(65, self.n, 0)

    def init(self, atten=0, **k):
        self.a = atten

    def atten(self, a):
        self.a = a

    def width(self, b):
        self.b = b

    def _raw(self):
        return min(4095, int(_sim.raw(self.n) * 3.3 / ADC._MAX[self.a]))

    def read(self):
        return self._raw() >> (12 - self.b)

    def read_u16(self):
        r = self._raw()
        return r << 4 | r >> 8

    def read_uv(self):
        return min(int(ADC._MAX[self.a] * 1000000), _sim.raw(self.n) * 3300000 // 4095)

    def __repr__(self):
        return "ADC(Pin(%d))" % self.n


class PWM:
    def __init__(self, pin, freq=5000, duty=None, duty_u16=None, duty_ns=None):
        self.n, self.f, self.d = _pin(pin), freq, 32768
        self.init(freq, duty, duty_u16, duty_ns)

    def init(self, freq=None, duty=None, duty_u16=None, duty_ns=None):
        if freq:
            self.f = freq
        if duty is not None:
            self.d = duty * 65535 // 1023
        if duty_u16 is not None:
            self.d = duty_u16
        if duty_ns is not None:
            self.d = duty_ns * self.f * 65535 // 1000000000
        self._go()

    def _go(self):
        self.d = max(0, min(65535, self.d))
        _sim.pwm(self.n, self.d, self.f)

    def freq(self, f=None):
        if f is None:
            return self.f
        if f < 1:
            raise ValueError("frequency must be from 1Hz to 40MHz")
        self.f = f
        self._go()

    def duty(self, d=None):
        if d is None:
            return self.d * 1023 // 65535
        self.init(duty=d)

    def duty_u16(self, d=None):
        if d is None:
            return self.d
        self.init(duty_u16=d)

    def duty_ns(self, d=None):
        if d is None:
            return self.d * 1000000000 // self.f // 65535
        self.init(duty_ns=d)

    def deinit(self):
        _sim.out(87, self.n, 0)
        _sim.out(77, self.n, 1)

    def __repr__(self):
        return "PWM(Pin(%d), freq=%d, duty_u16=%d)" % (self.n, self.f, self.d)


class DAC:
    def __init__(self, pin, bits=8):
        self.n = _pin(pin)
        if self.n not in (25, 26):
            raise ValueError("invalid Pin(%s) for DAC" % self.n)

    def write(self, v):
        _sim.pwm(self.n, v * 65535 // 255, 0)


class TouchPad:
    def __init__(self, pin):
        self.n = _pin(pin)

    def read(self):
        return _simb.num(0, "touch", self.n) * 6

    def config(self, v):
        pass


class SoftI2C:
    def __init__(self, scl, sda, freq=400000, timeout=50000):
        self.c, self.d = _pin(scl), _pin(sda)
        self.o, self.k = _simb.new("Wire"), set()
        _simb.call(self.o, "pins", self.d, self.c)

    def init(self, *a, **k):
        pass

    def scan(self):
        return [a for a in range(8, 120) if _simb.ask(self.o, "tx", a, b"") == b"0"]

    def writeto(self, a, buf, stop=True):
        if isinstance(buf, str):
            buf = buf.encode()
        if a in self.k:             # adresa a raspuns deja: nu mai asteapta confirmarea fiecarui mesaj
            _simb.call(self.o, "tx", a, buf)
        elif _simb.ask(self.o, "tx", a, buf) != b"0":
            raise OSError(19)
        else:
            self.k.add(a)
        return len(buf)

    def readfrom(self, a, n, stop=True):
        r = _simb.ask(self.o, "rx", a, n)
        if len(r) != n:
            self.k.discard(a)
            raise OSError(19)
        return r

    def readfrom_into(self, a, buf, stop=True):
        buf[:] = self.readfrom(a, len(buf))

    def writevto(self, a, v, stop=True):
        return self.writeto(a, b"".join([bytes(x) for x in v]))

    def _reg(self, r, bits):
        return bytes((r >> 8, r & 255)) if bits == 16 else bytes((r & 255,))

    def readfrom_mem(self, a, r, n, *, addrsize=8):
        self.writeto(a, self._reg(r, addrsize), False)
        return self.readfrom(a, n)

    def readfrom_mem_into(self, a, r, buf, *, addrsize=8):
        buf[:] = self.readfrom_mem(a, r, len(buf), addrsize=addrsize)

    def writeto_mem(self, a, r, buf, *, addrsize=8):
        self.writeto(a, self._reg(r, addrsize) + bytes(buf))

    def __repr__(self):
        return "I2C(scl=%d, sda=%d)" % (self.c, self.d)


class I2C(SoftI2C):
    def __init__(self, id=0, *, scl=None, sda=None, freq=400000, timeout=50000):
        super().__init__(scl if scl is not None else 18 if id == 0 else 25, sda if sda is not None else 19 if id == 0 else 26, freq)


class SPI:
    MSB, LSB = 0, 1
    _PINS = ((14, 13, 12), (18, 23, 19))

    def __init__(self, id=1, baudrate=1000000, *, polarity=0, phase=0, bits=8, firstbit=0, sck=None, mosi=None, miso=None):
        d = SPI._PINS[id - 1] if id in (1, 2) else (18, 23, 19)
        self.s, self.o, self.i = [_pin(x) if x is not None else y for x, y in zip((sck, mosi, miso), d)]

    def init(self, *a, **k):
        pass

    def deinit(self):
        pass

    def _x(self, b):
        o = b""
        b = memoryview(b)
        for i in range(0, len(b), 1024):
            o += _simb.ask(0, "spi", self.s, b[i:i + 1024])
        return o

    def write(self, b):
        if isinstance(b, str):
            b = b.encode()
        b = memoryview(b)
        for i in range(0, len(b), 1024):
            _simb.call(0, "spi", self.s, b[i:i + 1024])

    def read(self, n, write=0):
        return self._x(bytes((write,)) * n)

    def readinto(self, buf, write=0):
        buf[:] = self._x(bytes((write,)) * len(buf))

    def write_readinto(self, w, r):
        r[:] = self._x(w)


class SoftSPI(SPI):
    def __init__(self, baudrate=500000, *, polarity=0, phase=0, bits=8, firstbit=0, sck, mosi, miso):
        super().__init__(1, sck=sck, mosi=mosi, miso=miso)


import io


class UART(io.IOBase):
    INV_TX, INV_RX = 1, 2
    _PINS = ((1, 3), (10, 9), (17, 16))

    def __init__(self, id, baudrate=115200, bits=8, parity=None, stop=1, *, tx=None, rx=None, timeout=0, timeout_char=0, **k):
        d = UART._PINS[id]
        self.t, self.c, self.b = timeout, max(2, timeout_char), b""
        self.o = _simb.new("SoftwareSerial", _pin(rx) if rx is not None else d[1], _pin(tx) if tx is not None else d[0])
        self.l = -100

    def init(self, baudrate=9600, *a, **k):
        self.t = k.get("timeout", self.t)

    def deinit(self):
        pass

    def _in(self):
        t = time.ticks_ms()
        if time.ticks_diff(t, self.l) >= 5:
            self.l = t
            self.b += _simb.ask(self.o, "take")

    def any(self):
        self._in()
        return len(self.b)

    def _wait(self, f):
        t = time.ticks_ms()
        self._in()
        while not f() and time.ticks_diff(time.ticks_ms(), t) < self.t:
            time.sleep_ms(5)
            self._in()

    def read(self, n=None):
        self._wait(lambda: len(self.b) >= (n or 1))
        if not self.b:
            return None
        n = len(self.b) if n is None else n
        r, self.b = self.b[:n], self.b[n:]
        return r

    def readline(self):
        self._wait(lambda: b"\n" in self.b)
        if not self.b:
            return None
        i = self.b.find(b"\n")
        n = len(self.b) if i < 0 else i + 1
        r, self.b = self.b[:n], self.b[n:]
        return r

    def readinto(self, buf, n=None):
        r = self.read(min(len(buf), n or len(buf)))
        if r is None:
            return None
        buf[:len(r)] = r
        return len(r)

    def write(self, b):
        s = b if isinstance(b, str) else "".join([chr(x) for x in b])
        _simb.call(self.o, "print", s)
        return len(b)

    def flush(self):
        pass

    def txdone(self):
        return True

    def ioctl(self, op, arg):
        if op == 3:
            return (arg & 1 if self.any() else 0) | arg & 4
        return 0


def time_pulse_us(pin, level, timeout=1000000):
    r = _simb.num(0, "pulseIn", _pin(pin), level, timeout, _sim.us0())
    return r or -1


def bitstream(*a):
    raise NotImplementedError("bitstream")


wake = None


def _nap(deep, ms):
    v = _simb.num(0, "sleep", deep, ms, False)
    time.sleep_ms(v)
    _simb.call(0, "woke")


def lightsleep(ms=0):
    _nap(0, ms or 1500)


def deepsleep(ms=0):
    try:
        with open("/.somn", "w") as f:
            f.write("4")
    except OSError:
        pass
    _nap(1, ms or 1 << 30)
    time.sleep_ms(50)
    umachine.reset()


sleep = lightsleep


def reset_cause():
    return DEEPSLEEP_RESET if _boot.DEEP else umachine.reset_cause()


class _boot:
    DEEP = False


class _RTC(umachine.RTC):
    def memory(self, b=None):
        try:
            if b is None:
                with open("/.rtc", "rb") as f:
                    return f.read()
            with open("/.rtc", "wb") as f:
                f.write(b)
        except OSError:
            return b""


RTC = _RTC
