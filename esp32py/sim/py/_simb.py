# Puntea către circuit: obiectele bibliotecilor din simulator, chemate din Python
import _sim

_n = 0


def _arg(a):
    if a is True or a is False:
        return "b1" if a else "b0"
    if isinstance(a, int):
        return "i%d" % a
    if isinstance(a, float):
        return "f%r" % a
    if isinstance(a, str):
        return "s" + a.replace("\\", "\\\\").replace("\n", "\\n").replace("\t", "\\t").replace("\r", "\\r").replace("\0", "\\0")
    return "p" + bytes(a).hex() if len(a) else "p"


def _body(l):
    return "".join(["\t" + _arg(a) for a in l])


def ask(obj, m, *a):
    return _sim.ask("\t%d\t%s%s" % (obj, m, _body(a)))


def num(obj, m, *a):
    r = ask(obj, m, *a)
    try:
        return int(r)
    except ValueError:
        try:
            return float(r)
        except ValueError:
            return 0


def call(obj, m, *a):
    _sim.send("C\t%d\t%s%s" % (obj, m, _body(a)))


def new(cls, *a):
    global _n
    _n += 1
    _sim.send("N\t%d\t%s%s" % (_n, cls, _body(a)))
    return _n


# ---- depanare ----
def dbg(n):
    return _sim.brk(n) and _sim.ask("\t0\tdbg\ti%d\ti%d" % (n, _sim.sp())) == b"1"


def dbgv(*a):
    for n, f in a:
        try:
            v = repr(f())
        except Exception:
            continue
        call(0, "dbgv", n, v[:160])
    ask(0, "dbgw")
