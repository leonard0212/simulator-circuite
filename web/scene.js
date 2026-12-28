// Proiecte ghidate: circuitul de pe masă pune în mișcare o machetă 3D, iar macheta schimbă ce citesc senzorii.
// Fiecare proiect are circuitul, programul, macheta, comenzile ei și obiective urmărite în timp ce programul rulează.
var Scene = (() => {
  const W = '#f3f1ea', DK = '#2a2831', RED = '#d6402f', BLU = '#2763d8', GRN = '#2f9e4c', WOOD = '#c79a63', MET = '#c3c8cf', clamp = (v, a, b) => Math.max(a, Math.min(b, v)), rad = d => d * Math.PI / 180, M = (st, w) => Circuit.mk(st, w);
  const POW = [['uno.5V', 'bb.B+17'], ['uno.GND1', 'bb.B-19']];
  const D = [
    { id: 'frigider', t: 'Ușa frigiderului', d: 15, s: 'Un contact magnetic simte ușa. Dacă rămâne deschisă mai mult de 3 secunde, sună alarma.',
      th: 'Senzorul reed este un contact care se închide lângă un magnet. Magnetul stă pe ușă, contactul pe ramă: ușa închisă leagă pinul 2 la GND, deci pinul citește LOW. Programul ține minte cu millis() de când e deschisă ușa, în loc să aștepte cu delay().',
      st: () => M([{ type: 'reed', x: 11, y: 8, c: { on: 1 } }, { type: 'buz', x: 20, y: 8 }], [['uno.D2', 'bb.j10'], ['bb.j12', 'bb.T-13'], ['uno.D8', 'bb.j19'], ['bb.j22', 'bb.T-22'], ['uno.GND1', 'bb.T-17']]),
      code: `// Alarmă pentru ușa frigiderului
const int CONTACT = 2;
const int BUZER = 8;
const unsigned long RABDARE = 3000;   // milisecunde

unsigned long deschisaLa = 0;

void setup() {
  pinMode(CONTACT, INPUT_PULLUP);
  Serial.begin(9600);
}

void loop() {
  bool inchisa = digitalRead(CONTACT) == LOW;
  if (inchisa) {
    deschisaLa = millis();
    noTone(BUZER);
  } else if (millis() - deschisaLa > RABDARE) {
    tone(BUZER, 1800, 120);
    Serial.println("Inchide usa!");
    delay(250);
  }
}
`,
      ui: [{ k: 'u', l: 'Ușa', min: 0, max: 100, d: 0, u: '%' }], goal: [['Deschide ușa.', w => w.v.u > 20], ['Lasă ușa deschisă până pornește alarma.', w => w.v.u > 5 && w.beep], ['Închide ușa și verifică dacă alarma se oprește.', w => w.ok[1] && w.v.u < 5 && w.quiet > .6]], more: ['Schimbă răbdarea la 5 secunde.', 'Fă sunetul să crească în frecvență cu cât ușa stă mai mult deschisă.', 'Numără câte deschideri au fost și scrie numărul în monitorul serial.'],
      build(k, w) {
        k.box(0, 0, 0, 13, 10, 23, W); k.box(0, 4.95, 1, 11.4, .4, 21, '#dfe8ee'); const l = w.lamp = k.box(0, 5.1, 20.6, 5, .5, .6, '#fff7dc', null, { emissive: '#ffe9a8' }); void l; for (const z of [6, 11, 16]) k.box(0, 5.4, z, 11, .6, .25, '#b9cfdb');
        k.cyl(-3, 5.8, 6.2, .9, 3, GRN); k.cyl(-.6, 5.8, 6.2, .9, 3, '#f0b429'); k.box(3, 5.7, 6.2, 3, .9, 2, '#e8d7b0'); k.ball(-3, 5.8, 12, .9, RED); k.ball(-1, 5.8, 12, .9, RED); k.box(2.6, 5.7, 11.2, 3.4, .8, 1.6, '#7fb2d9'); k.box(0, 5.7, 1.2, 9, .9, 2.8, '#cfe0ea');
        w.door = k.grp(-6.5, 6.5, 0); k.box(6.5, .6, .4, 13, 1.2, 22.4, '#f8f7f3', w.door); k.box(11.8, 1.6, 9, .5, .8, 7, MET, w.door); k.box(12, .1, 21.4, 1.2, .4, .7, '#4a4f5a', w.door); k.box(5.8, 5.2, 22.4, 1.2, .7, .5, GRN);
      },
      tick(w, dt) { w.set('reed', 'on', w.v.u < 5 ? 1 : 0); w.door.rotation.y = -rad(w.v.u * 1.15); w.lamp.material.emissiveIntensity = w.v.u > 3 ? 2.2 : 0; const b = Object.keys(w.s ? w.s.tones : {}).length; if (b) { w.beep = true; w.quiet = 0; } else w.quiet = (w.quiet || 0) + dt; } },

    { id: 'parcare', t: 'Asistent de parcare', d: 20, s: 'Senzorul ultrasonic măsoară cât mai e până la perete, iar semaforul îi spune șoferului când să oprească.',
      th: 'Senzorul trimite un impuls ultrasonic și ține pinul ECHO pe HIGH până se întoarce ecoul. Sunetul face 1 cm în 29,1 µs, dus și întors 58,2 µs: distanța în centimetri este durata împărțită la 58.',
      st: () => M([{ type: 'sonar', x: 1, y: 47, c: { cm: 180 } }, { type: 'traffic', x: 23, y: 47 }], [...POW, ['bb.B+3', 'm1.VCC'], ['uno.D7', 'm1.TRIG'], ['uno.D6', 'm1.ECHO'], ['bb.B-17', 'm1.GND'], ['uno.D13', 'm2.R'], ['uno.D12', 'm2.Y'], ['uno.D11', 'm2.G'], ['bb.B-27', 'm2.GND']]),
      code: `// Asistent de parcare: verde = loc, galben = încet, roșu = oprește
const int TRIG = 7, ECHO = 6;
const int ROSU = 13, GALBEN = 12, VERDE = 11;

float distanta() {
  digitalWrite(TRIG, LOW);
  delayMicroseconds(2);
  digitalWrite(TRIG, HIGH);
  delayMicroseconds(10);
  digitalWrite(TRIG, LOW);
  return pulseIn(ECHO, HIGH, 30000) / 58.0;
}

void setup() {
  pinMode(TRIG, OUTPUT);
  pinMode(ECHO, INPUT);
  pinMode(ROSU, OUTPUT);
  pinMode(GALBEN, OUTPUT);
  pinMode(VERDE, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  float cm = distanta();
  digitalWrite(ROSU, cm < 30);
  digitalWrite(GALBEN, cm >= 30 && cm < 90);
  digitalWrite(VERDE, cm >= 90);
  Serial.println(cm);
  delay(100);
}
`,
      ui: [{ k: 'cm', l: 'Mașina, față de perete', min: 5, max: 200, d: 180, u: 'cm' }], goal: [['Pornește cu lumina verde.', w => w.lit('traffic', 'g') > .2], ['Apropie mașina până se aprinde galbenul.', w => w.v.cm < 90 && w.lit('traffic', 'y') > .2], ['Oprește mașina la lumina roșie, fără să atingi peretele.', w => w.v.cm < 30 && w.v.cm > 9 && w.lit('traffic', 'r') > .2]], more: ['Fă galbenul să clipească tot mai repede pe măsură ce mașina se apropie.', 'Adaugă un buzer care sună ca senzorii de parcare.', 'Arată distanța pe un ecran OLED.'],
      build(k, w) {
        k.box(0, 0, 0, 34, 15, .2, '#565c66'); for (const y of [-6.4, 6.4]) k.box(0, y, .2, 33, .35, .04, '#f5f5f0'); k.box(-16.2, 0, 0, 1.6, 17, 9, '#c9b8a4'); k.box(-15.2, 0, 4, .5, 3.6, 1.6, '#1565a8'); for (const y of [-1, 1]) k.cylx(-14.9, y, 4.8, .65, .8, MET);
        w.car = k.car(BLU); w.l = [['r', '#ff3b2f'], ['y', '#ffc21a'], ['g', '#36e062']].map(([q, c], i) => [q, (k.box(-15.3, 6, 7.2 - i * 2.1, .7, 2, 2, DK), k.cylx(-14.8, 6, 8.2 - i * 2.1, .7, .3, '#3a3a3a', null, { emissive: c }))]);
      },
      tick(w, dt) { w.x = w.x === undefined ? w.v.cm : w.x + (w.v.cm - w.x) * Math.min(1, dt * 6); w.set('sonar', 'cm', Math.round(w.x)); w.car.position.x = -14.4 + w.x * .115 + 4.4; for (const q of w.car.wheels) q.rotation.z = -w.x * .1; for (const [q, m] of w.l) m.material.emissiveIntensity = w.lit('traffic', q) * 3; } },

    { id: 'bariera', t: 'Barieră automată', d: 20, s: 'Senzorul de obstacol vede mașina, servomotorul ridică bariera și o coboară după ce mașina a trecut.',
      th: 'Senzorul infraroșu trimite lumină și o măsoară pe cea întoarsă; când vede ceva aproape, ieșirea lui trece în LOW. Bariera are două stări, închisă și deschisă, iar programul coboară brațul numai după ce senzorul a fost liber un timp.',
      st: () => M([{ type: 'irobs', x: 3, y: 47, c: { d: 40 } }, { type: 'servo', x: 15, y: 47 }], [...POW, ['bb.B+4', 'm1.VCC'], ['bb.B-5', 'm1.GND'], ['uno.D4', 'm1.OUT'], ['bb.B-15', 'm2.GND'], ['bb.B+16', 'm2.V+'], ['uno.D9', 'm2.SIG']]),
      code: `#include <Servo.h>

const int SENZOR = 4;
const int JOS = 0, SUS = 90;

Servo bariera;
unsigned long vazutaLa = 0;
bool deschisa = false;

void setup() {
  pinMode(SENZOR, INPUT);
  bariera.attach(9);
  bariera.write(JOS);
  Serial.begin(9600);
}

void loop() {
  if (digitalRead(SENZOR) == LOW) {      // LOW = obstacol
    vazutaLa = millis();
    if (!deschisa) {
      deschisa = true;
      bariera.write(SUS);
      Serial.println("Deschid bariera");
    }
  }
  if (deschisa && millis() - vazutaLa > 2500) {
    deschisa = false;
    bariera.write(JOS);
    Serial.println("Inchid bariera");
  }
}
`,
      ui: [{ b: 'go', l: 'Vine o mașină' }], goal: [['Cheamă o mașină și așteaptă să se ridice bariera.', w => w.pos !== undefined && w.up > 60], ['Mașina trece pe sub barieră.', w => (w.pass || 0) > 0], ['Bariera coboară după ce drumul e liber.', w => (w.pass || 0) > 0 && w.pos === undefined && w.up < 12]], more: ['Pune un semafor: roșu cât bariera e jos, verde cât e sus.', 'Numără mașinile și arată locurile libere pe un ecran.', 'Coboară brațul treptat, nu dintr-odată.'],
      build(k, w) { k.box(0, 0, 0, 36, 11, .2, '#565c66'); for (let i = -4; i <= 4; i++) k.box(i * 4, 0, .2, 2, .3, .04, '#f5f5f0'); k.box(3, -7, 0, 3, 3, 7, '#e9edf3'); w.arm = k.grp(3, -5.3, 6); for (let i = 0; i < 8; i++) k.box(0, .7 + i * 1.6, -.35, .6, 1.6, .7, i % 2 ? RED : W, w.arm); k.box(3, 7.2, 0, .7, .7, 5.6, MET); k.box(7.6, 6.6, 0, 1.4, 1.4, 3, DK); w.eye = k.cyly(7.6, 5.7, 2, .35, .4, '#401010', null, { emissive: '#ff3030' }); w.car = k.car('#e0a81f'); w.car.visible = false; },
      act(w) { if (w.pos === undefined) { w.pos = 24; w.done = false; } },
      tick(w, dt) {
        w.up = w.ang('servo', 0); w.arm.rotation.x = -rad(clamp(w.up, 0, 90)); w.car.visible = w.pos !== undefined;
        if (w.pos !== undefined && w.s) { const stop = w.pos > 8 && w.pos - dt * 9 <= 8 && w.up < 70; if (!stop) w.pos -= dt * 9; if (w.pos < 3 && !w.done) { w.done = true; w.pass = (w.pass || 0) + 1; } if (w.pos < -24) w.pos = undefined; else { w.car.position.x = w.pos; for (const q of w.car.wheels) q.rotation.z = -w.pos; } }
        const near = w.pos !== undefined && w.pos - 4.6 < 8 && w.pos + 4.6 > 1; w.set('irobs', 'd', near ? 6 : 40); w.eye.material.emissiveIntensity = near ? 3 : .2;
      } },

    { id: 'radar', t: 'Radar cu ultrasunete', d: 30, s: 'Servomotorul rotește senzorul de distanță, iar ecranul din spate desenează ce a găsit.',
      th: 'Senzorul aude ecoul numai din fața lui, într-un con de aproximativ 15 grade. Rotit pas cu pas de un servomotor, dă câte o distanță pentru fiecare unghi: adică poziția obstacolului în coordonate polare.',
      st: () => M([{ type: 'servo', x: 1, y: 47 }, { type: 'sonar', x: 15, y: 47, c: { cm: 200 } }], [...POW, ['bb.B-3', 'm1.GND'], ['bb.B+4', 'm1.V+'], ['uno.D9', 'm1.SIG'], ['bb.B+20', 'm2.VCC'], ['uno.D7', 'm2.TRIG'], ['uno.D6', 'm2.ECHO'], ['bb.B-29', 'm2.GND']]),
      code: `#include <Servo.h>

const int TRIG = 7, ECHO = 6;
Servo cap;

float distanta() {
  digitalWrite(TRIG, HIGH);
  delayMicroseconds(10);
  digitalWrite(TRIG, LOW);
  return pulseIn(ECHO, HIGH, 15000) / 58.0;   // cel mult 2,5 m
}

void masoara(int unghi) {
  cap.write(unghi);
  delay(40);
  float cm = distanta();
  if (cm > 0 && cm < 120) {
    Serial.print(unghi);
    Serial.print(" grade, ");
    Serial.print(cm, 0);
    Serial.println(" cm");
  }
}

void setup() {
  pinMode(TRIG, OUTPUT);
  pinMode(ECHO, INPUT);
  cap.attach(9);
  Serial.begin(9600);
}

void loop() {
  for (int u = 10; u <= 170; u += 4) masoara(u);
  for (int u = 170; u >= 10; u -= 4) masoara(u);
}
`,
      ui: [{ k: 'a', l: 'Direcția cutiei', min: 15, max: 165, d: 60, u: '°' }, { k: 'r', l: 'Distanța', min: 25, max: 110, d: 70, u: 'cm' }], goal: [['Radarul mătură toată zona, de la stânga la dreapta.', w => w.lo < 25 && w.hi > 155], ['Radarul găsește cutia.', w => w.hit > 2], ['Mută cutia cu cel puțin 50 de grade și găsește-o din nou.', w => w.first !== undefined && Math.abs(w.v.a - w.first) >= 50 && w.hit2 > 2]], more: ['Calculează poziția în coordonate carteziene: x = r · cos(u), y = r · sin(u).', 'Aprinde un LED când ceva e mai aproape de 40 cm.', 'Oprește măturarea și urmărește obstacolul.'],
      build(k, w) {
        k.disc(0, 7, 0, 16, '#23422f', 180); for (const r of [5, 10, 15]) k.arc(0, 7, .25, r, '#4f9d6b'); k.cyl(0, 7, 0, 1.7, 2.4, BLU); w.head = k.grp(0, 7, 2.6); k.box(0, 0, 0, 4.4, .6, 2, '#1565a8', w.head); for (const x of [-1.1, 1.1]) k.cyly(x, -.7, 1, .8, .9, MET, w.head); w.beam = k.sector(w.head, 15, 14, '#59ff9a'); w.beam.position.y = -2.2;
        w.obj = k.box(0, 0, 0, 2.6, 2.6, 3.6, WOOD); k.box(0, -11.6, 0, 24, 1, 13, DK); w.scr = k.screen(0, -11, .8, 22.6, 11.4, 452, 228); w.dots = [];
      },
      tick(w, dt) {
        const a = w.ang('servo', 90), dA = w.v.a - a, see = Math.abs(dA) < 9; w.set('sonar', 'cm', see ? w.v.r : 240); w.head.rotation.y = rad(a - 90); const r = w.v.r * .13; w.obj.position.set(Math.cos(rad(w.v.a)) * r, 1.8, 7 - Math.sin(rad(w.v.a)) * r); if (!w.s) return;
        w.lo = Math.min(w.lo ?? 90, a); w.hi = Math.max(w.hi ?? 90, a); w.T = (w.T || 0) + dt; if (Math.abs(a - (w.la ?? -99)) > 2.5) { w.la = a; w.dots.push([a, see ? w.v.r : 0, w.T]); if (see) { if (w.first === undefined) w.first = w.v.a; w.hit = (w.hit || 0) + 1; if (Math.abs(w.v.a - w.first) >= 50) w.hit2 = (w.hit2 || 0) + 1; } } w.dots = w.dots.filter(d => w.T - d[2] < 5);
        const c = w.scr.c, X = 226, Y = 218, R = 1.8; c.fillStyle = '#06140c'; c.fillRect(0, 0, 452, 228); c.strokeStyle = '#1f6b41'; c.lineWidth = 1.5; for (const q of [40, 80, 115]) { c.beginPath(); c.arc(X, Y, q * R, Math.PI, 0); c.stroke(); } for (let u = 0; u <= 180; u += 30) { c.beginPath(); c.moveTo(X, Y); c.lineTo(X + Math.cos(rad(u)) * 115 * R, Y - Math.sin(rad(u)) * 115 * R); c.stroke(); }
        for (const [u, d, t] of w.dots) { const f = 1 - (w.T - t) / 5; c.strokeStyle = `rgba(80,255,150,${f * .35})`; c.lineWidth = 6; c.beginPath(); c.moveTo(X, Y); c.lineTo(X + Math.cos(rad(u)) * (d || 115) * R, Y - Math.sin(rad(u)) * (d || 115) * R); c.stroke(); if (d) { c.fillStyle = `rgba(255,90,70,${f})`; c.beginPath(); c.arc(X + Math.cos(rad(u)) * d * R, Y - Math.sin(rad(u)) * d * R, 6, 0, 7); c.fill(); } } w.scr.t.needsUpdate = true;
      } },

    { id: 'manometru', b: 'esp32cam', t: 'Cititor de manometru cu cameră', d: 45, s: 'Un ESP32-CAM prins în fața unui manometru fotografiază cadranul, găsește acul și calculează presiunea.',
      th: 'Un manometru vechi nu are ieșire electrică, dar acul lui se vede. Programul face o fotografie în tonuri de gri, caută rama închisă la culoare ca să afle centrul și raza cadranului, apoi măsoară cât de întunecată e imaginea pe 300 de direcții. Direcția cea mai întunecată e acul. Unghiul lui se transformă în bar cu o regulă de trei simplă, fiindcă scara e liniară.',
      st: () => { const s = M([{ type: 'oled', x: 1, y: 47 }, { type: 'res', x: 9, y: 7, ohm: 220 }, { type: 'led', x: 13, y: 9, color: 'red' }], [['uno.3V3', 'bb.T+15'], ['uno.GND2', 'bb.T-17'], ['uno.G13', 'bb.j8'], ['bb.i13', 'bb.T-13'], ['bb.T+3', 'm1.VCC'], ['bb.T-4', 'm1.GND'], ['uno.G14', 'm1.SDA'], ['uno.G15', 'm1.SCL']]); s.board = 'esp32cam'; return s; },
      code: `// Citește un manometru cu camera: găsește cadranul, apoi acul, apoi presiunea
#include <esp_camera.h>
#include <WiFi.h>
#include <WebServer.h>
#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>

// ---- manometrul: schimbă valorile pentru al tău ----
const float P_MIN = 0, P_MAX = 10;               // bar, la capetele scării
const float UNGHI_MIN = -135, UNGHI_MAX = 135;   // grade față de verticală, în sensul acelor de ceas
const float CAMERA_ROTITA = 0;                   // corecție, dacă e montată strâmb
const float ALARMA = 8.0;                        // bar

const int BLITZ = 4, LED_ALARMA = 13;
const int LAT = 240;                             // imaginea are 240 x 240 puncte

Adafruit_SSD1306 ecran(128, 64, &Wire, -1);
WebServer server(80);
float presiune = 0;
bool citit = false;

bool pornesteCamera() {
  camera_config_t c = {};
  c.pin_pwdn = 32;  c.pin_reset = -1;  c.pin_xclk = 0;
  c.pin_sccb_sda = 26;  c.pin_sccb_scl = 27;
  c.pin_d7 = 35;  c.pin_d6 = 34;  c.pin_d5 = 39;  c.pin_d4 = 36;
  c.pin_d3 = 21;  c.pin_d2 = 19;  c.pin_d1 = 18;  c.pin_d0 = 5;
  c.pin_vsync = 25;  c.pin_href = 23;  c.pin_pclk = 22;
  c.xclk_freq_hz = 20000000;
  c.ledc_timer = LEDC_TIMER_0;
  c.ledc_channel = LEDC_CHANNEL_0;
  c.pixel_format = PIXFORMAT_GRAYSCALE;
  c.frame_size = FRAMESIZE_240X240;
  c.fb_count = 1;
  c.fb_location = CAMERA_FB_IN_DRAM;
  c.grab_mode = CAMERA_GRAB_WHEN_EMPTY;
  return esp_camera_init(&c) == ESP_OK;
}

// luminozitatea unui punct, 0 = negru, 255 = alb
int punct(const uint8_t *img, float x, float y) {
  int X = x + 0.5, Y = y + 0.5;
  if (X < 0 || Y < 0 || X >= LAT || Y >= LAT) return 255;   // în afara imaginii
  return img[Y * LAT + X];
}

int luminaMedie(const uint8_t *img) {
  long s = 0;
  for (int i = 0; i < LAT * LAT; i += 7) s += img[i];
  return s / (LAT * LAT / 7);
}

float mediana(float *v, int n) {
  for (int i = 1; i < n; i++)
    for (int j = i; j > 0 && v[j] < v[j - 1]; j--) {
      float t = v[j]; v[j] = v[j - 1]; v[j - 1] = t;
    }
  return v[n / 2];
}

// Din centrul estimat pleacă raze în toate direcțiile. Rama e cea mai lungă porțiune
// închisă la culoare de pe rază; razele opuse dau o primă estimare a centrului.
bool gasesteCadranul(const uint8_t *img, int prag, float &cx, float &cy, float &r) {
  const int N = 72;
  static float d[N], dx[N], dy[N];
  cx = cy = LAT / 2;
  for (int pas = 0; pas < 4; pas++) {
    int nx = 0, ny = 0;
    for (int k = 0; k < N; k++) {
      float a = k * 2 * PI / N, sx = sin(a), sy = -cos(a);
      int lung = 0, start = 0, cel = 0;
      d[k] = 0;
      for (int q = 32; q < 135 && lung <= 12; q++) {
        if (punct(img, cx + sx * q, cy + sy * q) < prag) {
          if (!lung) start = q;
          if (++lung > cel) { cel = lung; d[k] = start; }
        } else lung = 0;
      }
    }
    for (int k = 0; k < N / 2; k++) {
      float a = k * 2 * PI / N, dif = (d[k] - d[k + N / 2]) / 2;
      if (fabs(sin(a)) > 0.8) dx[nx++] = dif / sin(a);
      if (fabs(cos(a)) > 0.8) dy[ny++] = -dif / cos(a);
    }
    cx += mediana(dx, nx);
    cy += mediana(dy, ny);
    r = mediana(d, N);
  }
  // Rafinare: caută marginea ramei numai lângă raza găsită și mută centrul după diferențe.
  // Liniuțele scării și țeava dau diferențe mari și nu se iau în seamă.
  for (int pas = 0; pas < 8; pas++) {
    float lx = 0, ly = 0, lr = 0, limita = pas < 4 ? 8 : 3;
    int n = 0;
    for (int k = 0; k < N; k++) {
      float a = k * 2 * PI / N, sx = sin(a), sy = -cos(a);
      for (int q = r + 9; q > r - 9; q--) {      // de afară spre interior
        if (punct(img, cx + sx * q, cy + sy * q) >= prag || punct(img, cx + sx * (q + 2), cy + sy * (q + 2)) >= prag) continue;
        if (punct(img, cx + sx * (q - 1), cy + sy * (q - 1)) < prag) continue;
        float e = q - r;
        if (fabs(e) < limita) { lx += e * sx; ly += e * sy; lr += e; n++; }
        break;
      }
    }
    if (n < N / 3) return false;
    cx += 2 * lx / n;
    cy += 2 * ly / n;
    r += lr / n;
  }
  return r > 40 && r < 118 && cx > 60 && cx < 180 && cy > 60 && cy < 180;
}

// Acul e direcția în care punctele dintre 0,30 și 0,58 din rază sunt cele mai închise.
// Acolo nu ajung nici cifrele, nici liniuțele scării.
bool gasesteAcul(const uint8_t *img, float cx, float cy, float r, float &unghi) {
  const int N = 300;                             // de la -150 la 149 de grade
  static float s[N];
  float media = 0, maxim = 0;
  int im = 0;
  for (int i = 0; i < N; i++) {
    float a = radians(i - 150), sx = sin(a), sy = -cos(a);
    s[i] = 0;
    for (int k = 0; k < 24; k++) {
      float q = r * (0.30 + 0.28 * k / 23);
      s[i] += 255 - punct(img, cx + sx * q, cy + sy * q);
    }
    s[i] /= 24;
    media += s[i] / N;
    if (s[i] > maxim) { maxim = s[i]; im = i; }
  }
  if (maxim - media < 35) return false;          // nimic nu iese în evidență
  // centrul de greutate al vârfului dă fracțiuni de grad
  float suma = 0, greutate = 0;
  for (int i = max(0, im - 6); i <= min(N - 1, im + 6); i++) {
    float g = s[i] - media - (maxim - media) * 0.3;
    if (g > 0) { suma += g * (i - 150); greutate += g; }
  }
  unghi = suma / greutate - CAMERA_ROTITA;
  return true;
}

bool citeste(float &p) {
  camera_fb_t *f = esp_camera_fb_get();
  if (!f) return false;
  // prea întuneric: încă o fotografie, cu blitz
  int lum = luminaMedie(f->buf);
  if (lum < 95) {
    esp_camera_fb_return(f);
    digitalWrite(BLITZ, HIGH);
    delay(150);
    f = esp_camera_fb_get();
    digitalWrite(BLITZ, LOW);
    if (!f) return false;
    lum = luminaMedie(f->buf);
  }
  float cx, cy, r, unghi;
  bool bun = gasesteCadranul(f->buf, lum * 0.55, cx, cy, r) && gasesteAcul(f->buf, cx, cy, r, unghi);
  esp_camera_fb_return(f);
  if (!bun) return false;
  p = P_MIN + (unghi - UNGHI_MIN) * (P_MAX - P_MIN) / (UNGHI_MAX - UNGHI_MIN);
  p = constrain(p, P_MIN, P_MAX);
  Serial.printf("Cadran (%.0f, %.0f) raza %.0f, ac la %.1f grade: %.2f bar\\n", cx, cy, r, unghi, p);
  return true;
}

void afiseaza() {
  ecran.clearDisplay();
  ecran.setTextColor(SSD1306_WHITE);
  ecran.setTextSize(1);
  ecran.setCursor(0, 0);
  ecran.print("Presiune");
  ecran.setTextSize(3);
  ecran.setCursor(0, 20);
  if (citit) ecran.print(presiune, 2); else ecran.print("--");
  ecran.setTextSize(1);
  ecran.setCursor(90, 34);
  ecran.print("bar");
  if (citit && presiune > ALARMA) {
    ecran.setCursor(0, 54);
    ecran.print("PRESIUNE MARE");
  }
  ecran.display();
}

void setup() {
  Serial.begin(115200);
  pinMode(BLITZ, OUTPUT);
  pinMode(LED_ALARMA, OUTPUT);
  Wire.begin(14, 15);
  ecran.begin(SSD1306_SWITCHCAPVCC, 0x3C);
  afiseaza();
  if (!pornesteCamera()) {
    Serial.println("Camera nu porneste");
    while (true) delay(1000);
  }
  WiFi.begin("Atelier", "parola");               // numele și parola rețelei tale
  server.on("/", []() {
    String t = citit ? String(presiune, 2) + " bar" : String("fara citire");
    server.send(200, "text/html; charset=utf-8", "<meta http-equiv=refresh content=2><h1>" + t + "</h1>");
  });
  server.on("/json", []() {
    server.send(200, "application/json", String("{\\"ok\\":") + (citit ? "true" : "false") + ",\\"bar\\":" + String(presiune, 2) + "}");
  });
  server.begin();
}

void loop() {
  server.handleClient();
  static unsigned long ultima = 0;
  if (millis() - ultima < 1000) return;
  ultima = millis();
  citit = citeste(presiune);
  if (!citit) Serial.println("Nu vad acul");
  digitalWrite(LED_ALARMA, citit && presiune > ALARMA);
  afiseaza();
}
`,
      ui: [{ k: 'p', l: 'Presiunea', min: 0, max: 10, st: .1, d: 4.2, u: 'bar' }, { k: 'lum', l: 'Lumina din încăpere', min: 0, max: 100, d: 90, u: '%' }, { k: 'rot', l: 'Camera rotită', min: -10, max: 10, d: 0, u: '°' }],
      goal: [['Programul citește presiunea cu o eroare de cel mult 0,2 bar.', w => w.good >= 2], ['Urcă presiunea peste 8 bar: se aprinde LED-ul de alarmă.', w => w.needle > 8 && w.lit('led') > .1], ['Stinge lumina de tot. Programul aprinde blitzul și citește mai departe.', w => w.v.lum < 5 && w.fl && w.good >= 2 && w.dark > 1.5]],
      more: ['Rotește camera cu 5 grade: citirea se strică. Repar-o cu constanta CAMERA_ROTITA.', 'Fă media ultimelor cinci citiri și respinge salturile imposibile.', 'Trimite presiunea printr-un mesaj MQTT la fiecare minut și pune placa în somn adânc între citiri.', 'Schimbă P_MAX și unghiurile pentru un manometru din atelierul tău.'],
      build(k, w) {
        for (const z of [3]) { k.cylx(0, -5, z + 1.2, 1.5, 34, '#4d7f9e'); for (const x of [-12, 12]) { k.cylx(x, -5, z + 1.2, 2, 1.2, '#3b647d'); k.box(x, -5, 0, 1.4, 2.4, z, DK); } }
        k.cyl(-7, -5, 5.4, .8, 2.6, '#c9a24a'); const G = w.G = k.grp(-7, -5, 13); G.rotation.y = rad(38); k.cyly(0, -.2, 0, 5.6, 2.2, '#25282e', G); const face = k.face(0, .93, 0, 4.95, G); w.nd = k.grp(0, 1.15, 0, G); k.box(0, 0, -1.1, .34, .1, 5, '#15151a', w.nd); k.box(0, 0, -1.1, .62, .1, 1.1, '#15151a', w.nd); k.cyly(0, .1, 0, .5, .3, '#15151a', G); void face;
        for (const s of [-1, 1]) { k.box(s * 4.6, 5.6, -6.6, .5, 11.5, .5, MET, G); } k.box(0, 11.1, -6.6, 9.7, .5, .5, MET, G); k.box(0, 11.3, -6.4, .6, .5, 4.2, MET, G);
        const C = w.C = k.grp(0, 11.2, 0, G); k.box(0, 0, -2.6, 3.6, .25, 5.2, '#17161c', C); k.box(0, -.4, -.8, 1.6, .7, 1.6, '#23222a', C); k.cyly(0, -.95, 0, .5, .6, '#2c2935', C); k.box(0, .3, 1, 1.7, .3, 1.2, MET, C); w.fLed = k.box(-1.2, -.25, -2, .6, .25, .6, '#fff7dc', C, { emissive: '#fff3cf' });
        w.spot = k.spot(G, -1.2, 10.6, -1.8, G); w.needle = w.v.p; w.good = 0; w.dark = 0;
      },
      photo(w, W, H) { const v = UI3(); if (!v || !w.G) return null; const a = new THREE.Vector3(0, 0, 10.1), b = new THREE.Vector3(0, 0, 0); w.G.updateWorldMatrix(true, true); w.G.localToWorld(a); w.G.localToWorld(b); v.eyeHide = [w.C]; v.eyeFlash = w.spot; const f = w.flash(); if (f) w.fl = true; return v.snap(a, b, rad(w.v.rot), 80, W, H, f ? 300 : 0); },
      tick(w, dt) {
        w.flash = () => !!(w.s && (w.s.ps[4] === 1 || (w.s.pwm[4] || 0) > 20)); w.needle += (w.v.p - w.needle) * Math.min(1, dt * 5); w.nd.rotation.z = -rad(-135 + w.needle * 27); w.sun = .015 + .985 * w.v.lum / 100; w.C.rotation.z = rad(w.v.rot); const f = w.flash(); w.fLed.material.emissiveIntensity = f ? 6 : 0; w.spot.intensity = f ? 300 : 0; w.dark = w.v.lum < 5 ? w.dark + dt : 0; if (w.v.lum >= 5) w.fl = false;
        const m = /([\d.]+) bar\s*$/.exec(w.serial().trimEnd()), n = w.serial().length; if (n !== w.sn) { w.sn = n; w.rd = m ? +m[1] : w.rd; if (m) { const e = Math.abs(w.rd - w.needle); w.good = e <= .2 ? w.good + 1 : 0; } if (/Nu vad acul\s*$/.test(w.serial())) { w.rd = undefined; w.good = 0; } }
      }, eye: true, say: w => w.s ? w.rd === undefined ? 'Programul nu a citit încă' : `Programul citește ${w.rd.toFixed(2).replace('.', ',')} bar` : 'Manometrul arată ' + w.needle.toFixed(1).replace('.', ',') + ' bar' },

    { id: 'udare', t: 'Udare automată', d: 25, s: 'Senzorul măsoară umiditatea pământului. Când planta are nevoie de apă, releul pornește pompa.',
      th: 'Pompa cere mult mai mult curent decât poate da un pin, așa că pinul comandă un releu, iar releul închide circuitul pompei. Programul are două praguri: pornește sub 30% și oprește peste 60%. Cu un singur prag, pompa ar porni și s-ar opri mereu.',
      st: () => M([{ type: 'soil', x: 0, y: 47, c: { u: 45 } }, { type: 'relay', x: 9, y: 47 }, { type: 'pump', x: 22, y: 47 }], [...POW, ['bb.B+3', 'm1.VCC'], ['bb.B-4', 'm1.GND'], ['uno.A0', 'm1.AO'], ['bb.B+10', 'm2.VCC'], ['bb.B-11', 'm2.GND'], ['uno.D7', 'm2.IN'], ['bb.B+15', 'm2.COM'], ['m2.NO', 'm3.1', RED], ['bb.B-28', 'm3.2']]),
      code: `// Udare automată cu două praguri
const int POMPA = 7;
const int USCAT = 30, UD = 60;   // procente

bool uda = false;

int umiditate() {
  return map(analogRead(A0), 941, 287, 0, 100);
}

void setup() {
  pinMode(POMPA, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  int u = umiditate();
  if (u < USCAT) uda = true;
  if (u > UD) uda = false;
  digitalWrite(POMPA, uda);
  Serial.print(u);
  Serial.println(uda ? " %, pompa merge" : " %");
  delay(200);
}
`,
      ui: [{ k: 'dry', l: 'Căldura', min: 0, max: 10, d: 4, u: '' }, { b: 'fill', l: 'Umple rezervorul' }], goal: [['Pământul se usucă și pompa pornește singură.', w => w.flow > 0], ['Pompa se oprește când pământul e destul de umed.', w => w.flowed && !w.flow && w.u > 55], ['Planta trece prin două cicluri complete de udare.', w => (w.cyc || 0) >= 2]], more: ['Oprește pompa după 5 secunde, chiar dacă senzorul s-a stricat.', 'Adaugă un senzor de nivel în rezervor și nu porni pompa fără apă.', 'Udă numai dimineața, cu un modul ceas RTC.'],
      build(k, w) {
        k.lathe(6, 1, 0, [[0, 0], [3.4, 0], [4.8, 6.6], [5.2, 6.6], [5.2, 7.6], [4.6, 7.6], [4.4, 6.4], [0, 6.4]], '#b8633c'); w.soil = k.cyl(6, 1, 6.3, 4.35, .5, '#6b4a2f'); w.plant = k.grp(6, 1, 6.6); k.cyl(0, 0, 0, .28, 7, '#4c8a3a', w.plant); w.leaf = []; for (let i = 0; i < 9; i++) { const g = k.grp(0, 0, 2 + i * .62, w.plant); g.rotation.y = i * 2.4; w.leaf.push(g); k.leaf(g, 3.6 - i * .18, i % 2 ? '#5aa845' : '#438f38'); } k.ball(0, 0, 7.6, .9, '#f2c230', w.plant);
        k.glass(-9, 0, 0, 9, 8, 10); w.water = k.box(-9, 0, .3, 8.4, 7.4, 1, '#3f8fd8', null, { transparent: true, opacity: .75, roughness: .1 }); k.cyl(-9, 0, .3, 1.1, 2, DK); k.pipe([[-9, 0, 2], [-9, 0, 11.6], [-3, 0, 12.6], [2.5, 1, 11.6], [3.4, 1, 9.6]], .28, '#dfe6ea'); w.jet = k.cyl(3.45, 1, 6.7, .22, 3, '#62b2f2', null, { transparent: true, opacity: .8 }); w.u = 45; w.tank = 100;
      },
      act(w) { w.tank = 100; },
      tick(w, dt) {
        const a = w.ang('pump', 0), run = w.s && Math.abs(a - (w.pa ?? a)) > .05; w.pa = a; w.off = run ? 0 : (w.off || 0) + dt; const on = run || w.off < .15 && w.flow; if (w.s) { const f = on && w.tank > 0; if (f) { w.u = Math.min(100, w.u + 9 * dt); w.tank = Math.max(0, w.tank - 3 * dt); w.flowed = true; } if (w.flow && !f) w.cyc = (w.cyc || 0) + 1; w.flow = f ? 1 : 0; w.u = Math.max(0, w.u - w.v.dry * .55 * dt); }
        w.set('soil', 'u', Math.round(w.u)); w.jet.visible = !!w.flow; w.water.scale.y = Math.max(.01, w.tank * .088); w.water.position.y = .3 + w.water.scale.y / 2; const h = clamp(w.u / 45, 0, 1); w.h = (w.h ?? h) + (h - (w.h ?? h)) * Math.min(1, dt * 1.5); w.leaf.forEach(g => { g.children[0].rotation.x = .75 - w.h * 1.05; }); w.plant.rotation.z = (1 - w.h) * .22; w.soil.material.color.setStyle(w.u > 50 ? '#4a3220' : w.u > 28 ? '#6b4a2f' : '#96724f');
      }, say: w => `Umiditate ${Math.round(w.u)}%, rezervor ${Math.round(w.tank)}%` },

    { id: 'cod', t: 'Ușă cu cod', d: 30, s: 'Tastatura cere un cod de patru cifre. Dacă e bun, servomotorul trage zăvorul.',
      th: 'O tastatură 4x4 are 16 taste și numai 8 fire: programul pune pe rând câte un rând pe LOW și citește coloanele. Tastele apăsate se adună într-un șir, care se compară cu parola când a ajuns la patru cifre.',
      st: () => M([{ type: 'keypad', x: 0, y: 47 }, { type: 'servo', x: 19, y: 47 }], [...POW, ...['D9>R1', 'D8>R2', 'D7>R3', 'D6>R4', 'D5>C1', 'D4>C2', 'D3>C3', 'D2>C4'].map(q => q.split('>')).map(([a, b]) => ['uno.' + a, 'm1.' + b]), ['bb.B-20', 'm2.GND'], ['bb.B+21', 'm2.V+'], ['uno.D10', 'm2.SIG']]),
      code: `#include <Keypad.h>
#include <Servo.h>

char taste[4][4] = {
  {'1', '2', '3', 'A'},
  {'4', '5', '6', 'B'},
  {'7', '8', '9', 'C'},
  {'*', '0', '#', 'D'}
};
byte randuri[4] = {9, 8, 7, 6};
byte coloane[4] = {5, 4, 3, 2};
Keypad tastatura = Keypad(makeKeymap(taste), randuri, coloane, 4, 4);

Servo zavor;
String parola = "2580";
String introdus = "";

void setup() {
  zavor.attach(10);
  zavor.write(0);
  Serial.begin(9600);
  Serial.println("Introdu codul");
}

void loop() {
  char tasta = tastatura.getKey();
  if (!tasta) return;
  introdus += tasta;
  Serial.print("*");
  if (introdus.length() < 4) return;
  if (introdus == parola) {
    Serial.println(" corect");
    zavor.write(90);
    delay(4000);
    zavor.write(0);
  } else {
    Serial.println(" gresit");
  }
  introdus = "";
}
`,
      ui: [{ b: 'bad', l: 'Tastează 1 2 3 4' }, { b: 'ok', l: 'Tastează 2 5 8 0' }], goal: [['Încearcă un cod greșit: ușa rămâne încuiată.', w => w.tried === '1234' && !w.q.length && w.up < 10], ['Introdu codul bun și deschide ușa.', w => w.open > .8], ['Ușa se închide și se încuie la loc.', w => w.ok[1] && w.open < .05 && w.up < 10]], more: ['Blochează tastatura 30 de secunde după trei greșeli.', 'Adaugă tasta * pentru ștergere.', 'Ține parola în EEPROM și schimb-o de la tastatură.'],
      build(k, w) { k.box(-9.5, 0, 0, 9, 2, 22, '#d9cdbb'); k.box(11.5, 0, 0, 7, 2, 22, '#d9cdbb'); k.box(1.5, 0, 18.4, 13, 2, 3.6, '#d9cdbb'); w.door = k.grp(-5, .2, 0); k.box(6.4, 0, .1, 12.7, 1, 18.1, WOOD, w.door); for (const z of [2, 10]) k.box(6.4, .55, z, 9, .2, 6.4, '#b58752', w.door); k.cyly(11.6, 1, 8.8, .55, 1, MET, w.door); w.bolt = k.box(8.4, 1.5, 8.6, 3, .5, .7, MET); k.box(-9.5, 1.2, 9, 4, .6, 5.4, DK); w.led = k.cyly(-9.5, 1.6, 13.6, .3, .2, '#401010', null, { emissive: '#ff3030' }); for (let i = 0; i < 12; i++) k.box(-10.7 + i % 3 * 1.2, 1.55, 12.2 - (i / 3 | 0) * 1, .9, .3, .75, '#e9edf3'); w.q = []; },
      act(w, b) { if (w.s && !w.q.length) { w.tried = b === 'ok' ? '2580' : '1234'; w.q = [...w.tried]; w.kt = 0; } },
      tick(w, dt) {
        const p = w.part('keypad'); if (w.q.length && w.s && p) { w.kt += dt; if (w.kt > .3) { const k = (Circuit.DEF.keypad.keys.find(x => x[1] === w.q[0]) || [])[0]; if (!w.dn) { p.key = k; w.dn = true; w.kt = .12; } else { delete p.key; w.dn = false; w.q.shift(); w.kt = 0; } w.touch(); } }
        w.up = w.ang('servo', 0); const f = w.up > 60 ? 1 : 0; w.open = (w.open || 0) + clamp(f - (w.open || 0), -dt * .9, dt * .9); w.bolt.position.x = 8.4 + (w.up < 45 && w.open < .05 ? 0 : 2.4); w.door.rotation.y = -w.open * 1.35; w.led.material.emissive.set(f ? '#36e062' : '#ff3030'); w.led.material.emissiveIntensity = w.s ? 2.5 : 0;
      } },

    { id: 'solar', t: 'Panou care urmărește soarele', d: 30, s: 'Doi senzori de lumină spun în ce parte e soarele, iar servomotorul întoarce panoul spre el.',
      th: 'Cele două fotorezistoare privesc puțin în lateral, unul spre stânga și unul spre dreapta. Dacă unul vede mai multă lumină, soarele e în partea lui, iar panoul se mișcă un grad într-acolo. Când citirile sunt aproape egale, panoul stă pe loc. Acesta e un sistem de reglare în buclă închisă.',
      st: () => M([{ type: 'ldr', x: 11, y: 8 }, { type: 'res', x: 13, y: 6, ohm: 10000 }, { type: 'ldr', x: 22, y: 8 }, { type: 'res', x: 24, y: 6, ohm: 10000 }, { type: 'servo', x: 10, y: 47 }], [['uno.5V', 'bb.T+15'], ['uno.GND1', 'bb.T-17'], ['bb.T+10', 'bb.j10'], ['uno.A0', 'bb.j12'], ['bb.j16', 'bb.T-16'], ['bb.T+21', 'bb.j21'], ['uno.A1', 'bb.j23'], ['bb.j27', 'bb.T-27'], ['bb.T-8', 'm5.GND'], ['bb.T+9', 'm5.V+'], ['uno.D9', 'm5.SIG']]),
      code: `#include <Servo.h>

Servo suport;
int unghi = 90;
const int PRAG = 12;   // diferențe mai mici nu contează

void setup() {
  suport.attach(9);
  suport.write(unghi);
  Serial.begin(9600);
}

void loop() {
  int stanga = analogRead(A0);
  int dreapta = analogRead(A1);
  int diferenta = stanga - dreapta;
  if (diferenta > PRAG && unghi < 170) unghi++;
  if (diferenta < -PRAG && unghi > 10) unghi--;
  suport.write(unghi);
  Serial.print(unghi);
  Serial.print(" ");
  Serial.println(diferenta);
  delay(25);
}
`,
      ui: [{ k: 'sun', l: 'Soarele', min: 15, max: 165, d: 130, u: '°' }, { b: 'day', l: 'O zi întreagă' }], goal: [['Panoul se întoarce spre soare.', w => w.s && w.err < 8 && w.mv > 20], ['Mută soarele în partea cealaltă și așteaptă panoul.', w => w.err < 8 && w.s1 !== undefined && Math.abs(w.v.sun - w.s1) > 60], ['Pornește o zi întreagă și ține panoul la peste 90% din putere.', w => w.full]], more: ['Mișcă panoul cu un pas proporțional cu diferența. Ce se întâmplă dacă pasul e prea mare?', 'Întoarce panoul spre răsărit după ce s-a întunecat.', 'Compară energia strânsă cu un panou fix.'],
      build(k, w) { k.disc(0, 4, 0, 11, '#6f9a58', 360); k.cyl(0, 4, 0, .7, 8, MET); w.pan = k.grp(0, 4, 8.6); const f = k.box(0, 0, 0, 13, 9, .5, '#dfe3e8', w.pan); void f; for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) k.box(-5.2 + i * 2.08, -3.2 + j * 2.13, .5, 1.95, 2, .06, '#15306b', w.pan, { metalness: .4, roughness: .15 }); for (const s of [-1, 1]) k.cyl(s * 6.9, 0, .3, .35, .5, '#f0b429', w.pan); w.sunB = k.ball(0, 0, 0, 1.7, '#ffd54a', null, { emissive: '#ff9d00', emissiveIntensity: .9 }); w.day = 0; w.mv = 0; },
      act(w) { w.day = .001; w.bad = 0; w.set0('sun', 20); },
      tick(w, dt) {
        if (w.day && w.s) { w.day += dt; const a = 20 + w.day * 7; if (a > 160) { w.full = w.bad < 1.5; w.day = 0; } else w.set0('sun', Math.round(a)); if (w.day > 3 && w.pw < .9) w.bad += dt; }
        const a = w.ang('servo', 90), g = o => Math.round(5 + 90 * Math.max(0, Math.cos(rad(w.v.sun - a - o)))); w.set('ldr', 'l', g(35), 0); w.set('ldr', 'l', g(-35), 1); w.err = Math.abs(w.v.sun - a); w.pw = Math.max(0, Math.cos(rad(w.err))); if (w.la !== undefined) w.mv += Math.abs(a - w.la); w.la = a; if (w.ok[0] && w.s1 === undefined) w.s1 = w.v.sun;
        w.pan.rotation.z = rad(a - 90); w.sunB.position.set(Math.cos(rad(w.v.sun)) * 16, 9 + Math.sin(rad(w.v.sun)) * 10, 3);
      }, say: w => `Putere ${Math.round((w.pw || 0) * 100)}%` },

    { id: 'banda', t: 'Bandă care numără cutii', d: 30, s: 'Un motor mișcă banda, potențiometrul dă viteza, iar senzorul numără cutiile și oprește banda la a cincea.',
      th: 'Pinul 9 dă un semnal PWM prin rezistor în baza unui tranzistor, iar tranzistorul lasă curentul mare prin motor. Fiecare cutie trebuie numărată o singură dată: programul numără trecerea senzorului din liber în ocupat, nu timpul cât vede cutia.',
      st: () => M([{ type: 'dc', x: 1, y: 47 }, { type: 'npn', x: 14, y: 8 }, { type: 'res', x: 11, y: 6, ohm: 1000 }, { type: 'pot', x: 20, y: 14, c: { v: 80 } }, { type: 'irobs', x: 18, y: 47, c: { d: 40 } }], [['uno.D9', 'bb.j10'], ['uno.GND1', 'bb.T-17'], ['bb.T-13', 'bb.j13'], ['uno.5V', 'bb.T+15'], ['bb.T+22', 'm1.1'], ['bb.j15', 'm1.2'], ['bb.a19', 'bb.T-19'], ['bb.a23', 'bb.T+23'], ['uno.A0', 'bb.a21'], ['bb.T+27', 'm5.VCC'], ['bb.T-28', 'm5.GND'], ['uno.D2', 'm5.OUT']]),
      code: `// Banda se oprește singură după cinci cutii
const int MOTOR = 9, SENZOR = 2;
const int CATE = 5;

int cutii = 0;
bool inainte = false;

void setup() {
  pinMode(MOTOR, OUTPUT);
  pinMode(SENZOR, INPUT);
  Serial.begin(9600);
}

void loop() {
  bool acum = digitalRead(SENZOR) == LOW;
  if (acum && !inainte) {           // abia a ajuns o cutie
    cutii++;
    Serial.print("Cutia ");
    Serial.println(cutii);
  }
  inainte = acum;
  if (cutii < CATE) analogWrite(MOTOR, analogRead(A0) / 4);
  else analogWrite(MOTOR, 0);
  delay(10);
}
`,
      ui: [{ k: 'pot', l: 'Potențiometrul', min: 0, max: 100, d: 80, u: '%' }], goal: [['Banda pornește.', w => w.sp > .5], ['Senzorul vede cel puțin două cutii.', w => (w.n || 0) >= 2], ['Banda se oprește după a cincea cutie.', w => (w.n || 0) === 5 && w.still > 1.5 && w.v.pot > 30]], more: ['Repornește numărătoarea cu un buton.', 'Arată numărul pe un afișaj cu șapte segmente.', 'Oprește banda câte o secundă la fiecare cutie, ca la o mașină de etichetat.'],
      build(k, w) { k.box(0, 0, 3, 32, 7, .8, '#3a3d46'); for (const x of [-16, 16]) k.cyly(x, 0, 3.4, 1, 7, MET); for (const x of [-12, 12]) for (const y of [-3, 3]) k.box(x, y, 0, .8, .8, 3, MET); w.rib = []; for (let i = 0; i < 16; i++) w.rib.push(k.box(0, 0, 3.82, .25, 6.8, .06, '#5b606c')); w.box = []; for (let i = 0; i < 4; i++) { const g = k.grp(0, 0, 3.9); k.box(0, 0, 0, 3.4, 3.6, 3, WOOD, g); k.box(0, 0, 3, .7, 3.62, .04, '#e8d7b0', g); w.box.push(g); } k.box(4, -5, 0, 1.6, 1.6, 7, DK); w.eye = k.cyly(4, -4, 5.4, .4, .5, '#401010', null, { emissive: '#ff3030' }); w.x = 0; },
      tick(w, dt) {
        const a = w.ang('dc', 0), da = Math.abs(a - (w.pa ?? a)); w.pa = a; w.set('pot', 'v', w.v.pot); const go = Math.min(da * .012, dt * 9); w.sp = dt ? go / dt : 0; w.x += go; w.still = w.sp < .05 ? (w.still || 0) + dt : 0; let see = false; w.rib.forEach((m, i) => { m.position.x = -15.6 + (i * 2 + w.x) % 32 * .975; });
        w.box.forEach((g, i) => { const x = -15 + (i * 7.6 + w.x) % 30.4; g.position.x = x; const e = clamp(Math.min(x + 15.4, 15.6 - x) / 1.4, .02, 1); g.scale.setScalar(e); if (Math.abs(x - 4) < 1.9) see = true; }); if (see && !w.see && w.s) w.n = (w.n || 0) + 1; w.see = see; w.set('irobs', 'd', see ? 5 : 40); w.eye.material.emissiveIntensity = see ? 3 : .2;
      }, say: w => `Au trecut ${w.n || 0} cutii` },

    { id: 'felinar', t: 'Felinar care se aprinde seara', d: 15, s: 'Fotorezistorul măsoară lumina de afară, iar felinarul luminează mai tare pe măsură ce se întunecă.',
      th: 'Fotorezistorul și rezistorul de 10 kΩ formează un divizor de tensiune: cu cât e mai multă lumină, cu atât tensiunea de pe A0 e mai mare. Programul întoarce scara cu map() și dă LED-ului un factor de umplere invers.',
      st: () => M([{ type: 'ldr', x: 11, y: 8, c: { l: 90 } }, { type: 'res', x: 13, y: 6, ohm: 10000 }, { type: 'res', x: 21, y: 7, ohm: 220 }, { type: 'led', x: 25, y: 9, color: 'white' }], [['uno.5V', 'bb.T+15'], ['uno.GND1', 'bb.T-17'], ['bb.T+10', 'bb.j10'], ['uno.A0', 'bb.j12'], ['bb.j16', 'bb.T-16'], ['uno.D9', 'bb.j20'], ['bb.i25', 'bb.T-25']]),
      code: `// Felinar automat
const int FELINAR = 9;

void setup() {
  pinMode(FELINAR, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  int lumina = analogRead(A0);
  int putere = map(lumina, 300, 800, 255, 0);
  putere = constrain(putere, 0, 255);
  analogWrite(FELINAR, putere);
  Serial.print(lumina);
  Serial.print(" ");
  Serial.println(putere);
  delay(100);
}
`,
      ui: [{ k: 'l', l: 'Lumina de afară', min: 0, max: 100, d: 90, u: '%' }], goal: [['Ziua, felinarul e stins.', w => w.s && w.s.time > .5 && w.v.l > 70 && w.lit('led') < .1], ['Lasă seara să vină: felinarul se aprinde.', w => w.v.l < 40 && w.lit('led') > .2], ['Pe întuneric complet, felinarul are putere maximă.', w => w.v.l < 4 && w.lit('led') > (Circuit.vdd < 5 ? .25 : .75)]], more: ['Aprinde felinarul numai când trece cineva, cu un senzor PIR.', 'Fă trecerea lină, cu pași mici, ca lumina să nu sară.', 'Pune două praguri, ca felinarul să nu clipească la apus.'],
      build(k, w) { k.box(0, 0, 0, 34, 20, .3, '#7d9b62'); k.box(0, 5, .3, 34, 6, .06, '#8d8f94'); k.box(-7, -3, .3, 11, 8, 8, '#e6d2b0'); k.roof(-7, -3, 8.3, 12.4, 9.4, 5, '#9a4a35'); k.box(-7, 1.1, .3, 2.4, .3, 5, '#6b4a2f'); w.win = [-10.4, -3.6].map(x => k.box(x, 1.1, 3.6, 2.2, .3, 2.4, '#9cc4dd', null, { emissive: '#ffd27a' })); k.cyl(8, 1.4, .3, .9, .8, DK); k.cyl(8, 1.4, .3, .28, 12, DK); k.box(8, 1.4, 12.2, 2.6, 2.6, .4, DK); w.glow = k.ball(8, 1.4, 14, 1.3, '#fff3cf', null, { emissive: '#ffd98a' }); k.cyl(8, 1.4, 15.2, 1.5, .4, DK); for (const [x, y, h] of [[13.5, -6, 5], [1.6, -7, 4]]) { k.cyl(x, y, .3, .4, 2.4, '#6b4a2f'); k.ball(x, y, h, 2.4, '#4f8a3f'); } w.lt = k.lamp(8, 5, 12, '#ffd08a'); },
      tick(w) { w.set('ldr', 'l', w.v.l); const b = w.lit('led'); w.glow.material.emissiveIntensity = b * 4; w.lt.intensity = b * 420; w.win.forEach(m => { m.material.emissiveIntensity = w.v.l < 30 ? 1.6 * (1 - w.v.l / 30) : 0; }); w.sun = .06 + .94 * w.v.l / 100; } },

    { id: 'lift', t: 'Lift cu motor pas cu pas', d: 30, s: 'Două butoane cheamă cabina în sus și în jos. Motorul face exact câți pași trebuie până la etaj.',
      th: 'Motorul 28BYJ-48 face 2048 de pași la o rotație. Fiindcă știe câți pași a făcut, programul știe și unde e cabina, fără niciun senzor. O jumătate de rotație ridică aici cabina cu un etaj.',
      st: () => M([{ type: 'btn', x: 9, y: 9 }, { type: 'btn', x: 22, y: 9 }, { type: 'stepper', x: 5, y: 47 }], [...POW, ['uno.D8', 'm3.IN1'], ['uno.D9', 'm3.IN2'], ['uno.D10', 'm3.IN3'], ['uno.D11', 'm3.IN4'], ['bb.B+16', 'm3.VCC'], ['bb.B-17', 'm3.GND'], ['uno.D2', 'bb.j8'], ['bb.i10', 'bb.T-10'], ['uno.D3', 'bb.j21'], ['bb.i23', 'bb.T-23'], ['uno.GND2', 'bb.T-15']]),
      code: `#include <Stepper.h>

const int SUS = 2, JOS = 3;
const int PASI_ETAJ = 1024;   // o jumătate de rotație

// Ordinea pinilor: IN1, IN3, IN2, IN4
Stepper motor(2048, 8, 10, 9, 11);
int etaj = 0;

void setup() {
  pinMode(SUS, INPUT_PULLUP);
  pinMode(JOS, INPUT_PULLUP);
  motor.setSpeed(15);
  Serial.begin(9600);
  Serial.println("Parter");
}

void loop() {
  if (digitalRead(SUS) == LOW && etaj < 2) {
    motor.step(PASI_ETAJ);
    etaj++;
    Serial.print("Etajul ");
    Serial.println(etaj);
  }
  if (digitalRead(JOS) == LOW && etaj > 0) {
    motor.step(-PASI_ETAJ);
    etaj--;
    Serial.print("Etajul ");
    Serial.println(etaj);
  }
}
`,
      ui: [{ b: 'up', l: 'Sus', hold: 1 }, { b: 'dn', l: 'Jos', hold: 1 }], goal: [['Urcă la etajul 1.', w => Math.abs(w.fl - 1) < .03], ['Urcă până la ultimul etaj.', w => w.fl > 1.97], ['Coboară înapoi la parter.', w => w.ok[1] && w.fl < .03]], more: ['Pune câte un buton pentru fiecare etaj și du cabina direct acolo.', 'Accelerează și frânează lin, cu biblioteca AccelStepper.', 'Arată etajul pe un afișaj cu șapte segmente.'],
      build(k, w) { k.box(0, -4.6, 0, 26, .8, 26, '#d9cdbb'); for (let i = 0; i < 3; i++) { k.box(-8, -1, i * 8, 10, 7, .5, '#a99f90'); k.box(-9, -4, i * 8 + .5, 3, .5, 5.5, ['#4c7fb5', '#b5654c', '#5b9a6a'][i]); } for (const x of [-2.7, 7.7]) k.box(x, -4, 0, .5, .5, 26, MET); w.cab = k.grp(2.5, -1, .5); k.box(0, 0, 0, 9, 6, .4, DK, w.cab); k.box(0, 0, 6.4, 9, 6, .4, DK, w.cab); k.box(0, -2.8, .4, 9, .3, 6, '#e9edf3', w.cab); for (const x of [-4.3, 4.3]) k.box(x, 2.8, .4, .3, .3, 6, MET, w.cab); k.cyl(0, 0, .4, .8, 2.4, BLU, w.cab); k.ball(0, 0, 3.5, .7, '#e2b48c', w.cab); w.rope = k.box(2.5, -1, 0, .15, .15, 1, DK); w.pul = k.grp(2.5, -1, 25.4); k.cyly(0, 0, 0, 1.4, 1.2, MET, w.pul); k.box(.9, .7, -.15, 1, .1, .3, RED, w.pul); w.fl = 0; },
      act(w, b, on) { const p = w.part('btn', b === 'up' ? 0 : 1); if (p) { p.on = on; w.touch(); } },
      tick(w) { const a = w.ang('stepper', 0); if (w.a0 === undefined) w.a0 = a; w.fl = (a - w.a0) / 180; const z = clamp(w.fl, -.05, 2.1) * 8 + .5; w.cab.position.y = z; w.rope.scale.y = Math.max(.1, 25 - z - 6.8); w.rope.position.y = z + 6.8 + w.rope.scale.y / 2; w.pul.rotation.z = -rad(a); }, say: w => `Cabina e la ${w.fl < .03 ? 'parter' : 'etajul ' + w.fl.toFixed(1).replace('.', ',').replace(',0', '')}` }
  ];
  const of = id => D.find(q => q.id === id), LOW = typeof document !== 'undefined';

  // trusa cu care se construiesc machetele: x spre dreapta, y spre privitor, z în sus
  const kit = (v3, root) => {
    const T = THREE, put = (o, x, z, y, par) => { o.position.set(x, z, y); o.castShadow = o.receiveShadow = true; (par || root).add(o); return o; }, mt = (c, o) => new T.MeshStandardMaterial({ color: c, roughness: .55, ...(c === MET ? { metalness: .8, roughness: .32 } : {}), ...o, ...(o && o.emissive && o.emissiveIntensity === undefined ? { emissiveIntensity: 0 } : {}) });
    const box = (x, y, z, w, d, h, c, par, o) => put(new T.Mesh(Math.min(w, d, h) > .5 && !(o && o.transparent) ? Look.boxGeo(w, h, d, true) : new T.BoxGeometry(w, h, d), mt(c, o)), x, z + h / 2, y, par), cylG = (r, h) => new T.CylinderGeometry(r, r, h, 36);
    const k = { box, cyl: (x, y, z, r, h, c, par, o) => put(new T.Mesh(cylG(r, h), mt(c, o)), x, z + h / 2, y, par), cylx: (x, y, z, r, h, c, par, o) => put(new T.Mesh(cylG(r, h).rotateZ(Math.PI / 2), mt(c, o)), x, z, y, par), cyly: (x, y, z, r, h, c, par, o) => put(new T.Mesh(cylG(r, h).rotateX(Math.PI / 2), mt(c, o)), x, z, y, par),
      ball: (x, y, z, r, c, par, o) => put(new T.Mesh(new T.SphereGeometry(r, 32, 20), mt(c, o)), x, z, y, par), grp: (x, y, z, par) => { const g = new T.Group(); g.position.set(x, z, y); (par || root).add(g); return g; }, lathe: (x, y, z, pr, c) => put(new T.Mesh(new T.LatheGeometry(pr.map(q => new T.Vector2(...q)), 48), mt(c, { side: T.DoubleSide, roughness: .8 })), x, z, y),
      leaf: (g, l, c) => { const s = new T.Shape(); s.moveTo(0, 0); s.quadraticCurveTo(l * .28, l * .45, 0, l); s.quadraticCurveTo(-l * .28, l * .45, 0, 0); return put(new T.Mesh(new T.ShapeGeometry(s, 10).rotateX(Math.PI / 2), mt(c, { side: T.DoubleSide })), 0, 0, 0, g); },
      glass: (x, y, z, w, d, h) => { for (const [a, b, c, e] of [[0, d / 2, w, .15], [0, -d / 2, w, .15], [w / 2, 0, .15, d], [-w / 2, 0, .15, d]]) { const m = box(x + a, y + b, z, c, e, h, '#dff1fb', null, { transparent: true, opacity: .22, roughness: .05 }); m.castShadow = false; } box(x, y, z, w, d, .3, '#dfe6ea'); },
      pipe: (p, r, c) => put(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(p.map(([x, y, z]) => new T.Vector3(x, z, y))), 48, r, 12), mt(c)), 0, 0, 0), roof: (x, y, z, w, d, h, c) => { const s = new T.Shape(); s.moveTo(-w / 2, 0); s.lineTo(0, h); s.lineTo(w / 2, 0); s.closePath(); return put(new T.Mesh(new T.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }).translate(0, 0, -d / 2), mt(c)), x, z, y); },
      disc: (x, y, z, r, c, deg) => { const m = put(new T.Mesh(new T.CylinderGeometry(r, r, .25, 64, 1, false, Math.PI / 2, rad(deg)), mt(c, { roughness: .9 })), x, z + .125, y); return m; }, arc: (x, y, z, r, c) => { const m = put(new T.Mesh(new T.RingGeometry(r - .08, r + .08, 64, 1, 0, Math.PI).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: c })), x, z + .02, y); m.castShadow = false; return m; },
      sector: (g, r, deg, c) => { const m = put(new T.Mesh(new T.CircleGeometry(r, 24, Math.PI / 2 - rad(deg / 2), rad(deg)).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: c, transparent: true, opacity: .25, depthWrite: false })), 0, 0, 0, g); m.castShadow = m.receiveShadow = false; return m; },
      face: (x, y, z, r, par) => { const N = 1024, cv = document.createElement('canvas'); cv.width = cv.height = N; const c = cv.getContext('2d'), R = N / 2; c.fillStyle = '#f7f6f1'; c.fillRect(0, 0, N, N); c.translate(R, R); const at = p => rad(-135 + p * 27 - 90); c.lineWidth = 20; c.strokeStyle = '#d23a2a'; c.beginPath(); c.arc(0, 0, R * .93, at(8), at(10)); c.stroke(); c.strokeStyle = c.fillStyle = '#1b1b20'; for (let i = 0; i <= 50; i++) { const a = at(i / 5), M = i % 5 === 0; c.lineWidth = M ? 9 : 4; c.beginPath(); c.moveTo(Math.cos(a) * R * (M ? .8 : .85), Math.sin(a) * R * (M ? .8 : .85)); c.lineTo(Math.cos(a) * R * .9, Math.sin(a) * R * .9); c.stroke(); if (M) { c.font = "600 74px 'IBM Plex Sans', Arial, sans-serif"; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(i / 5), Math.cos(a) * R * .69, Math.sin(a) * R * .69); } } c.font = "600 76px 'IBM Plex Sans', Arial, sans-serif"; c.fillText('bar', 0, R * .52); const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return put(new T.Mesh(new T.CircleGeometry(r, 64), new T.MeshStandardMaterial({ map: t, roughness: .7 })), x, z, y, par); },
      spot: (g, x, y, z, tgt) => { const l = new T.SpotLight('#fff6e0', 0, 60, .7, .6, 2); l.position.set(x, z, y); g.add(l); l.target = tgt; return l; },
      screen: (x, y, z, w, h, pw, ph) => { const cv = document.createElement('canvas'); cv.width = pw; cv.height = ph; const c = cv.getContext('2d'); c.fillStyle = '#06140c'; c.fillRect(0, 0, pw, ph); const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; const m = put(new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: t, toneMapped: false })), x, z + h / 2, y); m.castShadow = false; return { c, t }; },
      lamp: (x, y, z, c) => { const l = new T.PointLight(c, 0, 40, 1.8); l.position.set(x, z, y); root.add(l); return l; },
      car: c => { const g = k.grp(0, 0, .2), gl = { roughness: .1, metalness: .3 }; g.wheels = []; box(0, 0, .7, 9, 4.4, 1.5, c, g, { roughness: .25, metalness: .3 }); const s = new T.Shape(); s.moveTo(-2.4, 0); s.lineTo(-1.3, 1.5); s.lineTo(2, 1.5); s.lineTo(3.4, 0); s.closePath(); put(new T.Mesh(new T.ExtrudeGeometry(s, { depth: 3.8, bevelEnabled: false }).translate(0, 0, -1.9), mt('#22303c', gl)), 0, 2.2, 0, g); box(.4, 0, 3.6, 3.2, 3.9, .25, c, g); for (const x of [-2.8, 2.9]) for (const y of [-2, 2]) { const w = k.grp(x, y, .95, g); k.cyly(0, 0, 0, .95, .7, '#1d1c22', w); k.cyly(0, 0, 0, .5, .76, MET, w); box(0, 0, -.1, .8, .8, .2, '#8d929b', w); g.wheels.push(w); } for (const y of [-1.5, 1.5]) k.cylx(-4.5, y, 1.6, .35, .2, '#fff7dc', g, { emissive: '#fff1c0', emissiveIntensity: 1.2 }); return g; } };
    return k;
  };

  // ---- starea machetei deschise ----
  let w = null, def = null, view = null, last = 0, wired = 0;
  const PR = () => (typeof Dock !== 'undefined' && Dock.store.get('sim-ghid')) || {};
  function world(id) {
    def = of(id); if (!def) { w = null; return; } const A = () => window.__app.app;
    w = { id, v: {}, ok: def.goal.map(() => false), part: (t, i = 0) => A().st.parts.filter(p => p.type === t)[i], ang: (t, d) => { const p = w.part(t); return p ? A().ang[p.id] ?? d : d; }, lit: (t, k) => { const p = w.part(t); return p ? A().bright(k ? p.id + '.' + k : p.id) : 0; }, serial: () => window.__app.serial || '', touch: () => { wired = 1; }, set: (t, k, x, i) => { const p = w.part(t, i); if (p && p.c && p.c[k] !== x) { p.c[k] = x; wired = 1; } }, set0: (k, x) => { w.v[k] = x; const e = view && view.querySelector(`[data-k="${k}"]`); if (e) { e.value = x; e.oninput(); } } };
    def.ui.forEach(u => { if (u.k) w.v[u.k] = u.d; }); strip();
  }
  function build(v3) { // apelată de vederea 3D când se schimbă proiectul
    const g = new THREE.Group(); g.position.set(16.5, 0, -17); if (!w) return g; const B = new THREE.Mesh(Look.boxGeo(38, .5, 27, true), new THREE.MeshStandardMaterial({ color: '#dfe4e8', roughness: .85 })); B.position.y = .02; B.receiveShadow = true; g.add(B); const r = new THREE.Group(); r.position.y = .28; g.add(r); def.build(kit(v3, r), w); w.built = true; return g;
  }
  function tick(now, UI) {
    const st = UI.st; if ((st.scene || null) !== (w && w.id || null)) { world(st.scene); if (UI.v3) UI.v3.scenery(); } if (!w) return false; const dt = Math.min(.05, (now - last) / 1000); last = now; if (!w.built) return false;
    const S = UI.running && UI.sim && !(UI.sim.esp && !UI.sim.ready) ? UI.sim : null; if (S !== w.s) { if (S) { w.a0 = undefined; w.ok = w.ok.map(() => false); for (const q of ['beep', 'pass', 'lo', 'hi', 'hit', 'hit2', 'first', 'flowed', 'cyc', 'n', 'full', 's1', 'tried', 'la', 'rd', 'sn', 'fl']) w[q] = undefined; w.mv = 0; w.good = 0; } w.s = S; } w.dt = dt; def.tick(w, UI.paused() ? 0 : dt);
    if (S) { const i = w.ok.indexOf(false); if (i >= 0 && def.goal[i][1](w)) { w.ok[i] = true; if (!w.ok.includes(false)) { const p = PR(); if (!p[w.id]) { p[w.id] = Date.now(); Dock.store.set('sim-ghid', p); } } marks(); } }
    if (def.eye && now - (tick.e || 0) > 150) { tick.e = now; peek(now); } if (wired && now - (tick.t || 0) > 45) { tick.t = now; wired = 0; UI.touch(); } if (view && def.say && now - (tick.s || 0) > 250) { tick.s = now; const e = view.querySelector('output'); if (e) e.textContent = def.say(w); } return true;
  }
  const marks = () => { if (typeof Dock !== 'undefined' && Dock.id === 'guide') Dock.draw(); if (view) { const n = w.ok.filter(Boolean).length, b = view.querySelector('.stp'); b.textContent = `Pași ${n}/${w.ok.length}`; } };
  const UI3 = () => window.__app.v3;
  const fitted = () => { document.getElementById('c3').style.height = w ? `calc(100% - ${view.offsetHeight + 12}px)` : ''; const v = window.__app.v3; if (v) { v.size(); if (v.fitted) v.fit(); } };
  // comenzile machetei, sub vederea 3D
  function strip() {
    if (!strip.o) { strip.o = new ResizeObserver(() => { if (w && view.offsetHeight && view.offsetHeight !== strip.h) { strip.h = view.offsetHeight; fitted(); } }); strip.o.observe(document.getElementById('scn')); }
    view = document.getElementById('scn'); view.hidden = !w; view.replaceChildren(); if (UI3()) UI3().near = false; if (!w) return void fitted(); const L = h('div', { cls: 'sc' });
    for (const u of def.ui) if (u.k) { const o = h('b'), i = h('input', { type: 'range', min: u.min, max: u.max, step: u.st || 1, value: w.v[u.k], ariaLabel: u.l, data: { k: u.k } }), f = () => { w.v[u.k] = +i.value; o.textContent = (u.st ? (+i.value).toFixed(1).replace('.', ',') : i.value) + (u.u && u.u !== '%' && u.u !== '°' ? ' ' : '') + u.u; }; i.oninput = f; f(); L.append(h('label', {}, h('span', { textContent: u.l }), i, o)); } else { const b = h('button', { textContent: u.l }), a = on => { if (!w.s) window.__app.run(); if (u.hold || on) def.act(w, u.b, on); }; if (u.hold) { b.onpointerdown = e => { b.setPointerCapture(e.pointerId); a(true); }; b.onpointerup = b.onpointercancel = () => a(false); b.onkeydown = e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); a(true); } }; b.onkeyup = () => a(false); } else b.onclick = () => a(true); L.append(b); }
    view.append(h('div', { cls: 'sh2' }, h('strong', { textContent: def.t }), def.say ? h('output') : null, UI3() ? h('button', { cls: 'nr', textContent: 'Aproape', onclick: e => { const v = UI3(); v.near = !v.near; e.target.textContent = v.near ? 'Tot' : 'Aproape'; v.fit(); } }) : null, h('button', { cls: 'stp', textContent: `Pași 0/${w.ok.length}`, onclick: () => { Dock.open('guide'); } })), def.eye ? h('div', { cls: 'eye' }, h('canvas', { width: 120, height: 120, id: 'eye', ariaLabel: 'Ce vede camera' }), L) : L); fitted();
  }
  // pe plăcile de 3,3 V senzorii iau 3,3 V separat, ca ieșirea lor să nu strice pinul; motoarele rămân la 5 V
  function place(d, bd) { if (d.b) return { st: d.st(), code: d.code };
    const e = Circuit.convert({ st: d.st(), code: d.code }, 'uno', bd); if (bd === 'uno') return e; for (const p of e.st.parts) if (['sonar', 'irobs', 'soil'].includes(p.type)) for (const w of e.st.wires) for (const [x, y] of [['a', 'b'], ['b', 'a']]) if (w[x] === `m${p.id}.VCC` && e.st.wires.some(z => z.a === 'uno.5V' || z.b === 'uno.5V')) w[y] = 'uno.3V3'; return e;
  }
  // ultima fotografie, cu acul găsit de program desenat peste ea
  function photo(W, H) { if (!w || !def.photo || !w.built) return null; const c = def.photo(w, W, H); if (c) { w.shot = c; w.shotAt = performance.now(); } return c; }
  function peek(now) { const e = document.getElementById('eye'); if (!e) return; if (!w.s && (!w.shot || now - w.shotAt > 700)) photo(120, 120); if (!w.shot) return; const k = w.shotAt + '|' + w.rd; if (peek.k === k) return; peek.k = k; const c = e.getContext('2d'); c.drawImage(w.shot, 0, 0, 120, 120); if (w.s && w.rd !== undefined) { const a = rad(-135 + w.rd * 27); c.strokeStyle = '#ff3b2f'; c.lineWidth = 3; c.beginPath(); c.moveTo(60, 60); c.lineTo(60 + Math.sin(a) * 30, 60 - Math.cos(a) * 30); c.stroke(); } }
  // legăturile cerute, comparate ca noduri electrice: contează ce e legat, nu prin ce gaură
  function links(st) {
    const q = place(of(st.scene), Circuit.board).st, open = x => ({ ...x, parts: x.parts.map(p => ({ ...p, on: false, ...(p.c ? { c: 'on' in p.c ? { ...p.c, on: 0 } : p.c } : {}) })) }), f = Circuit.nets(open(q)), g = Circuit.nets(open(st)), N = new Map(), add = (net, t, by) => { const k = f(net); if (!N.has(k)) N.set(k, []); if (!N.get(k).some(x => x.t === t)) N.get(k).push({ net, t, by }); };
    const used = new Set(q.wires.flatMap(x => [x.a, x.b])); for (const x of used) if (x.startsWith('uno.')) add(Circuit.find(q, x).net, 'pinul ' + Circuit.find(q, x).label, 0); for (const p of q.parts) { const d = Circuit.DEF[p.type]; if (d.pins) { for (const [n] of d.pins) if (used.has(`m${p.id}.${n}`)) add(Circuit.net(p, n), `${d.n}, ${n}`, 1); } else { const l = Circuit.legs(p), same = q.parts.filter(z => z.type === p.type); [...new Set(l.map(z => f(z.net)))].forEach((k, i) => { const z = l.find(y => f(y.net) === k); add(z.net, `${d.n}${same.length > 1 ? ' ' + (same.indexOf(p) + 1) : ''}, ${(n => n && !/^\d+$/.test(n) ? n : 'piciorul ' + (i + 1))(d.names && d.names[l.indexOf(z)] || { led: ['+', '−'] }[p.type]?.[i])}`, 2); }); } }
    return [...N.values()].filter(l => l.length > 1).map(l => ({ t: l.map(x => x.t), ok: l.every(x => { try { return g(x.net) === g(l[0].net); } catch (e) { return false; } }) }));
  }
  function start(UI, id, bare) {
    const d = of(id); if (d.b) UI.toBoard(d.b); else if (Circuit.BOARDS[Circuit.board].py || ['lilygo', 'esp32cam'].includes(Circuit.board)) UI.toBoard('uno'); const e = place(d, Circuit.board), st = e.st; st.scene = id; if (bare) st.wires = []; else { try { Route.tidy(st); } catch (x) { /* rămân firele libere */ } } w = null; UI.open({ st, code: e.code, name: d.t }); UI.show(UI.phone() ? '3d' : innerWidth > 1100 ? 'both' : '3d'); if (UI.v3) UI.v3.fit(); if (UI.phone()) Dock.close(); if (!bare && (Circuit.board === 'uno' || UI.LOCAL)) UI.run(); else if (d.b && !UI.LOCAL) UI.say('Macheta și camera merg și aici. Programul rulează în aplicația pentru Windows.', 'ok'); if (!UI.phone()) Dock.draw();
  }
  if (typeof Dock !== 'undefined') Dock.add({
    id: 'guide', t: 'Proiecte ghidate în 3D', g: 'Învățare', side: true, circuit() { if (w) Dock.draw(); }, project: () => Dock.draw(), board: () => Dock.draw(),
    open(b, UI) {
      const p = PR(), d = UI.st.scene && of(UI.st.scene);
      if (!d) {
        b.append(h('p', { textContent: 'Fiecare proiect are o machetă 3D pe care circuitul tău o pune în mișcare. Tu schimbi ce se întâmplă în machetă, iar senzorii simt.' }), h('p', {}, h('progress', { max: D.length, value: D.filter(q => p[q.id]).length, ariaLabel: 'Proiecte terminate' }), ` ${D.filter(q => p[q.id]).length} din ${D.length} terminate`));
        for (const q of D) b.append(h('div', { cls: 'gd' }, h('h3', { textContent: q.t + (p[q.id] ? ' ✓' : '') }), h('p', { textContent: q.s }), h('div', { cls: 'row' }, h('button', { cls: 'prim', textContent: 'Deschide montat', onclick: () => start(UI, q.id) }), h('button', { textContent: 'Îl montez eu', onclick: () => start(UI, q.id, true) }), h('span', { textContent: `${q.d} min${q.b ? ', rulează în aplicația pentru Windows' : ''}` })))); return;
      }
      const L = links(UI.st), bad = L.filter(x => !x.ok).length, i = w ? w.ok.indexOf(false) : 0, n = D.indexOf(d); b.append(h('h3', { textContent: d.t }), h('p', { textContent: d.s }), h('h3', { textContent: 'Cum funcționează' }), h('p', { textContent: d.th }), h('h3', { textContent: 'Obiective' }), h('ol', { cls: 'gl' }, ...d.goal.map(([t], j) => h('li', { cls: w && w.ok[j] ? 'ok-t' : j === i ? 'now' : '', textContent: t + (w && w.ok[j] ? ' Gata.' : '') }))));
      if (w && !w.ok.includes(false)) b.append(h('p', { cls: 'ok-t', textContent: 'Ai terminat proiectul. Mai jos sunt idei cu care îl poți duce mai departe.' })); b.append(h('h3', { textContent: 'Legăturile' }), h('p', { textContent: bad ? `Mai ${bad === 1 ? 'e o legătură' : 'sunt ' + bad + ' legături'} de făcut. Contează ce e legat, nu prin ce gaură a plăcii.` : 'Toate legăturile sunt făcute.' }), h('table', {}, ...L.map(x => h('tr', {}, h('td', { cls: x.ok ? 'ok-t' : '', textContent: x.ok ? '✓' : '○' }), h('td', { textContent: x.t.join(' · ') })))));
      if (bad) b.append(h('div', { cls: 'row' }, h('button', { textContent: 'Pune firele în locul meu', onclick: () => start(UI, d.id) }))); b.append(h('h3', { textContent: 'Mai departe' }), h('ul', {}, ...d.more.map(t => h('li', { textContent: t }))), h('div', { cls: 'row' }, D[n + 1] ? h('button', { cls: 'prim', textContent: 'Proiectul următor', onclick: () => start(UI, D[n + 1].id) }) : null, h('button', { textContent: 'Toate proiectele', onclick: () => { UI.snap(); delete UI.st.scene; UI.refresh(); Dock.draw(); } })));
    }
  });
  return { photo, D, of, build, tick, start, links, place, get w() { return w; } };
})();
if (typeof module !== 'undefined') module.exports = Scene;
