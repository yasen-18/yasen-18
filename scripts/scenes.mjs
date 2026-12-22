/**
 * Every picture on the profile. The star is pixel Yasen, drawn in me.mjs. draw.mjs calls these functions and writes the files;
 * api/setlist.mjs calls setlistSvg() for the live version.
 */
import CONFIG from './config.mjs';
import {
  C, FLAME_DEFS, FLAME_STYLE, FONT, ICONS, MONO, REDUCED, SANS, abbr, bitmap, esc, flame, frame, langColor, luminance, mix, n,
  pixelCenter, pixelText, pixelWidth, rect, seeded, sprite, svg, text, wrap,
} from './art.mjs';
import { ME_STYLE, bass, cooking, fromBehind, napping, slapping, standing } from './me.mjs';

const circle = (x, y, r, fill, extra = '') => `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${fill}"${extra}/>`;

const GROOVE_STYLE =
  ME_STYLE +
  `.groove{animation:groove .6s steps(2,jump-none) infinite alternate}@keyframes groove{to{transform:translateY(3px)}}` +
  `.slap{animation:slap .6s steps(1,end) infinite}@keyframes slap{0%{transform:translateY(0)}50%{transform:translateY(-6px)}75%{transform:translateY(0)}}` +
  `.thump{transform-box:fill-box;transform-origin:center;animation:thump .6s ease-out infinite}@keyframes thump{0%{transform:scale(1.14)}60%,100%{transform:scale(1)}}` +
  `.note{opacity:0;animation:note 4.2s linear infinite}@keyframes note{0%{opacity:0;transform:translate(0,0)}12%,60%{opacity:1}100%{opacity:0;transform:translate(14px,-60px)}}`;
const NOTE = ['.###', '.#.#', '.#..', '##..', '##..'];

/* ---- the window: live weather over Sofia ------------------------------- */

const CONDITION = { clear: 'CLEAR', partly: 'PARTLY CLOUDY', overcast: 'OVERCAST', fog: 'FOG', rain: 'RAIN', snow: 'SNOW', storm: 'THUNDERSTORM' };

/** The sky, Vitosha and the city lights, inside the glass at (x, y, w, h) art pixels. */
function sky({ kind, day }, month, x, y, w, h, U) {
  const b = (dx, dy, bw, bh, fill, extra = '') => rect((x + dx) * U, (y + dy) * U, bw * U, bh * U, fill, extra);
  const heavy = ['overcast', 'rain', 'storm'].includes(kind);
  const skyColor = kind === 'fog' ? (day ? '#aab4bd' : '#39425a') : heavy ? (day ? '#7f93a6' : '#1d2438') : day ? '#7fb2dd' : '#18203a';
  const cloud = heavy ? (day ? '#b3bcc6' : '#48516a') : day ? '#eef2f6' : '#5b6684';
  let s = b(0, 0, w, h, skyColor);
  if (kind === 'clear' || kind === 'partly') {
    if (!day) {
      [[2, 3], [6, 6], [10, 2], [13, 7], [22, 9], [4, 9], [16, 4]].forEach(([dx, dy], i) => (s += `<g class="twinkle" style="animation-delay:-${n(i * 0.7)}s">${b(dx, dy, 0.8, 0.8, C.cream)}</g>`));
      s += bitmap(['.###', '##..', '#...', '#...', '##..', '.###'], (x + w - 8) * U, (y + 2) * U, U, '#FFE9B8');
    } else s += bitmap(['.###.', '#####', '#####', '#####', '.###.'], (x + w - 8) * U, (y + 2) * U, U, '#FFD65C');
  }
  const count = { clear: 0, partly: 2, overcast: 5, fog: 2, rain: 4, snow: 4, storm: 5 }[kind];
  [[1, 2, 9], [15, 5, 10], [6, 8, 8], [18, 1, 7], [-2, 6, 8]].slice(0, count).forEach(([dx, dy, cw], i) =>
    (s += `<g class="drift" style="animation-duration:${14 + i * 3}s;animation-delay:-${i * 4}s">${b(dx + 2, dy, cw - 4, 1, cloud)}${b(dx, dy + 1, cw, 2, cloud)}</g>`));
  const pt = (list) => list.map(([dx, dy]) => `${(x + dx) * U},${(y + h - dy) * U}`).join(' ');
  s += `<polygon points="${pt([[0, 0], [0, 4], [4, 6], [8, 7], [13, 10], [17, 8.6], [21, 6.5], [w, 4.5], [w, 0]])}" fill="${day ? '#4d6676' : '#0f1526'}"/>`;
  if (kind === 'snow' || month >= 11 || month <= 3) s += `<polygon points="${pt([[10, 8.2], [13, 10], [16.4, 8.8], [14.8, 8], [13, 8.9], [11.4, 7.9]])}" fill="${day ? '#eef3f8' : '#aab4c6'}"/>`;
  if (!day) for (const [dx, dy] of [[2, 1.6], [5, 2.4], [8, 1.4], [11, 2.6], [14, 1.8], [17, 2.8], [20, 1.5], [23, 2.3]]) s += b(dx, h - dy, 0.8, 0.8, '#FFD97A');
  if (kind === 'fog') [6, 11, 16].forEach((dy, i) => (s += `<g class="drift" style="animation-duration:${10 + i * 4}s">${b(-4, dy, w + 8, 1.6, '#d5dbe3', ' opacity=".38"')}</g>`));
  if (kind === 'rain' || kind === 'storm' || kind === 'snow') {
    let drops = '';
    for (let i = 0; i < 16; i++) for (const dy of [0, -h]) drops += kind === 'snow' ? b((i * 37) % w, ((i * 13) % h) + dy, 0.8, 0.8, '#f0f4f8') : b((i * 37) % w, ((i * 13) % h) + dy, 0.4, 2, '#8fb0e0');
    s += `<g class="${kind === 'snow' ? 'snow' : 'rain'}">${drops}</g>`;
  }
  if (kind === 'storm') s += `<g class="flash">${b(0, 0, w, h, '#ffffff')}</g>`;
  return s;
}

/* ---- the banner: my room at night -------------------------------------- */

