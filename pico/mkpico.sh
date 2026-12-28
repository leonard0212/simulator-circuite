cd /home/claude/proto; node -e "
const fs=require('fs');const b=fs.readFileSync('/home/claude/ext/pico/fw.bin');const r=Buffer.from(new Uint32Array([...fs.readFileSync('/home/claude/ext/pico/rp/demo/bootrom.ts','utf8').matchAll(/0x[0-9a-f]{8}/g)].map(m=>+m[0])).buffer);
fs.writeFileSync('/tmp/pfw.js','\nvar PicoFW={rom:\"'+r.toString('base64')+'\",flash:\"'+b.toString('base64')+'\"};if(typeof module!==\"undefined\")module.exports={PicoLib,PicoFW};\n')"
(echo '/* rp2040js (MIT, Uri Shaked), MicroPython 1.24.1 (MIT), pico-bootrom (BSD-3). Vezi licente.txt */'; cat /tmp/pl.js /tmp/pfw.js) > src/pico-vendor.js
