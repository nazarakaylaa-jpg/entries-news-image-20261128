// news-image-20261128: "The World in One Day" — a newspaper front page
// summing up Saturday 28 November 2026. Pure procedural TypeScript:
// a 1024x1024 RGB pixel buffer, a hand-drawn 5x7 bitmap font, simple
// vector pictograms, and a from-scratch PNG encoder (node:zlib only).
// No network, no randomness, no dates: both runs are byte-identical.
import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const W = 1024;
const H = 1024;

// ---------- palette ----------
const PAPER: RGB = [248, 244, 232];
const INK: RGB = [20, 20, 20];
const NAVY: RGB = [18, 40, 75];
const NAVY2: RGB = [28, 58, 105];
const RED: RGB = [179, 35, 27];
const GOLD: RGB = [201, 162, 39];
const WHITE: RGB = [255, 253, 245];
const CARD: RGB = [255, 253, 245];
const GREY: RGB = [90, 88, 80];
const SKY: RGB = [214, 232, 244];
const SAND: RGB = [238, 226, 196];
const GREEN: RGB = [46, 110, 68];

type RGB = [number, number, number];

// ---------- pixel buffer ----------
const px = new Uint8Array(W * H * 3);
function fill(c: RGB): void {
  for (let i = 0; i < W * H; i++) {
    px[i * 3] = c[0];
    px[i * 3 + 1] = c[1];
    px[i * 3 + 2] = c[2];
  }
}
function set(x: number, y: number, c: RGB): void {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 3;
  px[i] = c[0];
  px[i + 1] = c[1];
  px[i + 2] = c[2];
}
function rect(x: number, y: number, w: number, h: number, c: RGB): void {
  for (let yy = y; yy < y + h; yy++)
    for (let xx = x; xx < x + w; xx++) set(xx, yy, c);
}
function hline(x0: number, x1: number, y: number, c: RGB): void {
  for (let x = x0; x <= x1; x++) set(x, y, c);
}
function vline(x: number, y0: number, y1: number, c: RGB): void {
  for (let y = y0; y <= y1; y++) set(x, y, c);
}
function line(x0: number, y0: number, x1: number, y1: number, c: RGB): void {
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  let x = x0;
  let y = y0;
  for (;;) {
    set(x, y, c);
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y += sy;
    }
  }
}
function disc(cx: number, cy: number, r: number, c: RGB): void {
  for (let y = cy - r; y <= cy + r; y++)
    for (let x = cx - r; x <= cx + r; x++)
      if ((x - cx) * (x - cx) + (y - cy) * (y - cy) <= r * r) set(x, y, c);
}
function ring(cx: number, cy: number, r: number, c: RGB): void {
  for (let a = 0; a < 360; a += 2) {
    const t = (a * Math.PI) / 180;
    set(Math.round(cx + r * Math.cos(t)), Math.round(cy + r * Math.sin(t)), c);
  }
}
function tri(x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, c: RGB): void {
  const minX = Math.min(x0, x1, x2);
  const maxX = Math.max(x0, x1, x2);
  const minY = Math.min(y0, y1, y2);
  const maxY = Math.max(y0, y1, y2);
  const d = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2);
  for (let y = minY; y <= maxY; y++)
    for (let x = minX; x <= maxX; x++) {
      const a = ((y1 - y2) * (x - x2) + (x2 - x1) * (y - y2)) / d;
      const b = ((y2 - y0) * (x - x2) + (x0 - x2) * (y - y2)) / d;
      const cc = 1 - a - b;
      if (a >= 0 && b >= 0 && cc >= 0) set(x, y, c);
    }
}
// starburst: radiating spikes from a centre
function burst(cx: number, cy: number, r1: number, r2: number, spikes: number, c: RGB): void {
  for (let s = 0; s < spikes; s++) {
    const a = (s * 2 * Math.PI) / spikes;
    line(cx, cy, Math.round(cx + r2 * Math.cos(a)), Math.round(cy + r2 * Math.sin(a)), c);
    const a2 = a + Math.PI / spikes;
    line(cx, cy, Math.round(cx + r1 * Math.cos(a2)), Math.round(cy + r1 * Math.sin(a2)), c);
  }
  disc(cx, cy, Math.round(r1 * 0.45), c);
}