export function bannerSvg({ weather, month, commits, languages }) {
  const W = 800, H = 400, U = 5; // one art pixel = 5 SVG units: the room is a 160 x 80 grid
  const b = (x, y, w, h, fill, extra = '') => rect(x * U, y * U, w * U, h * U, fill, extra);
  const out = [], name = CONFIG.name.toUpperCase(), rand = seeded('room');

  // Wallpaper, skirting board and a wooden floor.
  out.push(b(0, 0, 160, 60, C.wall));
  for (let x = 0; x < 160; x += 8) out.push(b(x, 0, 4, 60, C.wall2));
  out.push(b(0, 58, 160, 2.5, '#465678'), b(0, 58, 160, 0.6, '#566890'), b(0, 60.5, 160, 19.5, C.floor));
  for (let row = 0; row < 5; row++) {
    out.push(b(0, 60.5 + row * 4, 160, 0.4, C.floorD));
    for (let x = row % 2 ? 11 : 0; x < 160; x += 22) out.push(b(x, 60.5 + row * 4, 0.4, 4, C.floorD), b(x + 3 + rand() * 8, 62 + row * 4, 5, 0.4, C.floorL));
  }

  // Fairy lights along the ceiling.
  out.push(`<path d="${Array.from({ length: 8 }, (_, i) => `M${i * 100} 5q50 26 100 0`).join('')}" fill="none" stroke="${C.ink}" stroke-width="2"/>`);
  for (let i = 0; i < 40; i++) {
    const t = ((i % 5) + 0.5) / 5, bx = Math.floor(i / 5) * 100 + t * 100, by = 5 + 52 * t * (1 - t);
    out.push(`<g class="twinkle" style="animation-delay:-${n((i % 7) * 0.5)}s">${rect(bx - 3, by, 6, 6, [C.sun, C.coral, C.cream][i % 3])}</g>`);
  }

  // Window with the live sky, curtains and the weather board.
  out.push(b(4, 8, 30, 23, C.woodL), b(5, 9, 28, 21, C.woodD), `<clipPath id="glass"><rect x="${6 * U}" y="${10 * U}" width="${26 * U}" height="${19 * U}"/></clipPath>`);
  out.push(`<g clip-path="url(#glass)">${sky(weather, month, 6, 10, 26, 19, U)}</g>`, b(18.5, 10, 1, 19, C.woodL), b(6, 18, 26, 1, C.woodL));
  for (const [x, dir] of [[2, 1], [30, -1]]) {
    out.push(b(x, 7, 6, 25, C.coral), b(x + (dir > 0 ? 1 : 4), 7, 1, 25, C.coralL), b(x + 2.5, 7, 0.8, 25, C.coralD), b(x + (dir > 0 ? 5.2 : 0), 7, 0.8, 25, C.coralD), b(x, 25, 6, 1, C.sun));
  }
  out.push(b(1, 6, 36, 1.2, C.woodD), b(0.5, 5.6, 1.5, 2, C.sun), b(36, 5.6, 1.5, 2, C.sun));
  const temp = weather.temperature == null ? '--' : `${Math.round(weather.temperature)}°C`;
  const line2 = weather.kind === 'clear' ? (weather.day ? 'CLEAR SKY' : 'CLEAR NIGHT') : CONDITION[weather.kind];
  out.push(b(6, 33, 26, 9, C.woodD), b(6.6, 33.6, 24.8, 7.8, C.night), pixelCenter(`${CONFIG.city} ${temp}`, 19 * U, 34.6 * U, Math.min(2, 116 / pixelWidth(`${CONFIG.city} ${temp}`, 1)), C.cream), pixelCenter(line2, 19 * U, 38.6 * U, Math.min(1.5, 116 / pixelWidth(line2, 1)), C.sun));

  // Kitchen corner: chopping board, a pot on the stove, the oven glowing.
  out.push(b(1, 50, 38, 1.6, C.cream), b(1, 51.6, 38, 0.5, '#C9BFA0'), b(2, 52, 36, 10.5, '#3E4E70'), b(2, 52, 0.6, 10.5, '#566890'));
  out.push(b(4, 54, 7, 7, '#354360'), b(12.5, 54, 7, 7, '#354360'), b(9.4, 57, 0.8, 1.6, C.sun), b(13.3, 57, 0.8, 1.6, C.sun));
  out.push(b(21.5, 53, 15, 8.5, C.ink), b(23, 55.2, 12, 5, '#7A3A2A'), `<g class="glow">${b(24, 56.2, 10, 3.2, '#F09A4A')}</g>`, b(23, 54, 12, 0.6, C.steel));
  out.push(b(4, 49, 13, 1, C.woodL), b(5, 47, 2.4, 2, C.coral), b(5.8, 46.4, 0.8, 0.6, '#6FAE6B'), b(9, 47.8, 5, 1.2, '#F09A4A'), b(14, 47.2, 1.6, 1.2, '#6FAE6B'));
  out.push(b(23.5, 43.6, 11, 1, '#F09A4A'), b(23, 44.6, 12, 5.4, C.coral), b(24, 44.6, 1, 4.6, C.coralL), b(34, 44.6, 1, 5.4, C.coralD), b(23, 49, 12, 1, C.coralD), b(21.5, 45.6, 1.5, 1.2, C.ink), b(35, 45.6, 1.5, 1.2, C.ink), b(31.5, 39.6, 1, 4.4, C.woodL));
  [[25.5, 0], [28.5, -1.1], [31, -2]].forEach(([x, d]) => out.push(`<g class="steam" style="animation-delay:${d}s">${b(x, 42, 1, 1, C.cream)}</g>`));

  // Neon sign.
  const npx = Math.min(7, 210 / pixelWidth(name, 1));
  out.push(b(55, 5.5, 50, 12, C.ink), b(55.6, 6.1, 48.8, 10.8, C.night));
  const ny = 11.5 * U - 3.5 * npx;
  out.push(`<g class="glow" filter="url(#neon)">${pixelCenter(name, 400, ny, npx, C.coral)}</g>`, pixelCenter(name, 400, ny, npx, '#FFD5D2'));

  // Pull-down screen scrolling the latest commits.
  out.push(b(46, 19, 68, 1.4, C.steel), b(46, 19, 68, 0.5, C.light), b(47, 20.4, 66, 18.6, C.cream), b(47.8, 20.8, 64.4, 17.4, '#12151F'), b(46.5, 39, 67, 0.9, C.steel));
  const sx = 47.8 * U, sy = 20.8 * U, sw = 64.4 * U, lineH = 14.5, room = 44;
  const rows = (commits.length ? commits : [{ repo: 'yasen', message: 'no commits yet, tuning up' }]).flatMap((c) => [
    { fill: C.coral, x: 8, str: c.repo },
    { fill: C.cream, x: 20, str: c.message.length > room ? `${c.message.slice(0, room - 1).trimEnd()}~` : c.message },
  ]);
  const blockH = rows.length * lineH;
  let scroll = '';
  for (let copy = 0; copy < 2 + Math.floor(80 / blockH); copy++) rows.forEach((l, i) => {
    scroll += `<text x="${sx + l.x}" y="${n(sy + 31 + (copy * rows.length + i) * lineH)}" font-family="${MONO}" font-size="10.5" fill="${l.fill}">${esc(l.str)}</text>`;
  });
  out.push(`<clipPath id="screen"><rect x="${sx}" y="${sy + 18}" width="${sw}" height="${17.4 * U - 20}"/></clipPath><g clip-path="url(#screen)"><g class="scroll">${scroll}</g></g>`);
  out.push(rect(sx, sy, sw, 18, C.night), `<text x="${sx + 8}" y="${sy + 13}" font-family="${MONO}" font-size="10.5" fill="${C.sun}" textLength="196" lengthAdjust="spacingAndGlyphs">yasen@sofia:~$ git log --oneline</text>`, `<g class="cursor">${rect(sx + 208, sy + 4, 6, 10, C.sun)}</g>`);

  // The bass rig: an amp head on a speaker cabinet.
  out.push(`<ellipse cx="400" cy="${62.6 * U}" rx="160" ry="6" fill="#000" opacity=".3"/>`);
  out.push(b(50, 47.5, 60, 15, C.ink), b(50.8, 48.3, 58.4, 13.4, '#2A3045'), b(52, 49.4, 56, 11.2, '#1A1E2B'));
  for (let y = 50; y < 60; y += 1.2) out.push(b(52, y, 56, 0.35, '#232940'));
  for (const x of [56, 63.2, 96.8, 104]) for (const y of [52.2, 57.8]) out.push(circle(x * U, y * U, 13, C.ink, ` stroke="#4E5264" stroke-width="2"`), `<g class="thump">${circle(x * U, y * U, 9.5, '#2B3652', ` stroke="${C.coral}" stroke-width="1.5"`)}${circle(x * U, y * U, 3.5, C.steel)}</g>`);
  out.push(b(52, 41.8, 56, 5.8, C.ink), b(52.6, 42.4, 54.8, 4.6, '#E9DFC4'), b(52.6, 46.2, 54.8, 0.8, '#C9BFA0'), pixelText('SLAP', 54.5 * U, 43 * U, 2, C.coralD));
  for (let i = 0; i < 4; i++) out.push(b(95 + i * 3, 43.2, 2, 2, C.ink), b(95.8 + i * 3, 43.2, 0.5, 1, C.sun));
  out.push(`<g class="cursor">${b(66, 43.6, 1.2, 1.2, C.coral)}</g>`);

  // Floor lamp.
  out.push(`<circle class="glow" cx="${116 * U}" cy="${36 * U}" r="${20 * U}" fill="url(#lamp)"/>`, b(115.5, 38, 1, 24, C.woodD), b(113, 62, 6, 1, C.woodD), b(113, 32, 6, 1, '#FFE9B8'), b(112.4, 33, 7.2, 2, '#FFE296'), b(111.8, 35, 8.4, 3, C.sun));

  // Game shelf: one cartridge per language, most used first.
  out.push(b(121, 23, 37, 1.3, C.woodL), b(121, 24.3, 37, 0.5, C.woodD), b(124, 24.3, 1, 2, C.woodD), b(154, 24.3, 1, 2, C.woodD));
  languages.slice(0, 7).forEach((lang, i) => {
    let color = langColor(lang);
    if (luminance(color) < 0.25) color = mix(color, '#ffffff', 0.35);
    const x = 121.8 + i * 5.15, h = [14, 13, 14, 12, 14, 13, 12][i], top = 23 - h, w = 4.6;
    out.push(b(x, top + 1, w, h - 1, color), b(x + 0.7, top, w - 1.4, 1, color), b(x, top + 1, 0.5, h - 1, mix(color, '#ffffff', 0.3)), b(x + w - 0.6, top + 1, 0.6, h - 1, mix(color, '#000000', 0.3)), b(x + 0.8, 21.8, w - 1.6, 0.5, mix(color, '#000000', 0.35)));
    const label = abbr(lang), avail = (h - 3.4) * U, lp = Math.min(1.8, avail / (8.5 * label.length - 1.5));
    const ink = luminance(color) > 0.45 ? C.ink : C.cream, y0 = (top + 1.9) * U + (avail - lp * (8.5 * label.length - 1.5)) / 2;
    [...label].forEach((ch, k) => out.push(bitmap(FONT[ch] ?? FONT[' '], (x + w / 2) * U - 2.5 * lp, y0 + k * 8.5 * lp, lp, ink)));
  });

  // TV corner: a boss fight on screen, a cat on top, a controller on the floor.
  out.push(`<ellipse cx="${139 * U}" cy="${64 * U}" rx="100" ry="5" fill="#000" opacity=".3"/>`, b(121, 53, 36, 9, C.wood), b(121, 53, 36, 1, C.woodL), b(123, 55.5, 15, 5, C.woodD), b(140, 55.5, 15, 5, C.woodD), b(123, 62, 2, 2, C.woodD), b(153, 62, 2, 2, C.woodD));
  out.push(b(124, 57.8, 9, 2.4, '#DDE3EA'), b(124, 57.8, 9, 0.6, '#FFFFFF'), b(130.5, 58.8, 1.4, 0.6, C.coral));
  out.push(b(123, 34, 32, 19, C.ink), b(123.8, 34.8, 30.4, 17.4, '#4E5264'), b(123.8, 34.8, 30.4, 0.8, '#6B7186'), b(125.4, 36.4, 22, 14.2, C.ink), b(126, 37, 20.8, 13, '#1D2A48'));
  out.push(circle(151 * U, 39 * U, 6, C.light), b(150.8, 37.9, 0.5, 1.2, C.ink), circle(151 * U, 43 * U, 6, C.light), b(150.8, 42, 0.5, 1.2, C.ink));
  for (let i = 0; i < 4; i++) out.push(b(149, 46 + i * 1.2, 4, 0.5, C.ink));
  const g = 126 * U, gy = 37 * U, q = 2.5;
  out.push(rect(g, gy + 53, 104, 12, '#3A4A6E'), rect(g, gy + 53, 104, 2.5, '#566890'), rect(g + 12, gy + 6, 80, 5, C.ink), `<g class="hp">${rect(g + 12, gy + 6, 80, 5, C.coral)}</g>`);
  out.push(`<g class="boss">${sprite(['...o..o....o..', '...oo.oo..oo..', '....tttttttt..', '..tttttttttt..', '.tteetttteett.', '.tteetttteettt', '.tttttttttttttt', 'ttttwwwwwwtttt', 'ttttwowowowttt', 'tttttttttttttt', 'tTtttTttttTttT'], { o: '#FFE296', t: '#5FA8A0', T: '#3F7F7A', e: C.ink, w: '#FFF8DE' }, g + 58, gy + 26, q)}</g>`);
  out.push(`<g class="hero">${sprite(['.aa...', '.cccc.', 'cceeec', '.cccc.', '.jjjj.', 'jjjjjj', '.l..l.'], { a: '#C8787C', c: '#BEC7D4', e: C.ink, j: '#7A90C4', l: '#8A94A6' }, g + 16, gy + 35, q)}${rect(g + 32, gy + 44, 12, 2.5, '#FFF8DE')}</g>`);
  out.push(`<g class="tail">${b(134.2, 33, 1.2, 4.6, '#C47A3A')}${b(135, 37, 1.6, 1.2, '#E8A05A')}</g>`);
  out.push(`<g class="cat">${sprite(['.o...o.....', 'oOo.oOo....', 'oOOOOOoooo.', 'oeOOOeOOOOo', 'oOOnOOsOOOo', 'oOOOOOOsOsO', '.ooooooooo.'], { o: C.ink, O: '#E8A05A', s: '#C47A3A', e: '#2B7A4B', n: '#FFD5D2' }, 126 * U, 27.6 * U, U)}</g>`);
  out.push(`<g class="bubble">${b(139, 26.6, 17, 5.2, C.cream)}${b(138.2, 29, 0.8, 1, C.cream)}${pixelCenter('ENCORE!', 147.5 * U, 27.9 * U, 1.7, C.ink)}</g>`);
  out.push(b(131, 67, 7, 2.4, C.light), b(130.4, 68.4, 2, 2, C.light), b(136.6, 68.4, 2, 2, C.light), b(132, 67.8, 1.4, 0.5, C.ink), b(135.6, 67.7, 0.8, 0.8, C.coral), `<path d="M672 335q-6 -14 -30 -18" fill="none" stroke="${C.ink}" stroke-width="2"/>`);

  // Rug, then me on centre stage.
  out.push(b(40, 65, 80, 11, C.coral), b(41, 66, 78, 9, 'none', ` stroke="${C.cream}" stroke-width="2.5"`));
  for (let x = 46; x < 116; x += 8) out.push(bitmap(['..#..', '.###.', '#####', '.###.', '..#..'], x * U, 68 * U, U, C.coralD));
  for (let y = 65.5; y < 76; y += 2) out.push(b(38.4, y, 1.6, 1, C.cream), b(120, y, 1.6, 1, C.cream));
  out.push(`<ellipse cx="${80 * U}" cy="${74 * U}" rx="62" ry="7" fill="#000" opacity=".35"/>`, slapping(352, 191, 3));
  [[61, 47, C.sun, 0], [67, 50, C.coral, -1.4], [100, 48, C.sun, -2.2], [105, 45, C.cream, -3.3]].forEach(([x, y, fill, d]) => out.push(`<g class="note" style="animation-delay:${d}s">${bitmap(NOTE, x * U, y * U, U * 0.8, fill)}</g>`));
  out.push(rect(0, 0, W, H, 'url(#dim)'));

  const label = `Pixel-art room at night. Pixel Yasen, with wavy golden-brown hair, dark glasses and a striped rugby shirt, slaps a blue-cyan StingRay bass in front of an amp under a neon sign saying ${CONFIG.name}. The window shows ${CONFIG.city}: ${line2.toLowerCase()}, ${temp}. A screen scrolls my latest commits, a pot steams on the stove, and a cat sits on a TV showing a boss fight`;
  return svg(W, H, label,
    `<defs><clipPath id="room"><path d="${stepped(0, 0, W, H, 10)}"/></clipPath><filter id="neon" x="-15%" y="-60%" width="130%" height="220%"><feGaussianBlur stdDeviation="7"/></filter>` +
      `<radialGradient id="lamp"><stop offset="0" stop-color="#FFD97A" stop-opacity=".42"/><stop offset="1" stop-color="#FFD97A" stop-opacity="0"/></radialGradient>` +
      `<radialGradient id="dim" cx=".5" cy=".5" r=".78"><stop offset=".55" stop-color="#0B0D16" stop-opacity="0"/><stop offset="1" stop-color="#0B0D16" stop-opacity=".5"/></radialGradient></defs>` +
      `<g clip-path="url(#room)" shape-rendering="crispEdges">${out.join('')}</g>`,
    GROOVE_STYLE +
      `.scroll{animation:scroll ${n(rows.length * 1.6)}s linear infinite}@keyframes scroll{to{transform:translateY(-${n(blockH)}px)}}` +
      `.cursor{animation:cursor 1.1s steps(1,end) infinite}@keyframes cursor{50%{opacity:0}}.glow{animation:glow 3.4s ease-in-out infinite}@keyframes glow{50%{opacity:.6}}` +
      `.twinkle{animation:twinkle 3s ease-in-out infinite}@keyframes twinkle{50%{opacity:.3}}.steam{opacity:0;animation:steam 3s linear infinite}@keyframes steam{0%{opacity:0;transform:translateY(0)}25%{opacity:.8}100%{opacity:0;transform:translate(4px,-14px)}}` +
      `.drift{animation:drift 18s ease-in-out infinite alternate}@keyframes drift{to{transform:translateX(14px)}}.rain{animation:fall .9s linear infinite}.snow{animation:fall 7s linear infinite}@keyframes fall{to{transform:translateY(95px)}}` +
      `.flash{opacity:0;animation:flash 7s linear infinite}@keyframes flash{0%,86%,90%,93%,100%{opacity:0}88%,91%{opacity:.6}}` +
      `.boss{transform-box:fill-box;transform-origin:50% 100%;animation:boss 1.2s steps(2,jump-none) infinite alternate}@keyframes boss{to{transform:scale(1.05,.9)}}.hero{animation:hero 2.4s steps(1,end) infinite}@keyframes hero{40%{transform:translate(6px,-12px)}55%{transform:translate(14px,0)}70%{transform:translate(0,0)}}` +
      `.hp{transform-box:fill-box;transform-origin:0 50%;animation:hp 9.6s steps(4,end) infinite}@keyframes hp{to{transform:scaleX(.12)}}` +
      `.cat{transform-box:fill-box;transform-origin:50% 100%;animation:cat 3.6s ease-in-out infinite}@keyframes cat{50%{transform:scaleY(1.05)}}.tail{transform-box:fill-box;transform-origin:50% 0;animation:tail 2.6s ease-in-out infinite}@keyframes tail{50%{transform:rotate(14deg)}}` +
      `.bubble{opacity:0;animation:bubble 9s steps(1,end) infinite}@keyframes bubble{0%{opacity:0}45%{opacity:1}85%{opacity:0}}` + REDUCED);
}

