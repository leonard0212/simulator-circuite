#!/bin/bash
# imaginea MicroPython pentru aplicație: bootloader la 0x1000, partiții la 0x8000, program la 0x10000
cd /home/claude/ext/mpesp; python3 - <<'P'
o=bytearray(b'\xff'*0x10000);b=open('out/bootloader/bootloader.bin','rb').read();o[0x1000:0x1000+len(b)]=b;p=open('out/partition_table/partition-table.bin','rb').read();o[0x8000:0x8000+len(p)]=p
open('/tmp/esp32py.bin','wb').write(bytes(o)+open('out/micropython.bin','rb').read())
P
xz -9e -c /tmp/esp32py.bin > /home/claude/esp32app/data/esp32py.xz; ls -la /home/claude/esp32app/data/esp32py.xz
