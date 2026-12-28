# nucleul stm32duino 2.10.1, precompilat pentru STM32F103C8 (Blue Pill)
#!/bin/bash
set -e; S=/home/claude/ext/stm; K=/home/claude/ext/cm5/CMSIS; V="$S/variants/STM32F1xx/F103C8T_F103CB(T-U)"; O=/tmp/stmo; D=/home/claude/esp32app/data/stm32; G=/home/claude/ext/arm/bin/arm-none-eabi-; rm -rf $O $D; mkdir -p $O $D/inc
cp -r "$V" $O/variant; V=$O/variant
I="-I$S/cores/arduino -I$S/cores/arduino/avr -I$S/cores/arduino/stm32 -I$S/libraries/SrcWrapper/inc -I$S/libraries/SrcWrapper/inc/LL -I$S/system/Drivers/STM32F1xx_HAL_Driver/Inc -I$S/system/Drivers/STM32F1xx_HAL_Driver/Src -I$S/system/STM32F1xx -I$S/libraries/USBDevice/inc -I$S/system/Middlewares/ST/STM32_USB_Device_Library/Core/Inc -I$S/libraries/VirtIO/inc -I$K/Core/Include -I$S/system/Drivers/CMSIS/Device/ST/STM32F1xx/Include -I$S/system/Drivers/CMSIS/Device/ST/STM32F1xx/Source/Templates/gcc"
F="-mcpu=cortex-m3 -mthumb -DVECT_TAB_OFFSET=0x0 -DUSE_HAL_DRIVER -DUSE_FULL_LL_DRIVER -Os -DNDEBUG -w -ffunction-sections -fdata-sections --param max-inline-insns-single=500 -DSTM32F1xx -DARDUINO=10819 -DARDUINO_BLUEPILL_F103C8 -DARDUINO_ARCH_STM32 -DBOARD_NAME=\"BLUEPILL_F103C8\" -DVARIANT_H=\"variant_PILL_F103Cx.h\" -DSTM32F103xB -DHAL_UART_MODULE_ENABLED"
printf '%s\n' $I -I$V $F | sed 's/"/\\"/g' > $O/args
{ find $S/cores/arduino $S/libraries/SrcWrapper/src -name '*.c' -o -name '*.cpp' -o -name '*.S'; ls "$V"/*.c "$V"/*.cpp; } | while read -r f; do n=$(echo "${f#$S/}" | tr '/()' '___'); case $f in *.cpp) X="${G}g++ -std=gnu++17 -fno-threadsafe-statics -fno-rtti -fno-exceptions -fno-use-cxa-atexit";; *.S) X="${G}gcc -x assembler-with-cpp";; *) X="${G}gcc -std=gnu17";; esac; printf '%s\0' "$X -c @$O/args -MMD -MF $O/$n.d '$f' -o $O/$n.o"; done | xargs -0 -P2 -I{} sh -c '{}'
${G}gcc-ar rcs $D/core.a $O/cores_*.o $O/_tmp*.o; ${G}strip -g $D/core.a; ${G}ld -r -o $D/hal.o $O/libraries_*.o; ${G}strip -g $D/hal.o
cp "$V/ldscript.ld" $D/variant.ld; cp $S/system/ldscript.ld $D/ 2>/dev/null || true; mkdir -p $D/libs; for l in Wire SPI Servo SoftwareSerial EEPROM IWatchdog; do mkdir -p $D/libs/$l; cp -r $S/libraries/$l/src $S/libraries/$l/library.properties $D/libs/$l/; done
# antetele de care are nevoie un program
cat > $O/t.cpp <<'T'
#include <Arduino.h>
#include <Wire.h>
#include <SPI.h>
#include <Servo.h>
#include <EEPROM.h>
#include <SoftwareSerial.h>
#include <IWatchdog.h>
void setup(){} void loop(){}
T
${G}g++ -c -std=gnu++17 @$O/args -I$S/libraries/Wire/src -I$S/libraries/SPI/src -I$S/libraries/Servo/src -I$S/libraries/EEPROM/src -I$S/libraries/SoftwareSerial/src -I$S/libraries/IWatchdog/src -M $O/t.cpp | tr ' \\' '\n\n' | grep '^/' > $O/h.txt; for f in $(ls $S/libraries/SrcWrapper/inc/LL/*.h $S/libraries/{EEPROM,SoftwareSerial,IWatchdog,Servo,Wire,SPI}/src/{,utility/}*.{c,cpp} 2>/dev/null); do echo "#include \"$f\"" > $O/l.cpp; ${G}g++ -c -std=gnu++17 -fpermissive @$O/args -I$S/libraries/Wire/src -I$S/libraries/Wire/src/utility -I$S/libraries/SPI/src -I$S/libraries/SPI/src/utility -I$S/libraries/Servo/src -I$S/libraries/EEPROM/src -I$S/libraries/EEPROM/src/utility -I$S/libraries/SoftwareSerial/src -I$S/libraries/IWatchdog/src -M $O/l.cpp 2>/dev/null | tr ' \\' '\n\n' | grep '^/' >> $O/h.txt || true; done; cat $O/*.d | tr ' \\' '\n\n' | grep '^/.*\.h$' >> $O/h.txt; sort -u $O/h.txt | grep -v "/libraries/\(Wire\|SPI\|Servo\|EEPROM\|SoftwareSerial\|IWatchdog\)/\|t.cpp" > $O/hs.txt; wc -l $O/hs.txt; ls -la $D
python3 - <<'P'
import os,shutil
O='/tmp/stmo/';D='/home/claude/esp32app/data/stm32/inc/'
inc=[os.path.normpath(l.strip()[2:]) for l in open(O+'args') if l.startswith('-I')]
got={}
for h in open(O+'hs.txt'):
    h=os.path.normpath(h.strip())
    if '/arm/' in h: continue
    m=[i for i in inc if h.startswith(i+'/')]
    if not m: print('fără cale',h); continue
    r=os.path.relpath(h,min(m,key=len))
    if r in got and open(got[r],'rb').read()!=open(h,'rb').read(): print('conflict',r,got[r],h)
    got[r]=h; os.makedirs(os.path.dirname(D+r),exist_ok=True); shutil.copy(h,D+r)
print(len(got),'antete')
P
printf "#pragma once\n#include <Arduino.h>\n" > $D/inc/wiring_private.h
du -sh $D
