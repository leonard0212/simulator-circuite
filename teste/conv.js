global.Parts=require('../web/parts.js');global.Circuit=require('../web/circuit.js');
for(const [t,d] of Object.entries(Parts.D)){const e=Circuit.exampleOf(t);if(!e||e.demo)continue;const q=Circuit.toEsp(e);Circuit.use('esp32');const bad=q.st.wires.flatMap(w=>[w.a,w.b]).filter(x=>{try{return !Circuit.find(q.st,x)}catch(e){return 1}});Circuit.use('uno');const a=e.code.split('\n'),b=q.code.split('\n');
console.log(t,bad.length?'LIPSA '+bad:'',a.map((l,i)=>l!==b[i]&&!/Serial.begin/.test(l)?b[i].trim().slice(0,110):'').filter(Boolean).join(' ⏎ '))}
