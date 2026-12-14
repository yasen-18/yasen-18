#!/usr/bin/env node
/**
 * DOOM PROFILE GENERATOR: draws every image in assets/ for README.md.
 *
 * Daily images (redrawn by .github/workflows/doom.yml):
 *   banner.svg                        the throne room: Sofia weather, latest commits, a tome per language
 *   decrees-dark.svg / -light.svg     commits, pull requests, stars, best streak
 *   conquest-<repo>-dark/light.svg    one card per project in config.conquests
 *   README.md                         the "currently conquering" line and the card grid, between <!-- markers -->
 *
 * Static images (only drawn with --static; nothing in the workflow touches them):
 *   title-<name>-dark/light.svg, portrait.svg, footer.svg
 *
 * No dependencies; Node 20+ (global fetch).
 *   GITHUB_TOKEN=... node scripts/doom.mjs [--static] [--out assets] [--readme README.md]
 *   --weather snow,night   preview another sky: clear | partly | overcast | fog | rain | snow | storm, day | night
 *   --cache data.json      save the fetched data and reuse it on the next run (handy while tweaking the art)
 *   --base URL             where README.md loads the images from (default: raw files on the main branch)
 */
import { mkdir, readFile, readdir, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import CONFIG from './config.mjs';

const arg = (name, fallback = null) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : fallback;
};
const flag = (name) => process.argv.includes(`--${name}`);

const OUT_DIR = arg('out', 'assets');
const README = arg('readme', 'README.md');
const IMAGE_BASE = arg('base', `https://raw.githubusercontent.com/${CONFIG.user}/${CONFIG.user}/main/assets`);
const TOKEN = process.env.GITHUB_TOKEN;

/* ==================================================================== data */

const HEADERS = {
  Accept: 'application/vnd.github+json',
  'User-Agent': 'doom-profile-generator',
  ...(TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {}),
};

async function rest(path) {
  const res = await fetch(`https://api.github.com${path}`, { headers: HEADERS });
  if (!res.ok) throw new Error(`GET ${path} -> ${res.status}`);
  return res.json();
}

async function graphql(query, variables) {
  if (!TOKEN) throw new Error('no GITHUB_TOKEN');
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { ...HEADERS, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables }),
  });
  const json = await res.json();
  if (!res.ok || json.errors) throw new Error(`GraphQL -> ${res.status} ${JSON.stringify(json.errors ?? json)}`);
  return json.data;
}

/** Every year since the account was created, in one GraphQL request (one year per alias). */
async function contributions(login, createdAt) {
  const now = new Date();
  const years = [];
  for (let y = new Date(createdAt).getUTCFullYear(); y <= now.getUTCFullYear(); y++) years.push(y);
  const fields = years
    .map((y) => {
      const to = y === now.getUTCFullYear() ? now.toISOString() : `${y}-12-31T23:59:59Z`;
      return `y${y}: contributionsCollection(from: "${y}-01-01T00:00:00Z", to: "${to}") {
        totalCommitContributions
        contributionCalendar { weeks { contributionDays { date contributionCount } } }
      }`;
    })
    .join('\n');
  const { user } = await graphql(
    `query ($login: String!) { user(login: $login) { pullRequests { totalCount } ${fields} } }`,
    { login },
  );
  const collections = years.map((y) => user[`y${y}`]);
  return {
    commitTotal: collections.reduce((sum, c) => sum + c.totalCommitContributions, 0),
    prTotal: user.pullRequests.totalCount,
    days: collections.flatMap((c) =>
      c.contributionCalendar.weeks.flatMap((w) => w.contributionDays).map((d) => ({ date: d.date, count: d.contributionCount })),
    ),
  };
}

/** Without a token GraphQL is closed, so count with the search API and build the streak from commit dates. */
async function fallbackStats(login, commits) {
  const total = (q) => rest(`/search/${q}&per_page=1`).then((r) => r.total_count);
  const perDay = {};
  for (const c of commits) perDay[localTime(new Date(c.date)).date] = (perDay[localTime(new Date(c.date)).date] ?? 0) + 1;
  return {
    commitTotal: await total(`commits?q=author:${login}`).catch(() => commits.length),
    prTotal: await total(`issues?q=author:${login}+type:pr`).catch(() => 0),
    days: Object.entries(perDay).map(([date, count]) => ({ date, count })),
  };
}

async function loadGitHub() {
  const login = CONFIG.user;
  const profile = await rest(`/users/${login}`);
  const repos = (await rest(`/users/${login}/repos?per_page=100&type=owner&sort=pushed`)).filter((r) => !r.fork);

  // Bytes per language across all repos: one tome per language, thickest first.
  const bytes = {};
  await Promise.all(
    repos.map(async (r) => {
      const langs = await rest(`/repos/${login}/${r.name}/languages`).catch(() => ({}));
      for (const [lang, size] of Object.entries(langs)) bytes[lang] = (bytes[lang] ?? 0) + size;
    }),
  );
  const languages = Object.entries(bytes)
    .sort((a, b) => b[1] - a[1])
    .map(([lang]) => lang);

  // Your own commits (the bot's commits don't count) across the most recently pushed repos.
  const lists = await Promise.all(
    repos
      .filter((r) => r.size > 0)
      .slice(0, 10)
      .map((r) =>
        rest(`/repos/${login}/${r.name}/commits?author=${login}&per_page=100`)
          .then((list) => list.map((c) => ({ repo: r.name, date: c.commit.author.date, message: c.commit.message.split('\n')[0] })))
          .catch(() => []),
      ),
  );
  const all = lists.flat().sort((a, b) => b.date.localeCompare(a.date));
  const lastCommit = {};
  for (const c of all) lastCommit[c.repo] ??= c.date;

  let stats;
  try {
    stats = await contributions(login, profile.created_at);
  } catch (err) {
    console.warn(`Contribution calendar unavailable (${err.message}); counting with the search API instead.`);
    stats = await fallbackStats(login, all);
  }
  return { profile, repos, languages, commits: all.slice(0, CONFIG.commits), lastCommit, ...stats };
}

function weatherKind(code) {
  if (code <= 1) return 'clear';
  if (code === 2) return 'partly';
  if (code === 3) return 'overcast';
  if (code === 45 || code === 48) return 'fog';
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return 'rain';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  if (code >= 95) return 'storm';
  return 'partly';
}

async function loadWeather(now) {
  const { latitude, longitude, timeZone } = CONFIG;
  try {
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}` +
      `&current=temperature_2m,weather_code,is_day&timezone=${encodeURIComponent(timeZone)}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const { current } = await res.json();
    return { kind: weatherKind(current.weather_code), day: current.is_day === 1, temperature: current.temperature_2m };
  } catch (err) {
    console.warn(`Weather unavailable (${err.message}); drawing a clear sky.`);
    return { kind: 'clear', day: now.hour >= 7 && now.hour < 18, temperature: null };
  }
}

function localTime(date = new Date()) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: CONFIG.timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(date)
      .map((x) => [x.type, x.value]),
  );
  return { date: `${p.year}-${p.month}-${p.day}`, month: +p.month, hour: +p.hour };
}

const addDays = (iso, k) => new Date(Date.parse(`${iso}T00:00:00Z`) + k * 864e5).toISOString().slice(0, 10);

/** Longest run of consecutive days with at least one contribution. */
function bestStreak(days, today) {
  const active = [...new Set(days.filter((d) => d.count > 0 && d.date <= today).map((d) => d.date))].sort();
  let best = 0;
  let run = 0;
  let prev = null;
  for (const d of active) {
    run = prev && addDays(prev, 1) === d ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  return best;
}

/* ================================================================ drawing */

// The palette. Dark = Doom's war room; light = a royal decree on parchment.
const THEMES = {
  dark: {
    bg: '#10141A', panel: '#161C24', edge: '#2B3138', text: '#E8EDF2', muted: '#8C98A6',
    gold: '#C9A227', goldHi: '#E6C14A', goldLo: '#6E5712', accent: '#39FF14', accent2: '#2E7D32',
    plate: ['#2B3138', '#151A21'], title: '#E6C14A', glow: 0.55,
  },
  light: {
    bg: '#F4EBD3', panel: '#FBF5E4', edge: '#D8C38A', text: '#1A2B1C', muted: '#5E513A',
    gold: '#A8841C', goldHi: '#C9A227', goldLo: '#C9B37A', accent: '#1B5E20', accent2: '#2E7D32',
    plate: ['#FBF5E4', '#EADBB0'], title: '#1B5E20', glow: 0,
  },
};
const GOLD = '#C9A227';
const NEON = '#39FF14';
const SANS = `-apple-system, BlinkMacSystemFont, 'Segoe UI', 'Noto Sans', Helvetica, Arial, sans-serif`;
const MONO = `ui-monospace, SFMono-Regular, 'SF Mono', Menlo, Consolas, 'Liberation Mono', monospace`;

// GitHub's own language colours (github-linguist).
const LANG_COLORS = {
  HTML: '#e34c26', CSS: '#663399', SCSS: '#c6538c', JavaScript: '#f1e05a', TypeScript: '#3178c6',
  Rust: '#dea584', Python: '#3572a5', PowerShell: '#012456', Shell: '#89e051', Batchfile: '#c1f12e',
  Java: '#b07219', Kotlin: '#a97bff', 'C#': '#178600', 'C++': '#f34b7d', C: '#555555', Go: '#00add8',
  Lua: '#000080', Luau: '#00a2ff', Swift: '#f05138', PHP: '#4f5d95', Ruby: '#701516', Dart: '#00b4ab',
  Vue: '#41b883', Svelte: '#ff3e00', Astro: '#ff5a03', 'Jupyter Notebook': '#da5b0b', GDScript: '#355570',
  NSIS: '#6e6e6e', Dockerfile: '#384d54', Makefile: '#427819', Zig: '#ec915c', Haskell: '#5e5086',
};
const ABBR = { JavaScript: 'JS', TypeScript: 'TS', Python: 'PY', Rust: 'RS', PowerShell: 'PS', Batchfile: 'BAT', 'C#': 'CS', 'C++': 'CPP', 'Jupyter Notebook': 'NB' };
const langColor = (lang) => LANG_COLORS[lang] ?? '#8b949e';
const abbr = (lang) => ABBR[lang] ?? lang.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);

