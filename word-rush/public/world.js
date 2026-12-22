// 3D-Welt: Sujets, Figuren, Hindernisse. Alles wird aus einfachen Formen gebaut, es braucht keine Bilddateien.
import * as THREE from 'three';
import { LANES, rng, shuffle, comeAt } from './core.js';

// Die Strecke wölbt sich in der Ferne nach unten
THREE.ShaderChunk.project_vertex = THREE.ShaderChunk.project_vertex.replace('gl_Position = projectionMatrix * mvPosition;',
  'mvPosition.y -= mvPosition.z * mvPosition.z * 0.0011;\ngl_Position = projectionMatrix * mvPosition;');

const FAR = 135, TRACK_W = 8.2;
export const COLORS = ['#e4313b', '#1c7ed6', '#f59f00', '#2f9e44', '#9c36b5', '#e8590c', '#0c8599', '#d6336c'];
export const LANE_COLORS = ['#1c7ed6', '#e8890c', '#9c36b5'];

// ---------- Baukasten ----------
const lit = new THREE.MeshLambertMaterial({ vertexColors: true });
const glow = new THREE.MeshBasicMaterial({ vertexColors: true });
const ghostMat = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.42, depthWrite: false });
const shadowMat = new THREE.MeshBasicMaterial({ color: '#0b1d3a', transparent: true, opacity: 0.24, depthWrite: false });

const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (a, b, h, n = 10) => new THREE.CylinderGeometry(a, b, h, n);
const ball = (r, n = 12) => new THREE.SphereGeometry(r, n, Math.ceil(n * 0.7));
const cone = (r, h, n = 8) => new THREE.ConeGeometry(r, h, n);
const pill = (r, h, n = 10) => new THREE.CapsuleGeometry(r, h, 4, n);
function roof(w, h, d) { // Satteldach
  const s = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, h)]);
  return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }).translate(0, 0, -d / 2);
}
/** Teile [Form, Farbe, x, y, z, {rx, ry, rz, glow}] zu einer einzigen Form verschmelzen */
function merge(parts) {
  const pos = [], nor = [], col = [], c = new THREE.Color(), e = new THREE.Euler(), m = new THREE.Matrix4();
  for (const [g0, color, x = 0, y = 0, z = 0, o = {}] of parts) {
    const g = g0.index ? g0.toNonIndexed() : g0.clone();
    g.applyMatrix4(m.makeRotationFromEuler(e.set(o.rx || 0, o.ry || 0, o.rz || 0)).setPosition(x, y, z));
    pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); c.set(color);
    for (let i = 0; i < g.attributes.position.count; i++) col.push(c.r, c.g, c.b);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return out;
}
const cache = new Map();
/** Fertiges Modell; dieselbe Form wird beliebig oft wiederverwendet */
function model(key, make, shadow) {
  if (!cache.has(key)) {
    const p = make();
    cache.set(key, [p.filter(x => !x[5]?.glow), p.filter(x => x[5]?.glow)].map(x => (x.length ? merge(x) : null)));
  }
  const g = new THREE.Group(), [a, b] = cache.get(key);
  if (a) g.add(new THREE.Mesh(a, lit));
  if (b) g.add(new THREE.Mesh(b, glow));
  if (shadow) { const s = new THREE.Mesh(new THREE.PlaneGeometry(...shadow), shadowMat); s.rotation.x = -Math.PI / 2; s.position.y = 0.03; g.add(s); g.userData.own = s.geometry; }
  return g;
}
const G = { glow: 1 };

