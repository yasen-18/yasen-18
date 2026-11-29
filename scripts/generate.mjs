#!/usr/bin/env node
/**
 * Pixel Studio profile generator.
 *
 * Draws the SVG images used by README.md from live data:
 *   - GitHub: profile, repositories, languages, recent commits, contributions
 *   - Open-Meteo: the current weather in CONFIG.city (free, no API key)
 *
 * No dependencies; needs Node 20+ (global fetch).
 *
 *   GITHUB_TOKEN=... node scripts/generate.mjs --out dist --readme README.md
 *
 * --out     folder for the SVG files (default: dist)
 * --readme  README to update between the <!-- projects:start/end --> markers
 * --base    URL the README loads images from (default: the output branch)
 * --weather force a sky to preview it, e.g. "rain,night" or "clear,day"
 *           (clear, partly, overcast, fog, rain, snow, storm)
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const CONFIG = {
  user: 'yasen-18',
  city: 'Sofia', // used when the GitHub profile has no location
  latitude: 42.6977, // where the window weather comes from
  longitude: 23.3219,
  timeZone: 'Europe/Sofia', // the wall clock shows this time
  projects: 4, // cards in the Projects grid
  commits: 8, // lines scrolling on the monitor
  books: 5, // books on the shelf, one per language (most used first)
  // Pixel buttons under the room picture. icon: github, discord, instagram, twitch, x, email, link
  links: [
    { label: 'GitHub', icon: 'github', url: 'https://github.com/yasen-18' },
    { label: 'Discord', icon: 'discord', url: 'https://discord.com/users/1108696976918335488' },
    { label: 'Instagram', icon: 'instagram', url: 'https://instagram.com/y.aleksovv' },
    { label: 'Twitch', icon: 'twitch', url: 'https://twitch.tv/yasoka_18' },
    { label: 'X', icon: 'x', url: 'https://x.com/superset69300' },
    // The Email button appears when the PROFILE_EMAIL repository variable is set (see the workflow).
    ...(process.env.PROFILE_EMAIL ? [{ label: 'Email', icon: 'email', url: `mailto:${process.env.PROFILE_EMAIL}` }] : []),
  ],
};

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};
const OUT_DIR = arg('out', 'dist');
const README = arg('readme', null);
const IMAGE_BASE = arg('base', `https://raw.githubusercontent.com/${CONFIG.user}/${CONFIG.user}/output`);
const TOKEN = process.env.GITHUB_TOKEN;

/* ------------------------------------------------------------------ data */

const HEADERS = {
  Accept: 'application/vnd.github+json',
  'User-Agent': 'pixel-studio-profile',
  ...(TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {}),
};

async function rest(path) {
  const res = await fetch(`https://api.github.com${path}`, { headers: HEADERS });
  if (!res.ok) throw new Error(`GET ${path} -> ${res.status}`);
  return res.json();
}

async function graphql(query, variables) {
  if (!TOKEN) throw new Error('GITHUB_TOKEN is required to read contribution data');
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { ...HEADERS, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables }),
  });
  const json = await res.json();
  if (!res.ok || json.errors) throw new Error(`GraphQL -> ${res.status} ${JSON.stringify(json.errors ?? json)}`);
  return json.data;
}

async function loadGitHub() {
  const login = CONFIG.user;
  const profile = await rest(`/users/${login}`);
  const repos = (await rest(`/users/${login}/repos?per_page=100&type=owner&sort=pushed`)).filter((r) => !r.fork);

  // Bytes per language across every repository: one book per language.
  const bytes = {};
  await Promise.all(
    repos.map(async (r) => {
      const langs = await rest(`/repos/${login}/${r.name}/languages`).catch(() => ({}));
      for (const [lang, n] of Object.entries(langs)) bytes[lang] = (bytes[lang] ?? 0) + n;
    }),
  );
  const languages = Object.entries(bytes)
    .sort((a, b) => b[1] - a[1])
    .map(([lang]) => lang);

  // Newest commits across the most recently pushed repositories, for the monitor.
  const lists = await Promise.all(
    repos
      .filter((r) => r.size > 0)
      .slice(0, 8)
      .map((r) =>
        rest(`/repos/${login}/${r.name}/commits?author=${login}&per_page=${CONFIG.commits}`)
          .then((list) =>
            list.map((c) => ({ repo: r.name, date: c.commit.author.date, message: c.commit.message.split('\n')[0] })),
          )
          .catch(() => []),
      ),
  );
  const all = lists.flat().sort((a, b) => b.date.localeCompare(a.date));
  const commits = all.slice(0, CONFIG.commits);
  // When you last committed to each repo. Unlike pushed_at, the bot's image pushes don't change it.
  const lastCommit = {};
  for (const c of all) lastCommit[c.repo] ??= c.date;

  const { user } = await graphql(
    `query ($login: String!) {
      user(login: $login) {
        contributionsCollection {
          totalCommitContributions
          totalPullRequestContributions
          contributionCalendar { weeks { contributionDays { date contributionCount } } }
        }
      }
    }`,
    { login },
  );
  const cc = user.contributionsCollection;
  const days = cc.contributionCalendar.weeks
    .flatMap((w) => w.contributionDays)
    .map((d) => ({ date: d.date, count: d.contributionCount }));

  return {
    profile,
    repos,
    languages,
    commits,
    lastCommit,
    days,
    commitTotal: cc.totalCommitContributions,
    prTotal: cc.totalPullRequestContributions,
  };
}

