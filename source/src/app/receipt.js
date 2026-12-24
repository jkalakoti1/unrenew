/**
 * The receipt in the first screen: a strip of paper that comes out of the printer line by line, bends under its own
 * curl and throws a soft shadow on the counter. The print is drawn on a 2D canvas; WebGL2 bends it. Without WebGL2 the
 * same drawing lies flat.
 */
import { yearAhead } from '../engine/schedule.js';
import { cash, count, date } from './format.js';
import { clamp, easeOut, reduced, tween, watch } from './motion.js';

const W = 640;                       // the paper's width in print dots
const LINE = 46;
const FONT = '"Host Grotesk", system-ui, sans-serif';

function lines(items, today, currency, room) {
  const all = yearAhead(items, today);
  const shown = all.slice(0, room);
  const rest = all.length - shown.length;
  const out = [{ k: 'gap', h: 34 }, { k: 'head', a: 'Next 12 months' }, { k: 'small', a: `from ${date(today, today)}` }, { k: 'rule' }];
  for (const c of shown) out.push({ k: 'row', a: date(c.day, today), b: c.item.name, c: cash(c.cents, currency), pink: c.first });
  if (rest > 0) out.push({ k: 'small', a: `and ${count(rest, 'more charge')}` });
  out.push({ k: 'rule' }, { k: 'sum', a: 'Total', c: cash(all.reduce((n, c) => n + c.cents, 0), currency) }, { k: 'gap', h: 30 });
  return out;
}
const heightOf = (l) => ({ gap: l.h, head: 58, small: 38, rule: 26, row: LINE, sum: 72 })[l.k];

/** Draws the whole print once; returns the canvas and where each line ends. */
function print(items, today, currency, room) {
  const list = lines(items, today, currency, room);
  const height = list.reduce((n, l) => n + heightOf(l), 0);
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = height;
  const g = canvas.getContext('2d');
  g.fillStyle = '#fbfcfa'; g.fillRect(0, 0, W, height);
  g.textBaseline = 'alphabetic';
  if ('fontVariantCaps' in g) g.fontKerning = 'normal';
  const stops = [];
  let y = 0;
  const fit = (t, max) => { let s = t; while (s.length > 2 && g.measureText(s).width > max) s = s.slice(0, -1); return s === t ? t : `${s.trimEnd()}…`; };
  for (const l of list) {
    const h = heightOf(l);
    if (l.k === 'row' && l.pink) { g.fillStyle = '#ffd3df'; g.fillRect(0, y + 2, W, h - 4); g.fillStyle = '#d41f59'; g.fillRect(0, y + 2, 14, h - 4); g.fillRect(W - 14, y + 2, 14, h - 4); }
    g.fillStyle = '#17262f'; g.textAlign = 'left';
    if (l.k === 'head') { g.font = `600 44px ${FONT}`; g.fillText(l.a, 40, y + 44); }
    if (l.k === 'small') { g.font = `400 24px ${FONT}`; g.globalAlpha = 0.72; g.fillText(l.a, 40, y + 26); g.globalAlpha = 1; }
    if (l.k === 'rule') { g.strokeStyle = '#17262f'; g.lineWidth = 2; g.setLineDash([10, 7]); g.globalAlpha = 0.6; g.beginPath(); g.moveTo(40, y + 13); g.lineTo(W - 40, y + 13); g.stroke(); g.globalAlpha = 1; }
    if (l.k === 'row') {
      g.font = `400 26px ${FONT}`; g.fillText(l.a, 40, y + 32);
      g.font = `500 26px ${FONT}`; g.textAlign = 'right'; g.fillText(l.c, W - 40, y + 32);
      const room = W - 80 - 124 - g.measureText(l.c).width - 20;
      g.textAlign = 'left'; g.fillText(fit(l.b, room), 164, y + 32);
    }
    if (l.k === 'sum') { g.font = `600 44px ${FONT}`; g.fillText(l.a, 40, y + 52); g.textAlign = 'right'; g.fillText(l.c, W - 40, y + 52); }
    y += h; stops.push(y);
  }
  return { canvas, height, stops };
}

