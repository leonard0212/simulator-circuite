package main

import (
	"crypto/tls"
	"encoding/binary"
	"encoding/json"
	"fmt"
	"net"
	"strconv"
	"sync"
	"syscall"
	"time"
)

// Conexiunile TCP ale plăcii emulate. Rețeaua locală e închisă până când utilizatorul o permite.
type wires struct {
	mu  sync.Mutex
	m   map[uint16]net.Conn
	l   net.Listener
	s   *sock
	in  uint16
	end bool
}

const boardPort = "8791"

func dialer(lan bool) *net.Dialer {
	return &net.Dialer{Timeout: 8 * time.Second, Control: func(_, addr string, _ syscall.RawConn) error {
		h, _, _ := net.SplitHostPort(addr)
		ip := net.ParseIP(h)
		if ip == nil || ip.IsUnspecified() || ip.IsMulticast() || ip.IsLinkLocalUnicast() {
			return fmt.Errorf("adresa nu este permisă")
		}
		if !lan && (ip.IsLoopback() || ip.IsPrivate()) {
			return fmt.Errorf("rețeaua locală este blocată; o poți permite din panoul plăcii")
		}
		return nil
	}}
}

func (n *wires) send(k byte, id uint16, b []byte) error {
	return n.s.write(2, []byte{k, byte(id >> 8), byte(id)}, b)
}

func (n *wires) pump(id uint16, c net.Conn) {
	b := make([]byte, 8<<10)
	for {
		k, err := c.Read(b)
		if k > 0 && n.send('d', id, b[:k]) != nil {
			break
		}
		if err != nil {
			break
		}
	}
	c.Close()
	n.mu.Lock()
	delete(n.m, id)
	n.mu.Unlock()
	n.send('e', id, nil)
}

func (n *wires) add(id uint16, c net.Conn) bool {
	n.mu.Lock()
	defer n.mu.Unlock()
	if n.end || len(n.m) > 40 {
		return false
	}
	n.m[id] = c
	return true
}

func (n *wires) handle(m []byte) {
	if len(m) < 3 {
		return
	}
	id := binary.BigEndian.Uint16(m[1:3])
	b := m[3:]
	switch m[0] {
	case 'C':
		var q struct {
			Host     string
			Port     int
			TLS, Lan bool
		}
		json.Unmarshal(b, &q)
		go func() {
			c, err := dialer(q.Lan).Dial("tcp", net.JoinHostPort(q.Host, strconv.Itoa(q.Port)))
			if err == nil && q.TLS {
				t := tls.Client(c, &tls.Config{ServerName: q.Host})
				c.SetDeadline(time.Now().Add(10 * time.Second))
				if err = t.Handshake(); err != nil {
					c.Close()
				} else {
					c.SetDeadline(time.Time{})
					c = t
				}
			}
			if err != nil || !n.add(id, c) {
				msg := "prea multe conexiuni"
				if err != nil {
					msg = err.Error()
				}
				n.send('c', id, []byte("0"+msg))
				return
			}
			n.send('c', id, []byte("1"))
			n.pump(id, c)
		}()
	case 'D':
		n.mu.Lock()
		c := n.m[id]
		n.mu.Unlock()
		if c != nil {
			c.SetWriteDeadline(time.Now().Add(10 * time.Second))
			c.Write(b)
		}
	case 'E':
		n.mu.Lock()
		c := n.m[id]
		n.mu.Unlock()
		if c != nil {
			c.Close()
		}
	case 'L': // serverul de pe placă: ascultă numai pe calculatorul acesta
		n.mu.Lock()
		defer n.mu.Unlock()
		if n.l != nil || n.end {
			return
		}
		l, err := net.Listen("tcp", "127.0.0.1:"+boardPort)
		if err != nil {
			go n.send('l', 0, []byte("0"))
			return
		}
		n.l = l
		go func() {
			n.send('l', 0, []byte("1"+boardPort))
			for {
				c, err := l.Accept()
				if err != nil {
					return
				}
				n.mu.Lock()
				n.in = n.in%20000 + 1
				id := 40000 + n.in
				n.mu.Unlock()
				if !n.add(id, c) {
					c.Close()
					continue
				}
				n.send('a', id, nil)
				go n.pump(id, c)
			}
		}()
	}
}

func (n *wires) close() {
	n.mu.Lock()
	defer n.mu.Unlock()
	n.end = true
	if n.l != nil {
		n.l.Close()
	}
	for _, c := range n.m {
		c.Close()
	}
}