async function loadAvatar(url) {
  try {
    const res = await fetch(`${url}${url.includes('?') ? '&' : '?'}s=32`);
    if (!res.ok) return null;
    const type = res.headers.get('content-type') || 'image/png';
    return `data:${type};base64,${Buffer.from(await res.arrayBuffer()).toString('base64')}`;
  } catch {
    return null;
  }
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
      `&current=temperature_2m,weather_code,cloud_cover,is_day&timezone=${encodeURIComponent(timeZone)}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const { current } = await res.json();
    return {
      kind: weatherKind(current.weather_code),
      cloudCover: current.cloud_cover,
      day: current.is_day === 1,
      temperature: current.temperature_2m,
    };
  } catch (err) {
    console.warn(`Weather unavailable (${err.message}); drawing a clear sky.`);
    return { kind: 'clear', cloudCover: 0, day: now.hour >= 7 && now.hour < 19, temperature: null };
  }
}

function localTime(date = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: CONFIG.timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(date)
      .map((p) => [p.type, p.value]),
  );
  return { date: `${parts.year}-${parts.month}-${parts.day}`, hour: +parts.hour, minute: +parts.minute };
}

const addDays = (iso, n) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const weekday = (iso) => (new Date(`${iso}T00:00:00Z`).getUTCDay() + 6) % 7; // Monday = 0

function activity(days, today) {
  const counts = new Map(days.map((d) => [d.date, d.count]));
  const known = days.filter((d) => d.date <= today);

  let best = 0;
  let run = 0;
  for (const d of known) {
    run = d.count > 0 ? run + 1 : 0;
    best = Math.max(best, run);
  }

  // Today only breaks the streak once it is over, so start from yesterday if today is still empty.
  let current = 0;
  let day = (counts.get(today) ?? 0) > 0 ? today : addDays(today, -1);
  while ((counts.get(day) ?? 0) > 0) {
    current++;
    day = addDays(day, -1);
  }

  const year = today.slice(0, 4);
  const thisYear = known.filter((d) => d.date.startsWith(year)).reduce((sum, d) => sum + d.count, 0);

  // 26 Monday-first weeks, the last column being the current week.
  const start = addDays(today, -weekday(today) - 25 * 7);
  const grid = [];
  for (let col = 0; col < 26; col++) {
    for (let row = 0; row < 7; row++) {
      const date = addDays(start, col * 7 + row);
      if (date <= today) grid.push({ col, row, count: counts.get(date) ?? 0 });
    }
  }
  return { best, current, thisYear, grid };
}

/* --------------------------------------------------------------- drawing */

const C = {
  card: '#151b23',
  border: '#262c36',
  text: '#f0f6fc',
  body: '#c9d1d9',
  muted: '#8b949e',
  label: '#9da7b3',
  green: '#46d160',
  levels: ['#1e232b', '#0e4429', '#006d32', '#26a641', '#39d353'],
};
const SANS = `-apple-system, BlinkMacSystemFont, 'Segoe UI', 'Noto Sans', Helvetica, Arial, sans-serif`;
const MONO = `ui-monospace, SFMono-Regular, 'SF Mono', Menlo, Consolas, 'Liberation Mono', monospace`;

// GitHub's own language colours (github-linguist).
const LANG_COLORS = {
  HTML: '#e34c26', CSS: '#663399', SCSS: '#c6538c', JavaScript: '#f1e05a', TypeScript: '#3178c6',
  Rust: '#dea584', Python: '#3572a5', PowerShell: '#012456', Shell: '#89e051', Batchfile: '#c1f12e',
  Java: '#b07219', Kotlin: '#a97bff', 'C#': '#178600', 'C++': '#f34b7d', C: '#555555', Go: '#00add8',
  Lua: '#000080', Luau: '#00a2ff', Swift: '#f05138', PHP: '#4f5d95', Ruby: '#701516', Dart: '#00b4ab',
  Vue: '#41b883', Svelte: '#ff3e00', Astro: '#ff5a03', 'Jupyter Notebook': '#da5b0b', GDScript: '#355570',
  ShaderLab: '#222c37', HLSL: '#aace60', GLSL: '#5686a5', Dockerfile: '#384d54', Makefile: '#427819',
  CMake: '#da3434', Zig: '#ec915c', Haskell: '#5e5086', Elixir: '#6e4a7e', Scala: '#c22d40', R: '#198ce7',
};
const langColor = (lang) => LANG_COLORS[lang] ?? '#8b949e';

const n = (v) => Math.round(v * 100) / 100;
const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const rect = (x, y, w, h, fill, extra = '') =>
  `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${fill}"${extra}/>`;
const text = (str, x, y, { size, font = SANS, weight, fill, extra = '' }) =>
  `<text x="${x}" y="${y}" font-family="${font}" font-size="${size}"${weight ? ` font-weight="${weight}"` : ''} fill="${fill}"${extra}>${esc(str)}</text>`;
const svg = (w, h, label, body, style = '') =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)}">` +
  `<title>${esc(label)}</title>${style ? `<style>${style}</style>` : ''}${body}</svg>\n`;
