/** Shared drawing kit: palette, pixel font, sprites and small SVG helpers. */

// A room at night: navy walls, coral fabric, warm yellow light.
export const C = {
  ink: '#14161F', night: '#1B1E29', wall: '#2B3652', wall2: '#303C5C', steel: '#8A94A6', light: '#BEC7D4', cream: '#FFF8DE',
  coral: '#E8777C', coralL: '#F6A6A6', coralD: '#A8474F', sun: '#FFD97A',
  wood: '#8A5A44', woodL: '#B07A5C', woodD: '#5E3C30', floor: '#7A4E3E', floorD: '#5E3B31', floorL: '#8E5F4C',
};
export const THEMES = {
  dark: { dark: true, bg: '#1B1E29', edge: '#31384D', line: '#566890', text: '#FFF8DE', muted: '#A3ACBF', accent: '#F08A8C', accent2: '#FFD97A', title: '#FFE296' },
  light: { dark: false, bg: '#FFFBF0', edge: '#E8DEC6', line: '#7484A8', text: '#222634', muted: '#5B6478', accent: '#B8434D', accent2: '#3E4E70', title: '#2B3652' },
};
export const SANS = `-apple-system, BlinkMacSystemFont, 'Segoe UI', 'Noto Sans', Helvetica, Arial, sans-serif`;
export const MONO = `ui-monospace, SFMono-Regular, 'SF Mono', Menlo, Consolas, 'Liberation Mono', monospace`;

// GitHub's own language colours (github-linguist).
export const LANG_COLORS = {
  HTML: '#e34c26', CSS: '#663399', SCSS: '#c6538c', JavaScript: '#f1e05a', TypeScript: '#3178c6',
  Rust: '#dea584', Python: '#3572a5', PowerShell: '#012456', Shell: '#89e051', Batchfile: '#c1f12e',
  Java: '#b07219', Kotlin: '#a97bff', 'C#': '#178600', 'C++': '#f34b7d', C: '#555555', Go: '#00add8',
  Lua: '#000080', Luau: '#00a2ff', Swift: '#f05138', PHP: '#4f5d95', Ruby: '#701516', Dart: '#00b4ab',
  Vue: '#41b883', Svelte: '#ff3e00', Astro: '#ff5a03', 'Jupyter Notebook': '#da5b0b', GDScript: '#355570',
  NSIS: '#6e6e6e', Dockerfile: '#384d54', Makefile: '#427819', Zig: '#ec915c', Haskell: '#5e5086',
};
export const ABBR = { JavaScript: 'JS', TypeScript: 'TS', Python: 'PY', Rust: 'RS', PowerShell: 'PS', Batchfile: 'BAT', 'C#': 'CS', 'C++': 'CPP', 'Jupyter Notebook': 'NB' };
export const langColor = (lang) => LANG_COLORS[lang] ?? '#8b949e';
export const abbr = (lang) => ABBR[lang] ?? lang.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);

export const n = (v) => Math.round(v * 100) / 100;
export const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const rect = (x, y, w, h, fill, extra = '') =>
  `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${fill}"${extra}/>`;
export const text = (str, x, y, { size, font = SANS, weight, fill, extra = '' }) =>
  `<text x="${n(x)}" y="${n(y)}" font-family="${font}" font-size="${size}"${weight ? ` font-weight="${weight}"` : ''} fill="${fill}"${extra}>${esc(str)}</text>`;
export const svg = (w, h, label, body, style = '') =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)}">` +
  `<title>${esc(label)}</title>${style ? `<style>${style}</style>` : ''}${body}</svg>\n`;
export const REDUCED = `@media (prefers-reduced-motion:reduce){*{animation:none!important}}`;

export const rgb = (c) => c.slice(1).match(/../g).map((h) => parseInt(h, 16));
export const mix = (a, b, t) =>
  '#' + rgb(a).map((v, i) => Math.round(v + (rgb(b)[i] - v) * t).toString(16).padStart(2, '0')).join('');
export const luminance = (c) => rgb(c).reduce((sum, v, i) => sum + (v / 255) * [0.2126, 0.7152, 0.0722][i], 0);

