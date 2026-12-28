package main

import (
	"bytes"
	"context"
	"crypto/sha256"
	"debug/elf"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"runtime"
	"sort"
	"strings"
	"sync"
	"time"
)

// ---- programul pentru placa reală: fără puntea simulatorului, cu bibliotecile adevărate ----

// bibliotecile cunoscute, descărcate de pe GitHub când un program le cere
var catalog = map[string]string{
	"Adafruit_Sensor.h": "adafruit/Adafruit_Sensor", "Adafruit_GFX.h": "adafruit/Adafruit-GFX-Library", "Adafruit_I2CDevice.h": "adafruit/Adafruit_BusIO", "Adafruit_SPIDevice.h": "adafruit/Adafruit_BusIO", "Adafruit_BusIO_Register.h": "adafruit/Adafruit_BusIO",
	"Adafruit_SSD1306.h": "adafruit/Adafruit_SSD1306", "Adafruit_NeoPixel.h": "adafruit/Adafruit_NeoPixel", "Adafruit_BMP280.h": "adafruit/Adafruit_BMP280_Library", "Adafruit_BME280.h": "adafruit/Adafruit_BME280_Library", "Adafruit_ST7735.h": "adafruit/Adafruit-ST7735-Library", "Adafruit_ILI9341.h": "adafruit/Adafruit_ILI9341", "Adafruit_TCS34725.h": "adafruit/Adafruit_TCS34725", "Adafruit_INA219.h": "adafruit/Adafruit_INA219", "Adafruit_APDS9960.h": "adafruit/Adafruit_APDS9960",
	"DHT.h": "adafruit/DHT-sensor-library", "RTClib.h": "adafruit/RTClib", "max6675.h": "adafruit/MAX6675-library", "LiquidCrystal_I2C.h": "johnrickman/LiquidCrystal_I2C", "LiquidCrystal.h": "arduino-libraries/LiquidCrystal", "Stepper.h": "arduino-libraries/Stepper", "Keypad.h": "Chris--A/Keypad", "OneWire.h": "PaulStoffregen/OneWire", "DallasTemperature.h": "milesburton/Arduino-Temperature-Control-Library", "HX711.h": "bogde/HX711", "TM1637Display.h": "avishorp/TM1637", "LedControl.h": "wayoda/LedControl", "MFRC522.h": "miguelbalboa/rfid", "MPU6050_light.h": "rfetick/MPU6050_light", "TinyGPS++.h": "mikalhart/TinyGPSPlus", "TinyGPSPlus.h": "mikalhart/TinyGPSPlus", "BH1750.h": "claws/BH1750", "VL53L0X.h": "pololu/vl53l0x-arduino", "QMC5883LCompass.h": "mprograms/QMC5883LCompass", "AccelStepper.h": "waspinator/AccelStepper", "IRremote.hpp": "Arduino-IRremote/Arduino-IRremote", "IRremote.h": "Arduino-IRremote/Arduino-IRremote",
}
var catalogAVR = map[string]string{"Servo.h": "arduino-libraries/Servo", "SD.h": "arduino-libraries/SD"}
var catalogSTM = map[string]string{"SD.h": "arduino-libraries/SD"}
var catalogESP = map[string]string{"ESP32Servo.h": "madhephaestus/ESP32Servo", "SoftwareSerial.h": "plerup/espsoftwareserial", "circular_queue.h": "dok-net/ghostl"}

type part struct {
	Addr int    `json:"addr"`
	Data string `json:"data"`
}

// lanțul de compilare al unei plăci
type chain struct {
	tag, bin       string
	c, cpp         []string
	bases          []string // unde se caută biblioteci, cele dintâi au întâietate
	avr, stm       bool
	ch             chip
	mem, core, def string
}

