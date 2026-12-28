// construiește src/pyex.js: exemplele MicroPython pentru Pico (pinii corespund cablajului din Circuit.PMS.pico)
const fs=require('fs');
const lib={
'tm1637.py':`# Afisaj cu 4 cifre si circuit TM1637
import time

CIFRE = b"\\x3f\\x06\\x5b\\x4f\\x66\\x6d\\x7d\\x07\\x7f\\x6f"


class TM1637:
    def __init__(self, clk, dio, lumina=7):
        self.clk, self.dio, self.lumina = clk, dio, lumina
        clk.init(clk.OUT, value=1)
        dio.init(dio.OUT, value=1)

    def _start(self):
        self.dio.value(0)
        time.sleep_us(5)

    def _stop(self):
        self.clk.value(0)
        self.dio.value(0)
        time.sleep_us(5)
        self.clk.value(1)
        time.sleep_us(5)
        self.dio.value(1)
        time.sleep_us(5)

    def _octet(self, b):
        for i in range(8):
            self.clk.value(0)
            self.dio.value(b >> i & 1)
            time.sleep_us(5)
            self.clk.value(1)
            time.sleep_us(5)
        self.clk.value(0)              # al noualea tact: confirmarea
        self.dio.value(0)
        time.sleep_us(5)
        self.clk.value(1)
        time.sleep_us(5)

    def _trimite(self, *octeti):
        self._start()
        for b in octeti:
            self._octet(b)
        self._stop()

    def segmente(self, s):
        self._trimite(0x40)
        self._trimite(0xC0, *s)
        self._trimite(0x88 | self.lumina)

    def numar(self, n):
        t = "%4d" % max(-999, min(9999, n))
        self.segmente([0x40 if c == "-" else 0 if c == " " else CIFRE[int(c)] for c in t])
`,
'max7219.py':`# Matrice de 8 x 8 LED-uri cu MAX7219
class Matrice:
    def __init__(self, din, clk, cs):
        self.din, self.clk, self.cs = din, clk, cs
        for p in (din, clk, cs):
            p.init(p.OUT, value=0)
        cs.value(1)
        for r, v in ((15, 0), (12, 1), (11, 7), (9, 0), (10, 4)):
            self.scrie(r, v)
        self.arata([0] * 8)

    def scrie(self, registru, valoare):
        self.cs.value(0)
        v = registru << 8 | valoare
        for i in range(15, -1, -1):
            self.clk.value(0)
            self.din.value(v >> i & 1)
            self.clk.value(1)
        self.cs.value(1)

    def arata(self, randuri):
        for i, r in enumerate(randuri):
            self.scrie(i + 1, r)
`,
'tft.py':`# Ecrane color ST7735 (128 x 160) si ILI9341 (240 x 320), pe SPI
import framebuf, time


def culoare(r, g, b):
    return (r & 0xF8) << 8 | (g & 0xFC) << 3 | b >> 3


class Ecran:
    def __init__(self, spi, cs, dc, rst=None, latime=128, inaltime=160):
        self.spi, self.cs, self.dc = spi, cs, dc
        self.w, self.h = latime, inaltime
        cs.init(cs.OUT, value=1)
        dc.init(dc.OUT, value=1)
        if rst:
            rst.init(rst.OUT, value=0)
            time.sleep_ms(10)
            rst.value(1)
            time.sleep_ms(120)
        self.cmd(0x01)                 # repornire
        time.sleep_ms(120)
        self.cmd(0x11)                 # iesire din somn
        time.sleep_ms(120)
        self.cmd(0x3A, b"\\x55" if inaltime > 160 else b"\\x05")
        self.cmd(0x36, b"\\x48" if inaltime > 160 else b"\\xC0")
        self.cmd(0x29)
        self.umple(0)

    def cmd(self, c, date=b""):
        self.cs.value(0)
        self.dc.value(0)
        self.spi.write(bytes((c,)))
        if date:
            self.dc.value(1)
            self.spi.write(date)
        self.cs.value(1)

    def fereastra(self, x, y, w, h):
        a, b = x + w - 1, y + h - 1
        self.cmd(0x2A, bytes((x >> 8, x & 255, a >> 8, a & 255)))
        self.cmd(0x2B, bytes((y >> 8, y & 255, b >> 8, b & 255)))
        self.cmd(0x2C)

    def date(self, buf):
        self.cs.value(0)
        self.dc.value(1)
        self.spi.write(buf)
        self.cs.value(1)

    def dreptunghi(self, x, y, w, h, c):
        x, y, a, b = max(0, x), max(0, y), min(self.w, x + w), min(self.h, y + h)
        w, h = a - x, b - y
        if w <= 0 or h <= 0:
            return
        self.fereastra(x, y, w, h)
        rand = bytes((c >> 8, c & 255)) * w
        for _ in range(h):
            self.date(rand)

    def umple(self, c):
        self.dreptunghi(0, 0, self.w, self.h, c)

    def punct(self, x, y, c):
        self.dreptunghi(x, y, 1, 1, c)

    def cerc(self, x, y, r, c):
        for d in range(-r, r + 1):
            m = int((r * r - d * d) ** 0.5)
            self.dreptunghi(x - m, y + d, 2 * m + 1, 1, c)

    def linie(self, x0, y0, x1, y1, c):
        dx, dy = abs(x1 - x0), -abs(y1 - y0)
        sx, sy = 1 if x0 < x1 else -1, 1 if y0 < y1 else -1
        e = dx + dy
        while True:
            self.punct(x0, y0, c)
            if x0 == x1 and y0 == y1:
                return
            d = 2 * e
            if d >= dy:
                e += dy
                x0 += sx
            if d <= dx:
                e += dx
                y0 += sy

    def text(self, t, x, y, c, fundal=0, marime=1):
        n = 8 * len(t)
        b = bytearray(n)
        f = framebuf.FrameBuffer(b, n, 8, framebuf.MONO_VLSB)
        f.text(t, 0, 0, 1)
        n = min(n, (self.w - x) // marime)
        if n <= 0:
            return
        self.fereastra(x, y, n * marime, 8 * marime)
        aprins, stins = bytes((c >> 8, c & 255)) * marime, bytes((fundal >> 8, fundal & 255)) * marime
        for j in range(8):
            rand = b"".join([aprins if b[i] >> j & 1 else stins for i in range(n)])
            for _ in range(marime):
                self.date(rand)
`,
'sdcard.py':`# Card SD pe SPI, ca dispozitiv pe blocuri pentru os.mount()
import time


class SDCard:
    def __init__(self, spi, cs):
        self.spi, self.cs = spi, cs
        cs.init(cs.OUT, value=1)
        spi.write(b"\\xff" * 10)
        for _ in range(10):
            if self.cmd(0, 0, 0x95) == 1:
                break
        else:
            raise OSError("cardul SD nu raspunde")
        r = self.cmd(8, 0x1AA, 0x87, 4)
        for _ in range(200):
            self.cmd(55, 0)
            if self.cmd(41, 0x40000000) == 0:
                break
            time.sleep_ms(10)
        else:
            raise OSError("cardul SD nu porneste")
        self.cmd(58, 0, 0xFF, 4)
        self.pas = 1 if self.rest[0] & 0x40 else 512      # SDHC numara blocuri, SD octeti
        self.cmd(9, 0, 0xFF, 0, False)
        c = bytearray(16)
        self.primeste(c)
        if c[0] >> 6 == 1:
            self.blocuri = ((c[7] & 63) << 16 | c[8] << 8 | c[9]) * 1024 + 1024
        else:
            self.blocuri = ((c[6] & 3) << 10 | c[7] << 2 | c[8] >> 6) * 1024

    def cmd(self, n, arg, crc=0xFF, extra=0, gata=True):
        self.cs.value(0)
        self.spi.read(1, 0xFF)
        self.spi.write(bytes((0x40 | n, arg >> 24 & 255, arg >> 16 & 255, arg >> 8 & 255, arg & 255, crc)))
        r = 0xFF
        for _ in range(100):
            r = self.spi.read(1, 0xFF)[0]
            if not r & 0x80:
                break
        self.rest = self.spi.read(extra, 0xFF) if extra else b""
        if gata:
            self.cs.value(1)
            self.spi.write(b"\\xff")
        return r

    def primeste(self, buf):
        for _ in range(20000):
            if self.spi.read(1, 0xFF)[0] == 0xFE:
                break
        else:
            raise OSError("citirea a esuat")
        self.spi.readinto(buf, 0xFF)
        self.spi.read(2, 0xFF)
        self.cs.value(1)
        self.spi.write(b"\\xff")

    def readblocks(self, n, buf):
        m = memoryview(buf)
        for i in range(0, len(buf), 512):
            if self.cmd(17, (n + i // 512) * self.pas, 0xFF, 0, False):
                raise OSError("citirea a esuat")
            self.primeste(m[i:i + 512])

    def writeblocks(self, n, buf):
        m = memoryview(buf)
        for i in range(0, len(buf), 512):
            if self.cmd(24, (n + i // 512) * self.pas, 0xFF, 0, False):
                raise OSError("scrierea a esuat")
            self.spi.write(b"\\xff\\xfe")
            self.spi.write(m[i:i + 512])
            self.spi.write(b"\\xff\\xff")
            r = 0xFF
            while r == 0xFF:
                r = self.spi.read(1, 0xFF)[0]
            if r & 0x1F != 5:
                raise OSError("scrierea a esuat")
            while self.spi.read(1, 0xFF)[0] == 0:
                pass
            self.cs.value(1)
            self.spi.write(b"\\xff")

    def ioctl(self, op, arg):
        if op == 4:
            return self.blocuri
        if op == 5:
            return 512
`,
'mfrc522.py':`# Cititor RFID MFRC522, pe SPI: numarul unic al cardului
import time


class MFRC522:
    def __init__(self, spi, cs, rst=None):
        self.spi, self.cs = spi, cs
        cs.init(cs.OUT, value=1)
        if rst:
            rst.init(rst.OUT, value=0)
            time.sleep_ms(5)
            rst.value(1)
            time.sleep_ms(50)
        self.scrie(0x01, 0x0F)              # repornire
        time.sleep_ms(50)
        for r, v in ((0x2A, 0x80), (0x2B, 0xA9), (0x2C, 0x03), (0x2D, 0xE8), (0x15, 0x40), (0x11, 0x3D)):
            self.scrie(r, v)
        self.scrie(0x14, self.citeste(0x14) | 3)     # porneste antena

    def scrie(self, r, v):
        self.cs.value(0)
        self.spi.write(bytes((r << 1, v)))
        self.cs.value(1)

    def citeste(self, r):
        self.cs.value(0)
        self.spi.write(bytes((r << 1 | 0x80,)))
        v = self.spi.read(1)[0]
        self.cs.value(1)
        return v

    def trimite(self, date, biti=0):
        self.scrie(0x01, 0)                 # oprire
        self.scrie(0x04, 0x7F)              # sterge intreruperile
        self.scrie(0x0A, 0x80)              # goleste memoria tampon
        for b in date:
            self.scrie(0x09, b)
        self.scrie(0x0D, biti)
        self.scrie(0x01, 0x0C)              # emite si asculta
        self.scrie(0x0D, 0x80 | biti)
        for _ in range(200):
            i = self.citeste(0x04)
            if i & 0x31:
                break
        self.scrie(0x0D, 0)
        if not i & 0x30 or self.citeste(0x06) & 0x1B:
            return None
        return [self.citeste(0x09) for _ in range(self.citeste(0x0A))]

    def card(self):
        """Numarul cardului apropiat, sau None"""
        if not self.trimite((0x52,), 7):
            return None
        u = self.trimite((0x93, 0x20))
        if not u or len(u) != 5 or u[0] ^ u[1] ^ u[2] ^ u[3] ^ u[4]:
            return None
        return bytes(u[:4])
`,
'lcd_paralel.py':`# Ecran LCD legat pe 4 fire de date
import time


class LCD:
    def __init__(self, rs, e, date, coloane=16, randuri=2):
        self.rs, self.e, self.d = rs, e, date
        for p in (rs, e) + tuple(date):
            p.init(p.OUT, value=0)
        time.sleep_ms(50)
        for v in (3, 3, 3, 2):
            self._patru(v)
            time.sleep_ms(5)
        for v in (0x28, 0x0C, 0x06):
            self._octet(v, 0)
        self.sterge()

    def _patru(self, v):
        for i, p in enumerate(self.d):
            p.value(v >> i & 1)
        self.e.value(1)
        time.sleep_us(2)
        self.e.value(0)
        time.sleep_us(50)

    def _octet(self, v, rs):
        self.rs.value(rs)
        self._patru(v >> 4)
        self._patru(v & 15)

    def sterge(self):
        self._octet(1, 0)
        time.sleep_ms(2)

    def pozitie(self, coloana, rand):
        self._octet(0x80 | (coloana + (0, 64, 20, 84)[rand]), 0)

    def scrie(self, text):
        for c in text:
            self._octet(ord(c), 1)
`,
'ssd1306.py':fs.readFileSync('/tmp/ssd1306.py','utf8'),
'lcd_i2c.py':`# Ecran LCD cu adaptor I2C (PCF8574)
import time


class LCD:
    def __init__(self, i2c, adresa=0x27, coloane=16, randuri=2):
        self.i2c, self.adresa = i2c, adresa
        self.lumina = 8
        time.sleep_ms(50)
        for v in (0x30, 0x30, 0x30, 0x20):
            self._patru(v)
            time.sleep_ms(5)
        for v in (0x28, 0x0C, 0x06):
            self._octet(v, 0)
        self.sterge()

    def _patru(self, v):
        v |= self.lumina
        self.i2c.writeto(self.adresa, bytes((v | 4, v)))

    def _octet(self, v, rs):
        self._patru((v & 0xF0) | rs)
        self._patru(((v << 4) & 0xF0) | rs)

    def sterge(self):
        self._octet(1, 0)
        time.sleep_ms(2)

    def pozitie(self, coloana, rand):
        self._octet(0x80 | (coloana + (0, 64, 20, 84)[rand]), 0)

    def scrie(self, text):
        for c in text:
            self._octet(ord(c), 1)
`,
'bmp280.py':`# BMP280 și BME280: temperatură, presiune și umiditate
import struct


class BMP280:
    def __init__(self, i2c, adresa=0x76):
        self.i2c, self.a = i2c, adresa
        self.bme = i2c.readfrom_mem(adresa, 0xD0, 1)[0] == 0x60
        self.c = struct.unpack('<HhhHhhhhhhhh', i2c.readfrom_mem(adresa, 0x88, 24))
        if self.bme:
            e = i2c.readfrom_mem(adresa, 0xE1, 7)
            self.h = (i2c.readfrom_mem(adresa, 0xA1, 1)[0], struct.unpack('<h', e[:2])[0], e[2],
                      e[3] << 4 | e[4] & 15, e[5] << 4 | e[4] >> 4, e[6])
            i2c.writeto_mem(adresa, 0xF2, b'\\x01')
        i2c.writeto_mem(adresa, 0xF4, b'\\x27')

    def citeste(self):
        d = self.i2c.readfrom_mem(self.a, 0xF7, 8 if self.bme else 6)
        p = d[0] << 12 | d[1] << 4 | d[2] >> 4
        t = d[3] << 12 | d[4] << 4 | d[5] >> 4
        c = self.c
        x = (t / 16384 - c[0] / 1024) * c[1]
        f = x + (t / 131072 - c[0] / 8192) ** 2 * c[2]
        x = f / 2 - 64000
        y = x * x * c[8] / 32768 + x * c[7] * 2
        y = y / 4 + c[6] * 65536
        x = (c[5] * x * x / 524288 + c[4] * x) / 524288
        x = (1 + x / 32768) * c[3]
        q = (1048576 - p - y / 4096) * 6250 / x
        q += (c[11] * q * q / 2147483648 + q * c[10] / 32768 + c[9]) / 16
        if not self.bme:
            return f / 5120, q / 100
        k = self.h
        u = d[6] << 8 | d[7]
        w = f - 76800
        w = (u - (k[3] * 64 + k[4] / 16384 * w)) * (k[1] / 65536 * (1 + k[5] / 67108864 * w * (1 + k[2] / 67108864 * w)))
        return f / 5120, q / 100, max(0, min(100, w * (1 - k[0] * w / 524288)))
`};
const X={},t='import time\n',P='from machine import Pin',I='from machine import Pin, I2C\nimport time\n',BUS='i2c = I2C(0, sda=Pin(4), scl=Pin(5), freq=400000)\n';
X.blink=X.led=`${P}\n${t}\nled = Pin(15, Pin.OUT)\n\nwhile True:\n    led.on()\n    print("aprins")\n    time.sleep(0.7)\n    led.off()\n    print("stins")\n    time.sleep(0.7)\n`;
X.sos=`# Semnal SOS în cod Morse\n${P}\n${t}\nled = Pin(15, Pin.OUT)\n\n\ndef semnal(durata):\n    led.on()\n    time.sleep(durata)\n    led.off()\n    time.sleep(0.2)\n\n\nwhile True:\n    for durata in (0.2, 0.6, 0.2):\n        for i in range(3):\n            semnal(durata)\n    time.sleep(1.5)\n`;
X.dim=`# LED-ul „respiră”: PWM cu factor de umplere între 0 și 65535\n${P}, PWM\n${t}\nled = PWM(Pin(11), freq=1000)\n\nwhile True:\n    for p in list(range(0, 256, 5)) + list(range(255, -1, -5)):\n        led.duty_u16(p * 257)\n        time.sleep_ms(20)\n`;
X.btn=`# Ține apăsat butonul roșu din circuit\n${P}\n${t}\nbuton = Pin(2, Pin.IN, Pin.PULL_UP)\nled = Pin(15, Pin.OUT)\n\nwhile True:\n    # cu PULL_UP, apăsat înseamnă 0\n    led.value(not buton.value())\n    time.sleep_ms(10)\n`;
X.pot=`# Potențiometrul reglează luminozitatea\n${P}, ADC, PWM\n${t}\ncursor = ADC(26)\nled = PWM(Pin(11), freq=1000)\n\nwhile True:\n    citire = cursor.read_u16()      # 0 ... 65535\n    led.duty_u16(citire)\n    print(citire)\n    time.sleep(0.1)\n`;
X.servo=`# Potențiometrul rotește servomotorul\n${P}, ADC, PWM\n${t}\ncursor = ADC(26)\nmotor = PWM(Pin(11), freq=50)\n\n\ndef unghi(grade):\n    motor.duty_ns(500_000 + grade * 2_000_000 // 180)\n\n\nwhile True:\n    grade = cursor.read_u16() * 180 // 65535\n    unghi(grade)\n    print(grade)\n    time.sleep(0.1)\n`;
X.sonar=`# LED-ul se aprinde când un obiect e la mai puțin de 30 cm\n${P}, time_pulse_us\n${t}\ntrig = Pin(9, Pin.OUT)\necho = Pin(8, Pin.IN)\nled = Pin(15, Pin.OUT)\n\nwhile True:\n    trig.on()\n    time.sleep_us(10)\n    trig.off()\n    durata = time_pulse_us(echo, 1, 30000)\n    cm = durata / 58\n    print("cm:", round(cm))\n    led.value(0 < cm < 30)\n    time.sleep(0.2)\n`;
X.traffic=`${P}\n${t}\nrosu = Pin(15, Pin.OUT)\ngalben = Pin(14, Pin.OUT)\nverde = Pin(13, Pin.OUT)\n\n\ndef faza(lampa, secunde):\n    for x in (rosu, galben, verde):\n        x.value(x is lampa)\n    time.sleep(secunde)\n\n\nwhile True:\n    faza(verde, 3)\n    faza(galben, 1)\n    faza(rosu, 3)\n`;
X.rgb=`# Trece prin toate culorile\n${P}, PWM\n${t}\nled = [PWM(Pin(n), freq=1000) for n in (11, 12, 13)]\n\nwhile True:\n    for h in range(0, 768, 6):\n        z, x = divmod(h, 256)\n        c = [(255 - x, x, 0), (0, 255 - x, x), (x, 0, 255 - x)][z]\n        for canal, v in zip(led, c):\n            canal.duty_u16(v * 257)\n        time.sleep_ms(20)\n`;
const an=(n,c='')=>`${P}, ADC\n${t}\nsenzor = ADC(26)\n\nwhile True:\n    volti = senzor.read_u16() * 3.3 / 65535\n${c||`    print("${n}: %.2f V" % volti)\n`}    time.sleep(0.3)\n`;
Object.entries({ldr:'Lumina',fsr:'Apasare',flex:'Indoire',soil:'Umiditatea solului',rain:'Ploaie',water:'Nivelul apei',mq2:'Gaz',flame:'Flacara',sound:'Sunet',uv:'UV',pulse:'Puls',capc:'Iesire',ind:'Iesire',zen:'Iesire',opamp:'Iesire',gen:'Semnal'}).forEach(([k,n])=>X[k]=an(n));
X.tmp36=an('',`    grade = (volti - 0.5) * 100\n    print("%.1f C" % grade)\n`);
X.ntc=`import math\n${an('',`    ohmi = 10000 * (3.3 - volti) / max(0.001, volti)\n    kelvin = 1 / (1 / 298.15 + math.log(max(1, ohmi) / 10000) / 3950)\n    print("%.1f C" % (kelvin - 273.15))\n`)}`;
const dg=(a,b,pull)=>`${P}\n${t}\nsenzor = Pin(2, Pin.IN${pull?', Pin.PULL_UP':''})\n\nwhile True:\n    print("${a}" if senzor.value() ${pull?'== 0 ':''}else "${b}")\n    time.sleep(0.3)\n`;
X.sw=dg('Pornit','Oprit');X.tilt=dg('Inclinat','Drept',1);X.reed=dg('Magnet aproape','Fara magnet',1);X.pir=dg('Miscare!','Liniste');X.hall=dg('Fara magnet','Magnet aproape');X.touch=dg('Atins','Liber');X.irobs=dg('Drum liber','Obstacol');X.line=dg('Linie neagra','Suprafata alba');
X.buz=`# Gama muzicală\n${P}, PWM\n${t}\nbuzer = PWM(Pin(10))\n\nfor nota in (262, 294, 330, 349, 392, 440, 494, 523):\n    buzer.freq(nota)\n    buzer.duty_u16(32768)\n    time.sleep(0.3)\n    buzer.duty_u16(0)\n    time.sleep(0.05)\n`;
X.laser=X.blink.replace('Pin(15','Pin(10').replace(/led/g,'laser');X.relay=X.blink.replace('Pin(15','Pin(9').replace(/led/g,'releu').replace(/0\.7/g,'1.5');
X.neo8=`# Curcubeu care se plimbă\n${P}\nimport neopixel\n${t}\nN = 8\nbanda = neopixel.NeoPixel(Pin(8), N)\n\n\ndef culoare(h):\n    z, x = divmod(h % 768, 256)\n    return [(255 - x, x, 0), (0, 255 - x, x), (x, 0, 255 - x)][z]\n\n\npas = 0\nwhile True:\n    for i in range(N):\n        banda[i] = culoare(pas + i * 768 // N)\n    banda.write()\n    pas += 12\n    time.sleep_ms(30)\n`;X.neo12=X.neo8.replace('N = 8','N = 12');
X.dht22=`${P}\nimport dht\n${t}\nsenzor = dht.DHT22(Pin(2))\n\nwhile True:\n    time.sleep(2)\n    senzor.measure()\n    print("%.1f C   %.0f %%" % (senzor.temperature(), senzor.humidity()))\n`;X.dht11=X.dht22.replace('DHT22','DHT11');
X.ds18b20=`${P}\nimport onewire, ds18x20\n${t}\nsonde = ds18x20.DS18X20(onewire.OneWire(Pin(6)))\nadrese = sonde.scan()\nprint("Sonde gasite:", len(adrese))\n\nwhile True:\n    sonde.convert_temp()\n    time.sleep_ms(750)\n    for a in adrese:\n        print("%.2f C" % sonde.read_temp(a))\n`;
X.oled={c:`${I}from ssd1306 import SSD1306_I2C\n\n${BUS}ecran = SSD1306_I2C(128, 64, i2c)\n\nx, pas = 0, 3\nwhile True:\n    ecran.fill(0)\n    ecran.text("Salut, Pico!", 16, 6)\n    ecran.rect(0, 24, 128, 40, 1)\n    ecran.fill_rect(x + 4, 38, 12, 12, 1)\n    ecran.show()\n    x += pas\n    if not 0 <= x <= 108:\n        pas = -pas\n        x += pas\n    time.sleep_ms(30)\n`,f:['ssd1306.py']};
X.lcd={c:`${I}from lcd_i2c import LCD\n\n${BUS}ecran = LCD(i2c)\necran.scrie("Salut, Pico!")\n\nsecunde = 0\nwhile True:\n    ecran.pozitie(0, 1)\n    ecran.scrie("Secunde: %d" % secunde)\n    secunde += 1\n    time.sleep(1)\n`,f:['lcd_i2c.py']};X.lcd20={...X.lcd,c:X.lcd.c.replace('LCD(i2c)','LCD(i2c, coloane=20, randuri=4)')};
X.bmp280={c:`${I}from bmp280 import BMP280\n\n${BUS}senzor = BMP280(i2c)\n\nwhile True:\n    t, p = senzor.citeste()\n    print("%.1f C   %.0f hPa" % (t, p))\n    time.sleep(0.5)\n`,f:['bmp280.py']};X.bme280={...X.bmp280,c:X.bmp280.c.replace('t, p =','t, p, u =').replace('%.0f hPa" % (t, p)','%.0f hPa   %.0f %%" % (t, p, u)')};
X.mpu=`# Înclinarea citită direct din registrele senzorului\n${I}import struct, math\n\n${BUS}i2c.writeto_mem(0x68, 0x6B, b'\\x00')     # pornește senzorul\n\nwhile True:\n    x, y, z = struct.unpack('>hhh', i2c.readfrom_mem(0x68, 0x3B, 6))\n    a = math.degrees(math.atan2(y, z))\n    b = math.degrees(math.atan2(-x, math.sqrt(y * y + z * z)))\n    print("%.0f  %.0f" % (a, b))\n    time.sleep(0.2)\n`;
X.rtc=`# Ora din ceasul DS3231, în cod BCD\n${I}\n${BUS}\n\ndef zecimal(v):\n    return (v >> 4) * 10 + (v & 15)\n\n\nwhile True:\n    s, m, h, _, zi, luna, an = [zecimal(v) for v in i2c.readfrom_mem(0x68, 0, 7)]\n    print("%02d.%02d.20%02d  %02d:%02d:%02d" % (zi, luna, an, h, m, s))\n    time.sleep(1)\n`;
X.bh1750=`${I}\n${BUS}i2c.writeto(0x23, b'\\x10')\n\nwhile True:\n    time.sleep(0.3)\n    d = i2c.readfrom(0x23, 2)\n    print("%d lx" % ((d[0] << 8 | d[1]) / 1.2))\n`;
X.ina219=`${I}import struct\n\n${BUS}i2c.writeto_mem(0x40, 5, b'\\x10\\x00')     # calibrare pentru rezistorul de 0,1 ohmi\n\nwhile True:\n    u = (struct.unpack('>H', i2c.readfrom_mem(0x40, 2, 2))[0] >> 3) * 0.004\n    i = struct.unpack('>h', i2c.readfrom_mem(0x40, 4, 2))[0] / 10\n    print("%.1f mA   %.2f V" % (i, u))\n    time.sleep(0.5)\n`;
X.joy=`${P}, ADC\n${t}\nx = ADC(26)\ny = ADC(27)\nbuton = Pin(2, Pin.IN, Pin.PULL_UP)\n\nwhile True:\n    print(x.read_u16() >> 6, y.read_u16() >> 6, "apasat" if buton.value() == 0 else "")\n    time.sleep(0.2)\n`;
const mot=`# Turația se reglează cu PWM\n${P}, PWM\n${t}\nmotor = PWM(Pin(11), freq=1000)\n\nwhile True:\n    for procent in (30, 60, 100, 0):\n        motor.duty_u16(procent * 65535 // 100)\n        print(procent, "%")\n        time.sleep(1.5)\n`;['dc','fan','vib','pump'].forEach(k=>X[k]=mot);X.lock=X.blink.replace('Pin(15','Pin(11').replace(/led/g,'zavor').replace(/aprins/,'deschis').replace(/stins/,'inchis').replace(/0\.7/g,'1.5');X.mm=mot;
X.l298=`${P}, PWM\n${t}\nputere = PWM(Pin(11), freq=1000)\nin1 = Pin(10, Pin.OUT)\nin2 = Pin(9, Pin.OUT)\n\n\ndef motor(viteza):              # -100 ... 100\n    in1.value(viteza > 0)\n    in2.value(viteza < 0)\n    putere.duty_u16(abs(viteza) * 65535 // 100)\n\n\nwhile True:\n    for v in (100, 0, -60, 0):\n        motor(v)\n        print(v)\n        time.sleep(1.5)\n`;
X.scope=`# Canalul 1: PWM. Canalul 2: semnal făcut din program.\n${P}, PWM\n${t}\nPWM(Pin(11), freq=490, duty_u16=23000)\niesire = Pin(10, Pin.OUT)\n\nwhile True:\n    iesire.on()\n    time.sleep_ms(3)\n    iesire.off()\n    time.sleep_ms(5)\n`;
X.cap=`# Condensatorul se încarcă prin rezistor. Deschide „Grafic” ca să vezi curba.\n${P}, ADC\n${t}\nsursa = Pin(10, Pin.OUT)\nmasura = ADC(26)\n\nwhile True:\n    sursa.toggle()\n    for i in range(40):\n        print(masura.read_u16() * 3.3 / 65535)\n        time.sleep_ms(50)\n`;
X.bar10=`${P}\n${t}\nbare = [Pin(n, Pin.OUT) for n in (2, 3, 6, 7, 8, 9, 10, 11, 12, 13)]\n\nwhile True:\n    for nivel in list(range(11)) + list(range(9, 0, -1)):\n        for i, b in enumerate(bare):\n            b.value(i < nivel)\n        time.sleep_ms(120)\n`;
const gate=n=>`# Tabelul de adevăr, scris de program\n${P}\n${t}\na = Pin(10, Pin.OUT)\n${n===2?'b = Pin(11, Pin.OUT)\n':''}\nwhile True:\n    for x in (0, 1):\n${n===2?'        for y in (0, 1):\n            a.value(x)\n            b.value(y)\n            print("A=%d  B=%d" % (x, y))\n            time.sleep(1)\n':'        a.value(x)\n        print("A=%d" % x)\n        time.sleep(1)\n'}`;['and','or','xor','nand'].forEach(k=>X[k]=gate(2));X.not=gate(1);X.ne555=`# Circuitul clipește singur, fără program!\n${t}\nwhile True:\n    time.sleep(1)\n`;
X.dip=`${P}\n${t}\ncomutatoare = [Pin(n, Pin.IN, Pin.PULL_UP) for n in (2, 3, 6, 7)]\n\nwhile True:\n    valoare = 0\n    for i, c in enumerate(comutatoare):\n        valoare |= (1 - c.value()) << i\n    print(valoare)\n    time.sleep(0.3)\n`;
X.enc=`# Rotește axul: citirea se face în întrerupere\n${P}\n${t}\nclk = Pin(2, Pin.IN, Pin.PULL_UP)\ndt = Pin(3, Pin.IN, Pin.PULL_UP)\npozitie = 0\n\n\ndef pas(pin):\n    global pozitie\n    pozitie += 1 if dt.value() else -1\n\n\nclk.irq(pas, Pin.IRQ_FALLING)\n\nwhile True:\n    print(pozitie)\n    time.sleep(0.2)\n`;
X.heat=`# Regulator PI: ține blocul la 45 de grade\n${P}, ADC, PWM\n${t}\nincalzire = PWM(Pin(11), freq=1000)\nsenzor = ADC(26)\ntinta, suma = 45, 0\nKp, Ki = 30, 3\n\nwhile True:\n    grade = senzor.read_u16() * 3.3 / 65535 * 100\n    eroare = tinta - grade\n    suma = max(0, min(255, suma + Ki * eroare * 0.2))\n    putere = max(0, min(255, Kp * eroare + suma))\n    incalzire.duty_u16(int(putere) * 257)\n    print(tinta, "%.1f" % grade)\n    time.sleep(0.2)\n`;
X.mencod=`# Turația măsurată cu encoderul, 20 de impulsuri pe rotație\n${P}, PWM\n${t}\nmotor = PWM(Pin(11), freq=1000, duty_u16=46000)\nimpulsuri = 0\n\n\ndef canal(pin):\n    global impulsuri\n    impulsuri += 1\n\n\nPin(2, Pin.IN).irq(canal, Pin.IRQ_RISING)\n\nwhile True:\n    inainte = impulsuri\n    time.sleep(0.5)\n    print((impulsuri - inainte) * 6, "rot/min")\n`;
X.ic595=`# 74HC595: opt LED-uri cu trei pini\n${P}\n${t}\ndate = Pin(13, Pin.OUT)\nblocare = Pin(10, Pin.OUT)\nceas = Pin(14, Pin.OUT)\n\n\ndef trimite(v):\n    blocare.off()\n    for i in range(7, -1, -1):\n        date.value(v >> i & 1)\n        ceas.on()\n        ceas.off()\n    blocare.on()\n\n\nn = 0\nwhile True:\n    trimite(n & 255)\n    n += 1\n    time.sleep_ms(200)\n`;
X.tm1637={c:`# Cronometru pe afișajul cu 4 cifre\n${P}\n${t}from tm1637 import TM1637\n\nafisaj = TM1637(clk=Pin(2), dio=Pin(3))\n\nsecunde = 0\nwhile True:\n    afisaj.numar(secunde)\n    secunde += 1\n    time.sleep(1)\n`,f:['tm1637.py']};
X.matrix={c:`# O inimă care bate pe matricea 8 x 8\n${P}\n${t}from max7219 import Matrice\n\nmatrice = Matrice(din=Pin(14), clk=Pin(13), cs=Pin(12))\nMARE = (0, 102, 255, 255, 255, 126, 60, 24)\nMICA = (0, 0, 36, 126, 126, 60, 24, 0)\n\nwhile True:\n    for desen in (MARE, MICA):\n        matrice.arata(desen)\n        time.sleep(0.4)\n`,f:['max7219.py']};
X.keypad=`# Apasă tastele: apar în monitorul serial\n${P}\n${t}\nranduri = [Pin(n, Pin.OUT, value=1) for n in (11, 10, 9, 8)]\ncoloane = [Pin(n, Pin.IN, Pin.PULL_UP) for n in (7, 6, 3, 2)]\nTASTE = ("123A", "456B", "789C", "*0#D")\n\n\ndef citeste():\n    for r, rand in enumerate(randuri):\n        rand.value(0)\n        apasate = [c for c, coloana in enumerate(coloane) if not coloana.value()]\n        rand.value(1)\n        if apasate:\n            return TASTE[r][apasate[0]]\n    return ""\n\n\nveche = ""\nwhile True:\n    tasta = citeste()\n    if tasta and tasta != veche:\n        print(tasta)\n    veche = tasta\n    time.sleep_ms(20)\n`;
X.stepper=`# O rotație într-un sens, apoi în celălalt\n${P}\n${t}\nbobine = [Pin(n, Pin.OUT) for n in (10, 11, 12, 13)]\nfaza = 0\n\n\ndef pasi(n):\n    global faza\n    for _ in range(abs(n)):\n        faza = (faza + (1 if n > 0 else -1)) % 4\n        for i, b in enumerate(bobine):\n            b.value(i in (faza, (faza + 1) % 4))\n        time.sleep_us(2440)\n\n\nwhile True:\n    pasi(2048)\n    time.sleep(0.5)\n    pasi(-2048)\n    time.sleep(0.5)\n`;
X.irrx=`# Telecomandă cu protocol NEC: durata dintre fronturi spune ce bit a sosit\n${P}\n${t}\ncod = biti = ultim = 0\ngata = None\n\n\ndef front(pin):\n    global cod, biti, ultim, gata\n    acum = time.ticks_us()\n    d = time.ticks_diff(acum, ultim)\n    ultim = acum\n    if d > 12000:                 # începutul cadrului\n        cod = biti = 0\n    elif d < 3000:\n        cod |= (d > 1700) << biti\n        biti += 1\n        if biti == 32:\n            gata = cod >> 16 & 255\n\n\nPin(2, Pin.IN).irq(front, Pin.IRQ_FALLING)\n\nwhile True:\n    if gata is not None:\n        print("Tasta:", gata)\n        gata = None\n    time.sleep_ms(20)\n`;