/** Rows like ['.##.', '#..#'] in one colour, as one path with horizontal runs merged. */
export function bitmap(rows, x, y, px, fill, extra = '') {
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
export function sprite(rows, palette, x, y, px) {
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
export const mirror = (half, { odd = false, shade = {} } = {}) =>
  half.map((row) => row + [...(odd ? row.slice(0, -1) : row)].reverse().map((ch) => shade[ch] ?? ch).join(''));

// 5x7 pixel font for the name plate, titles and numbers.
export const FONT = {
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
  '%': ['##..#', '##.#.', '...#.', '..#..', '.#...', '.#.##', '#..##'],
  '[': ['.###.', '.#...', '.#...', '.#...', '.#...', '.#...', '.###.'],
  ']': ['.###.', '...#.', '...#.', '...#.', '...#.', '...#.', '.###.'],
  '+': ['.....', '..#..', '..#..', '#####', '..#..', '..#..', '.....'],
  '#': ['.#.#.', '.#.#.', '#####', '.#.#.', '#####', '.#.#.', '.#.#.'],
  '*': ['..#..', '..#..', '#####', '.###.', '.#.#.', '#...#', '.....'],
  '°': ['.##..', '#..#.', '.##..', '.....', '.....', '.....', '.....'],
  '&': ['.##..', '#..#.', '#.#..', '.#...', '#.#.#', '#..#.', '.##.#'],
  $: ['..#..', '.####', '#.#..', '.###.', '..#.#', '####.', '..#..'],
  '"': ['.#.#.', '.#.#.', '.....', '.....', '.....', '.....', '.....'],
  ' ': ['.....', '.....', '.....', '.....', '.....', '.....', '.....'],
};
export const pixelText = (str, x, y, px, fill, extra = '') =>
  [...String(str).toUpperCase()].map((ch, i) => bitmap(FONT[ch] ?? FONT[' '], x + i * 6 * px, y, px, fill, extra)).join('');
export const pixelWidth = (str, px) => (String(str).length * 6 - 1) * px;
export const pixelCenter = (str, cx, y, px, fill, extra = '') => pixelText(str, cx - pixelWidth(str, px) / 2, y, px, fill, extra);

/** Deterministic random numbers from a string, so the stone wall looks the same every day. */
export function seeded(str) {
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

export function wrap(str, maxChars, maxLines) {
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

/** The panel every card shares: flat colour, thick outline, corners that step in like pixel art. */
export const frame = (W, H, t) => {
  const s = (o, k) => `M${o + k} ${o}H${W - o - k}V${o + k}H${W - o}V${H - o - k}H${W - o - k}V${H - o}H${o + k}V${H - o - k}H${o}V${o + k}H${o + k}Z`;
  return `<g shape-rendering="crispEdges"><path d="${s(0, 5)}" fill="${t.line}"/><path d="${s(3, 5)}" fill="${t.bg}"/></g>`;
};

// 9x9 icons for the stats.
export const ICONS = {
  commit: ['.........', '...###...', '..#####..', '.##...##.', '###...###', '.##...##.', '..#####..', '...###...', '.........'],
  pull: ['##...#...', '##..####.', '.#...#.#.', '.#.....#.', '.#.....#.', '.#.....#.', '.#.....#.', '##....##.', '##....##.'],
  star: ['....#....', '...###...', '#########', '.#######.', '..#####..', '..##.##..', '.##...##.', '.#.....#.', '.........'],
  flame: ['....#....', '...##....', '...###.#.', '..#####..', '.######..', '.#######.', '.###.###.', '..#...#..', '...###...'],
};

// A flame, three frames shown one after another (a = outer ... d = hot core).
export const FLAME_FRAMES = [
  ['....a.....', '....aa....', '...aba....', '...abba...', '..abbba..a', '..abcba.aa', '.abccbaaba', '.abccbbba.', 'abcdccbba.', 'abcddccba.', 'abcddcccba', 'abcdddccba', '.abcddcba.', '..abbbba..'],
  ['.....a....', '....aa....', '....aba...', '...abba...', 'a..abbba..', 'aa.abcba..', 'abaabccba.', '.abbbccba.', '.abbccdcba', '.abccddcba', 'abcccddcba', 'abccdddcba', '.abcddcba.', '..abbbba..'],
  ['...a......', '...a...a..', '..aba..a..', '..abba.aa.', '.abbbaaba.', '.abcbbbba.', 'abccbcba..', 'abccccba..', 'abcdccbba.', 'abcddcccba', 'abcdddccba', 'abcdddccba', '.abcddcba.', '..abbbba..'],
];
export const FLAME_COLORS = { a: '#A8443A', b: '#E8622C', c: '#FFB84D', d: '#FFF3C4' };
// Each frame is drawn once in <defs>; every flame is three <use> copies, which keeps the footer small.
export const FLAME_DEFS = FLAME_FRAMES.map((rows, i) => `<g id="flame${i}">${sprite(rows, FLAME_COLORS, 0, 0, 1)}</g>`).join('');
export const flame = (x, y, px, delay = 0) =>
  FLAME_FRAMES.map(
    (_, i) =>
      `<g class="frame" style="animation-delay:${n(delay + i * 0.15)}s"><use href="#flame${i}" transform="translate(${n(x)} ${n(y)}) scale(${n(px)})"/></g>`,
  ).join('');
// One frame visible at a time: frame i is shown during the i-th third of a 0.45 s cycle.
export const FLAME_STYLE = `.frame{opacity:0;animation:frame .45s steps(1,end) infinite}@keyframes frame{0%{opacity:1}33.33%{opacity:0}}`;
