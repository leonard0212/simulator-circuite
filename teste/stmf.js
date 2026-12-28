// încărcarea pe STM32 verificată cu un bootloader simulat după AN3155
global.window=global;global.Dock={add(){}};Object.defineProperty(global,'navigator',{value:{serial:{requestPort:async()=>port}},configurable:true});global.Circuit={board:'bluepill'};const fl=new Uint8Array(65536).fill(0);let jumped=0,ctl,st='sync',b=[],c,ad,par;
const out=l=>ctl.enqueue(Uint8Array.from(l)),xr=l=>l.reduce((a,x)=>a^x,0);
function inb(v){if(st==='sync'){if(v===0x7F){st='cmd';out([0x79])}return}b.push(v);if(st==='cmd'&&b.length===2){if((b[0]^b[1])!==255){b=[];return out([0x1F])}c=b[0];b=[];if(c===2)return out([0x79,1,4,0x10,0x79]);out([0x79]);st={0x43:'er',0x31:'ad',0x11:'ad',0x21:'ad'}[c]||'cmd';return}
if(st==='er'&&b.length===b[0]+3){if(xr(b))throw'sumă ștergere';for(const p of b.slice(1,-1))fl.fill(255,p*1024,p*1024+1024);b=[];st='cmd';return out([0x79])}
if(st==='ad'&&b.length===5){if(xr(b))throw'sumă adresă';ad=(b[0]<<24|b[1]<<16|b[2]<<8|b[3])-0x08000000;b=[];out([0x79]);if(c===0x21){jumped=1;st='cmd'}else st=c===0x31?'wr':'rd';return}
if(st==='wr'&&b.length===b[0]+3){if(xr(b))throw'sumă date';b.slice(1,-1).forEach((x,i)=>{fl[ad+i]&=x});b=[];st='cmd';return out([0x79])}
if(st==='rd'&&b.length===2){const n=b[0]+1;b=[];st='cmd';out([0x79,...fl.slice(ad,ad+n)])}}
const port={async open(o){par=o.parity;this.readable=new ReadableStream({start(k){ctl=k}});this.writable=new WritableStream({write(u){u.forEach(inb)}})},async close(){}};
const vm=require('vm');vm.runInThisContext(require('fs').readFileSync('../web/real.js','utf8'));const img=new Uint8Array(11235).map((_,i)=>i*7+(i>>8)&255);
Real.stm(img,t=>0).then(()=>console.log('scris și verificat',img.every((x,i)=>x===fl[i]),'pornit',jumped,par)).catch(e=>console.log(e))