const card = (w, h) => rect(0.5, 0.5, w - 1, h - 1, C.card, ` rx="10" stroke="${C.border}"`);

const rgb = (c) => c.slice(1).match(/../g).map((h) => parseInt(h, 16));
const mix = (a, b, t) =>
  '#' +
  rgb(a)
    .map((v, i) => Math.round(v + (rgb(b)[i] - v) * t).toString(16).padStart(2, '0'))
    .join('');
const luminance = (c) => rgb(c).reduce((sum, v, i) => sum + (v / 255) * [0.2126, 0.7152, 0.0722][i], 0);

/** Draws rows like ['.##.', '#..#'] as one path, merging horizontal runs. */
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

// 5x7 pixel font for headings, numbers and the name sign.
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
  '*': ['..#..', '..#..', '#####', '.###.', '.#.#.', '#...#', '.....'],
  '°': ['.##..', '#..#.', '.##..', '.....', '.....', '.....', '.....'],
  ' ': ['.....', '.....', '.....', '.....', '.....', '.....', '.....'],
};

function pixelText(str, x, y, px, fill) {
  return [...String(str).toUpperCase()]
    .map((ch, i) => bitmap(FONT[ch] ?? FONT[' '], x + i * 6 * px, y, px, fill))
    .join('');
}
const pixelWidth = (str, px) => (String(str).length * 6 - 1) * px;

/** Deterministic random numbers from a string, so a repo always gets the same sprite. */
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

/** A mirrored 10x10 pixel creature tinted with the repo's language colour. */
function sprite(id, seed, color, x, y, size) {
  const rand = seeded(seed);
  const cell = size / 10;
  const bg = mix(color, '#161b22', 0.72);
  const mid = mix(color, bg, 0.45);
  const light = mix(color, '#ffffff', 0.18);
  let cells = '';
  for (let row = 0; row < 10; row++) {
    for (let col = 0; col < 5; col++) {
      const r = rand();
      if (r < 0.42) continue;
      const fill = r > 0.88 ? light : r > 0.62 ? color : mid;
      cells += rect(x + col * cell, y + row * cell, cell, cell, fill);
      cells += rect(x + (9 - col) * cell, y + row * cell, cell, cell, fill);
    }
  }
  return (
    `<clipPath id="${id}"><rect x="${x}" y="${y}" width="${size}" height="${size}" rx="6"/></clipPath>` +
    `<g clip-path="url(#${id})" shape-rendering="crispEdges">${rect(x, y, size, size, bg)}${cells}</g>`
  );
}

/* ---- the room ---------------------------------------------------------- */