// ---------- Sujets ----------
const fir = (h, snow = true) => () => {
  const p = [[cyl(0.22, 0.3, 1), '#6b4a32', 0, 0.5]];
  for (let i = 0; i < 4; i++) {
    const r = 1.9 - i * 0.4, y = 1.5 + i * h;
    p.push([cone(r, 1.9, 9), i % 2 ? '#1f6b52' : '#1a5c48', 0, y]);
    if (snow) p.push([cone(r * 0.74, 1.35, 9), '#f7fbff', 0, y + 0.36]);
  }
  return p;
};
const chalet = (wall, dark) => () => {
  const p = [[box(5, 1.2, 4.6), '#b9bec9', 0, 0.6], [box(5, 2.8, 4.6), wall, 0, 2.6],
    [roof(5, 2.1, 4.6), wall, 0, 4], [roof(7, 2.7, 5.8), '#ffffff', 0, 4.1], [roof(6.4, 2.2, 5.9), dark, 0, 3.9],
    [box(0.7, 1.7, 0.7), '#8c5a4a', 1.4, 6, -0.6], [box(0.9, 0.25, 0.9), '#ffffff', 1.4, 6.95, -0.6], [box(5.3, 0.16, 0.9), dark, 0, 2.4, 2.6]];
  for (let i = -2; i <= 2; i++) p.push([box(0.12, 0.6, 0.12), dark, i * 1.15, 2.75, 3]);
  for (const x of [-1.4, 1.4]) p.push([box(1.1, 1.1, 0.1), dark, x, 3.4, 2.31], [box(0.86, 0.86, 0.12), '#ffd66b', x, 3.4, 2.33, G]);
  for (const s of [-1, 1]) for (const z of [-1.1, 1.1]) p.push([box(0.12, 0.9, 0.9), '#ffd66b', s * 2.5, 3, z, G]);
  p.push([box(0.9, 1.5, 0.1), dark, 0, 1.2, 2.33]);
  return p;
};
const lamp = (pole, light, top) => () => [[cyl(0.09, 0.13, 3.6), pole, 0, 1.8], [box(0.55, 0.12, 0.55), pole, 0, 3.6], [box(0.4, 0.55, 0.4), light, 0, 3.95, 0, G], [cone(0.5, 0.4, 4), top, 0, 4.4, 0, { ry: 0.785 }]];
const tower = (w, h, wall, win) => () => {
  const p = [[box(w, h, 6), wall, 0, h / 2], [box(w + 0.4, 0.5, 6.4), '#2e3350', 0, h], [box(1.4, 1.4, 1.4), '#4b5170', 0.6, h + 0.8]], r = rng(Math.round(w * 7 + h));
  for (let y = 1.8; y < h - 1; y += 1.9) {
    for (let x = -w / 2 + 1; x < w / 2 - 0.5; x += 1.5) p.push([box(0.8, 1.05, 0.1), r() < 0.55 ? win : '#46507c', x, y, 3.01, r() < 0.9 ? G : {}]);
    for (const s of [-1, 1]) for (let z = -2; z <= 2; z += 1.6) p.push([box(0.1, 1.05, 0.85), r() < 0.55 ? win : '#46507c', s * (w / 2 + 0.01), y, z, G]);
  }
  p.push([box(w + 0.1, 0.35, 0.9), '#ff5d73', 0, 1.1, 3.2]);
  return p;
};
const palm = () => {
  const p = [];
  for (let i = 0; i < 7; i++) p.push([cyl(0.2, 0.27, 0.95), i % 2 ? '#a9744a' : '#96633c', 0.03 * i * i, 0.45 + i * 0.82, 0, { rz: -0.05 * i }]);
  for (let i = 0; i < 9; i++) { // Blätter: flache Keile, die vom Stamm nach aussen hängen
    const a = i * Math.PI * 2 / 9, leaf = new THREE.ConeGeometry(0.62, 3.1, 4).scale(1, 1, 0.16).rotateX(Math.PI / 2).translate(0, 0, 1.45).rotateX(i % 2 ? 0.42 : 0.12).rotateY(a);
    p.push([leaf, i % 2 ? '#2b9e57' : '#1f8447', 1.2, 6]);
  }
  p.push([ball(0.26), '#6e4527', 1.2, 5.7, 0.3], [ball(0.26), '#6e4527', 1.7, 5.7, -0.2]);
  return p;
};
const planet = (c1, c2, r) => () => [[ball(r, 22), c1, 0, r + 3], [new THREE.TorusGeometry(r * 1.6, r * 0.13, 6, 34), c2, 0, r + 3, 0, { rx: 1.25, ry: 0.35 }]];
const crystal = c => () => [[cone(0.8, 4, 5), c, 0, 2, 0, G], [cone(0.55, 2.7, 5), '#c4f3ff', 0.9, 1.2, 0.2, { rz: -0.4, glow: 1 }], [cone(0.5, 2.3, 5), c, -0.8, 1, 0.4, { rz: 0.45, glow: 1 }], [cyl(1.7, 2, 0.4), '#3a2f66', 0, 0.2]];
const stripes = (w, y, z, a, b, h = 0.42) => Array.from({ length: 6 }, (_, i) => [box(w / 6, h, 0.16), i % 2 ? a : b, -w / 2 + (i + 0.5) * w / 6, y, z]);
/** Lange Hindernisse: Front zeigt zur Spielfigur (+z), Körper reicht nach hinten (−z) */
const train = (c, c2, nose) => () => {
  const p = [[box(2.1, 2.5, 6.6), c, 0, 1.75, -3.5], [box(1.8, 0.35, 6.4), '#e9edf5', 0, 3.1, -3.5], [box(2.14, 0.4, 6.62), c2, 0, 1.25, -3.5], [box(1.9, 0.6, 6), '#262b3f', 0, 0.35, -3.5],
    [box(1.6, 0.95, 0.1), '#24314f', 0, 2.25, -0.16], [box(1.4, 0.75, 0.1), '#7fd1ff', 0, 2.27, -0.12, G], [box(2, 0.35, 0.3), nose, 0, 0.75, -0.1]];
  for (const s of [-1, 1]) { p.push([cyl(0.19, 0.19, 0.12, 12), '#fff3b0', s * 0.72, 1.25, -0.1, { rx: 1.57, glow: 1 }]); for (let z = -1.5; z > -6.5; z -= 1.5) p.push([box(0.05, 0.75, 1), '#7fd1ff', s * 1.06, 2.2, z, G]); }
  return p;
};
const groomer = () => { // Pistenfahrzeug
  const p = [[box(1.7, 0.9, 4.4), '#d92b35', 0, 1.15, -3.2], [box(1.6, 1.35, 1.9), '#d92b35', 0, 2.2, -2.2], [box(1.7, 0.16, 2.1), '#f7fbff', 0, 2.95, -2.2], [box(1.4, 0.85, 0.1), '#8fdcff', 0, 2.3, -1.23, G],
    [box(2.2, 1, 0.22), '#ffc629', 0, 0.62, -0.25, { rx: -0.18 }], [box(2.2, 0.16, 0.5), '#30384f', 0, 0.16, -0.3], [box(1.7, 0.7, 0.5), '#30384f', 0, 0.9, -0.75], [box(1.9, 0.35, 1), '#30384f', 0, 0.5, -6],
    [cyl(0.13, 0.13, 0.28), '#ff9f1c', 0.5, 3.15, -2.2, G], [cyl(0.13, 0.13, 0.28), '#ff9f1c', -0.5, 3.15, -2.2, G]];
  for (const s of [-1, 1]) { p.push([box(0.5, 0.85, 4.8), '#262c3d', s * 0.92, 0.5, -3.2], [box(0.07, 0.6, 0.95), '#8fdcff', s * 0.8, 2.3, -2.2, G], [cyl(0.16, 0.16, 0.1, 12), '#fff3b0', s * 0.6, 1.5, -0.98, { rx: 1.57, glow: 1 }]);
    for (let z = -1; z > -5.6; z -= 0.6) p.push([box(0.56, 0.1, 0.18), '#5a6480', s * 0.92, 0.95, z]); }
  return p;
};
const hut = () => { const p = [[box(2.1, 0.3, 6.4), '#8a5b36', 0, 0.15, -3.4], [box(2, 2.1, 6.2), '#ffe3a8', 0, 1.35, -3.4], [roof(2.6, 1.1, 6.8), '#ff6b57', 0, 2.4, -3.4], [box(0.9, 1.5, 0.1), '#1aa6a6', 0, 1.05, -0.27]];
  for (let z = -1; z > -6.3; z -= 1) p.push([box(2.04, 2.1, 0.4), '#1fb5b0', 0, 1.36, z]); return p; };
const rocket = () => [[cyl(1, 1, 5, 14), '#eef1fb', 0, 1.3, -4, { rx: 1.57 }], [cone(1, 1.9, 14), '#ff4f7b', 0, 1.3, -0.95, { rx: 1.57 }], [cyl(1.03, 1.03, 0.5, 14), '#7b5cff', 0, 1.3, -2.4, { rx: 1.57 }],
  [cyl(0.7, 1, 0.8, 12), '#5a5f86', 0, 1.3, -6.8, { rx: -1.57 }], [box(0.18, 1.6, 1.6), '#ff4f7b', 0, 2.6, -5.8], [box(2.6, 0.18, 1.6), '#ff4f7b', 0, 1.3, -5.8], [ball(0.42), '#66e8ff', 0, 2.15, -3.4, G], [box(1.4, 0.4, 4), '#3a3560', 0, 0.2, -4]];