/** A rectangle whose corners step in like pixel art. */
function stepped(x, y, w, h, s) {
  return `M${x + 2 * s} ${y}H${x + w - 2 * s}V${y + s}H${x + w - s}V${y + 2 * s}H${x + w}V${y + h - 2 * s}H${x + w - s}V${y + h - s}H${x + w - 2 * s}V${y + h}H${x + 2 * s}V${y + h - s}H${x + s}V${y + h - 2 * s}H${x}V${y + 2 * s}H${x + s}V${y + s}H${x + 2 * s}Z`;
}
/** A dark picture that looks the same in light and dark mode. */
const scene = (W, H, label, defs, body, style = '') =>
  svg(W, H, label, `<defs><clipPath id="clip"><path d="${stepped(0, 0, W, H, 6)}"/></clipPath>${defs}</defs><g clip-path="url(#clip)" shape-rendering="crispEdges">${rect(0, 0, W, H, C.night)}${body}</g>`, style + REDUCED);

/* ---- headings and the typing line -------------------------------------- */

export const TITLES = [
  ['about', 'ABOUT ME', 'PLAYER ONE'], ['bass', 'THE SETLIST', 'LIVE FROM MY SPOTIFY'], ['games', 'SAVE FILES', 'FAVOURITE GAMES'], ['screen', 'MOVIE NIGHT', 'FILMS, TV AND ANIME'],
  ['kitchen', 'THE KITCHEN', 'COOKING'], ['stats', 'HIGH SCORES', 'GITHUB PROGRESS'], ['repos', 'SIDE QUESTS', 'PROJECTS'], ['jam', 'JAM WITH ME', 'YOUR TURN'],
];

/** A heading sitting on the four strings of a bass. */
export function titleSvg([, title, subtitle], t) {
  const W = 680, H = 66, px = 4, half = pixelWidth(title, px) / 2 + 26;
  let s = '';
  [16, 26, 36, 46].forEach((y, i) => (s += rect(0, y, W / 2 - half, 1 + i * 0.7, t.line) + rect(W / 2 + half, y, W / 2 - half, 1 + i * 0.7, t.line)));
  for (const x of [W / 2 - half - 4, W / 2 + half]) s += rect(x, 10, 4, 44, t.accent);
  for (const x of [70, W - 70]) s += circle(x, 32, 6, t.accent2);
  return svg(W, H, `${title.charAt(0)}${title.slice(1).toLowerCase()}: ${subtitle.toLowerCase()}`, `<g shape-rendering="crispEdges">${s}${pixelCenter(title, W / 2, 10, px, t.title)}${pixelCenter(subtitle, W / 2, 46, 1.8, t.muted)}</g>`);
}

export function linesSvg(lines, t) {
  const W = 840, H = 34, px = 2.6, slot = 4, total = lines.length * slot;
  const body = lines.map((line, l) => {
    const x0 = (W - pixelWidth(line, px)) / 2;
    return [...line.toUpperCase()].map((ch, i) => (ch === ' ' ? '' : `<g class="k${l ? '' : ' first'}" style="animation-delay:${n(l * slot + i * 0.045)}s">${bitmap(FONT[ch] ?? FONT['?'], x0 + i * 6 * px, 8, px, t.accent)}</g>`)).join('');
  }).join('');
  return svg(W, H, lines.join(' '), `<g shape-rendering="crispEdges">${body}</g>`,
    `.k{opacity:0;animation:k ${total}s steps(1,end) infinite}@keyframes k{0%{opacity:1}${n(((slot - 1.6) / total) * 100)}%{opacity:0}}@media (prefers-reduced-motion:reduce){.k{animation:none}.first{opacity:1}}`);
}

/** Me on a sunny street in Sofia, for the About section. */
export function portraitSvg() {
  const W = 220, H = 296;
  let s = rect(0, 0, W, H, '#6FAEE0') + rect(0, 120, W, 90, '#9CCBEC');
  const block = (x, y, w, h, wall, glass, step) => {
    s += rect(x, y, w, h, wall);
    for (let wy = y + 8; wy < 200; wy += step) s += rect(x + 6, wy, w - 12, step / 2, glass);
  };
  block(0, 128, 34, 90, '#4B6A86', '#7FA8BC', 12);
  block(30, 100, 26, 118, '#2F4259', '#5B7C98', 10);
  block(166, 112, 54, 106, '#E8C98A', '#7C6A52', 14);
  block(196, 60, 24, 158, '#33485F', '#6F93AE', 12);
  for (const [x, y, r] of [[194, 190, 15], [204, 177, 12], [186, 202, 10]]) s += rect(x - r, y - r / 2, r * 2, r * 1.6, '#3F7A4A') + rect(x - r / 2, y - r, r, r, '#4E9159');
  s += rect(0, 208, W, 10, '#5B6478') + rect(0, 218, W, 78, '#B9BEC6');
  for (let y = 218, i = 0; y < H; y += 16, i++) s += rect(0, y, W, 2, '#A3A9B4') + [0, 1, 2, 3, 4].map((k) => rect(k * 56 - (i % 2) * 28, y, 2, 16, '#A3A9B4')).join('');
  s += `<ellipse cx="114" cy="248" rx="70" ry="7" fill="#000" opacity=".28"/>` + standing(46, 10, 4) + rect(30, 260, 160, 28, C.night) + pixelCenter('PLAYER ONE', 110, 266, 2.4, C.sun);
  return scene(W, H, 'Pixel-art Yasen on a sunny street in Sofia: wavy golden-brown hair, dark glasses, pink and navy striped shirt, denim bag and very baggy jeans', '', s, ME_STYLE);
}