// ---------- 5x7 bitmap font (rows of 5 bits) ----------
const FONT: Record<string, string[]> = {
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  C: ["01110", "10001", "10000", "10000", "10000", "10001", "01110"],
  D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  G: ["01110", "10001", "10000", "10111", "10001", "10001", "01111"],
  H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  I: ["01110", "00100", "00100", "00100", "00100", "00100", "01110"],
  J: ["00111", "00010", "00010", "00010", "00010", "10010", "01100"],
  K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  Q: ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  V: ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
  W: ["10001", "10001", "10001", "10101", "10101", "11011", "10001"],
  X: ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
  Y: ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
  Z: ["11111", "00001", "00010", "00100", "01000", "10000", "11111"],
  "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "2": ["01110", "10001", "00001", "00110", "01000", "10000", "11111"],
  "3": ["11111", "00010", "00100", "00010", "00001", "10001", "01110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  "6": ["00110", "01000", "10000", "11110", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00010", "01100"],
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
  ".": ["00000", "00000", "00000", "00000", "00000", "01100", "01100"],
  ",": ["00000", "00000", "00000", "00000", "01100", "00100", "01000"],
  "'": ["00100", "00100", "01000", "00000", "00000", "00000", "00000"],
  "-": ["00000", "00000", "00000", "01110", "00000", "00000", "00000"],
  ":": ["00000", "01100", "01100", "00000", "01100", "01100", "00000"],
  "/": ["00001", "00010", "00010", "00100", "01000", "01000", "10000"],
  "(": ["00010", "00100", "01000", "01000", "01000", "00100", "00010"],
  ")": ["01000", "00100", "00010", "00010", "00010", "00100", "01000"],
  "&": ["01100", "10010", "10100", "01000", "10101", "10010", "01101"],
  "%": ["11001", "11010", "00010", "00100", "01000", "01011", "10011"],
  "+": ["00000", "00100", "00100", "11111", "00100", "00100", "00000"],
  "!": ["00100", "00100", "00100", "00100", "00100", "00000", "00100"],
  "?": ["01110", "10001", "00001", "00110", "00100", "00000", "00100"],
  "=": ["00000", "00000", "11111", "00000", "11111", "00000", "00000"],
};

function textWidth(s: string, scale: number): number {
  return s.length * 6 * scale - scale;
}
function drawText(x: number, y: number, s: string, scale: number, c: RGB): void {
  let cx = x;
  for (const ch of s.toUpperCase()) {
    const g = FONT[ch] ?? FONT["?"];
    for (let r = 0; r < 7; r++)
      for (let col = 0; col < 5; col++)
        if (g[r][col] === "1") rect(cx + col * scale, y + r * scale, scale, scale, c);
    cx += 6 * scale;
  }
}
function drawCentered(y: number, s: string, scale: number, c: RGB, x0 = 0, x1 = W): void {
  drawText(x0 + Math.floor((x1 - x0 - textWidth(s, scale)) / 2), y, s, scale, c);
}
function wrap(s: string, maxChars: number): string[] {
  const words = s.split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    if (cur === "") cur = w;
    else if (cur.length + 1 + w.length <= maxChars) cur += " " + w;
    else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur !== "") lines.push(cur);
  return lines;
}
function drawPara(x: number, y: number, s: string, scale: number, maxChars: number, c: RGB, maxLines: number): number {
  const lines = wrap(s, maxChars).slice(0, maxLines);
  lines.forEach((ln, i) => drawText(x, y + i * 9 * scale, ln, scale, c));
  return y + lines.length * 9 * scale;
}