const VERT = `#version 300 es
in vec2 p; uniform vec4 box; uniform vec2 size; uniform float len, fed, bend, sway, side; uniform vec3 drop;
out vec2 uv; out vec3 n; out float shade;
void main() {
  // s: length of paper above the slot; the bend grows towards the free end
  float s = p.y * fed, k = 0.0, y = 0.0, z = 0.0, a = 0.0; float d = s / 40.0;
  for (int i = 0; i < 40; i++) { float t = (float(i) + 0.5) * d; float free = max(0.0, t - size.y * 0.30) / size.y;
    a = 0.05 + sway * t / size.y + bend * free * free; y += cos(a) * d; z -= sin(a) * d; }
  float x = (p.x - 0.5) * box.x;
  x += side * s * s / size.y * 0.06;
  z += cos((p.x - 0.5) * 3.14159) * box.x * 0.03;
  if (drop.z > 0.0) { float gap = z + size.y * 0.42; x += gap * drop.x; y += gap * drop.y; z = -size.y * 0.42; }
  float w = 1.0 - z / (size.y * 3.2);
  vec2 at = vec2(box.y + x, box.z + y) ;
  vec2 mid = size * vec2(0.5, 0.55);
  at = mid + (at - mid) / w;
  gl_Position = vec4(at / size * 2.0 - 1.0, 0.0, 1.0);
  uv = vec2(p.x, (s + (len - fed)) / len);
  // text runs down the paper: its first line is at the free end
  uv.y = (fed - s) / len;
  n = vec3(-0.16 * sin((p.x - 0.5) * 3.14159), sin(a), cos(a)); shade = s;
}`;
const FRAG = `#version 300 es
precision highp float; in vec2 uv; in vec3 n; in float shade; uniform sampler2D ink; uniform vec3 drop; uniform vec2 light; uniform float len; out vec4 c;
float h(vec2 q) { return fract(sin(dot(q, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  // the torn edge: the cutter leaves small teeth
  float tooth = abs(fract(uv.x * 34.0) - 0.5) * 9.0; if (uv.y * len < tooth) discard;
  if (drop.z > 0.0) { c = vec4(0.0, 0.05, 0.07, 1.0) * drop.z; return; }
  vec3 t = texture(ink, uv).rgb; vec3 N = normalize(n); vec3 L = normalize(vec3(light, 0.95));
  float d = max(0.0, dot(N, L)); float glow = 0.60 + 0.46 * d;
  glow *= 0.80 + 0.20 * smoothstep(0.0, 46.0, shade);
  glow += pow(max(0.0, dot(reflect(-L, N), vec3(0.0, 0.0, 1.0))), 24.0) * 0.05;
  t += (h(floor(uv * vec2(420.0, len * 0.7))) - 0.5) * 0.022;
  c = vec4(min(vec3(1.0), t * glow), 1.0);
}`;

