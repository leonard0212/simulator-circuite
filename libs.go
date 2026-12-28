package main

import (
	"bytes"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"runtime"
	"sort"
	"strings"
	"sync"
	"time"
)

// ---- biblioteci Arduino reale: compilate la nevoie, cu rezultatul păstrat ----
type library struct {
	Name    string   `json:"name"`
	Own     bool     `json:"own"` // adăugată de utilizator
	Headers []string `json:"headers"`
	dir     string   // relativ la root, cu /
	src     string
	files   []string // surse
	all     []string // surse și antete, pentru căutarea dependențelor
}

var incRe = regexp.MustCompile(`(?m)^[ \t]*#[ \t]*include[ \t]*[<"]([^>"]+)[>"]`)

func libraries() []library { return librariesIn([]string{"biblioteci", "nucleu/data/biblioteci"}) }

func librariesIn(bases []string) []library {
	var out []library
	for i, base := range bases {
		es, _ := os.ReadDir(filepath.Join(root, filepath.FromSlash(base)))
		for _, e := range es {
			if !e.IsDir() || strings.HasSuffix(e.Name(), ".nou") {
				continue
			}
			l := library{Name: e.Name(), Own: i == 0, dir: base + "/" + e.Name()}
			l.src = l.dir
			deep := false
			if s, err := os.Stat(filepath.Join(root, filepath.FromSlash(l.dir), "src")); err == nil && s.IsDir() {
				l.src, deep = l.dir+"/src", true
			}
			top := filepath.Join(root, filepath.FromSlash(l.src))
			filepath.WalkDir(top, func(p string, d os.DirEntry, err error) error {
				if err != nil {
					return nil
				}
				rel, _ := filepath.Rel(top, p)
				rel = filepath.ToSlash(rel)
				if d.IsDir() {
					n := strings.ToLower(d.Name())
					if rel != "." && (n == "examples" || n == "example" || n == "test" || n == "tests" || n == "extras" || (!deep && n != "utility")) {
						return filepath.SkipDir
					}
					return nil
				}
				switch strings.ToLower(filepath.Ext(p)) {
				case ".h", ".hpp", ".tpp", ".hh":
					l.Headers = append(l.Headers, rel)
					l.all = append(l.all, p)
				case ".c", ".cpp", ".cc", ".s":
					l.files = append(l.files, l.src+"/"+rel)
					l.all = append(l.all, p)
				}
				return nil
			})
			if len(l.Headers) > 0 {
				out = append(out, l)
			}
		}
	}
	return out
}

// ce biblioteci cere programul, cu tot cu dependențele lor
func needed(texts []string) []library {
	idx := map[string]int{}
	libs := libraries()
	for i := len(libs) - 1; i >= 0; i-- { // cele ale utilizatorului au întâietate
		for _, h := range libs[i].Headers {
			if !strings.Contains(h, "/") {
				idx[h] = i
			}
		}
	}
	used := map[int]bool{}
	var out []library
	for len(texts) > 0 {
		t := texts[0]
		texts = texts[1:]
		for _, m := range incRe.FindAllStringSubmatch(t, -1) {
			if _, err := files.Open("fw/lib/" + m[1]); err == nil {
				continue
			}
			i, ok := idx[m[1]]
			if !ok || used[i] {
				continue
			}
			used[i] = true
			out = append(out, libs[i])
			for _, f := range libs[i].all {
				if b, err := os.ReadFile(f); err == nil {
					texts = append(texts, string(b))
				}
			}
		}
	}
	sort.Slice(out, func(i, j int) bool { return out[i].Name < out[j].Name })
	return out
}