/* ---- bass and music: what Spotify says --------------------------------- */

/** Latin letters with accents become plain ones, because the pixel font has only those. */
const plain = (str) => String(str).replace(/[\u00C0-\u024F]/g, (ch) => ch.normalize('NFD')[0]).replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"').replace(/[\u2013\u2014]/g, '-').replace(/\u2026/g, '...').toUpperCase();
/** Pixel text on one line, shrunk to fit. Titles the pixel font cannot spell (Cyrillic, Japanese ...) use a normal font. */
function songText(str, x, y, px, maxW, fill, align = 'left') {
  const out = plain(str), fit = Math.min(px, maxW / pixelWidth(out, 1)), left = align === 'center' ? x - pixelWidth(out, fit) / 2 : x;
  if ([...out].every((ch) => FONT[ch])) return pixelText(out, left, y + (px - fit) * 3.5, fit, fill);
  const size = Math.min(px * 8, maxW / (str.length * 0.62));
  return `<text x="${n(x)}" y="${n(y + px * 6.6)}" font-family="${MONO}" font-size="${n(size)}" font-weight="700" fill="${fill}"${align === 'center' ? ' text-anchor="middle"' : ''}>${esc(str)}</text>`;
}
const minutes = (ms) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;

/** status: playing | last | house (Spotify not connected, so my all-time favourites). */
export function setlistSvg({ status = 'house', title, artist, progress = 0, duration = 0, artists = [], topArtists = status !== 'house' }) {
  const W = 840, H = 400, live = status === 'playing', cx = 146, cy = 124;
  let s = '';
  for (let i = 0; i < 24; i += 2) {
    const a = (i / 24) * 2 * Math.PI, z = ((i + 1) / 24) * 2 * Math.PI, R = 900;
    s += `<polygon points="${cx},${cy} ${n(cx + R * Math.cos(a))},${n(cy + R * Math.sin(a))} ${n(cx + R * Math.cos(z))},${n(cy + R * Math.sin(z))}" fill="#222839"/>`;
  }
  // record player
  s += rect(30, 22, 232, 204, C.ink) + rect(34, 26, 224, 196, C.wood) + rect(34, 26, 224, 5, C.woodL) + rect(34, 214, 224, 8, C.woodD) + circle(cx - 6, cy, 88, C.woodD);
  s += `<g${live ? ' class="spin"' : ''}>${circle(cx - 6, cy, 82, C.ink)}${[72, 62, 52, 42].map((r) => circle(cx - 6, cy, r, 'none', ' stroke="#2F3446" stroke-width="2"')).join('')}${circle(cx - 6, cy, 30, C.coral)}${circle(cx - 6, cy, 22, C.coralL)}${rect(cx - 26, cy - 3, 14, 6, C.cream)}${rect(cx, cy - 3, 14, 6, C.cream)}` +
    `<path d="M${cx - 6} ${cy}L${cx + 34} ${cy - 62}A74 74 0 0 1 ${cx + 52} ${cy - 45}Z" fill="#fff" opacity=".1"/></g>` + circle(cx - 6, cy, 4, C.ink);
  s += circle(240, 46, 11, C.steel) + circle(240, 46, 5, C.light) + `<path d="M240 46L${live ? '236 132L206 160' : '244 132L240 172'}" fill="none" stroke="${C.light}" stroke-width="5"/>` + (live ? rect(196, 154, 16, 12, C.cream) : rect(232, 168, 16, 12, C.cream));
  // what is on it
  const x = 294, w = 516, label = { playing: 'NOW PLAYING', last: 'LAST PLAYED', house: 'ALWAYS ON THE BILL' }[status];
  s += rect(x, 24, pixelWidth(label, 2.4) + (live ? 44 : 24), 30, live ? C.coral : '#3E4E70') + (live ? `<g class="cursor">${circle(x + 18, 39, 5, C.cream)}</g>` : '') + pixelText(label, x + (live ? 32 : 12), 31, 2.4, live ? C.ink : C.cream);
  if (status !== 'house') s += pixelText('SPOTIFY', x + w - pixelWidth('SPOTIFY', 2), 32, 2, C.light);
  // the title as big as it fits, on one line or two
  const big = plain(title), size = [9, 8, 7, 6, 5, 4.4, 3.8, 3.2].find((px) => { const l = wrap(big, Math.floor(w / (6 * px)), 9); return l.length <= (px > 6 ? 1 : 2) && l.every((r) => pixelWidth(r, px) <= w); }) ?? 3.2;
  const lines = [...big].every((ch) => FONT[ch]) ? wrap(big, Math.floor(w / (6 * size)), 2) : [title], blockH = lines.length * size * 9 - size * 2;
  lines.forEach((l, i) => (s += songText(l, x + size * 0.6, 108 - blockH / 2 + size * 0.6 + i * size * 9, size, w, C.ink) + songText(l, x, 108 - blockH / 2 + i * size * 9, size, w, C.cream)));
  s += songText([...artist].length > 36 ? `${[...artist].slice(0, 34).join('').trimEnd()}...` : artist, x, 160, 3.2, w, C.sun);
  if (live) {
    // the bar keeps moving after the picture has loaded
    s += rect(x, 200, w - 74, 8, '#3E4E70') + `<g class="bar">${rect(x, 200, w - 74, 8, C.coral)}</g>` + pixelText(minutes(duration), x + w - pixelWidth(minutes(duration), 2), 197, 2, C.light);
  } else for (let i = 0; i < 43; i++) s += rect(x + i * 12, 204 - (i % 3) * 2, 6, 4 + (i % 3) * 4, '#3E4E70');
  // the four artists played most
  s += rect(24, 244, 792, 3, '#3E4E70') + pixelCenter(topArtists ? 'MY TOP ARTISTS, LAST 4 WEEKS' : 'ALL-TIME FAVOURITES', W / 2, 256, 2.2, C.light);
  artists.slice(0, 4).forEach((name, i) => {
    const tw = 388, tx = 24 + (i % 2) * (tw + 16), top = 282 + Math.floor(i / 2) * 56, body = i % 3 ? '#3E4E70' : '#566890';
    s += rect(tx, top, tw, 50, C.ink) + rect(tx + 3, top + 3, tw - 6, 44, body) + rect(tx + 56, top + 8, tw - 112, 34, C.cream) + rect(tx + 56, top + 38, tw - 112, 4, [C.coral, C.sun, C.sun, C.coral][i % 4]);
    for (const rx of [tx + 30, tx + tw - 30]) s += circle(rx, top + 25, 17, C.ink) + `<g class="reel" style="transform-origin:${rx}px ${top + 25}px">${circle(rx, top + 25, 11, C.light)}${rect(rx - 2, top + 13, 4, 24, C.ink)}${rect(rx - 12, top + 23, 24, 4, C.ink)}</g>`;
    s += songText(name, tx + tw / 2, top + 13, 3, tw - 132, C.ink, 'center');
  });
  const done = duration ? Math.min(1, progress / duration) : 0;
  return scene(W, H, `${label.toLowerCase()}: ${title} by ${artist}. ${topArtists ? 'Top artists of the last four weeks' : 'Favourites'}: ${artists.slice(0, 4).join('; ')}`, '', s,
    `.reel{animation:turn 4s linear infinite}@keyframes turn{to{transform:rotate(360deg)}}.spin{transform-origin:${cx - 6}px ${cy}px;animation:turn 3s linear infinite}.cursor{animation:cursor 1.1s steps(1,end) infinite}@keyframes cursor{50%{opacity:.25}}` +
      `.bar{transform-origin:${x}px 0;transform:scaleX(${n(done)});animation:bar ${n(Math.max(1, (duration - progress) / 1000))}s linear forwards}@keyframes bar{to{transform:scaleX(1)}}`);
}

/* ---- games as save files ----------------------------------------------- */

