package main

import (
	"debug/dwarf"
	"debug/elf"
	"encoding/binary"
	"path"
	"sort"
	"strings"
)

// Informațiile de depanare trimise interfeței: liniile programului, funcțiile, variabilele și tipurile lor.
type dbgType struct {
	K string           `json:"k"`           // int, uint, float, bool, char, enum, ptr, arr, struct
	S int64            `json:"s,omitempty"` // octeți
	N int64            `json:"n,omitempty"` // elemente
	O *dbgType         `json:"o,omitempty"` // elementul
	F []dbgField       `json:"f,omitempty"`
	E map[int64]string `json:"e,omitempty"`
	T string           `json:"t,omitempty"`
}
type dbgField struct {
	N string   `json:"n"`
	A int64    `json:"a"`
	T *dbgType `json:"t"`
}
type dbgVar struct {
	N  string   `json:"n"`
	T  *dbgType `json:"t"`
	A  int64    `json:"a"`            // adresă sau deplasare față de cadru
	L  bool     `json:"l,omitempty"`  // locală
	R  int      `json:"r"`            // registru, dacă stă în registru (altfel -1)
	Lo uint64   `json:"lo,omitempty"` // zona de cod în care există
	Hi uint64   `json:"hi,omitempty"`
}
type dbgFunc struct {
	N    string     `json:"n"`
	Lo   uint64     `json:"lo"`
	Hi   uint64     `json:"hi"`
	Vars []dbgVar   `json:"v,omitempty"`
	CFA  [][3]int64 `json:"c,omitempty"` // [adresă, registru, deplasare]
	Fb   int        `json:"fb"`          // registrul de bază al cadrului sau -1 pentru CFA
}
type dbgInfo struct {
	Lines [][3]any  `json:"lines"` // [adresă, fișier, linie]
	Globs []dbgVar  `json:"globals"`
	Funcs []dbgFunc `json:"funcs"`
}

func leb(b []byte) (int64, int) {
	var v int64
	var s uint
	for i, c := range b {
		v |= int64(c&0x7f) << s
		s += 7
		if c&0x80 == 0 {
			if s < 64 && c&0x40 != 0 {
				v |= -1 << s
			}
			return v, i + 1
		}
	}
	return v, len(b)
}
func uleb(b []byte) (uint64, int) {
	var v uint64
	var s uint
	for i, c := range b {
		v |= uint64(c&0x7f) << s
		s += 7
		if c&0x80 == 0 {
			return v, i + 1
		}
	}
	return v, len(b)
}

// regulile CFA din .debug_frame: de unde începe cadrul funcției la fiecare adresă
func frames(b []byte, o binary.ByteOrder) map[uint64][][3]int64 {
	type cie struct {
		code uint64
		data int64
		init []byte
	}
	out, cies := map[uint64][][3]int64{}, map[uint32]cie{}
	run := func(p []byte, c cie, loc uint64, rows [][3]int64, r, off int64) ([][3]int64, int64, int64) {
		type st struct{ r, o int64 }
		var stack []st
		u := func() uint64 { v, n := uleb(p); p = p[n:]; return v }
		mark := func() {
			if n := len(rows); n > 0 && uint64(rows[n-1][0]) == loc {
				rows[n-1] = [3]int64{int64(loc), r, off}
			} else {
				rows = append(rows, [3]int64{int64(loc), r, off})
			}
		}
		for len(p) > 0 {
			x := p[0]
			p = p[1:]
			switch x & 0xC0 {
			case 0x40:
				loc += uint64(x&0x3f) * c.code
				continue
			case 0x80:
				u()
				continue
			case 0xC0:
				continue
			}
			switch x {
			case 0x01:
				if len(p) >= 4 {
					loc = uint64(o.Uint32(p))
					p = p[4:]
				}
			case 0x02:
				loc += uint64(p[0]) * c.code
				p = p[1:]
			case 0x03:
				loc += uint64(o.Uint16(p)) * c.code
				p = p[2:]
			case 0x04:
				loc += uint64(o.Uint32(p)) * c.code
				p = p[4:]
			case 0x05, 0x09:
				u()
				u()
			case 0x06, 0x07, 0x08, 0x2e:
				u()
			case 0x0a:
				stack = append(stack, st{r, off})
			case 0x0b:
				if n := len(stack); n > 0 {
					r, off = stack[n-1].r, stack[n-1].o
					stack = stack[:n-1]
					mark()
				}
			case 0x0c:
				r = int64(u())
				off = int64(u())
				mark()
			case 0x0d:
				r = int64(u())
				mark()
			case 0x0e:
				off = int64(u())
				mark()
			case 0x00, 0x2d:
			default:
				return rows, r, off
			}
		}
		return rows, r, off
	}
	for at := uint32(0); int(at)+8 <= len(b); {
		n := o.Uint32(b[at:])
		if n == 0 || int(at+4+n) > len(b) {
			break
		}
		e := b[at+4 : at+4+n]
		id := o.Uint32(e)
		if id == 0xffffffff {
			p := e[5:]
			aug := p[:strings.IndexByte(string(p), 0)]
			p = p[len(aug)+1:]
			if e[4] >= 4 {
				p = p[2:]
			}
			cf, k := uleb(p)
			p = p[k:]
			df, k := leb(p)
			p = p[k:]
			if e[4] == 1 {
				p = p[1:]
			} else {
				_, k = uleb(p)
				p = p[k:]
			}
			cies[at] = cie{cf, df, p}
		} else if c, ok := cies[id]; ok && len(e) >= 12 {
			lo := uint64(o.Uint32(e[4:]))
			rows, r, off := run(c.init, c, lo, nil, 0, 0)
			rows, _, _ = run(e[12:], c, lo, rows, r, off)
			out[lo] = rows
		}
		at += 4 + n
	}
	return out
}