func chainOf(board string) chain {
	if board == "uno" {
		f := []string{"-c", "-Os", "-w", "-ffunction-sections", "-fdata-sections", "-mmcu=atmega328p", "-DF_CPU=16000000L", "-DARDUINO=10819", "-DARDUINO_AVR_UNO", "-DARDUINO_ARCH_AVR", "-Inucleu/data/avr/core", "-Inucleu/data/avr/variant"}
		return chain{tag: "uno", bin: "avr/bin/avr-g++", c: append([]string{"-x", "c", "-std=gnu11"}, f...), cpp: append([]string{"-std=gnu++17", "-fpermissive", "-fno-exceptions", "-fno-threadsafe-statics"}, f...), bases: []string{"biblioteci", "nucleu/data/avr/libs", "biblioteci-uno", "biblioteci-reale", "nucleu/data/biblioteci"}, avr: true}
	}
	if board == "bluepill" {
		f := []string{"-c", "-Os", "-w", "-mcpu=cortex-m3", "-mthumb", "-DVECT_TAB_OFFSET=0x0", "-DUSE_HAL_DRIVER", "-DUSE_FULL_LL_DRIVER", "-DNDEBUG", "-ffunction-sections", "-fdata-sections", "-DSTM32F1xx", "-DARDUINO=10819", "-DARDUINO_BLUEPILL_F103C8", "-DARDUINO_ARCH_STM32", `-DBOARD_NAME="BLUEPILL_F103C8"`, `-DVARIANT_H="variant_PILL_F103Cx.h"`, "-DSTM32F103xB", "-DHAL_UART_MODULE_ENABLED", "-Inucleu/data/stm32/inc", "-Inucleu/data/stm32/inc/avr", "-Inucleu/data/stm32/inc/stm32", "-Inucleu/data/stm32/inc/LL"}
		return chain{tag: board, bin: "arm/bin/arm-none-eabi-g++", c: append([]string{"-x", "c", "-std=gnu17"}, f...), cpp: append([]string{"-std=gnu++17", "-fpermissive", "-fno-threadsafe-statics", "-fno-rtti", "-fno-exceptions", "-fno-use-cxa-atexit"}, f...), bases: []string{"biblioteci", "nucleu/data/stm32/libs", "biblioteci-stm", "biblioteci-reale", "nucleu/data/biblioteci"}, stm: true}
	}
	ch := chipOf(board)
	c := chain{tag: board, ch: ch, mem: "dio_qspi", core: "nucleu/data/" + ch.name + "/core.a", bin: "gcc/bin/xtensa-" + ch.name + "-elf-g++", bases: []string{"biblioteci", "nucleu/data/miez", "biblioteci-esp", "biblioteci-reale", "nucleu/data/biblioteci"}}
	defs := ch.defs
	if board == "lilygo" {
		c.mem, c.core = "dio_opi", "nucleu/data/lilygo/core.a"
		defs = strings.Replace(defs, "USB_CDC_ON_BOOT=0", "USB_CDC_ON_BOOT=1", 1) + " -DBOARD_HAS_PSRAM -DLILYGO_T_SIM7080G -DLILYGO_ESP32S3_CAM_SIM7080G -DTINY_GSM_MODEM_SIM7080 -DXPOWERS_CHIP_AXP2101"
	}
	mk := func(k string) []string {
		var o []string
		for _, a := range ch.compile(k) {
			o = append(o, strings.Replace(a, "dio_qspi", c.mem, 1))
		}
		return append(o[:len(o)-len(strings.Fields(ch.defs))], append(strings.Fields(defs), "-w", "-Inucleu/fw/reale")...)
	}
	c.c, c.cpp = append([]string{"-x", "c"}, mk("c_flags")...), mk("cpp_flags")
	return c
}

func (c chain) run(args ...string) (string, error) {
	exe := filepath.Join(root, filepath.FromSlash(c.bin))
	if runtime.GOOS == "windows" {
		exe += ".exe"
	}
	ctx, end := context.WithTimeout(context.Background(), 4*time.Minute)
	defer end()
	x := exec.CommandContext(ctx, exe, args...)
	x.Dir, x.Env = root, append(os.Environ(), "LC_ALL=C", "LANG=C")
	var b bytes.Buffer
	x.Stderr, x.Stdout = &b, io.Discard
	err := x.Run()
	return b.String(), err
}