// 16 x 16 items. Original drawings, one idea per game, no logos or characters.
const ITEMS = {
  tree: [{ Y: '#F6DE7A', y: '#C9A227', n: '#8A5A2E', G: '#6FAE6B', g: '#3F7A4A' },
    ['......YYYY......', '....YYyYYyYY....', '...YyYYyYYyYY...', '..YYyYYYYYYyYY..', '..YyYYyYYyYYyY..', '.YYYYyYYYYyYYYY.', '.yYyYYnYYnYYyYy.', '..yyYYnnnnYYyy..', '....yynnnnyy....', '.......nn.......', '.......nn.......', '.......nn.......', '......nnnn......', '.....nn.nnn.....', '..gGGgGGgGGgGg..', '.gggggggggggggg.']],
  blade: [{ L: '#B7C2CE', W: '#F4F7FA', S: '#6F7B88', y: '#E6C14A', n: '#5A3A22', r: '#E8777C' },
    ['..............LW', '.............LWS', '............LWS.', '...........LWS..', '..........LWS...', '.........LWS....', '........LWS.....', '.......LWS......', '......LWS.......', '..yy.LWS........', '...yyWS.........', '....yy..........', '...rnyy.........', '..rnr..yy.......', '.rnr............', '.nr.............']],
  coal: [{ f: '#E8622C', F: '#F6A84B', Y: '#FFE08A', W: '#FFFFFF', S: '#7C8698', s: '#A3ACBF', t: '#4E5264' },
    ['.......f........', '.......ff.......', '......fFf.......', '.....fFFff......', '.....fFFFf.f....', '....fFYYFfff....', '....fFYYYFFf....', '....fFYWYYFf....', '.....fYWWYf.....', '...sssfYYfsss...', '..sSSSsssSSSSs..', '.sSStSSSStSSSSs.', '.sStfSStSSfSStS.', '.tSSftSSfStSSSt.', '..tttSSSftSStt..', '....tttttttt....']],
  lantern: [{ o: '#6B7690', S: '#BEC7D4', C: '#6FB1E8', W: '#EAF6FF' },
    ['......oooo......', '.....o....o.....', '.....o....o.....', '....oooooooo....', '...oSSSSSSSSo...', '....oooooooo....', '....oCCWWCCo....', '...oCCWWWWCCo...', '...oCWWWWWWCo...', '...oCWWWWWWCo...', '...oCCWWWWCCo...', '....oCCWWCCo....', '....oooooooo....', '...oSSSSSSSSo...', '..oooooooooooo..', '................']],
  needle: [{ W: '#F4F7FA', L: '#9AA4AF', r: '#E8777C' },
    ['............WWW.', '...........W..W.', '...........W..W.', '...........WWWr.', '..........LWrrr.', '.........LW...rr', '........LW.....r', '..rrr..LW.....rr', '.rr.rrLW....rrr.', '.r...LWrrrrrr...', '.rr.LW..........', '..rLW...........', '..LWrrr.........', '.LW...rrr.......', '.L......rr......', 'L...............']],
  potion: [{ n: '#8A5A44', L: '#BEC7D4', e: '#3F8F8A', E: '#8FE0D2', W: '#FFFFFF' },
    ['......nnnn......', '......nnnn......', '.....LLLLLL.....', '......L..L......', '......L..L......', '.....LL..LL.....', '....L......L....', '...L..E.....L...', '..L.......E..L..', '..LeeEeeeEeeeL..', '..LeeeeeeeeeeL..', '..LeEeeeWeeEeL..', '..LeeeeeeeeeeL..', '...LeeEeeeeeL...', '....LLLLLLLL....', '................']],
  planet: [{ t: '#7E3F22', T: '#C46A3A', c: '#FFD97A', R: '#FFE296' },
    ['................', '.....tttttt.....', '...ttTTTTTTtt...', '..tTTTTcTTTTTt..', '.tTTTTTccTTTTTt.', '.tTTTTTTcTTTTTt.', 'RRtTTTTccTTTTtRR', 'RRRRTTTcTTTTRRRR', '.RRRRRRRRRRRRRR.', '.tTRRRRRRRRRRTt.', '.tTTTTccTTTTTTt.', '..tTTTTcTTTTTt..', '...ttTTcTTTtt...', '.....tttttt.....', '................', '................']],
  moons: [{ M: '#FFE9A8', m: '#FF9C5A', D: '#C98A4B', d: '#E8B878', u: '#8A5A2E' },
    ['................', '...MMM..........', '..MMMMM.....mm..', '..MMMMM....mmmm.', '..MMMMM....mmmm.', '...MMM......mm..', '................', '................', '................', '....dddd........', '..ddDDDDdd...ddd', 'ddDDDDDDDDdddDDD', 'DDDDDDDDDDDDDDDD', 'DDuDDDDuDDDDuDDD', 'uuDDuuuDDuuuDDuu', 'uuuuuuuuuuuuuuuu']],
};
const HEART = ['.#.#.', '#####', '#####', '.###.', '..#..'];

export function gameSvg({ name, item }, i, t) {
  const W = 200, H = 216, [colors, rows] = ITEMS[item] ?? ITEMS.coal, upper = name.toUpperCase();
  const lines = upper.includes(': ') ? upper.split(/(?<=:) /) : wrap(upper, 14, 2), px = Math.min(2, 172 / Math.max(...lines.map((l) => pixelWidth(l, 1))));
  let s = pixelText(`SLOT ${i + 1}`, 18, 18, 1.8, t.muted);
  for (let k = 0; k < 3; k++) s += bitmap(HEART, W - 58 + k * 15, 18, 2.4, t.accent);
  s += rect(18, 42, 164, 112, C.night) + rect(18, 142, 164, 12, '#3E4E70') + rect(18, 142, 164, 3, '#566890') + `<g class="bob">${sprite(rows, colors, 60, 52, 5)}</g>`;
  s += lines.map((l, k) => pixelCenter(l, W / 2, (lines.length === 1 ? 176 : 167) + k * 19, px, t.text)).join('');
  return svg(W, H, `Save slot ${i + 1}: ${name}`, frame(W, H, t) + `<g shape-rendering="crispEdges">${s}</g>`,
    `.bob{animation:bob ${3 + (i % 3) * 0.5}s steps(2,jump-none) infinite alternate}@keyframes bob{to{transform:translateY(5px)}}` + REDUCED);
}

/* ---- films, TV and anime: a night at the cinema ------------------------ */

// Three short reels take turns on the screen. All drawn from scratch, without official artwork or logos.
const REEL = { x: 170, y: 34, w: 500, h: 224 };
function reelSpace() {
  const { x, y, w, h } = REEL, r = seeded('space');
  let s = rect(x, y, w, h, '#0B0E1C');
  for (let i = 0; i < 70; i++) s += rect(x + Math.floor(r() * 124) * 4, y + Math.floor(r() * 46) * 4, r() > 0.8 ? 4 : 2, 2, r() > 0.7 ? C.sun : '#DDE3EA');
  // a ringed planet and two suns
  s += circle(x + 92, y + 72, 40, '#C46A3A') + circle(x + 82, y + 62, 28, '#E08A50') + rect(x + 34, y + 68, 116, 5, '#FFE296') + rect(x + 52, y + 58, 80, 4, '#A8502C') + circle(x + 420, y + 44, 15, '#FFE9A8') + circle(x + 450, y + 60, 9, '#FF9C5A');
  // two light blades meeting, with a spark
  const blade = (a, b, color, glow) => `<path d="M${a}L${b}" stroke="${glow}" stroke-width="16" opacity=".35"/><path d="M${a}L${b}" stroke="${color}" stroke-width="8"/><path d="M${a}L${b}" stroke="#fff" stroke-width="3"/>`;
  const cx = x + 268;
  s += `<g class="clashL">${blade(`${cx - 92} ${y + 164}`, `${cx + 50} ${y + 30}`, '#4FB4FF', '#4FB4FF')}<path d="M${cx - 112} ${y + 186}L${cx - 92} ${y + 164}" stroke="#AEB8C6" stroke-width="10"/></g>`;
  s += `<g class="clashR">${blade(`${cx + 92} ${y + 164}`, `${cx - 50} ${y + 30}`, '#FF5A5A', '#FF5A5A')}<path d="M${cx + 112} ${y + 186}L${cx + 92} ${y + 164}" stroke="#5B6478" stroke-width="10"/></g>`;
  s += `<g class="spark">${bitmap(['...#...', '.#.#.#.', '..###..', '#######', '..###..', '.#.#.#.', '...#...'], cx - 21, y + 56, 6, '#FFF8DE')}</g>`;
  // a small ship crossing the sky
  s += `<g class="ship">${sprite(['..WW......', 'rWLLWW....', '.WLLLLWWe.', 'fFLLLLLLLW', '.WLLLLWWe.', 'rWLLWW....', '..WW......'], { W: C.cream, L: C.light, e: '#4FB4FF', r: C.coral, f: '#F09A4A', F: C.sun }, x + 20, y + 128, 4)}</g>`;
  return s;
}
function reelHeroes() {
  const { x, y, w, h } = REEL, r = seeded('city');
  let s = rect(x, y, w, h, '#3A1D3F') + rect(x, y + 60, w, 60, '#5B2A4C') + rect(x, y + 120, w, h - 120, '#8A3B4E');
  for (let bx = x; bx < x + w; ) {
    const bw = 24 + Math.floor(r() * 4) * 8, bh = 40 + Math.floor(r() * 9) * 8;
    s += rect(bx, y + 190 - bh, bw, bh, '#1D1426');
    for (let wy = y + 198 - bh; wy < y + 184; wy += 12) for (let wx = bx + 5; wx < bx + bw - 6; wx += 10) if (r() > 0.6) s += rect(wx, wy, 4, 5, C.sun);
    bx += bw + 3;
  }
  // six stones circling, bright against the dusk
  ['#4FA8FF', '#A56BFF', '#FF5A5A', '#FF9C3A', '#4FD67A', '#FFE14A'].forEach((c, i) => {
    const gx = x + 116 + i * 54, gy = y + 66 - Math.round(Math.sin(((i + 0.5) / 6) * Math.PI) * 34);
    s += `<g class="gem" style="animation-delay:-${n(i * 0.4)}s">${circle(gx, gy, 21, c, ' opacity=".28"')}${bitmap(['..##..', '.####.', '######', '######', '.####.', '..##..'], gx - 12, gy - 12, 4, c)}${rect(gx - 5, gy - 8, 5, 5, '#fff')}</g>`;
  });
  // the Vision trilogy: an old TV, a witch's hat and a synthetic eye
  s += sprite(['..o.....o...', '...o...o....', '....o.o.....', 'oooooooooooo', 'oTTTTTTTTTTo', 'oTsssssssTko', 'oTsswwwssTTo', 'oTswwwwwsTko', 'oTsswwwssTTo', 'oTsssssssTTo', 'oooooooooooo', '.oo......oo.'], { o: C.ink, T: '#C46A5A', s: '#9FC7D8', w: '#F6FAFC', k: C.sun }, x + 60, y + 116, 6);
  s += sprite(['.......PP...', '......PPo...', '.....PPP....', '....PPPP....', '....PPPPP...', '...PPPPPP...', '...GGgGGGG..', '..PPPPPPPP..', 'PPPPPPPPPPPP', '.oPPPPPPPPo.'], { P: '#6B3FA0', o: '#3A1D5F', G: '#4FD67A', g: C.sun }, x + 214, y + 126, 6);
  s += circle(x + 402, y + 154, 37, C.ink) + circle(x + 402, y + 154, 32, '#B8434D') + circle(x + 402, y + 154, 21, '#F2D24A') + circle(x + 402, y + 154, 12, '#FFF6C8') + rect(x + 366, y + 151, 14, 6, '#4FD67A') + rect(x + 424, y + 151, 14, 6, '#4FD67A');
  return s;
}
function reelAnime() {
  const { x, y, h } = REEL;
  // left: a notebook, a pen and an apple under a desk lamp
  let s = rect(x, y, 246, h, '#1A1626') + `<polygon points="${x + 150},${y} ${x + 210},${y} ${x + 246},${y + 158} ${x + 20},${y + 158}" fill="#FFE296" opacity=".13"/>` + rect(x, y + 158, 246, h - 158, '#5E3C30') + rect(x, y + 158, 246, 5, '#8A5A44');
  s += sprite(['.kkkkkkkkkkkkk.', 'kKkkkkkkkkkkkkk', 'kKkWWWWWWWWWkkk', 'kKkkkkkkkkkkkkk', 'kKkkWWWWWWkkkkk', 'kKkkkkkkkkkkkkk', 'kKkkkkkkkkkkkkk', 'kKkkkkkkkkkkkkk', 'kKkkkkkkkkkkkkk', 'kKkkkkkkkkkkkkk', '.PPPPPPPPPPPPPP', '.kkkkkkkkkkkkkk'], { k: '#0C0C12', K: '#2F3040', W: '#BEC7D4', P: '#F3E6CC' }, x + 26, y + 92, 6);
  s += `<g class="drop">${sprite(['.....nG...', '....nGG...', '.rrrnrrrr.', 'rRRrrrrrrr', 'rRrrrrrrrd', 'rRrrrrrrrd', 'rrrrrrrrrd', '.rrrrrrrd.', '..rrrrrd..', '...rr.dd..'], { r: '#E0303A', R: '#FF8A86', d: '#A01C2C', n: '#5E3C30', G: '#4E9159' }, x + 146, y + 98, 6)}</g>`;
  s += `<g class="pen"><path d="M${x + 60} ${y + 150}L${x + 108} ${y + 84}" stroke="#DDE3EA" stroke-width="7"/><path d="M${x + 60} ${y + 150}L${x + 66} ${y + 142}" stroke="${C.sun}" stroke-width="7"/></g>`;
  // right: a small ship under full sail
  const sx = x + 254;
  s += rect(sx, y, 246, h, '#7FC4EA') + rect(sx, y + 80, 246, 60, '#B9E2F4') + circle(sx + 206, y + 38, 18, '#FFF1B8') + rect(sx + 18, y + 30, 48, 10, '#fff') + rect(sx + 30, y + 22, 26, 10, '#fff') + rect(sx + 150, y + 74, 42, 8, '#fff');
  s += `<g class="sail">${sprite(['.........m.........', '.........mrrr......', '.........mrrrr.....', '.....wwwwwwwww.....', '....wwwwwwwwwww....', '....WwwwrrrwwwW....', '....WwwrrrrrwwW....', '....WwwwrrrwwwW....', '.....WwwwwwwwW.....', '.........m.......yy', 'yy.......m......bbb', 'bbbbbbbbbbbbbbbbbb.', '.bBBBBoBBoBBoBBBb..', '..bbbbbbbbbbbbbb...', '...bBBBBBBBBBBb....'], { m: '#5E3C30', w: '#FFFDF4', W: '#D9D2BE', r: '#E0303A', b: '#8A5A44', B: '#B07A5C', o: '#3A241C', y: C.sun }, sx + 40, y + 64, 9)}</g>`;
  s += rect(sx, y + 178, 246, h - 178, '#2F7FB8') + `<g class="waves">${Array.from({ length: 11 }, (_, i) => rect(sx - 20 + i * 28, y + 176, 16, 5, '#EAF7FD') + rect(sx - 6 + i * 28, y + 188, 14, 4, '#7FC4EA')).join('')}</g>`;
  return s + rect(x + 246, y, 8, h, C.ink);
}

