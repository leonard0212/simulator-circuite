package main

import (
	"archive/tar"
	"archive/zip"
	"compress/bzip2"
	"compress/gzip"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"io"
	"io/fs"
	"net/http"
	"os"
	"path"
	"path/filepath"
	"runtime"
	"strings"
	"sync"
	"time"

	"github.com/ulikunitz/xz"
)

type tool struct {
	Name, URL, Sum string
	Size           int64
	Top            string            // primul folder din arhivă
	Skip           func(string) bool // fișiere de care nu e nevoie
}

const gh = "https://github.com/espressif/"

func skipGCC(n string) bool {
	return strings.HasPrefix(n, "picolibc/") || strings.HasPrefix(n, "share/") || strings.Contains(n, "/lib/esp32s2/") || strings.Contains(n, "15.2.0/esp32s2/") || strings.Contains(n, "lto-dump") || strings.Contains(n, "gcov")
}

// din compilatorul AVR se păstrează numai ce trebuie pentru ATmega328P
func skipAVR(n string) bool {
	for _, k := range []string{"/plugin/", "double", "avrx", "avrt", "/avr2/", "/avr25/", "/avr3/", "/avr31/", "/avr35/", "/avr4/", "/avr51/", "/avr6/", "lto-dump", "avrdude", "gdb", "install-tools"} {
		if strings.Contains(n, k) {
			return !strings.HasPrefix(n, "avr/include/")
		}
	}
	return strings.HasPrefix(n, "share/") || strings.HasPrefix(n, "doc") || strings.HasPrefix(n, "man")
}

// din compilatorul ARM se păstrează numai C și C++ pentru Cortex-M3
func skipARM(n string) bool {
	for _, k := range []string{"/arm/v", "gdb", "python", "bin/DLLs/", "bin/Lib/", "f951", "gfortran", "lto-dump", "ld.gold", "dwp", "gprof", "gcov", "caf_single", "/plugin/", "install-tools", "distro-info", "libasan"} {
		if strings.Contains(n, k) {
			return !strings.HasPrefix(n, "arm-none-eabi/include/") && !strings.Contains(n, "liblto_plugin")
		}
	}
	if i := strings.Index(n, "/thumb/"); i >= 0 {
		return !strings.HasPrefix(n[i:], "/thumb/v7-m/") && !strings.HasPrefix(n, "arm-none-eabi/include/")
	}
	return strings.HasPrefix(n, "share/") || strings.HasPrefix(n, "lib/lib") || strings.HasPrefix(n, "arm-none-eabi/lib/lib")
}

func tools() []tool {
	av := "https://github.com/ZakKemble/avr-gcc-build/releases/download/v15.2.0-1/avr-gcc-15.2.0-x64-"
	libs := tool{"libs", gh + "arduino-esp32/releases/download/4.0.0/esp32-libs-4.0.0.zip", "2dd193923a6483a00116edfc7026a0789225e345785d4bd7a9871c5e14f8d927", 47126914, "?", nil}
	s3 := tool{"libs3", gh + "arduino-esp32/releases/download/4.0.0/esp32s3-libs-4.0.0.zip", "a7b8bc581b75af1f671d9327f682357da9d8c728374fd296c41fd2e55236d0be", 82585805, "?", nil}
	cc := gh + "crosstool-NG/releases/download/esp-15.2.0_20251204/xtensa-esp-elf-15.2.0_20251204-x86_64-"
	qm := gh + "qemu/releases/download/esp-develop-9.2.2-20260417/qemu-xtensa-softmmu-esp_develop_9.2.2_20260417-x86_64-"
	xp := "https://github.com/xpack-dev-tools/arm-none-eabi-gcc-xpack/releases/download/v14.2.1-1.1/xpack-arm-none-eabi-gcc-14.2.1-1.1-"
	if runtime.GOOS == "windows" {
		return []tool{{"arm", xp + "win32-x64.zip", "0b2d496b383ba578182eb57b3f7d35ff510e36eda56257883b902fa07c3bba55", 323368593, "?", skipARM}, {"avr", av + "windows.zip", "3bcfdbdbff6e3576ef0bef9e119b16f7012657d30f002d6d9d4848a7efd4f8b7", 155269059, "?", skipAVR}, {"gcc", cc + "w64-mingw32.zip", "efa1e337b5f64239674bf755b767969cbba7f4e66fe7c6ab8d19b650f56012a9", 408348988, "xtensa-esp-elf", skipGCC}, libs,
			{"qemu", qm + "w64-mingw32.tar.xz", "3c483d77f5350a568df1faf4d8dbc82c95d6bc2b826d0d4be910485e0a68ca2a", 35996720, "qemu", nil}, s3}
	}
	return []tool{{"arm", xp + "linux-x64.tar.gz", "ed8c7d207a85d00da22b90cf80ab3b0b2c7600509afadf6b7149644e9d4790a6", 283880244, "xpack-arm-none-eabi-gcc-14.2.1-1.1", skipARM}, {"avr", av + "linux.tar.bz2", "d90765e6d975950afa235aa998122f97aae8b00504399068b6c9d0bf4994b0fe", 119035200, "avr-gcc-15.2.0-x64-linux", skipAVR}, {"gcc", cc + "linux-gnu.tar.gz", "25c88f84ec4a6538e370dfb9af11d2d67cb4cc698e1062272412dcab3be19b38", 333820471, "xtensa-esp-elf", skipGCC}, libs,
		{"qemu", qm + "linux-gnu.tar.xz", "0eecb2a34a5586c0e59110f77b9343b7b336e82fdb0e1a30e1dc1bab8a547e35", 15619396, "qemu", nil}, s3}
}