function roomSvg({ name, weather, time, commits, languages }) {
  const W = 800;
  const H = 384;
  const U = 4; // one art pixel = 4 SVG units, so the scene is a 200 x 96 pixel grid
  const b = (x, y, w, h, fill, extra = '') => rect(x * U, y * U, w * U, h * U, fill, extra);
  const art = (rows, x, y, fill, extra = '') => bitmap(rows, x * U, y * U, U, fill, extra);
  const night = !weather.day;
  const out = [];

  // Wall with soft vertical stripes (a little lighter in daytime), and the floor.
  out.push(b(0, 0, 200, 80, night ? '#22273a' : '#2a3045'));
  for (let x = 0; x < 200; x += 8) out.push(b(x, 0, 4, 80, night ? '#252a3d' : '#2d3349'));
  out.push(b(0, 80, 200, 16, '#3b2a1f'), b(0, 80, 200, 2, '#5a3e2b'));
  if (!night) out.push(`<polygon points="36,184 212,184 262,330 86,330" fill="#fff4d6" opacity="0.05"/>`); // sunlight
  [85, 89, 93].forEach((y, row) => {
    // Plank seams: 39-pixel boards with a 2-pixel gap, staggered per row.
    for (let x = -((row * 13) % 41); x < 200; x += 41) {
      const from = Math.max(x, 0);
      out.push(b(from, y, Math.min(x + 39, 200) - from, 0.75, '#2c1f16'));
    }
  });

  // Window: frame, the weather outside, sill.
  out.push(b(7, 10, 48, 38, '#12151f'));
  const panes = [[9, 12, 21, 16], [32, 12, 21, 16], [9, 30, 21, 16], [32, 30, 21, 16]];
  out.push(`<clipPath id="glass">${panes.map((p) => b(...p, '#000')).join('')}</clipPath>`);
  out.push(`<g clip-path="url(#glass)">${sky(weather, b, art)}</g>`);
  out.push(b(5, 48, 52, 2, '#6b4a33'), b(5, 50, 52, 1, '#4d3423'));

  // Name sign above the desk.
  const signPx = Math.min(3.9, 183 / (name.length * 6 - 1));
  const signW = pixelWidth(name, signPx) + 16;
  const signX = 390 - signW / 2;
  out.push(rect(signX, 36, signW, 45, '#1b1f2a'), rect(signX + 3, 39, signW - 6, 39, '#f3ead3'));
  out.push(pixelText(name, signX + 8, 36 + (45 - 7 * signPx) / 2, signPx, '#2a2622'));

  // Wall clock showing the local time.
  const hourAngle = ((time.hour % 12) + time.minute / 60) * 30;
  const minuteAngle = time.minute * 6;
  out.push(
    `<g transform="translate(698 57)"><circle r="23" fill="#f3ead3" stroke="#1b1f2a" stroke-width="4"/>` +
      `<rect x="-2" y="-12" width="4" height="13" fill="#1b1f2a" transform="rotate(${n(hourAngle)})"/>` +
      `<rect x="-1.5" y="-18" width="3" height="19" fill="#1b1f2a" transform="rotate(${n(minuteAngle)})"/>` +
      `<rect x="-2" y="-2" width="4" height="4" fill="#1b1f2a"/></g>`,
  );

  // Wall thermometer with the live temperature.
  if (weather.temperature != null) {
    const label = `${Math.round(weather.temperature)}°C`;
    const px = 2;
    const w = 32 + pixelWidth(label, px) + 8;
    const x = Math.min(534, 612 - w); // between the monitor and the shelves
    const y = 108;
    const level = Math.min(1, Math.max(0, (weather.temperature + 20) / 60)); // -20..40 °C fills the tube
    out.push(
      rect(x, y, w, 32, '#1b1f2a'),
      rect(x + 2, y + 2, w - 4, 28, '#0f1420'),
      rect(x + 10, y + 6, 4, 16, '#3a4150'),
      rect(x + 10, y + 6 + 16 * (1 - level), 4, 16 * level, '#f85149'),
      rect(x + 8, y + 21, 8, 6, '#f85149'),
      pixelText(label, x + 24, y + 9, px, '#f0b429'),
    );
  }

  // Shelves, with a book for each language.
  out.push(b(154, 40, 41, 2, '#6b4a33'), b(154, 42, 41, 1, '#4d3423'));
  out.push(b(154, 56, 41, 2, '#6b4a33'), b(154, 58, 41, 1, '#4d3423'));
  const widths = [6, 6, 3, 3, 3, 3, 3];
  const heights = [10, 10, 8, 9, 10, 8, 9];
  let bx = 155;
  languages.slice(0, CONFIG.books).forEach((lang, i) => {
    let color = langColor(lang);
    if (luminance(color) < 0.2) color = mix(color, '#ffffff', 0.35); // keep dark colours visible on the wall
    const [w, h] = [widths[i], heights[i]];
    out.push(b(bx, 40 - h, w, h, color), b(bx, 42 - h, w, 1, mix(color, '#000000', 0.25)));
    bx += w + 1;
  });

  // Desk and lamp: at night the lamp is on, with a warm cone and a pool of light on the desk.
  if (night) out.push(`<polygon class="glow" points="252,140 300,140 336,240 216,240" fill="url(#cone)"/>`);
  out.push(b(60, 59, 84, 2, '#74513a'), b(60, 61, 84, 3, '#5a3d2a'));
  out.push(b(64, 64, 2, 16, '#4d3423'), b(138, 64, 2, 16, '#4d3423'));
  if (night) out.push(`<ellipse class="glow" cx="278" cy="240" rx="84" ry="12" fill="url(#pool)"/>`);
  out.push(
    b(67, 35, 2, 25, '#3e4350'),
    b(63, 30, 12, 5, night ? '#ffd76a' : '#b8954a'),
    b(63, 34, 12, 1, night ? '#fff3c4' : '#8f7338'),
  );

  // Monitor scrolling the latest commits.
  out.push(b(75, 25, 54, 33, '#4a5160'), b(77, 27, 50, 29, '#0d1a2d'), b(95, 58, 14, 2, '#3e4350'));
  const lines = [
    { text: '$ git log --oneline', fill: '#e6edf3' },
    ...(commits.length
      ? commits.map((c) => ({ text: `${c.repo.slice(0, 14)}: ${c.message.slice(0, 60)}`, fill: '#7ee787' }))
      : [{ text: 'no commits yet', fill: '#7ee787' }]),
  ];
  const lineH = 14.8;
  const blockH = lines.length * lineH;
  const copies = Math.ceil((29 * U) / blockH) + 1;
  let screen = '';
  for (let c = 0; c < copies; c++) {
    lines.forEach((line, i) => {
      screen += text(line.text, 313, n(119 + (c * lines.length + i) * lineH), { size: 9, font: MONO, fill: line.fill });
    });
  }
  out.push(`<clipPath id="screen">${b(77, 27, 50, 29, '#000')}</clipPath>`);
  out.push(`<g clip-path="url(#screen)"><g class="scroll">${screen}</g></g>`);

  // Mug with steam.
  out.push(b(125, 53, 6, 7, '#e6dfd0'), b(131, 54, 2, 4, '#e6dfd0'), b(131, 55, 1, 2, '#0d1a2d'));
  out.push(`<g class="steam">${b(127, 47, 1, 3, '#8b93a3')}</g><g class="steam late">${b(129, 46, 1, 3, '#8b93a3')}</g>`);

  // Chair.
  out.push(b(113, 54, 2, 14, '#3a414e'), b(100, 67, 16, 2, '#2d333f'), b(106, 69, 3, 12, '#2d333f'));

  // Potted plant.
  out.push(
    b(37, 56, 2, 15, '#34b34a'),
    b(39, 58, 7, 3, '#34b34a'),
    b(33, 60, 4, 3, '#34b34a'),
    b(40, 63, 6, 3, '#34b34a'),
    b(31, 64, 6, 3, '#34b34a'),
    b(32, 71, 13, 2, '#7a4430'),
    b(33, 73, 11, 9, '#9c5a3c'),
  );

  // Sleeping cat.
  out.push(`<g class="tail">${b(154, 78, 7, 2, '#d8914d')}</g>`);
  out.push(
    `<g class="cat">${b(160, 76, 15, 6, '#e8a35c')}${b(162, 78, 9, 1, '#c27a3a')}` +
      `${b(171, 73, 6, 5, '#e8a35c')}${b(171, 72, 1, 1, '#c27a3a')}${b(175, 72, 1, 1, '#c27a3a')}${b(172, 75, 2, 0.5, '#a8652c')}</g>`,
  );
  const zz = FONT.Z;
  out.push(`<g class="z">${bitmap(zz, 721, 248, 2.2, '#6e7686')}</g><g class="z late">${bitmap(zz, 721, 248, 1.6, '#6e7686')}</g>`);

  // At night the corners fall into shadow; the lamp keeps the middle of the room lit.
  if (night) out.push(rect(0, 0, W, H, 'url(#dark)'));
  const defs =
    `<defs><linearGradient id="cone" x1="0" y1="0" x2="0" y2="1">` +
    `<stop offset="0" stop-color="#ffd97a" stop-opacity="0.34"/><stop offset="1" stop-color="#ffd97a" stop-opacity="0.08"/></linearGradient>` +
    `<radialGradient id="pool"><stop offset="0" stop-color="#ffd97a" stop-opacity="0.4"/><stop offset="1" stop-color="#ffd97a" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="dark" cx="276" cy="170" r="560" gradientUnits="userSpaceOnUse">` +
    `<stop offset="0.25" stop-color="#05070d" stop-opacity="0"/><stop offset="1" stop-color="#05070d" stop-opacity="0.5"/></radialGradient></defs>`;

  const style =
    `.scroll{animation:scroll ${n(lines.length * 1.8)}s linear infinite}` +
    `@keyframes scroll{to{transform:translateY(-${n(blockH)}px)}}` +
    `.steam{animation:steam 2.8s ease-out infinite}.late{animation-delay:-1.4s}` +
    `@keyframes steam{0%{transform:translateY(0);opacity:0}25%{opacity:.8}100%{transform:translateY(-14px);opacity:0}}` +
    `.z{animation:z 4s linear infinite}.z.late{animation-delay:-2s}` +
    `@keyframes z{0%{transform:translate(0,0);opacity:0}15%{opacity:1}100%{transform:translate(8px,-26px);opacity:0}}` +
    `.cat{transform-box:fill-box;transform-origin:50% 100%;animation:breathe 3.6s ease-in-out infinite}` +
    `@keyframes breathe{50%{transform:scaleY(1.07)}}` +
    `.tail{transform-box:fill-box;transform-origin:100% 50%;animation:tail 2.6s ease-in-out infinite}` +
    `@keyframes tail{50%{transform:rotate(-10deg)}}` +
    `.cloud{animation:drift 18s ease-in-out infinite alternate}` +
    `@keyframes drift{to{transform:translateX(14px)}}` +
    `.star{animation:twinkle 3s ease-in-out infinite}@keyframes twinkle{50%{opacity:.2}}` +
    `.rain{animation:fall .9s linear infinite}.snow{animation:fall 7s linear infinite}` +
    `@keyframes fall{to{transform:translateY(136px)}}` +
    `.glow{animation:glow 5s ease-in-out infinite}@keyframes glow{50%{opacity:.82}}` +
    `.flash{opacity:0;animation:flash 7s linear infinite}` +
    `@keyframes flash{0%,86%,90%,93%,100%{opacity:0}88%,91%{opacity:.6}}` +
    `@media (prefers-reduced-motion:reduce){*{animation:none!important}}`;

  const label = `Pixel-art room of ${name}: ${weather.day ? 'day' : 'night'}, ${weather.kind} weather in ${CONFIG.city}`;
  return svg(
    W,
    H,
    label,
    defs +
      `<clipPath id="frame"><rect width="${W}" height="${H}" rx="12"/></clipPath>` +
      `<g clip-path="url(#frame)" shape-rendering="crispEdges">${out.join('')}</g>`,
    style,
  );
}