func debugInfo(file string, user func(string) string) (*dbgInfo, error) {
	e, err := elf.Open(file)
	if err != nil {
		return nil, err
	}
	defer e.Close()
	d, err := e.DWARF()
	if err != nil {
		return nil, err
	}
	out := &dbgInfo{Lines: [][3]any{}, Globs: []dbgVar{}, Funcs: []dbgFunc{}}
	var cfa map[uint64][][3]int64
	if s := e.Section(".debug_frame"); s != nil {
		if b, e2 := s.Data(); e2 == nil {
			cfa = frames(b, e.ByteOrder)
		}
	}
	seen := map[dwarf.Type]*dbgType{}
	var conv func(t dwarf.Type, deep int) *dbgType
	conv = func(t dwarf.Type, deep int) *dbgType {
		if x, ok := seen[t]; ok {
			return x
		}
		var o *dbgType
		switch q := t.(type) {
		case *dwarf.TypedefType:
			return conv(q.Type, deep)
		case *dwarf.QualType:
			return conv(q.Type, deep)
		case *dwarf.IntType:
			o = &dbgType{K: "int", S: q.ByteSize}
		case *dwarf.UintType:
			o = &dbgType{K: "uint", S: q.ByteSize}
		case *dwarf.CharType, *dwarf.UcharType:
			k := "char"
			if _, u := t.(*dwarf.UcharType); u {
				k = "uint"
			}
			o = &dbgType{K: k, S: 1}
		case *dwarf.BoolType:
			o = &dbgType{K: "bool", S: q.ByteSize}
		case *dwarf.FloatType:
			o = &dbgType{K: "float", S: q.ByteSize}
		case *dwarf.EnumType:
			o = &dbgType{K: "enum", S: q.ByteSize, E: map[int64]string{}}
			for _, v := range q.Val {
				o.E[v.Val] = v.Name
			}
		case *dwarf.PtrType:
			o = &dbgType{K: "ptr", S: q.ByteSize}
			if o.S <= 0 {
				o.S = int64(map[elf.Machine]int{elf.EM_AVR: 2}[e.Machine])
				if o.S == 0 {
					o.S = 4
				}
			}
			seen[t] = o
			if deep < 3 && q.Type != nil {
				o.O = conv(q.Type, deep+1)
			}
			return o
		case *dwarf.ArrayType:
			o = &dbgType{K: "arr", N: q.Count, O: conv(q.Type, deep+1)}
			o.S = q.Size()
		case *dwarf.StructType:
			o = &dbgType{K: "struct", S: q.ByteSize, T: q.StructName}
			seen[t] = o
			if deep < 4 {
				for i, f := range q.Field {
					if i > 23 || f.Name == "" || strings.HasPrefix(f.Name, "_vptr") {
						continue
					}
					o.F = append(o.F, dbgField{f.Name, f.ByteOffset, conv(f.Type, deep+1)})
				}
			}
			return o
		default:
			o = &dbgType{K: "?", S: t.Size()}
		}
		seen[t] = o
		return o
	}
	r := d.Reader()
	abs := func(en *dwarf.Entry) *dwarf.Entry { // urmează trimiterile la definiția originală
		for i := 0; i < 4 && en != nil; i++ {
			if en.Val(dwarf.AttrName) != nil && (en.Val(dwarf.AttrType) != nil || en.Tag == dwarf.TagSubprogram) {
				return en
			}
			o, ok := en.Val(dwarf.AttrAbstractOrigin).(dwarf.Offset)
			if !ok {
				if o, ok = en.Val(dwarf.AttrSpecification).(dwarf.Offset); !ok {
					return en
				}
			}
			q := d.Reader()
			q.Seek(o)
			en, _ = q.Next()
		}
		return en
	}
	variable := func(en *dwarf.Entry) (dbgVar, bool) {
		b, ok := en.Val(dwarf.AttrLocation).([]byte)
		q := abs(en)
		if !ok || q == nil || len(b) == 0 {
			return dbgVar{}, false
		}
		n, _ := q.Val(dwarf.AttrName).(string)
		to, _ := q.Val(dwarf.AttrType).(dwarf.Offset)
		t, err := d.Type(to)
		if n == "" || err != nil {
			return dbgVar{}, false
		}
		v := dbgVar{N: n, T: conv(t, 0), R: -1}
		switch {
		case b[0] == 0x03 && len(b) >= 5:
			v.A = int64(e.ByteOrder.Uint32(b[1:]))
		case b[0] == 0x91:
			v.A, _ = leb(b[1:])
			v.L = true
		case b[0] >= 0x50 && b[0] <= 0x6f:
			v.R = int(b[0] - 0x50)
			v.L = true
		case b[0] >= 0x70 && b[0] <= 0x8f:
			v.A, _ = leb(b[1:])
			v.R = int(b[0]-0x70) | 256
			v.L = true
		default:
			return dbgVar{}, false
		}
		return v, true
	}
	for {
		cu, err := r.Next()
		if err != nil || cu == nil {
			break
		}
		if cu.Tag != dwarf.TagCompileUnit {
			r.SkipChildren()
			continue
		}
		lr, _ := d.LineReader(cu)
		mine := false
		files := map[int64]bool{}
		if lr != nil {
			var le dwarf.LineEntry
			lf := lr.Files()
			for i, f := range lf {
				if f != nil && user(path.Base(strings.ReplaceAll(f.Name, "\\", "/"))) != "-" && !strings.Contains(f.Name, "nucleu") {
					files[int64(i)] = true
				}
			}
			for lr.Next(&le) == nil {
				if le.EndSequence || !le.IsStmt || le.File == nil || strings.Contains(le.File.Name, "nucleu") {
					continue
				}
				n := user(path.Base(strings.ReplaceAll(le.File.Name, "\\", "/")))
				if n == "-" || le.Line == 0 {
					continue
				}
				mine = true
				out.Lines = append(out.Lines, [3]any{le.Address, n, le.Line})
			}
		}
		if !mine {
			r.SkipChildren()
			continue
		}
		depth := 1
		var fn *dbgFunc
		fdepth := 0
		type scope struct {
			d      int
			lo, hi uint64
		}
		var sc []scope
		for depth > 0 {
			en, err := r.Next()
			if err != nil || en == nil {
				break
			}
			if en.Tag == 0 {
				depth--
				for len(sc) > 0 && sc[len(sc)-1].d >= depth {
					sc = sc[:len(sc)-1]
				}
				if fn != nil && depth <= fdepth {
					out.Funcs = append(out.Funcs, *fn)
					fn = nil
				}
				continue
			}
			rng := func() (uint64, uint64, bool) {
				lo, ok := en.Val(dwarf.AttrLowpc).(uint64)
				if !ok {
					if rs, _ := d.Ranges(en); len(rs) > 0 {
						lo, hi := rs[0][0], rs[0][1]
						for _, q := range rs {
							lo, hi = min(lo, q[0]), max(hi, q[1])
						}
						return lo, hi, true
					}
					return 0, 0, false
				}
				switch h := en.Val(dwarf.AttrHighpc).(type) {
				case uint64:
					return lo, h, true
				case int64:
					return lo, lo + uint64(h), true
				}
				return 0, 0, false
			}
			switch en.Tag {
			case dwarf.TagSubprogram:
				lo, hi, ok := rng()
				f, _ := abs(en).Val(dwarf.AttrDeclFile).(int64)
				if !ok || (len(files) > 0 && !files[f]) || lo == 0 && e.Machine != elf.EM_AVR {
					if en.Children {
						r.SkipChildren()
					}
					continue
				}
				n, _ := abs(en).Val(dwarf.AttrName).(string)
				fn = &dbgFunc{N: n, Lo: lo, Hi: hi, CFA: cfa[lo], Fb: -1}
				if b, ok := en.Val(dwarf.AttrFrameBase).([]byte); ok && len(b) == 1 && b[0] >= 0x50 && b[0] < 0x70 {
					fn.Fb = int(b[0] - 0x50)
				}
				fdepth = depth
				if !en.Children {
					out.Funcs = append(out.Funcs, *fn)
					fn = nil
				}
			case dwarf.TagLexDwarfBlock:
				if lo, hi, ok := rng(); ok && en.Children {
					sc = append(sc, scope{depth, lo, hi})
				}
			case dwarf.TagInlinedSubroutine:
				if en.Children {
					r.SkipChildren()
				}
				continue
			case dwarf.TagVariable, dwarf.TagFormalParameter:
				if v, ok := variable(en); ok {
					if f, has := abs(en).Val(dwarf.AttrDeclFile).(int64); has && len(files) > 0 && !files[f] {
						break
					}
					if n := len(sc); n > 0 {
						v.Lo, v.Hi = sc[n-1].lo, sc[n-1].hi
					}
					if fn != nil {
						fn.Vars = append(fn.Vars, v)
					} else {
						out.Globs = append(out.Globs, v)
					}
				}
			}
			if en.Children {
				depth++
			}
		}
	}
	sort.SliceStable(out.Lines, func(a, b int) bool { return out.Lines[a][0].(uint64) < out.Lines[b][0].(uint64) })
	return out, nil
}
