// Exemplele MicroPython; generat de gen_py.js, cu pinii pentru Raspberry Pi Pico. ssd1306.py vine din micropython-lib (MIT).
var PyEx = (() => {
  const L = {"tm1637.py":"# Afisaj cu 4 cifre si circuit TM1637\nimport time\n\nCIFRE = b\"\\x3f\\x06\\x5b\\x4f\\x66\\x6d\\x7d\\x07\\x7f\\x6f\"\n\n\nclass TM1637:\n    def __init__(self, clk, dio, lumina=7):\n        self.clk, self.dio, self.lumina = clk, dio, lumina\n        clk.init(clk.OUT, value=1)\n        dio.init(dio.OUT, value=1)\n\n    def _start(self):\n        self.dio.value(0)\n        time.sleep_us(5)\n\n    def _stop(self):\n        self.clk.value(0)\n        self.dio.value(0)\n        time.sleep_us(5)\n        self.clk.value(1)\n        time.sleep_us(5)\n        self.dio.value(1)\n        time.sleep_us(5)\n\n    def _octet(self, b):\n        for i in range(8):\n            self.clk.value(0)\n            self.dio.value(b >> i & 1)\n            time.sleep_us(5)\n            self.clk.value(1)\n            time.sleep_us(5)\n        self.clk.value(0)              # al noualea tact: confirmarea\n        self.dio.value(0)\n        time.sleep_us(5)\n        self.clk.value(1)\n        time.sleep_us(5)\n\n    def _trimite(self, *octeti):\n        self._start()\n        for b in octeti:\n            self._octet(b)\n        self._stop()\n\n    def segmente(self, s):\n        self._trimite(0x40)\n        self._trimite(0xC0, *s)\n        self._trimite(0x88 | self.lumina)\n\n    def numar(self, n):\n        t = \"%4d\" % max(-999, min(9999, n))\n        self.segmente([0x40 if c == \"-\" else 0 if c == \" \" else CIFRE[int(c)] for c in t])\n","max7219.py":"# Matrice de 8 x 8 LED-uri cu MAX7219\nclass Matrice:\n    def __init__(self, din, clk, cs):\n        self.din, self.clk, self.cs = din, clk, cs\n        for p in (din, clk, cs):\n            p.init(p.OUT, value=0)\n        cs.value(1)\n        for r, v in ((15, 0), (12, 1), (11, 7), (9, 0), (10, 4)):\n            self.scrie(r, v)\n        self.arata([0] * 8)\n\n    def scrie(self, registru, valoare):\n        self.cs.value(0)\n        v = registru << 8 | valoare\n        for i in range(15, -1, -1):\n            self.clk.value(0)\n            self.din.value(v >> i & 1)\n            self.clk.value(1)\n        self.cs.value(1)\n\n    def arata(self, randuri):\n        for i, r in enumerate(randuri):\n            self.scrie(i + 1, r)\n","tft.py":"# Ecrane color ST7735 (128 x 160) si ILI9341 (240 x 320), pe SPI\nimport framebuf, time\n\n\ndef culoare(r, g, b):\n    return (r & 0xF8) << 8 | (g & 0xFC) << 3 | b >> 3\n\n\nclass Ecran:\n    def __init__(self, spi, cs, dc, rst=None, latime=128, inaltime=160):\n        self.spi, self.cs, self.dc = spi, cs, dc\n        self.w, self.h = latime, inaltime\n        cs.init(cs.OUT, value=1)\n        dc.init(dc.OUT, value=1)\n        if rst:\n            rst.init(rst.OUT, value=0)\n            time.sleep_ms(10)\n            rst.value(1)\n            time.sleep_ms(120)\n        self.cmd(0x01)                 # repornire\n        time.sleep_ms(120)\n        self.cmd(0x11)                 # iesire din somn\n        time.sleep_ms(120)\n        self.cmd(0x3A, b\"\\x55\" if inaltime > 160 else b\"\\x05\")\n        self.cmd(0x36, b\"\\x48\" if inaltime > 160 else b\"\\xC0\")\n        self.cmd(0x29)\n        self.umple(0)\n\n    def cmd(self, c, date=b\"\"):\n        self.cs.value(0)\n        self.dc.value(0)\n        self.spi.write(bytes((c,)))\n        if date:\n            self.dc.value(1)\n            self.spi.write(date)\n        self.cs.value(1)\n\n    def fereastra(self, x, y, w, h):\n        a, b = x + w - 1, y + h - 1\n        self.cmd(0x2A, bytes((x >> 8, x & 255, a >> 8, a & 255)))\n        self.cmd(0x2B, bytes((y >> 8, y & 255, b >> 8, b & 255)))\n        self.cmd(0x2C)\n\n    def date(self, buf):\n        self.cs.value(0)\n        self.dc.value(1)\n        self.spi.write(buf)\n        self.cs.value(1)\n\n    def dreptunghi(self, x, y, w, h, c):\n        x, y, a, b = max(0, x), max(0, y), min(self.w, x + w), min(self.h, y + h)\n        w, h = a - x, b - y\n        if w <= 0 or h <= 0:\n            return\n        self.fereastra(x, y, w, h)\n        rand = bytes((c >> 8, c & 255)) * w\n        for _ in range(h):\n            self.date(rand)\n\n    def umple(self, c):\n        self.dreptunghi(0, 0, self.w, self.h, c)\n\n    def punct(self, x, y, c):\n        self.dreptunghi(x, y, 1, 1, c)\n\n    def cerc(self, x, y, r, c):\n        for d in range(-r, r + 1):\n            m = int((r * r - d * d) ** 0.5)\n            self.dreptunghi(x - m, y + d, 2 * m + 1, 1, c)\n\n    def linie(self, x0, y0, x1, y1, c):\n        dx, dy = abs(x1 - x0), -abs(y1 - y0)\n        sx, sy = 1 if x0 < x1 else -1, 1 if y0 < y1 else -1\n        e = dx + dy\n        while True:\n            self.punct(x0, y0, c)\n            if x0 == x1 and y0 == y1:\n                return\n            d = 2 * e\n            if d >= dy:\n                e += dy\n                x0 += sx\n            if d <= dx:\n                e += dx\n                y0 += sy\n\n    def text(self, t, x, y, c, fundal=0, marime=1):\n        n = 8 * len(t)\n        b = bytearray(n)\n        f = framebuf.FrameBuffer(b, n, 8, framebuf.MONO_VLSB)\n        f.text(t, 0, 0, 1)\n        n = min(n, (self.w - x) // marime)\n        if n <= 0:\n            return\n        self.fereastra(x, y, n * marime, 8 * marime)\n        aprins, stins = bytes((c >> 8, c & 255)) * marime, bytes((fundal >> 8, fundal & 255)) * marime\n        for j in range(8):\n            rand = b\"\".join([aprins if b[i] >> j & 1 else stins for i in range(n)])\n            for _ in range(marime):\n                self.date(rand)\n","sdcard.py":"# Card SD pe SPI, ca dispozitiv pe blocuri pentru os.mount()\nimport time\n\n\nclass SDCard:\n    def __init__(self, spi, cs):\n        self.spi, self.cs = spi, cs\n        cs.init(cs.OUT, value=1)\n        spi.write(b\"\\xff\" * 10)\n        for _ in range(10):\n            if self.cmd(0, 0, 0x95) == 1:\n                break\n        else:\n            raise OSError(\"cardul SD nu raspunde\")\n        r = self.cmd(8, 0x1AA, 0x87, 4)\n        for _ in range(200):\n            self.cmd(55, 0)\n            if self.cmd(41, 0x40000000) == 0:\n                break\n            time.sleep_ms(10)\n        else:\n            raise OSError(\"cardul SD nu porneste\")\n        self.cmd(58, 0, 0xFF, 4)\n        self.pas = 1 if self.rest[0] & 0x40 else 512      # SDHC numara blocuri, SD octeti\n        self.cmd(9, 0, 0xFF, 0, False)\n        c = bytearray(16)\n        self.primeste(c)\n        if c[0] >> 6 == 1:\n            self.blocuri = ((c[7] & 63) << 16 | c[8] << 8 | c[9]) * 1024 + 1024\n        else:\n            self.blocuri = ((c[6] & 3) << 10 | c[7] << 2 | c[8] >> 6) * 1024\n\n    def cmd(self, n, arg, crc=0xFF, extra=0, gata=True):\n        self.cs.value(0)\n        self.spi.read(1, 0xFF)\n        self.spi.write(bytes((0x40 | n, arg >> 24 & 255, arg >> 16 & 255, arg >> 8 & 255, arg & 255, crc)))\n        r = 0xFF\n        for _ in range(100):\n            r = self.spi.read(1, 0xFF)[0]\n            if not r & 0x80:\n                break\n        self.rest = self.spi.read(extra, 0xFF) if extra else b\"\"\n        if gata:\n            self.cs.value(1)\n            self.spi.write(b\"\\xff\")\n        return r\n\n    def primeste(self, buf):\n        for _ in range(20000):\n            if self.spi.read(1, 0xFF)[0] == 0xFE:\n                break\n        else:\n            raise OSError(\"citirea a esuat\")\n        self.spi.readinto(buf, 0xFF)\n        self.spi.read(2, 0xFF)\n        self.cs.value(1)\n        self.spi.write(b\"\\xff\")\n\n    def readblocks(self, n, buf):\n        m = memoryview(buf)\n        for i in range(0, len(buf), 512):\n            if self.cmd(17, (n + i // 512) * self.pas, 0xFF, 0, False):\n                raise OSError(\"citirea a esuat\")\n            self.primeste(m[i:i + 512])\n\n    def writeblocks(self, n, buf):\n        m = memoryview(buf)\n        for i in range(0, len(buf), 512):\n            if self.cmd(24, (n + i // 512) * self.pas, 0xFF, 0, False):\n                raise OSError(\"scrierea a esuat\")\n            self.spi.write(b\"\\xff\\xfe\")\n            self.spi.write(m[i:i + 512])\n            self.spi.write(b\"\\xff\\xff\")\n            r = 0xFF\n            while r == 0xFF:\n                r = self.spi.read(1, 0xFF)[0]\n            if r & 0x1F != 5:\n                raise OSError(\"scrierea a esuat\")\n            while self.spi.read(1, 0xFF)[0] == 0:\n                pass\n            self.cs.value(1)\n            self.spi.write(b\"\\xff\")\n\n    def ioctl(self, op, arg):\n        if op == 4:\n            return self.blocuri\n        if op == 5:\n            return 512\n","mfrc522.py":"# Cititor RFID MFRC522, pe SPI: numarul unic al cardului\nimport time\n\n\nclass MFRC522:\n    def __init__(self, spi, cs, rst=None):\n        self.spi, self.cs = spi, cs\n        cs.init(cs.OUT, value=1)\n        if rst:\n            rst.init(rst.OUT, value=0)\n            time.sleep_ms(5)\n            rst.value(1)\n            time.sleep_ms(50)\n        self.scrie(0x01, 0x0F)              # repornire\n        time.sleep_ms(50)\n        for r, v in ((0x2A, 0x80), (0x2B, 0xA9), (0x2C, 0x03), (0x2D, 0xE8), (0x15, 0x40), (0x11, 0x3D)):\n            self.scrie(r, v)\n        self.scrie(0x14, self.citeste(0x14) | 3)     # porneste antena\n\n    def scrie(self, r, v):\n        self.cs.value(0)\n        self.spi.write(bytes((r << 1, v)))\n        self.cs.value(1)\n\n    def citeste(self, r):\n        self.cs.value(0)\n        self.spi.write(bytes((r << 1 | 0x80,)))\n        v = self.spi.read(1)[0]\n        self.cs.value(1)\n        return v\n\n    def trimite(self, date, biti=0):\n        self.scrie(0x01, 0)                 # oprire\n        self.scrie(0x04, 0x7F)              # sterge intreruperile\n        self.scrie(0x0A, 0x80)              # goleste memoria tampon\n        for b in date:\n            self.scrie(0x09, b)\n        self.scrie(0x0D, biti)\n        self.scrie(0x01, 0x0C)              # emite si asculta\n        self.scrie(0x0D, 0x80 | biti)\n        for _ in range(200):\n            i = self.citeste(0x04)\n            if i & 0x31:\n                break\n        self.scrie(0x0D, 0)\n        if not i & 0x30 or self.citeste(0x06) & 0x1B:\n            return None\n        return [self.citeste(0x09) for _ in range(self.citeste(0x0A))]\n\n    def card(self):\n        \"\"\"Numarul cardului apropiat, sau None\"\"\"\n        if not self.trimite((0x52,), 7):\n            return None\n        u = self.trimite((0x93, 0x20))\n        if not u or len(u) != 5 or u[0] ^ u[1] ^ u[2] ^ u[3] ^ u[4]:\n            return None\n        return bytes(u[:4])\n","lcd_paralel.py":"# Ecran LCD legat pe 4 fire de date\nimport time\n\n\nclass LCD:\n    def __init__(self, rs, e, date, coloane=16, randuri=2):\n        self.rs, self.e, self.d = rs, e, date\n        for p in (rs, e) + tuple(date):\n            p.init(p.OUT, value=0)\n        time.sleep_ms(50)\n        for v in (3, 3, 3, 2):\n            self._patru(v)\n            time.sleep_ms(5)\n        for v in (0x28, 0x0C, 0x06):\n            self._octet(v, 0)\n        self.sterge()\n\n    def _patru(self, v):\n        for i, p in enumerate(self.d):\n            p.value(v >> i & 1)\n        self.e.value(1)\n        time.sleep_us(2)\n        self.e.value(0)\n        time.sleep_us(50)\n\n    def _octet(self, v, rs):\n        self.rs.value(rs)\n        self._patru(v >> 4)\n        self._patru(v & 15)\n\n    def sterge(self):\n        self._octet(1, 0)\n        time.sleep_ms(2)\n\n    def pozitie(self, coloana, rand):\n        self._octet(0x80 | (coloana + (0, 64, 20, 84)[rand]), 0)\n\n    def scrie(self, text):\n        for c in text:\n            self._octet(ord(c), 1)\n","ssd1306.py":"# MicroPython SSD1306 OLED driver, I2C and SPI interfaces\n\nfrom micropython import const\nimport framebuf\n\n\n# register definitions\nSET_CONTRAST = const(0x81)\nSET_ENTIRE_ON = const(0xA4)\nSET_NORM_INV = const(0xA6)\nSET_DISP = const(0xAE)\nSET_MEM_ADDR = const(0x20)\nSET_COL_ADDR = const(0x21)\nSET_PAGE_ADDR = const(0x22)\nSET_DISP_START_LINE = const(0x40)\nSET_SEG_REMAP = const(0xA0)\nSET_MUX_RATIO = const(0xA8)\nSET_IREF_SELECT = const(0xAD)\nSET_COM_OUT_DIR = const(0xC0)\nSET_DISP_OFFSET = const(0xD3)\nSET_COM_PIN_CFG = const(0xDA)\nSET_DISP_CLK_DIV = const(0xD5)\nSET_PRECHARGE = const(0xD9)\nSET_VCOM_DESEL = const(0xDB)\nSET_CHARGE_PUMP = const(0x8D)\n\n\n# Subclassing FrameBuffer provides support for graphics primitives\n# http://docs.micropython.org/en/latest/pyboard/library/framebuf.html\nclass SSD1306(framebuf.FrameBuffer):\n    def __init__(self, width, height, external_vcc):\n        self.width = width\n        self.height = height\n        self.external_vcc = external_vcc\n        self.pages = self.height // 8\n        self.buffer = bytearray(self.pages * self.width)\n        super().__init__(self.buffer, self.width, self.height, framebuf.MONO_VLSB)\n        self.init_display()\n\n    def init_display(self):\n        for cmd in (\n            SET_DISP,  # display off\n            # address setting\n            SET_MEM_ADDR,\n            0x00,  # horizontal\n            # resolution and layout\n            SET_DISP_START_LINE,  # start at line 0\n            SET_SEG_REMAP | 0x01,  # column addr 127 mapped to SEG0\n            SET_MUX_RATIO,\n            self.height - 1,\n            SET_COM_OUT_DIR | 0x08,  # scan from COM[N] to COM0\n            SET_DISP_OFFSET,\n            0x00,\n            SET_COM_PIN_CFG,\n            0x02 if self.width > 2 * self.height else 0x12,\n            # timing and driving scheme\n            SET_DISP_CLK_DIV,\n            0x80,\n            SET_PRECHARGE,\n            0x22 if self.external_vcc else 0xF1,\n            SET_VCOM_DESEL,\n            0x30,  # 0.83*Vcc\n            # display\n            SET_CONTRAST,\n            0xFF,  # maximum\n            SET_ENTIRE_ON,  # output follows RAM contents\n            SET_NORM_INV,  # not inverted\n            SET_IREF_SELECT,\n            0x30,  # enable internal IREF during display on\n            # charge pump\n            SET_CHARGE_PUMP,\n            0x10 if self.external_vcc else 0x14,\n            SET_DISP | 0x01,  # display on\n        ):  # on\n            self.write_cmd(cmd)\n        self.fill(0)\n        self.show()\n\n    def poweroff(self):\n        self.write_cmd(SET_DISP)\n\n    def poweron(self):\n        self.write_cmd(SET_DISP | 0x01)\n\n    def contrast(self, contrast):\n        self.write_cmd(SET_CONTRAST)\n        self.write_cmd(contrast)\n\n    def invert(self, invert):\n        self.write_cmd(SET_NORM_INV | (invert & 1))\n\n    def rotate(self, rotate):\n        self.write_cmd(SET_COM_OUT_DIR | ((rotate & 1) << 3))\n        self.write_cmd(SET_SEG_REMAP | (rotate & 1))\n\n    def show(self):\n        x0 = 0\n        x1 = self.width - 1\n        if self.width != 128:\n            # narrow displays use centred columns\n            col_offset = (128 - self.width) // 2\n            x0 += col_offset\n            x1 += col_offset\n        self.write_cmd(SET_COL_ADDR)\n        self.write_cmd(x0)\n        self.write_cmd(x1)\n        self.write_cmd(SET_PAGE_ADDR)\n        self.write_cmd(0)\n        self.write_cmd(self.pages - 1)\n        self.write_data(self.buffer)\n\n\nclass SSD1306_I2C(SSD1306):\n    def __init__(self, width, height, i2c, addr=0x3C, external_vcc=False):\n        self.i2c = i2c\n        self.addr = addr\n        self.temp = bytearray(2)\n        self.write_list = [b\"\\x40\", None]  # Co=0, D/C#=1\n        super().__init__(width, height, external_vcc)\n\n    def write_cmd(self, cmd):\n        self.temp[0] = 0x80  # Co=1, D/C#=0\n        self.temp[1] = cmd\n        self.i2c.writeto(self.addr, self.temp)\n\n    def write_data(self, buf):\n        self.write_list[1] = buf\n        self.i2c.writevto(self.addr, self.write_list)\n\n\nclass SSD1306_SPI(SSD1306):\n    def __init__(self, width, height, spi, dc, res, cs, external_vcc=False):\n        self.rate = 10 * 1024 * 1024\n        dc.init(dc.OUT, value=0)\n        res.init(res.OUT, value=0)\n        cs.init(cs.OUT, value=1)\n        self.spi = spi\n        self.dc = dc\n        self.res = res\n        self.cs = cs\n        import time\n\n        self.res(1)\n        time.sleep_ms(1)\n        self.res(0)\n        time.sleep_ms(10)\n        self.res(1)\n        super().__init__(width, height, external_vcc)\n\n    def write_cmd(self, cmd):\n        self.spi.init(baudrate=self.rate, polarity=0, phase=0)\n        self.cs(1)\n        self.dc(0)\n        self.cs(0)\n        self.spi.write(bytearray([cmd]))\n        self.cs(1)\n\n    def write_data(self, buf):\n        self.spi.init(baudrate=self.rate, polarity=0, phase=0)\n        self.cs(1)\n        self.dc(1)\n        self.cs(0)\n        self.spi.write(buf)\n        self.cs(1)\n","lcd_i2c.py":"# Ecran LCD cu adaptor I2C (PCF8574)\nimport time\n\n\nclass LCD:\n    def __init__(self, i2c, adresa=0x27, coloane=16, randuri=2):\n        self.i2c, self.adresa = i2c, adresa\n        self.lumina = 8\n        time.sleep_ms(50)\n        for v in (0x30, 0x30, 0x30, 0x20):\n            self._patru(v)\n            time.sleep_ms(5)\n        for v in (0x28, 0x0C, 0x06):\n            self._octet(v, 0)\n        self.sterge()\n\n    def _patru(self, v):\n        v |= self.lumina\n        self.i2c.writeto(self.adresa, bytes((v | 4, v)))\n\n    def _octet(self, v, rs):\n        self._patru((v & 0xF0) | rs)\n        self._patru(((v << 4) & 0xF0) | rs)\n\n    def sterge(self):\n        self._octet(1, 0)\n        time.sleep_ms(2)\n\n    def pozitie(self, coloana, rand):\n        self._octet(0x80 | (coloana + (0, 64, 20, 84)[rand]), 0)\n\n    def scrie(self, text):\n        for c in text:\n            self._octet(ord(c), 1)\n","bmp280.py":"# BMP280 și BME280: temperatură, presiune și umiditate\nimport struct\n\n\nclass BMP280:\n    def __init__(self, i2c, adresa=0x76):\n        self.i2c, self.a = i2c, adresa\n        self.bme = i2c.readfrom_mem(adresa, 0xD0, 1)[0] == 0x60\n        self.c = struct.unpack('<HhhHhhhhhhhh', i2c.readfrom_mem(adresa, 0x88, 24))\n        if self.bme:\n            e = i2c.readfrom_mem(adresa, 0xE1, 7)\n            self.h = (i2c.readfrom_mem(adresa, 0xA1, 1)[0], struct.unpack('<h', e[:2])[0], e[2],\n                      e[3] << 4 | e[4] & 15, e[5] << 4 | e[4] >> 4, e[6])\n            i2c.writeto_mem(adresa, 0xF2, b'\\x01')\n        i2c.writeto_mem(adresa, 0xF4, b'\\x27')\n\n    def citeste(self):\n        d = self.i2c.readfrom_mem(self.a, 0xF7, 8 if self.bme else 6)\n        p = d[0] << 12 | d[1] << 4 | d[2] >> 4\n        t = d[3] << 12 | d[4] << 4 | d[5] >> 4\n        c = self.c\n        x = (t / 16384 - c[0] / 1024) * c[1]\n        f = x + (t / 131072 - c[0] / 8192) ** 2 * c[2]\n        x = f / 2 - 64000\n        y = x * x * c[8] / 32768 + x * c[7] * 2\n        y = y / 4 + c[6] * 65536\n        x = (c[5] * x * x / 524288 + c[4] * x) / 524288\n        x = (1 + x / 32768) * c[3]\n        q = (1048576 - p - y / 4096) * 6250 / x\n        q += (c[11] * q * q / 2147483648 + q * c[10] / 32768 + c[9]) / 16\n        if not self.bme:\n            return f / 5120, q / 100\n        k = self.h\n        u = d[6] << 8 | d[7]\n        w = f - 76800\n        w = (u - (k[3] * 64 + k[4] / 16384 * w)) * (k[1] / 65536 * (1 + k[5] / 67108864 * w * (1 + k[2] / 67108864 * w)))\n        return f / 5120, q / 100, max(0, min(100, w * (1 - k[0] * w / 524288)))\n"},
    X = {
    "led": {
    "c": "from machine import Pin\nimport time\n\nled = Pin(15, Pin.OUT)\n\nwhile True:\n    led.on()\n    print(\"aprins\")\n    time.sleep(0.7)\n    led.off()\n    print(\"stins\")\n    time.sleep(0.7)\n"
    },
    "blink": {
    "c": "from machine import Pin\nimport time\n\nled = Pin(15, Pin.OUT)\n\nwhile True:\n    led.on()\n    print(\"aprins\")\n    time.sleep(0.7)\n    led.off()\n    print(\"stins\")\n    time.sleep(0.7)\n"
    },
    "sos": {
    "c": "# Semnal SOS în cod Morse\nfrom machine import Pin\nimport time\n\nled = Pin(15, Pin.OUT)\n\n\ndef semnal(durata):\n    led.on()\n    time.sleep(durata)\n    led.off()\n    time.sleep(0.2)\n\n\nwhile True:\n    for durata in (0.2, 0.6, 0.2):\n        for i in range(3):\n            semnal(durata)\n    time.sleep(1.5)\n"
    },
    "dim": {
    "c": "# LED-ul „respiră”: PWM cu factor de umplere între 0 și 65535\nfrom machine import Pin, PWM\nimport time\n\nled = PWM(Pin(11), freq=1000)\n\nwhile True:\n    for p in list(range(0, 256, 5)) + list(range(255, -1, -5)):\n        led.duty_u16(p * 257)\n        time.sleep_ms(20)\n"
    },
    "btn": {
    "c": "# Ține apăsat butonul roșu din circuit\nfrom machine import Pin\nimport time\n\nbuton = Pin(2, Pin.IN, Pin.PULL_UP)\nled = Pin(15, Pin.OUT)\n\nwhile True:\n    # cu PULL_UP, apăsat înseamnă 0\n    led.value(not buton.value())\n    time.sleep_ms(10)\n"
    },
    "pot": {
    "c": "# Potențiometrul reglează luminozitatea\nfrom machine import Pin, ADC, PWM\nimport time\n\ncursor = ADC(26)\nled = PWM(Pin(11), freq=1000)\n\nwhile True:\n    citire = cursor.read_u16()      # 0 ... 65535\n    led.duty_u16(citire)\n    print(citire)\n    time.sleep(0.1)\n"
    },
    "servo": {
    "c": "# Potențiometrul rotește servomotorul\nfrom machine import Pin, ADC, PWM\nimport time\n\ncursor = ADC(26)\nmotor = PWM(Pin(11), freq=50)\n\n\ndef unghi(grade):\n    motor.duty_ns(500_000 + grade * 2_000_000 // 180)\n\n\nwhile True:\n    grade = cursor.read_u16() * 180 // 65535\n    unghi(grade)\n    print(grade)\n    time.sleep(0.1)\n"
    },
    "sonar": {
    "c": "# LED-ul se aprinde când un obiect e la mai puțin de 30 cm\nfrom machine import Pin, time_pulse_us\nimport time\n\ntrig = Pin(9, Pin.OUT)\necho = Pin(8, Pin.IN)\nled = Pin(15, Pin.OUT)\n\nwhile True:\n    trig.on()\n    time.sleep_us(10)\n    trig.off()\n    durata = time_pulse_us(echo, 1, 30000)\n    cm = durata / 58\n    print(\"cm:\", round(cm))\n    led.value(0 < cm < 30)\n    time.sleep(0.2)\n"
    },
    "traffic": {
    "c": "from machine import Pin\nimport time\n\nrosu = Pin(15, Pin.OUT)\ngalben = Pin(14, Pin.OUT)\nverde = Pin(13, Pin.OUT)\n\n\ndef faza(lampa, secunde):\n    for x in (rosu, galben, verde):\n        x.value(x is lampa)\n    time.sleep(secunde)\n\n\nwhile True:\n    faza(verde, 3)\n    faza(galben, 1)\n    faza(rosu, 3)\n"
    },
    "rgb": {
    "c": "# Trece prin toate culorile\nfrom machine import Pin, PWM\nimport time\n\nled = [PWM(Pin(n), freq=1000) for n in (11, 12, 13)]\n\nwhile True:\n    for h in range(0, 768, 6):\n        z, x = divmod(h, 256)\n        c = [(255 - x, x, 0), (0, 255 - x, x), (x, 0, 255 - x)][z]\n        for canal, v in zip(led, c):\n            canal.duty_u16(v * 257)\n        time.sleep_ms(20)\n"
    },
    "ldr": {
    "c": "from machine import Pin, ADC\nimport time\n\nsenzor = ADC(26)\n\nwhile True:\n    volti = senzor.read_u16() * 3.3 / 65535\n    print(\"Lumina: %.2f V\" % volti)\n    time.sleep(0.3)\n"
    },
    "fsr": {
    "c": "from machine import Pin, ADC\nimport time\n\nsenzor = ADC(26)\n\nwhile True:\n    volti = senzor.read_u16() * 3.3 / 65535\n    print(\"Apasare: %.2f V\" % volti)\n    time.sleep(0.3)\n"
    },
    "flex": {
    "c": "from machine import Pin, ADC\nimport time\n\nsenzor = ADC(26)\n\nwhile True:\n    volti = senzor.read_u16() * 3.3 / 65535\n    print(\"Indoire: %.2f V\" % volti)\n    time.sleep(0.3)\n"
    },
    "soil": {
    "c": "from machine import Pin, ADC\nimport time\n\nsenzor = ADC(26)\n\nwhile True:\n    volti = senzor.read_u16() * 3.3 / 65535\n    print(\"Umiditatea solului: %.2f V\" % volti)\n    time.sleep(0.3)\n"
    },
    "rain": {
    "c": "from machine import Pin, ADC\nimport time\n\nsenzor = ADC(26)\n\nwhile True:\n    volti = senzor.read_u16() * 3.3 / 65535\n    print(\"Ploaie: %.2f V\" % volti)\n    time.sleep(0.3)\n"
    },
    "water": {
    "c": "from machine import Pin, ADC\nimport time\n\nsenzor = ADC(26)\n\nwhile True:\n    volti = senzor.read_u16() * 3.3 / 65535\n    print(\"Nivelul apei: %.2f V\" % volti)\n    time.sleep(0.3)\n"
    },
    "mq2": {
    "c": "from machine import Pin, ADC\nimport time\n\nsenzor = ADC(26)\n\nwhile True:\n    volti = senzor.read_u16() * 3.3 / 65535\n    print(\"Gaz: %.2f V\" % volti)\n    time.sleep(0.3)\n"
    },
    "flame": {
    "c": "from machine import Pin, ADC\nimport time\n\nsenzor = ADC(26)\n\nwhile True:\n    volti = senzor.read_u16() * 3.3 / 65535\n    print(\"Flacara: %.2f V\" % volti)\n    time.sleep(0.3)\n"
    },
    "sound": {
    "c": "from machine import Pin, ADC\nimport time\n\nsenzor = ADC(26)\n\nwhile True:\n    volti = senzor.read_u16() * 3.3 / 65535\n    print(\"Sunet: %.2f V\" % volti)\n    time.sleep(0.3)\n"
    },
    "uv": {
    "c": "from machine import Pin, ADC\nimport time\n\nsenzor = ADC(26)\n\nwhile True:\n    volti = senzor.read_u16() * 3.3 / 65535\n    print(\"UV: %.2f V\" % volti)\n    time.sleep(0.3)\n"
    },
    "pulse": {
    "c": "from machine import Pin, ADC\nimport time\n\nsenzor = ADC(26)\n\nwhile True:\n    volti = senzor.read_u16() * 3.3 / 65535\n    print(\"Puls: %.2f V\" % volti)\n    time.sleep(0.3)\n"
    },
    "capc": {
    "c": "from machine import Pin, ADC\nimport time\n\nsenzor = ADC(26)\n\nwhile True:\n    volti = senzor.read_u16() * 3.3 / 65535\n    print(\"Iesire: %.2f V\" % volti)\n    time.sleep(0.3)\n"
    },
    "ind": {
    "c": "from machine import Pin, ADC\nimport time\n\nsenzor = ADC(26)\n\nwhile True:\n    volti = senzor.read_u16() * 3.3 / 65535\n    print(\"Iesire: %.2f V\" % volti)\n    time.sleep(0.3)\n"
    },
    "zen": {
    "c": "from machine import Pin, ADC\nimport time\n\nsenzor = ADC(26)\n\nwhile True:\n    volti = senzor.read_u16() * 3.3 / 65535\n    print(\"Iesire: %.2f V\" % volti)\n    time.sleep(0.3)\n"
    },
    "opamp": {
    "c": "from machine import Pin, ADC\nimport time\n\nsenzor = ADC(26)\n\nwhile True:\n    volti = senzor.read_u16() * 3.3 / 65535\n    print(\"Iesire: %.2f V\" % volti)\n    time.sleep(0.3)\n"
    },
    "gen": {
    "c": "from machine import Pin, ADC\nimport time\n\nsenzor = ADC(26)\n\nwhile True:\n    volti = senzor.read_u16() * 3.3 / 65535\n    print(\"Semnal: %.2f V\" % volti)\n    time.sleep(0.3)\n"
    },
    "tmp36": {
    "c": "from machine import Pin, ADC\nimport time\n\nsenzor = ADC(26)\n\nwhile True:\n    volti = senzor.read_u16() * 3.3 / 65535\n    grade = (volti - 0.5) * 100\n    print(\"%.1f C\" % grade)\n    time.sleep(0.3)\n"
    },
    "ntc": {
    "c": "import math\nfrom machine import Pin, ADC\nimport time\n\nsenzor = ADC(26)\n\nwhile True:\n    volti = senzor.read_u16() * 3.3 / 65535\n    ohmi = 10000 * (3.3 - volti) / max(0.001, volti)\n    kelvin = 1 / (1 / 298.15 + math.log(max(1, ohmi) / 10000) / 3950)\n    print(\"%.1f C\" % (kelvin - 273.15))\n    time.sleep(0.3)\n"
    },
    "sw": {
    "c": "from machine import Pin\nimport time\n\nsenzor = Pin(2, Pin.IN)\n\nwhile True:\n    print(\"Pornit\" if senzor.value() else \"Oprit\")\n    time.sleep(0.3)\n"
    },
    "tilt": {
    "c": "from machine import Pin\nimport time\n\nsenzor = Pin(2, Pin.IN, Pin.PULL_UP)\n\nwhile True:\n    print(\"Inclinat\" if senzor.value() == 0 else \"Drept\")\n    time.sleep(0.3)\n"
    },
    "reed": {
    "c": "from machine import Pin\nimport time\n\nsenzor = Pin(2, Pin.IN, Pin.PULL_UP)\n\nwhile True:\n    print(\"Magnet aproape\" if senzor.value() == 0 else \"Fara magnet\")\n    time.sleep(0.3)\n"
    },
    "pir": {
    "c": "from machine import Pin\nimport time\n\nsenzor = Pin(2, Pin.IN)\n\nwhile True:\n    print(\"Miscare!\" if senzor.value() else \"Liniste\")\n    time.sleep(0.3)\n"
    },
    "hall": {
    "c": "from machine import Pin\nimport time\n\nsenzor = Pin(2, Pin.IN)\n\nwhile True:\n    print(\"Fara magnet\" if senzor.value() else \"Magnet aproape\")\n    time.sleep(0.3)\n"
    },
    "touch": {
    "c": "from machine import Pin\nimport time\n\nsenzor = Pin(2, Pin.IN)\n\nwhile True:\n    print(\"Atins\" if senzor.value() else \"Liber\")\n    time.sleep(0.3)\n"
    },
    "irobs": {
    "c": "from machine import Pin\nimport time\n\nsenzor = Pin(2, Pin.IN)\n\nwhile True:\n    print(\"Drum liber\" if senzor.value() else \"Obstacol\")\n    time.sleep(0.3)\n"
    },
    "line": {
    "c": "from machine import Pin\nimport time\n\nsenzor = Pin(2, Pin.IN)\n\nwhile True:\n    print(\"Linie neagra\" if senzor.value() else \"Suprafata alba\")\n    time.sleep(0.3)\n"
    },
    "buz": {
    "c": "# Gama muzicală\nfrom machine import Pin, PWM\nimport time\n\nbuzer = PWM(Pin(10))\n\nfor nota in (262, 294, 330, 349, 392, 440, 494, 523):\n    buzer.freq(nota)\n    buzer.duty_u16(32768)\n    time.sleep(0.3)\n    buzer.duty_u16(0)\n    time.sleep(0.05)\n"
    },
    "laser": {
    "c": "from machine import Pin\nimport time\n\nlaser = Pin(10, Pin.OUT)\n\nwhile True:\n    laser.on()\n    print(\"aprins\")\n    time.sleep(0.7)\n    laser.off()\n    print(\"stins\")\n    time.sleep(0.7)\n"
    },
    "relay": {
    "c": "from machine import Pin\nimport time\n\nreleu = Pin(9, Pin.OUT)\n\nwhile True:\n    releu.on()\n    print(\"aprins\")\n    time.sleep(1.5)\n    releu.off()\n    print(\"stins\")\n    time.sleep(1.5)\n"
    },
    "neo8": {
    "c": "# Curcubeu care se plimbă\nfrom machine import Pin\nimport neopixel\nimport time\n\nN = 8\nbanda = neopixel.NeoPixel(Pin(8), N)\n\n\ndef culoare(h):\n    z, x = divmod(h % 768, 256)\n    return [(255 - x, x, 0), (0, 255 - x, x), (x, 0, 255 - x)][z]\n\n\npas = 0\nwhile True:\n    for i in range(N):\n        banda[i] = culoare(pas + i * 768 // N)\n    banda.write()\n    pas += 12\n    time.sleep_ms(30)\n"
    },
    "neo12": {
    "c": "# Curcubeu care se plimbă\nfrom machine import Pin\nimport neopixel\nimport time\n\nN = 12\nbanda = neopixel.NeoPixel(Pin(8), N)\n\n\ndef culoare(h):\n    z, x = divmod(h % 768, 256)\n    return [(255 - x, x, 0), (0, 255 - x, x), (x, 0, 255 - x)][z]\n\n\npas = 0\nwhile True:\n    for i in range(N):\n        banda[i] = culoare(pas + i * 768 // N)\n    banda.write()\n    pas += 12\n    time.sleep_ms(30)\n"
    },
    "dht22": {
    "c": "from machine import Pin\nimport dht\nimport time\n\nsenzor = dht.DHT22(Pin(2))\n\nwhile True:\n    time.sleep(2)\n    senzor.measure()\n    print(\"%.1f C   %.0f %%\" % (senzor.temperature(), senzor.humidity()))\n"
    },
    "dht11": {
    "c": "from machine import Pin\nimport dht\nimport time\n\nsenzor = dht.DHT11(Pin(2))\n\nwhile True:\n    time.sleep(2)\n    senzor.measure()\n    print(\"%.1f C   %.0f %%\" % (senzor.temperature(), senzor.humidity()))\n"
    },
    "ds18b20": {
    "c": "from machine import Pin\nimport onewire, ds18x20\nimport time\n\nsonde = ds18x20.DS18X20(onewire.OneWire(Pin(6)))\nadrese = sonde.scan()\nprint(\"Sonde gasite:\", len(adrese))\n\nwhile True:\n    sonde.convert_temp()\n    time.sleep_ms(750)\n    for a in adrese:\n        print(\"%.2f C\" % sonde.read_temp(a))\n"
    },
    "oled": {
    "c": "from machine import Pin, I2C\nimport time\nfrom ssd1306 import SSD1306_I2C\n\ni2c = I2C(0, sda=Pin(4), scl=Pin(5), freq=400000)\necran = SSD1306_I2C(128, 64, i2c)\n\nx, pas = 0, 3\nwhile True:\n    ecran.fill(0)\n    ecran.text(\"Salut, Pico!\", 16, 6)\n    ecran.rect(0, 24, 128, 40, 1)\n    ecran.fill_rect(x + 4, 38, 12, 12, 1)\n    ecran.show()\n    x += pas\n    if not 0 <= x <= 108:\n        pas = -pas\n        x += pas\n    time.sleep_ms(30)\n",
    "f": [
    "ssd1306.py"
    ]
    },
    "lcd": {
    "c": "from machine import Pin, I2C\nimport time\nfrom lcd_i2c import LCD\n\ni2c = I2C(0, sda=Pin(4), scl=Pin(5), freq=400000)\necran = LCD(i2c)\necran.scrie(\"Salut, Pico!\")\n\nsecunde = 0\nwhile True:\n    ecran.pozitie(0, 1)\n    ecran.scrie(\"Secunde: %d\" % secunde)\n    secunde += 1\n    time.sleep(1)\n",
    "f": [
    "lcd_i2c.py"
    ]
    },
    "lcd20": {
    "c": "from machine import Pin, I2C\nimport time\nfrom lcd_i2c import LCD\n\ni2c = I2C(0, sda=Pin(4), scl=Pin(5), freq=400000)\necran = LCD(i2c, coloane=20, randuri=4)\necran.scrie(\"Salut, Pico!\")\n\nsecunde = 0\nwhile True:\n    ecran.pozitie(0, 1)\n    ecran.scrie(\"Secunde: %d\" % secunde)\n    secunde += 1\n    time.sleep(1)\n",
    "f": [
    "lcd_i2c.py"
    ]
    },
    "bmp280": {
    "c": "from machine import Pin, I2C\nimport time\nfrom bmp280 import BMP280\n\ni2c = I2C(0, sda=Pin(4), scl=Pin(5), freq=400000)\nsenzor = BMP280(i2c)\n\nwhile True:\n    t, p = senzor.citeste()\n    print(\"%.1f C   %.0f hPa\" % (t, p))\n    time.sleep(0.5)\n",
    "f": [
    "bmp280.py"
    ]
    },
    "bme280": {
    "c": "from machine import Pin, I2C\nimport time\nfrom bmp280 import BMP280\n\ni2c = I2C(0, sda=Pin(4), scl=Pin(5), freq=400000)\nsenzor = BMP280(i2c)\n\nwhile True:\n    t, p, u = senzor.citeste()\n    print(\"%.1f C   %.0f hPa   %.0f %%\" % (t, p, u))\n    time.sleep(0.5)\n",
    "f": [
    "bmp280.py"
    ]
    },
    "mpu": {
    "c": "# Înclinarea citită direct din registrele senzorului\nfrom machine import Pin, I2C\nimport time\nimport struct, math\n\ni2c = I2C(0, sda=Pin(4), scl=Pin(5), freq=400000)\ni2c.writeto_mem(0x68, 0x6B, b'\\x00')     # pornește senzorul\n\nwhile True:\n    x, y, z = struct.unpack('>hhh', i2c.readfrom_mem(0x68, 0x3B, 6))\n    a = math.degrees(math.atan2(y, z))\n    b = math.degrees(math.atan2(-x, math.sqrt(y * y + z * z)))\n    print(\"%.0f  %.0f\" % (a, b))\n    time.sleep(0.2)\n"
    },
    "rtc": {
    "c": "# Ora din ceasul DS3231, în cod BCD\nfrom machine import Pin, I2C\nimport time\n\ni2c = I2C(0, sda=Pin(4), scl=Pin(5), freq=400000)\n\n\ndef zecimal(v):\n    return (v >> 4) * 10 + (v & 15)\n\n\nwhile True:\n    s, m, h, _, zi, luna, an = [zecimal(v) for v in i2c.readfrom_mem(0x68, 0, 7)]\n    print(\"%02d.%02d.20%02d  %02d:%02d:%02d\" % (zi, luna, an, h, m, s))\n    time.sleep(1)\n"
    },
    "bh1750": {
    "c": "from machine import Pin, I2C\nimport time\n\ni2c = I2C(0, sda=Pin(4), scl=Pin(5), freq=400000)\ni2c.writeto(0x23, b'\\x10')\n\nwhile True:\n    time.sleep(0.3)\n    d = i2c.readfrom(0x23, 2)\n    print(\"%d lx\" % ((d[0] << 8 | d[1]) / 1.2))\n"
    },
    "ina219": {
    "c": "from machine import Pin, I2C\nimport time\nimport struct\n\ni2c = I2C(0, sda=Pin(4), scl=Pin(5), freq=400000)\ni2c.writeto_mem(0x40, 5, b'\\x10\\x00')     # calibrare pentru rezistorul de 0,1 ohmi\n\nwhile True:\n    u = (struct.unpack('>H', i2c.readfrom_mem(0x40, 2, 2))[0] >> 3) * 0.004\n    i = struct.unpack('>h', i2c.readfrom_mem(0x40, 4, 2))[0] / 10\n    print(\"%.1f mA   %.2f V\" % (i, u))\n    time.sleep(0.5)\n"
    },
    "joy": {
    "c": "from machine import Pin, ADC\nimport time\n\nx = ADC(26)\ny = ADC(27)\nbuton = Pin(2, Pin.IN, Pin.PULL_UP)\n\nwhile True:\n    print(x.read_u16() >> 6, y.read_u16() >> 6, \"apasat\" if buton.value() == 0 else \"\")\n    time.sleep(0.2)\n"
    },
    "dc": {
    "c": "# Turația se reglează cu PWM\nfrom machine import Pin, PWM\nimport time\n\nmotor = PWM(Pin(11), freq=1000)\n\nwhile True:\n    for procent in (30, 60, 100, 0):\n        motor.duty_u16(procent * 65535 // 100)\n        print(procent, \"%\")\n        time.sleep(1.5)\n"
    },
    "fan": {
    "c": "# Turația se reglează cu PWM\nfrom machine import Pin, PWM\nimport time\n\nmotor = PWM(Pin(11), freq=1000)\n\nwhile True:\n    for procent in (30, 60, 100, 0):\n        motor.duty_u16(procent * 65535 // 100)\n        print(procent, \"%\")\n        time.sleep(1.5)\n"
    },
    "vib": {
    "c": "# Turația se reglează cu PWM\nfrom machine import Pin, PWM\nimport time\n\nmotor = PWM(Pin(11), freq=1000)\n\nwhile True:\n    for procent in (30, 60, 100, 0):\n        motor.duty_u16(procent * 65535 // 100)\n        print(procent, \"%\")\n        time.sleep(1.5)\n"
    },
    "pump": {
    "c": "# Turația se reglează cu PWM\nfrom machine import Pin, PWM\nimport time\n\nmotor = PWM(Pin(11), freq=1000)\n\nwhile True:\n    for procent in (30, 60, 100, 0):\n        motor.duty_u16(procent * 65535 // 100)\n        print(procent, \"%\")\n        time.sleep(1.5)\n"
    },
    "lock": {
    "c": "from machine import Pin\nimport time\n\nzavor = Pin(11, Pin.OUT)\n\nwhile True:\n    zavor.on()\n    print(\"deschis\")\n    time.sleep(1.5)\n    zavor.off()\n    print(\"inchis\")\n    time.sleep(1.5)\n"
    },
    "mm": {
    "c": "# Turația se reglează cu PWM\nfrom machine import Pin, PWM\nimport time\n\nmotor = PWM(Pin(11), freq=1000)\n\nwhile True:\n    for procent in (30, 60, 100, 0):\n        motor.duty_u16(procent * 65535 // 100)\n        print(procent, \"%\")\n        time.sleep(1.5)\n"
    },
    "l298": {
    "c": "from machine import Pin, PWM\nimport time\n\nputere = PWM(Pin(11), freq=1000)\nin1 = Pin(10, Pin.OUT)\nin2 = Pin(9, Pin.OUT)\n\n\ndef motor(viteza):              # -100 ... 100\n    in1.value(viteza > 0)\n    in2.value(viteza < 0)\n    putere.duty_u16(abs(viteza) * 65535 // 100)\n\n\nwhile True:\n    for v in (100, 0, -60, 0):\n        motor(v)\n        print(v)\n        time.sleep(1.5)\n"
    },
    "scope": {
    "c": "# Canalul 1: PWM. Canalul 2: semnal făcut din program.\nfrom machine import Pin, PWM\nimport time\n\nPWM(Pin(11), freq=490, duty_u16=23000)\niesire = Pin(10, Pin.OUT)\n\nwhile True:\n    iesire.on()\n    time.sleep_ms(3)\n    iesire.off()\n    time.sleep_ms(5)\n"
    },
    "cap": {
    "c": "# Condensatorul se încarcă prin rezistor. Deschide „Grafic” ca să vezi curba.\nfrom machine import Pin, ADC\nimport time\n\nsursa = Pin(10, Pin.OUT)\nmasura = ADC(26)\n\nwhile True:\n    sursa.toggle()\n    for i in range(40):\n        print(masura.read_u16() * 3.3 / 65535)\n        time.sleep_ms(50)\n"
    },
    "bar10": {
    "c": "from machine import Pin\nimport time\n\nbare = [Pin(n, Pin.OUT) for n in (2, 3, 6, 7, 8, 9, 10, 11, 12, 13)]\n\nwhile True:\n    for nivel in list(range(11)) + list(range(9, 0, -1)):\n        for i, b in enumerate(bare):\n            b.value(i < nivel)\n        time.sleep_ms(120)\n"
    },
    "and": {
    "c": "# Tabelul de adevăr, scris de program\nfrom machine import Pin\nimport time\n\na = Pin(10, Pin.OUT)\nb = Pin(11, Pin.OUT)\n\nwhile True:\n    for x in (0, 1):\n        for y in (0, 1):\n            a.value(x)\n            b.value(y)\n            print(\"A=%d  B=%d\" % (x, y))\n            time.sleep(1)\n"
    },
    "or": {
    "c": "# Tabelul de adevăr, scris de program\nfrom machine import Pin\nimport time\n\na = Pin(10, Pin.OUT)\nb = Pin(11, Pin.OUT)\n\nwhile True:\n    for x in (0, 1):\n        for y in (0, 1):\n            a.value(x)\n            b.value(y)\n            print(\"A=%d  B=%d\" % (x, y))\n            time.sleep(1)\n"
    },
    "xor": {
    "c": "# Tabelul de adevăr, scris de program\nfrom machine import Pin\nimport time\n\na = Pin(10, Pin.OUT)\nb = Pin(11, Pin.OUT)\n\nwhile True:\n    for x in (0, 1):\n        for y in (0, 1):\n            a.value(x)\n            b.value(y)\n            print(\"A=%d  B=%d\" % (x, y))\n            time.sleep(1)\n"
    },
    "nand": {
    "c": "# Tabelul de adevăr, scris de program\nfrom machine import Pin\nimport time\n\na = Pin(10, Pin.OUT)\nb = Pin(11, Pin.OUT)\n\nwhile True:\n    for x in (0, 1):\n        for y in (0, 1):\n            a.value(x)\n            b.value(y)\n            print(\"A=%d  B=%d\" % (x, y))\n            time.sleep(1)\n"
    },
    "not": {
    "c": "# Tabelul de adevăr, scris de program\nfrom machine import Pin\nimport time\n\na = Pin(10, Pin.OUT)\n\nwhile True:\n    for x in (0, 1):\n        a.value(x)\n        print(\"A=%d\" % x)\n        time.sleep(1)\n"
    },
    "ne555": {
    "c": "# Circuitul clipește singur, fără program!\nimport time\n\nwhile True:\n    time.sleep(1)\n"
    },
    "dip": {
    "c": "from machine import Pin\nimport time\n\ncomutatoare = [Pin(n, Pin.IN, Pin.PULL_UP) for n in (2, 3, 6, 7)]\n\nwhile True:\n    valoare = 0\n    for i, c in enumerate(comutatoare):\n        valoare |= (1 - c.value()) << i\n    print(valoare)\n    time.sleep(0.3)\n"
    },
    "enc": {
    "c": "# Rotește axul: citirea se face în întrerupere\nfrom machine import Pin\nimport time\n\nclk = Pin(2, Pin.IN, Pin.PULL_UP)\ndt = Pin(3, Pin.IN, Pin.PULL_UP)\npozitie = 0\n\n\ndef pas(pin):\n    global pozitie\n    pozitie += 1 if dt.value() else -1\n\n\nclk.irq(pas, Pin.IRQ_FALLING)\n\nwhile True:\n    print(pozitie)\n    time.sleep(0.2)\n"
    },
    "heat": {
    "c": "# Regulator PI: ține blocul la 45 de grade\nfrom machine import Pin, ADC, PWM\nimport time\n\nincalzire = PWM(Pin(11), freq=1000)\nsenzor = ADC(26)\ntinta, suma = 45, 0\nKp, Ki = 30, 3\n\nwhile True:\n    grade = senzor.read_u16() * 3.3 / 65535 * 100\n    eroare = tinta - grade\n    suma = max(0, min(255, suma + Ki * eroare * 0.2))\n    putere = max(0, min(255, Kp * eroare + suma))\n    incalzire.duty_u16(int(putere) * 257)\n    print(tinta, \"%.1f\" % grade)\n    time.sleep(0.2)\n"
    },
    "mencod": {
    "c": "# Turația măsurată cu encoderul, 20 de impulsuri pe rotație\nfrom machine import Pin, PWM\nimport time\n\nmotor = PWM(Pin(11), freq=1000, duty_u16=46000)\nimpulsuri = 0\n\n\ndef canal(pin):\n    global impulsuri\n    impulsuri += 1\n\n\nPin(2, Pin.IN).irq(canal, Pin.IRQ_RISING)\n\nwhile True:\n    inainte = impulsuri\n    time.sleep(0.5)\n    print((impulsuri - inainte) * 6, \"rot/min\")\n"
    },
    "ic595": {
    "c": "# 74HC595: opt LED-uri cu trei pini\nfrom machine import Pin\nimport time\n\ndate = Pin(13, Pin.OUT)\nblocare = Pin(10, Pin.OUT)\nceas = Pin(14, Pin.OUT)\n\n\ndef trimite(v):\n    blocare.off()\n    for i in range(7, -1, -1):\n        date.value(v >> i & 1)\n        ceas.on()\n        ceas.off()\n    blocare.on()\n\n\nn = 0\nwhile True:\n    trimite(n & 255)\n    n += 1\n    time.sleep_ms(200)\n"
    },
    "tm1637": {
    "c": "# Cronometru pe afișajul cu 4 cifre\nfrom machine import Pin\nimport time\nfrom tm1637 import TM1637\n\nafisaj = TM1637(clk=Pin(2), dio=Pin(3))\n\nsecunde = 0\nwhile True:\n    afisaj.numar(secunde)\n    secunde += 1\n    time.sleep(1)\n",
    "f": [
    "tm1637.py"
    ]
    },
    "matrix": {
    "c": "# O inimă care bate pe matricea 8 x 8\nfrom machine import Pin\nimport time\nfrom max7219 import Matrice\n\nmatrice = Matrice(din=Pin(14), clk=Pin(13), cs=Pin(12))\nMARE = (0, 102, 255, 255, 255, 126, 60, 24)\nMICA = (0, 0, 36, 126, 126, 60, 24, 0)\n\nwhile True:\n    for desen in (MARE, MICA):\n        matrice.arata(desen)\n        time.sleep(0.4)\n",
    "f": [
    "max7219.py"
    ]
    },
    "keypad": {
    "c": "# Apasă tastele: apar în monitorul serial\nfrom machine import Pin\nimport time\n\nranduri = [Pin(n, Pin.OUT, value=1) for n in (11, 10, 9, 8)]\ncoloane = [Pin(n, Pin.IN, Pin.PULL_UP) for n in (7, 6, 3, 2)]\nTASTE = (\"123A\", \"456B\", \"789C\", \"*0#D\")\n\n\ndef citeste():\n    for r, rand in enumerate(randuri):\n        rand.value(0)\n        apasate = [c for c, coloana in enumerate(coloane) if not coloana.value()]\n        rand.value(1)\n        if apasate:\n            return TASTE[r][apasate[0]]\n    return \"\"\n\n\nveche = \"\"\nwhile True:\n    tasta = citeste()\n    if tasta and tasta != veche:\n        print(tasta)\n    veche = tasta\n    time.sleep_ms(20)\n"
    },
    "stepper": {
    "c": "# O rotație într-un sens, apoi în celălalt\nfrom machine import Pin\nimport time\n\nbobine = [Pin(n, Pin.OUT) for n in (10, 11, 12, 13)]\nfaza = 0\n\n\ndef pasi(n):\n    global faza\n    for _ in range(abs(n)):\n        faza = (faza + (1 if n > 0 else -1)) % 4\n        for i, b in enumerate(bobine):\n            b.value(i in (faza, (faza + 1) % 4))\n        time.sleep_us(2440)\n\n\nwhile True:\n    pasi(2048)\n    time.sleep(0.5)\n    pasi(-2048)\n    time.sleep(0.5)\n"
    },
    "irrx": {
    "c": "# Telecomandă cu protocol NEC: durata dintre fronturi spune ce bit a sosit\nfrom machine import Pin\nimport time\n\ncod = biti = ultim = 0\ngata = None\n\n\ndef front(pin):\n    global cod, biti, ultim, gata\n    acum = time.ticks_us()\n    d = time.ticks_diff(acum, ultim)\n    ultim = acum\n    if d > 12000:                 # începutul cadrului\n        cod = biti = 0\n    elif d < 3000:\n        cod |= (d > 1700) << biti\n        biti += 1\n        if biti == 32:\n            gata = cod >> 16 & 255\n\n\nPin(2, Pin.IN).irq(front, Pin.IRQ_FALLING)\n\nwhile True:\n    if gata is not None:\n        print(\"Tasta:\", gata)\n        gata = None\n    time.sleep_ms(20)\n"
    },
    "tft18": {
    "c": "# Ecran color ST7735\nfrom machine import Pin, SPI\nimport time\nfrom tft import Ecran, culoare\n\nspi = SPI(0, baudrate=20_000_000, sck=Pin(18), mosi=Pin(19), miso=Pin(16))\necran = Ecran(spi, cs=Pin(12), dc=Pin(11), rst=Pin(10))\n\ncerul, galben = culoare(0, 40, 90), culoare(255, 210, 0)\necran.umple(cerul)\necran.text(\"Culori!\", 8, 8, galben, cerul, 2)\necran.dreptunghi(10, 40, 50, 30, culoare(220, 30, 30))\necran.cerc(94, 56, 18, culoare(40, 160, 255))\n\nx = 0\nwhile True:\n    ecran.dreptunghi(x, 130, 14, 14, cerul)\n    x = (x + 4) % 114\n    ecran.dreptunghi(x, 130, 14, 14, galben)\n    time.sleep_ms(60)\n",
    "f": [
    "tft.py"
    ]
    },
    "tft24": {
    "c": "# Grafic pe ecranul ILI9341\nfrom machine import Pin, SPI\nimport math, time\nfrom tft import Ecran, culoare\n\nspi = SPI(0, baudrate=20_000_000, sck=Pin(18), mosi=Pin(19), miso=Pin(16))\necran = Ecran(spi, cs=Pin(12), dc=Pin(11), rst=Pin(10), latime=240, inaltime=320)\n\nverde = culoare(60, 230, 120)\necran.text(\"Sinus\", 14, 14, 0xFFFF, 0, 3)\necran.linie(8, 180, 232, 180, culoare(120, 120, 120))\n\nx = 8\nwhile True:\n    ecran.dreptunghi(x, 80, 4, 200, 0)\n    ecran.punct(x, 180, culoare(120, 120, 120))\n    ecran.dreptunghi(x, int(180 - 90 * math.sin(x / 18)), 3, 3, verde)\n    x = x + 1 if x < 230 else 8\n    time.sleep_ms(10)\n",
    "f": [
    "tft.py"
    ]
    },
    "sd": {
    "c": "# Scrie măsurători într-un fișier de pe card\nfrom machine import Pin, SPI\nimport os, time\nfrom sdcard import SDCard\n\nspi = SPI(0, baudrate=20_000_000, sck=Pin(18), mosi=Pin(19), miso=Pin(16))\nos.mount(SDCard(spi, Pin(12)), \"/sd\")\n\nn = 0\nwhile True:\n    with open(\"/sd/date.txt\", \"a\") as f:\n        f.write(\"masuratoarea %d\\n\" % n)\n    with open(\"/sd/date.txt\") as f:\n        print(f.read().split(\"\\n\")[-2], \"   \", os.stat(\"/sd/date.txt\")[6], \"octeti\")\n    n += 1\n    time.sleep(0.6)\n",
    "f": [
    "sdcard.py"
    ]
    },
    "rfid": {
    "c": "# Apropie un card: alege-l din butoanele piesei\nfrom machine import Pin, SPI\nimport time\nfrom mfrc522 import MFRC522\n\nspi = SPI(0, baudrate=4_000_000, sck=Pin(18), mosi=Pin(19), miso=Pin(16))\ncititor = MFRC522(spi, cs=Pin(12), rst=Pin(11))\nprint(\"Apropie un card\")\n\nvazut = None\nwhile True:\n    c = cititor.card()\n    if c and c != vazut:\n        print(\"Card:\", \" \".join(\"%02X\" % b for b in c))\n    vazut = c\n    time.sleep(0.2)\n",
    "f": [
    "mfrc522.py"
    ]
    },
    "max6675": {
    "c": "# Termocuplu: 16 biți citiți pe SPI făcut din pini\nfrom machine import Pin, SoftSPI\nimport time\n\ncs = Pin(7, Pin.OUT, value=1)\nspi = SoftSPI(baudrate=500_000, sck=Pin(8), mosi=Pin(28), miso=Pin(6))\n\nwhile True:\n    cs.off()\n    d = spi.read(2)\n    cs.on()\n    print(\"%.2f C\" % ((d[0] << 8 | d[1]) >> 3 and ((d[0] << 8 | d[1]) >> 3) / 4))\n    time.sleep(0.5)\n"
    },
    "hx711": {
    "c": "# Cântar: 24 de biți citiți de la HX711\nfrom machine import Pin\nimport time\n\ndate = Pin(3, Pin.IN)\nceas = Pin(2, Pin.OUT, value=0)\nZERO, SCARA = 8000, 420\n\n\ndef citeste():\n    while date.value():\n        pass\n    v = 0\n    for _ in range(24):\n        ceas.on()\n        ceas.off()\n        v = v << 1 | date.value()\n    ceas.on()                     # al 25-lea impuls: amplificare 128\n    ceas.off()\n    return v - (1 << 24) if v & 0x800000 else v\n\n\nwhile True:\n    print(\"%.1f g\" % ((citeste() - ZERO) / SCARA))\n    time.sleep(0.4)\n"
    },
    "lcdp": {
    "c": "from machine import Pin\nimport time\nfrom lcd_paralel import LCD\n\necran = LCD(Pin(14), Pin(13), [Pin(n) for n in (7, 6, 3, 2)])\necran.scrie(\"Salut, Pico!\")\n\nsecunde = 0\nwhile True:\n    ecran.pozitie(0, 1)\n    ecran.scrie(\"Secunde: %d\" % secunde)\n    secunde += 1\n    time.sleep(1)\n",
    "f": [
    "lcd_paralel.py"
    ]
    },
    "bt": {
    "c": "# Bluetooth HC-05: scrie A sau S în căsuța piesei\nfrom machine import Pin, UART\nimport time\n\nbt = UART(1, baudrate=9600, tx=Pin(8), rx=Pin(9))\nled = Pin(25, Pin.OUT)\nbt.write(\"Conectat!\\r\\n\")\n\nwhile True:\n    if bt.any():\n        c = bt.read(1)\n        if c == b\"A\":\n            led.on()\n            bt.write(\"LED aprins\\r\\n\")\n        elif c == b\"S\":\n            led.off()\n            bt.write(\"LED stins\\r\\n\")\n    time.sleep_ms(10)\n"
    },
    "gps": {
    "c": "# Poziția din propozițiile NMEA trimise de modul\nfrom machine import Pin, UART\nimport time\n\ngps = UART(1, baudrate=9600, tx=Pin(8), rx=Pin(9), timeout=100, timeout_char=20)\n\n\ndef grade(v, semn):\n    v = float(v)\n    g = int(v / 100)\n    g += (v - g * 100) / 60\n    return -g if semn in \"SW\" else g\n\n\nwhile True:\n    linie = gps.readline() if gps.any() else None\n    if linie and b\"GGA\" in linie:\n        c = linie.decode().split(\",\")\n        if len(c) > 7 and c[2]:\n            print(\"%.4f, %.4f   sateliti: %d\" % (grade(c[2], c[3]), grade(c[4], c[5]), int(c[7])))\n    time.sleep_ms(50)\n"
    },
    "a02": {
    "c": "# Senzor de nivel A02YYUW: 0xFF, distanța pe doi octeți, suma\nfrom machine import Pin, UART\nimport time\n\nsenzor = UART(1, baudrate=9600, tx=Pin(8), rx=Pin(9))\n\nwhile True:\n    if senzor.any() >= 4 and senzor.read(1) == b\"\\xff\":\n        a, b, s = senzor.read(3)\n        if (0xFF + a + b) & 255 == s:\n            print(\"%.1f cm\" % ((a << 8 | b) / 10))\n    time.sleep_ms(5)\n"
    },
    "seg7": {
    "c": "# Cifrele de la 0 la 9\nfrom machine import Pin\nimport time\n\nsegmente = [Pin(n, Pin.OUT) for n in (2, 3, 6, 7, 8, 9, 10)]     # a b c d e f g\nCIFRE = (0x3F, 0x06, 0x5B, 0x4F, 0x66, 0x6D, 0x7D, 0x07, 0x7F, 0x6F)\n\nwhile True:\n    for c in CIFRE:\n        for i, s in enumerate(segmente):\n            s.value(c >> i & 1)\n        time.sleep(0.6)\n"
    },
    "flow": {
    "c": "# Debit: 7,5 impulsuri pe secundă pentru fiecare litru pe minut\nfrom machine import Pin\nimport time\n\nimpulsuri = 0\n\n\ndef trece(pin):\n    global impulsuri\n    impulsuri += 1\n\n\nPin(2, Pin.IN, Pin.PULL_UP).irq(trece, Pin.IRQ_FALLING)\n\nwhile True:\n    inainte = impulsuri\n    time.sleep(1)\n    print(\"%.1f litri/minut\" % ((impulsuri - inainte) / 7.5))\n"
    },
    "nema": {
    "c": "# Motor NEMA17 cu driver: 200 de pași pe rotație\nfrom machine import Pin\nimport time\n\npas = Pin(3, Pin.OUT)\nsens = Pin(6, Pin.OUT)\n\n\ndef roteste(n, pauza=2500):\n    sens.value(n > 0)\n    for _ in range(abs(n)):\n        pas.on()\n        time.sleep_us(10)\n        pas.off()\n        time.sleep_us(pauza)\n\n\nwhile True:\n    roteste(200)\n    time.sleep(0.5)\n    roteste(-200)\n    time.sleep(0.5)\n"
    },
    "vl53": {
    "c": "# Distanța cu laser: măsurare simplă prin registre\nfrom machine import Pin, I2C\nimport time\nimport struct\n\ni2c = I2C(0, sda=Pin(4), scl=Pin(5), freq=400000)\nADR = 0x29\nprint(\"Model: 0x%02X\" % i2c.readfrom_mem(ADR, 0xC0, 1)[0])\n\nwhile True:\n    i2c.writeto_mem(ADR, 0x00, b\"\\x01\")             # pornește o măsurare\n    while not i2c.readfrom_mem(ADR, 0x13, 1)[0] & 7:\n        time.sleep_ms(2)\n    mm = struct.unpack(\">H\", i2c.readfrom_mem(ADR, 0x1E, 2))[0]\n    i2c.writeto_mem(ADR, 0x0B, b\"\\x01\")\n    print(mm, \"mm\")\n    time.sleep(0.2)\n"
    }
    };
  // mută pinii unui program Python de pe o placă pe alta; piesele spun ce pini sunt legați la circuitele SPI și UART
  function move(code, from, to, types) {
    if (from === to) return code; const has = (...l) => types.some(t => l.includes(t)), pm = b => ({ ...Circuit.PMS[b], ...Circuit.over(b, has) }), a = pm(from), z = pm(to), m = {}; for (const k in a) m[a[k]] = z[k]; for (const k of Object.keys({ ...Circuit.over(from, has), ...Circuit.over(to, has) })) m[a[k]] = z[k]; if (from === 'pico') m[25] = 2; else if (from === 'esp32py' && to === 'pico' && has('bt')) m[2] = 25;
    const e = to === 'esp32py'; return code.split('\n').map(l => { const i = l.indexOf('#'), h = i >= 0 ? l.slice(i) : ''; let c = i >= 0 ? l.slice(0, i) : l; const P = n => m[n] ?? n;
      if (e) c = c.replace(/\bADC\((26|27|28)\)/g, 'ADC(Pin($1), atten=ADC.ATTN_11DB)').replace(/\bSPI\(0,/g, 'SPI(2,').replace(/\bUART\([01],/g, 'UART(2,'); c = c.replace(/\bPin\((\d+)/g, (_, n) => 'Pin(' + P(n)); if (/\bPin\([a-z_]+\b/.test(c)) c = c.replace(/\bin \(([\d, ]+)\)/g, (_, q) => 'in (' + q.replace(/\d+/g, P) + ')');
      if (!e) c = c.replace(/\bADC\(Pin\((\d+)\)(?:, *atten=ADC\.ATTN_11DB)?\)/g, 'ADC($1)').replace(/\bSPI\(2,/g, 'SPI(0,').replace(/\bUART\(2,/g, 'UART(1,'); return c + h; }).join('\n');
  }
  const get = (t, b = 'pico') => { const e = X[t]; return e && { code: move(e.c, 'pico', b, [t]), files: Object.fromEntries((e.f || []).map(f => [f, L[f]])) }; };
  return { L, X, get, move };
})();
if (typeof module !== 'undefined') module.exports = PyEx;
