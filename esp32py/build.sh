#!/bin/bash
# MicroPython 1.24.1 pentru ESP32, cu puntea simulatorului; se construiește cu ESP-IDF 5.2.2
W=/home/claude/ext/mpesp; export IDF_PATH=$W/idf IDF_TOOLS_PATH=$W/tools IDF_PYTHON_CHECK_CONSTRAINTS=no IDF_PYTHON_ENV_PATH=$(ls -d $W/tools/python_env/*) IDF_COMPONENT_MANAGER=${ICM:-1} ESP_IDF_VERSION=5.2
export PATH=$IDF_PYTHON_ENV_PATH/bin:$(ls -d $W/tools/tools/xtensa-esp-elf/*/xtensa-esp-elf/bin):$IDF_PATH/tools:$PATH
cd $W/mp/ports/esp32; [ -x ../../mpy-cross/build/mpy-cross ] || make -C ../../mpy-cross -j2 >/dev/null
sed -i 's/^MP_REGISTER_MODULE(MP_QSTR_network/MP_REGISTER_EXTENSIBLE_MODULE(MP_QSTR_network/' ../../extmod/modnetwork.c; sed -i 's/^MP_REGISTER_MODULE(MP_QSTR_tls/MP_REGISTER_EXTENSIBLE_MODULE(MP_QSTR_tls/' ../../extmod/modtls_mbedtls.c   # modulele simulatorului au întâietate
mkdir -p boards/SIM_ESP32; cp $W/sim/board/* boards/SIM_ESP32/
python $IDF_PATH/tools/idf.py -D MICROPY_BOARD=SIM_ESP32 -D USER_C_MODULES=$W/sim/micropython.cmake -B $W/out build