const n = (v) => Math.round(v * 100) / 100;
const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const rect = (x, y, w, h, fill, extra = '') =>
  `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${fill}"${extra}/>`;
const text = (str, x, y, { size, font = SANS, weight, fill, extra = '' }) =>
  `<text x="${n(x)}" y="${n(y)}" font-family="${font}" font-size="${size}"${weight ? ` font-weight="${weight}"` : ''} fill="${fill}"${extra}>${esc(str)}</text>`;
const svg = (w, h, label, body, style = '') =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)}">` +
  `<title>${esc(label)}</title>${style ? `<style>${style}</style>` : ''}${body}</svg>\n`;
const REDUCED = `@media (prefers-reduced-motion:reduce){*{animation:none!important}}`;

const rgb = (c) => c.slice(1).match(/../g).map((h) => parseInt(h, 16));
const mix = (a, b, t) =>
  '#' + rgb(a).map((v, i) => Math.round(v + (rgb(b)[i] - v) * t).toString(16).padStart(2, '0')).join('');
const luminance = (c) => rgb(c).reduce((sum, v, i) => sum + (v / 255) * [0.2126, 0.7152, 0.0722][i], 0);

/** Rows like ['.##.', '#..#'] in one colour, as one path with horizontal runs merged. */
function bitmap(rows, x, y, px, fill, extra = '') {
  let d = '';
  rows.forEach((row, ry) => {
    for (let c = 0; c < row.length; c++) {
      if (row[c] !== '#') continue;
      let end = c;
      while (row[end] === '#') end++;
      d += `M${n(x + c * px)} ${n(y + ry * px)}h${n((end - c) * px)}v${n(px)}h${n(-(end - c) * px)}z`;
      c = end;
    }
  });
  return d ? `<path d="${d}" fill="${fill}"${extra}/>` : '';
}

/** Multi-colour pixel art: each character in `rows` is looked up in `palette` ('.' = transparent). */
function sprite(rows, palette, x, y, px) {
  const paths = {};
  rows.forEach((row, ry) => {
    for (let c = 0; c < row.length; c++) {
      const ch = row[c];
      if (!palette[ch]) continue;
      let end = c;
      while (row[end] === ch) end++;
      paths[ch] = (paths[ch] ?? '') + `M${n(x + c * px)} ${n(y + ry * px)}h${n((end - c) * px)}v${n(px)}h${n(-(end - c) * px)}z`;
      c = end - 1;
    }
  });
  return Object.keys(palette)
    .filter((ch) => paths[ch])
    .map((ch) => `<path d="${paths[ch]}" fill="${palette[ch]}"/>`)
    .join('');
}

/** Builds a symmetric sprite from its left half. The right half is the shadow side, so `shade` darkens it. */
const mirror = (half, { odd = false, shade = {} } = {}) =>
  half.map((row) => row + [...(odd ? row.slice(0, -1) : row)].reverse().map((ch) => shade[ch] ?? ch).join(''));