// ---------- pictograms (drawn in a 132x150 box at x,y) ----------
function picSchoolBlast(x: number, y: number): void {
  rect(x, y, 132, 150, SAND);
  // school building
  rect(x + 18, y + 78, 96, 52, WHITE);
  rect(x + 14, y + 70, 104, 8, RED);
  tri(x + 14, y + 70, x + 118, y + 70, x + 66, y + 46, NAVY);
  rect(x + 30, y + 96, 16, 34, NAVY);
  rect(x + 58, y + 92, 14, 14, NAVY2);
  rect(x + 84, y + 92, 14, 14, NAVY2);
  // blast burst above roof
  burst(x + 66, y + 30, 10, 26, 10, [232, 120, 20]);
  burst(x + 66, y + 30, 5, 14, 8, GOLD);
  // smoke puffs
  disc(x + 30, y + 22, 9, GREY);
  disc(x + 102, y + 18, 8, GREY);
}
function picBallot(x: number, y: number): void {
  rect(x, y, 132, 150, SKY);
  // ballot box
  rect(x + 30, y + 78, 72, 52, NAVY);
  rect(x + 22, y + 68, 88, 12, RED);
  rect(x + 58, y + 74, 16, 4, WHITE);
  // ballot paper going in, with tick
  rect(x + 44, y + 26, 44, 46, WHITE);
  rect(x + 44, y + 26, 44, 4, NAVY);
  line(x + 52, y + 50, x + 60, y + 60, GREEN);
  line(x + 60, y + 60, x + 80, y + 38, GREEN);
  line(x + 52, y + 51, x + 60, y + 61, GREEN);
  line(x + 60, y + 61, x + 80, y + 39, GREEN);
  // small flags
  line(x + 18, y + 40, x + 18, y + 68, INK);
  tri(x + 18, y + 40, x + 18, y + 52, x + 32, y + 46, RED);
}
function picParliament(x: number, y: number): void {
  rect(x, y, 132, 150, SAND);
  // dome building
  rect(x + 22, y + 96, 88, 34, WHITE);
  for (let i = 0; i < 5; i++) rect(x + 30 + i * 18, y + 104, 8, 26, NAVY2);
  disc(x + 66, y + 92, 26, NAVY);
  rect(x + 38, y + 92, 56, 6, NAVY);
  rect(x + 64, y + 60, 4, 12, GOLD);
  disc(x + 66, y + 58, 4, GOLD);
  // rising sun / new day
  disc(x + 108, y + 24, 12, GOLD);
  for (let a = 0; a < 8; a++) {
    const t = (a * Math.PI) / 4;
    line(x + 108, y + 24, Math.round(x + 108 + 20 * Math.cos(t)), Math.round(y + 24 + 20 * Math.sin(t)), GOLD);
  }
}
function picDrones(x: number, y: number): void {
  rect(x, y, 132, 150, [24, 34, 64]);
  // stars
  const stars: [number, number][] = [[14, 16], [40, 10], [70, 20], [100, 12], [118, 30], [26, 34], [90, 40]];
  for (const [sx, sy] of stars) set(x + sx, y + sy, WHITE);
  // moon
  disc(x + 104, y + 26, 12, GOLD);
  // drones: small quadcopter crosses
  const drones: [number, number, number][] = [[30, 60, 1], [66, 46, 1], [96, 70, 1], [48, 92, 0], [84, 104, 0]];
  for (const [dx, dy, big] of drones) {
    const s = big ? 12 : 8;
    line(x + dx - s, y + dy, x + dx + s, y + dy, WHITE);
    line(x + dx, y + dy - 5, x + dx, y + dy + 5, WHITE);
    disc(x + dx - s, y + dy, 2, RED);
    disc(x + dx + s, y + dy, 2, RED);
  }
  // ceasefire line at bottom
  rect(x + 14, y + 122, 104, 4, GREEN);
}
function picIntercept(x: number, y: number): void {
  rect(x, y, 132, 150, SKY);
  // city skyline
  rect(x + 10, y + 96, 18, 34, NAVY2);
  rect(x + 32, y + 84, 20, 46, NAVY);
  rect(x + 56, y + 100, 16, 30, NAVY2);
  rect(x + 76, y + 90, 18, 40, NAVY);
  rect(x + 98, y + 104, 16, 26, NAVY2);
  // incoming missile trail (red, top right)
  line(x + 122, y + 12, x + 88, y + 48, RED);
  line(x + 122, y + 14, x + 88, y + 50, RED);
  // interceptor burst
  burst(x + 82, y + 54, 8, 22, 10, [232, 120, 20]);
  burst(x + 82, y + 54, 4, 12, 8, GOLD);
}
function picGavel(x: number, y: number): void {
  rect(x, y, 132, 150, SAND);
  // scales of justice
  vline(x + 66, y + 30, y + 108, INK);
  hline(x + 36, x + 96, y + 34, INK);
  line(x + 36, y + 34, x + 30, y + 62, INK);
  line(x + 36, y + 34, x + 42, y + 62, INK);
  line(x + 96, y + 34, x + 90, y + 62, INK);
  line(x + 96, y + 34, x + 102, y + 62, INK);
  tri(x + 22, y + 62, x + 50, y + 62, x + 36, y + 78, GOLD);
  tri(x + 82, y + 62, x + 110, y + 62, x + 96, y + 78, GOLD);
  rect(x + 50, y + 108, 32, 6, INK);
}

