global.Parts=require('../web/parts.js');global.Circuit=require('../web/circuit.js');global.I2CDev=require('../web/i2c.js');global.Libs=require('../web/libs.js');global.Sim=require('../web/sim.js');const P=global.PicoSim=require('../web/pico.js');
function run(code,st,sec,cb,files){Circuit.use('pico');st.parts.forEach(Parts.init);let o=[],err=null;const s=new P(st,code,files,b=>o.push(b),e=>err=e);const t0=Date.now();const pk={};while(!s.ready&&Date.now()-t0<8000)s.run(.02,50);s.boot=Date.now()-t0;while(s.time<sec&&Date.now()-t0<sec*6000+8000){s.run(.02,50);for(const p of st.parts){const m=Parts.D[p.type].mot;if(m)m(p,s,.02,0)}for(const k in s.avg)pk[k]=Math.max(pk[k]||0,Math.abs(s.avg[k]));cb&&cb(s,()=>Buffer.from(o).toString(),st);}
return{s,out:Buffer.from(o).toString(),err,pk,ms:Date.now()-t0}}
module.exports={run};
if(require.main===module){const E=t=>{Circuit.use('uno');if(t==='led')t='blink';const e=/blink|btn|pot/.test(t)?{demo:t}:Circuit.exampleOf(t),q=e.demo?{st:Circuit.example(e.demo),code:''}:e;return Circuit.convert(q,'uno','pico').st},show=(n,r)=>console.log('==',n,'pornire',r.s.boot,'ms total',r.ms,'t',r.s.time.toFixed(2),'faza',r.s.phase,Object.entries(r.pk).filter(x=>x[1]>1e-4).map(([k,v])=>k+':'+(v*1e3).toFixed(1)).slice(0,5).join(' '),'\n  ',JSON.stringify(r.out.slice(-260)),r.err?JSON.stringify(r.err).slice(0,300):'',[...r.s.notes.keys()].join(';'));
const H='from machine import Pin, ADC, PWM, I2C, SoftI2C\nimport time\n';
const T={
blink:['led',H+'led=Pin(15,Pin.OUT)\nfor i in range(4):\n  led.toggle()\n  print(led.value(), time.ticks_ms()//100)\n  time.sleep(0.5)\n',2.5],
pwm:['led',H+'p=PWM(Pin(15),freq=1000)\np.duty_u16(32768)\ntime.sleep(1)\np.duty_u16(0)\n',2],
pot:['pot',H+'a=ADC(26)\nwhile True:\n  print(a.read_u16()*3.3/65535)\n  time.sleep(0.5)\n',1.2],
servo:['servo',H+'s=PWM(Pin(11),freq=50)\ns.duty_ns(1500000)\ntime.sleep(1)\n',1],
sonar:['sonar',H+'from machine import time_pulse_us\nt=Pin(9,Pin.OUT)\ne=Pin(8,Pin.IN)\nfor i in range(3):\n  t.off(); time.sleep_us(2); t.on(); time.sleep_us(10); t.off()\n  print(time_pulse_us(e,1,30000)/58)\n  time.sleep(0.1)\n',1],
dht:['dht22',H+'import dht\nd=dht.DHT22(Pin(2))\ntime.sleep(1)\nd.measure()\nprint(d.temperature(), d.humidity())\n',2],
ds:['ds18b20',H+'import onewire, ds18x20\nd=ds18x20.DS18X20(onewire.OneWire(Pin(6)))\nr=d.scan()\nprint(r)\nd.convert_temp()\ntime.sleep_ms(750)\nfor x in r: print(d.read_temp(x))\n',1.5],
neo:['neo8',H+'import neopixel\nn=neopixel.NeoPixel(Pin(8),8)\nn[0]=(255,0,0)\nn[7]=(1,2,3)\nn.write()\ntime.sleep(0.1)\n',.5,s=>s.d[1]&&(s.PX=JSON.stringify(s.d[1].px))],
i2c:['mpu',H+'i=I2C(0,sda=Pin(4),scl=Pin(5),freq=400000)\nprint([hex(x) for x in i.scan()])\nprint(i.readfrom_mem(0x68,0x75,1), i.readfrom_mem(0x68,0x3B,6))\n',1],
soft:['mpu',H+'i=SoftI2C(sda=Pin(4),scl=Pin(5))\nprint([hex(x) for x in i.scan()])\nprint(i.readfrom_mem(0x68,0x75,1), i.readfrom_mem(0x68,0x3B,6))\n',1.5],
irq:['btn',H+'n=0\ndef f(p):\n  global n\n  n+=1\nPin(2,Pin.IN,Pin.PULL_UP).irq(f,Pin.IRQ_FALLING)\nwhile True:\n  time.sleep(0.3)\n  print(n)\n',1.5,(s,o,st)=>{const b=st.parts.find(p=>p.type==='btn'),w=(s.time*2|0)%2===1;if(b.on!==w){b.on=w;s.rewire()}}],
err:['led',H+'\ndef f():\n  print(x)\nf()\n',.5],err2:['led','a = 1\nif a == 1\n  print(2)\n',.5],err3:['led','import senzor\nprint(senzor.dublu(4))\nsenzor.rau()\n',.5,null,{'senzor.py':'# ă\ndef dublu(x):\n  return 2*x\n\ndef rau():\n  return 1/0\n'}],
pio:['led',H+'import rp2\n@rp2.asm_pio(set_init=rp2.PIO.OUT_LOW)\ndef b():\n  wrap_target()\n  set(pins,1) [31]\n  nop() [31]\n  set(pins,0) [31]\n  nop() [31]\n  wrap()\ns=rp2.StateMachine(0,b,freq=2000,set_base=Pin(15))\ns.active(1)\ntime.sleep(1)\nprint("gata")\n',1.2],
repl:['led','print("salut")\n',1.5,s=>{if(s.phase==='repl'&&!s.zz){s.zz=1;s.send('2+3\r\n')}}]};
const only=process.argv[2]&&process.argv[2].split(',');for(const[k,[p,c,t,cb,f]]of Object.entries(T)){if(only&&!only.includes(k))continue;try{const r=run(c,E(p),t,cb,f);show(k,r);if(r.s.PX)console.log('  ',r.s.PX);if(k==='servo')console.log('  ',r.s.servo)}catch(e){console.log(k,e.stack.slice(0,500))}}}
if(require.main===module)process.exit()