// 5x7 pixel font for the name plate, titles and numbers.
const FONT = {
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  B: ['####.', '#...#', '#...#', '####.', '#...#', '#...#', '####.'],
  C: ['.###.', '#...#', '#....', '#....', '#....', '#...#', '.###.'],
  D: ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  F: ['#####', '#....', '#....', '####.', '#....', '#....', '#....'],
  G: ['.###.', '#...#', '#....', '#.###', '#...#', '#...#', '.###.'],
  H: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  I: ['.###.', '..#..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  J: ['..###', '...#.', '...#.', '...#.', '...#.', '#..#.', '.##..'],
  K: ['#...#', '#..#.', '#.#..', '##...', '#.#..', '#..#.', '#...#'],
  L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
  M: ['#...#', '##.##', '#.#.#', '#.#.#', '#...#', '#...#', '#...#'],
  N: ['#...#', '#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  P: ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'],
  Q: ['.###.', '#...#', '#...#', '#...#', '#.#.#', '#..#.', '.##.#'],
  R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
  S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  U: ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  V: ['#...#', '#...#', '#...#', '#...#', '#...#', '.#.#.', '..#..'],
  W: ['#...#', '#...#', '#...#', '#.#.#', '#.#.#', '#.#.#', '.#.#.'],
  X: ['#...#', '#...#', '.#.#.', '..#..', '.#.#.', '#...#', '#...#'],
  Y: ['#...#', '#...#', '.#.#.', '..#..', '..#..', '..#..', '..#..'],
  Z: ['#####', '....#', '...#.', '..#..', '.#...', '#....', '#####'],
  0: ['.###.', '#...#', '#..##', '#.#.#', '##..#', '#...#', '.###.'],
  1: ['..#..', '.##..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  2: ['.###.', '#...#', '....#', '...#.', '..#..', '.#...', '#####'],
  3: ['####.', '....#', '....#', '.###.', '....#', '....#', '####.'],
  4: ['...#.', '..##.', '.#.#.', '#..#.', '#####', '...#.', '...#.'],
  5: ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.'],
  6: ['..##.', '.#...', '#....', '####.', '#...#', '#...#', '.###.'],
  7: ['#####', '....#', '...#.', '..#..', '.#...', '.#...', '.#...'],
  8: ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'],
  9: ['.###.', '#...#', '#...#', '.####', '....#', '...#.', '.##..'],
  '>': ['.....', '#....', '.#...', '..#..', '.#...', '#....', '.....'],
  '-': ['.....', '.....', '.....', '.###.', '.....', '.....', '.....'],
  _: ['.....', '.....', '.....', '.....', '.....', '.....', '#####'],
  '.': ['.....', '.....', '.....', '.....', '.....', '.....', '..#..'],
  ',': ['.....', '.....', '.....', '.....', '.....', '..#..', '.#...'],
  ':': ['.....', '..#..', '.....', '.....', '.....', '..#..', '.....'],
  '!': ['..#..', '..#..', '..#..', '..#..', '..#..', '.....', '..#..'],
  '?': ['.###.', '#...#', '....#', '...#.', '..#..', '.....', '..#..'],
  "'": ['..#..', '..#..', '.#...', '.....', '.....', '.....', '.....'],
  '/': ['....#', '....#', '...#.', '..#..', '.#...', '#....', '#....'],
  '(': ['...#.', '..#..', '.#...', '.#...', '.#...', '..#..', '...#.'],
  ')': ['.#...', '..#..', '...#.', '...#.', '...#.', '..#..', '.#...'],
  '+': ['.....', '..#..', '..#..', '#####', '..#..', '..#..', '.....'],
  '#': ['.#.#.', '.#.#.', '#####', '.#.#.', '#####', '.#.#.', '.#.#.'],
  '*': ['..#..', '..#..', '#####', '.###.', '.#.#.', '#...#', '.....'],
  '°': ['.##..', '#..#.', '.##..', '.....', '.....', '.....', '.....'],
  ' ': ['.....', '.....', '.....', '.....', '.....', '.....', '.....'],
};
const pixelText = (str, x, y, px, fill, extra = '') =>
  [...String(str).toUpperCase()].map((ch, i) => bitmap(FONT[ch] ?? FONT[' '], x + i * 6 * px, y, px, fill, extra)).join('');
const pixelWidth = (str, px) => (String(str).length * 6 - 1) * px;
const pixelCenter = (str, cx, y, px, fill, extra = '') => pixelText(str, cx - pixelWidth(str, px) / 2, y, px, fill, extra);

/** Deterministic random numbers from a string, so the stone wall looks the same every day. */
function seeded(str) {
  let h = 2166136261;
  for (const ch of str) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => {
    h += 0x6d2b79f5;
    let t = h;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function wrap(str, maxChars, maxLines) {
  const lines = [];
  let line = '';
  for (const word of str.split(/\s+/)) {
    if (line && `${line} ${word}`.length > maxChars) {
      lines.push(line);
      line = word;
    } else line = line ? `${line} ${word}` : word;
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    lines.length = maxLines;
    const last = lines[maxLines - 1];
    lines[maxLines - 1] = `${last.length + 3 > maxChars ? last.replace(/\s*\S*$/, '') : last}...`;
  }
  return lines;
}

/* ---- shared sprites ---------------------------------------------------- */

// Green flame, three frames shown one after another (a = outer ... d = white-hot core).
const FLAME_FRAMES = [
  ['....a.....', '....aa....', '...aba....', '...abba...', '..abbba..a', '..abcba.aa', '.abccbaaba', '.abccbbba.', 'abcdccbba.', 'abcddccba.', 'abcddcccba', 'abcdddccba', '.abcddcba.', '..abbbba..'],
  ['.....a....', '....aa....', '....aba...', '...abba...', 'a..abbba..', 'aa.abcba..', 'abaabccba.', '.abbbccba.', '.abbccdcba', '.abccddcba', 'abcccddcba', 'abccdddcba', '.abcddcba.', '..abbbba..'],
  ['...a......', '...a...a..', '..aba..a..', '..abba.aa.', '.abbbaaba.', '.abcbbbba.', 'abccbcba..', 'abccccba..', 'abcdccbba.', 'abcddcccba', 'abcdddccba', 'abcdddccba', '.abcddcba.', '..abbbba..'],
];
const FLAME_COLORS = { a: '#1B5E20', b: '#2E9E3A', c: NEON, d: '#E2FFD6' };
// Each frame is drawn once in <defs>; every flame is three <use> copies, which keeps the footer small.
const FLAME_DEFS = FLAME_FRAMES.map((rows, i) => `<g id="flame${i}">${sprite(rows, FLAME_COLORS, 0, 0, 1)}</g>`).join('');
const flame = (x, y, px, delay = 0) =>
  FLAME_FRAMES.map(
    (_, i) =>
      `<g class="frame" style="animation-delay:${n(delay + i * 0.15)}s"><use href="#flame${i}" transform="translate(${n(x)} ${n(y)}) scale(${n(px)})"/></g>`,
  ).join('');
// One frame visible at a time: frame i is shown during the i-th third of a 0.45 s cycle.
const FLAME_STYLE = `.frame{opacity:0;animation:frame .45s steps(1,end) infinite}@keyframes frame{0%{opacity:1}33.33%{opacity:0}}`;

// Shared pixel palette for the hooded, iron-masked characters.
const HOOD = {
  o: '#07090C', k: '#030405', d: '#0F3D14', g: '#1B5E20', G: '#2E7D32', h: '#4CAF50',
  s: '#3A424C', S: '#7C8794', L: '#B7C2CE', W: '#E3E9EF', e: NEON, y: GOLD, Y: '#F0D060', t: '#2A2F36', w: '#9AA4AF',
};
const SHADE = { h: 'G', W: 'L', L: 'S', S: 's' };

// The Doom-cat: a cat in a green hood and a tiny iron mask. Left half; the right half is mirrored.
const CAT = mirror(
  [
    '..o.....',
    '..oo....',
    '..ogo...',
    '..oGgooo',
    '.odGGGGG',
    '.odGhGGG',
    '.odGkkkk',
    '.odkLLLL',
    '.odkLeeL',
    'wwdkSLLS',
    '.odksSos',
    '.odGkkyy',
    'odGGhGGy',
    'odGGhGGG',
    'odGhGGGG',
    'odGhGGGG',
    'odSSGGGG',
    'oooooooo',
  ],
  { odd: true, shade: SHADE },
);
const CAT_TAIL = ['....oo', '...oto', '...oto', '..oto.', '.oto..', 'otto..', 'ooo...'];

// The Doctor's portrait (left half; 26 x 30 when mirrored).
const DOCTOR = mirror(
  [
    '..........ooo',
    '........oodGG',
    '.......odGhhG',
    '......odGhGGG',
    '.....odGhGGGG',
    '....odGhGGkkk',
    '....odGhGkkkk',
    '...odGhGkkLLL',
    '...odGhGkLWWL',
    '...odGhGkLWLL',
    '..odGhGGksssL',
    '..odGhGGkseeS',
    '..odGhGGkLssL',
    '..odGhGGkLLLS',
    '..odGhGGkSLLS',
    '..odGhGGkSoSo',
    '..odGhGGksoSo',
    '.odGhGGGkksss',
    '.odGhGGGGkkkk',
    'odGhGGGGGGGyy',
    'odGhGGGGGGyYy',
    'odGhGGGGGGGyy',
    'osSLSGGGGGGGG',
    'osSLLSGGGGhGG',
    'osSSLSGGGGhGG',
    'ogsSSGGGGhGGG',
    'odgsGGGGhGGGG',
    'odgGGGGGhGGGG',
    'odgGGGGhGGGGG',
    'ooooooooooooo',
  ],
  { shade: { h: 'G', W: 'L', L: 'S' } },
);

/* ---- the banner -------------------------------------------------------- */

function sky({ kind, day }, month, b) {
  const heavy = ['overcast', 'rain', 'storm'].includes(kind);
  const skyColor =
    kind === 'fog' ? (day ? '#aab4bd' : '#262c38') : heavy ? (day ? '#7f93a6' : '#141a26') : day ? '#6fa2d6' : '#111a2e';
  const cloudColor = heavy ? (day ? '#b3bcc6' : '#3d4454') : day ? '#eef2f6' : '#4e5668';
  const out = [b(9, 12, 30, 37, skyColor)];

  if (!day && (kind === 'clear' || kind === 'partly')) {
    [[11, 18], [17, 21], [33, 19], [36, 25], [13, 28], [21, 26], [27, 31], [37, 33], [15, 35], [31, 36]].forEach(([x, y], i) =>
      out.push(`<g class="star" style="animation-delay:-${n(i * 0.7)}s">${b(x, y, 0.75, 0.75, '#d5dde6')}</g>`),
    );
    out.push(bitmap(['.###', '##..', '#...', '#...', '##..', '.###'], 27 * 4, 17 * 4, 4, '#f2ead3'));
  }
  if (day && (kind === 'clear' || kind === 'partly')) {
    out.push(bitmap(['.####.', '######', '######', '######', '######', '.####.'], 27 * 4, 17 * 4, 4, '#f6d55c'));
  }
  const count = { clear: 0, partly: 3, overcast: 6, fog: 2, rain: 5, snow: 5, storm: 6 }[kind];
  [[10, 20, 9], [26, 24, 8], [16, 29, 10], [29, 33, 7], [11, 36, 8], [22, 17, 7]].slice(0, count).forEach(([x, y, w], i) =>
    out.push(
      `<g class="cloud" style="animation-duration:${14 + i * 3}s;animation-delay:-${i * 4}s">` +
        `${b(x + 2, y, w - 4, 2, cloudColor)}${b(x, y + 2, w, 2, cloudColor)}</g>`,
    ),
  );

  // Vitosha, the mountain over Sofia, with a snow cap in winter, and the city lights at night.
  const snowy = kind === 'snow' || month >= 11 || month <= 3;
  out.push(
    `<polygon points="36,196 36,176 56,165 76,157 96,147 112,152 128,160 144,168 156,172 156,196" fill="${day ? '#4d6676' : '#0c131c'}"/>`,
  );
  if (snowy) out.push(`<polygon points="84,153 96,147 108,151 102,153 96,151 90,154" fill="${day ? '#eef3f8' : '#8d98a6'}"/>`);
  if (!day) [[12, 47], [16, 46.5], [21, 47.5], [26, 47], [30, 46.5], [35, 47.5]].forEach(([x, y]) => out.push(b(x, y, 0.75, 0.75, '#ffd76a')));

  if (kind === 'fog') {
    [22, 30, 38].forEach((y, i) =>
      out.push(`<g class="cloud" style="animation-duration:${10 + i * 4}s">${b(5, y, 40, 2, '#d5dbe3', ' opacity="0.45"')}</g>`),
    );
  }
  if (kind === 'rain' || kind === 'storm' || kind === 'snow') {
    const snow = kind === 'snow';
    let drops = '';
    for (let i = 0; i < 16; i++) {
      const x = 10 + ((i * 37) % 29);
      const y = 12 + ((i * 13) % 37);
      for (const dy of [0, -37]) drops += snow ? b(x, y + dy, 0.75, 0.75, '#f0f4f8') : b(x, y + dy, 0.4, 2, '#8fb0e0');
    }
    out.push(`<g class="${snow ? 'snow' : 'rain'}">${drops}</g>`);
  }
  if (kind === 'storm') out.push(`<g class="flash">${b(9, 12, 30, 37, '#ffffff')}</g>`);
  return out.join('');
}

const CONDITION = { clear: 'CLEAR', partly: 'PARTLY CLOUDY', overcast: 'OVERCAST', fog: 'FOG', rain: 'RAIN', snow: 'SNOW', storm: 'THUNDERSTORM' };

function bannerSvg({ name, weather, today, month, commits, languages }) {
  const W = 800;
  const H = 400;
  const U = 4; // one art pixel = 4 SVG units: the scene is a 200 x 100 pixel grid
  const b = (x, y, w, h, fill, extra = '') => rect(x * U, y * U, w * U, h * U, fill, extra);
  const out = [];
  const rand = seeded('latveria');

  // Stone wall: staggered blocks in slightly different tones, with a lit top edge.
  out.push(b(0, 0, 200, 78, '#0A0D12'));
  const tones = ['#1A2029', '#1C232C', '#181E26', '#1F2630', '#171C24'];
  const blocks = {};
  let tops = '';
  for (let row = 0; row < 13; row++) {
    const y = row * 6;
    for (let x = row % 2 ? -5 : 0; x < 200; x += 10) {
      const x0 = Math.max(x, 0);
      const w = Math.min(x + 10, 200) - x0;
      const tone = tones[Math.floor(rand() * tones.length)];
      blocks[tone] = (blocks[tone] ?? '') + `M${n((x0 + 0.25) * U)} ${n((y + 0.25) * U)}h${n((w - 0.5) * U)}v${n(5.5 * U)}h${n(-(w - 0.5) * U)}z`;
      tops += `M${n((x0 + 0.25) * U)} ${n((y + 0.25) * U)}h${n((w - 0.5) * U)}v2h${n(-(w - 0.5) * U)}z`;
    }
  }
  for (const [tone, d] of Object.entries(blocks)) out.push(`<path d="${d}" fill="${tone}"/>`);
  out.push(`<path d="${tops}" fill="#262E39"/>`);
  out.push(b(0, 0, 200, 2.5, '#07090C'));
  for (let x = 4; x < 200; x += 12) out.push(b(x, 0.75, 1, 1, '#6E5712'));

  // Floor: stone tiles, then the green rug with gold trim and tassels.
  out.push(b(0, 78, 200, 22, '#11161C'), b(0, 78, 200, 0.75, '#2B3138'));
  [[85, 0], [92, 7]].forEach(([y, off]) => {
    out.push(b(0, y, 200, 0.5, '#0A0D12'));
    for (let x = off; x < 200; x += 14) out.push(b(x, y - 6.5, 0.5, 6.5, '#0A0D12'));
  });
  out.push(b(50, 83, 110, 12, '#1B5E20'), b(51, 84, 108, 10, '#1F6B25'));
  out.push(`<rect x="${52 * U}" y="${85 * U}" width="${106 * U}" height="${8 * U}" fill="none" stroke="${GOLD}" stroke-width="2"/>`);
  for (let x = 60; x < 152; x += 10) out.push(bitmap(['.#.', '###', '.#.'], x * U, 87.5 * U, U, '#2E7D32'));
  for (let y = 83.5; y < 95; y += 2) out.push(b(48.5, y, 1.5, 1, '#8A6D14'), b(160, y, 1.5, 1, '#8A6D14'));
  // Soft shadows under the desk, throne, brazier and cat (drawn first, so the furniture stands on them).
  for (const [cx, w] of [[100, 46], [149, 12], [51, 7], [175.5, 9]]) out.push(`<ellipse cx="${cx * U}" cy="${78.6 * U}" rx="${w * U}" ry="${1.2 * U}" fill="#000" opacity=".35"/>`);

  // Arched window with the sky over Sofia, its iron bars and the sill.
  const arch = (x0, x1, yA, yS, yB) =>
    `M${x0 * U} ${yB * U}V${yS * U}Q${x0 * U} ${(yA + 2) * U} ${((x0 + x1) / 2) * U} ${yA * U}Q${x1 * U} ${(yA + 2) * U} ${x1 * U} ${yS * U}V${yB * U}Z`;
  out.push(`<path d="${arch(6, 42, 8, 20, 52)}" fill="#2B3138"/>`, `<path d="${arch(7.5, 40.5, 9.8, 21, 51)}" fill="#151A21"/>`);
  out.push(`<clipPath id="glass"><path d="${arch(9, 39, 12, 22, 49)}"/></clipPath>`);
  out.push(`<g clip-path="url(#glass)">${sky(weather, month, b)}</g>`);
  out.push(`<g clip-path="url(#glass)">${b(23.4, 8, 1.2, 42, '#07090C')}${b(9, 31, 30, 1.2, '#07090C')}</g>`);
  out.push(b(4.5, 51.5, 39, 1.75, '#3A424C'), b(4.5, 51.5, 39, 0.5, '#8A6D14'), b(5, 53.25, 38, 0.6, '#07090C'));

  // Weather plaque under the window.
  const temp = weather.temperature == null ? '--' : `${Math.round(weather.temperature)}°C`;
  const line1 = `${CONFIG.city} ${temp}`;
  const line2 = weather.kind === 'clear' ? (weather.day ? 'CLEAR SKY' : 'CLEAR NIGHT') : CONDITION[weather.kind];
  out.push(
    rect(6 * U, 55.5 * U, 36 * U, 12.5 * U, '#121720', ` rx="3" stroke="${GOLD}" stroke-width="2"`),
    b(7.25, 56.75, 0.75, 0.75, GOLD), b(40, 56.75, 0.75, 0.75, GOLD), b(7.25, 66, 0.75, 0.75, GOLD), b(40, 66, 0.75, 0.75, GOLD),
    pixelCenter(line1, 24 * U, 57.75 * U, Math.min(2, (32 * U) / pixelWidth(line1, 1)), '#E6C14A'),
    pixelCenter(line2, 24 * U, 62.75 * U, 1.5, NEON),
  );

  // Hanging pennants with an original sigil: a crown over a Y.
  const pennant = (x, delay) =>
    `<g class="sway" style="animation-delay:${delay}s">` +
    b(x, 3.5, 8, 22, '#1B5E20') + b(x + 2, 3.5, 4, 22, '#226B27') + b(x + 2.6, 3.5, 0.5, 22, '#164F1A') + b(x + 5, 3.5, 0.5, 22, '#164F1A') +
    b(x, 3.5, 0.75, 25, GOLD) + b(x + 7.25, 3.5, 0.75, 25, GOLD) +
    b(x, 25.5, 8, 1, '#1B5E20') + b(x, 26.5, 3, 1, '#1B5E20') + b(x + 5, 26.5, 3, 1, '#1B5E20') + b(x, 27.5, 1.5, 1, '#1B5E20') + b(x + 6.5, 27.5, 1.5, 1, '#1B5E20') +
    bitmap(['#.#.#', '#####', '.....', '#...#', '.#.#.', '..#..', '..#..'], (x + 1.5) * U, 9 * U, U, GOLD) +
    `</g>` +
    b(x - 1, 2.5, 10, 1, '#8A6D14') + b(x - 1.5, 2.25, 1, 1.5, '#E6C14A') + b(x + 8.5, 2.25, 1, 1.5, '#E6C14A');
  out.push(pennant(46, 0), pennant(146, -2.5));

  // Name plate on two chains, glowing toxic green.
  const px = Math.min(4.2, (52 * U) / pixelWidth(name, 1));
  const plateW = pixelWidth(name, px) + 14 * U;
  const plateX = 400 - plateW / 2;
  out.push(b(75.5, 2.5, 0.75, 2, '#5A6470'), b(123.75, 2.5, 0.75, 2, '#5A6470'));
  out.push(
    rect(plateX, 4 * U, plateW, 11.5 * U, 'url(#steel)', ` rx="4" stroke="${GOLD}" stroke-width="2.5"`),
    rect(plateX + 5, 4 * U + 5, plateW - 10, 11.5 * U - 10, 'none', ` rx="2" stroke="#6E5712" stroke-width="1"`),
  );
  for (const [rx, ry] of [[plateX + 9, 25], [plateX + plateW - 13, 25], [plateX + 9, 51], [plateX + plateW - 13, 51]]) out.push(rect(rx, ry, 4, 4, GOLD));
  const nameY = 4 * U + (11.5 * U - 7 * px) / 2;
  out.push(
    `<g class="pulse" filter="url(#glow)" opacity=".8">${pixelCenter(name, 400, nameY, px, NEON)}</g>`,
    pixelCenter(name, 400, nameY, px, '#C8FFB4'),
  );

  // The console (monitor) scrolling the latest commits.
  out.push(b(62, 16.5, 76, 31.5, '#07090C'), b(62.5, 17, 75, 30.5, '#2B3138'), b(62.5, 17, 75, 0.75, '#3A424C'));
  for (const [cx, cy, sx, sy] of [[62.5, 17, 1, 1], [137.5, 17, -1, 1], [62.5, 47.5, 1, -1], [137.5, 47.5, -1, -1]]) {
    out.push(b(sx > 0 ? cx : cx - 4, sy > 0 ? cy : cy - 0.75, 4, 0.75, GOLD), b(sx > 0 ? cx : cx - 0.75, sy > 0 ? cy : cy - 4, 0.75, 4, GOLD));
  }
  out.push(b(64.5, 19, 71, 24.5, '#07090C'), b(65, 19.5, 70, 23.5, '#03110A'));
  const sx = 65 * U;
  const sy = 19.5 * U;
  const sw = 70 * U;
  const lineH = 13.5;
  const maxChars = 46;
  const lines = (commits.length ? commits : [{ repo: 'latveria', message: 'no commits yet. the throne awaits.' }]).map((c) => {
    const repo = c.repo.length > 16 ? `${c.repo.slice(0, 15)}~` : c.repo;
    const room = maxChars - repo.length - 2;
    const msg = c.message.length > room ? `${c.message.slice(0, room - 1)}~` : c.message;
    return { repo, msg };
  });
  const blockH = lines.length * lineH;
  let scroll = '';
  for (let copy = 0; copy < 2 + Math.floor(80 / blockH); copy++) {
    lines.forEach((l, i) => {
      const y = n(sy + 28 + (copy * lines.length + i) * lineH);
      scroll += `<text x="${sx + 6}" y="${y}" font-family="${MONO}" font-size="9.5"><tspan fill="${GOLD}">${esc(l.repo)}:</tspan><tspan fill="#7CFF5E"> ${esc(l.msg)}</tspan></text>`;
    });
  }
  out.push(
    `<clipPath id="screen"><rect x="${sx}" y="${sy + 15}" width="${sw}" height="${23.5 * U - 15}"/></clipPath>`,
    `<g clip-path="url(#screen)"><g class="scroll">${scroll}</g></g>`,
    rect(sx, sy, sw, 15, '#0A2A12'),
    // textLength pins the command's width in every font, so the cursor always lands right after it.
    `<text x="${sx + 6}" y="${sy + 10.5}" font-family="${MONO}" font-size="9.5" fill="#C8FFB4" textLength="190" lengthAdjust="spacingAndGlyphs">doom@latveria:~$ git log --oneline</text>`,
    `<g class="blink">${rect(sx + 199, sy + 3.5, 5, 9, NEON)}</g>`,
    rect(sx, sy, sw, 23.5 * U, 'url(#scan)'),
    rect(sx, sy, sw, 23.5 * U, 'url(#crt)'),
  );
  out.push(
    `<g class="blink">${b(66, 44.75, 1, 1, NEON)}</g>`, b(68, 44.75, 1, 1, GOLD), `<g class="blink slow">${b(70, 44.75, 1, 1, '#2E9E3A')}</g>`,
    pixelText(`DOOM-OS ${today}`, 136 * U - pixelWidth(`DOOM-OS ${today}`, 1.25), 44.6 * U, 1.25, '#8A6D14'),
  );
  out.push(b(96, 48, 8, 4, '#1A2029'), b(96, 48, 1, 4, '#2B3138'), b(92, 51.25, 16, 0.75, '#2B3138'));

  // The desk: steel slab with gold edge, apron rivets, legs; a scroll, a keyboard and a bubbling goblet.
  out.push(b(58, 52, 82, 3, '#2B3138'), b(58, 52, 82, 0.6, GOLD), b(58, 55, 82, 0.6, '#07090C'));
  out.push(b(60, 55.5, 78, 3.5, '#1D232B'));
  for (let x = 63; x < 137; x += 8) out.push(b(x, 56.75, 0.75, 0.75, '#8A6D14'));
  out.push(b(62, 59, 4, 19, '#1A2029'), b(62, 59, 0.75, 19, '#2B3138'), b(132, 59, 4, 19, '#1A2029'), b(132, 59, 0.75, 19, '#2B3138'));
  out.push(b(61.5, 77, 5, 1, GOLD), b(131.5, 77, 5, 1, GOLD));
  out.push(b(80, 50.6, 26, 1.4, '#161B22'));
  for (let x = 81; x < 105; x += 2) out.push(b(x, 50.9, 1, 0.5, x % 6 === 1 ? NEON : '#2E7D32'));
  out.push(b(66, 49.8, 10, 2.2, '#D9C7A0'), b(65.5, 49.5, 1, 2.6, '#A8915F'), b(75.5, 49.5, 1, 2.6, '#A8915F'), b(70.2, 50.3, 1.5, 1.5, '#1B5E20'));
  out.push(b(114, 45.5, 6, 3.25, GOLD), b(114.5, 48.75, 5, 0.75, '#A8841C'), b(116.5, 49.5, 1, 1.75, '#8A6D14'), b(115, 51.25, 4, 0.75, GOLD));
  out.push(b(114.5, 45.5, 5, 0.75, NEON), b(114.5, 45.5, 1, 3, '#F0D060'));
  out.push(`<g class="vapor">${b(115.5, 43, 0.75, 0.75, NEON)}</g><g class="vapor late">${b(117.5, 42, 0.75, 0.75, '#7CFF5E')}</g>`);

  // The throne, seen from the side: tall iron back with a gold crown of spikes, green cushions, clawed feet.
  out.push(
    b(152.5, 28, 5.5, 50, '#20262E'), b(152.5, 28, 0.75, 50, '#3A424C'), b(157.25, 28, 0.75, 50, GOLD),
    b(152.5, 27.25, 5.5, 0.75, GOLD), b(152.75, 25, 1, 2.25, GOLD), b(154.6, 21.5, 1.3, 5.75, '#E6C14A'), b(156.75, 25, 1, 2.25, GOLD),
    b(154.5, 31, 1.5, 1.5, NEON), b(154.75, 31.25, 0.5, 0.5, '#E2FFD6'),
    b(149.75, 34, 2.75, 27, '#1B5E20'), b(149.75, 34, 0.75, 27, '#2E7D32'),
  );
  for (let y = 38; y < 60; y += 6) out.push(b(150.75, y, 0.75, 0.75, GOLD));
  out.push(
    b(139, 62, 19, 3, '#2B3138'), b(139, 62, 19, 0.6, GOLD), b(140, 60, 12.5, 2, '#1B5E20'), b(140, 60, 12.5, 0.6, '#2E7D32'),
    b(139, 65, 19, 1.5, '#1D232B'), b(139, 66.5, 19, 0.5, '#8A6D14'),
    b(140, 67, 2.5, 11, '#20262E'), b(140, 67, 0.6, 11, '#3A424C'), b(139.25, 77, 4, 1, GOLD), b(139.25, 76.25, 1, 0.75, GOLD),
    b(143.5, 52.5, 9, 2, '#2B3138'), b(143.5, 52.5, 9, 0.5, GOLD), b(142, 52, 2.25, 3, '#E6C14A'), b(144.5, 54.5, 1.5, 5.5, '#20262E'),
  );

  // Shelves of tomes, one per language. The label on the spine is the language.
  const shelf = (y) => b(161, y, 36, 1.5, '#2B3138') + b(161, y, 36, 0.5, '#8A6D14') + b(163, y + 1.5, 1, 2.5, '#1D232B') + b(194, y + 1.5, 1, 2.5, '#1D232B');
  out.push(shelf(26), shelf(46));
  const dims = [[6, 16], [6, 14], [5, 15], [6, 16], [6, 15], [5, 14], [6, 16]];
  let tx = 162.5;
  languages.slice(0, Math.min(CONFIG.tomes, 7)).forEach((lang, i) => {
    if (i === 4) tx = 162.5;
    const baseY = i < 4 ? 26 : 46;
    const [w, h] = dims[i];
    let color = langColor(lang);
    if (luminance(color) < 0.2) color = mix(color, '#ffffff', 0.35);
    const top = baseY - h;
    out.push(
      b(tx, top, w, h, color), b(tx, top, 0.5, h, mix(color, '#ffffff', 0.25)), b(tx + w - 0.75, top, 0.75, h, mix(color, '#000000', 0.35)),
      b(tx, top + 1.2, w, 0.6, GOLD), b(tx, top + h - 1.8, w, 0.6, GOLD),
    );
    const label = abbr(lang);
    const avail = (h - 4.6) * U;
    const lp = Math.min(1.6, avail / (8.5 * label.length - 1.5));
    const ink = luminance(color) > 0.5 ? '#10141A' : '#F4EBD3';
    const startY = top * U + 2.3 * U + (avail - lp * (8.5 * label.length - 1.5)) / 2;
    [...label].forEach((ch, k) => out.push(bitmap(FONT[ch] ?? FONT[' '], (tx + w / 2) * U - 2.5 * lp - 0.4 * U, startY + k * 8.5 * lp, lp, ink)));
    tx += w + 0.75;
  });

  // Glowing orb on the lower shelf.
  out.push(
    `<circle class="pulse" cx="${190 * U}" cy="${39.5 * U}" r="${9 * U}" fill="url(#orbGlow)"/>`,
    b(187, 44.5, 6, 1.5, GOLD), b(188, 43.5, 4, 1, '#8A6D14'),
    `<circle cx="${190 * U}" cy="${39.5 * U}" r="${3.6 * U}" fill="url(#orb)"/>`,
    b(188.5, 37.5, 1, 1, '#E2FFD6'),
  );

  // Brazier with green flames.
  out.push(`<circle class="pulse" cx="${51 * U}" cy="${52 * U}" r="${20 * U}" fill="url(#fireGlow)"/>`);
  out.push(flame(44.5 * U, 42.4 * U, U * 1.3));
  out.push(`<g class="spark">${b(49.5, 41, 0.75, 0.75, NEON)}</g><g class="spark late">${b(53, 43, 0.75, 0.75, '#E2FFD6')}</g>`);
  out.push(
    b(45, 60.5, 12, 1, GOLD), b(46, 61.5, 10, 1.5, '#2B3138'), b(47, 63, 8, 1.25, '#1D232B'),
    b(50.25, 64, 1.5, 11.5, '#1A2029'), b(49.75, 68, 2.5, 0.75, '#8A6D14'),
    b(47, 75.5, 8, 1, '#1D232B'), b(46, 76.5, 2, 1.5, '#1D232B'), b(54, 76.5, 2, 1.5, '#1D232B'),
  );

  // The Doom-cat, its tail and its single demand.
  const catX = 168;
  const catY = 60;
  out.push(`<g class="tail">${sprite(CAT_TAIL, HOOD, (catX + 13.5) * U, 71 * U, U)}</g>`);
  out.push(`<g class="cat">${sprite(CAT, HOOD, catX * U, catY * U, U)}</g>`);
  out.push(`<g class="eyes">${b(catX + 5, catY + 8, 2, 1, '#B7C2CE')}${b(catX + 8, catY + 8, 2, 1, '#7C8794')}</g>`);
  out.push(
    `<g class="bubble">${rect((catX - 4) * U, 50.5 * U, 23 * U, 7 * U, '#10141A', ` rx="3" stroke="${GOLD}" stroke-width="1.5"`)}` +
      `${b(catX + 6, 57.4, 2, 1, '#10141A')}${b(catX + 6.5, 58.2, 1, 1, GOLD)}${pixelCenter('KNEEL.', (catX + 7.5) * U, 52.2 * U, 1.6, NEON)}</g>`,
  );

  // Green ambient light from the screen, a vignette, and the gold frame.
  out.push(`<ellipse cx="400" cy="130" rx="260" ry="150" fill="url(#screenGlow)"/>`, rect(0, 0, W, H, 'url(#vignette)'));

  const defs =
    `<defs>` +
    `<linearGradient id="steel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2E353E"/><stop offset="1" stop-color="#14191F"/></linearGradient>` +
    `<filter id="glow" x="-10%" y="-40%" width="120%" height="180%"><feGaussianBlur stdDeviation="3.5"/></filter>` +
    `<pattern id="scan" width="4" height="3" patternUnits="userSpaceOnUse"><rect width="4" height="1" fill="#000" opacity=".35"/></pattern>` +
    `<radialGradient id="crt" cx=".5" cy=".5" r=".7"><stop offset=".6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".45"/></radialGradient>` +
    `<radialGradient id="screenGlow"><stop offset="0" stop-color="${NEON}" stop-opacity=".09"/><stop offset="1" stop-color="${NEON}" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="fireGlow"><stop offset="0" stop-color="${NEON}" stop-opacity=".32"/><stop offset=".5" stop-color="#2E7D32" stop-opacity=".12"/><stop offset="1" stop-color="#2E7D32" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="orbGlow"><stop offset="0" stop-color="${NEON}" stop-opacity=".45"/><stop offset="1" stop-color="${NEON}" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="orb" cx=".4" cy=".35" r=".7"><stop offset="0" stop-color="#E2FFD6"/><stop offset=".35" stop-color="${NEON}"/><stop offset="1" stop-color="#1B5E20"/></radialGradient>` +
    `<radialGradient id="vignette" cx=".5" cy=".42" r=".75"><stop offset=".55" stop-color="#05070A" stop-opacity="0"/><stop offset="1" stop-color="#05070A" stop-opacity=".7"/></radialGradient>` +
    `<clipPath id="frame"><rect width="${W}" height="${H}" rx="14"/></clipPath>` +
    FLAME_DEFS +
    `</defs>`;

  const style =
    FLAME_STYLE +
    `.scroll{animation:scroll ${n(lines.length * 2.2)}s linear infinite}@keyframes scroll{to{transform:translateY(-${n(blockH)}px)}}` +
    `.blink{animation:blink 1.1s steps(1,end) infinite}.slow{animation-duration:2.3s}@keyframes blink{50%{opacity:0}}` +
    `.pulse{animation:pulse 3.2s ease-in-out infinite}@keyframes pulse{50%{opacity:.55}}` +
    `.sway{transform-box:fill-box;transform-origin:50% 0;animation:sway 6s ease-in-out infinite}@keyframes sway{50%{transform:rotate(1.6deg)}}` +
    `.vapor{animation:vapor 2.6s ease-out infinite}.late{animation-delay:-1.3s}@keyframes vapor{0%{transform:translateY(0);opacity:0}30%{opacity:1}100%{transform:translateY(-16px);opacity:0}}` +
    `.spark{animation:spark 1.9s ease-out infinite}@keyframes spark{0%{transform:translate(0,0);opacity:1}100%{transform:translate(6px,-34px);opacity:0}}` +
    `.cat{transform-box:fill-box;transform-origin:50% 100%;animation:breathe 3.6s ease-in-out infinite}@keyframes breathe{50%{transform:scaleY(1.03)}}` +
    `.tail{transform-box:fill-box;transform-origin:0 100%;animation:tail 2.4s ease-in-out infinite}@keyframes tail{50%{transform:rotate(-14deg)}}` +
    `.eyes{opacity:0;animation:eyes 5s steps(1,end) infinite}@keyframes eyes{0%{opacity:0}94%{opacity:1}97%{opacity:0}}` +
    `.bubble{opacity:0;animation:bubble 9s ease-in-out infinite}@keyframes bubble{0%,55%{opacity:0}60%,88%{opacity:1}93%,100%{opacity:0}}` +
    `.cloud{animation:drift 18s ease-in-out infinite alternate}@keyframes drift{to{transform:translateX(14px)}}` +
    `.star{animation:twinkle 3s ease-in-out infinite}@keyframes twinkle{50%{opacity:.2}}` +
    `.rain{animation:fall .9s linear infinite}.snow{animation:fall 7s linear infinite}@keyframes fall{to{transform:translateY(148px)}}` +
    `.flash{opacity:0;animation:flash 7s linear infinite}@keyframes flash{0%,86%,90%,93%,100%{opacity:0}88%,91%{opacity:.6}}` +
    REDUCED;

  const label =
    `Pixel-art throne room of ${name}: ${line2.toLowerCase()}, ${temp} in ${CONFIG.city} through the window, ` +
    `a console scrolling the latest commits, a shelf with a tome for each language, green flames and a hooded cat guarding the throne`;
  return svg(
    W,
    H,
    label,
    defs +
      `<g clip-path="url(#frame)" shape-rendering="crispEdges">${out.join('')}</g>` +
      `<rect x="1.5" y="1.5" width="${W - 3}" height="${H - 3}" rx="13" fill="none" stroke="${GOLD}" stroke-width="3"/>` +
      `<rect x="6" y="6" width="${W - 12}" height="${H - 12}" rx="10" fill="none" stroke="#6E5712" stroke-width="1"/>`,
    style,
  );
}

/* ---- decrees, conquests, titles --------------------------------------- */

const frame = (W, H, t) =>
  rect(1, 1, W - 2, H - 2, t.bg, ` rx="12" stroke="${t.gold}" stroke-width="2"`) +
  rect(7, 7, W - 14, H - 14, 'none', ` rx="8" stroke="${t.goldLo}" stroke-width="1" opacity=".8"`) +
  [[12, 12], [W - 16, 12], [12, H - 16], [W - 16, H - 16]].map(([x, y]) => rect(x, y, 4, 4, t.gold)).join('');

// 9x9 icons for the decrees.
const ICONS = {
  commit: ['.........', '...###...', '..#####..', '.##...##.', '###...###', '.##...##.', '..#####..', '...###...', '.........'],
  pull: ['##...#...', '##..####.', '.#...#.#.', '.#.....#.', '.#.....#.', '.#.....#.', '.#.....#.', '##....##.', '##....##.'],
  star: ['....#....', '...###...', '#########', '.#######.', '..#####..', '..##.##..', '.##...##.', '.#.....#.', '.........'],
  flame: ['....#....', '...##....', '...###.#.', '..#####..', '.######..', '.#######.', '.###.###.', '..#...#..', '...###...'],
};

function decreesSvg(items, t, sealed) {
  const W = 840;
  const H = 176;
  const tileW = 189;
  const roman = ['I', 'II', 'III', 'IV'];
  const tiles = items
    .map(([value, label, icon, suffix], i) => {
      const x = 24 + i * (tileW + 10);
      const cx = x + tileW / 2;
      const num = String(value);
      const big = 5;
      const sfx = suffix ? 6 * 2.2 + pixelWidth(suffix, 2.2) : 0;
      const total = 27 + 10 + pixelWidth(num, big) + sfx;
      const left = cx - total / 2;
      return (
        rect(x, 24, tileW, 124, t.panel, ` rx="6" stroke="${t.edge}" stroke-width="1.5"`) +
        pixelCenter(`DECREE ${roman[i]}`, cx, 38, 1.6, t.gold) +
        rect(cx - 30, 54, 60, 1, t.goldLo) +
        bitmap(ICONS[icon], left, 74, 3, t.accent2) +
        `<g${t.glow ? ` filter="url(#soft)"` : ''}>${pixelText(num, left + 37, 70, big, t.accent)}</g>` +
        (t.glow ? pixelText(num, left + 37, 70, big, t.accent) : '') +
        (suffix ? pixelText(suffix, left + 37 + pixelWidth(num, big) + 6 * 2.2, 70 + 35 - 7 * 2.2, 2.2, t.accent2) : '') +
        pixelCenter(label, cx, 122, 2.2, t.muted)
      );
    })
    .join('');
  const seal = `SEALED ${sealed}`;
  return svg(
    W,
    H,
    items.map(([v, l, , s]) => `${l.toLowerCase()}: ${v}${s ? ` ${s.toLowerCase()}` : ''}`).join(', '),
    `<defs><filter id="soft" x="-20%" y="-40%" width="140%" height="180%"><feGaussianBlur stdDeviation="2.4"/></filter></defs>` +
      frame(W, H, t) +
      tiles +
      pixelText(seal, W - 24 - pixelWidth(seal, 1.2), H - 20, 1.2, t.muted),
  );
}

function conquestSvg(repo, t) {
  const W = 380;
  const H = 172;
  const color = repo.language ? langColor(repo.language) : '#8b949e';
  const shieldColor = luminance(color) < 0.2 ? mix(color, '#ffffff', 0.3) : color;
  const shield = [
    'yyyyyyyyyyy',
    'yccccccccLy',
    'yccccccccLy',
    'ycccccccLLy',
    'yccccccLLcy',
    'ycccccLLccy',
    'yccccLLcccy',
    'ycccLLccccy',
    '.ycLLcccccy',
    '.yLLccccy..',
    '..yccccy...',
    '...yccy....',
    '....yy.....',
  ];
  const desc = wrap(repo.description || 'A conquest still in progress.', 34, 3)
    .map((line, i) => text(line, 80, 72 + i * 19.5, { size: 15.5, fill: t.muted }))
    .join('');
  const title = repo.name.length > 25 ? `${repo.name.slice(0, 24)}~` : repo.name;
  const stars = String(repo.stargazers_count);
  const lang = repo.language
    ? `<circle cx="31" cy="146" r="6.5" fill="${color}" stroke="${t.gold}" stroke-width="1.5"/>` +
      text(repo.language, 44, 151, { size: 14, font: MONO, fill: t.text })
    : '';
  return svg(
    W,
    H,
    `${repo.name}: ${repo.description || 'a conquest still in progress'}. ${repo.language ?? 'No language'}, ${stars} ${stars === '1' ? 'star' : 'stars'}.`,
    frame(W, H, t) +
      `<g shape-rendering="crispEdges">${sprite(shield, { y: t.gold, c: shieldColor, L: mix(shieldColor, '#000000', 0.35) }, 22, 24, 4)}</g>` +
      text(title, 80, 45, { size: 18, font: MONO, weight: 700, fill: t.text }) +
      desc +
      rect(22, 128, W - 44, 1, t.goldLo) +
      lang +
      `<g shape-rendering="crispEdges">${bitmap(ICONS.star, W - 26 - pixelWidth(stars, 2.4) - 30, 138, 2.4, t.gold)}${pixelText(stars, W - 26 - pixelWidth(stars, 2.4), 140, 2.4, t.text)}</g>`,
  );
}

const TITLES = [
  ['summon', 'SUMMON THE DOCTOR', 'SOCIALS'],
  ['about', 'ABOUT THE DOCTOR', 'BIO'],
  ['arsenal', 'THE LATVERIAN ARSENAL', 'TECH STACK'],
  ['decrees', 'THE ROYAL DECREES', 'GITHUB STATS'],
  ['conquests', "DOOM'S CONQUESTS", 'PROJECTS'],
];

function titleSvg([, title, subtitle], t) {
  const W = 680;
  const H = 78;
  const px = 3.2;
  const plateW = pixelWidth(title, px) + 72;
  const x0 = (W - plateW) / 2;
  const gem = (cx) =>
    `<path d="M${cx} 30l9 9l-9 9l-9-9z" fill="${t.gold}"/><path d="M${cx} 33.5l5.5 5.5l-5.5 5.5l-5.5-5.5z" fill="${NEON === t.accent ? NEON : t.accent2}"/>`;
  return svg(
    W,
    H,
    `${title.charAt(0)}${title.slice(1).toLowerCase()} (${subtitle.toLowerCase()})`,
    `<defs><linearGradient id="plate" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${t.plate[0]}"/><stop offset="1" stop-color="${t.plate[1]}"/></linearGradient>` +
      `<filter id="soft" x="-5%" y="-40%" width="110%" height="180%"><feGaussianBlur stdDeviation="2.2"/></filter>` +
      `<linearGradient id="fadeL" x1="0" x2="1"><stop offset="0" stop-color="${t.gold}" stop-opacity="0"/><stop offset="1" stop-color="${t.gold}"/></linearGradient>` +
      `<linearGradient id="fadeR" x1="0" x2="1"><stop offset="0" stop-color="${t.gold}"/><stop offset="1" stop-color="${t.gold}" stop-opacity="0"/></linearGradient></defs>` +
      rect(6, 38, x0 - 30, 2, 'url(#fadeL)') +
      rect(x0 + plateW + 24, 38, W - x0 - plateW - 30, 2, 'url(#fadeR)') +
      gem(x0 - 14) +
      gem(x0 + plateW + 14) +
      rect(x0, 6, plateW, 66, 'url(#plate)', ` rx="5" stroke="${t.gold}" stroke-width="2"`) +
      rect(x0 + 5, 11, plateW - 10, 56, 'none', ` rx="3" stroke="${t.goldLo}" stroke-width="1"`) +
      [[x0 + 10, 16], [x0 + plateW - 14, 16], [x0 + 10, 58], [x0 + plateW - 14, 58]].map(([x, y]) => rect(x, y, 4, 4, t.gold)).join('') +
      (t.glow ? `<g filter="url(#soft)" opacity="${t.glow}">${pixelCenter(title, W / 2, 18, px, '#2E9E3A')}</g>` : '') +
      `<g shape-rendering="crispEdges">${pixelCenter(title, W / 2, 18, px, t.title)}${pixelCenter(subtitle, W / 2, 49, 1.8, t.muted)}</g>`,
  );
}

function portraitSvg() {
  const W = 220;
  const H = 272;
  const px = 6;
  const sx = (W - 26 * px) / 2;
  const sy = 30;
  return svg(
    W,
    H,
    'Portrait of the Doctor: an original pixel-art figure in a green hood and an iron mask with glowing green eyes',
    `<defs><radialGradient id="aura" cx=".5" cy=".42" r=".6"><stop offset="0" stop-color="${NEON}" stop-opacity=".28"/><stop offset=".6" stop-color="#1B5E20" stop-opacity=".12"/><stop offset="1" stop-color="#10141A" stop-opacity="0"/></radialGradient>` +
      `<filter id="soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3"/></filter></defs>` +
      rect(1, 1, W - 2, H - 2, '#10141A', ` rx="12" stroke="${GOLD}" stroke-width="2.5"`) +
      rect(8, 8, W - 16, H - 16, '#0B0F14', ` rx="7" stroke="#6E5712" stroke-width="1"`) +
      rect(8, 8, W - 16, 210, 'url(#aura)', ' rx="7"') +
      [[14, 14], [W - 18, 14], [14, H - 18], [W - 18, H - 18]].map(([x, y]) => rect(x, y, 4, 4, GOLD)).join('') +
      `<g shape-rendering="crispEdges">${sprite(DOCTOR, HOOD, sx, sy, px)}</g>` +
      `<g class="pulse" filter="url(#soft)">${rect(sx + 10 * px, sy + 11 * px, 2 * px, px, NEON)}${rect(sx + 14 * px, sy + 11 * px, 2 * px, px, NEON)}</g>` +
      [[44, 0], [176, -1.6], [110, -0.8]].map(([x, d]) => `<g class="ember" style="animation-delay:${d}s">${rect(x, 206, 3, 3, NEON)}</g>`).join('') +
      rect(28, 219, W - 56, 37, '#161C24', ` rx="3" stroke="${GOLD}" stroke-width="1.5"`) +
      `<g shape-rendering="crispEdges">${pixelCenter('THE DOCTOR', W / 2, 226, 2, '#E6C14A')}${pixelCenter('SOVEREIGN OF SOFIA', W / 2, 244, 1.2, '#8C98A6')}</g>`,
    `.pulse{animation:pulse 2.8s ease-in-out infinite}@keyframes pulse{50%{opacity:.35}}` +
      `.ember{opacity:0;animation:ember 2.4s ease-out infinite}@keyframes ember{0%{opacity:0;transform:translateY(0)}20%{opacity:1}100%{opacity:0;transform:translateY(-70px)}}` +
      REDUCED,
  );
}

function footerSvg() {
  const W = 840;
  const H = 150;
  let flames = '';
  const r = seeded('footer');
  for (let x = -10; x < W; x += 34) {
    const s = 2.4 + r() * 1.6;
    flames += flame(x + r() * 8, H - 14 * s + 4, s, -r());
  }
  const quote = 'YOU MAY LEAVE NOW. DOOM PERMITS IT.';
  const sub = '(STARS ARE ACCEPTED AS TRIBUTE)';
  return svg(
    W,
    H,
    'You may leave now. Doom permits it. (Stars are accepted as tribute.)',
    `<defs><clipPath id="clip"><rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="12"/></clipPath>` +
      `<linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop offset=".35" stop-color="#10141A" stop-opacity="0"/><stop offset="1" stop-color="${NEON}" stop-opacity=".18"/></linearGradient>` +
      `<filter id="soft" x="-5%" y="-40%" width="110%" height="180%"><feGaussianBlur stdDeviation="2.5"/></filter>${FLAME_DEFS}</defs>` +
      `<g clip-path="url(#clip)">${rect(0, 0, W, H, '#10141A')}${rect(0, 0, W, H, 'url(#fade)')}<g shape-rendering="crispEdges" opacity=".9">${flames}</g></g>` +
      rect(1, 1, W - 2, H - 2, 'none', ` rx="12" stroke="${GOLD}" stroke-width="2"`) +
      `<g filter="url(#soft)" opacity=".7">${pixelCenter(quote, W / 2, 30, 2.8, '#2E9E3A')}</g>` +
      `<g shape-rendering="crispEdges">${pixelCenter(quote, W / 2, 30, 2.8, '#E6C14A')}${pixelCenter(sub, W / 2, 64, 1.5, '#C8FFB4')}</g>`,
    FLAME_STYLE + REDUCED,
  );
}

/* =================================================================== main */

const plural = (k, one, many) => `${k} ${k === 1 ? one : many}`;

async function main() {
  await mkdir(OUT_DIR, { recursive: true });
  const files = {};

  if (flag('static')) {
    for (const t of TITLES) for (const mode of ['dark', 'light']) files[`title-${t[0]}-${mode}.svg`] = titleSvg(t, THEMES[mode]);
    files['portrait.svg'] = portraitSvg();
    files['footer.svg'] = footerSvg();
  }

  const now = localTime();
  const cache = arg('cache');
  let gh = null;
  if (cache) gh = await readFile(cache, 'utf8').then(JSON.parse).catch(() => null);
  gh ??= await loadGitHub();
  if (cache) await writeFile(cache, JSON.stringify(gh));
  const weather = await loadWeather(now);
  const forced = arg('weather');
  if (forced) {
    const [kind, time = 'night'] = forced.split(',');
    Object.assign(weather, { kind, day: time === 'day' });
  }

  const hidden = new Set(CONFIG.hidden.map((s) => s.toLowerCase()));
  const byName = new Map(gh.repos.map((r) => [r.name.toLowerCase(), r]));
  const activeAt = (r) => gh.lastCommit[r.name] ?? r.pushed_at;
  const visible = gh.repos.filter((r) => !hidden.has(r.name.toLowerCase()));
  const conquests = CONFIG.conquests.length
    ? CONFIG.conquests.map((name) => byName.get(name.toLowerCase())).filter(Boolean)
    : [...visible].sort((a, b) => b.stargazers_count - a.stargazers_count || activeAt(b).localeCompare(activeAt(a))).slice(0, 4);
  const working =
    (CONFIG.workingOn && byName.get(CONFIG.workingOn.toLowerCase())) ||
    [...visible].sort((a, b) => activeAt(b).localeCompare(activeAt(a)))[0];

  const stars = gh.repos.reduce((sum, r) => sum + r.stargazers_count, 0);
  const best = bestStreak(gh.days, now.date);
  const sealed = new Date(`${now.date}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

  files['banner.svg'] = bannerSvg({
    name: gh.profile.login.toUpperCase(),
    weather,
    today: now.date,
    month: now.month,
    commits: gh.commits,
    languages: gh.languages,
  });
  for (const mode of ['dark', 'light']) {
    files[`decrees-${mode}.svg`] = decreesSvg(
      [
        [gh.commitTotal, 'COMMITS', 'commit'],
        [gh.prTotal, 'PULL REQS', 'pull'],
        [stars, 'STARS', 'star'],
        [best, 'BEST STREAK', 'flame', best === 1 ? 'DAY' : 'DAYS'],
      ],
      THEMES[mode],
      sealed,
    );
    for (const repo of conquests) files[`conquest-${repo.name.toLowerCase()}-${mode}.svg`] = conquestSvg(repo, THEMES[mode]);
  }

  // Remove cards of repos that are no longer conquests, then write everything.
  for (const old of await readdir(OUT_DIR)) {
    if (old.startsWith('conquest-') && !files[old]) await unlink(join(OUT_DIR, old));
  }
  await Promise.all(Object.entries(files).map(([name, content]) => writeFile(join(OUT_DIR, name), content)));

  // README: the project grid (two cards per source line, so GitHub never puts a <br> between them)
  // and the "currently conquering" line.
  const readme = await readFile(README, 'utf8').catch(() => null);
  if (readme) {
    const card = (r) =>
      `<a href="${r.html_url}"><picture><source media="(prefers-color-scheme: dark)" srcset="${IMAGE_BASE}/conquest-${r.name.toLowerCase()}-dark.svg">` +
      `<img src="${IMAGE_BASE}/conquest-${r.name.toLowerCase()}-light.svg" alt="${esc(r.name)}: ${esc(r.description || 'a conquest still in progress')}" width="49%"></picture></a>`;
    const grid = [];
    for (let i = 0; i < conquests.length; i += 2) grid.push(conquests.slice(i, i + 2).map(card).join(' '));
    const workingLine = working
      ? `⚔️ **Currently conquering:** [${working.name}](${working.html_url})${working.description ? ` (${working.description.replace(/\.$/, '')})` : ''}`
      : '⚔️ **Currently conquering:** a new repo. Watch this space.';
    const fill = (src, name, content) =>
      src.replace(new RegExp(`<!-- ${name}:start -->[\\s\\S]*?<!-- ${name}:end -->`), `<!-- ${name}:start -->\n${content}\n<!-- ${name}:end -->`);
    const updated = fill(fill(readme, 'conquests', grid.join('\n')), 'working', workingLine);
    if (updated !== readme) await writeFile(README, updated);
  }

  const temp = weather.temperature == null ? '' : `, ${weather.temperature}°C`;
  console.log(
    `Wrote ${Object.keys(files).length} images to ${OUT_DIR}: ${weather.day ? 'day' : 'night'}, ${weather.kind}${temp}; ` +
      `${gh.commits.length} commits on the console, ${plural(gh.languages.length, 'tome', 'tomes')}, ` +
      `${gh.commitTotal} commits, ${gh.prTotal} PRs, ${stars} stars, best streak ${best}; ` +
      `conquests: ${conquests.map((r) => r.name).join(', ')}; working on ${working?.name ?? 'nothing'}.`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
