# Simulator de circuite Arduino și ESP32: sursa, versiunea 1.3

- `web/`: interfața, fără pas de construire.
  - circuit și desen: `parts.js` (catalogul), `circuit.js` (calculul electric), `view2d.js`, `view3d.js`
  - Arduino Uno: `compiler.js`, `libs.js`, `sim.js` (procesor, registre, depanator); `avrsim.js` rulează programul compilat cu avr-gcc
  - `bus.js`: piesele care vorbesc direct pe fir (I2C, SPI, NeoPixel, DHT, 1-Wire, serial), folosite de Pico, de Uno cu bibliotecile originale și de STM32
  - STM32: `stm.js` (perifericele), `stm-core.js` (nucleul Cortex-M3 din `stm32/cm3.c`, compilat în WebAssembly)
  - ESP32 cu MicroPython: `espy.js`
  - depanare: `dbg.js` (variabile din informațiile DWARF), `pydbg.js` (Python), `gdb.go` (ESP32, prin serverul GDB din QEMU)
  - aspect: `look.js` (cablaj, componente mici, materiale, lumină, fotografie)
  - ESP32, ESP32-S3, LILYGO: `esim.js`, `modem.js` (SIM7080G), `i2c.js` (senzori la nivel de registre)
  - unelte: `dock.js`, `tools.js` (analize, analizor logic, raport), `schema.js` (schemă, piese, SPICE), `labs.js` (laboratoarele), `runner.js` (verificarea automată), `course.js` (teme și evaluare), `examples.js`, `power.js` (consum și autonomie), `faults.js` (defecte ascunse), `kicad.js` (export KiCad)
  - `tema.js`: tema deschisă sau întunecată
  - `meniu.js`: galeria cu proiecte, exemple, unelte și căutare; `split.js`: panourile redimensionabile
  - `scene.js`: proiectele ghidate, legate de circuit; `machete.js`: materialele și piesele din care se construiesc machetele 3D; `ansambluri.js`: machetele; `sheet.js`: fișele pieselor
  - `route.js`: ordonarea automată a firelor
  - blocuri: `blocks.js` (Arduino), `pyblocks.js` (aceleași blocuri, în MicroPython)
  - plăci reale: `real.js` (încărcare și ascultare prin USB: STK500 pentru Uno, esptool-js pentru ESP32, REPL pentru Pico), `flash-vendor.js`
  - Raspberry Pi Pico: `pico.js` (procesor, circuit, protocoale), `pico-vendor.js` (rp2040js, bootrom și MicroPython), `pyex.js` (exemple și drivere Python)
- `pico/`: `gen_py.js` generează `pyex.js`; `mkpico.sh` și `pico-entry.mjs` construiesc `pico-vendor.js`; `peticire.py` arată modificarea imaginii MicroPython.
- `stm32/`: `mkstm.sh` precompilează nucleul stm32duino în `data/stm32`; `cm3.c` este procesorul emulat, iar `gen.py` și `host.c` îl compară cu QEMU.
- `esp32py/`: MicroPython pentru ESP32 cu puntea simulatorului (`build.sh`, `modsim.c`, modulele Python); rezultatul este `data/esp32py.xz`.
- `fw/`: puntea care rulează pe ESP32 și antetele bibliotecilor. `fw/extra` e scris de mână, `fw/lib` este generat de `gen.js`.
- `data/`: nucleul arduino-esp32 4.0.0 precompilat pentru ESP32 și ESP32-S3, bootloaderele și bibliotecile incluse.
- `firmware.go`, `fw/reale/`, `data/miez/`, `data/avr/`, `data/lilygo/`: compilarea pentru plăci reale, cu bibliotecile originale.
- `*.go`: programul local (instalare, compilare, biblioteci, rețea, QEMU, server).
- `teste/`: verificările automate (Node.js). `tl.js` rezolvă laboratoarele cu `sol.js` și verifică punctajele.

  `unot.js` încarcă pe un Uno emulat care rulează optiboot, `flasht.js` pe un ESP32 emulat în modul de descărcare, `pyb.js` rulează toate blocurile traduse în Python, `rt.js` verifică ordonarea firelor, `avrall.js` și `stmall.js` compară exemplele pieselor pe Uno și pe STM32 cu motorul din pagină, `espyt.js` le rulează în Python pe ESP32, `pdb.js` și `dbgui.js` verifică depanatorul, `kic.js` deschide exportul cu kicad-cli.

Un laborator nou este o intrare în `labs.js`: teorie, cerințe, punct de pornire (`start`), verificări (`ck`), întrebări (`q`).

Un proiect ghidat nou este o intrare în `scene.js`: circuit (`st`), program (`code`), comenzi (`ui`), obiective (`goal`) și mișcarea machetei (`tick`). Macheta se construiește în `ansambluri.js`, iar imaginea din galerie stă în `media/pr-<id>.webp`. `teste/scn.js` le parcurge pe toate.

Construire pentru Windows: `GOOS=windows GOARCH=amd64 go build -o SimulatorESP32.exe .`
`gen.js` și `prep.sh` au căile de pe calculatorul pe care s-a lucrat; se schimbă doar dacă modifici `libs.js` sau puntea.
Licențele componentelor folosite sunt în `licente.txt`.