const lowBar = (a, b, leg, top) => () => [...stripes(2.1, 0.66, 0, a, b), [box(0.16, 0.85, 0.5), leg, -0.85, 0.42], [box(0.16, 0.85, 0.5), leg, 0.85, 0.42], ...(top ? [[box(2.16, 0.12, 0.3), top, 0, 0.92]] : [])];
const highBar = (a, b, leg, top) => () => [[cyl(0.1, 0.12, 3), leg, -1.08, 1.5], [cyl(0.1, 0.12, 3), leg, 1.08, 1.5], ...stripes(2.2, 1.6, 0, a, b, 0.62), ...stripes(2.2, 2.2, 0, b, a, 0.62), [box(2.4, 0.16, 0.34), top, 0, 2.62]];

/** Entgegenkommendes: rollende Kugel mit Flecken (Mittelpunkt bei 0) oder Draisine */
const roller = (c, spots, r2 = 0.42) => () => { const p = [[ball(1.12, 18), c]]; for (let i = 0; i < 16; i++) { const y = 1 - (i + 0.5) / 8, a = i * 2.4, q = Math.sqrt(1 - y * y); p.push([ball(r2, 8), spots[i % spots.length], q * Math.cos(a) * 0.85, y * 0.85, q * Math.sin(a) * 0.85]); } return p; };
const cart = () => { const p = [[box(2.1, 0.4, 2.2), '#262b3f', 0, 0.45, -1.1], [box(2, 1.5, 2), '#e4313b', 0, 1.35, -1.1], [box(2.2, 0.2, 2.3), '#ffffff', 0, 2.2, -1.1], [box(1.5, 0.6, 0.1), '#7fd1ff', 0, 1.65, -0.06, G], [cyl(0.2, 0.2, 0.3), '#ff9f1c', 0, 2.45, -1.1, G]]; for (const s of [-1, 1]) p.push([cyl(0.22, 0.22, 0.12, 12), '#fff3b0', s * 0.65, 0.95, -0.05, { rx: 1.57, glow: 1 }]); return p; };
/** Warnpfeile am Boden vor dem Hindernis */
const arrows = () => [1.8, 3.2, 4.6].flatMap(z => [-1, 1].map(s => [box(0.95, 0.03, 0.3), '#ff3b30', s * 0.34, 0.05, z, { ry: s * 0.75, glow: 1 }]));