export function cinemaSvg() {
  const W = 840, H = 430, { x, y, w, h } = REEL;
  let s = rect(0, 0, W, H, '#141722') + rect(0, 300, W, 130, '#10131C');
  // curtains
  for (const side of [0, 1]) for (let i = 0; i < 6; i++) { const cx = side ? W - 22 - i * 22 : i * 22; s += rect(cx, 0, 22, 312, ['#A8474F', '#C85A62', '#8A3840'][i % 3]) + rect(cx + 4, 0, 4, 312, i % 3 === 1 ? C.coral : '#B8505A'); }
  s += rect(0, 0, W, 18, '#8A3840') + Array.from({ length: 21 }, (_, i) => circle(20 + i * 40, 18, 20, i % 2 ? '#C85A62' : '#A8474F')).join('') + rect(0, 14, W, 4, C.sun) + rect(0, 306, W, 6, C.sun);
  // screen and its three reels
  s += rect(x - 12, y - 6, w + 24, h + 18, C.ink) + rect(x - 6, y, w + 12, h + 6, C.cream);
  const caption = (text, sub) => rect(x, y + h - 42, w, 42, C.ink) + pixelText(text, x + 14, y + h - 31, 3, C.sun) + pixelText(sub, x + w - 14 - pixelWidth(sub, 2), y + h - 28, 2, C.cream);
  const reels = [reelSpace() + caption('STAR WARS', 'ALL BUT VII, VIII AND IX'), reelHeroes() + caption('MARVEL', 'INFINITY WAR, DOOMSDAY'), reelAnime() + caption('ANIME', 'DEATH NOTE, ONE PIECE')];
  s += `<clipPath id="reel"><rect x="${x}" y="${y}" width="${w}" height="${h}"/></clipPath><g clip-path="url(#reel)">${reels.map((r, i) => `<g class="reel${i ? ' later' : ''}" style="animation-delay:-${(3 - i) * 6 % 18}s">${r}</g>`).join('')}</g>`;
  s += `<polygon class="beam" points="${x},${y + h} ${x + w},${y + h} ${W / 2 + 60},${H} ${W / 2 - 60},${H}" fill="${C.cream}" opacity=".07"/>`;
  // the row behind the screen light: seats, the cat, me and the popcorn
  const seat = (sx) => rect(sx, 372, 132, 70, C.ink) + rect(sx + 5, 377, 122, 60, '#A8474F') + rect(sx + 5, 377, 122, 7, C.coral) + rect(sx + 12, 392, 108, 40, '#8A3840');
  s += `<g class="cat">${sprite(['.o.......o.', 'oOo.....oOo', 'oOOoooooOOo', 'oOOOsOsOOOo', 'oOOOsOsOOOo', 'oOOOOOOOOOo', 'oOOOOOOOOOo', '.oOOOOOOOo.', 'oOOOOOOOOOo', 'oOOOsssOOOo'], { o: C.ink, O: '#E8A05A', s: '#C47A3A' }, 236, 322, 6)}</g>`;
  s += `<g class="nodslow">${fromBehind(356, 276, 4)}</g>`;
  s += [62, 204, 354, 504, 646].map(seat).join('');
  s += sprite(['..w.ww.w...', '.wwYwwwYww.', 'wwwwwYwwwww', 'rrwwrrwwrrw', 'rrwwrrwwrrw', '.rwwrrwwrr.', '.rwwrrwwrr.', '.rwwrrwwrr.', '..wwrrwwr..'], { w: '#FFF8DE', Y: '#FFE296', r: '#E0303A' }, 520, 330, 6) + `<g class="pop">${rect(560, 322, 7, 7, '#FFF8DE')}</g><g class="pop" style="animation-delay:-1.1s">${rect(542, 318, 6, 6, '#FFE296')}</g>`;
  return scene(W, H, 'Pixel Yasen, seen from behind, watching films with a cat and popcorn. Three reels take turns: Star Wars with crossing light blades, Marvel with six glowing stones over a city, and anime with a black notebook, an apple and a pirate ship', '', s,
    `.reel{animation:reel 18s steps(1,end) infinite}.later{opacity:0}@keyframes reel{0%{opacity:1}33.33%,100%{opacity:0}}` +
      `.clashL{animation:clashL 1.5s ease-in-out infinite alternate}@keyframes clashL{0%{transform:translateX(-26px)}60%,100%{transform:translateX(0)}}.clashR{animation:clashR 1.5s ease-in-out infinite alternate}@keyframes clashR{0%{transform:translateX(26px)}60%,100%{transform:translateX(0)}}` +
      `.spark{animation:spark 1.5s steps(1,end) infinite alternate}@keyframes spark{0%{opacity:0}60%{opacity:1}}.ship{animation:ship 6s linear infinite}@keyframes ship{0%{transform:translateX(-90px)}100%{transform:translateX(500px)}}` +
      `.gem{animation:gem 1.8s ease-in-out infinite alternate}@keyframes gem{to{transform:translateY(-8px)}}.drop{animation:drop 3s ease-in infinite alternate}@keyframes drop{0%,40%{transform:translateY(-8px)}60%,100%{transform:translateY(0)}}` +
      `.pen{animation:pen .7s ease-in-out infinite alternate}@keyframes pen{to{transform:translate(22px,-2px)}}.sail{transform-box:fill-box;transform-origin:50% 100%;animation:sail 2.4s ease-in-out infinite alternate}@keyframes sail{0%{transform:rotate(-3deg)}100%{transform:rotate(3deg) translateY(4px)}}` +
      `.waves{animation:waves 1.6s linear infinite}@keyframes waves{to{transform:translateX(28px)}}.beam{animation:beam .5s steps(2,end) infinite}@keyframes beam{50%{opacity:.1}}` +
      `.cat{transform-box:fill-box;transform-origin:50% 100%;animation:cat 3.6s ease-in-out infinite}@keyframes cat{50%{transform:scaleY(1.04)}}.nodslow{animation:nodslow 5s steps(1,end) infinite}@keyframes nodslow{70%{transform:translateY(3px)}80%{transform:translateY(0)}}` +
      `.pop{opacity:0;animation:pop 2.6s ease-out infinite}@keyframes pop{0%{opacity:1;transform:translateY(10px)}35%{opacity:1;transform:translateY(-14px)}60%,100%{opacity:0;transform:translateY(8px)}}`);
}

