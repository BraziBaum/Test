import { World, COLORS } from './world.js';
import { Room } from './room.js';
import { UNITS, THEMES, TEMPOS, LANES, TYPE_SECONDS, MAX_PLAYERS, DEFAULT_CFG, cleanCfg, pool, parseCustom, makeRound, comeAt, laneOrder, countBefore, score, grade, gradeTyped } from './core.js';
import qrcode from './vendor/qrcode.js';

const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const dot = look => { const d = el('i', 'dot'); d.style.background = COLORS[look % 8]; return d; };
const show = s => { document.body.dataset.screen = s; };
const world = new World($('gl'));
const S = { role: null, cfg: { ...DEFAULT_CFG }, look: Math.floor(Math.random() * 8), names: new Map(), ghosts: new Map() };
let run = null, link = null, lan = null, online = false;
const store = { get(k) { try { return JSON.parse(sessionStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { v ? sessionStorage.setItem(k, JSON.stringify(v)) : sessionStorage.removeItem(k); } catch { /* ohne Speicher geht nur das Wiederkommen nach Neuladen nicht */ } } };

// ---------- Ton ----------
let ac = null, sound = false;
function beep(notes, type = 'triangle', vol = 0.12) {
  if (!sound || !ac) return;
  notes.forEach(([f, at, len = 0.12]) => { const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + at; o.type = type; o.frequency.value = f; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len); });
}
$('mute').onclick = () => { sound = !sound; if (sound) { ac ||= new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); } $('mute').textContent = sound ? 'Ton aus' : 'Ton ein'; $('mute').setAttribute('aria-pressed', sound); };