// ---------- story panels ----------
type Story = {
  kicker: string;
  headline: string;
  body: string;
  accent: RGB;
  pic: (x: number, y: number) => void;
};
const STORIES: Story[] = [
  {
    kicker: "KUNAR, AFGHANISTAN",
    headline: "BLAST BESIDE SCHOOL KILLS 7",
    body: "Explosion at a mining depot next to a middle school in Asadabad kills seven pupils and injures about 100.",
    accent: RED,
    pic: picSchoolBlast,
  },
  {
    kicker: "TAIWAN",
    headline: "TAIWAN VOTES AS CHINA WATCHES",
    body: "Voters choose mayors in 22 cities and decide on nuclear power as 33 Chinese warplanes circle the island.",
    accent: NAVY2,
    pic: picBallot,
  },
  {
    kicker: "VICTORIA, AUSTRALIA",
    headline: "LABOR LOSES AFTER 12 YEARS",
    body: "Liberal Jess Wilson is set to become Victoria's first popularly elected woman premier after Labor's defeat.",
    accent: GREEN,
    pic: picParliament,
  },
  {
    kicker: "UKRAINE WAR",
    headline: "RECORD DRONE NIGHT OVER KYIV",
    body: "Russia says it downed 1,246 Ukrainian drones overnight. Kyiv offers a Black Sea ceasefire for grain ships.",
    accent: NAVY2,
    pic: picDrones,
  },
  {
    kicker: "RIYADH, SAUDI ARABIA",
    headline: "MISSILE SHOT DOWN OVER RIYADH",
    body: "Saudi defences destroy a Houthi cruise missile aimed at the capital, the third such weapon in 72 hours.",
    accent: RED,
    pic: picIntercept,
  },
  {
    kicker: "KENYA",
    headline: "CULT CHIEF GUILTY OF 123",
    body: "Paul Mackenzie is convicted of manslaughter after telling followers in Shakahola forest to fast to death.",
    accent: [120, 72, 20],
    pic: picGavel,
  },
];

function drawPanel(px0: number, py0: number, s: Story): void {
  const PW = 480;
  const PH = 218;
  rect(px0, py0, PW, PH, CARD);
  // border
  rect(px0, py0, PW, 2, INK);
  rect(px0, py0 + PH - 2, PW, 2, INK);
  rect(px0, py0, 2, PH, INK);
  rect(px0 + PW - 2, py0, 2, PH, INK);
  // accent bar
  rect(px0 + 2, py0 + 2, PW - 4, 8, s.accent);
  // kicker
  drawText(px0 + 14, py0 + 18, s.kicker, 2, RED);
  // pictogram
  s.pic(px0 + 14, py0 + 44);
  // headline + body, right of pictogram
  const tx = px0 + 162;
  const tw = PW - 162 - 14; // 304
  const headLines = wrap(s.headline, Math.floor(tw / (6 * 3))).slice(0, 2);
  headLines.forEach((ln, i) => drawText(tx, py0 + 44 + i * 27, ln, 3, INK));
  const bodyY = py0 + 44 + headLines.length * 27 + 6;
  drawPara(tx, bodyY, s.body, 2, Math.floor(tw / 12), INK, 5);
}

// ---------- PNG encoder (deterministic) ----------
const CRC_TABLE: number[] = (() => {
  const t: number[] = [];
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td), 0);
  return Buffer.concat([len, td, crc]);
}
function encodePng(): Buffer {
  const raw = Buffer.alloc(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 3)] = 0;
    raw.set(px.subarray(y * W * 3, (y + 1) * W * 3), y * (1 + W * 3) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---------- compose ----------
function main(): void {
  fill(PAPER);
  // masthead
  rect(0, 0, W, 168, NAVY);
  rect(0, 164, W, 4, GOLD);
  drawCentered(16, "THE WORLD IN ONE DAY", 6, WHITE);
  drawCentered(72, "SATURDAY 28 NOVEMBER 2026", 5, GOLD);
  drawCentered(118, "SIX STORIES THAT DEFINED THE DAY", 2, [200, 210, 230]);
  // thin rule + standfirst
  hline(24, W - 24, 186, INK);
  drawCentered(192, "FROM KUNAR TO TAIPEI, KYIV TO MELBOURNE", 2, RED);
  // grid
  const gx = 24;
  const gy = 212;
  STORIES.forEach((s, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    drawPanel(gx + col * (480 + 16), gy + row * (218 + 12), s);
  });
  // footer
  const fy = 906;
  rect(0, fy, W, H - fy, NAVY);
  rect(0, fy, W, 4, GOLD);
  drawText(24, fy + 16, "ALSO TODAY", 3, GOLD);
  drawText(24, fy + 48, "GAZA: STRIKE KILLS TWO MSF STAFF", 2, WHITE);
  drawText(24, fy + 70, "MYANMAR: WEDDING STRIKE KILLS 20", 2, WHITE);
  drawText(540, fy + 48, "SPAIN VOTES SUNDAY, RIGHT AHEAD", 2, WHITE);
  drawText(540, fy + 70, "MARKETS REBOUND: S&P 500 +1.6%", 2, WHITE);
  drawText(540, fy + 16, "UGANDA: FIRST MRNA EBOLA TRIAL", 2, GOLD);

  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "out";
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, "entry.png"), encodePng());
}
main();
