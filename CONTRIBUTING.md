# Cum contribui

## O piesă nouă

1. Adaugă piesa în `web/parts.js`: nume, categorie, pini, desen (`art`) și reglaje (`ctl`). Desenul e același pentru 2D și 3D.
2. Comportamentul electric stă tot acolo (`el`, `outs`, `comb`). Piesele cu protocol propriu au modelul în `web/bus.js` (pe fire) sau în `web/i2c.js` (registre I2C).
3. Adaugă un exemplu în C++ și unul în Python (`pico/gen_py.js`).
4. Rulează testele.

## Un laborator nou

Un laborator este o intrare în `web/labs.js`: teorie, cerințe, punct de pornire, verificări și întrebări. Adaugă și o rezolvare în `teste/sol.js`; testul `tl.js` cere punctaj maxim pentru ea și punctaj incomplet pentru punctul de pornire.

## Teste

```
cd teste && npm install
npm test            # compilatorul, circuitele, laboratoarele, Python pe Pico, exportul
```

Testele care cer aplicația pornită (ESP32, STM32, Uno cu avr-gcc) sunt descrise în `CITESTE.md`.

## Reguli

- Interfața și mesajele sunt în română, cu diacritice, scurte și fără termeni care se pot evita.
- Interfața nu are pas de construire: fișierele din `web/` rulează direct în browser.
- Desenele pieselor sunt proprii și generice, fără sigle ale producătorilor.
- Nu adăuga valori de catalog fără să le verifici în foaia de catalog a piesei.
- Codul preluat din alte proiecte păstrează licența lui și se trece în `licente.txt`.

## Scripturile de generare

`prep.sh`, `gen.js`, `pico/mkpico.sh`, `stm32/mkstm.sh` și cele din `esp32py/` refac fișierele deja incluse în depozit (biblioteci precompilate, firmware, exemple Python). Nu sunt necesare pentru a compila aplicația. Au căi absolute de pe mașina pe care au fost scrise; cine vrea să le ruleze le schimbă la începutul fiecărui fișier.