/** A cinema ticket: a big heading and the titles, readable at phone size. */
export function ticketSvg({ title, seat, color, dark, lines }) {
  const W = 270, H = 206, stub = 150;
  const edge = `M8 0H${W - 8}V8H${W}V${stub - 8}H${W - 8}V${stub + 8}H${W}V${H - 8}H${W - 8}V${H}H8V${H - 8}H0V${stub + 8}H8V${stub - 8}H0V8H8Z`;
  let s = rect(0, 0, W, H, color) + rect(0, 0, W, 44, dark) + pixelCenter(title, W / 2, 13, 3, C.cream);
  const top = 58 + (4 - lines.length) * 11;
  lines.forEach((l, i) => (s += pixelCenter(l, W / 2, top + i * 23, Math.min(2.2, 236 / pixelWidth(l, 1)), C.ink)));
  for (let x = 14; x < W - 10; x += 14) s += rect(x, stub - 1, 7, 3, dark);
  s += pixelText('ADMIT ONE', 18, 163, 1.8, C.ink) + pixelText(seat, 18, 182, 1.8, dark);
  const r = seeded(title);
  for (let x = 158; x < 250; ) { const bw = 2 + Math.floor(r() * 3) * 2; s += rect(x, 162, bw, 32, C.ink); x += bw + 3; }
  return svg(W, H, `Cinema ticket. ${title}: ${lines.join(', ').toLowerCase()}`, `<defs><clipPath id="t"><path d="${edge}"/></clipPath></defs><g clip-path="url(#t)" shape-rendering="crispEdges">${s}</g>`);
}

/* ---- cooking ----------------------------------------------------------- */

/** The chalkboard with the signature dish. */
function menuBoard(dish) {
  const lines = wrap(dish.toUpperCase(), 18, 2), px = Math.min(3.5, 336 / Math.max(...lines.map((l) => pixelWidth(l, 1))));
  return rect(424, 24, 392, 146, C.woodD) + rect(434, 34, 372, 126, '#2B3652') + pixelCenter("TODAY'S SIGNATURE DISH", 620, 50, 2.5, C.sun) + rect(500, 78, 240, 2, C.coral) +
    lines.map((l, i) => pixelCenter(l, 620, (lines.length === 1 ? 97 : 88) + i * 30, px, C.cream)).join('') + pixelCenter('SECONDS ENCOURAGED', 620, 142, 1.6, C.light);
}

/** What hangs there while no dish is set: a window with Vitosha in it, basil on the sill and a spice shelf. */
function kitchenWall() {
  let s = rect(436, 14, 216, 128, C.woodD) + rect(446, 24, 196, 108, '#7FB8E4') + rect(446, 24, 196, 30, '#6BA6D8') + rect(470, 42, 42, 6, C.cream) + rect(482, 36, 24, 6, C.cream) + rect(588, 40, 36, 6, C.cream);
  for (let x = 446; x < 642; x += 7) {
    const h = Math.round((62 - Math.abs(x - 556) * 0.36) / 6) * 6; // the wide dome of the mountain, in steps
    s += rect(x, 120 - h, 7, h, '#4B6A8C') + (h > 48 ? rect(x, 120 - h, 7, h - 42, C.cream) : '');
  }
  s += rect(446, 114, 196, 18, '#5E8F5C') + rect(446, 114, 196, 4, '#74A86F') + rect(541, 24, 6, 108, C.woodD) + rect(446, 53, 196, 5, C.woodD) + rect(426, 140, 236, 8, C.woodL) + rect(426, 148, 236, 3, C.woodD);
  s += rect(596, 122, 30, 18, C.coral) + rect(593, 118, 36, 6, C.coralD) + rect(598, 100, 26, 18, '#4F8F52') + rect(592, 106, 12, 10, '#5FA562') + rect(616, 104, 14, 10, '#5FA562') + rect(605, 94, 12, 10, '#6FAE6B');
  // two shelves: spices on top, bowls and a mug below
  for (const y of [66, 126]) s += rect(686, y, 130, 7, C.woodL) + rect(686, y + 7, 130, 3, C.woodD) + rect(698, y + 10, 6, 8, C.woodD) + rect(798, y + 10, 6, 8, C.woodD);
  [C.coral, C.sun, '#6FAE6B', '#F09A4A'].forEach((c, i) => (s += rect(694 + i * 30, 36, 22, 30, '#DCE6EC') + rect(694 + i * 30, 46, 22, 20, c) + rect(697 + i * 30, 30, 16, 7, C.woodD) + rect(697 + i * 30, 40, 4, 20, '#FFFFFF', ' opacity=".5"')));
  return s + rect(694, 108, 40, 6, '#566890') + rect(698, 114, 32, 6, '#566890') + rect(704, 120, 20, 6, '#3E4E70') + rect(698, 102, 32, 6, C.cream) + rect(756, 104, 24, 22, C.coral) + rect(756, 104, 24, 5, C.coralL) + rect(780, 109, 8, 4, C.coral) + rect(785, 109, 4, 12, C.coral) + rect(780, 117, 8, 4, C.coral);
}

export function kitchenSvg(dish) {
  const W = 840, H = 270, U = 5;
  let s = rect(0, 0, W, H, '#E9DFC4');
  for (let y = 0; y < 186; y += 31) for (let x = (y / 31) % 2 ? -31 : 0; x < W; x += 62) s += rect(x + 1.5, y + 1.5, 59, 28, (x / 31 + y / 31) % 3 ? '#F4ECD6' : '#EFE4C8');
  // rail with pans
  s += rect(24, 32, 356, 6, C.woodD);
  for (const [x, r] of [[44, 18], [340, 18]]) s += rect(x - 2, 38, 4, 24, '#4E5264') + circle(x, 62 + r, r, '#3E4E70', ` stroke="${C.ink}" stroke-width="3"`);
  s += rect(292, 38, 4, 40, '#4E5264') + rect(284, 74, 20, 12, C.steel);
  // stove, fire and pot
  s += rect(0, 186, W, 8, C.woodL) + rect(0, 194, W, 76, '#3E4E70') + rect(0, 194, W, 3, '#566890');
  for (const x of [24, 316, 420, 522, 624, 726]) s += rect(x, 208, 92, 48, '#354360') + rect(x + 40, 226, 12, 5, C.sun);
  s += rect(132, 204, 172, 56, C.ink) + rect(146, 220, 144, 30, '#7A3A2A') + `<g class="glow">${rect(154, 227, 128, 18, '#F09A4A')}</g>`;
  s += rect(212, 178, 88, 9, C.ink) + flame(222, 150, 2.6) + flame(246, 147, 2.8, -0.2) + flame(270, 150, 2.6, -0.35);
  s += rect(204, 118, 104, 46, C.ink) + rect(209, 123, 94, 36, C.coral) + rect(215, 123, 8, 30, C.coralL) + rect(295, 123, 8, 36, C.coralD) + rect(209, 152, 94, 7, C.coralD) + rect(204, 112, 104, 9, '#F09A4A') + rect(190, 128, 14, 10, C.ink) + rect(308, 128, 14, 10, C.ink);
  s += [[240, 0], [258, -0.8], [276, -1.6], [292, -2.2]].map(([x, d]) => `<g class="steam" style="animation-delay:${d}s">${rect(x, 100, 8, 8, '#FFFFFF')}</g>`).join('');
  // me in an apron, stirring
  s += `<g class="spoon"><polygon points="214,74 221,72 236,114 229,114" fill="${C.woodL}"/></g>` + cooking(74, 26, 4) + rect(0, 186, 204, 8, C.woodL) + rect(0, 194, 204, 76, '#3E4E70') + rect(0, 194, 204, 3, '#566890') + rect(24, 208, 92, 48, '#354360') + rect(64, 226, 12, 5, C.sun) + rect(132, 204, 72, 56, C.ink) + rect(146, 220, 58, 30, '#7A3A2A') + `<g class="glow">${rect(154, 227, 50, 18, '#F09A4A')}</g>`;
  s += rect(100, 186, 120, 8, C.woodL);
  s += dish ? menuBoard(dish) : kitchenWall();
  s += rect(452, 168, 60, 18, '#A87256') + rect(458, 158, 14, 12, C.coral) + rect(478, 160, 28, 8, '#F09A4A') + rect(506, 157, 10, 7, '#6FAE6B') + rect(746, 146, 28, 40, C.cream) + rect(746, 146, 28, 6, C.light) + rect(752, 160, 16, 12, C.coral);
  return scene(W, H, dish ? `Pixel Yasen in an apron, cooking. Today's signature dish: ${dish}` : 'Pixel Yasen in an apron, cooking by a window with a view of Vitosha', FLAME_DEFS, s,
    FLAME_STYLE + ME_STYLE + `.glow{animation:glow 3s ease-in-out infinite}@keyframes glow{50%{opacity:.55}}.steam{opacity:0;animation:steam 3s linear infinite}@keyframes steam{0%{opacity:0;transform:translateY(0)}20%{opacity:.95}100%{opacity:0;transform:translate(6px,-56px)}}` +
      `.spoon{animation:spoon 1.2s ease-in-out infinite alternate}@keyframes spoon{to{transform:translateX(8px)}}`);
}

/* ---- GitHub progress --------------------------------------------------- */

// Half-width panels: two fit side by side on a computer, and on a phone each one gets the full width.
const HALF = 410;

export function statsSvg(items, t) {
  const H = 126, w = 189;
  const tiles = items.map(([value, label, icon, suffix], i) => {
    const x = 10 + i * (w + 12), cx = x + w / 2, num = String(value), big = 6, sfx = suffix ? 14 + pixelWidth(suffix, 2.2) : 0, left = cx - (27 + 12 + pixelWidth(num, big) + sfx) / 2;
    return pixelCenter(label, cx, 26, 2.2, t.muted) + bitmap(ICONS[icon], left, 63, 3, t.accent2) + pixelText(num, left + 39, 56, big, t.accent) + (suffix ? pixelText(suffix, left + 53 + pixelWidth(num, big), 82, 2.2, t.muted) : '') + (i ? rect(x - 8, 24, 3, 78, t.edge) : '');
  }).join('');
  return svg(HALF, H, items.map(([v, l, , s]) => `${l.toLowerCase()}: ${v}${s ? ` ${s.toLowerCase()}` : ''}`).join(', '), frame(HALF, H, t) + `<g shape-rendering="crispEdges">${tiles}</g>`);
}

