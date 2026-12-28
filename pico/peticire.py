# Imaginea MicroPython (ports/rp2, BOARD=RPI_PICO, v1.24.1): scrierea în flash trece prin emulator.
# Adresele vin din arm-none-eabi-nm firmware.elf și din secțiunea .data (VMA 0x200000c0, LMA 0x1004d458).
import struct, sys
b = bytearray(open(sys.argv[1], 'rb').read())
for adresa, n in ((0x20000504, 0x40), (0x2000057c, 0x41)):   # flash_range_erase, flash_range_program
    o = adresa - 0x200000c0 + 0x4d458
    b[o:o + 4] = struct.pack('<HH', 0xBE00 | n, 0x4770)       # bkpt n; bx lr
open(sys.argv[2], 'wb').write(b)