func compileLibs(ch chip, libs []library, inc []string) (objs []string, prob *problem, err error) {
	type job struct{ src, obj, lib string }
	var jobs []job
	for _, l := range libs {
		h := sha256.New()
		io.WriteString(h, coreID+ch.name+strings.Join(inc, " "))
		for _, f := range l.all {
			b, _ := os.ReadFile(f)
			io.WriteString(h, filepath.Base(f))
			h.Write(b)
		}
		dir := "compilate/" + ch.name + "-" + l.Name + "-" + hex.EncodeToString(h.Sum(nil)[:6])
		os.MkdirAll(filepath.Join(root, filepath.FromSlash(dir)), 0o755)
		for _, f := range l.files {
			o := dir + "/" + strings.NewReplacer("/", "_", " ", "_").Replace(strings.TrimPrefix(f, l.src+"/")) + ".o"
			objs = append(objs, o)
			if _, e := os.Stat(filepath.Join(root, filepath.FromSlash(o))); e != nil {
				jobs = append(jobs, job{f, o, l.Name})
			}
		}
	}
	var mu sync.Mutex
	var wg sync.WaitGroup
	gate := make(chan bool, max(1, runtime.NumCPU()))
	for _, j := range jobs {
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
			cpp := !strings.HasSuffix(strings.ToLower(j.src), ".c") && !strings.HasSuffix(strings.ToLower(j.src), ".s")
			if cpp {
				a = append(ch.compile("cpp_flags"), "-w", "-include", "nucleu/fw/sim_prelude.h")
			} else {
				a = append(ch.compile("c_flags"), "-w", "-x", "c")
			}
			a = append(append(a, inc...), j.src, "-o", j.obj+".tmp")
			log, e := gcc(ch, a...)
			if e == nil {
				e = os.Rename(filepath.Join(root, filepath.FromSlash(j.obj+".tmp")), filepath.Join(root, filepath.FromSlash(j.obj)))
			}
			if e != nil {
				mu.Lock()
				if log != "" {
					p := explain(log)
					p.Line = 0
					p.Msg = "Biblioteca " + j.lib + " nu se compilează: " + p.Msg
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

var libName = regexp.MustCompile(`^[A-Za-z0-9][\w .-]{0,60}$`)
var ghURL = regexp.MustCompile(`^https://github\.com/([\w.-]+)/([\w.-]+?)(?:\.git)?/?(?:(?:tree|releases/tag)/([\w./-]+))?$`)

func addZip(name, file string) error {
	t := tool{Name: "biblioteci/" + name, Top: "?"}
	return unpack(t, file)
}

func libsHandler(w http.ResponseWriter, r *http.Request) {
	if r.Method == "GET" {
		if core() != nil {
			reply(w, []library{})
			return
		}
		l := libraries()
		if l == nil {
			l = []library{}
		}
		reply(w, l)
		return
	}
	var q struct{ URL, Name, Zip, Remove string }
	bad := func(m string) { reply(w, map[string]any{"error": m}) }
	if json.NewDecoder(io.LimitReader(r.Body, 60<<20)).Decode(&q) != nil {
		bad("Cererea nu poate fi citită.")
		return
	}
	buildMu.Lock()
	defer buildMu.Unlock()
	if q.Remove != "" {
		if !libName.MatchString(q.Remove) {
			bad("Nume greșit.")
			return
		}
		os.RemoveAll(filepath.Join(root, "biblioteci", q.Remove))
		reply(w, map[string]any{"ok": true})
		return
	}
	os.MkdirAll(filepath.Join(root, "biblioteci"), 0o755)
	os.MkdirAll(filepath.Join(root, "descarcari"), 0o755)
	f := filepath.Join(root, "descarcari", "biblioteca.zip")
	defer os.Remove(f)
	name := q.Name
	if q.Zip != "" {
		b, err := base64.StdEncoding.DecodeString(q.Zip)
		if err != nil || !bytes.HasPrefix(b, []byte("PK")) {
			bad("Fișierul nu este o arhivă .zip.")
			return
		}
		if err = os.WriteFile(f, b, 0o644); err != nil {
			bad(err.Error())
			return
		}
		name = strings.TrimSuffix(filepath.Base(name), ".zip")
	} else {
		m := ghURL.FindStringSubmatch(strings.TrimSpace(q.URL))
		if m == nil {
			bad("Scrie adresa unui depozit GitHub, de forma https://github.com/autor/biblioteca.")
			return
		}
		name = m[2]
		ref := m[3]
		if ref == "" {
			ref = "HEAD"
		}
		res, err := (&http.Client{Timeout: 3 * time.Minute}).Get("https://github.com/" + m[1] + "/" + m[2] + "/archive/" + ref + ".zip")
		if err != nil {
			bad("Nu pot ajunge la GitHub: " + err.Error())
			return
		}
		defer res.Body.Close()
		if res.StatusCode != 200 {
			bad("Biblioteca nu a fost găsită pe GitHub (" + res.Status + ").")
			return
		}
		o, err := os.Create(f)
		if err != nil {
			bad(err.Error())
			return
		}
		_, err = io.Copy(o, io.LimitReader(res.Body, 80<<20))
		o.Close()
		if err != nil {
			bad(err.Error())
			return
		}
	}
	name = strings.TrimSuffix(strings.TrimSuffix(name, "-master"), "-main")
	if !libName.MatchString(name) {
		bad("Numele bibliotecii nu e potrivit.")
		return
	}
	if err := addZip(name, f); err != nil {
		bad(err.Error())
		return
	}
	for _, l := range libraries() {
		if l.Own && l.Name == name {
			reply(w, map[string]any{"ok": true, "name": name, "headers": l.Headers})
			return
		}
	}
	os.RemoveAll(filepath.Join(root, "biblioteci", name))
	bad(fmt.Sprintf("Arhiva %s nu conține o bibliotecă Arduino.", name))
}