const THEME = {
  winter: {
    sky: ['#3f86d8', '#9ccdf2', '#ffe9d6'], fog: '#dcebfa', ground: '#f3f8ff', sun: '#fff1dc', hemi: ['#e8f3ff', '#b9cbe6'], light: [2.1, 2.0], edge: '#ffffff',
    track(c) { c.fillStyle = '#d3e3f5'; c.fillRect(0, 0, 512, 512); c.fillStyle = '#e4effb'; for (let x = 0; x < 512; x += 16) c.fillRect(x, 0, 8, 512); c.fillStyle = '#b5cce8'; for (const x of [171, 341]) for (let y = 0; y < 512; y += 128) c.fillRect(x - 5, y, 10, 72); },
    props: [['fir1', fir(1.05), 5], ['fir2', fir(1.3), 4], ['chalet1', chalet('#a5673f', '#5d3824'), 2], ['chalet2', chalet('#c98a55', '#7a4427'), 2],
      ['snowman', () => [[ball(0.95), '#ffffff', 0, 0.8], [ball(0.68), '#ffffff', 0, 2], [ball(0.48), '#ffffff', 0, 2.95], [cone(0.1, 0.6), '#ff8a1f', 0, 2.95, 0.65, { rx: 1.57 }], [cyl(0.36, 0.36, 0.6), '#27304a', 0, 3.6], [cyl(0.6, 0.6, 0.08), '#27304a', 0, 3.32], [new THREE.TorusGeometry(0.5, 0.13, 6, 14), '#e4313b', 0, 2.5, 0, { rx: 1.57 }], [ball(0.07, 6), '#27304a', -0.17, 3.08, 0.43], [ball(0.07, 6), '#27304a', 0.17, 3.08, 0.43]], 2]],
    near: ['lampw', lamp('#39415c', '#ffd66b', '#ffffff')], block: groomer, low: lowBar('#e4313b', '#ffffff', '#7c4a2d', '#ffffff'), high: highBar('#1c7ed6', '#ffffff', '#7c4a2d', '#ffffff'),
    fall: ['#ffffff', 420, 3.2], hat: 'bobble', come: roller('#ffffff', ['#c4d9f0', '#e6f0fb']),
    far(c, w, h, y) { ridge(c, w, y, h * 0.3, '#8fb4de', 3, '#eef6ff'); ridge(c, w, y + h * 0.02, h * 0.19, '#b3cdea', 8, '#ffffff'); hills(c, w, h, y + h * 0.01, '#dfecfa', 5); },
  },
  stadt: {
    sky: ['#3b2f7a', '#e0608a', '#ffc27a'], fog: '#f0a088', ground: '#6d6580', sun: '#ffd2a1', hemi: ['#ffd9c9', '#7c6fa0'], light: [2.2, 1.9], edge: '#c9bfd2',
    track(c) { c.fillStyle = '#5b5468'; c.fillRect(0, 0, 512, 512); const r = rng(4); for (let i = 0; i < 700; i++) { c.fillStyle = r() < 0.5 ? '#6d667b' : '#4c4659'; c.fillRect(r() * 512, r() * 512, 7, 7); }
      for (let l = 0; l < 3; l++) { const m = 256 + (l - 1) * 150; c.fillStyle = '#8a5a41'; for (let y = 8; y < 512; y += 64) c.fillRect(m - 58, y, 116, 24); c.fillStyle = '#dfe3ee'; c.fillRect(m - 40, 0, 9, 512); c.fillRect(m + 31, 0, 9, 512); } },
    props: [['t1', tower(7, 13, '#6a5fa8', '#ffe08a'), 3], ['t2', tower(6, 18, '#3f4a86', '#ffd36b'), 3], ['t3', tower(8, 9.5, '#c75f6b', '#fff0b8'), 3], ['t4', tower(6.5, 15, '#2f7f95', '#ffe9a0'), 2],
      ['tree', () => [[cyl(0.2, 0.28, 2), '#6b4a32', 0, 1], [ball(1.4, 9), '#3f9b5c', 0, 3], [ball(1, 9), '#4db36c', 0.8, 3.7, 0.3], [ball(0.9, 9), '#368a50', -0.8, 3.5]], 2]],
    near: ['lampc', lamp('#2a2742', '#fff0b0', '#2a2742')], block: train('#1fa38a', '#ffc629', '#ffc629'), low: lowBar('#ff5d3a', '#ffffff', '#39344e'), high: highBar('#ffc629', '#2b2840', '#39344e', '#39344e'), hat: 'cap', come: cart, slides: true,
    far(c, w, h, y) { sunDisc(c, w * 0.68, y - h * 0.12, h * 0.09, '#fff1c4'); skyline(c, w, y + h * 0.02, h * 0.24, '#a85090', 5); skyline(c, w, y + h * 0.04, h * 0.15, '#7d4488', 9); c.fillStyle = '#7d4488'; c.fillRect(0, y + h * 0.03, w, h); },
  },
  strand: {
    sky: ['#0f9bd7', '#6fd3f2', '#fff3cf'], fog: '#cdf0f2', ground: '#f7dea0', sun: '#fff6d8', hemi: ['#ffffff', '#e8c98a'], light: [2.1, 2.1], edge: '#fff4d2',
    track(c) { c.fillStyle = '#c98e58'; c.fillRect(0, 0, 512, 512); for (let y = 0; y < 512; y += 64) { c.fillStyle = (y / 64) % 2 ? '#d49c66' : '#dca873'; c.fillRect(0, y + 4, 512, 56); } c.fillStyle = '#fff1cf'; for (const x of [171, 341]) for (let y = 0; y < 512; y += 128) c.fillRect(x - 4, y + 20, 8, 72); },
    props: [['palm', palm, 6], ['umbrella', () => [[cyl(0.07, 0.07, 3), '#ffffff', 0, 1.5], ...Array.from({ length: 8 }, (_, i) => [new THREE.ConeGeometry(1.9, 0.9, 3, 1, false, i * Math.PI / 4, Math.PI / 4), i % 2 ? '#ff5a4f' : '#ffffff', 0, 3.1]), [box(1, 0.2, 2.2), '#1fb5b0', 1.9, 0.4]], 3], ['bhut', () => hut().map(p => [p[0], p[1], p[2] || 0, p[3], (p[4] || 0) + 3, p[5]]), 2],
      ['rock', () => [[ball(1.4, 7), '#a99a86', 0, 0.5], [ball(0.9, 6), '#bfb09a', 1.3, 0.35, 0.4], [ball(0.6, 6), '#978872', -1.2, 0.3, 0.5]], 2]],
    near: ['torch', () => [[cyl(0.07, 0.1, 2.4), '#8a5b36', 0, 1.2], [cyl(0.22, 0.12, 0.4), '#6e4527', 0, 2.5], [cone(0.2, 0.7), '#ff9d2e', 0, 3, 0, G]]], block: hut, low: lowBar('#ff5a4f', '#ffffff', '#8a5b36'), high: highBar('#1fb5b0', '#ffffff', '#8a5b36', '#ffe3a8'), hat: 'sun', come: roller('#ffffff', ['#ff5a4f', '#ffc629', '#1c7ed6'], 0.5),
    far(c, w, h, y) { sunDisc(c, w * 0.3, y - h * 0.24, h * 0.07, '#ffffff'); cloud(c, w * 0.7, y - h * 0.25, h * 0.06); cloud(c, w * 0.15, y - h * 0.33, h * 0.045); c.fillStyle = '#17a9c4'; c.fillRect(0, y - h * 0.045, w, h); c.fillStyle = '#4fc9d6'; c.fillRect(0, y + h * 0.012, w, h); hills(c, w * 0.42, h, y - h * 0.035, '#3aa67c', 2, y - h * 0.045); },
  },
  weltraum: {
    sky: ['#0d0b2e', '#38207a', '#b04fc0'], fog: '#5a2f94', ground: '#40296f', sun: '#d9ccff', hemi: ['#b9b4ff', '#6a3fa0'], light: [2.3, 1.8], edge: '#66e8ff',
    track(c) { c.fillStyle = '#26214d'; c.fillRect(0, 0, 512, 512); c.fillStyle = '#322b63'; for (let y = 0; y < 512; y += 128) for (let x = 0; x < 3; x++) c.fillRect(x * 171 + 8, y + 6, 155, 116); c.fillStyle = '#66e8ff'; for (const x of [171, 341]) c.fillRect(x - 3, 0, 6, 512); },
    props: [['cry1', crystal('#58d7ff'), 4], ['cry2', crystal('#ff6fd0'), 4], ['pl1', planet('#ff9a5c', '#ffd9a0', 2.2), 1], ['pl2', planet('#4fd1a5', '#c8fff0', 1.6), 1],
      ['dome', () => [[cyl(2.7, 3, 0.8, 16), '#8b86b8', 0, 0.4], [new THREE.SphereGeometry(2.4, 16, 8, 0, 6.283, 0, 1.57), '#8fe9ff', 0, 0.8, 0, G], [cyl(0.07, 0.07, 2.6), '#e6e6ff', 2.2, 2, 0], [ball(0.24), '#ff4f7b', 2.2, 3.4, 0, G]], 2]],
    near: ['beacon', () => [[cyl(0.12, 0.3, 1.5), '#8b86b8', 0, 0.75], [ball(0.34), '#ffd84d', 0, 1.75, 0, G]]], block: rocket, low: lowBar('#ff4f7b', '#fff0f6', '#8b86b8'), high: highBar('#7b5cff', '#66e8ff', '#8b86b8', '#e6e6ff'), hat: 'helmet', come: roller('#8d7a9c', ['#6d5b80', '#ff8a4c', '#a593b5'], 0.44),
    fall: ['#dfe6ff', 260, 0], stars: true,
    far(c, w, h, y) { const r = rng(9); for (let i = 0; i < 260; i++) { c.globalAlpha = 0.3 + r() * 0.7; c.fillStyle = '#fff'; const s = 1 + r() * 2.4; c.fillRect(r() * w, r() * y, s, s); } c.globalAlpha = 1; sunDisc(c, w * 0.76, y - h * 0.27, h * 0.1, '#ffb27a', 0.12); c.fillStyle = '#e88b5e'; c.beginPath(); c.ellipse(w * 0.76, y - h * 0.27, h * 0.19, h * 0.018, -0.3, 0, 7); c.fill(); ridge(c, w, y + h * 0.03, h * 0.13, '#6b369f', 6); hills(c, w, h, y + h * 0.03, '#4c2a80', 4); },
  },
};
// gemalter Horizont
function ridge(c, w, y, h, color, seed, snow) {
  const r = rng(seed), pts = []; for (let x = -0.05; x < 1.1; x += 0.055 + r() * 0.05) pts.push([x * w, y - h * (pts.length % 2 ? 0.62 + r() * 0.38 : 0.2 + r() * 0.25)]);
  c.fillStyle = color; c.beginPath(); c.moveTo(0, y * 3); for (const p of pts) c.lineTo(...p); c.lineTo(w, y * 3); c.fill();
  if (snow) { c.fillStyle = snow; pts.forEach((p, i) => { const a = pts[i - 1], b = pts[i + 1]; if (i % 2 && a && b) { const f = 0.45, L = [p[0] + (a[0] - p[0]) * f, p[1] + (a[1] - p[1]) * f], R = [p[0] + (b[0] - p[0]) * f, p[1] + (b[1] - p[1]) * f]; c.beginPath(); c.moveTo(...p); c.lineTo(...R); c.lineTo((p[0] + R[0]) / 2, R[1] - h * 0.05); c.lineTo(p[0], Math.max(L[1], R[1]) + h * 0.05); c.lineTo((p[0] + L[0]) / 2, L[1] - h * 0.05); c.lineTo(...L); c.fill(); } }); }
}
function hills(c, w, h, y, color, n, bottom = h) { c.fillStyle = color; c.beginPath(); c.moveTo(0, bottom); for (let i = 0; i <= n; i++) c.quadraticCurveTo((i + 0.25) * w / n, y - h * (i % 2 ? 0.03 : 0.07), Math.min(w, (i + 0.75) * w / n), y); c.lineTo(w, bottom); c.fill(); }
function skyline(c, w, y, h, color, seed) { const r = rng(seed); c.fillStyle = color; for (let x = 0; x < w;) { const b = w * (0.02 + r() * 0.035), t = h * (0.35 + r() * 0.65); c.fillRect(x, y - t, b + 1, t * 2); if (r() < 0.3) c.fillRect(x + b / 2 - 1, y - t - h * 0.15, 3, h * 0.2); x += b; } }
function sunDisc(c, x, y, r, color, halo = 0.25) { c.fillStyle = color; for (const [k, a] of [[2, halo], [1.45, halo], [1, 1]]) { c.globalAlpha = a; c.beginPath(); c.arc(x, y, r * k, 0, 7); c.fill(); } c.globalAlpha = 1; }
function cloud(c, x, y, r) { c.fillStyle = '#ffffffe6'; for (const [a, b, s] of [[-1.3, 0.2, 0.7], [0, 0, 1], [1.2, 0.25, 0.75], [2, 0.45, 0.5], [-2, 0.45, 0.5]]) { c.beginPath(); c.arc(x + a * r, y + b * r, s * r, 0, 7); c.fill(); } }

