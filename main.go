// Programul local al simulatorului: servește interfața, compilează programe pentru ESP32 și le rulează în QEMU.
package main

import (
	"bytes"
	"embed"
	"encoding/json"
	"fmt"
	"io"
	"io/fs"
	"net"
	"net/http"
	"net/url"
	"os"
	"os/exec"
	"os/signal"
	"path/filepath"
	"runtime"
	"strings"
	"syscall"
	"time"
)

const Version = "1.5.1"

//go:embed all:web all:data all:fw
var files embed.FS

var root string // folderul cu instrumente, al utilizatorului curent
var port = "8790"

func pickRoot() string {
	if r := os.Getenv("SIMULATOR_DIR"); r != "" {
		return r
	}
	base, err := os.UserCacheDir()
	if err != nil {
		base = "."
	}
	plain := true // compilatorul GCC nu suportă diacritice în cale
	for _, c := range base {
		if c > 126 {
			plain = false
		}
	}
	if !plain && runtime.GOOS == "windows" {
		if p := os.Getenv("ProgramData"); p != "" {
			base = p
		}
	}
	return filepath.Join(base, "SimulatorESP32")
}

// doar pagina servită de acest program are voie să folosească API-ul
func guard(h http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		ok := r.Host == "127.0.0.1:"+port || r.Host == "localhost:"+port
		if o := r.Header.Get("Origin"); o != "" && o != "http://127.0.0.1:"+port && o != "http://localhost:"+port {
			ok = false
		}
		if r.Method == "POST" && !strings.HasPrefix(r.Header.Get("Content-Type"), "application/json") {
			ok = false
		}
		if !ok {
			http.Error(w, "refuzat", 403)
			return
		}
		h(w, r)
	}
}

func reply(w http.ResponseWriter, v any) {
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(v)
}

// cererile HTTP făcute de programul de pe placă pleacă de pe calculatorul utilizatorului, dar nu către rețeaua lui locală
func proxy(w http.ResponseWriter, r *http.Request) {
	var q struct {
		URL, Method, Body string
		Headers           map[string]string
		Raw               []byte // corp binar, în base64
		Lan               bool
	}
	if json.NewDecoder(io.LimitReader(r.Body, 8<<20)).Decode(&q) != nil {
		reply(w, map[string]any{"error": "cerere greșită"})
		return
	}
	u, err := url.Parse(q.URL)
	if err != nil || (u.Scheme != "http" && u.Scheme != "https") {
		reply(w, map[string]any{"error": "adresa trebuie să înceapă cu http:// sau https://"})
		return
	}
	t := &http.Transport{DialContext: dialer(q.Lan).DialContext}
	if os.Getenv("SIMULATOR_PROXY") == "1" {
		t = &http.Transport{Proxy: http.ProxyFromEnvironment}
	}
	defer t.CloseIdleConnections()
	var body io.Reader = strings.NewReader(q.Body)
	if len(q.Raw) > 0 {
		body = bytes.NewReader(q.Raw)
	}
	req, err := http.NewRequest(q.Method, q.URL, body)
	if err != nil {
		reply(w, map[string]any{"error": err.Error()})
		return
	}
	for k, v := range q.Headers {
		req.Header.Set(k, v)
	}
	res, err := (&http.Client{Transport: t, Timeout: 20 * time.Second}).Do(req)
	if err != nil {
		reply(w, map[string]any{"error": err.Error()})
		return
	}
	defer res.Body.Close()
	b, _ := io.ReadAll(io.LimitReader(res.Body, 256<<10))
	reply(w, map[string]any{"status": res.StatusCode, "body": string(b)})
}

func openBrowser(u string) {
	if os.Getenv("SIMULATOR_NOBROWSER") != "" {
		return
	}
	if runtime.GOOS == "windows" {
		exec.Command("rundll32", "url.dll,FileProtocolHandler", u).Start()
	} else {
		exec.Command("xdg-open", u).Start()
	}
}

func main() {
	root = pickRoot()
	addr := "http://127.0.0.1:" + port
	fmt.Println("Simulator Arduino și ESP32, versiunea", Version)
	l, err := net.Listen("tcp", "127.0.0.1:"+port)
	if err != nil {
		if r, e := http.Get(addr + "/api/status"); e == nil { // rulează deja
			r.Body.Close()
			fmt.Println("Programul rulează deja. Deschid pagina.")
			openBrowser(addr)
			return
		}
		fmt.Println("Portul", port, "e folosit de alt program:", err)
		time.Sleep(15 * time.Second)
		return
	}
	web, _ := fs.Sub(files, "web")
	mux := http.NewServeMux()
	fsrv := http.FileServer(http.FS(web))
	mux.HandleFunc("/", guard(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-cache")
		w.Header().Set("X-Frame-Options", "DENY")
		fsrv.ServeHTTP(w, r)
	}))
	mux.HandleFunc("/api/status", guard(func(w http.ResponseWriter, r *http.Request) { reply(w, status(r.URL.Query().Get("board"))) }))
	mux.HandleFunc("POST /api/install", guard(func(w http.ResponseWriter, r *http.Request) {
		go install(r.URL.Query().Get("board"))
		reply(w, map[string]any{"ok": true})
	}))
	mux.HandleFunc("POST /api/build", guard(buildHandler))
	mux.HandleFunc("POST /api/firmware", guard(firmwareHandler))
	mux.HandleFunc("POST /api/http", guard(proxy))
	mux.HandleFunc("GET /api/libs", guard(libsHandler))
	mux.HandleFunc("POST /api/libs", guard(libsHandler))
	mux.HandleFunc("POST /api/erase", guard(func(w http.ResponseWriter, r *http.Request) {
		if b := r.URL.Query().Get("board"); okBoard.MatchString(b) {
			os.Remove(memory(b))
		} else {
			os.RemoveAll(filepath.Join(root, "memorie"))
		}
		reply(w, map[string]any{"ok": true})
	}))
	mux.HandleFunc("/ws", guard(wsHandler))
	c := make(chan os.Signal, 1)
	signal.Notify(c, os.Interrupt, syscall.SIGTERM)
	go func() { <-c; stopAll(); os.Exit(0) }()
	fmt.Println("Pagina este deschisă la", addr)
	fmt.Println("Lasă fereastra aceasta deschisă cât lucrezi. Ca să închizi programul, închide fereastra.")
	go openBrowser(addr)
	cleanRuns()
	fmt.Println(http.Serve(l, mux))
}
