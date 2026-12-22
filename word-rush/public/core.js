// Gemeinsame Spielregeln: läuft auf dem Server UND im Browser.
// Wörter, Fragen, Streckenbau und Punkte stehen nur hier.

export const MAX_PLAYERS = 25;
export const LANES = [-2.4, 0, 2.4];

// [Englisch, Deutsch, Wortart]  – aus «Unit 6: Intriguing devices»
export const UNITS = {
  key: { name: 'Keywords', words: [
    ['camera', 'Kamera, Fotoapparat', 'n'], ['computer', 'Computer', 'n'], ['device', 'Gerät, Apparat', 'n'],
    ['electronic', 'elektronisch', 'adj'], ['funny', 'lustig, witzig', 'adj'], ['mysterious', 'geheimnisvoll, mysteriös', 'adj'],
    ['photographer', 'Fotograf/-in', 'n'], ['robot', 'Roboter', 'n'], ['romantic', 'romantisch', 'adj'], ['screen', 'Bildschirm', 'n'],
  ] },
  machines: { name: 'Machines that take pictures', words: [
    ['advantage', 'Vorteil', 'n'], ['clever', 'klug, gescheit', 'adj'], ['complicated', 'kompliziert', 'adj'], ['flat', 'flach', 'adj'],
    ['fun fact', 'witzige Tatsache', 'n'], ['history', 'Geschichte', 'n'], ['intriguing', 'faszinierend, interessant', 'adj'],
    ['leather', 'Leder', 'n'], ['light', 'leicht', 'adj'], ['made of wood', 'aus Holz gemacht', 'adj'], ['mirror', 'Spiegel', 'n'],
    ['model', 'Modell', 'n'], ['photograph', 'Fotografie', 'n'], ['round', 'rund, rundlich', 'adj'],
    ['science fiction', 'Science-Fiction', 'n'], ['selfie', 'Selfie', 'n'], ['self-portrait', 'Selbstporträt', 'n'],
    ['shape', 'Form, Gestalt', 'n'], ['slow', 'langsam', 'adj'], ['social media', 'Social Media, soziale Medien', 'n'],
    ['store', 'speichern, lagern', 'v'], ['take photos/take pictures', 'Fotos machen, Bilder machen', 'v'], ['technology', 'Technologie, Technik', 'n'],
  ] },
  story: { name: 'A science fiction story', words: [
    ['assume', 'annehmen, vermuten', 'v'], ['ball', 'Ball, Kugel', 'n'], ['broken', 'kaputt', 'adj'], ['ceiling', '(Zimmer)decke', 'n'],
    ['coffee', 'Kaffee', 'n'], ['confused', 'verwirrt', 'adj'], ['desk', 'Schreibtisch', 'n'], ['ending', 'Ende, Schluss, Ausgang', 'n'],
    ['enter', 'betreten, eintippen', 'v'], ['have luck', 'Glück haben', 'v'], ['human', 'Mensch, menschliches Wesen', 'n'],
    ['immediately', 'sofort, gleich', 'adv'], ['knob', 'Knopf, Drehknopf', 'n'], ['mess up', 'durcheinanderbringen, vermasseln', 'v'],
    ['power', 'Macht, Kraft', 'n'], ['prototype', 'Prototyp', 'n'], ['return', 'zurückkehren', 'v'], ['reusable', 'wiederverwendbar', 'adj'],
    ['scary', 'unheimlich, furchterregend', 'adj'], ['serious', 'ernst, ernsthaft', 'adj'], ['smile', 'lächeln', 'v'], ['solution', 'Lösung', 'n'],
    ['suddenly', 'plötzlich', 'adv'], ['touch screen', 'Touchscreen', 'n'], ['unfinished', 'unvollendet', 'adj'],
    ['usual', 'üblich, gewöhnlich', 'adj'], ['wireless', 'drahtlos', 'adj'], ['work', 'funktionieren', 'v'],
  ] },
};