// ---------- Spielfigur ----------
const shade = (hex, f) => '#' + new THREE.Color(hex).multiplyScalar(f).getHexString();
export class Runner {
  constructor(look = 0, hat = 'bobble', ghost = false) {
    const c = COLORS[look % 8], d = shade(c, 0.55), skin = ['#f2c29b', '#c98d62', '#8d5a3b', '#ffd9b8'][look % 4], hair = ['#5a3522', '#2b2230', '#1f1a22', '#c98a3a'][look % 4];
    const accent = COLORS[(look + 2) % 8], mat = ghost ? ghostMat : lit;
    const mk = (p, y = 0, x = 0) => { const g = new THREE.Group(), m = new THREE.Mesh(merge(p), mat); g.add(m); g.position.set(x, y, 0); return g; };
    this.root = new THREE.Group(); this.body = new THREE.Group(); this.root.add(this.body);
    const head = [[ball(0.36, 16), skin, 0, 1.74], [ball(0.375, 14), hair, 0, 1.78, 0.05]];
    if (hat === 'bobble') head.push([new THREE.SphereGeometry(0.41, 16, 8, 0, 6.283, 0, 1.5), accent, 0, 1.84], [new THREE.TorusGeometry(0.38, 0.085, 8, 18), '#ffffff', 0, 1.86, 0, { rx: 1.57 }], [ball(0.15), '#ffffff', 0, 2.32]);
    if (hat === 'cap') head.push([new THREE.SphereGeometry(0.41, 16, 8, 0, 6.283, 0, 1.45), accent, 0, 1.84], [box(0.5, 0.06, 0.4), shade(accent, 0.7), 0, 1.9, 0.48]);
    if (hat === 'sun') head.push([cyl(0.68, 0.72, 0.06, 18), '#f3d58c', 0, 1.95], [cyl(0.3, 0.38, 0.32, 14), '#f3d58c', 0, 2.1], [cyl(0.39, 0.4, 0.1, 14), accent, 0, 2.02]);
    if (hat === 'helmet') head.push([ball(0.5, 18), '#f3f5ff', 0, 1.8], [new THREE.TorusGeometry(0.42, 0.07, 8, 18), accent, 0, 1.45, 0, { rx: 1.57 }], [cyl(0.02, 0.02, 0.4), '#c9cdea', 0.3, 2.35], [ball(0.07), '#ff4f7b', 0.3, 2.56]);
    const torso = [[pill(0.32, 0.36, 14), c, 0, 1.12], [box(0.5, 0.58, 0.24), accent, 0, 1.16, 0.34], [box(0.36, 0.22, 0.1), shade(accent, 0.7), 0, 1.04, 0.47], [cyl(0.335, 0.335, 0.1, 14), d, 0, 0.84]];
    if (hat === 'bobble') torso.push([new THREE.TorusGeometry(0.24, 0.1, 8, 16), '#ffc629', 0, 1.46, 0, { rx: 1.57 }], [box(0.16, 0.55, 0.07), '#ffc629', 0.2, 1.2, 0.52, { rz: 0.15 }]);
    this.body.add(mk([...head, ...torso]));
    const arm = [[pill(0.105, 0.34), c, 0, -0.22], [ball(0.13), hat === 'strand' ? skin : '#ffffff', 0, -0.5]], leg = [[pill(0.135, 0.36), d, 0, -0.26], [box(0.25, 0.2, 0.42), '#ffffff', 0, -0.6, -0.06], [box(0.27, 0.08, 0.46), accent, 0, -0.71, -0.06]];
    this.arms = [-1, 1].map(s => { const a = mk(arm, 1.38, s * 0.42); a.rotation.z = s * 0.22; this.body.add(a); return a; });
    this.legs = [-1, 1].map(s => { const a = mk(leg, 0.76, s * 0.17); this.body.add(a); return a; });
    if (!ghost) { this.shadow = new THREE.Mesh(new THREE.CircleGeometry(0.55, 20), shadowMat); this.shadow.rotation.x = -Math.PI / 2; this.shadow.position.y = 0.04; this.root.add(this.shadow); }
    this.phase = look; this.squash = 0;
  }
  /** act: 0 rennen, 1 springen, 2 ducken, 3 stehen */
  pose(dt, act, y = 0, lean = 0) {
    this.phase += dt * (act === 3 ? 2.5 : 12.5); const s = Math.sin(this.phase), k = act === 3 ? 0.06 : 1;
    this.squash += ((act === 2 ? 1 : 0) - this.squash) * Math.min(1, dt * 16); const q = this.squash;
    if (act === 1) { this.legs[0].rotation.x = 0.9; this.legs[1].rotation.x = -0.7; this.arms[0].rotation.x = this.arms[1].rotation.x = 2.5; }
    else { this.legs[0].rotation.x = s * 0.95 * k; this.legs[1].rotation.x = -s * 0.95 * k; this.arms[0].rotation.x = -s * 0.9 * k; this.arms[1].rotation.x = s * 0.9 * k; }
    if (q > 0.05) { this.legs[0].rotation.x += 1.5 * q; this.legs[1].rotation.x += 1.25 * q; }
    this.body.position.y = y - q * 0.48 + (act === 0 ? Math.abs(s) * 0.09 : 0);
    this.body.rotation.set(q * 0.95 - (act === 0 ? 0.13 : 0), 0, -lean * 0.32);
    if (this.shadow) this.shadow.scale.setScalar(1 - Math.min(0.5, y * 0.2));
  }
  dispose() { this.root.traverse(o => { if (o.isMesh) o.geometry.dispose(); }); this.root.removeFromParent(); }
}

