// Ein Spielraum. Auf dem Server hängen WebSockets daran, in der Vorschau direkt der Browser.
import { MAX_PLAYERS, DEFAULT_CFG, cleanCfg, pool, makeRound, score, grade, countBefore } from './core.js';

const num = (v, lo, hi) => (Number.isFinite(+v) ? Math.min(hi, Math.max(lo, +v)) : lo);
export const cleanName = s => String(s ?? '').replace(/[\p{C}<>]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 14);

export class Room {
  constructor(code, { token, now = () => Date.now() } = {}) {
    Object.assign(this, { code, token, now, phase: 'lobby', cfg: { ...DEFAULT_CFG }, players: new Map(), host: null, nextId: 1, round: null, paused: false, touched: now() });
  }
  // ----- Verbindungen: «send» ist eine Funktion (Objekt) => void -----
  attachHost(send) {
    this.host = send; this.touched = this.now();
    this.toHost();
    if (this.phase !== 'lobby') send(this.startMsg(0));
    if (this.phase === 'result') send(this.resultMsg());
  }
  detach(send) {
    if (this.host === send) this.host = null;
    for (const p of this.players.values()) if (p.send === send) { p.send = null; p.leftAt = this.now(); this.toHost(); }
    this.checkDone();
  }
  join(send, { name, token, look }) {
    this.touched = this.now();
    let p = token && [...this.players.values()].find(x => x.token === token);
    if (!p) {
      name = cleanName(name);
      if (!name) return { err: 'Bitte gib einen Spitznamen ein.' };
      if (this.players.size >= MAX_PLAYERS) { // Plätze von Verschwundenen in der Lobby freigeben
        const gone = [...this.players.values()].find(x => !x.send && !x.racing);
        if (!gone) return { err: `Der Raum ist voll (${MAX_PLAYERS} Personen).` };
        this.players.delete(gone.id);
      }
      const taken = new Set([...this.players.values()].map(x => x.name.toLowerCase()));
      let nm = name, i = 2; while (taken.has(nm.toLowerCase())) nm = `${name.slice(0, 12)} ${i++}`;
      p = { id: this.nextId++, name: nm, look: Math.floor(num(look, 0, 7)), token: token || Math.random().toString(36).slice(2), racing: false };
      this.players.set(p.id, p); this.reset(p, false);
    }
    p.send = send;
    send({ t: 'joined', id: p.id, name: p.name, token: p.token, look: p.look, code: this.code, cfg: this.cfg });
    this.toPlayers({ t: 'lobby', n: this.players.size });
    if (this.phase === 'race' && p.racing) send({ ...this.startMsg(Math.max(0, this.startAt - this.now())), resume: { z: p.z, coins: p.coins, hits: p.hits, answers: p.answers } });
    else if (this.phase === 'race') send({ t: 'wait' });
    else if (this.phase === 'result' && p.racing) { send({ ...this.startMsg(0), over: true }); send(this.resultMsg()); }
    this.toHost();
    return { player: p };
  }
  reset(p, racing) { Object.assign(p, { racing, z: 0, lane: 1, act: 0, coins: 0, hits: 0, answers: [], done: 0, last: this.now() }); }

  // ----- Lehrperson -----
  hostMsg(m) {
    this.touched = this.now();
    if (m.t === 'cfg' && this.phase !== 'race') { this.cfg = cleanCfg(m.cfg); this.toHost(); this.toPlayers({ t: 'theme', theme: this.cfg.theme }); }
    if (m.t === 'start' && this.phase !== 'race') this.start(m.hard === true);
    if (m.t === 'pause' && this.phase === 'race') {
      this.paused = !!m.on;
      if (this.paused) this.pausedAt = this.now();
      else { const d = this.now() - this.pausedAt; this.startAt += d; for (const p of this.players.values()) p.last = this.now(); }
      this.all({ t: 'pause', on: this.paused });
    }
    if (m.t === 'end' && this.phase === 'race') this.finish();
    if (m.t === 'again' && this.phase === 'result') { this.phase = 'lobby'; this.all({ t: 'tolobby' }); this.toHost(); }
    if (m.t === 'kick') {
      const p = this.players.get(m.id);
      if (p) { p.send?.({ t: 'kicked' }); this.players.delete(m.id); this.toHost(); this.checkDone(); }
    }
  }
  start(hard) {
    for (const [id, p] of this.players) if (!p.send) this.players.delete(id);
    if (pool(this.cfg).length < 4) return this.host?.({ t: 'err', msg: 'Es braucht mindestens 4 Wörter.' });
    if (!this.players.size) return this.host?.({ t: 'err', msg: 'Es ist noch niemand beigetreten.' });
    const only = hard && this.round ? this.wordStats().filter(w => w.ok < w.n).map(w => w.en) : null;
    this.setup = { seed: Math.floor(Math.random() * 2 ** 31), cfg: this.cfg, only };
    this.round = makeRound(this.setup);
    this.phase = 'race'; this.paused = false; this.startAt = this.now() + 5000;
    for (const p of this.players.values()) { this.reset(p, true); p.last = this.startAt; }
    this.all(this.startMsg(5000)); this.toHost();
  }
  startMsg(delay) { return { t: 'start', setup: this.setup, delay, paused: this.paused, names: this.racers().map(p => [p.id, p.name, p.look]) }; }
  racers() { return [...this.players.values()].filter(p => p.racing); }

