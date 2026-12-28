package main

import (
	"bufio"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"net"
	"strconv"
	"strings"
	"sync"
	"time"
)

// Depanarea programelor ESP32: legătura cu serverul GDB din QEMU. Hotărârile (unde se oprește, ce arată) le ia interfața;
// aici sunt numai pașii protocolului: puncte de oprire, registre, memorie, continuare.
type gdb struct {
	sync.Mutex
	c    net.Conn
	in   chan string
	s    *sock
	todo chan gdbAsk
	set  map[uint32]bool // punctele puse acum în emulator
	stop bool
	pc   uint32
	tid  string
}
type gdbAsk struct {
	Bp  *[]uint32   `json:"bp"`  // lista nouă a punctelor de oprire
	Go  bool        `json:"go"`  // continuă
	Mem [][2]uint32 `json:"mem"` // [adresă, octeți]
}

func startGDB(c net.Conn, s *sock) *gdb {
	g := &gdb{c: c, s: s, in: make(chan string, 64), todo: make(chan gdbAsk, 64), set: map[uint32]bool{}, stop: true}
	go g.read()
	go g.loop()
	return g
}

func (g *gdb) ask(m []byte) {
	var q gdbAsk
	if json.Unmarshal(m, &q) == nil && len(q.Mem) <= 64 && (q.Bp == nil || len(*q.Bp) <= 20000) {
		select {
		case g.todo <- q:
		default:
		}
	}
}

func (g *gdb) read() {
	defer close(g.in)
	r := bufio.NewReader(g.c)
	for {
		b, err := r.ReadByte()
		if err != nil {
			return
		}
		if b != '$' {
			continue
		}
		t, err := r.ReadString('#')
		if err != nil {
			return
		}
		r.Discard(2)
		g.c.Write([]byte("+"))
		g.in <- t[:len(t)-1]
	}
}

func (g *gdb) send(t string) {
	sum := byte(0)
	for i := 0; i < len(t); i++ {
		sum += t[i]
	}
	fmt.Fprintf(g.c, "$%s#%02x", t, sum)
}

func (g *gdb) cmd(t string) (string, bool) {
	g.send(t)
	select {
	case r, ok := <-g.in:
		return r, ok
	case <-time.After(5 * time.Second):
		return "", false
	}
}

func (g *gdb) reg(n int) uint32 {
	r, _ := g.cmd("p" + strconv.FormatInt(int64(n), 16))
	b, _ := hex.DecodeString(r)
	if len(b) < 4 {
		return 0
	}
	return uint32(b[0]) | uint32(b[1])<<8 | uint32(b[2])<<16 | uint32(b[3])<<24
}

func (g *gdb) bps(l []uint32) bool {
	want := map[uint32]bool{}
	for _, a := range l {
		want[a] = true
	}
	for a := range g.set {
		if !want[a] {
			if _, ok := g.cmd(fmt.Sprintf("z0,%x,2", a)); !ok {
				return false
			}
			delete(g.set, a)
		}
	}
	for a := range want {
		if !g.set[a] {
			if _, ok := g.cmd(fmt.Sprintf("Z0,%x,2", a)); !ok {
				return false
			}
			g.set[a] = true
		}
	}
	return true
}

func (g *gdb) resume() bool {
	if g.set[g.pc] { // peste punctul de oprire se trece cu un singur pas, pe același nucleu
		if _, ok := g.cmd(fmt.Sprintf("z0,%x,2", g.pc)); !ok {
			return false
		}
		if r, ok := g.cmd("vCont;s:" + g.tid); !ok || r == "" {
			return false
		}
		if _, ok := g.cmd(fmt.Sprintf("Z0,%x,2", g.pc)); !ok {
			return false
		}
	}
	g.stop = false
	g.send("vCont;c")
	return true
}

// oprirea: nucleul, numărătorul de program și cele 16 registre ale ferestrei curente
func (g *gdb) stopped(r string) {
	g.stop = true
	g.tid = "p1.1"
	if i := strings.Index(r, "thread:"); i >= 0 {
		g.tid = strings.SplitN(r[i+7:], ";", 2)[0]
	}
	g.cmd("Hg" + g.tid)
	g.pc = g.reg(0)
}

func (g *gdb) tell() {
	wb := int(g.reg(69))
	var a [16]uint32
	for i := range a {
		a[i] = g.reg(1 + (wb*4+i)%64)
	}
	b, _ := json.Marshal(map[string]any{"stop": g.pc, "r": a})
	g.s.write(1, append([]byte("G"), b...))
}

func (g *gdb) loop() {
	if _, ok := g.cmd("qSupported:multiprocess+"); !ok {
		return
	}
	g.cmd("vCont?")
	if r, ok := g.cmd("?"); ok {
		g.stopped(r)
	}
	for {
		select {
		case r, ok := <-g.in:
			if !ok {
				return
			}
			if !g.stop && len(r) > 0 && (r[0] == 'T' || r[0] == 'S') {
				g.stopped(r)
				g.tell()
			}
		case q := <-g.todo:
			was := g.stop
			if !g.stop && (q.Bp != nil || len(q.Mem) > 0) { // o clipă de pauză cât se schimbă punctele
				g.c.Write([]byte{3})
				select {
				case r, ok := <-g.in:
					if !ok {
						return
					}
					g.stopped(r)
					if g.set[g.pc] { // s-a oprit chiar la un punct cerut
						was = true
						g.tell()
					}
				case <-time.After(3 * time.Second):
					return
				}
			}
			if q.Bp != nil && !g.bps(*q.Bp) {
				return
			}
			if len(q.Mem) > 0 {
				o := make([]string, len(q.Mem))
				for i, m := range q.Mem {
					if m[1] <= 4096 {
						if r, _ := g.cmd(fmt.Sprintf("m%x,%x", m[0], m[1])); len(r) > 0 && r[0] != 'E' {
							o[i] = r
						}
					}
				}
				b, _ := json.Marshal(map[string]any{"mem": o})
				g.s.write(1, append([]byte("G"), b...))
			}
			if (q.Go || !was) && g.stop && !g.resume() {
				return
			}
		}
	}
}