export const THEMES = { winter: 'Winterdorf', stadt: 'Grossstadt', strand: 'Strand', weltraum: 'Weltraum' };
export const TEMPOS = {
  ruhig: { name: 'Gemütlich', v: 12, read: 7 },
  normal: { name: 'Normal', v: 15, read: 5.8 },
  schnell: { name: 'Schnell', v: 19, read: 4.8 },
};
/** Tempo steigt von der ersten zur letzten Frage um 45 % */
export const RAMP = 0.45;
/** Entgegenkommende Hindernisse fahren mit 90 % des Lauftempos auf die Figur zu */
export const COME = 0.9;
export const TYPE_SECONDS = 20;

export const DEFAULT_CFG = {
  theme: 'winter', units: ['key', 'machines', 'story'], custom: '', count: 15,
  dir: 'mix', tempo: 'normal', typed: true, weight: 60,
};

/** Prüft Einstellungen aus dem Netz und gibt immer eine gültige Fassung zurück. */
export function cleanCfg(c = {}) {
  c = c && typeof c === 'object' ? c : {};
  const pick = (v, ok, d) => (ok.includes(v) ? v : d), D = DEFAULT_CFG;
  return {
    theme: pick(c.theme, Object.keys(THEMES), D.theme),
    units: Array.isArray(c.units) ? Object.keys(UNITS).filter(u => c.units.includes(u)) : D.units,
    custom: String(c.custom ?? '').slice(0, 6000),
    count: pick(+c.count, [10, 15, 20, 30], D.count),
    dir: pick(c.dir, ['mix', 'de', 'en'], D.dir),
    tempo: pick(c.tempo, Object.keys(TEMPOS), D.tempo),
    typed: c.typed !== false,
    weight: pick(+c.weight, [50, 60, 70, 80], D.weight),
  };
}

/** Eigene Wörter: eine Zeile «englisch = deutsch». */
export function parseCustom(text) {
  const out = [];
  for (const line of String(text).split('\n')) {
    const m = line.match(/^\s*(.+?)\s*(?:=|;|\t)\s*(.+?)\s*$/);
    if (m && out.length < 150) out.push([m[1].slice(0, 40), m[2].slice(0, 60), '?']);
  }
  return out;
}

export function pool(cfg) {
  const seen = new Set();
  return [...cfg.units.flatMap(u => UNITS[u].words), ...parseCustom(cfg.custom)]
    .filter(w => !seen.has(w[0].toLowerCase()) && seen.add(w[0].toLowerCase()));
}

// ---------- Zufall mit Startwert: alle Geräte bauen dieselbe Strecke ----------
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function shuffle(list, r) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

