package main

import (
	"bytes"
	"context"
	"crypto/sha256"
	"debug/elf"
	"encoding/binary"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"github.com/ulikunitz/xz"
	"io"
	"io/fs"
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

type problem struct {
	File string `json:"file"`
	Line int    `json:"line"`
	Msg  string `json:"msg"`
	Raw  string `json:"raw"`
}

// cipurile cunoscute
type chip struct {
	name, libs, variant, defs string
	boot, id                  int
	flash                     byte // mărimea și viteza memoriei din antetul imaginii
	nopatch                   bool // imagine pentru placa reală
}

var chips = map[string]chip{
	"esp32":   {"esp32", "libs", "esp32", "-DARDUINO_ESP32_DEV -DARDUINO_BOARD=\"ESP32_DEV\" -DARDUINO_VARIANT=\"esp32\" -DARDUINO_USB_CDC_ON_BOOT=0", 0x1000, 0, 0x20, false},
	"esp32s3": {"esp32s3", "libs3", "esp32s3", "-DARDUINO_ESP32S3_DEV -DARDUINO_BOARD=\"ESP32S3_DEV\" -DARDUINO_VARIANT=\"esp32s3\" -DARDUINO_USB_MODE=1 -DARDUINO_USB_CDC_ON_BOOT=0 -DARDUINO_USB_MSC_ON_BOOT=0 -DARDUINO_USB_DFU_ON_BOOT=0", 0, 9, 0x2F, false},
}

func chipOf(board string) chip {
	if board == "esp32s3" || board == "lilygo" {
		return chips["esp32s3"]
	}
	return chips["esp32"]
}

func (c chip) compile(flags string) []string {
	l := c.libs
	return append([]string{"-c", "@" + l + "/flags/" + flags, "-Os", "-fdiagnostics-color=never", "@" + l + "/flags/defines", "-iprefix", l + "/include/", "@" + l + "/flags/includes", "-I" + l + "/dio_qspi/include", "-Inucleu/data/core", "-Inucleu/data/varianta/" + c.variant,
		"-DF_CPU=240000000L", "-DARDUINO=10819", "-DARDUINO_ARCH_ESP32", "-DARDUINO_PARTITION_default", "-DESP32=ESP32", "-DCORE_DEBUG_LEVEL=0"}, strings.Fields(c.defs)...)
}

var buildMu sync.Mutex
var coreID string

// scoate pe disc nucleul Arduino precompilat și antetele puntii, o dată pe versiune
func core() error {
	if coreID != "" {
		return nil
	}
	sum := sha256.New()
	fs.WalkDir(files, ".", func(p string, d fs.DirEntry, _ error) error {
		if !d.IsDir() && !strings.HasPrefix(p, "web/") {
			b, _ := files.ReadFile(p)
			sum.Write([]byte(p))
			sum.Write(b)
		}
		return nil
	})
	id := hex.EncodeToString(sum.Sum(nil))
	coreID = id
	mark := filepath.Join(root, "nucleu", ".gata")
	if b, e := os.ReadFile(mark); e == nil && string(b) == id {
		return nil
	}
	os.RemoveAll(filepath.Join(root, "nucleu"))
	err := fs.WalkDir(files, ".", func(p string, d fs.DirEntry, e error) error {
		if e != nil || d.IsDir() || strings.HasPrefix(p, "web/") {
			return e
		}
		b, _ := files.ReadFile(p)
		q := filepath.Join(root, "nucleu", filepath.FromSlash(p))
		os.MkdirAll(filepath.Dir(q), 0o755)
		return os.WriteFile(q, b, 0o644)
	})
	if err != nil {
		return err
	}
	return os.WriteFile(mark, []byte(id), 0o644)
}

var blank = regexp.MustCompile(`(?s)//[^\n]*|/\*.*?\*/|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|(?m)^[ \t]*#[^\n]*`)
var fnDef = regexp.MustCompile(`(?m)^[ \t]*((?:[A-Za-z_][\w:<>]*[ \t*&\n]+)+)([A-Za-z_]\w*)[ \t]*\(([^;{}()]*)\)[ \t\n]*\{`)

// ca în Arduino IDE: funcțiile pot fi folosite înainte de a fi scrise
func sketch(code string) string {
	code = strings.ReplaceAll(code, "\r\n", "\n")
	clean := []byte(blank.ReplaceAllStringFunc(code, func(s string) string {
		return strings.Map(func(r rune) rune {
			if r == '\n' {
				return r
			}
			return ' '
		}, s) + strings.Repeat(" ", len(s)-len([]rune(s)))
	}))
	depth, first, protos := 0, -1, ""
	level := make([]int, len(clean)+1)
	for i, c := range clean {
		level[i] = depth
		if c == '{' {
			depth++
		} else if c == '}' {
			depth--
		}
	}
	for _, m := range fnDef.FindAllSubmatchIndex(clean, -1) {
		typ, name, args := strings.Join(strings.Fields(string(clean[m[2]:m[3]])), " "), string(clean[m[4]:m[5]]), strings.Join(strings.Fields(string(clean[m[6]:m[7]])), " ")
		if level[m[2]] != 0 || regexp.MustCompile(`\b(else|return|class|struct|enum|template|operator|namespace|new|typedef)\b`).MatchString(typ) || name == "if" || name == "for" || name == "while" || name == "switch" {
			continue
		}
		if first < 0 {
			first = m[2]
		}
		if !strings.Contains(args, "=") && name != "setup" && name != "loop" {
			protos += typ + " " + name + "(" + args + "); "
		}
	}
	head := "#include \"sim_prelude.h\"\n#line 1 \"program.ino\"\n"
	if protos == "" || first < 0 {
		return head + code + "\n"
	}
	first = strings.LastIndex(code[:first], "\n") + 1
	n := strings.Count(code[:first], "\n") + 1
	return head + code[:first] + fmt.Sprintf("#line 1 \"prototipuri\"\n%s\n#line %d \"program.ino\"\n", protos, n) + code[first:] + "\n"
}

var ro = []struct {
	re *regexp.Regexp
	to string
}{
	{regexp.MustCompile(`'([^']+)' was not declared in this scope.*`), "„$1” nu este declarat. Verifică dacă l-ai scris corect și dacă îi lipsește biblioteca (#include)."},
	{regexp.MustCompile(`'([^']+)' does not name a type.*`), "„$1” nu este un tip cunoscut. Lipsește biblioteca sau ai o greșeală de scriere."},
	{regexp.MustCompile(`expected ',' or ';' before.*|expected ';' before.*|expected ';' at end of.*|expected ';' after.*`), "Lipsește ; la sfârșitul instrucțiunii dinainte."},
	{regexp.MustCompile(`expected '([^']+)' before.*`), "Lipsește $1 aici."},
	{regexp.MustCompile(`expected '\}' at end of input.*`), "Lipsește o acoladă } la final."},
	{regexp.MustCompile(`expected primary-expression before '([^']*)'.*`), "Lipsește o valoare înainte de „$1”."},
	{regexp.MustCompile(`expected unqualified-id before '([^']*)'.*`), "„$1” nu are ce căuta aici. Verifică acoladele de mai sus."},
	{regexp.MustCompile(`expected declaration before '\}' token.*`), "Ai o acoladă } în plus."},
	{regexp.MustCompile(`'(?:class |struct )?([^']+)' has no member named '([^']+)'.*`), "$1 nu are funcția „$2”."},
	{regexp.MustCompile(`too (few|many) arguments to function '([^']+)'.*`), "Funcția $2 primește alt număr de valori."},
	{regexp.MustCompile(`no matching function for call to '([^']+)'.*`), "Funcția $1 nu se poate folosi cu aceste valori."},
	{regexp.MustCompile(`redefinition of '([^']+)'.*|redeclaration of '([^']+)'.*`), "„$1$2” este declarat de două ori."},
	{regexp.MustCompile(`assignment of read-only variable '([^']+)'.*`), "„$1” este constantă și nu poate fi schimbată."},
	{regexp.MustCompile(`invalid conversion from '([^']+)' to '([^']+)'.*`), "O valoare de tip $1 nu poate fi pusă într-una de tip $2."},
	{regexp.MustCompile(`(?:cannot convert|could not convert) .*'([^']+)' to '([^']+)'.*`), "O valoare de tip $1 nu poate fi pusă într-una de tip $2."},
	{regexp.MustCompile(`no return statement in function returning non-void.*|control reaches end of non-void function.*`), "Funcția trebuie să întoarcă o valoare: lipsește return."},
	{regexp.MustCompile(`([\w./+-]+): No such file or directory.*`), "Biblioteca $1 nu este instalată. O poți adăuga din Biblioteci."},
	{regexp.MustCompile(`region .dram0.*overflowed.*|region .iram0.*overflowed.*`), "Programul nu încape în memoria plăcii."},
	{regexp.MustCompile(`undefined reference to .(setup|loop)(?:\(\))?'.*`), "Lipsește funcția $1()."},
	{regexp.MustCompile("undefined reference to [`']([^']+)'.*"), "Funcția $1 este folosită, dar nu este scrisă nicăieri."},
}
var gccLine = regexp.MustCompile(`(?m)^(?:[^\s:]*[/\\])?([A-Za-z_]\w*\.(?:ino|h|hpp|cpp)):(\d+)(?::\d+)?: (?:fatal )?error: (.*)$`)
var anyErr = regexp.MustCompile("(?m)^.*(?:error: |undefined reference to |overflowed)(.*)$")

func explain(log string) problem {
	log = strings.NewReplacer("‘", "'", "’", "'", "“", "\"", "”", "\"").Replace(log)
	p := problem{Raw: log}
	if len(p.Raw) > 6000 {
		p.Raw = p.Raw[:6000]
	}
	log = regexp.MustCompile(`_Z(\d+)(\w+)`).ReplaceAllStringFunc(log, func(x string) string { // nume codate de compilator
		m, n := regexp.MustCompile(`_Z(\d+)(\w+)`).FindStringSubmatch(x), 0
		if fmt.Sscan(m[1], &n); n > 0 && n <= len(m[2]) {
			return m[2][:n]
		}
		return x
	})
	raw := ""
	if m := gccLine.FindStringSubmatch(log); m != nil {
		fmt.Sscan(m[2], &p.Line)
		if raw = m[3]; m[1] != "program.ino" {
			p.File = m[1]
		}
	} else {
		raw = strings.TrimSpace(anyErr.FindString(log))
	}
	for _, r := range ro {
		if i := r.re.FindStringSubmatchIndex(raw); i != nil {
			p.Msg = string(r.re.ExpandString(nil, r.to, raw, i))
			return p
		}
	}
	if raw == "" {
		raw = "programul nu a putut fi compilat"
	}
	p.Msg = "Compilatorul spune: " + raw
	return p
}

func gcc(ch chip, args ...string) (string, error) {
	exe := filepath.Join(root, "gcc", "bin", "xtensa-"+ch.name+"-elf-g++")
	if runtime.GOOS == "windows" {
		exe += ".exe"
	}
	ctx, end := context.WithTimeout(context.Background(), 3*time.Minute)
	defer end()
	c := exec.CommandContext(ctx, exe, args...)
	c.Dir = root // căile rămân relative, deci nu contează unde e folderul
	c.Env = append(os.Environ(), "LC_ALL=C", "LANG=C")
	var b bytes.Buffer
	c.Stderr = &b
	c.Stdout = io.Discard
	err := c.Run()
	return b.String(), err
}

const wraps = "esp_panic_handler esp_bt_mem_release esp_bt_controller_mem_release _Z21esp_matter_mem_callocjj _Z22esp_matter_mem_reallocPvj _Z19esp_matter_mem_freePv ledcAttach ledcAttachChannel ledcWrite ledcWriteChannel ledcDetach ledcWriteTone analogWrite analogWriteResolution analogWriteFrequency _Z4tonehjm _Z6noToneh pulseIn pulseInLong millis micros esp_sleep_enable_timer_wakeup esp_sleep_enable_ext0_wakeup esp_sleep_enable_ext1_wakeup esp_sleep_get_wakeup_cause esp_deep_sleep_start esp_deep_sleep esp_light_sleep_start rgbLedWrite"

func build(code string, extra map[string]string, board string, debug bool) (id string, size int, prob *problem, err error) {
	buildMu.Lock()
	defer buildMu.Unlock()
	if err = core(); err != nil {
		return
	}
	ch := chipOf(board)
	texts, names := []string{code}, []string{}
	h := sha256.New()
	io.WriteString(h, coreID+board+"\x00"+code)
	if debug {
		io.WriteString(h, "\x00depanare")
	}
	for n := range extra {
		names = append(names, n)
	}
	sort.Strings(names)
	for _, n := range names {
		if !fileName.MatchString(n) {
			return "", 0, &problem{Msg: "Numele de fișier „" + n + "” nu e potrivit. Folosește litere, cifre și .h sau .cpp."}, nil
		}
		texts = append(texts, extra[n])
		io.WriteString(h, "\x00"+n+"\x00"+extra[n])
	}
	libs := needed(texts)
	for _, l := range libs {
		io.WriteString(h, l.dir)
		for _, f := range l.all {
			if s, e := os.Stat(f); e == nil {
				fmt.Fprint(h, s.Size(), s.ModTime().UnixNano())
			}
		}
	}
	id = hex.EncodeToString(h.Sum(nil)[:8])
	rel := "rulari/" + id
	dir := filepath.Join(root, "rulari", id)
	if s, e := os.Stat(filepath.Join(dir, "app.bin")); e == nil {
		return id, int(s.Size()), nil, nil
	}
	if err = os.MkdirAll(dir, 0o755); err != nil {
		return
	}
	fail := func(log string, e error) (string, int, *problem, error) {
		os.RemoveAll(dir)
		var x *exec.ExitError
		if !errors.As(e, &x) {
			return "", 0, nil, fmt.Errorf("compilatorul nu a pornit: %v", e)
		}
		p := explain(log)
		return "", 0, &p, nil
	}
	inc := []string{"-Inucleu/fw", "-Inucleu/fw/lib"}
	if board == "lilygo" {
		inc = append(inc, "-DLILYGO_T_SIM7080G", "-DLILYGO_ESP32S3_CAM_SIM7080G", "-DTINY_GSM_MODEM_SIM7080", "-DXPOWERS_CHIP_AXP2101")
	}
	for _, l := range libs {
		inc = append(inc, "-I"+l.src)
		if s, e := os.Stat(filepath.Join(root, filepath.FromSlash(l.src), "utility")); e == nil && s.IsDir() {
			inc = append(inc, "-I"+l.src+"/utility")
		}
	}
	objs, prob, err := compileLibs(ch, libs, inc)
	if err != nil || prob != nil {
		os.RemoveAll(dir)
		return "", 0, prob, err
	}
	srcs := []string{"program.cpp"}
	os.WriteFile(filepath.Join(dir, "program.cpp"), []byte(sketch(code)), 0o644)
	for _, n := range names {
		t := extra[n]
		if strings.HasSuffix(n, ".cpp") {
			t = "#include \"sim_prelude.h\"\n#line 1 \"" + n + "\"\n" + t
			srcs = append(srcs, "f_"+n)
			n = "f_" + n
		} else {
			t = "#line 1 \"" + n + "\"\n" + t
		}
		os.WriteFile(filepath.Join(dir, n), []byte(t+"\n"), 0o644)
	}
	own := []string{}
	for _, f := range srcs {
		a := append(append(ch.compile("cpp_flags"), "-Werror=return-type"), inc...)
		if debug {
			a = append(a, "-g", "-gdwarf-4", "-gstrict-dwarf", "-O0")
		}
		log, e := gcc(ch, append(a, "-I"+rel, rel+"/"+f, "-o", rel+"/"+f+".o")...)
		if e != nil {
			return fail(log, e)
		}
		own = append(own, rel+"/"+f+".o")
	}
	os.WriteFile(filepath.Join(dir, "obiecte.txt"), []byte("\""+strings.Join(append(own, objs...), "\"\n\"")+"\"\n"), 0o644)
	L := ch.libs
	l := []string{"-L" + L + "/lib", "-L" + L + "/ld", "-L" + L + "/dio_qspi"}
	for _, w := range strings.Fields(wraps) {
		l = append(l, "-Wl,--wrap="+w)
	}
	d := "nucleu/data/" + ch.name
	l = append(l, "@"+L+"/flags/ld_flags", "@"+L+"/flags/ld_scripts", "-Wl,--start-group", "@"+rel+"/obiecte.txt", d+"/punte.o", d+"/core.a", "@"+L+"/flags/ld_libs", "-Wl,--end-group", "-Wl,-EL", "-o", rel+"/program.elf")
	if log, e := gcc(ch, l...); e != nil {
		return fail(log, e)
	}
	img, e := image(filepath.Join(dir, "program.elf"), ch)
	if e != nil {
		return "", 0, nil, e
	}
	var dj []byte
	if debug {
		if i, e := debugInfo(filepath.Join(dir, "program.elf"), userFile(extra)); e == nil {
			dj, _ = json.Marshal(i)
		}
	}
	es, _ := os.ReadDir(dir)
	for _, f := range es {
		os.Remove(filepath.Join(dir, f.Name()))
	}
	if dj != nil {
		os.WriteFile(filepath.Join(dir, "depanare.json"), dj, 0o644)
	}
	return id, len(img), nil, os.WriteFile(filepath.Join(dir, "app.bin"), img, 0o644)
}

var fileName = regexp.MustCompile(`^[A-Za-z_]\w{0,40}\.(?:h|hpp|cpp)$`)

// imaginea de aplicație ESP32, ca „esptool elf2image”
func image(f string, ch chip) ([]byte, error) {
	raw, err := os.ReadFile(f)
	if err != nil {
		return nil, err
	}
	if ch.id == 9 && !ch.nopatch { // emulatorul nu semnalează sfârșitul calibrării PLL la ESP32-S3; bucla de așteptare devine nop
		for i, at := 0, 0; ; at = i + 8 {
			k := bytes.Index(raw[at:], []byte{0xC0, 0x20, 0x00, 0x88})
			if k < 0 || at+k+8 > len(raw) {
				break
			}
			if i = at + k; bytes.Equal(raw[i+5:i+8], []byte{0x87, 0x78, 0xF7}) {
				copy(raw[i+5:], []byte{0xF0, 0x20, 0x00})
			} else {
				i -= 7
			}
		}
	}
	e, err := elf.NewFile(bytes.NewReader(raw))
	if err != nil {
		return nil, err
	}
	type seg struct {
		at uint32
		d  []byte
	}
	var fl, ram []seg
	secs := append([]*elf.Section{}, e.Sections...)
	sort.Slice(secs, func(i, j int) bool { return secs[i].Addr < secs[j].Addr })
	for _, s := range secs {
		if s.Type != elf.SHT_PROGBITS && s.Type != elf.SHT_INIT_ARRAY || s.Flags&elf.SHF_ALLOC == 0 || s.Size == 0 {
			continue
		}
		d, err := s.Data()
		if err != nil {
			return nil, err
		}
		for len(d)%4 != 0 {
			d = append(d, 0)
		}
		a, l := uint32(s.Addr), &ram
		if ch.id == 0 && (a >= 0x3F400000 && a < 0x3F800000 || a >= 0x400D0000 && a < 0x40400000) || ch.id == 9 && (a >= 0x3C000000 && a < 0x3E000000 || a >= 0x42000000 && a < 0x44000000) {
			l = &fl
		}
		if n := len(*l); n > 0 && (*l)[n-1].at+uint32(len((*l)[n-1].d)) == a && a>>16 != 0x4008 {
			(*l)[n-1].d = append((*l)[n-1].d, d...)
		} else {
			*l = append(*l, seg{a, append([]byte{}, d...)})
		}
	}
	out := []byte{0xE9, 0, 2, ch.flash, 0, 0, 0, 0, 0xEE, 0, 0, 0, byte(ch.id), 0, 0, 0, 0, 0xFF, 0xFF, 0, 0, 0, 0, 1}
	binary.LittleEndian.PutUint32(out[4:], uint32(e.Entry))
	sum, count := byte(0xEF), 0
	add := func(s seg) {
		var h [8]byte
		binary.LittleEndian.PutUint32(h[:], s.at)
		binary.LittleEndian.PutUint32(h[4:], uint32(len(s.d)))
		out = append(append(out, h[:]...), s.d...)
		for _, b := range s.d {
			sum ^= b
		}
		count++
	}
	for _, s := range fl { // segmentele din flash trebuie aliniate la pagini de 64 KB
		for (uint32(len(out))+8)&0xFFFF != s.at&0xFFFF {
			n := (s.at - uint32(len(out)) - 16) & 0xFFFF
			if len(ram) > 0 && n > 0 { // umple golul cu date care oricum trebuie încărcate
				r := &ram[0]
				k := min(n, uint32(len(r.d)))
				add(seg{r.at, r.d[:k]})
				if r.at += k; int(k) == len(r.d) {
					ram = ram[1:]
				} else {
					r.d = r.d[k:]
				}
			} else {
				add(seg{0, make([]byte, n)})
			}
		}
		add(s)
	}
	for _, s := range ram {
		add(s)
	}
	if count > 16 {
		return nil, fmt.Errorf("prea multe segmente: %d", count)
	}
	out[1] = byte(count)
	for len(out)%16 != 15 {
		out = append(out, 0)
	}
	out = append(out, sum)
	s := sha256.Sum256(out)
	return append(out, s[:]...), nil
}

func memory(board string) string { return filepath.Join(root, "memorie", board+".bin") }

// zonele care se păstrează între rulări: NVS (Preferences) și sistemul de fișiere
func kept(board string) [][2]int {
	if board == "esp32py" { // MicroPython: NVS și fișierele de pe placă
		return [][2]int{{0x9000, 0x6000}, {0x200000, 0x200000}}
	}
	return [][2]int{{0x9000, 0x5000}, {0x310000, 0xE0000}}
}

func keepMemory(img, board string) {
	b, err := os.ReadFile(img)
	if err != nil || len(b) < 4<<20 {
		return
	}
	var o []byte
	for _, k := range kept(board) {
		o = append(o, b[k[0]:k[0]+k[1]]...)
	}
	os.MkdirAll(filepath.Join(root, "memorie"), 0o755)
	os.WriteFile(memory(board), o, 0o644)
}

func recall(b []byte, board string) {
	k := kept(board)
	if m, e := os.ReadFile(memory(board)); e == nil && len(m) == k[0][1]+k[1][1] {
		copy(b[k[0][0]:], m[:k[0][1]])
		copy(b[k[1][0]:], m[k[0][1]:])
	}
}

// memoria plăcii ESP32 cu MicroPython: aceeași imagine pentru toate programele, care ajung pe placă prin portul serial
func flashPy() (string, error) {
	d, err := files.ReadFile("data/esp32py.xz")
	if err != nil {
		return "", err
	}
	r, err := xz.NewReader(bytes.NewReader(d))
	if err != nil {
		return "", err
	}
	b := bytes.Repeat([]byte{0xFF}, 4<<20)
	if _, err = io.ReadFull(r, b); err != nil && err != io.ErrUnexpectedEOF {
		return "", err
	}
	for i := 0x200000; i < len(b); i++ {
		b[i] = 0xFF
	}
	recall(b, "esp32py")
	dir := filepath.Join(root, "rulari")
	os.MkdirAll(dir, 0o755)
	f, err := os.CreateTemp(dir, "flash*.bin")
	if err != nil {
		return "", err
	}
	defer f.Close()
	_, err = f.Write(b)
	return f.Name(), err
}

func flash(id, board string) (string, error) {
	if board == "esp32py" {
		return flashPy()
	}
	ch := chipOf(board)
	dir := filepath.Join(root, "rulari", id)
	app, err := os.ReadFile(filepath.Join(dir, "app.bin"))
	if err != nil {
		return "", err
	}
	b := bytes.Repeat([]byte{0xFF}, 4<<20)
	for off, f := range map[int]string{ch.boot: ch.name + "/boot.bin", 0x8000: "part.bin", 0xE000: "boot_app0.bin"} {
		d, e := files.ReadFile("data/" + f)
		if e != nil {
			return "", e
		}
		copy(b[off:], d)
	}
	if len(app) > 0x300000 {
		return "", fmt.Errorf("programul e prea mare")
	}
	copy(b[0x10000:], app)
	recall(b, board)
	f, err := os.CreateTemp(dir, "flash*.bin")
	if err != nil {
		return "", err
	}
	defer f.Close()
	_, err = f.Write(b)
	return f.Name(), err
}

// păstrează numai ultimele programe compilate
func cleanRuns() {
	d := filepath.Join(root, "rulari")
	l, _ := os.ReadDir(d)
	old, _ := filepath.Glob(filepath.Join(d, "*", "flash*.bin"))
	for _, f := range old {
		os.Remove(f)
	}
	sort.Slice(l, func(i, j int) bool {
		a, e1 := l[i].Info()
		b, e2 := l[j].Info()
		return e1 == nil && e2 == nil && a.ModTime().After(b.ModTime())
	})
	for i, e := range l {
		if i >= 30 {
			os.RemoveAll(filepath.Join(d, e.Name()))
		}
	}
}

func buildHandler(w http.ResponseWriter, r *http.Request) {
	var q struct {
		Code, Board string
		Files       map[string]string
		Debug       bool
	}
	if json.NewDecoder(io.LimitReader(r.Body, 4<<20)).Decode(&q) != nil {
		http.Error(w, "cerere greșită", 400)
		return
	}
	for _, t := range toolsFor(q.Board) {
		if !ready(t) {
			reply(w, map[string]any{"ok": false, "install": true})
			return
		}
	}
	t := time.Now()
	id, size, p, err := build(q.Code, q.Files, q.Board, q.Debug)
	if err != nil {
		reply(w, map[string]any{"ok": false, "problem": problem{Msg: err.Error()}})
	} else if p != nil {
		reply(w, map[string]any{"ok": false, "problem": p})
	} else {
		o := map[string]any{"ok": true, "id": id, "size": size, "ms": time.Since(t).Milliseconds()}
		if b, e := os.ReadFile(filepath.Join(root, "rulari", id, "depanare.json")); e == nil && q.Debug {
			o["debug"] = json.RawMessage(b)
		}
		reply(w, o)
	}
}