// ---------- Schilder ----------
function sign(w, h, draw) {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = Math.round(512 * h / w);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, transparent: true }));
  m.userData.draw = (...a) => { draw(cv.getContext('2d'), cv.width, cv.height, ...a); t.needsUpdate = true; };
  m.userData.free = () => { t.dispose(); m.material.dispose(); m.geometry.dispose(); };
  return m;
}
function fitText(c, text, x, y, w, size, lines = 2) {
  const words = text.split(' '); let rows = [text];
  if (words.length > 1 && lines > 1) { let best = 1e9; for (let i = 1; i < words.length; i++) { const a = words.slice(0, i).join(' '), b = words.slice(i).join(' '), L = Math.max(a.length, b.length); if (L < best) { best = L; rows = [a, b]; } } }
  const set = s => { c.font = `${s}px "Lilita One", "Arial Black", sans-serif`; }; set(size);
  while (size > 14 && Math.max(...rows.map(r => c.measureText(r).width)) > w) set(size -= 3);
  c.textAlign = 'center'; c.textBaseline = 'middle'; rows.forEach((r, i) => c.fillText(r, x, y + (i - (rows.length - 1) / 2) * size * 1.05));
}
function rounded(c, x, y, w, h, r) { c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); }

// ---------- Welt ----------
export class World {
  constructor(canvas) {
    this.r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.r.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); this.quality = 1; this.slow = 0;
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(60, 1, 0.1, 260);
    this.sun = new THREE.DirectionalLight('#fff', 2); this.hemi = new THREE.HemisphereLight('#fff', '#ccc', 2); this.scene.add(this.sun, this.sun.target, this.hemi);
    this.ground = new THREE.Mesh(new THREE.PlaneGeometry(260, 190, 1, 48).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial());
    this.track = new THREE.Mesh(new THREE.PlaneGeometry(TRACK_W, 192, 1, 64).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial());
    this.edges = [-1, 1].map(s => { const m = new THREE.Mesh(box(0.34, 0.3, 192).clone(), new THREE.MeshLambertMaterial()); m.geometry = new THREE.BoxGeometry(0.34, 0.3, 192, 1, 1, 64); m.position.x = s * (TRACK_W / 2 + 0.17); return m; });
    this.scene.add(this.ground, this.track, ...this.edges);
    const coin = merge([[cyl(0.42, 0.42, 0.13, 18), '#ffc21a', 0, 0, 0, { rx: 1.57 }], [cyl(0.29, 0.29, 0.16, 18), '#ffe27a', 0, 0, 0, { rx: 1.57 }]]);
    this.coins = new THREE.InstancedMesh(coin, new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#8a5a00', emissiveIntensity: 0.6 }), 110); this.coins.frustumCulled = false; this.scene.add(this.coins);
    this.bits = []; const bg = box(0.16, 0.16, 0.16); // Konfetti und Münzfunken
    this.bitMesh = new THREE.InstancedMesh(bg, new THREE.MeshBasicMaterial(), 140); this.bitMesh.frustumCulled = false; this.scene.add(this.bitMesh);
    this.live = new Map(); this.ghosts = new Map(); this.d = new THREE.Object3D(); this.col = new THREE.Color(); this.shake = 0; this.time = 0;
    this.setTheme('winter'); this.resize(); addEventListener('resize', () => this.resize());
  }
  resize() {
    const w = innerWidth, h = innerHeight; this.r.setSize(w, h, false); this.cam.aspect = w / h;
    this.tall = Math.max(0, Math.min(1, (1.25 - w / h) / 0.75)); this.cam.fov = 58 + this.tall * 17; this.cam.updateProjectionMatrix(); this.paint();
  }
  paint() {
    const T = this.T, h = 720, w = Math.max(300, Math.round(h * this.cam.aspect)), cv = document.createElement('canvas'); cv.width = w; cv.height = h; const c = cv.getContext('2d');
    this.place(0, 0); this.cam.updateMatrixWorld(); const y = (1 - new THREE.Vector3(0, -11, -100).project(this.cam).y) / 2 * h; // wo die Wölbung verschwindet
    const g = c.createLinearGradient(0, 0, 0, y); T.sky.forEach((s, i) => g.addColorStop([0, 0.6, 1][i], s)); c.fillStyle = g; c.fillRect(0, 0, w, h); T.far(c, w, h, y);
    const f = c.createLinearGradient(0, y - h * 0.09, 0, y + 6); f.addColorStop(0, T.fog + '00'); f.addColorStop(1, T.fog); c.fillStyle = f; c.fillRect(0, y - h * 0.09, w, h);
    this.scene.background?.dispose?.(); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; this.scene.background = t;
  }
  setTheme(name) {
    if (this.name === name) return; this.name = name; const T = this.T = THEME[name] || THEME.winter;
    this.clear(); this.scene.fog = new THREE.Fog(T.fog, 45, FAR);
    this.sun.color.set(T.sun); this.sun.intensity = T.light[0]; this.hemi.color.set(T.hemi[0]); this.hemi.groundColor.set(T.hemi[1]); this.hemi.intensity = T.light[1];
    this.ground.material.color.set(T.ground); this.edges.forEach(e => e.material.color.set(T.edge));
    const cv = document.createElement('canvas'); cv.width = cv.height = 512; T.track(cv.getContext('2d')); const t = new THREE.CanvasTexture(cv);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, 24); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; this.track.material.map?.dispose(); this.track.material.map = t; this.track.material.needsUpdate = true;
    this.bag = shuffle(T.props.flatMap(p => Array(p[2]).fill(p)), rng(11));
    if (this.flakes) { this.flakes.geometry.dispose(); this.scene.remove(this.flakes); this.flakes = null; }
    if (T.fall) { const [c, n] = T.fall, a = new Float32Array(n * 3), r = rng(5); for (let i = 0; i < n; i++) { a[i * 3] = (r() - 0.5) * 50; a[i * 3 + 1] = r() * 20; a[i * 3 + 2] = -r() * 60; }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3)); this.flakes = new THREE.Points(g, new THREE.PointsMaterial({ color: c, size: 0.17, transparent: true, opacity: 0.9 })); this.flakes.frustumCulled = false; this.scene.add(this.flakes); }
    this.setRunner(this.look ?? 0); for (const g of this.ghosts.values()) g.free(); this.ghosts.clear(); if (this.cam) this.resize();
  }
  setRunner(look) { this.look = look; this.runner?.dispose(); this.runner = new Runner(look, this.T.hat); this.scene.add(this.runner.root); }
  setRound(round, order) { this.clear(); this.round = round; this.order = order; this.taken = new Set(); this.ci = 0; }
  clear() { for (const o of this.live.values()) this.drop(o); this.live.clear(); }
  drop(o) { o.removeFromParent(); o.traverse(x => { x.userData.free?.(); x.userData.own?.dispose?.(); }); }
  want(key, z, make) { this.seen.add(key); if (this.live.has(key)) return this.live.get(key); const o = make(); o.position.z = -z; this.scene.add(o); this.live.set(key, o); return o; }

  gate(q, qi) {
    const g = new THREE.Group(), ord = this.order(qi); g.userData.signs = [];
    for (let l = 0; l < 3; l++) {
      const c = LANE_COLORS[l], f = new THREE.Mesh(merge([[box(0.2, 4.1, 0.3), c, -1.12, 2.05], [box(0.2, 4.1, 0.3), c, 1.12, 2.05], [box(2.44, 0.24, 0.34), c, 0, 4.1], [box(2.44, 0.2, 0.34), c, 0, 2.55]]), lit); f.position.x = LANES[l]; f.userData.free = () => f.geometry.dispose(); g.add(f);
      const s = sign(2.1, 1.35, (x, w, h, state) => { x.clearRect(0, 0, w, h); x.fillStyle = state === 'ok' ? '#1f9d4d' : state === 'no' ? '#8b93a7' : '#ffffff'; x.fillRect(0, 0, w, h); x.fillStyle = state ? '#ffffff' : '#12294d'; fitText(x, q.opts[ord[l]], w / 2, h / 2, w - 36, 112); });
      s.userData.draw(); s.position.set(LANES[l], 3.33, 0.02); g.add(s); g.userData.signs.push(s);
    }
    g.userData.reveal = () => g.userData.signs.forEach((s, l) => s.userData.draw(ord[l] === 0 ? 'ok' : 'no'));
    return g;
  }
  comer(row, i, l, z, dt) {
    const o = this.want(`o${i}-${l}`, row.z, () => {
      const g = new THREE.Group(), m = model(this.name + 'come', this.T.come); g.add(m, model('arrows', arrows, [2.3, 2.5])); g.children[1].children.at(-1).position.z = -1.1;
      if (!this.T.slides) m.position.set(0, 1.12, -1.1); g.position.x = LANES[l]; return g;
    });
    const p = -comeAt(row, z), moved = p - o.position.z; o.position.z = p;
    if (!this.T.slides) o.children[0].rotation.x += moved / 1.12; // rollt passend zum Weg
    o.children[1].children[0].visible = z < row.z - 3 && Math.floor(this.time * 7) % 3 > 0;
  }
  arch(text, a, b) {
    const g = new THREE.Group(), f = new THREE.Mesh(merge([[box(0.5, 5.4, 0.5), a, -4.5, 2.7], [box(0.5, 5.4, 0.5), a, 4.5, 2.7], ...Array.from({ length: 9 }, (_, i) => [box(1.06, 0.3, 0.4), i % 2 ? a : b, -4.24 + i * 1.06, 3.55]), ...Array.from({ length: 9 }, (_, i) => [box(1.06, 0.3, 0.4), i % 2 ? b : a, -4.24 + i * 1.06, 5.45])]), lit);
    f.userData.free = () => f.geometry.dispose(); const s = sign(8.6, 1.6, (x, w, h) => { x.fillStyle = a; x.fillRect(0, 0, w, h); x.fillStyle = '#fff'; fitText(x, text, w / 2, h / 2 + 2, w - 40, 66, 1); }); s.userData.draw(); s.position.set(0, 4.5, 0.05); g.add(f, s); return g;
  }
  setGhosts(list, z, dt) { // andere Spielende: [{id,name,look,z,lane,act}]
    const near = list.filter(p => p.z - z > -3 && p.z - z < 70).sort((a, b) => Math.abs(a.z - z) - Math.abs(b.z - z)).slice(0, 7), ids = new Set(near.map(p => p.id));
    for (const [id, g] of this.ghosts) if (!ids.has(id)) { g.free(); this.ghosts.delete(id); }
    for (const p of near) {
      let g = this.ghosts.get(p.id);
      if (!g) {
        const r = new Runner(p.look, this.T.hat, true), s = sign(2.3, 0.5, (x, w, h) => { x.fillStyle = '#12294dcc'; rounded(x, 0, 0, w, h, 50); x.fillStyle = '#fff'; fitText(x, p.name, w / 2, h / 2 + 4, w - 50, 72, 1); });
        s.userData.draw(); s.position.y = 2.95; r.root.add(s); this.scene.add(r.root); r.root.position.set(LANES[p.lane], 0, -p.z);
        g = { r, y: 0, free() { s.userData.free(); r.dispose(); } }; this.ghosts.set(p.id, g);
      }
      const R = g.r.root.position, k = Math.min(1, dt * 7); R.x += (LANES[p.lane] - R.x) * k; R.z = -p.z; g.y += ((p.act === 1 ? 1.6 : 0) - g.y) * k; g.r.pose(dt, p.act, g.y);
      g.r.root.visible = p.z - z < 60 && !(p.z < z && z - p.z > 2.5);
    }
  }
  burst(x, y, z, colors, n = 14, v = 5) { for (let i = 0; i < n; i++) this.bits.push({ x, y, z, vx: (Math.random() - 0.5) * v * 1.6, vy: Math.random() * v + 1, vz: (Math.random() - 0.3) * v, t: 0.8 + Math.random() * 0.5, c: colors[i % colors.length] }); if (this.bits.length > 140) this.bits.splice(0, this.bits.length - 140); }
  place(x, z) {
    const back = 6.4 + this.tall * 1.5, up = 4.3 + this.tall * 0.7; this.cam.position.set(x * (0.62 + this.tall * 0.2), up, back - z);
    this.cam.lookAt(x * (0.5 + this.tall * 0.25), 1.5, -9 - z);
  }
  /** s: { z, x, y, act, lean, blink, view } */
  frame(dt, s) {
    this.time += dt; const { z } = s, R = this.runner;
    R.root.position.set(s.x, 0, -z); R.root.visible = !s.hide && (!s.blink || Math.floor(this.time * 14) % 2 === 0); R.pose(dt, s.act, s.y, s.lean || 0);
    if (s.view === 'title') { const a = Math.sin(this.time * 0.2) * 0.5; this.cam.position.set(3.4 + a, 2.6, 5.4 - z); this.cam.lookAt(this.tall ? 0 : -8, this.tall ? 3.1 : 1.9, -8 - z); }
    else this.place(s.x, z);
    if (this.shake > 0) { this.shake -= dt; this.cam.position.x += Math.sin(this.time * 70) * 0.16 * this.shake; this.cam.position.y += Math.cos(this.time * 83) * 0.14 * this.shake; }
    const snap = Math.floor(z / 8) * 8; this.ground.position.set(0, -0.06, -snap - 78); this.track.position.set(0, 0, -snap - 80); this.edges.forEach(e => { e.position.z = -snap - 80; e.position.y = 0.08; });
    this.sun.position.set(14, 26, 14 - z); this.sun.target.position.set(0, 0, -z - 10);
    // Umgebung
    this.seen = new Set();
    for (let i = Math.floor((z - 12) / 10); i * 10 < z + FAR; i++) for (const side of [-1, 1]) {
      const k = i * 2 + (side + 1) / 2, h = rng(k * 9973 + 5), p = this.bag[((k * 7) % this.bag.length + this.bag.length) % this.bag.length];
      this.want('s' + k, i * 10 + h() * 4, () => { const o = model(p[0], p[1]); o.position.x = side * (9.6 + h() * 5); o.rotation.y = -side * (0.35 + h() * 0.5); o.scale.setScalar(0.9 + h() * 0.35); return o; });
      if (i % 2 === 0) this.want('n' + k, i * 10 + 3, () => { const o = model(...this.T.near); o.position.x = side * 5.3; return o; });
      else this.want('b' + k, i * 10 + 3, () => { const q = this.bag[Math.abs(k * 3 + 1) % this.bag.length], o = model(q[0], q[1]); o.position.x = side * (19 + h() * 9); o.scale.setScalar(1.25); return o; });
    }
    const n = this.round;
    let c = 0;
    if (n) {
      n.rows.forEach((row, i) => { if (row.z < z - 12 || row.z > z + FAR - 15) return; row.cells.forEach((t, l) => { if (t === 'come') return this.comer(row, i, l, z, dt); if (t) this.want(`o${i}-${l}`, row.z, () => { const o = model(this.name + t, this.T[t], t === 'block' ? [2.6, 7.4] : [2.5, 1.1]); if (t === 'block') o.children.at(-1).position.z = -3.4; o.position.x = LANES[l]; return o; }); }); });
      n.questions.forEach((q, i) => { if (q.z < z - 5 || q.z > z + FAR - 10) return; this.want('q' + i, q.z, () => (q.type === 'gate' ? this.gate(q, i) : this.arch('Schreib-Stopp', '#e4313b', '#ffffff'))); });
      if (n.length < z + FAR) this.want('fin', n.length - n.v, () => this.arch('Ziel', '#12294d', '#ffc629'));
      while (this.ci < n.coins.length && n.coins[this.ci].z < z - 5) this.ci++;
      for (let i = this.ci; i < n.coins.length && n.coins[i].z < z + 95 && c < 110; i++) { if (this.taken.has(i)) continue; const k = n.coins[i]; this.d.position.set(LANES[k.lane], k.y + Math.sin(this.time * 3 + k.z) * 0.07, -k.z); this.d.rotation.set(0, this.time * 3 + k.z * 0.2, 0); this.d.scale.setScalar(1); this.d.updateMatrix(); this.coins.setMatrixAt(c++, this.d.matrix); }
    }
    this.coins.count = c; this.coins.instanceMatrix.needsUpdate = true;
    for (const [k, o] of this.live) if (!this.seen.has(k)) { this.drop(o); this.live.delete(k); }
    // Funken
    this.bits = this.bits.filter(b => (b.t -= dt) > 0); this.bits.forEach((b, i) => { b.vy -= 13 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; this.d.position.set(b.x, b.y, -b.z); this.d.rotation.set(b.t * 9, b.t * 7, 0); this.d.scale.setScalar(Math.min(1, b.t * 2)); this.d.updateMatrix(); this.bitMesh.setMatrixAt(i, this.d.matrix); this.bitMesh.setColorAt(i, this.col.set(b.c)); });
    this.bitMesh.count = this.bits.length; this.bitMesh.instanceMatrix.needsUpdate = true; if (this.bitMesh.instanceColor) this.bitMesh.instanceColor.needsUpdate = true;
    if (this.flakes) { const a = this.flakes.geometry.attributes.position, v = this.T.fall[2]; if (v) for (let i = 0; i < a.count; i++) { let y = a.getY(i) - dt * v * (0.7 + (i % 5) * 0.15); if (y < 0) y += 20; a.setY(i, y); a.setX(i, a.getX(i) + Math.sin(this.time + i) * dt * 0.5); } a.needsUpdate = true; for (let i = 0; i < a.count; i++) { let w = a.array[i * 3 + 2]; const world = w + z - (this.fz ?? z); a.array[i * 3 + 2] = world > 4 ? world - 60 : world; } this.fz = z; this.flakes.position.z = -z + 4; }
    // langsame Geräte: Auflösung schrittweise senken
    if (dt > 0.03) this.slow++; else this.slow = Math.max(0, this.slow - 1);
    if (this.slow > 60 && this.quality > 0.5) { this.quality -= 0.25; this.slow = 0; this.r.setPixelRatio(Math.min(devicePixelRatio || 1, 2) * this.quality); this.r.setSize(innerWidth, innerHeight, false); }
    this.r.render(this.scene, this.cam);
  }
}
