import test from 'node:test';
import assert from 'node:assert/strict';
import { WebSocket } from 'ws';
import * as C from '../public/core.js';
import { Room } from '../public/room.js';

test('alle 61 Wörter sind da, ohne Doppelte', () => assert.equal(C.pool(C.DEFAULT_CFG).length, 61));

test('Fragen: drei verschiedene Antworten, gleiche Runde bei gleichem Startwert', () => {
  for (let seed = 0; seed < 300; seed++) for (const typed of [true, false]) {
    const cfg = { ...C.DEFAULT_CFG, count: 30, typed, tempo: ['ruhig', 'normal', 'schnell'][seed % 3] }, R = C.makeRound({ seed, cfg });
    if (seed < 12) assert.deepEqual(R, C.makeRound({ seed, cfg }));
    for (const q of R.questions) if (q.type === 'gate') assert.equal(new Set(q.opts).size, 3);
    for (const [i, r] of R.rows.entries()) {
      assert.notEqual(r.cells[r.path], 'block');
      assert.notEqual(r.cells[r.path], 'come');
      const n = R.rows[i + 1]; if (n) assert.ok(n.z - r.z > 7 + 0.35 * R.v, 'Zeit zum Ausweichen');
    }
    for (const c of R.coins) for (const r of R.rows) if (r.cells[c.lane] === 'block') assert.ok(c.z < r.z || c.z > r.z + 7, 'Münze steckt in einem Block');
  }
});

test('Entgegenkommendes hat freie Bahn, Tempo steigt, Lesezeit bleibt gleich', () => {
  let seen = 0;
  for (let seed = 0; seed < 100; seed++) {
    const R = C.makeRound({ seed, cfg: { ...C.DEFAULT_CFG, count: 30, typed: false } });
    for (const [i, r] of R.rows.entries()) { const l = r.cells.indexOf('come'); if (l < 0) continue; seen++;
      for (const o of R.rows.slice(i + 1)) if (o.cells[l]) { assert.ok(o.z > r.z + r.run + 2.2, 'Bahn frei'); break; }
      assert.equal(C.comeAt(r, r.z), r.z); }
    const q = R.questions; assert.ok(q.at(-1).v > q[0].v * 1.4);
    for (const x of q) assert.ok(Math.abs((x.z - x.show) / x.v - R.read) < 1e-9);
  }
  assert.ok(seen > 500);
});

test('Schreiben: Varianten, Tippfehler, Falsches', () => {
  assert.equal(C.gradeTyped('self-portrait', 'Self portrait'), 2);
  assert.equal(C.gradeTyped('take photos/take pictures', 'take pictures'), 2);
  assert.equal(C.gradeTyped('Fotograf/-in', 'fotografin'), 2);
  assert.equal(C.gradeTyped('(Zimmer)decke', 'Decke'), 2);
  assert.equal(C.gradeTyped('mirror', 'miror'), 1);
  assert.equal(C.gradeTyped('ceiling', 'cieling'), 1);
  assert.equal(C.gradeTyped('desk', 'disk'), 0);
  assert.equal(C.gradeTyped('desk', ''), 0);
});

test('Punkte: Maximum 1000, Raten lohnt sich nicht, Können bei Wörtern schlägt Können beim Laufen', () => {
  const cfg = { ...C.DEFAULT_CFG, count: 30, typed: false }, R = C.makeRound({ seed: 5, cfg });
  const p = (ok, coins, hits) => ({ z: R.length, coins: R.coins.length * coins, hits: R.rows.length * hits, answers: R.questions.map((q, i) => C.grade(q, i < ok * R.questions.length ? 0 : 1)) });
  assert.equal(C.score(R, 60, p(1, 1, 0)).total, 1000);
  assert.equal(C.score(R, 60, p(1 / 3, 0, 1)).word, 0);
  assert.ok(C.score(R, 60, p(0.9, 0.4, 0.4)).total > C.score(R, 60, p(0.4, 1, 0)).total);
});

test('Raum: schummeln mit Position, Münzen und doppelten Antworten bringt nichts', () => {
  let t = 1000; const room = new Room('1', { now: () => t }); room.attachHost(() => {});
  const p = room.join(() => {}, { name: '<b>Eva</b>' }).player; assert.equal(p.name, 'bEva/b');
  room.hostMsg({ t: 'start' }); t += 5100;
  room.playerMsg(p, { t: 'p', z: 1e9, l: 9, a: 0, c: 1e9, h: -5 });
  assert.ok(p.z < 30 && p.coins < 20 && p.hits === 0);
  room.playerMsg(p, { t: 'a', i: 0, a: 0 }); room.playerMsg(p, { t: 'a', i: 0, a: 0 }); assert.equal(p.answers.length, 1);
  room.playerMsg(p, { t: 'fin' }); assert.equal(room.phase, 'race');
});

test('Server: 25 kommen rein, die 26. Person nicht, Runde läuft bis zur Rangliste', async () => {
  process.env.PORT = '0'; const { server, rooms } = await import('../server.js');
  if (!server.listening) await new Promise(r => server.once('listening', r));
  const url = `ws://localhost:${server.address().port}/ws`;
  const all = []; const open = async hello => { const ws = new WebSocket(url), log = []; all.push(ws); ws.on('message', d => log.push(JSON.parse(d))); await new Promise(r => ws.once('open', r)); ws.send(JSON.stringify(hello)); return { log, ws, send: m => ws.send(JSON.stringify(m)), until: async f => { for (let i = 0; i < 400; i++) { const m = log.find(f); if (m) return m; await new Promise(r => setTimeout(r, 10)); } throw new Error('Zeit abgelaufen'); } }; };
  const host = await open({ t: 'create' }), { code } = await host.until(m => m.t === 'hosting');
  const ps = await Promise.all(Array.from({ length: 25 }, (_, i) => open({ t: 'join', code, name: 'Test' })));
  await Promise.all(ps.map(p => p.until(m => m.t === 'joined')));
  assert.match((await (await open({ t: 'join', code, name: 'Zuviel' })).until(m => m.t === 'err')).msg, /voll/);
  assert.match((await (await open({ t: 'join', code: '1', name: 'X' })).until(m => m.t === 'err')).msg, /Code/);
  const room = rooms.get(code); assert.equal(new Set([...room.players.values()].map(p => p.name)).size, 25);
  host.send({ t: 'start' }); await Promise.all(ps.map(p => p.until(m => m.t === 'start')));
  room.startAt = Date.now() - 1; ps.forEach((p, k) => room.round.questions.forEach((q, i) => p.send({ t: 'a', i, a: q.type === 'write' ? q.sol : k === 7 ? 0 : 1 })));
  ps.forEach(p => p.send({ t: 'fin' }));
  const res = await host.until(m => m.t === 'result'); assert.equal(res.rank.length, 25); assert.equal(res.rank[0].id, ps[7].log.find(m => m.t === 'joined').id);
  // Wiederkommen mit demselben Schlüssel behält den Platz
  const { token, id } = ps[3].log.find(m => m.t === 'joined'); ps[3].ws.close();
  assert.equal((await (await open({ t: 'join', code, name: 'egal', token })).until(m => m.t === 'joined')).id, id);
  for (const ws of all) ws.terminate(); server.close();
});