  // ----- Spielende -----
  playerMsg(p, m) {
    if (this.phase !== 'race' || !p.racing || p.done || this.now() < this.startAt - 300) return;
    const R = this.round;
    if (m.t === 'p' || m.t === 'a') {
      // Position nur so schnell vorwärts, wie das Spiel es zulässt
      const t = this.now(), most = p.z + ((t - p.last) / 1000) * R.vmax * 1.5 + 12;
      const gate = R.questions[p.answers.length]; // am offenen Tor kommt niemand vorbei
      const z = num(m.z, 0, Math.min(R.length, most, gate ? gate.z + 3 : Infinity));
      if (z > p.z) { p.z = z; p.last = t; }
    }
    if (m.t === 'p') {
      p.lane = Math.round(num(m.l, 0, 2)); p.act = Math.round(num(m.a, 0, 3));
      p.coins = Math.max(p.coins, Math.min(Math.floor(num(m.c, 0, 1e4)), countBefore(R.coins, p.z + 4)));
      p.hits = Math.max(p.hits, Math.min(Math.floor(num(m.h, 0, 1e4)), countBefore(R.rows, p.z + 4)));
    }
    if (m.t === 'a' && m.i === p.answers.length && m.i < R.questions.length) {
      const q = R.questions[m.i];
      if (q.type === 'gate' && ![0, 1, 2].includes(m.a)) return;
      p.answers.push(grade(q, m.a));
    }
    if (m.t === 'fin' && p.answers.length === R.questions.length) {
      p.z = R.length; p.done = this.now() - this.startAt; this.checkDone();
    }
  }
  checkDone() { // wer kurz das WLAN verliert, bekommt 15 Sekunden Zeit zum Zurückkommen
    const r = this.racers();
    if (this.phase === 'race' && !this.paused && r.some(p => p.done) && r.every(p => p.done || (!p.send && this.now() - p.leftAt > 15000))) this.finish();
  }
  ranking() {
    return this.racers().map(p => ({ id: p.id, name: p.name, look: p.look, z: p.z, lane: p.lane, act: p.act, done: p.done, on: !!p.send,
      ok: p.answers.filter(a => a.ok).length, n: p.answers.length, coins: p.coins, hits: p.hits, ...score(this.round, this.cfg.weight, p) }))
      .sort((a, b) => b.total - a.total || b.word - a.word || (a.done || 1e12) - (b.done || 1e12) || a.id - b.id);
  }
  tick() { // etwa 5-mal pro Sekunde
    this.checkDone();
    if (this.phase !== 'race' || this.paused) return;
    const r = this.ranking();
    this.all({ t: 'tick', r: r.map(p => [p.id, +p.z.toFixed(1), p.lane, p.act, p.word, p.run, p.done ? 1 : 0, p.on ? 1 : 0, p.ok, p.n]) });
  }
  wordStats() {
    return this.round.questions.map((q, i) => {
      const a = this.racers().map(p => p.answers[i]).filter(Boolean);
      return { en: q.w[0], de: q.w[1], n: a.length, ok: a.filter(x => x.ok).length };
    }).filter(w => w.n).sort((a, b) => a.ok / a.n - b.ok / b.n);
  }
  finish() { this.phase = 'result'; this.paused = false; this.touched = this.now(); this.all(this.resultMsg()); this.toHost(); }
  resultMsg() { return { t: 'result', rank: this.ranking(), stats: this.wordStats(), total: this.round.questions.length, coins: this.round.coins.length, weight: this.cfg.weight }; }

  // ----- Senden -----
  toHost() { this.host?.({ t: 'room', code: this.code, phase: this.phase, cfg: this.cfg, paused: this.paused, players: [...this.players.values()].map(p => ({ id: p.id, name: p.name, look: p.look, on: !!p.send })) }); }
  toPlayers(m) { for (const p of this.players.values()) p.send?.(m); }
  all(m) { this.host?.(m); this.toPlayers(m); }
}