export function languagesSvg(bytes, t) {
  const H = 240, sum = bytes.reduce((a, [, v]) => a + v, 0) || 1;
  const rows = bytes.slice(0, 6).map(([lang, v]) => [lang, Math.round((v / sum) * 100)]), top = Math.max(1, ...rows.map((r) => r[1]));
  let s = pixelText('MOST USED LANGUAGES', 26, 26, 2, t.muted);
  rows.forEach(([lang, p], i) => {
    const y = 60 + i * 26, cells = Math.max(1, Math.round((p / top) * 14)), label = lang.toUpperCase();
    let color = langColor(lang);
    if (t.dark && luminance(color) < 0.25) color = mix(color, '#ffffff', 0.35);
    if (!t.dark && luminance(color) > 0.65) color = mix(color, '#000000', 0.22);
    s += pixelText(label, 26, y, Math.min(2, 124 / pixelWidth(label, 1)), t.text) + pixelText(`${p}%`, 386 - pixelWidth(`${p}%`, 2), y, 2, t.text);
    for (let c = 0; c < 14; c++) s += rect(160 + c * 12.6, y - 1, 9.6, 16, c < cells ? color : t.edge);
  });
  return svg(HALF, H, `Most used languages: ${rows.map(([l, p]) => `${l} ${p}%`).join(', ')}`, frame(HALF, H, t) + `<g shape-rendering="crispEdges">${s}</g>`);
}

export function weeksSvg(weeks, t, updated) {
  const H = 240, step = Math.min(45, 362 / weeks.length), note = `UPDATED ${updated}`;
  let s = pixelText(`CONTRIBUTIONS, LAST ${weeks.length} WEEKS`, 26, 26, 2, t.muted) + pixelText(note, 384 - pixelWidth(note, 1.4), 218, 1.4, t.muted);
  // one lit cell per 5 contributions, so quiet weeks still show and big ones stand out
  weeks.forEach((w, i) => {
    const x = 26 + i * step, lit = Math.min(12, Math.ceil(w.count / 5));
    for (let c = 0; c < 12; c++) s += rect(x, 178 - c * 11, step - 6, 8, c < lit ? (c > 6 ? t.accent2 : t.accent) : t.edge);
    s += pixelCenter(String(w.count), x + (step - 6) / 2, 192, 1.8, w.count ? t.text : t.muted);
  });
  return svg(HALF, H, `Contributions per week, oldest first: ${weeks.map((w) => w.count).join(', ')}`, frame(HALF, H, t) + `<g shape-rendering="crispEdges">${s}</g>`);
}

/* ---- projects as game cartridges --------------------------------------- */

export function repoSvg(repo, t) {
  const W = 380, H = 172, stars = String(repo.stargazers_count);
  let color = repo.language ? langColor(repo.language) : '#8b949e';
  if (luminance(color) < 0.25) color = mix(color, '#ffffff', 0.25);
  const label = repo.language ? abbr(repo.language) : '?', title = repo.name.length > 25 ? `${repo.name.slice(0, 24)}~` : repo.name;
  const cart = rect(22, 24, 52, 60, C.ink) + rect(25, 27, 46, 54, color) + rect(25, 27, 4, 54, mix(color, '#ffffff', 0.3)) + rect(67, 27, 4, 54, mix(color, '#000000', 0.3)) + rect(32, 34, 32, 24, C.cream) + rect(32, 54, 32, 4, C.coral) +
    pixelCenter(label, 48, 39, Math.min(2, 27 / pixelWidth(label, 1)), C.ink) + [34, 41, 48, 55].map((x) => rect(x, 70, 4, 11, C.ink)).join('');
  return svg(W, H, `${repo.name}: ${repo.description || 'work in progress'}. ${repo.language ?? 'No language'}, ${stars} ${stars === '1' ? 'star' : 'stars'}.`,
    frame(W, H, t) + `<g shape-rendering="crispEdges">${cart}</g>` + text(title, 90, 43, { size: 18, font: MONO, weight: 700, fill: t.text }) +
      wrap(repo.description || 'Work in progress.', 33, 3).map((l, i) => text(l, 90, 69 + i * 19.5, { size: 15.5, font: SANS, fill: t.muted })).join('') + rect(22, 128, W - 44, 2, t.edge) +
      (repo.language ? rect(22, 141, 11, 11, color) + text(repo.language, 42, 151, { size: 14, font: MONO, fill: t.text }) : '') +
      `<g shape-rendering="crispEdges">${bitmap(ICONS.star, W - 54 - pixelWidth(stars, 2.4), 137, 2.4, t.accent2)}${pixelText(stars, W - 24 - pixelWidth(stars, 2.4), 139, 2.4, t.text)}</g>`);
}

/* ---- the jam ----------------------------------------------------------- */

/** The song's opening always stays; after it come the last few notes left by visitors, then the free slot. */
export function jamSvg(opening, notes, song) {
  const W = 840, H = 244, ys = [92, 124, 156, 188], names = ['G', 'D', 'A', 'E'], slots = 14, step = 53, credit = `FROM "${song.title}" BY ${song.artist}`.toUpperCase();
  let s = pixelText('OUR BASSLINE', 28, 20, 2.6, C.sun) + pixelText('T: THUMB  P: POP', 812 - pixelWidth('T: THUMB  P: POP', 1.8), 23, 1.8, C.light) + pixelText(credit, 28, 48, Math.min(2.2, 784 / pixelWidth(credit, 1)), C.coralL);
  ys.forEach((y, i) => (s += pixelText(names[i], 28, y - 8, 2.4, C.cream) + rect(54, y - 1 - Math.floor(i / 2), 758, 2 + i, '#566890')));
  s += rect(54, 90, 4, 101, C.light) + rect(808, 90, 4, 101, C.light);
  const shown = [...opening, ...notes.slice(-(slots - 1 - opening.length))], bar = (i) => rect(57 + i * step, 90, 3, 101, C.light);
  shown.forEach(({ string, fret, how, bar: line }, i) => {
    if (line) s += bar(i);
    const x = 84 + i * step, y = ys[names.indexOf(string)], color = how === 'P' ? C.coral : C.sun, w = pixelWidth(fret, 3);
    s += rect(x - w / 2 - 6, y - 14, w + 12, 28, C.night) + pixelCenter(fret, x, y - 10, 3, color) + pixelCenter(how, x, 212, 2, color);
  });
  s += bar(opening.length);
  const nx = 84 + shown.length * step;
  s += `<g class="next">${rect(nx - 17, 76, 34, 130, C.coral)}${pixelCenter('?', nx, 130, 4, C.ink)}</g>` + pixelCenter('YOU', nx, 212, 2, C.cream);
  return scene(W, H, `Shared bass tab that opens with two bars of ${song.title} by ${song.artist}: ${shown.map((x) => `${x.string}${x.fret} ${x.how === 'P' ? 'pop' : 'thumb'}`).join(', ')}. The next note is yours.`, '', s, `.next{animation:next 1.2s steps(1,end) infinite}@keyframes next{50%{opacity:.55}}`);
}
export const jamButtonSvg = (label, pop) =>
  scene(180, 52, label, '', rect(0, 0, 180, 52, pop ? C.coral : C.sun) + rect(0, 44, 180, 8, pop ? C.coralD : '#C9963F') + bitmap(NOTE, 20, 13, 4, C.ink) + pixelText(label, 48, 15, Math.min(2.2, 114 / pixelWidth(label, 1)), C.ink));

/* ---- the footer: Sofia asleep under Vitosha ---------------------------- */

export function footerSvg() {
  const W = 840, H = 214, r = seeded('sofia');
  let s = rect(0, 0, W, H, '#18203A') + rect(0, 70, W, 50, '#1E2846') + rect(0, 110, W, 104, '#2A3354');
  for (let i = 0; i < 60; i++) {
    const delay = n(r() * 3), x = Math.floor(r() * 210) * 4, y = Math.floor(r() * 24) * 4 + 4;
    if (x > 70 && x < 610 && y > 16 && y < 78) continue; // keep the words clear
    s += `<g class="twinkle" style="animation-delay:-${delay}s">${rect(x, y, 3, 3, C.cream)}</g>`;
  }
  s += bitmap(['..####', '.###..', '###...', '###...', '###...', '.###..', '..####'], 784, 20, 6, '#FFE9B8');
  s += `<polygon points="0,170 90,140 190,118 280,92 350,78 410,90 500,112 610,128 720,146 840,156 840,214 0,214" fill="#121830"/><polygon points="292,90 350,78 398,89 376,96 350,90 318,98" fill="#C4CDDC"/>`;
  for (let x = 0; x < W; ) {
    const w = 28 + Math.floor(r() * 5) * 8, h = 28 + Math.floor(r() * 6) * 8, y = H - h, tone = ['#2B3652', '#232B44', '#303B5C'][Math.floor(r() * 3)];
    s += rect(x, y, w, h, tone) + rect(x, y, w, 3, '#3E4E70');
    for (let wy = y + 9; wy < H - 6; wy += 13) for (let wx = x + 6; wx < x + w - 8; wx += 12) if (r() > 0.52) s += rect(wx, wy, 5, 6, r() > 0.2 ? C.sun : C.coral);
    x += w + 2;
  }
  s += rect(616, 152, 136, 62, '#3E4E70') + rect(612, 148, 144, 6, '#566890') + [[626, 166], [626, 188], [732, 166], [732, 188]].map(([x, y]) => rect(x, y, 10, 11, C.sun)).join('');
  s += `<g class="nap">${napping(636, 32, 3)}</g>` + [[738, 0], [749, -1], [761, -2]].map(([x, d], i) => `<g class="zzz" style="animation-delay:${d}s">${pixelText('Z', x, 84 - i * 11, 1.8 + i * 0.5, C.cream)}</g>`).join('');
  s += pixelCenter("THAT'S THE SET. GOOD NIGHT.", 330, 26, 3.2, C.cream) + pixelCenter('(STARS KEEP THE LIGHTS ON)', 330, 58, 1.8, C.sun);
  return scene(W, H, "That's the set. Good night. (Stars keep the lights on.) Pixel Yasen naps on a rooftop in Sofia, under Vitosha", '', s,
    `.twinkle{animation:twinkle 3s ease-in-out infinite}@keyframes twinkle{50%{opacity:.25}}.nap{transform-box:fill-box;transform-origin:50% 100%;animation:nap 3.6s ease-in-out infinite}@keyframes nap{50%{transform:scaleY(.985)}}.zzz{opacity:0;animation:zzz 3s linear infinite}@keyframes zzz{0%{opacity:0;transform:translateY(6px)}30%,60%{opacity:1}100%{opacity:0;transform:translate(6px,-14px)}}`);
}