// comentariile nu cer biblioteci
var comments = regexp.MustCompile(`(?s)//[^\n]*|/\*.*?\*/`)

// găsește bibliotecile; pe cele cunoscute care lipsesc le descarcă
func (c chain) needed(texts []string) ([]library, error) {
	own, place := catalogESP, "biblioteci-esp"
	if c.avr {
		own, place = catalogAVR, "biblioteci-uno"
	}
	if c.stm {
		own, place = catalogSTM, "biblioteci-stm"
	}
	tried := map[string]bool{}
	for {
		idx, libs := map[string]int{}, librariesIn(c.bases)
		for i := len(libs) - 1; i >= 0; i-- {
			for _, h := range libs[i].Headers {
				if !strings.Contains(h, "/") {
					idx[h] = i
				}
			}
		}
		queue, used, out, miss, where := append([]string{}, texts...), map[int]bool{}, []library{}, "", ""
		for len(queue) > 0 && miss == "" {
			t := comments.ReplaceAllString(queue[0], "")
			queue = queue[1:]
			for _, m := range incRe.FindAllStringSubmatch(t, -1) {
				i, ok := idx[m[1]]
				if !ok {
					if b, e := files.ReadFile("fw/reale/" + m[1]); e == nil && !c.avr && !c.stm {
						queue = append(queue, string(b))
						continue
					}
					repo, dir := own[m[1]], place
					if repo == "" {
						repo, dir = catalog[m[1]], "biblioteci-reale"
					}
					if repo != "" && !tried[repo] {
						miss, where = repo, dir
						break
					}
					continue
				}
				if used[i] {
					continue
				}
				used[i] = true
				out = append(out, libs[i])
				for _, f := range libs[i].all {
					if b, err := os.ReadFile(f); err == nil {
						queue = append(queue, string(b))
					}
				}
			}
		}
		if miss == "" {
			sort.Slice(out, func(i, j int) bool { return out[i].Name < out[j].Name })
			return out, nil
		}
		tried[miss] = true
		if err := fetchLib(miss, where); err != nil {
			return nil, err
		}
	}
}

func fetchLib(repo, dir string) error {
	fmt.Println("Descarc biblioteca", repo)
	set(func() { inst.Step = "Descarc biblioteca " + repo })
	defer set(func() { inst.Step = "" })
	res, err := (&http.Client{Timeout: 3 * time.Minute}).Get("https://github.com/" + repo + "/archive/HEAD.zip")
	if err != nil {
		return fmt.Errorf("nu pot descărca biblioteca %s: %v", repo, err)
	}
	defer res.Body.Close()
	if res.StatusCode != 200 {
		return fmt.Errorf("biblioteca %s nu a fost găsită pe GitHub (%s)", repo, res.Status)
	}
	os.MkdirAll(filepath.Join(root, "descarcari"), 0o755)
	f := filepath.Join(root, "descarcari", "reala.zip")
	defer os.Remove(f)
	o, err := os.Create(f)
	if err != nil {
		return err
	}
	_, err = io.Copy(o, io.LimitReader(res.Body, 80<<20))
	o.Close()
	if err != nil {
		return err
	}
	return unpack(tool{Name: dir + "/" + strings.ReplaceAll(repo, "/", "."), Top: "?"}, f)
}

type unit struct{ src, obj, lib string }

