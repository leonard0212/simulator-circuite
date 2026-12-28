# Simulator de circuite 2D și 3D

Simulator educativ de circuite și plăci de dezvoltare, pentru liceu și facultate. Construiești circuitul pe breadboard, în 2D sau în 3D, scrii programul în C++, Python sau blocuri, iar programul rulează pe procesorul emulat al plăcii, legat de circuitul desenat.

*Educational circuit and dev board simulator (2D and 3D), in Romanian. Runs real firmware on emulated CPUs, wired to the circuit you draw.*

## Plăci

| Placă | Programare | Cum rulează |
| --- | --- | --- |
| Arduino Uno | C++ sau blocuri | în pagină, cu compilatorul propriu; în aplicație, și cu avr-gcc și bibliotecile originale |
| Raspberry Pi Pico | MicroPython sau blocuri | în pagină, RP2040 emulat |
| STM32 Blue Pill | C++ sau blocuri | compilat de aplicația locală, Cortex-M3 emulat în pagină |
| ESP32, ESP32-S3, LILYGO T-SIM7080G-S3 | C++ sau blocuri | compilat și emulat (QEMU) de aplicația locală |
| ESP32 | MicroPython sau blocuri | emulat (QEMU) de aplicația locală |

## Ce mai are

- aproape 90 de piese: senzori, ecrane, motoare, porți logice, circuite analogice
- multimetru, osciloscop, analizor logic, diagramă Bode, consum și autonomie pe baterie
- depanator pas cu pas pe toate plăcile
- defecte ascunse pentru exerciții de depanare
- unsprezece proiecte ghidate cu machete 3D care se mișcă după circuit: radar, lift, udare automată, cititor de manometru cu ESP32-CAM
- laboratoare verificate automat, teme și evaluare pentru profesori
- schemă electrică, export SPICE și KiCad, raport de laborator
- încărcarea programului pe placa reală, prin USB

## Pornire

Varianta din browser: deschide `web/index.html` printr-un server de fișiere, de exemplu `python3 -m http.server -d web`.

Aplicația locală (Windows sau Linux) are nevoie de [Go](https://go.dev) 1.22 sau mai nou:

```
go build -o simulator .                                    # pentru sistemul pe care lucrezi
GOOS=windows GOARCH=amd64 go build -o SimulatorESP32.exe . # pentru Windows
```

La prima folosire a unei plăci, aplicația descarcă de pe GitHub compilatorul și emulatorul ei.

## Structură și contribuții

Harta fișierelor este în [CITESTE.md](CITESTE.md), regulile de lucru în [CONTRIBUTING.md](CONTRIBUTING.md). Componentele libere folosite și licențele lor sunt în [licente.txt](licente.txt).

## Licență

Codul simulatorului este sub [AGPL-3.0](LICENSE): îl poți folosi, modifica și distribui. Dacă distribui o versiune modificată sau o oferi online altora, îi publici și codul, sub aceeași licență. Componentele incluse își păstrează licențele din [licente.txt](licente.txt).