// ---------- Verbindung ----------
class Net { // zum Server, verbindet sich nach einem Unterbruch selbst wieder
  constructor(hello) { this.hello = hello; this.queue = []; this.open(); }
  open() {
    const ws = this.ws = new WebSocket(location.href.replace(/^http/, 'ws').replace(/[?#].*$/, '').replace(/[^/]*$/, 'ws'));
    ws.onopen = () => { ws.send(JSON.stringify(this.hello)); };
    ws.onmessage = e => { const m = JSON.parse(e.data); if (m.t === 'joined' || m.t === 'hosting') { this.ready = true; $('net').classList.remove('on'); for (const q of this.queue.splice(0)) this.ws.send(JSON.stringify(q)); } onMsg(m); };
    ws.onclose = () => { this.ready = false; if (this.closed) return; $('net').classList.add('on'); setTimeout(() => this.closed || this.open(), 1500); };
  }
  send(m) { if (this.ready && this.ws.readyState === 1) this.ws.send(JSON.stringify(m)); else if (m.t !== 'p') this.queue.push(m); }
  close() { this.closed = true; this.ws.close(); $('net').classList.remove('on'); }
}
const BOTS = 'Pixel Turbo Blitz Flocke Komet Yeti Rakete Pinguin Zimt Husky Lawine Iglu Sternli Zottel Muffin Falke Kakao Luchs Nebel Robbe Funke Mango Gecko Panda'.split(' ');
class Local { // Spielraum direkt im Browser, mit Testspielern
  constructor(asHost, bots, cfg) {
    const room = this.room = new Room('12345'); room.cfg = cfg; this.asHost = asHost;
    this.me = m => queueMicrotask(() => this.closed || onMsg(structuredClone(m)));
    if (asHost) room.attachHost(this.me); else this.player = room.join(this.me, { name: 'Du', look: S.look }).player;
    this.bots = []; let i = 0;
    const add = () => { if (i >= bots || this.closed) return; const p = room.join(() => {}, { name: BOTS[i], look: (i * 3 + S.look + 1) % 8 }).player; this.bots.push({ p, word: 0.45 + Math.random() * 0.5, game: 0.4 + Math.random() * 0.5 }); i++; if (asHost) this.adder = setTimeout(add, 260); else add(); };
    add();
    this.timer = setInterval(() => { this.play(0.1); if ((this.n = !this.n)) room.tick(); }, 100);
  }
  play(dt) {
    const R = this.room; if (R.phase !== 'race' || R.paused || Date.now() < R.startAt) return;
    for (const b of this.bots) {
      const p = b.p; if (p.done) continue; if (b.r !== R.round) Object.assign(b, { r: R.round, z: 0, hold: 0, slow: 0, hits: 0, seen: 0 });
      if (b.hold > 0) { b.hold -= dt; if (b.hold > 0) continue; }
      b.slow = Math.max(0, b.slow - dt); b.z += (R.round.questions[p.answers.length]?.v || R.round.vmax) * dt * (b.slow ? 0.55 : 1);
      const rows = countBefore(R.round.rows, b.z); if (rows > b.seen) { b.seen = rows; if (Math.random() > b.game) { b.hits++; b.slow = 1; } }
      const i = p.answers.length, q = R.round.questions[i], row = R.round.rows[rows];
      const near = row && row.z - b.z < 4, cell = row?.cells[row.path];
      R.playerMsg(p, { t: 'p', z: b.z, l: row ? row.path : 1, a: near && cell === 'low' ? 1 : near && cell === 'high' ? 2 : 0, c: countBefore(R.round.coins, b.z) * b.game, h: b.hits });
      if (q && b.z >= q.z) { const good = Math.random() < b.word; R.playerMsg(p, { t: 'a', i, a: q.type === 'write' ? (good ? q.sol : '') : good ? 0 : 1 + Math.floor(Math.random() * 2), z: b.z }); if (q.type === 'write') b.hold = 3 + Math.random() * 6; }
      if (b.z >= R.round.length) R.playerMsg(p, { t: 'fin' });
    }
  }
  send(m) { this.asHost ? this.room.hostMsg(m) : this.room.playerMsg(this.player, m); }
  close() { this.closed = true; clearInterval(this.timer); clearTimeout(this.adder); }
}

function onMsg(m) {
  if (m.t === 'err') { $(S.role === 'host' ? 'hostMsg' : 'homeMsg').textContent = m.msg; if (S.role === 'player') leave(m.msg); }
  if (m.t === 'gone') leave('Dieser Raum ist nicht mehr offen.');
  if (m.t === 'kicked') leave('Die Lehrperson hat dich aus dem Raum genommen. Du kannst mit einem anderen Spitznamen neu beitreten.');
  if (m.t === 'hosting') { link.hello = { t: 'host', code: m.code, token: m.token }; store.set('wr-host', { code: m.code, token: m.token }); }
  if (m.t === 'room') hostRoom(m);
  if (m.t === 'joined') {
    S.id = m.id; S.look = m.look; S.name = m.name; world.setRunner(m.look); world.setTheme(m.cfg.theme);
    if (link.hello) { link.hello = { t: 'join', code: m.code, name: m.name, look: m.look, token: m.token }; store.set('wr', link.hello); }
    if (S.role === 'player' && !run) waiting('Du bist dabei!', 'Gleich geht es los. Schau nach vorne.');
  }
  if (m.t === 'theme') world.setTheme(m.theme);
  if (m.t === 'wait') waiting('Diese Runde läuft schon', 'Du bist bei der nächsten Runde dabei.');
  if (m.t === 'start') {
    S.names = new Map(m.names.map(n => [n[0], { name: n[1], look: n[2] }])); S.ghosts.clear(); S.round = makeRound(m.setup); S.cfg = m.setup.cfg; S.seed = m.setup.seed;
    if (S.role === 'host') { hostStart(m); return; }
    if (m.over) return;
    if (run && run.seed === m.setup.seed && m.resume) { run.sync(m.resume); run.paused = m.paused; return; } // nur Verbindung neu, Spiel läuft weiter
    startRun(m);
  }
  if (m.t === 'tick') { S.rank = m.r; if (S.role === 'host') drawBoard(m.r); else onTick(m.r); }
  if (m.t === 'pause') { if (S.role === 'host') hostPause(m.on); else if (run) { run.paused = m.on; $('big').textContent = m.on ? 'Pause' : ''; } }
  if (m.t === 'result') S.role === 'host' ? hostResult(m) : playerResult(m);
  if (m.t === 'tolobby' && S.role !== 'host') { run = null; attract(); waiting('Du bist dabei!', 'Die nächste Runde startet gleich.'); }
}
function leave(msg = '') { link?.close(); link = null; run = null; S.role = null; store.set('wr'); store.set('wr-host'); attract(); show('home'); $('homeMsg').textContent = msg; }
function waiting(title, text) { $('waitTitle').textContent = title; $('waitText').textContent = `${S.name}: ${text}`; $('waitDot').style.background = COLORS[S.look % 8]; show('wait'); }

// ---------- Hintergrund: Figur läuft von selbst ----------
let demo = null;
function attract() { demo = new Run(makeRound({ seed: Math.floor(Math.random() * 1e9), cfg: { ...DEFAULT_CFG, count: 30, typed: false } }), 7, 0); demo.auto = true; world.setRunner(S.look); world.setRound(demo.R, demo.order); }

// ---------- Lauf ----------
class Run {
  constructor(R, seed, pid) {
    Object.assign(this, { R, seed, pid, z: 0, lane: 1, x: 0, y: 0, vy: 0, slide: 0, coins: 0, hits: 0, qi: 0, ri: 0, ci: 0, answers: [], given: [], safe: 0, speed: 1, magnet: 0, streak: 0, wait: 0, hitRow: -1, sendIn: 0, boost: 0 });
    this.order = i => (pid ? laneOrder(seed, pid, i) : laneOrder(seed, 0, i));
  }
  sync(r) { // Server kennt evtl. weniger als wir: fehlende Antworten nachschicken (Reihenfolge bleibt)
    if (this.answers.length > r.answers.length) { link.queue.length = 0; for (let i = r.answers.length; i < this.given.length; i++) link.send({ t: 'a', i, a: this.given[i], z: this.z }); if (this.over) link.send({ t: 'fin' }); }
  }
  resume(r) { this.answers = r.answers; this.given = r.answers.map(() => 0); this.qi = r.answers.length; this.coins = r.coins; this.hits = r.hits; const last = this.R.questions[this.qi - 1]; this.z = Math.max(r.z, last ? last.z + 1 : 0); const q = this.R.questions[this.qi]; if (q && this.z >= q.z) this.z = q.z - 2; this.ri = countBefore(this.R.rows, this.z + 6); this.ci = countBefore(this.R.coins, this.z); this.safe = 2; }
  move(d) { if (this.stop) return; this.lane = Math.max(0, Math.min(2, this.lane + d)); }
  jump() { if (this.stop) return; if (this.y < 0.05) { this.vy = 11.6; this.slide = 0; beep([[340, 0, 0.1], [480, 0.05, 0.1]], 'sine'); } }
  duck() { if (this.stop) return; this.slide = 0.62; if (this.y > 0) this.vy = -16; }
  v() { const q = this.R.questions; return (q[this.qi] || q[q.length - 1]).v; } // wird von Frage zu Frage schneller
  autopilot() {
    const row = this.R.rows.find(r => r.z > this.z - 0.5), prev = this.R.rows.findLast(r => r.z <= this.z), q = this.R.questions[this.qi];
    if (q && this.z > q.show - 4 && (!row || q.z < row.z)) { this.lane = this.order(this.qi).indexOf(0); return; }
    if (!row) return;
    if (!(prev && prev.cells[row.path] === 'block' && this.z < prev.z + 8.2) && !(prev && prev.cells[row.path] === 'come' && this.z < prev.z + 2.2)) this.lane = row.path;
    const d = row.z - this.z, c = row.cells[this.lane]; if (d < this.v() * 0.3 && d > 0) { if (c === 'low') this.jump(); if (c === 'high' && this.slide <= 0.1) this.duck(); }
  }
  step(dt) {
    const R = this.R; if (this.auto) this.autopilot();
    if (this.stop) return;
    this.safe = Math.max(0, this.safe - dt); this.magnet = Math.max(0, this.magnet - dt); this.boost = Math.max(0, this.boost - dt);
    this.speed += ((this.boost ? 1.22 : 1) - this.speed) * Math.min(1, dt * (this.speed < 1 ? 1.6 : 5)); this.z += this.v() * this.speed * dt;
    const tx = LANES[this.lane], dx = tx - this.x; this.lean = Math.max(-1, Math.min(1, dx)); this.x += Math.sign(dx) * Math.min(Math.abs(dx), dt * 15);
    if (this.y > 0 || this.vy > 0) { this.y += this.vy * dt; this.vy -= 34 * dt; if (this.y <= 0) { this.y = 0; this.vy = 0; } }
    this.slide = Math.max(0, this.slide - dt); this.act = this.y > 0.05 ? 1 : this.slide > 0 ? 2 : 0;
    // Hindernisse
    while (R.rows[this.ri] && R.rows[this.ri].z + 7.4 < this.z) this.ri++;
    for (let i = this.ri; R.rows[i] && R.rows[i].z < this.z + 0.6; i++) {
      if (this.hitRow >= i) continue;
      R.rows[i].cells.forEach((c, l) => {
        if (!c || this.hitRow >= i || Math.abs(LANES[l] - this.x) > 1.25) return; const past = this.z - R.rows[i].z;
        const hit = c === 'block' ? past < 6.8 : c === 'come' ? this.z > comeAt(R.rows[i], this.z) && this.z < comeAt(R.rows[i], this.z) + 2.2 : Math.abs(past) < 0.55 && (c === 'low' ? this.y < 0.75 : this.act !== 2);
        if (hit && !this.safe) { this.hitRow = i; this.stumble(); }
      });
    }
    // Münzen
    while (R.coins[this.ci] && R.coins[this.ci].z < this.z - 1.2) this.ci++;
    for (let i = this.ci; R.coins[i] && R.coins[i].z < this.z + (this.magnet ? 5 : 0.7); i++) {
      if (this.taken?.has(i)) continue; const c = R.coins[i];
      if (this.magnet || (Math.abs(LANES[c.lane] - this.x) < 1.15 && Math.abs(c.y - 0.9 - this.y) < 1.15)) { (this.taken ||= new Set()).add(i); world.taken.add(i); this.coins++; world.burst(LANES[c.lane], c.y, c.z, ['#ffd84d', '#fff3b0'], 3, 3); if (!this.auto) beep([[1250, 0, 0.05], [1700, 0.03, 0.07]], 'sine', 0.05); }
    }
    // Fragen
    const q = R.questions[this.qi];
    if (q && this.z >= q.z) {
      if (this.auto) { world.live.get('q' + this.qi)?.userData.reveal?.(); this.qi++; }
      else if (q.type === 'write') { this.z = q.z; this.stop = true; this.act = 3; this.y = 0; askWrite(q); }
      else { world.live.get('q' + this.qi)?.userData.reveal(); this.answer(this.order(this.qi)[this.lane]); }
    }
    if (this.z >= R.length) { if (this.auto) { attract(); } else if (!this.over) finishRun(); }
  }
  stumble() { this.hits++; this.speed = 0.12; this.boost = 0; this.safe = 1.7; world.shake = this.auto ? 0 : 0.5; if (!this.auto) { world.burst(this.x, 1, this.z + 1, ['#ffffff', '#c9d8ee'], 16); beep([[130, 0, 0.2], [90, 0.07, 0.25]], 'square', 0.1); navigator.vibrate?.(60); } }
  answer(a) {
    const i = this.qi, q = this.R.questions[i], g = grade(q, a); this.answers.push(g); this.given.push(a); this.qi++; link.send({ t: 'a', i, a, z: this.z });
    const next = this.R.questions[this.qi];
    if (next && next.level > q.level) { $('lvl').textContent = `Stufe ${next.level}: schneller!`; $('lvl').classList.add('on'); setTimeout(() => $('lvl').classList.remove('on'), 1900); }
    const pair = `${q.ask} = ${q.sol}`;
    if (g.ok) {
      this.streak++; this.boost = 1.1; world.burst(this.x, 2, this.z + 3, ['#ffc629', '#37b24d', '#1c7ed6', '#ff5d73'], 30, 8); beep([[523, 0], [659, 0.08], [784, 0.16, 0.22]]);
      if (this.streak % 3 === 0) { this.magnet = 6; toast(`${this.streak} in Serie! Münzmagnet!`, 'ok'); } else toast(g.exact ? `Richtig! ${pair}` : `Fast! Richtig: ${q.sol}`, 'ok');
    } else { this.streak = 0; toast(pair, 'no', 2600); beep([[220, 0, 0.18], [165, 0.14, 0.26]], 'sawtooth', 0.06); }
  }
}
let toastT; function toast(text, cls, ms = 1500) { const t = $('toast'); t.textContent = text; t.className = 'on ' + cls; clearTimeout(toastT); toastT = setTimeout(() => { t.className = cls; }, ms); }

function startRun(m) {
  demo = null; world.setTheme(S.cfg.theme); world.setRunner(S.look); run = new Run(S.round, S.seed, S.id); world.setRound(run.R, run.order);
  if (m.resume) run.resume(m.resume); run.paused = m.paused; run.count = m.delay / 1000; run.act = 3; S.rank = null;
  $('rank').textContent = ''; $('toast').className = ''; $('write').classList.remove('on'); $('quiz').classList.remove('on'); $('big').textContent = m.paused ? 'Pause' : ''; quizShown = -1; show('race');
  document.activeElement?.blur(); navigator.wakeLock?.request('screen').catch(() => {});
}
let wTimer = 0;
function askWrite(q) {
  $('toast').className = ''; $('wAsk').textContent = q.w[1]; const s = q.sol.split(' / ')[0]; // Anfangsbuchstabe macht das gesuchte Wort eindeutig
  $('wHint').textContent = s.split(/([ -])/).map(p => (/^[ -]$/.test(p) ? p : p[0] + '_'.repeat(p.length - 1))).join(''); $('wIn').value = ''; $('write').classList.add('on'); wTimer = TYPE_SECONDS; setTimeout(() => $('wIn').focus(), 50);
}
function submitWrite(text) { if (!run?.stop || run.over || run.paused) return; $('write').classList.remove('on'); $('wIn').blur(); run.answer(text); run.stop = false; run.z += 0.6; run.safe = 1; }
$('write').onsubmit = e => { e.preventDefault(); if ($('wIn').value.trim()) submitWrite($('wIn').value); };
$('wSkip').onclick = () => submitWrite('');

let quizShown = -1;
function hud(dt) {
  const R = run.R, p = { answers: run.answers, z: run.z, coins: run.coins, hits: run.hits };
  $('pts').textContent = score(R, S.cfg.weight, p).total; $('coins').textContent = run.coins; $('prog').firstChild.style.width = Math.min(100, run.z / R.length * 100) + '%';
  const q = R.questions[run.qi], on = q && q.type === 'gate' && run.z >= q.show; $('quiz').classList.toggle('on', !!on);
  if (on) {
    const b = $('opts').children, ord = run.order(run.qi);
    if (quizShown !== run.qi) { quizShown = run.qi; $('ask').textContent = q.ask; $('ask').lang = q.toEn ? 'de' : 'en'; for (let l = 0; l < 3; l++) { b[l].textContent = q.opts[ord[l]]; b[l].lang = q.toEn ? 'en' : 'de'; } beep([[700, 0, 0.08]], 'sine'); }
    for (let l = 0; l < 3; l++) b[l].classList.toggle('sel', l === run.lane);
    $('qbar').firstChild.style.width = Math.max(0, (q.z - run.z) / (q.z - q.show) * 100) + '%';
  }
  if (run.stop && !run.over) { wTimer -= dt; $('wbar').firstChild.style.width = Math.max(0, wTimer / TYPE_SECONDS * 100) + '%'; if (wTimer <= 0) submitWrite($('wIn').value); }
}
[...$('opts').children].forEach((b, l) => b.addEventListener('pointerdown', () => { if (run && !run.stop) run.lane = l; }));

function finishRun() {
  run.over = run.stop = true; run.act = 3; link.send({ t: 'p', z: run.z, l: run.lane, a: 0, c: run.coins, h: run.hits }); link.send({ t: 'fin' }); beep([[523, 0], [659, 0.1], [784, 0.2], [1047, 0.3, 0.4]]);
  world.burst(run.x, 2, run.z + 3, COLORS, 60, 10); fillDone('Im Ziel!', S.rank?.map(r => ({ id: r[0], total: r[4] + r[5] }))); doneButtons(false); show('done');
}
function fillDone(title, rank, final) {
  $('doneTitle').textContent = title; const s = final || score(run.R, S.cfg.weight, { answers: run.answers, z: run.R.length, coins: run.coins, hits: run.hits }), box = $('doneScore'); box.replaceChildren();
  const bar = el('div', 'seg2'), w = el('i', 'w'), r = el('i', 'r'); w.style.width = s.word / 10 + '%'; r.style.width = s.run / 10 + '%'; bar.append(w, r); const key = el('p', 'key'); key.append(el('i', 'w'), `Wörter ${s.word}`, el('i', 'r'), `Laufen ${s.run}`); box.append(el('div', 'tot', `${s.total} Punkte`), bar, key); mini(rank);
  if (run) { const miss = run.R.questions.filter((q, i) => run.answers[i] && !run.answers[i].exact); $('missBox').hidden = !miss.length; $('miss').replaceChildren(...miss.map(q => { const l = el('li', '', q.w[0].replace('/', ' / ')); l.append(el('span', '', q.w[1])); return l; })); } else $('missBox').hidden = true;
}
function mini(rank) { // Spitze plus eigener Platz
  if (!rank) return $('mini').replaceChildren(); const me = rank.findIndex(r => r.id === S.id);
  $('mini').replaceChildren(...rank.map((r, i) => ({ ...r, i })).filter(r => r.i < 3 || Math.abs(r.i - me) < 1).map(r => { const n = S.names.get(r.id) || {}, l = el('li', r.id === S.id ? 'me' : ''); l.append(el('span', '', `${r.i + 1}.`), dot(n.look || 0), el('span', '', n.name), el('span', '', r.total)); return l; }));
}
function onTick(r) {
  if (!run) return; const me = r.findIndex(x => x[0] === S.id); $('rank').textContent = me >= 0 ? `${me + 1}. von ${r.length}` : '';
  for (const x of r) if (x[0] !== S.id) { const g = S.ghosts.get(x[0]) || { id: x[0], ...S.names.get(x[0]), z: x[1] }; g.to = x[1]; g.lane = x[2]; g.act = x[3]; g.off = x[6] || !x[7]; S.ghosts.set(x[0], g); }
  if (run.over) mini(r.map(x => ({ id: x[0], total: x[4] + x[5] })));
}
function playerResult(m) {
  const i = m.rank.findIndex(r => r.id === S.id), me = m.rank[i]; if (!me) return waiting('Runde fertig', 'Du bist bei der nächsten Runde dabei.');
  if (run) { run.over = run.stop = true; run.act = 3; } $('write').classList.remove('on'); $('wIn').blur(); $('big').textContent = '';
  fillDone(i === 0 && m.rank.length > 1 ? 'Du hast gewonnen!' : `Rang ${i + 1} von ${m.rank.length}`, m.rank, me); doneButtons(S.role === 'solo'); show('done');
  if (i < 3 && run) world.burst(run.x, 3, run.z + 3, COLORS, 90, 11);
}
// In der Klasse bleiben alle im Raum, die nächste Runde startet die Lehrperson
function doneButtons(solo) { $('doneBtns').hidden = !solo; $('stay').hidden = S.role !== 'player'; }
$('soloAgain').onclick = () => startSolo();

// ---------- Steuerung ----------
addEventListener('keydown', e => {
  if (!run || run.paused || document.body.dataset.screen !== 'race' || e.target.tagName === 'INPUT') return; const k = e.key.toLowerCase();
  const f = { arrowleft: () => run.move(-1), a: () => run.move(-1), arrowright: () => run.move(1), d: () => run.move(1), arrowup: () => run.jump(), w: () => run.jump(), ' ': () => run.jump(), arrowdown: () => run.duck(), s: () => run.duck() }[k];
  if (f) { e.preventDefault(); if (!e.repeat) f(); }
});
let sw = null;
$('race').addEventListener('pointerdown', e => { if (!e.target.closest('#write')) sw = { x: e.clientX, y: e.clientY }; });
$('race').addEventListener('pointermove', e => {
  if (!sw || !run || run.paused) return; const dx = e.clientX - sw.x, dy = e.clientY - sw.y; if (Math.max(Math.abs(dx), Math.abs(dy)) < 26) return;
  if (Math.abs(dx) > Math.abs(dy)) run.move(Math.sign(dx)); else if (dy < 0) run.jump(); else run.duck(); sw = null; // eine Bewegung pro Wischen
});
for (const t of ['pointerup', 'pointercancel']) addEventListener(t, () => { sw = null; });

// ---------- Einstellungen (Lehrperson und allein) ----------
function settings(root, solo) {
  const c = S.cfg, name = solo ? 's' : 'h';
  const group = (title, key, opts, multi) => { const f = el('fieldset'), s = el('div', 'seg'); f.append(el('legend', '', title), s); for (const [v, t] of opts) { const l = el('label'), i = el('input'); i.type = multi ? 'checkbox' : 'radio'; i.name = name + key; i.value = v; i.dataset.k = key; i.checked = multi ? c[key].includes(v) : String(c[key]) === String(v); l.append(i, el('span', '', t)); s.append(l); } return f; };
  const det = el('details'), ta = el('textarea'), sum = el('summary', '', 'Eigene Wörter ergänzen'); ta.placeholder = 'snow = Schnee\nmountain = Berg'; ta.value = c.custom; ta.dataset.k = 'custom'; ta.setAttribute('aria-label', 'Eigene Wörter, eine Zeile pro Wort: englisch = deutsch'); det.append(sum, ta); det.open = !!c.custom;
  const est = el('p', 'est');
  root.replaceChildren(
    group('Sujet', 'theme', Object.entries(THEMES)), group('Wörter', 'units', Object.entries(UNITS).map(([k, u]) => [k, `${u.name} (${u.words.length})`]), true), det,
    group('Anzahl Fragen', 'count', [10, 15, 20, 30].map(n => [n, n])), group('Richtung bei den Toren', 'dir', [['mix', 'Gemischt'], ['de', 'Englisch → Deutsch'], ['en', 'Deutsch → Englisch']]),
    group('Tempo am Anfang', 'tempo', Object.entries(TEMPOS).map(([k, t]) => [k, t.name])), group('Schreib-Stopp bei jeder 5. Frage', 'typed', [['true', 'Mit Schreiben'], ['false', 'Nur Tore']]),
    group('Gewicht von Wörtern : Laufen', 'weight', [50, 60, 70, 80].map(w => [w, `${w} : ${100 - w}`])), est);
  const note = () => { const n = pool(S.cfg).length; if (n < 4) { est.textContent = 'Wähl mindestens eine Wortliste oder gib 4 eigene Wörter ein.'; return; } const R = makeRound({ seed: 1, cfg: S.cfg }), own = parseCustom(S.cfg.custom).length; est.textContent = `${R.questions.length} Fragen aus ${n} Wörtern${own ? ` (${own} eigene)` : ''}, etwa ${Math.max(1, Math.round(R.seconds / 60))} Minuten.`; };
  root.oninput = () => {
    const v = k => root.querySelector(`[data-k=${k}]:checked`)?.value;
    S.cfg = cleanCfg({ theme: v('theme'), units: [...root.querySelectorAll('[data-k=units]:checked')].map(i => i.value), custom: ta.value, count: v('count'), dir: v('dir'), tempo: v('tempo'), typed: v('typed') === 'true', weight: v('weight') });
    world.setTheme(S.cfg.theme); note(); if (!solo) link?.send({ t: 'cfg', cfg: S.cfg });
  }; note();
}

// ---------- Lehrperson ----------
let hostReady = false;
function hostRoom(m) {
  if (!hostReady) {
    hostReady = true; S.cfg = m.cfg; settings(document.querySelector('#host .settings')); world.setTheme(m.cfg.theme);
    $('hostCode').textContent = m.code; const local = /^(localhost|127\.|\[::1\])/.test(location.hostname), base = (local && lan) || location.origin + location.pathname.replace(/index\.html$/, '');
    if (online) { const q = qrcode(0, 'M'); q.addData(`${base.replace(/\/$/, '')}/?c=${m.code}`); q.make(); $('qr').innerHTML = q.createSvgTag({ cellSize: 4, margin: 0, scalable: true }); $('hostUrl').textContent = base.replace(/^https?:\/\//, '').replace(/\/$/, ''); }
    else $('hostUrl').textContent = 'Vorschau mit Testspielern. Dieser Code funktioniert nicht.';
  }
  S.phase = m.phase; $('count').textContent = m.players.length; $('startBtn').disabled = !m.players.length;
  $('players').replaceChildren(...m.players.map(p => { const l = el('li'), b = el('button', p.on ? '' : 'off'); b.append(dot(p.look), p.name); b.title = 'Aus dem Raum nehmen'; b.onclick = () => confirmBox(`${p.name} aus dem Raum nehmen?`, 'Entfernen', () => link.send({ t: 'kick', id: p.id })); l.append(b); return l; }));
  if (m.phase === 'lobby') { show('host'); if (!demo) attract(); }
  if (m.phase === 'race') { hostPause(m.paused); show('board'); }
}
function hostStart(m) { $('hostMsg').textContent = ''; rowEls.clear(); $('rows').replaceChildren(); $('boardTitle').textContent = 'Gleich geht es los'; world.setTheme(S.cfg.theme); hostPause(m.paused); drawBoard(m.names.map(n => [n[0], 0, 1, 0, 0, 0, 0, 1, 0, 0])); }
let hostPaused = false; function hostPause(on) { hostPaused = !!on; $('pauseBtn').textContent = on ? 'Weiter' : 'Pause'; if (on) $('boardTitle').textContent = 'Pause'; }
$('pauseBtn').onclick = () => link.send({ t: 'pause', on: !hostPaused });
$('endBtn').onclick = () => confirmBox('Runde jetzt beenden und Rangliste zeigen?', 'Beenden', () => link.send({ t: 'end' }));
$('startBtn').onclick = () => link.send({ t: 'start' }); $('hardBtn').onclick = () => link.send({ t: 'start', hard: true }); $('againBtn').onclick = () => link.send({ t: 'again' });
const rowEls = new Map();
function drawBoard(r) {
  const box = $('rows'), cols = box.clientWidth > 900 && r.length > 8 ? 2 : 1, per = Math.ceil(r.length / cols), h = Math.max(34, Math.min(58, (box.clientHeight - 24) / per)), w = box.clientWidth / cols, R = S.round;
  if (r.some(x => x[1] > 0)) $('boardTitle').textContent = `Live-Rangliste, ${r.filter(x => x[6]).length} von ${r.length} im Ziel`;
  r.forEach((x, i) => {
    let e = rowEls.get(x[0]);
    if (!e) { e = el('div', 'lr'); const n = S.names.get(x[0]) || {}, bar = el('div', 'seg2'); bar.append(el('i', 'w'), el('i', 'r')); e.append(el('b'), dot(n.look || 0), el('span', 'nm', n.name), bar, el('b'), el('span', 'fl')); box.append(e); rowEls.set(x[0], e); }
    const c = e.children; c[0].textContent = i + 1 + '.'; c[3].children[0].style.width = x[4] / 10 + '%'; c[3].children[1].style.width = x[5] / 10 + '%'; c[4].textContent = x[4] + x[5]; c[5].textContent = x[6] ? 'Ziel' : Math.round(x[1] / R.length * 100) + '%';
    e.classList.toggle('off', !x[7]); e.style.width = w + 'px'; e.style.height = h + 'px'; e.style.transform = `translate(${Math.floor(i / per) * w}px,${12 + (i % per) * h}px)`;
  });
}
function hostResult(m) {
  const [a] = m.rank; $('winner').textContent = a ? `${a.name} gewinnt!` : 'Runde beendet';
  $('podium').replaceChildren(...[1, 0, 2].map(i => { const p = m.rank[i], d = el('div'); if (!p) return d; const st = el('div', 'st', i + 1); st.style.cssText = `height:${[190, 140, 105][i]}px;background:${['#d92b35', '#1c6fc4', '#b96500'][i]}`; st.append(el('small', '', `${p.total} Punkte`)); d.append(p.name, st); return d; }));
  const best = k => m.rank.reduce((x, y) => (y[k] > (x?.[k] ?? -1) ? y : x), null), aw = (t, p, s) => { const d = el('div', '', t); d.append(el('b', '', p?.name ?? '–'), s); return d; }, w = best('word'), r = best('run');
  $('awards').replaceChildren(aw('Wortprofi', w, w ? `${w.ok} von ${m.total} Wörtern richtig` : ''), aw('Laufprofi', r, r ? `${r.coins} von ${m.coins} Münzen, ${r.hits} Stolperer` : ''));
  const tr = (cells, t) => { const e = el('tr'); e.append(...cells.map(c => el(t, '', c))); return e; };
  $('table').replaceChildren(tr(['', 'Name', 'richtig', 'Wörter', 'Laufen', 'Total'], 'th'), ...m.rank.map((p, i) => tr([i + 1 + '.', p.name, `${p.ok}/${m.total}`, p.word, p.run, p.total], 'td')));
  const hard = m.stats.filter(s => s.ok < s.n); $('hard').replaceChildren(...hard.slice(0, 10).map(s => { const l = el('li', '', s.en.replace('/', ' / ')); l.append(el('span', '', `${s.de}, ${s.ok} von ${s.n} richtig`)); return l; }));
  if (!hard.length) $('hard').append(el('li', '', 'Alle Wörter waren bei allen richtig.')); $('hardBtn').hidden = !hard.length; show('hostResult'); if (demo) world.burst(0, 5, demo.z + 5, COLORS, 120, 12);
}
let yes = null; function confirmBox(t, y, f) { $('ask2T').textContent = t; $('ask2Y').textContent = y; yes = f; $('ask2').classList.add('on'); $('ask2N').focus(); }
$('ask2Y').onclick = () => { $('ask2').classList.remove('on'); yes?.(); }; $('ask2N').onclick = () => $('ask2').classList.remove('on');

// ---------- Start ----------
$('looks').replaceChildren(...COLORS.map((c, i) => { const b = el('button'); b.type = 'button'; b.style.background = c; b.setAttribute('role', 'radio'); b.setAttribute('aria-label', ['Rot', 'Blau', 'Gelb', 'Grün', 'Violett', 'Orange', 'Türkis', 'Pink'][i]); b.setAttribute('aria-checked', i === S.look); b.onclick = () => { S.look = i; [...$('looks').children].forEach((x, k) => x.setAttribute('aria-checked', k === i)); world.setRunner(i); }; return b; }));
$('joinForm').onsubmit = e => { e.preventDefault(); $('homeMsg').textContent = ''; S.role = 'player'; S.name = $('nick').value; link?.close(); link = new Net({ t: 'join', code: $('code').value.trim(), name: $('nick').value, look: S.look }); };
const openHost = hello => { S.role = 'host'; hostReady = false; $('homeMsg').textContent = ''; link?.close(); link = online ? new Net(hello) : new Local(true, MAX_PLAYERS - 1, { ...DEFAULT_CFG }); };
$('toHost').onclick = () => openHost({ t: 'create' });
$('toSolo').onclick = () => { settings(document.querySelector('#solo .settings'), true); show('solo'); };
function startSolo() { if (pool(S.cfg).length < 4) return; link?.close(); run = null; S.role = 'solo'; link = new Local(false, 5, S.cfg); link.room.start(); }
$('soloGo').onclick = startSolo; document.querySelectorAll('.back,.leave').forEach(b => { b.onclick = () => leave(); });

let last = performance.now();
function loop(now) {
  requestAnimationFrame(loop); const raw = Math.min(0.12, (now - last) / 1000); last = now; const r = run || demo; if (!r) return;
  if (!r.paused) {
    if (r.count > 0) { r.count -= raw; const n = Math.ceil(r.count); $('big').textContent = n > 3 ? 'Bereit?' : n > 0 ? n : 'Los!'; if (r.count <= 0) { r.act = 0; setTimeout(() => { if (!run?.paused) $('big').textContent = ''; }, 600); } }
    else for (let t = raw; t > 0; t -= 1 / 60) { (run || demo).step(Math.min(t, 1 / 60)); }
  }
  const c = run || demo;
  if (run && !run.over) {
    if (!run.paused) hud(raw); run.sendIn -= raw;
    if (run.sendIn <= 0 && !run.paused && !(run.count > 0)) { run.sendIn = 0.2; link?.send({ t: 'p', z: +run.z.toFixed(2), l: run.lane, a: run.act || 0, c: run.coins, h: run.hits }); }
  }
  if (run) { const list = []; for (const g of S.ghosts.values()) { if (!run.paused && !g.off && g.to - g.z > -1) g.z += run.v() * raw; g.z += (g.to - g.z) * Math.min(1, raw * 3); if (!g.off) list.push(g); } world.setGhosts(list, run.z, raw); } else if (world.ghosts.size) world.setGhosts([], 0, raw);
  const scr = document.body.dataset.screen;
  world.frame(raw, { z: c.z, x: c.x, y: c.y, act: c.act || 0, lean: c.lean, blink: c.safe > 0 && !c.auto && !c.stop && c.hits, view: scr === 'home' ? 'title' : '' });
}
S.look = Math.floor(Math.random() * 8); $('looks').children[S.look].click();
attract(); requestAnimationFrame(loop); document.fonts?.load('20px "Lilita One"');
const code = new URLSearchParams(location.search).get('c'); if (code) $('code').value = code.slice(0, 5);
try { const i = await (await fetch('api/info')).json(); online = i.app === 'word-rush'; lan = i.lan; } catch { online = false; }
document.body.classList.toggle('on', online);
if (online) { const p = store.get('wr'), h = store.get('wr-host'); if (h) openHost({ t: 'host', ...h }); else if (p && (!code || code === p.code)) { S.role = 'player'; S.name = p.name; link = new Net(p); } }
window.__wr = { S, world, get run() { return run; }, get demo() { return demo; } }; // für die automatischen Tests