// ---------- Antworten ----------
/** «(Zimmer)decke» → Zimmerdecke, decke · «Fotograf/-in» → Fotograf, Fotografin */
export function variants(s) {
  const out = new Set();
  for (const part of s.split(/[,/](?!-)/).map(x => x.trim()).filter(Boolean)) {
    const f = part.match(/^(.*)\/-(\w+)$/);
    if (f) { out.add(f[1]); out.add(f[1] + f[2]); continue; }
    if (/\(.*\)/.test(part)) { out.add(part.replace(/[()]/g, '')); out.add(part.replace(/\(.*?\)/g, '').trim()); continue; }
    out.add(part);
  }
  return [...out];
}
const norm = s => s.toLowerCase().trim().replace(/^to\s+/, '').replace(/ß/g, 'ss').replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/[\s\-'’.!]/g, '');

function distance(a, b) { // Damerau-Levenshtein: vertauschte Nachbarn zählen als ein Fehler
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[a.length][b.length];
}
/** 2 = richtig, 1 = fast (ein Buchstabe daneben, ab 5 Buchstaben), 0 = falsch */
export function gradeTyped(solution, text) {
  const t = norm(String(text ?? '').slice(0, 80));
  if (!t) return 0;
  const sols = variants(solution).map(norm);
  if (sols.includes(t)) return 2;
  return sols.some(s => s.length >= 5 && distance(s, t) === 1) ? 1 : 0;
}
/** Kurze Form für die Tore, damit sie auf dem Handy lesbar bleibt. */
export function short(s) {
  if (s.length <= 16 && !/take photos/.test(s)) return s;
  const v = s.split(/[,/](?!-)/).map(x => x.trim());
  return v.reduce((a, b) => (b.length < a.length ? b : a));
}

// Zu ähnliche Bedeutungen nie gleichzeitig zur Wahl stellen
const TOO_CLOSE = [['mysterious', 'scary'], ['mysterious', 'intriguing'], ['screen', 'touch screen'], ['funny', 'fun fact'],
  ['computer', 'device'], ['camera', 'device'], ['electronic', 'wireless'], ['photograph', 'selfie'], ['self-portrait', 'selfie']];
const close = (a, b) => TOO_CLOSE.some(p => p.includes(a[0]) && p.includes(b[0])) ||
  variants(a[1]).some(x => variants(b[1]).map(norm).includes(norm(x)));

function makeQuestions(words, all, cfg, r) {
  return words.map((w, i) => {
    if (cfg.typed && i % 5 === 4) return { type: 'write', w, ask: w[1], sol: w[0] };
    const toEn = cfg.dir === 'en' ? true : cfg.dir === 'de' ? false : r() < 0.5;
    const others = shuffle(all.filter(x => x[0] !== w[0] && !close(x, w)), r);
    others.sort((a, b) => (b[2] === w[2]) - (a[2] === w[2])); // gleiche Wortart zuerst
    const wrong = [];
    for (const o of others) if (wrong.length < 2 && !wrong.some(x => close(x, o))) wrong.push(o);
    const side = toEn ? 0 : 1;
    // Richtige Antwort steht intern immer an Stelle 0, gemischt wird pro Person (laneOrder)
    return { type: 'gate', w, toEn, ask: toEn ? w[1] : w[0].replace('/', ' / '), sol: w[side].replace('/', ' / '), opts: [w, ...wrong].map(x => short(x[side])) };
  });
}

/** Baut eine ganze Runde aus Startwert und Einstellungen. Gleiche Eingabe = gleiche Runde. */
export function makeRound({ seed, cfg, only }) {
  const r = rng(seed), all = pool(cfg);
  let words = shuffle(only?.length ? all.filter(w => only.includes(w[0])) : all, r);
  words = words.slice(0, Math.min(cfg.count, words.length));
  const questions = makeQuestions(words, all, cfg, r);
  const { v, read } = TEMPOS[cfg.tempo];
  const rows = [], coins = [];
  const vmax = v * (1 + RAMP);
  let z = v * 2.2, lane = 1, seconds = 3;
  questions.forEach((q, qi) => {
    const hard = qi / Math.max(1, questions.length - 1); // Hindernisse werden dichter
    q.v = v * (1 + RAMP * hard); // Tempo auf dem Weg zu dieser Frage
    q.level = 1 + Math.min(3, Math.floor(hard * 4));
    const gap = q.v * (1.5 - 0.38 * hard), n = 4 + Math.round(hard * 2), start = z, first = rows.length;
    let from = z, clear = -1; // clear: Spur, die ein entgegenkommendes Hindernis zum Anrollen braucht
    for (let k = 0; k < n; k++) {
      z += gap;
      const next = Math.max(0, Math.min(2, lane + Math.floor(r() * 3) - 1));
      const cells = ['', '', ''], kind = r();
      if (kind < 0.42) { // Blöcke: ausweichen
        const free = shuffle([0, 1, 2].filter(l => l !== next), r);
        cells[free[0]] = 'block'; if (r() < 0.35 + hard * 0.4) cells[free[1]] = 'block';
        if (qi > 0 && free[0] !== clear && r() < 0.4 + hard * 0.4) cells[free[0]] = 'come';
      } else { // springen oder ducken, teils über alle Spuren
        const t = kind < 0.74 ? 'low' : 'high', wide = r() < 0.3 + hard * 0.4;
        for (let l = 0; l < 3; l++) if (wide || l === next || r() < 0.4) cells[l] = t;
      }
      if (clear >= 0) cells[clear] = '';
      clear = cells.indexOf('come');
      rows.push({ z, cells, path: next });
      for (let c = Math.max(from + 9, z - gap + 6); c < z - 4; c += 2.2) coins.push({ z: c, lane: next, y: 0.9 });
      if (cells[next] === 'low') for (const [dz, y] of [[-2.2, 2], [0, 2.6], [2.2, 2]]) coins.push({ z: z + dz, lane: next, y });
      lane = next; from = z;
    }
    // Anrollstrecke: bis zur übernächsten Reihe ist die Spur frei
    for (let i = first; i < rows.length; i++) rows[i].run = Math.min(38, i + 2 < rows.length ? rows[i + 2].z - rows[i].z - 9 : 38);
    z += q.v * 0.9;
    q.show = z; // ab hier ist die Frage sichtbar
    z += q.type === 'gate' ? q.v * read : q.v * 1.2;
    q.z = z;
    z += q.v * 0.7;
    seconds += (z - start) / q.v + (q.type === 'write' ? 9 : 0);
  });
  coins.sort((a, b) => a.z - b.z);
  const length = z + v * 1.5;
  return { questions, rows, coins, length, v, vmax, read, seconds, maxRaw: questions.reduce((s, q) => s + (q.type === 'write' ? 2 : 1), 0) };
}

/** Wo ein entgegenkommendes Hindernis steht, wenn die Figur bei z ist. Es trifft immer genau bei row.z ein, auf jedem Gerät gleich. */
export const comeAt = (row, z) => row.z + Math.min(row.run, (row.z - z) * COME);

/** Spurreihenfolge pro Person: Abschauen bei der Nachbarin oder beim Nachbarn hilft nicht. */
export function laneOrder(seed, pid, qi) { return shuffle([0, 1, 2], rng(seed ^ Math.imul(pid + 1, 7919) ^ Math.imul(qi + 1, 104729))); }

// ---------- Punkte ----------
export function countBefore(list, z) { // sortiert nach z
  let a = 0, b = list.length;
  while (a < b) { const m = (a + b) >> 1; if (list[m].z <= z) a = m + 1; else b = m; }
  return a;
}
/**
 * Total 1000 Punkte: «weight» % für Wörter, der Rest fürs Laufen.
 * Wörter: Tor richtig +1, falsch −0,5 (blosses Raten ergibt so im Schnitt 0), schreiben 2 / fast 1 / falsch 0.
 * Laufen: 60 % Anteil gesammelter Münzen, 40 % Anteil sauber gemeisterter Hindernisse.
 */
export function score(round, weight, p) {
  const raw = p.answers.reduce((s, a) => s + a.raw, 0);
  const word = weight * 10 * Math.max(0, raw) / round.maxRaw;
  const passed = countBefore(round.rows, p.z);
  const run = (1000 - weight * 10) * (0.6 * Math.min(p.coins, round.coins.length) / Math.max(1, round.coins.length)
    + 0.4 * Math.max(0, passed - p.hits) / Math.max(1, round.rows.length));
  return { word: Math.round(word), run: Math.round(run), total: Math.round(word) + Math.round(run) };
}
export function grade(q, a) {
  if (q.type === 'write') { const g = gradeTyped(q.sol, a); return { raw: g, ok: g > 0, exact: g === 2 }; }
  const ok = a === 0; return { raw: ok ? 1 : -0.5, ok, exact: ok };
}