const SP=`spi = SPI(0, baudrate=20_000_000, sck=Pin(18), mosi=Pin(19), miso=Pin(16))\n`;
X.tft18={c:`# Ecran color ST7735\n${P}, SPI\n${t}from tft import Ecran, culoare\n\n${SP}ecran = Ecran(spi, cs=Pin(12), dc=Pin(11), rst=Pin(10))\n\ncerul, galben = culoare(0, 40, 90), culoare(255, 210, 0)\necran.umple(cerul)\necran.text("Culori!", 8, 8, galben, cerul, 2)\necran.dreptunghi(10, 40, 50, 30, culoare(220, 30, 30))\necran.cerc(94, 56, 18, culoare(40, 160, 255))\n\nx = 0\nwhile True:\n    ecran.dreptunghi(x, 130, 14, 14, cerul)\n    x = (x + 4) % 114\n    ecran.dreptunghi(x, 130, 14, 14, galben)\n    time.sleep_ms(60)\n`,f:['tft.py']};
X.tft24={c:`# Grafic pe ecranul ILI9341\n${P}, SPI\nimport math, time\nfrom tft import Ecran, culoare\n\n${SP}ecran = Ecran(spi, cs=Pin(12), dc=Pin(11), rst=Pin(10), latime=240, inaltime=320)\n\nverde = culoare(60, 230, 120)\necran.text("Sinus", 14, 14, 0xFFFF, 0, 3)\necran.linie(8, 180, 232, 180, culoare(120, 120, 120))\n\nx = 8\nwhile True:\n    ecran.dreptunghi(x, 80, 4, 200, 0)\n    ecran.punct(x, 180, culoare(120, 120, 120))\n    ecran.dreptunghi(x, int(180 - 90 * math.sin(x / 18)), 3, 3, verde)\n    x = x + 1 if x < 230 else 8\n    time.sleep_ms(10)\n`,f:['tft.py']};
X.sd={c:`# Scrie măsurători într-un fișier de pe card\n${P}, SPI\nimport os, time\nfrom sdcard import SDCard\n\n${SP}os.mount(SDCard(spi, Pin(12)), "/sd")\n\nn = 0\nwhile True:\n    with open("/sd/date.txt", "a") as f:\n        f.write("masuratoarea %d\\n" % n)\n    with open("/sd/date.txt") as f:\n        print(f.read().split("\\n")[-2], "   ", os.stat("/sd/date.txt")[6], "octeti")\n    n += 1\n    time.sleep(0.6)\n`,f:['sdcard.py']};
X.rfid={c:`# Apropie un card: alege-l din butoanele piesei\n${P}, SPI\n${t}from mfrc522 import MFRC522\n\nspi = SPI(0, baudrate=4_000_000, sck=Pin(18), mosi=Pin(19), miso=Pin(16))\ncititor = MFRC522(spi, cs=Pin(12), rst=Pin(11))\nprint("Apropie un card")\n\nvazut = None\nwhile True:\n    c = cititor.card()\n    if c and c != vazut:\n        print("Card:", " ".join("%02X" % b for b in c))\n    vazut = c\n    time.sleep(0.2)\n`,f:['mfrc522.py']};
X.max6675=`# Termocuplu: 16 biți citiți pe SPI făcut din pini\n${P}, SoftSPI\n${t}\ncs = Pin(7, Pin.OUT, value=1)\nspi = SoftSPI(baudrate=500_000, sck=Pin(8), mosi=Pin(28), miso=Pin(6))\n\nwhile True:\n    cs.off()\n    d = spi.read(2)\n    cs.on()\n    print("%.2f C" % ((d[0] << 8 | d[1]) >> 3 and ((d[0] << 8 | d[1]) >> 3) / 4))\n    time.sleep(0.5)\n`;
X.hx711=`# Cântar: 24 de biți citiți de la HX711\n${P}\n${t}\ndate = Pin(3, Pin.IN)\nceas = Pin(2, Pin.OUT, value=0)\nZERO, SCARA = 8000, 420\n\n\ndef citeste():\n    while date.value():\n        pass\n    v = 0\n    for _ in range(24):\n        ceas.on()\n        ceas.off()\n        v = v << 1 | date.value()\n    ceas.on()                     # al 25-lea impuls: amplificare 128\n    ceas.off()\n    return v - (1 << 24) if v & 0x800000 else v\n\n\nwhile True:\n    print("%.1f g" % ((citeste() - ZERO) / SCARA))\n    time.sleep(0.4)\n`;
X.lcdp={c:`${P}\n${t}from lcd_paralel import LCD\n\necran = LCD(Pin(14), Pin(13), [Pin(n) for n in (7, 6, 3, 2)])\necran.scrie("Salut, Pico!")\n\nsecunde = 0\nwhile True:\n    ecran.pozitie(0, 1)\n    ecran.scrie("Secunde: %d" % secunde)\n    secunde += 1\n    time.sleep(1)\n`,f:['lcd_paralel.py']};
X.bt=`# Bluetooth HC-05: scrie A sau S în căsuța piesei\n${P}, UART\n${t}\nbt = UART(1, baudrate=9600, tx=Pin(8), rx=Pin(9))\nled = Pin(25, Pin.OUT)\nbt.write("Conectat!\\r\\n")\n\nwhile True:\n    if bt.any():\n        c = bt.read(1)\n        if c == b"A":\n            led.on()\n            bt.write("LED aprins\\r\\n")\n        elif c == b"S":\n            led.off()\n            bt.write("LED stins\\r\\n")\n    time.sleep_ms(10)\n`;
X.gps=`# Poziția din propozițiile NMEA trimise de modul\n${P}, UART\n${t}\ngps = UART(1, baudrate=9600, tx=Pin(8), rx=Pin(9), timeout=100, timeout_char=20)\n\n\ndef grade(v, semn):\n    v = float(v)\n    g = int(v / 100)\n    g += (v - g * 100) / 60\n    return -g if semn in "SW" else g\n\n\nwhile True:\n    linie = gps.readline() if gps.any() else None\n    if linie and b"GGA" in linie:\n        c = linie.decode().split(",")\n        if len(c) > 7 and c[2]:\n            print("%.4f, %.4f   sateliti: %d" % (grade(c[2], c[3]), grade(c[4], c[5]), int(c[7])))\n    time.sleep_ms(50)\n`;
X.a02=`# Senzor de nivel A02YYUW: 0xFF, distanța pe doi octeți, suma\n${P}, UART\n${t}\nsenzor = UART(1, baudrate=9600, tx=Pin(8), rx=Pin(9))\n\nwhile True:\n    if senzor.any() >= 4 and senzor.read(1) == b"\\xff":\n        a, b, s = senzor.read(3)\n        if (0xFF + a + b) & 255 == s:\n            print("%.1f cm" % ((a << 8 | b) / 10))\n    time.sleep_ms(5)\n`;
X.seg7=`# Cifrele de la 0 la 9\n${P}\n${t}\nsegmente = [Pin(n, Pin.OUT) for n in (2, 3, 6, 7, 8, 9, 10)]     # a b c d e f g\nCIFRE = (0x3F, 0x06, 0x5B, 0x4F, 0x66, 0x6D, 0x7D, 0x07, 0x7F, 0x6F)\n\nwhile True:\n    for c in CIFRE:\n        for i, s in enumerate(segmente):\n            s.value(c >> i & 1)\n        time.sleep(0.6)\n`;
X.flow=`# Debit: 7,5 impulsuri pe secundă pentru fiecare litru pe minut\n${P}\n${t}\nimpulsuri = 0\n\n\ndef trece(pin):\n    global impulsuri\n    impulsuri += 1\n\n\nPin(2, Pin.IN, Pin.PULL_UP).irq(trece, Pin.IRQ_FALLING)\n\nwhile True:\n    inainte = impulsuri\n    time.sleep(1)\n    print("%.1f litri/minut" % ((impulsuri - inainte) / 7.5))\n`;
X.nema=`# Motor NEMA17 cu driver: 200 de pași pe rotație\n${P}\n${t}\npas = Pin(3, Pin.OUT)\nsens = Pin(6, Pin.OUT)\n\n\ndef roteste(n, pauza=2500):\n    sens.value(n > 0)\n    for _ in range(abs(n)):\n        pas.on()\n        time.sleep_us(10)\n        pas.off()\n        time.sleep_us(pauza)\n\n\nwhile True:\n    roteste(200)\n    time.sleep(0.5)\n    roteste(-200)\n    time.sleep(0.5)\n`;
X.vl53=`# Distanța cu laser: măsurare simplă prin registre\n${I}import struct\n\n${BUS}ADR = 0x29\nprint("Model: 0x%02X" % i2c.readfrom_mem(ADR, 0xC0, 1)[0])\n\nwhile True:\n    i2c.writeto_mem(ADR, 0x00, b"\\x01")             # pornește o măsurare\n    while not i2c.readfrom_mem(ADR, 0x13, 1)[0] & 7:\n        time.sleep_ms(2)\n    mm = struct.unpack(">H", i2c.readfrom_mem(ADR, 0x1E, 2))[0]\n    i2c.writeto_mem(ADR, 0x0B, b"\\x01")\n    print(mm, "mm")\n    time.sleep(0.2)\n`;
const out={};for(const k in X)out[k]=typeof X[k]==='string'?{c:X[k]}:X[k];
fs.writeFileSync('/home/claude/proto/src/pyex.js','// Exemplele MicroPython; generat de gen_py.js, cu pinii pentru Raspberry Pi Pico. ssd1306.py vine din micropython-lib (MIT).\nvar PyEx = (() => {\n  const L = '+JSON.stringify(lib)+',\n    X = '+JSON.stringify(out,null,1).replace(/\n\s*/g,'\n    ')+';\n'+fs.readFileSync('/home/claude/proto/pyex-tail.js','utf8'));