export function createReceipt(root, { onDone } = {}) {
  const canvas = root.querySelector('.receipt');
  const flat = root.querySelector('.receipt-flat');
  let gl = null; let program; let at = {}; let texture; let paper = null; let fed = 0; let job = null; let frame = 0; let seen = false; let born = 0;
  let aim = { x: 0, y: 0 }; const lean = { x: 0, y: 0 }; const SEG = 72; const COL = 12; let vertices = 0;

  function begin() {
    gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: true, powerPreference: 'low-power' });
    if (!gl) return false;
    const make = (type, code) => { const s = gl.createShader(type); gl.shaderSource(s, code); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s)); return s; };
    program = gl.createProgram(); gl.attachShader(program, make(gl.VERTEX_SHADER, VERT)); gl.attachShader(program, make(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return false;
    gl.useProgram(program);
    for (const u of ['box', 'size', 'len', 'fed', 'bend', 'sway', 'side', 'drop', 'light']) at[u] = gl.getUniformLocation(program, u);
    const mesh = [];
    for (let j = 0; j < SEG; j++) for (let i = 0; i < COL; i++) {
      const [a, b, c, d] = [i / COL, (i + 1) / COL, j / SEG, (j + 1) / SEG];
      mesh.push(a, c, b, c, a, d, a, d, b, c, b, d);
    }
    vertices = mesh.length / 2;
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh), gl.STATIC_DRAW);
    const p = gl.getAttribLocation(program, 'p'); gl.enableVertexAttribArray(p); gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    texture = null;
    return true;
  }
  function upload() {
    if (!gl || !paper) return;
    texture ??= gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, paper.canvas);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.generateMipmap(gl.TEXTURE_2D);
  }
  const shape = () => {
    const w = root.clientWidth; const h = root.clientHeight;
    const phone = matchMedia('(max-width: 639px)').matches;
    const wide = Math.min(w * (phone ? 0.74 : 0.6), 420);
    return { w, h, wide, foot: phone ? 42 : 72, mid: w * (phone ? 0.5 : 0.63) };
  };
  /** How many charges the paper has room for in this frame. */
  const roomFor = () => { const { h, wide, foot } = shape(); return Math.min(14, Math.max(3, Math.floor((((h - foot) * 0.86) / (wide / W) - 318) / LINE))); };
  function draw(now = 0) {
    frame = 0;
    if (!gl || !paper || gl.isContextLost()) return;
    const { w, h, wide, foot, mid } = shape();
    const dpr = Math.min(2, devicePixelRatio || 1);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    lean.x += (aim.x - lean.x) * 0.07; lean.y += (aim.y - lean.y) * 0.07;
    const still = reduced();
    const t = still ? 0 : (now - born) / 1000;
    const scale = wide / W;
    gl.uniform2f(at.size, w, h); gl.uniform4f(at.box, wide, mid, foot, 0);
    gl.uniform1f(at.len, paper.height * scale); gl.uniform1f(at.fed, Math.max(0.5, fed * scale));
    gl.uniform1f(at.bend, 1.5); gl.uniform1f(at.sway, 0.10 + Math.sin(t * 0.9) * 0.022 + lean.y * 0.07);
    gl.uniform1f(at.side, Math.sin(t * 0.6) * 0.12 + lean.x * 0.5);
    gl.uniform2f(at.light, -0.35 + lean.x * 0.35, 0.55 - lean.y * 0.25);
    const N = 14;
    for (let i = 0; i < N; i++) { const a = i * 2.399963; const r = 0.05 * Math.sqrt((i + 0.5) / N); gl.uniform3f(at.drop, 0.24 + Math.cos(a) * r, -0.16 + Math.sin(a) * r, 0.055); gl.drawArrays(gl.TRIANGLES, 0, vertices); }
    gl.uniform3f(at.drop, 0, 0, 0); gl.drawArrays(gl.TRIANGLES, 0, vertices);
    root.classList.add('is-drawn');
    if (seen && !still) frame = requestAnimationFrame(draw);
  }
  const ask = () => { if (!frame && gl) frame = requestAnimationFrame(draw); };
  function lay() {                      // no WebGL2: the same print, flat
    flat.replaceChildren(paper.canvas); root.classList.add('is-flat');
  }
  /** Feeds the paper line by line, with the short stop a printer makes after each. */
  function feed() {
    job?.stop();
    if (reduced()) { fed = paper.height; ask(); onDone?.(); return; }
    const { stops, height } = paper; const n = stops.length; const start = fed = 0;
    job = tween(n * 105, (t) => {
      const at_ = t * n; const i = Math.min(n - 1, Math.floor(at_));
      const from = i ? stops[i - 1] : start; const go = clamp((at_ - i) / 0.62);
      fed = t >= 1 ? height : from + (stops[i] - from) * easeOut(go);
      ask();
    }, (t) => t);
    job.done.then((whole) => whole && onDone?.());
  }
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); cancelAnimationFrame(frame); frame = 0; });
  canvas.addEventListener('webglcontextrestored', () => { if (begin()) { upload(); ask(); } });
  let now = null;                      // what is printed, and for how many lines
  addEventListener('resize', () => { if (now && roomFor() !== now.room) { now.room = roomFor(); paper = print(...now.of, now.room); if (ready) { upload(); job?.stop(); fed = paper.height; } else lay(); } ask(); });
  if (matchMedia('(hover: hover)').matches) root.closest('section').addEventListener('pointermove', (e) => { const r = root.getBoundingClientRect(); aim = { x: clamp((e.clientX - r.left) / r.width, -1, 1.2) - 0.5, y: clamp((e.clientY - r.top) / r.height) - 0.5 }; });
  watch(root, { show() { seen = true; ask(); }, hide() { seen = false; } });
  born = performance.now();
  let ready = false;
  try { ready = begin(); } catch (error) { console.error(error); gl = null; }
  let shownAs = '';
  return async (items, today, currency) => {
    const as = JSON.stringify([items.map((i) => [i.name, i.cents, i.cadence, i.anchor, i.dom, i.trial]), today, currency]);
    if (as === shownAs) return;
    shownAs = as;
    try { await Promise.race([Promise.all([document.fonts.load(`400 26px ${FONT}`), document.fonts.load(`600 44px ${FONT}`)]), new Promise((r) => setTimeout(r, 1200))]); } catch { /* the system's face prints as well */ }
    if (as !== shownAs) return;
    now = { of: [items, today, currency], room: roomFor() };
    paper = print(items, today, currency, now.room);
    if (!ready) { lay(); onDone?.(); return; }
    upload(); feed();
  };
}