/** The view through the window, in art-pixel coordinates. */
function sky({ kind, day, cloudCover }, b, art) {
  const heavy = ['overcast', 'rain', 'storm'].includes(kind);
  const skyColor =
    kind === 'fog' ? (day ? '#b3bcc6' : '#2a3040') : heavy ? (day ? '#8ea3b8' : '#181d2a') : day ? '#79acdf' : '#1b2133';
  const cloudColor = heavy ? (day ? '#b8c1cc' : '#4a5162') : day ? '#eef2f6' : '#5d6577';
  const cloudCount = { clear: cloudCover >= 25 ? 1 : 0, partly: 3, overcast: 6, fog: 2, rain: 5, snow: 5, storm: 6 }[kind];
  const out = [b(9, 12, 44, 34, skyColor)];

  if (!day && (kind === 'clear' || kind === 'partly')) {
    const stars = [[11, 14], [26, 15], [18, 24], [36, 14], [48, 26], [44, 36], [13, 40], [28, 34], [51, 44], [34, 43], [22, 44], [49, 19]];
    stars.forEach(([x, y], i) => out.push(`<g class="star" style="animation-delay:-${n(i * 0.7)}s">${b(x, y, 0.75, 0.75, '#c9d1d9')}</g>`));
    out.push(art(['.###', '##..', '#...', '#...', '##..', '.###'], 42, 15, '#f2ead3'));
  }
  if (day && (kind === 'clear' || kind === 'partly')) {
    out.push(art(['.####.', '######', '######', '######', '######', '.####.'], 41, 15, '#f6d55c'));
  }

  const clouds = [[11, 16, 11], [44, 24, 9], [32, 33, 10], [15, 40, 8], [23, 21, 7], [45, 42, 9]];
  clouds.slice(0, cloudCount).forEach(([x, y, w], i) => {
    out.push(
      `<g class="cloud" style="animation-duration:${14 + i * 3}s;animation-delay:-${i * 4}s">` +
        `${b(x + 2, y, w - 4, 2, cloudColor)}${b(x, y + 2, w, 2, cloudColor)}</g>`,
    );
  });

  if (kind === 'fog') {
    [20, 29, 38].forEach((y, i) =>
      out.push(`<g class="cloud" style="animation-duration:${10 + i * 4}s">${b(5, y, 52, 2, '#d5dbe3', ' opacity="0.45"')}</g>`),
    );
  }
  if (kind === 'rain' || kind === 'storm' || kind === 'snow') {
    const snow = kind === 'snow';
    let drops = '';
    for (let i = 0; i < 18; i++) {
      const x = 10 + ((i * 37) % 43);
      const y = 12 + ((i * 13) % 34);
      for (const dy of [0, -34]) {
        drops += snow ? b(x, y + dy, 1, 1, '#f0f4f8') : b(x, y + dy, 0.5, 2, '#8fb0e0');
      }
    }
    out.push(`<g class="${snow ? 'snow' : 'rain'}">${drops}</g>`);
  }
  if (kind === 'storm') out.push(`<g class="flash">${b(9, 12, 44, 34, '#ffffff')}</g>`);
  return out.join('');
}