func (c chain) compileAll(jobs []unit, inc []string) (prob *problem, err error) {
	var mu sync.Mutex
	var wg sync.WaitGroup
	gate := make(chan bool, max(1, runtime.NumCPU()))
	for _, j := range jobs {
		if _, e := os.Stat(filepath.Join(root, filepath.FromSlash(j.obj))); e == nil {
			continue
		}
		wg.Add(1)
		go func() {
			defer wg.Done()
			gate <- true
			defer func() { <-gate }()
			mu.Lock()
			stop := prob != nil || err != nil
			mu.Unlock()
			if stop {
				return
			}
			var a []string
			switch strings.ToLower(filepath.Ext(j.src)) {
			case ".c":
				a = append(a, c.c...)
			case ".s":
				a = append([]string{"-x", "assembler-with-cpp"}, c.c[2:]...)
			default:
				a = append(a, c.cpp...)
			}
			a = append(append(a, inc...), j.src, "-o", j.obj+".tmp")
			log, e := c.run(a...)
			if e == nil {
				e = os.Rename(filepath.Join(root, filepath.FromSlash(j.obj+".tmp")), filepath.Join(root, filepath.FromSlash(j.obj)))
			}
			if e != nil {
				mu.Lock()
				if log != "" {
					p := explain(log)
					p.Line, p.File = 0, ""
					p.Msg = "Biblioteca " + j.lib + " nu se compilează pentru placa aceasta: " + p.Msg
					prob = &p
				} else {
					err = e
				}
				mu.Unlock()
			}
		}()
	}
	wg.Wait()
	return
}

var flat = strings.NewReplacer("/", "_", " ", "_")

