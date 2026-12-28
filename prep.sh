# pregătește ce se include în program: interfața, nucleul Arduino precompilat, puntea
set -e; cd /home/claude/esp32app; W=/home/claude/esp/w; cd $W; . ./env.sh; cd - >/dev/null; A=/home/claude/esp32app
node gen.js; 
for v in w:esp32 w3:esp32s3; do (. /home/claude/esp/${v%%:*}/env.sh; N=${v##*:}; ${G}g++ -c @$S/flags/cpp_flags -w -Os $CP $D -I$A/fw fw/sim_bridge.cpp -o data/$N/punte.o; $T/xtensa-esp-elf/bin/xtensa-esp-elf-strip -g data/$N/punte.o); done
rm -rf web; cp -r /home/claude/proto/src web; cp licente.txt web/