/* ---- cards ------------------------------------------------------------- */

function aboutSvg({ login, bio, meta, avatar }) {
  const W = 702;
  const H = 182;
  const picture = avatar
    ? `<image href="${avatar}" x="586" y="52" width="85" height="85" preserveAspectRatio="xMidYMid slice" style="image-rendering:pixelated" filter="url(#mono)"/>`
    : sprite('avatar', login, '#8b949e', 586, 52, 85);
  return svg(
    W,
    H,
    `About ${login}`,
    `<defs><filter id="mono" color-interpolation-filters="sRGB"><feColorMatrix type="saturate" values="0"/>` +
      `<feComponentTransfer><feFuncR type="linear" slope="1.25" intercept="-0.08"/><feFuncG type="linear" slope="1.25" intercept="-0.08"/>` +
      `<feFuncB type="linear" slope="1.25" intercept="-0.08"/></feComponentTransfer></filter></defs>` +
      card(W, H) +
      pixelText('> about', 28, 32, 1.6, C.green) +
      text(login, 28, 83, { size: 24, weight: 700, fill: C.text }) +
      text(bio, 28, 111, { size: 14.5, fill: C.body }) +
      text(meta, 28, 151, { size: 10, font: MONO, fill: C.muted }) +
      rect(579, 45, 99, 99, '#000000', ' stroke="#f0f6fc" stroke-width="2"') +
      picture,
  );
}

function statsSvg(items) {
  const W = 702;
  const H = 66;
  const body = items
    .map(([value, label], i) => {
      const x = 21 + i * 171;
      return pixelText(value, x, 12, 3.2, C.text) + pixelText(label, x, 44, 1.7, C.label);
    })
    .join('');
  return svg(W, H, items.map(([v, l]) => `${v} ${l.toLowerCase()}`).join(', '), card(W, H) + body);
}

function projectsHeaderSvg() {
  const W = 702;
  const label = '> projects';
  const px = 2.6;
  const end = pixelWidth(label, px) + 14;
  return svg(
    W,
    40,
    'Projects',
    pixelText(label, 1, 11, px, C.green) +
      `<line x1="${n(end)}" y1="20.5" x2="${W}" y2="20.5" stroke="#26392d" stroke-dasharray="4 4"/>`,
  );
}