func firmware(code string, extra map[string]string, board string, debug bool, info **dbgInfo) (parts []part, size int, used []string, prob *problem, err error) {
	buildMu.Lock()
	defer buildMu.Unlock()
	if err = core(); err != nil {
		return
	}
	c := chainOf(board)
	texts, names := []string{code}, []string{}
	for n := range extra {
		if !fileName.MatchString(n) {
			continue
		}
		names = append(names, n)
		texts = append(texts, extra[n])
	}
	sort.Strings(names)
	libs, err := c.needed(texts)
	if err != nil {
		return
	}
	var inc []string
	for _, l := range libs {
		used = append(used, l.Name)
		inc = append(inc, "-I"+l.src)
		if s, e := os.Stat(filepath.Join(root, filepath.FromSlash(l.src), "utility")); e == nil && s.IsDir() {
			inc = append(inc, "-I"+l.src+"/utility")
		}
	}
	var jobs []unit
	add := func(l library) {
		h := sha256.New()
		io.WriteString(h, coreID+c.tag+strings.Join(inc, " "))
		for _, f := range l.all {
			if s, e := os.Stat(f); e == nil {
				fmt.Fprint(h, filepath.Base(f), s.Size(), s.ModTime().UnixNano())
			}
		}
		dir := "compilate/r-" + c.tag + "-" + flat.Replace(l.Name) + "-" + hex.EncodeToString(h.Sum(nil)[:6])
		os.MkdirAll(filepath.Join(root, filepath.FromSlash(dir)), 0o755)
		for _, f := range l.files {
			jobs = append(jobs, unit{f, dir + "/" + flat.Replace(strings.TrimPrefix(f, l.src+"/")) + ".o", l.Name})
		}
	}
	for _, l := range libs {
		add(l)
	}
	if c.avr {
		for _, l := range librariesIn([]string{"nucleu/data/avr"}) {
			if l.Name == "core" {
				add(l)
			}
		}
	}
	if prob, err = c.compileAll(jobs, inc); prob != nil || err != nil {
		return
	}
	rel := "rulari/real-" + c.tag
	dir := filepath.Join(root, filepath.FromSlash(rel))
	os.RemoveAll(dir)
	if err = os.MkdirAll(dir, 0o755); err != nil {
		return
	}
	defer os.RemoveAll(dir)
	bad := func(log string, e error) {
		var x *exec.ExitError
		if errors.As(e, &x) {
			p := explain(log)
			prob = &p
		} else {
			err = fmt.Errorf("compilatorul nu a pornit: %v", e)
		}
	}
	pre := "#include <Arduino.h>\n"
	if !c.avr && !c.stm {
		pre = "#include \"real_prelude.h\"\n"
	}
	srcs := map[string]string{"program.cpp": strings.Replace(sketch(code), "#include \"sim_prelude.h\"\n", pre, 1)}
	for _, n := range names {
		if strings.HasSuffix(n, ".cpp") {
			srcs["f_"+n] = pre + "#line 1 \"" + n + "\"\n" + extra[n] + "\n"
		} else {
			srcs[n] = "#line 1 \"" + n + "\"\n" + extra[n] + "\n"
		}
	}
	var objs []string
	for n, t := range srcs {
		os.WriteFile(filepath.Join(dir, n), []byte(t), 0o644)
	}
	order := make([]string, 0, len(srcs))
	for n := range srcs {
		if strings.HasSuffix(n, ".cpp") {
			order = append(order, n)
		}
	}
	sort.Sort(sort.Reverse(sort.StringSlice(order)))
	for _, n := range order {
		o := rel + "/" + n + ".o"
		opt := []string{"-I" + rel, rel + "/" + n, "-o", o}
		if debug {
			opt = append(opt, "-g", "-gdwarf-4", "-gstrict-dwarf", "-O0")
		}
		if log, e := c.run(append(append(append([]string{}, c.cpp...), inc...), opt...)...); e != nil {
			bad(log, e)
			return
		}
		objs = append(objs, o)
	}
	for _, j := range jobs {
		objs = append(objs, j.obj)
	}
	os.WriteFile(filepath.Join(dir, "obiecte.txt"), []byte("\""+strings.Join(objs, "\"\n\"")+"\"\n"), 0o644)
	out := rel + "/program.elf"
	if c.avr {
		if log, e := c.run("-w", "-Os", "-Wl,--gc-sections", "-Wl,--allow-multiple-definition", "-mmcu=atmega328p", "-o", out, "@"+rel+"/obiecte.txt", "-lm"); e != nil {
			bad(log, e)
			return
		}
		img, ram, e := avrImage(filepath.Join(dir, "program.elf"))
		if e != nil {
			return nil, 0, used, nil, e
		}
		if debug {
			*info, _ = debugInfo(filepath.Join(dir, "program.elf"), userFile(extra))
		}
		if len(img) > 32256 {
			return nil, 0, used, &problem{Msg: fmt.Sprintf("Programul are %d octeți, iar pe Arduino Uno încap 32256.", len(img))}, nil
		}
		if ram > 2048 {
			return nil, 0, used, &problem{Msg: fmt.Sprintf("Variabilele ocupă %d octeți, iar Arduino Uno are 2048 octeți de memorie.", ram)}, nil
		}
		return []part{{0, base64.StdEncoding.EncodeToString(img)}}, len(img), used, nil, nil
	}
	if c.stm {
		d := "nucleu/data/stm32/"
		if log, e := c.run("-w", "-Os", "-mcpu=cortex-m3", "-mthumb", "--specs=nano.specs", "-Wl,--defsym=LD_FLASH_OFFSET=0x0", "-Wl,--defsym=LD_MAX_SIZE=65536", "-Wl,--defsym=LD_MAX_DATA_SIZE=20480", "-Wl,--gc-sections", "-Wl,--allow-multiple-definition", "-Wl,--entry=Reset_Handler", "-Wl,--unresolved-symbols=report-all", "-Wl,--default-script="+d+"variant.ld", "-Wl,--script="+d+"ldscript.ld", "-Wl,--no-warn-rwx-segments", "-o", out, "-Wl,--start-group", "@"+rel+"/obiecte.txt", d+"hal.o", d+"core.a", "-lc", "-lm", "-lgcc", "-lstdc++", "-Wl,--end-group"); e != nil {
			if strings.Contains(log, "will not fit in region") || strings.Contains(log, "overflowed by") {
				return nil, 0, used, &problem{Msg: "Programul nu încape: placa are 64 KB de memorie flash și 20 KB de memorie RAM.", Raw: log}, nil
			}
			bad(log, e)
			return
		}
		img, _, e := flatImage(filepath.Join(dir, "program.elf"), 0x08000000, 0x08010000)
		if e != nil {
			return nil, 0, used, nil, e
		}
		if debug {
			*info, _ = debugInfo(filepath.Join(dir, "program.elf"), userFile(extra))
		}
		return []part{{0x08000000, base64.StdEncoding.EncodeToString(img)}}, len(img), used, nil, nil
	}
	L := c.ch.libs
	l := []string{"-L" + L + "/lib", "-L" + L + "/ld", "-L" + L + "/" + c.mem, "@" + L + "/flags/ld_flags", "@" + L + "/flags/ld_scripts", "-Wl,--start-group", "@" + rel + "/obiecte.txt", c.core, "@" + L + "/flags/ld_libs", "-Wl,--end-group", "-Wl,-EL", "-o", out}
	if log, e := c.run(l...); e != nil {
		bad(log, e)
		return
	}
	real := c.ch
	real.nopatch = true
	img, e := image(filepath.Join(dir, "program.elf"), real)
	if e != nil {
		return nil, 0, used, nil, e
	}
	if len(img) > 0x140000 {
		return nil, 0, used, &problem{Msg: "Programul e prea mare pentru zona de aplicație a plăcii (1,25 MB)."}, nil
	}
	b64 := func(f string) string {
		b, _ := files.ReadFile("data/" + f)
		return base64.StdEncoding.EncodeToString(b)
	}
	return []part{{c.ch.boot, b64(c.ch.name + "/boot.bin")}, {0x8000, b64("part.bin")}, {0xE000, b64("boot_app0.bin")}, {0x10000, base64.StdEncoding.EncodeToString(img)}}, len(img), used, nil, nil
}