func toolsFor(board string) []tool {
	var out []tool
	for _, t := range tools() {
		if board == "esp32py" { // numai emulatorul: MicroPython e inclus în aplicație
			if t.Name == "qemu" {
				out = append(out, t)
			}
			continue
		}
		if own := map[string]string{"uno": "avr", "bluepill": "arm"}[board]; own != "" || t.Name == "avr" || t.Name == "arm" {
			if t.Name == own {
				out = append(out, t)
			}
			continue
		}
		if c := chipOf(board).libs; strings.HasPrefix(t.Name, "libs") && t.Name != c {
			continue
		}
		out = append(out, t)
	}
	return out
}

var inst struct {
	sync.Mutex
	Busy  bool   `json:"busy"`
	Step  string `json:"step"`
	Done  int64  `json:"done"`
	Total int64  `json:"total"`
	Error string `json:"error"`
}

func ready(t tool) bool {
	b, err := os.ReadFile(filepath.Join(root, t.Name, ".gata"))
	return err == nil && string(b) == t.Sum
}

func status(board string) map[string]any {
	ok, size := true, int64(0)
	for _, t := range toolsFor(board) {
		if !ready(t) {
			ok = false
			size += t.Size
		}
	}
	inst.Lock()
	defer inst.Unlock()
	return map[string]any{"version": Version, "ready": ok, "size": size, "folder": root, "busy": inst.Busy, "step": inst.Step, "done": inst.Done, "total": inst.Total, "error": inst.Error}
}

func set(f func()) { inst.Lock(); f(); inst.Unlock() }

type counter struct{ r io.Reader }

func (c counter) Read(p []byte) (int, error) {
	n, e := c.r.Read(p)
	set(func() { inst.Done += int64(n) })
	return n, e
}

func install(board string) {
	inst.Lock()
	if inst.Busy {
		inst.Unlock()
		return
	}
	inst.Busy, inst.Error, inst.Done, inst.Total = true, "", 0, 0
	for _, t := range toolsFor(board) {
		if !ready(t) {
			inst.Total += t.Size
		}
	}
	inst.Unlock()
	names := map[string]string{"gcc": "compilatorul", "avr": "compilatorul pentru Arduino Uno", "libs": "bibliotecile ESP32", "libs3": "bibliotecile ESP32-S3", "qemu": "emulatorul"}
	var err error
	for _, t := range toolsFor(board) {
		if ready(t) {
			continue
		}
		var f string
		set(func() { inst.Step = "Descarc " + names[t.Name] })
		fmt.Println("Descarc", names[t.Name])
		if f, err = download(t); err != nil {
			break
		}
		set(func() { inst.Step = "Despachetez " + names[t.Name] })
		fmt.Println("Despachetez", names[t.Name])
		if err = unpack(t, f); err != nil {
			break
		}
		os.Remove(f)
	}
	set(func() {
		inst.Busy, inst.Step = false, ""
		if err != nil {
			inst.Error = err.Error()
		}
	})
	if err != nil {
		fmt.Println("Instalarea s-a oprit:", err)
	} else {
		fmt.Println("Gata. Poți rula programe pe ESP32.")
	}
}

func download(t tool) (string, error) {
	dir := filepath.Join(root, "descarcari")
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return "", err
	}
	f := filepath.Join(dir, path.Base(t.URL))
	var last error
	for try := 0; try < 6; try++ { // continuă de unde a rămas dacă pică netul
		if try > 0 {
			time.Sleep(time.Duration(try) * 2 * time.Second)
		}
		var have int64
		if s, e := os.Stat(f); e == nil {
			have = s.Size()
		}
		if have < t.Size {
			req, _ := http.NewRequest("GET", t.URL, nil)
			if have > 0 {
				req.Header.Set("Range", fmt.Sprintf("bytes=%d-", have))
			}
			res, err := http.DefaultClient.Do(req)
			if err != nil {
				last = fmt.Errorf("nu pot ajunge la github.com: %v", err)
				continue
			}
			if res.StatusCode != 200 && res.StatusCode != 206 {
				res.Body.Close()
				last = fmt.Errorf("descărcarea a răspuns cu %s", res.Status)
				continue
			}
			mode := os.O_CREATE | os.O_WRONLY | os.O_APPEND
			if res.StatusCode == 200 {
				mode, have = os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0
			}
			w, err := os.OpenFile(f, mode, 0o644)
			if err != nil {
				res.Body.Close()
				return "", err
			}
			base := inst.Done
			if try == 0 {
				set(func() { inst.Done += have })
			}
			_, err = io.Copy(w, counter{res.Body})
			w.Close()
			res.Body.Close()
			if err != nil {
				_ = base
				last = fmt.Errorf("descărcarea s-a întrerupt: %v", err)
				continue
			}
		} else if try == 0 {
			set(func() { inst.Done += have })
		}
		r, err := os.Open(f)
		if err != nil {
			return "", err
		}
		h := sha256.New()
		io.Copy(h, r)
		r.Close()
		if hex.EncodeToString(h.Sum(nil)) == t.Sum {
			return f, nil
		}
		os.Remove(f)
		set(func() { inst.Done = max(0, inst.Done-t.Size) })
		last = fmt.Errorf("fișierul %s nu e cel așteptat (semnătura diferă)", path.Base(t.URL))
	}
	return "", last
}

