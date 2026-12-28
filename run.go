package main

import (
	"bufio"
	"bytes"
	"crypto/sha1"
	"encoding/base64"
	"encoding/binary"
	"fmt"
	"io"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"runtime"
	"strings"
	"sync"
	"time"
)

var running = struct {
	sync.Mutex
	m map[*exec.Cmd]bool
}{m: map[*exec.Cmd]bool{}}

func stopAll() {
	running.Lock()
	defer running.Unlock()
	for c := range running.m {
		c.Process.Kill()
	}
}

// ---- WebSocket, doar cât ne trebuie ----
type sock struct {
	c  net.Conn
	r  *bufio.Reader
	mu sync.Mutex
}

func (s *sock) write(op byte, parts ...[]byte) error {
	b := bytes.Join(parts, nil)
	h := []byte{0x80 | op}
	switch n := len(b); {
	case n < 126:
		h = append(h, byte(n))
	case n < 65536:
		h = append(h, 126, byte(n>>8), byte(n))
	default:
		h = append(h, 127)
		h = binary.BigEndian.AppendUint64(h, uint64(n))
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	s.c.SetWriteDeadline(time.Now().Add(20 * time.Second))
	_, err := s.c.Write(append(h, b...))
	return err
}

func (s *sock) read() ([]byte, error) {
	var all []byte
	for {
		var h [2]byte
		if _, err := io.ReadFull(s.r, h[:]); err != nil {
			return nil, err
		}
		n := uint64(h[1] & 127)
		if n == 126 {
			var x [2]byte
			io.ReadFull(s.r, x[:])
			n = uint64(binary.BigEndian.Uint16(x[:]))
		} else if n == 127 {
			var x [8]byte
			io.ReadFull(s.r, x[:])
			n = binary.BigEndian.Uint64(x[:])
		}
		if n > 1<<20 || h[1]&128 == 0 {
			return nil, fmt.Errorf("mesaj nevalid")
		}
		var k [4]byte
		io.ReadFull(s.r, k[:])
		b := make([]byte, n)
		if _, err := io.ReadFull(s.r, b); err != nil {
			return nil, err
		}
		for i := range b {
			b[i] ^= k[i&3]
		}
		switch h[0] & 15 {
		case 8:
			return nil, io.EOF
		case 9:
			s.write(10, b)
			continue
		case 10:
			continue
		}
		if all = append(all, b...); h[0]&128 != 0 {
			return all, nil
		}
	}
}

var okBoard = regexp.MustCompile(`^(esp32|esp32py|esp32cam|esp32s3|lilygo)$`)
var okID = regexp.MustCompile(`^[0-9a-f]{16}$`)

func wsHandler(w http.ResponseWriter, r *http.Request) {
	id, key := r.URL.Query().Get("id"), r.Header.Get("Sec-WebSocket-Key")
	hj, ok := w.(http.Hijacker)
	if !okID.MatchString(id) || key == "" || !ok || r.Header.Get("Origin") == "" {
		http.Error(w, "cerere greșită", 400)
		return
	}
	c, rw, err := hj.Hijack()
	if err != nil {
		return
	}
	defer c.Close()
	h := sha1.Sum([]byte(key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"))
	fmt.Fprintf(c, "HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: %s\r\n\r\n", base64.StdEncoding.EncodeToString(h[:]))
	s := &sock{c: c, r: rw.Reader}
	for try := 0; ; try++ {
		err := emulate(s, id, r.URL.Query().Get("board"), r.URL.Query().Get("dbg") == "1")
		if err == errBoot && try < 1 { // pornire ratată a emulatorului: mai încearcă, elevul nu vede nimic
			continue
		}
		if err != nil {
			s.write(1, []byte("X"+err.Error()))
		}
		break
	}
	s.write(8)
}

var errBoot = fmt.Errorf("placa emulată nu a pornit")

func emulate(s *sock, id, board string, debug bool) error {
	if !okBoard.MatchString(board) {
		return fmt.Errorf("placă necunoscută")
	}
	img, err := flash(id, board)
	if err != nil {
		return err
	}
	defer func() {
		keepMemory(img, board)
		for i := 0; i < 20 && os.Remove(img) != nil; i++ {
			time.Sleep(100 * time.Millisecond)
		}
	}()
	// porturile seriale ale plăcii: 0 = Monitorul serial, 2 = puntea către circuit
	var ls [3]net.Listener // al treilea: consola emulatorului, folosită doar ca să-l trezească
	for i := range ls {
		if ls[i], err = net.Listen("tcp", "127.0.0.1:0"); err != nil {
			return err
		}
		defer ls[i].Close()
	}
	at := func(i int) string { _, p, _ := net.SplitHostPort(ls[i].Addr().String()); return p }
	exe := filepath.Join(root, "qemu", "bin", "qemu-system-xtensa")
	if runtime.GOOS == "windows" {
		exe += ".exe"
	}
	args := []string{"-machine", chipOf(board).name, "-display", "none", "-nic", "none",
		"-icount", "shift=5,align=on,sleep=on", // nucleele pe rând, cu ceasul ținut pe timpul real: pornire sigură și delay() exact
		"-drive", "file=" + strings.ReplaceAll(filepath.Base(img), ",", ",,") + ",if=mtd,format=raw",
		"-chardev", "socket,id=s0,host=127.0.0.1,port=" + at(0) + ",server=off,nodelay=on", "-serial", "chardev:s0",
		"-chardev", "socket,id=s2,host=127.0.0.1,port=" + at(1) + ",server=off,nodelay=on", "-chardev", "socket,id=k,host=127.0.0.1,port=" + at(2) + ",server=off,nodelay=on", "-mon", "chardev=k,mode=control"}
	if chipOf(board).id == 0 {
		args = append(args, "-serial", "null")
	}
	args = append(args, "-serial", "chardev:s2")
	if chipOf(board).id == 0 {
		args = append(args, "-global", "driver=timer.esp32.timg,property=wdt_disable,value=true")
	}
	gdbAt := ""
	if debug { // serverul GDB al emulatorului, pe un port liber; procesorul pornește abia când îi spune interfața
		l, e := net.Listen("tcp", "127.0.0.1:0")
		if e != nil {
			return e
		}
		gdbAt = l.Addr().String()
		l.Close()
		args = append(args, "-S", "-gdb", "tcp:"+gdbAt)
	}
	c := exec.Command(exe, args...)
	c.Dir = filepath.Dir(img)
	var log bytes.Buffer
	c.Stderr = &log
	if err := c.Start(); err != nil {
		return fmt.Errorf("emulatorul nu a pornit: %v", err)
	}
	running.Lock()
	running.m[c] = true
	running.Unlock()
	done := make(chan struct{})
	go func() { c.Wait(); close(done); s.c.SetReadDeadline(time.Now()) }()
	var q [3]net.Conn
	defer func() {
		if q[2] != nil { // ieșire normală, ca memoria flash să ajungă întreagă pe disc
			q[2].Write([]byte("{\"execute\":\"qmp_capabilities\"}\n{\"execute\":\"quit\"}\n"))
			select {
			case <-done:
			case <-time.After(1500 * time.Millisecond):
			}
		}
		c.Process.Kill()
		<-done
		for _, x := range q {
			if x != nil {
				x.Close()
			}
		}
		running.Lock()
		delete(running.m, c)
		running.Unlock()
	}()
	for i := range q {
		ls[i].(*net.TCPListener).SetDeadline(time.Now().Add(25 * time.Second))
		if q[i], err = ls[i].Accept(); err != nil {
			return fmt.Errorf("emulatorul nu a răspuns: %s", strings.TrimSpace(log.String()))
		}
	}
	var gd *gdb
	if debug {
		var g net.Conn
		for i := 0; i < 100; i++ {
			if g, err = net.DialTimeout("tcp", gdbAt, time.Second); err == nil {
				break
			}
			time.Sleep(100 * time.Millisecond)
		}
		if err != nil {
			return fmt.Errorf("depanatorul nu a pornit")
		}
		defer g.Close()
		gd = startGDB(g, s)
	}
	var up sync.Mutex
	live := false
	go func() { // mesajele de pornire ale plăcii nu interesează; după „H” începe programul
		b := make([]byte, 16<<10)
		for {
			n, err := q[0].Read(b)
			if n > 0 {
				up.Lock()
				on := live
				up.Unlock()
				if on {
					s.write(2, []byte("S"), b[:n])
				}
			}
			if err != nil {
				return
			}
		}
	}()
	go func() {
		b := make([]byte, 32<<10)
		for {
			n, err := q[1].Read(b)
			if n > 0 {
				if !live {
					up.Lock()
					live = true
					up.Unlock()
				}
				if s.write(2, []byte("B"), b[:n]) != nil {
					return
				}
			}
			if err != nil {
				return
			}
		}
	}()
	// portul serial emulat primește 128 de octeți odată, apoi așteaptă ca emulatorul să se trezească singur;
	// câte un spațiu trimis consolei îl trezește imediat
	kick := make(chan bool, 1)
	defer close(kick)
	go io.Copy(io.Discard, q[2])
	go func() {
		t := time.NewTicker(3 * time.Millisecond)
		defer t.Stop()
		for {
			select {
			case _, ok := <-kick:
				if !ok {
					return
				}
			case <-t.C:
			}
			if _, err := q[2].Write([]byte(" ")); err != nil {
				return
			}
		}
	}()
	lines := &wires{m: map[uint16]net.Conn{}, s: s}
	defer lines.close()
	late := false
	boot := time.AfterFunc(30*time.Second, func() {
		up.Lock()
		late = !live
		up.Unlock()
		if late {
			c.Process.Kill()
		}
	})
	defer boot.Stop()
	for {
		m, err := s.read()
		if err != nil {
			up.Lock()
			l := late
			up.Unlock()
			if l {
				s.c.SetReadDeadline(time.Time{})
				return errBoot
			}
			select {
			case <-done:
				return fmt.Errorf("emulatorul s-a oprit. %s", strings.TrimSpace(log.String()))
			default:
				return nil
			}
		}
		if len(m) > 1 {
			if m[0] == 'G' {
				if gd != nil {
					gd.ask(m[1:])
				}
				continue
			}
			if m[0] != 'S' && m[0] != 'B' {
				lines.handle(m)
				continue
			}
			i := 1
			if m[0] == 'S' {
				i = 0
			}
			if _, err := q[i].Write(m[1:]); err != nil {
				return nil
			}
			select {
			case kick <- true:
			default:
			}
		}
	}
}
