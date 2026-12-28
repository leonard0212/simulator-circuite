// depanatorul pentru Python pe Pico
const {PicoLib}=require('../web/pico-vendor.js');global.Libs=require('../web/libs.js');global.Parts=require('../web/parts.js');global.Circuit=require('../web/circuit.js');global.Compiler=require('../web/compiler.js');global.I2CDev=require('../web/i2c.js');global.Bus=require('../web/bus.js');global.Sim=require('../web/sim.js');global.PyDbg=require('../web/pydbg.js');const S=require('../web/pico.js');
const code=`"""Program de probă"""
from machine import Pin
import time
from ajutor import (mare,
    Cos)

led = Pin(15, Pin.OUT)
total = 0
lista = [1, 2,
         3]
c = Cos()

def suma(a, b=2):
    global total
    r = a + b
    if r > 3:
        total += r
    else:
        total -= 1
    return r

for i in range(4):
    x = suma(i)
    c.pune(x)
    led.toggle()
    time.sleep(0.01)
print("gata", total, c.l, mare(3, 4))
nu_exista(1)
`,files={'ajutor.py':`def mare(a, b):
    return a if a > b else b


class Cos:
    """un coș"""
    def __init__(self):
        self.l = []

    def pune(self, x):
        n = len(self.l)
        self.l.append(x)
`};
Circuit.use('pico');const st={next:1,parts:[],wires:[],board:'pico'};let o='',err=null;const s=new S(st,code,files,b=>o+=String.fromCharCode(b),e=>{err=e},true);s.bpf.add(':14');s.bpf.add('ajutor.py:11');
const show=m=>{const t=Date.now();while(!s.paused&&!err&&Date.now()-t<20000)s.run(.02,1e9);console.log((m||'').padEnd(5),s.paused?s.paused.file+':'+s.paused.line+' '+s.paused.fn+'  '+s.vars().map(v=>(v.global?'*':'')+v.id+'='+v.v).join(' '):err?'EROARE '+err.line+' '+err.msg:'—')};show();
for(const m of['next','next','next','next','next','step','next','out','next','run']){s.go(m);show(m)}s.bpf.clear();s.go('run');show('run');console.log(o,s.lines().size);process.exit()
