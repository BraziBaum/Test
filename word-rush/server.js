// Word Rush – kleiner Webserver mit WebSockets. Es wird nichts gespeichert, alles liegt nur im Arbeitsspeicher.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { randomInt, randomUUID } from 'node:crypto';
import { networkInterfaces } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { Room } from './public/room.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public');
const PORT = Number(process.env.PORT ?? 3000);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2' };
const MAX_ROOMS = 100, ROOM_IDLE = 2 * 3600e3;
const rooms = new Map();

const lanAddress = () => {
  const a = Object.values(networkInterfaces()).flat().find(i => i.family === 'IPv4' && !i.internal);
  return a ? `http://${a.address}:${server.address().port}` : null;
};

const server = http.createServer(async (req, res) => {
  let p;
  try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400).end(); return; }
  if (p === '/api/info') {
    // Lokal gestartet: Adresse im Schulnetz mitgeben, damit der QR-Code nicht auf «localhost» zeigt
    res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    res.end(JSON.stringify({ app: 'word-rush', lan: process.env.RENDER ? null : lanAddress() }));
    return;
  }
  const file = path.normalize(path.join(ROOT, p === '/' ? 'index.html' : p));
  if (!file.startsWith(ROOT + path.sep) || !TYPES[path.extname(file)]) { res.writeHead(404).end('Nicht gefunden'); return; }
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)], 'x-content-type-options': 'nosniff',
      'cache-control': p.startsWith('/vendor/') ? 'public, max-age=604800' : 'no-cache' });
    res.end(body);
  } catch { res.writeHead(404).end('Nicht gefunden'); }
});

const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 32 * 1024 });
wss.on('connection', ws => {
  let room = null, player = null, isHost = false, budget = 60;
  const refill = setInterval(() => { budget = Math.min(60, budget + 30); }, 1000);
  const send = m => { if (ws.readyState === 1 && ws.bufferedAmount < 1e6) ws.send(JSON.stringify(m)); };
  ws.alive = true;
  ws.on('pong', () => { ws.alive = true; });
  ws.on('error', () => {});
  ws.on('close', () => { clearInterval(refill); room?.detach(send); });
  ws.on('message', data => {
    if (--budget < 0) return;
    let m; try { m = JSON.parse(data); } catch { return; }
    if (!m || typeof m !== 'object') return;
    if (!room) {
      if (m.t === 'create') {
        if (rooms.size >= MAX_ROOMS) return send({ t: 'err', msg: 'Zurzeit sind zu viele Räume offen.' });
        let code; do code = String(randomInt(10000, 100000)); while (rooms.has(code));
        room = new Room(code, { token: randomUUID() }); rooms.set(code, room); isHost = true;
        send({ t: 'hosting', code, token: room.token }); room.attachHost(send);
      } else if (m.t === 'host') {
        const r = rooms.get(String(m.code));
        if (!r || r.token !== m.token) return send({ t: 'gone' });
        room = r; isHost = true; send({ t: 'hosting', code: r.code, token: r.token }); r.attachHost(send);
      } else if (m.t === 'join') {
        const r = rooms.get(String(m.code));
        if (!r) return send({ t: 'err', gone: true, msg: 'Diesen Code gibt es nicht. Schau nochmals genau hin.' });
        const out = r.join(send, { name: m.name, look: m.look, token: typeof m.token === 'string' ? m.token.slice(0, 60) : '' });
        if (out.err) return send({ t: 'err', msg: out.err });
        room = r; player = out.player;
      }
      return;
    }
    if (isHost) room.hostMsg(m);
    else if (room.players.get(player.id) === player && player.send === send) room.playerMsg(player, m);
  });
});

setInterval(() => { for (const r of rooms.values()) r.tick(); }, 200).unref();
setInterval(() => {
  for (const ws of wss.clients) { if (!ws.alive) ws.terminate(); else { ws.alive = false; ws.ping(); } }
  for (const [c, r] of rooms) if (Date.now() - r.touched > ROOM_IDLE) { r.all({ t: 'gone' }); rooms.delete(c); }
}, 20000).unref();

server.listen(PORT, () => {
  console.log(`Word Rush läuft:  http://localhost:${server.address().port}`);
  if (!process.env.RENDER && lanAddress()) console.log(`Im gleichen WLAN: ${lanAddress()}`);
});
export { server, rooms };