func unpack(t tool, f string) error {
	dst, tmp := filepath.Join(root, t.Name), filepath.Join(root, t.Name+".nou")
	os.RemoveAll(tmp)
	put := func(name string, mode fs.FileMode, link string, r io.Reader) error {
		name = path.Clean(strings.ReplaceAll(name, "\\", "/"))
		if t.Top != "" {
			if name == t.Top {
				return nil
			}
			name = strings.TrimPrefix(name, t.Top+"/")
		}
		if name == "." || strings.HasPrefix(name, "/") || strings.HasPrefix(name, "..") || (t.Skip != nil && t.Skip(name)) {
			return nil
		}
		p := filepath.Join(tmp, filepath.FromSlash(name))
		if mode.IsDir() {
			return os.MkdirAll(p, 0o755)
		}
		os.MkdirAll(filepath.Dir(p), 0o755)
		if link != "" {
			if q := path.Clean(path.Join(path.Dir(name), link)); strings.HasPrefix(q, "..") || path.IsAbs(link) {
				return nil
			}
			return os.Symlink(link, p)
		}
		w, err := os.OpenFile(p, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, mode.Perm()|0o600)
		if err != nil {
			return err
		}
		_, err = io.Copy(w, r)
		if e := w.Close(); err == nil {
			err = e
		}
		return err
	}
	var err error
	if strings.HasSuffix(f, ".zip") {
		var z *zip.ReadCloser
		if z, err = zip.OpenReader(f); err != nil {
			return err
		}
		top := t.Top
		if t.Top == "?" && len(z.File) > 0 { // folderul din arhivă poartă versiunea
			top = strings.SplitN(z.File[0].Name, "/", 2)[0]
			for _, e := range z.File { // arhivă fără folder comun
				if !strings.HasPrefix(e.Name, top+"/") {
					top = ""
					break
				}
			}
		}
		t.Top = top
		for _, e := range z.File {
			var r io.ReadCloser
			if !e.FileInfo().IsDir() {
				if r, err = e.Open(); err != nil {
					break
				}
			}
			err = put(e.Name, e.Mode(), "", r)
			if r != nil {
				r.Close()
			}
			if err != nil {
				break
			}
		}
		z.Close()
	} else {
		var o *os.File
		if o, err = os.Open(f); err != nil {
			return err
		}
		defer o.Close()
		var r io.Reader
		if strings.HasSuffix(f, ".gz") {
			r, err = gzip.NewReader(o)
		} else if strings.HasSuffix(f, ".bz2") {
			r = bzip2.NewReader(o)
		} else {
			r, err = xz.NewReader(o)
		}
		if err != nil {
			return err
		}
		tr := tar.NewReader(r)
		for {
			h, e := tr.Next()
			if e == io.EOF {
				break
			}
			if e != nil {
				return e
			}
			switch h.Typeflag {
			case tar.TypeDir, tar.TypeReg:
				err = put(h.Name, h.FileInfo().Mode(), "", tr)
			case tar.TypeSymlink:
				err = put(h.Name, 0, h.Linkname, nil)
			case tar.TypeLink:
				src := filepath.Join(tmp, filepath.FromSlash(strings.TrimPrefix(path.Clean(h.Linkname), t.Top+"/")))
				if i, e := os.Open(src); e == nil {
					err = put(h.Name, 0o755, "", i)
					i.Close()
				}
			}
			if err != nil {
				break
			}
		}
	}
	if err != nil {
		return fmt.Errorf("despachetarea a eșuat: %v", err)
	}
	os.MkdirAll(filepath.Dir(dst), 0o755)
	os.RemoveAll(dst)
	for i := 0; ; i++ { // antivirusul poate ține o clipă fișierele
		if err = os.Rename(tmp, dst); err == nil || i > 20 {
			break
		}
		time.Sleep(500 * time.Millisecond)
	}
	if err != nil {
		return err
	}
	if t.Sum == "" {
		return nil
	}
	return os.WriteFile(filepath.Join(dst, ".gata"), []byte(t.Sum), 0o644)
}