/** Small language marks for the project cards; anything else gets GitHub's coloured dot. */
const shield = (x, y, c) => `<path d="M${x} ${y}h12l-1.1 12.4l-4.9 1.6l-4.9-1.6z" fill="${c}"/>`;
const ICONS = {
  HTML: (x, y, c) => shield(x, y, c) + bitmap(['###', '#..', '###', '..#', '###'], x + 4, y + 3.2, 1.35, '#ffffff'),
  CSS: (x, y, c) => shield(x, y, c) + bitmap(['###', '..#', '.##', '..#', '###'], x + 4, y + 3.2, 1.35, '#ffffff'),
  Rust: (x, y, c) =>
    `<circle cx="${x + 6}" cy="${y + 6}" r="5.3" fill="none" stroke="${c}" stroke-width="1.6" stroke-dasharray="1.5 1.1"/>` +
    `<circle cx="${x + 6}" cy="${y + 6}" r="3.6" fill="none" stroke="${c}" stroke-width="1.2"/>` +
    `<text x="${x + 6}" y="${y + 8}" text-anchor="middle" font-family="${SANS}" font-size="5.5" font-weight="700" fill="${c}">R</text>`,
  TypeScript: (x, y, c) =>
    `<rect x="${x}" y="${y}" width="12" height="12" rx="2" fill="${c}"/>` +
    `<text x="${x + 11}" y="${y + 10.5}" text-anchor="end" font-family="${SANS}" font-size="6" font-weight="700" fill="#fff">TS</text>`,
  JavaScript: (x, y, c) =>
    `<rect x="${x}" y="${y}" width="12" height="12" rx="2" fill="${c}"/>` +
    `<text x="${x + 11}" y="${y + 10.5}" text-anchor="end" font-family="${SANS}" font-size="6" font-weight="700" fill="#000">JS</text>`,
};

function wrap(str, maxChars, maxLines) {
  const lines = [];
  let line = '';
  for (const word of str.split(/\s+/)) {
    if (line && (line + ' ' + word).length > maxChars) {
      lines.push(line);
      line = word;
    } else line = line ? `${line} ${word}` : word;
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    lines.length = maxLines;
    const last = lines[maxLines - 1];
    lines[maxLines - 1] = (last.length + 3 > maxChars ? last.replace(/\s*\S*$/, '') : last) + '...';
  }
  return lines;
}

function projectSvg(repo, index) {
  const W = 344;
  const H = 134;
  const color = repo.language ? langColor(repo.language) : '#8b949e';
  const title = repo.name.length > 30 ? `${repo.name.slice(0, 29)}...` : repo.name;
  const desc = wrap(repo.description || 'A project in progress.', 32, 3)
    .map((line, i) => text(line, 105, 55 + i * 15.5, { size: 9.5, fill: C.muted }))
    .join('');
  let lang = '';
  if (repo.language) {
    const right = 326;
    const iconX = right - repo.language.length * 5.1 - 17;
    const icon = ICONS[repo.language]?.(iconX, 110, color) ?? `<circle cx="${iconX + 6}" cy="116" r="5" fill="${color}"/>`;
    lang = icon + text(repo.language, right, 120, { size: 8.5, font: MONO, fill: C.muted, extra: ' text-anchor="end"' });
  }
  return svg(
    W,
    H,
    `${repo.name}: ${repo.description || 'A project in progress.'}`,
    card(W, H) +
      sprite(`sprite${index}`, repo.name, color, 11, 27, 80) +
      text(title, 105, 38, { size: 11, font: MONO, weight: 700, fill: C.text }) +
      desc +
      pixelText(`* ${repo.stargazers_count}`, 105, 111, 1.45, C.green) +
      lang,
  );
}

// 7x7 pixel icons for the link buttons, in each brand's colour.
const LINK_ICONS = {
  github: ['#f0f6fc', ['.#...#.', '.#####.', '#######', '##.#.##', '#######', '.#####.', '..#.#..']],
  discord: ['#5865f2', ['..###..', '.#####.', '#######', '##.#.##', '#######', '.##.##.', '.#...#.']],
  instagram: ['#e4405f', ['#######', '#....##', '#.###.#', '#.#.#.#', '#.###.#', '#.....#', '#######']],
  twitch: ['#9146ff', ['#######', '#.....#', '#.#.#.#', '#.#.#.#', '#....#.', '#..##..', '#.#....']],
  x: ['#f0f6fc', ['#.....#', '.#...#.', '..#.#..', '...#...', '..#.#..', '.#...#.', '#.....#']],
  email: ['#ea4335', ['.......', '#######', '##...##', '#.#.#.#', '#..#..#', '#.....#', '#######']],
  link: ['#4493f8', ['.......', '..###..', '.#...#.', '.#.#.#.', '.#...#.', '..###..', '.......']],
};

function linkSvg({ label, icon }) {
  const [color, rows] = LINK_ICONS[icon] ?? LINK_ICONS.link;
  const px = 1.6;
  const W = n(34 + pixelWidth(label, px) + 12);
  const H = 30;
  return svg(
    W,
    H,
    label,
    rect(0.5, 0.5, W - 1, H - 1, C.card, ` rx="6" stroke="${C.border}"`) +
      `<g shape-rendering="crispEdges">${bitmap(rows, 11, 8, 2, color)}${pixelText(label, 34, (H - 7 * px) / 2, px, C.body)}</g>`,
  );
}