// conținutul memoriei de program: secțiunile .text și .data la adresele lor din flash
func avrImage(f string) ([]byte, int, error) { return flatImage(f, 0, 0x800000) }

func flatImage(f string, base, top uint64) ([]byte, int, error) {
	e, err := elf.Open(f)
	if err != nil {
		return nil, 0, err
	}
	defer e.Close()
	var out []byte
	ram := 0
	for _, s := range e.Sections {
		if s.Name == ".data" || s.Name == ".bss" || s.Name == ".noinit" {
			ram += int(s.Size)
		}
	}
	for _, p := range e.Progs {
		if p.Type != elf.PT_LOAD || p.Filesz == 0 || p.Paddr < base || p.Paddr >= top {
			continue
		}
		b := make([]byte, p.Filesz)
		if _, err := p.ReadAt(b, 0); err != nil {
			return nil, 0, err
		}
		for len(out) < int(p.Paddr-base) {
			out = append(out, 0xFF)
		}
		out = append(out[:p.Paddr-base], b...)
	}
	return out, ram, nil
}

func firmwareHandler(w http.ResponseWriter, r *http.Request) {
	var q struct {
		Code, Board string
		Files       map[string]string
		Debug       bool
	}
	if json.NewDecoder(io.LimitReader(r.Body, 4<<20)).Decode(&q) != nil {
		http.Error(w, "cerere greșită", 400)
		return
	}
	if q.Board != "uno" && q.Board != "bluepill" && !okBoard.MatchString(q.Board) {
		reply(w, map[string]any{"ok": false, "problem": problem{Msg: "Placă necunoscută."}})
		return
	}
	for _, t := range toolsFor(q.Board) {
		if t.Name != "qemu" && !ready(t) {
			reply(w, map[string]any{"ok": false, "install": true})
			return
		}
	}
	t := time.Now()
	var info *dbgInfo
	parts, size, used, p, err := firmware(q.Code, q.Files, q.Board, q.Debug, &info)
	if err != nil {
		p = &problem{Msg: strings.ToUpper(err.Error()[:1]) + err.Error()[1:]}
	}
	if p != nil {
		reply(w, map[string]any{"ok": false, "problem": p})
		return
	}
	reply(w, map[string]any{"ok": true, "parts": parts, "size": size, "libs": used, "debug": info, "ms": time.Since(t).Milliseconds()})
}

// numele sub care vede utilizatorul un fișier sursă: "" pentru program, "-" pentru cele care nu sunt ale lui
func userFile(extra map[string]string) func(string) string {
	return func(n string) string {
		n = strings.TrimPrefix(n, "f_")
		if n == "program.cpp" || n == "program.ino" || n == "sketch.ino" {
			return ""
		}
		if _, ok := extra[n]; ok {
			return n
		}
		return "-"
	}
}