function activitySvg({ grid, current, best, thisYear }) {
  const W = 702;
  const H = 211;
  const max = Math.max(1, ...grid.map((c) => c.count));
  const level = (c) => (c === 0 ? 0 : c >= max * 0.75 ? 4 : c >= max * 0.5 ? 3 : c >= max * 0.25 ? 2 : 1);
  const cells = grid
    .map(({ col, row, count }) => rect(29 + col * 12.6, 67 + row * 12.6, 10.4, 10.4, C.levels[level(count)], ' rx="1.5"'))
    .join('');
  const days = (d) => `${d} ${d === 1 ? 'day' : 'days'}`;
  const stat = (label, value, y) =>
    text(label, 415, y, { size: 8, font: MONO, fill: C.muted, extra: ' letter-spacing="1.6"' }) +
    text(value, 415, y + 23, { size: 18, weight: 700, fill: C.text });
  return svg(
    W,
    H,
    `Activity: current streak ${days(current)}, best streak ${days(best)}, ${thisYear} contributions this year`,
    card(W, H) +
      pixelText('> activity', 28, 32, 1.6, C.green) +
      cells +
      stat('CURRENT STREAK', days(current), 74) +
      stat('BEST STREAK', days(best), 118) +
      stat('THIS YEAR', String(thisYear), 162),
  );
}

/* ------------------------------------------------------------------ main */

const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;

async function main() {
  const now = localTime();
  const [gh, weather] = await Promise.all([loadGitHub(), loadWeather(now)]);
  const forced = arg('weather', null);
  if (forced) {
    const [kind, time = 'night'] = forced.split(',');
    Object.assign(weather, { kind, day: time === 'day', cloudCover: 50 });
  }
  const avatar = await loadAvatar(gh.profile.avatar_url);
  const { profile, repos, languages, commits } = gh;
  const stats = activity(gh.days, now.date);

  const stars = repos.reduce((sum, r) => sum + r.stargazers_count, 0);
  const working = repos.find((r) => r.name.toLowerCase() !== CONFIG.user.toLowerCase());
  const bio =
    profile.bio?.trim() ||
    [languages[0] ? `${languages[0]} developer.` : 'Developer.', working ? `Working on ${working.name} right now.` : '']
      .join(' ')
      .trim();
  const meta = [
    profile.location || CONFIG.city,
    plural(profile.followers, 'follower', 'followers'),
    plural(profile.public_repos, 'repository', 'repositories'),
    `★ ${plural(stars, 'star', 'stars')}`,
  ].join(' · ');

  // Most stars first, then the repo you committed to most recently.
  const activeAt = (r) => gh.lastCommit[r.name] ?? r.pushed_at;
  const projects = [...repos]
    .sort((a, b) => b.stargazers_count - a.stargazers_count || activeAt(b).localeCompare(activeAt(a)))
    .slice(0, CONFIG.projects);

  const files = {
    'room.svg': roomSvg({ name: profile.login, weather, time: now, commits, languages }),
    'about.svg': aboutSvg({ login: profile.login, bio: bio.length > 72 ? `${bio.slice(0, 71)}...` : bio, meta, avatar }),
    'stats.svg': statsSvg([
      [gh.commitTotal, 'commits'],
      [gh.prTotal, 'pull reqs'],
      [stars, 'stars'],
      [`${stats.best}d`, 'best streak'],
    ]),
    'projects.svg': projectsHeaderSvg(),
    'activity.svg': activitySvg(stats),
  };
  projects.forEach((repo, i) => (files[`project-${i + 1}.svg`] = projectSvg(repo, i + 1)));
  CONFIG.links.forEach((link) => (files[`link-${link.icon}.svg`] = linkSvg(link)));

  await mkdir(OUT_DIR, { recursive: true });
  await Promise.all(Object.entries(files).map(([name, content]) => writeFile(join(OUT_DIR, name), content)));

  if (README) {
    // Two cards per source line: GitHub may turn newlines into <br>, which would break the 2-column grid.
    const block = projects
      .map(
        (r, i) =>
          `<a href="${r.html_url}"><img src="${IMAGE_BASE}/project-${i + 1}.svg" alt="${esc(r.name)}" width="49%"></a>` +
          (i % 2 === 0 && i < projects.length - 1 ? ' ' : '\n'),
      )
      .join('')
      .trimEnd();
    const links = CONFIG.links
      .map(
        (l) =>
          `<a href="${esc(l.url)}"><img src="${IMAGE_BASE}/link-${l.icon}.svg" alt="${esc(l.label)}" height="30"></a>`,
      )
      .join(' ');
    const fill = (text, name, content) =>
      text.replace(
        new RegExp(`<!-- ${name}:start -->[\\s\\S]*?<!-- ${name}:end -->`),
        `<!-- ${name}:start -->\n${content}\n<!-- ${name}:end -->`,
      );
    const readme = await readFile(README, 'utf8');
    const updated = fill(fill(readme, 'projects', block), 'links', links);
    if (updated !== readme) await writeFile(README, updated);
  }

  const temp = weather.temperature == null ? '' : `, ${weather.temperature}°C`;
  console.log(
    `Wrote ${Object.keys(files).length} images to ${OUT_DIR}: ${weather.day ? 'day' : 'night'}, ${weather.kind}${temp}, ` +
      `${commits.length} commits on the monitor, ${languages.length} languages, streak ${stats.current}/${stats.best}.`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
