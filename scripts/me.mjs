/**
 * Pixel Yasen and the StingRay. The character is built from layers (legs, torso, arms, head), so every scene can pose it.
 * A row is [column, 'pixels']; each letter is a colour in ME. One pixel is `px` SVG units.
 */
import { sprite } from './art.mjs';

const INK = '#14161F';
const ME = {
  o: INK,
  h: '#94663B', H: '#64421F', j: '#BD8B50', J: '#DDB173', p: '#F3E6CC', // hair, shirt badge
  s: '#F2C6A4', S: '#D99F7C', r: '#EBA68E', t: '#B5695A', // skin
  g: '#2E2522', l: '#FBE8DA', e: '#2A2230', w: '#FFFFFF', // glasses and eyes
  P: '#DC2468', Q: '#A81450', N: '#34388C', n: '#24276A', // rugby shirt
  W: '#F7F5F0', V: '#C8CEDC', c: '#8A94A6', C: '#DDE3EA', // white shirt, chain and cross
  B: '#94552E', b: '#C9CED8', // belt
  D: '#4B7C96', d: '#34586E', F: '#8FA6A4', f: '#BFA883', G: '#7FA8BC', // jeans and denim bag
  K: '#F4F1EA', k: '#BDB9B0', // shoes
  A: '#FFF8DE', a: '#D8CDAE', // apron
};

/** [[col, 'pixels'], ...] starting at row `top` -> plain rows. */
const grid = (top, rows, w = 34) => [...Array(top).fill('.'.repeat(w)), ...rows.map(([x, str]) => ('.'.repeat(x) + str).padEnd(w, '.'))];
/** Adds a one-pixel dark outline around everything that is drawn. */
function outlined(rows) {
  const w = Math.max(...rows.map((r) => r.length)) + 2, at = (y, x) => (rows[y]?.[x] ?? '.') !== '.';
  return Array.from({ length: rows.length + 2 }, (_, y) => Array.from({ length: w }, (_, x) => {
    const [r, c] = [y - 1, x - 1];
    return at(r, c) ? rows[r][c] : at(r - 1, c) || at(r + 1, c) || at(r, c - 1) || at(r, c + 1) ? 'o' : '.';
  }).join(''));
}

// Wavy hair swept across the forehead. The top ten rows are the same from the front and from behind.
const HAIR = [
  [10, 'JJJ..hhhj..hh'],
  [8, 'hjjJJjhhjJjhhhhj'],
  [6, 'hHhjJJhhhjJjhhHHhhj'],
  [6, 'HhjJjhHjJJjhhhhHHhjHH'],
  [4, 'hHhJJhhhjJJJjjjhhhHhJHH'],
  [5, 'hhjhhHhjjJJJJjhhHjJjHHH'],
  [4, 'hhhhhHHhhjjJJjhHhJJhHHHH'],
  [5, 'hhhhhhHhjJJjhHjJjhhHHH'],
  [4, 'hhhjhhhHjJJhHhjJjhhhHHHH'],
  [5, 'hhjhhhjJjhHhjJJjjhhHHHH'],
];
const HEAD = grid(0, [
  ...HAIR,
  [4, 'hhhhHhJSShHhjjJJJJjhHHHH'],
  [5, 'hhhjJSssSHhhSjJSjhhHHH'],
  [5, 'HhhsgggggshsgggggshhHH'],
  [5, 'HhsgwllllgssgwllllgshH'],
  [6, 'sggllwelggggllwelggS'],
  [6, 'sSglleelgssglleelgSs'],
  [6, 'sSglllllgssglllllgSs'],
  [7, 'SsgggggssSsgggggsS'],
  [8, 'srrssssSSssssrrs'],
  [9, 'ssssssssssssss'],
  [9, 'SssssttttssssS'],
  [10, 'SssssssssssS'],
  [12, 'SSSSSSSS'],
]);
const TORSO = grid(23, [
  [10, 'WWWSSSSSSWWV'],
  [8, 'PPWWWWSSSSWWWVPP'],
  [6, 'PPPPPWWWWSSWWWVPPPPQ'],
  [6, 'PPPPPPPWWccWWPPPPPPQ'],
  [8, 'NNNNNNNccNNNNNNn'],
  [8, 'NNNNNNNCCNNNNNNn'],
  [8, 'PpPpPPCCCCPPPPPQ'],
  [8, 'PPpPPPPCCPPPPPPQ'],
  [8, 'PPpPPPPCCPPPPPPQ'],
  [8, 'NNNNNNNNNNNNNNNn'],
  [8, 'NNNNNNNNNNNNNNNn'],
  [8, 'PPPPPPPPPPPPPPPQ'],
  [8, 'PPPPPPPPPPPPPPPQ'],
  [8, 'NNNNNNNNNNNNNNnn'],
  [8, 'PPPPPPPPPPPPPPQQ'],
  [9, 'BBBBBbbbbBBBBB'],
  [9, 'BBBBBbddbBBBBB'],
]);
// Long, wide and straight, with folds at the knee and the hem resting on the shoes.
const LEGS = grid(40, [
  [8, 'DDGDDDDddDDDDGDd'],
  [7, 'DGGDDDDDddDDDDDGGd'],
  [6, 'DDDDDDDDDddDDDDDDDDd'],
  [5, 'DDDDGDDDDDddDDDDGDDDDd'],
  [5, 'DDDGGGDDDdoodDDGGGDDDd'],
  [4, 'DDDGGFGDDDdoodDDGFGGDDDd'],
  [4, 'DDDGFFGDDDdoodDDGFFGDDDd'],
  [4, 'DDDGFFGDDDdoodDDGFFGDDDd'],
  [3, 'DDDDGFFGDDd....DDGFFGDDDDd'],
  [3, 'DDDDDGGGDDd....DDGGGDDDDDd'],
  [3, 'DDddDDDDdDd....DdDDDDddDDd'],
  [3, 'DDDDGGGDDDd....DDDGGGDDDDd'],
  [3, 'DDDDGGGDDDd....DDDGGGDDDDd'],
  [3, 'DDDDDDDDDDd....DDDDDDDDDDd'],
  [3, 'ddDDddddDDd....DDddddDDDdd'],
  [3, 'DDDDDDDDDDd....DDDDDDDDDDd'],
  [3, 'ddddddddddd....ddddddddddd'],
  [4, 'KKKKKKKK........KKKKKKKK'],
  [3, 'KKKKKKKKKKK....KKKKKKKKKKK'],
  [3, 'kkkkkkkkkkk....kkkkkkkkkkk'],
]);
// Sitting on an edge with the shins hanging down.
const LEGS_SIT = grid(39, [
  [6, 'DDDDDDDDDddDDDDDDDDd'],
  [5, 'DGGGDDDDDDddDDDDGGGGDd'],
  [4, 'DDGGGGDDDDddddDDDDGGGGDd'],
  [4, 'dDDDDDDDDd....dDDDDDDDDd'],
  [4, 'dDDGGGDDDd....DDDGGGDDDd'],
  [4, 'dDDGGGDDDd....DDDGGGDDDd'],
  [4, 'DDDDDDDDDd....DDDDDDDDDd'],
  [4, 'dDDddddDDd....DDddddDDDd'],
  [4, 'DDDDDDDDDd....DDDDDDDDDd'],
  [4, 'dddddddddd....dddddddddd'],
  [5, 'KKKKKKKK......KKKKKKKK'],
  [4, 'kkkkkkkkkk....kkkkkkkkkk'],
]);
const ARM_L = grid(27, [[4, 'NNNN'], [4, 'NNNN'], [4, 'PPPQ'], [4, 'PPPQ'], [3, 'WWWWV'], [3, 'WWWWV'], [3, 'WWWWV'], [3, 'WWWWV'], [3, 'WWWWV'], [3, 'VWWVV'], [3, 'ssss'], [3, 'sssS'], [4, 'SS']]);
const ARM_R = grid(27, [[24, 'NNNn'], [24, 'NNNn'], [24, 'PPPQ'], [24, 'PPPQ'], [24, 'WWWWV'], [24, 'WWWWV'], [24, 'WWWWV'], [24, 'WWWWV'], [24, 'WWWWV'], [24, 'VWWVV'], [25, 'ssss'], [25, 'ssSS'], [26, 'SS']]);
const BAG = grid(25, [[8, 'GG'], [8, 'GG'], [7, 'GG'], [7, 'GG'], [6, 'GG'], [6, 'GG'], [5, 'GGG'], [4, 'GGDG'], [3, 'GGDDDG'], [2, 'GDDDDDDd'], [2, 'GDGGGDDd'], [2, 'GDGDGDDd'], [2, 'DDGGGDDd'], [2, 'DDDDDDDd'], [3, 'dDDDDdd'], [4, 'dddd']]);
const SLAP_ARM = grid(27, [[4, 'NNNN'], [3, 'NNNNN'], [3, 'PPPPQ'], [2, 'PPPPQ'], [2, 'WWWWV'], [2, 'WWWWWV'], [2, 'WWWWWWWV'], [3, 'WWWWWWWVss'], [4, 'VWWWWWWVssss'], [6, 'VVWWWVsssSsss'], [9, 'VVSssSssS'], [12, 'SSS']]);
const FRET_ARM = grid(27, [[24, 'NNNn'], [24, 'NNNNn'], [24, 'PPPPQ'], [24, 'PPPPQ'], [24, 'WWWWWW'], [25, 'WWWWWWWW'], [25, 'WWWWWWWWV'], [26, 'VWWWWWWV'], [27, 'VVVVV']], 44);
const FRET_HAND = ['.ss.s.', 'sSsSss', 'sSsSsS', 'sSsSsS', '.SsSS.'];
const COOK_ARM = grid(18, [[33, 'ss'], [32, 'ssss'], [32, 'ssSS'], [31, 'VWWV'], [30, 'WWWWV'], [29, 'WWWWV'], [28, 'WWWWV'], [26, 'PPWWWV'], [25, 'PPPPPV'], [24, 'NNNNNN'], [24, 'NNNNN'], [24, 'PPPPQ'], [24, 'PPPQ']], 44);
const APRON = grid(26, [[10, 'A..........A'], [10, 'A..........A'], [11, 'AAAAAAAAAa'], [11, 'AAAAAAAAAa'], [11, 'AAAAAAAAAa'], [11, 'AAAAAAAAAa'], [11, 'AAAAAAAAAa'], [11, 'AAAAAAAAAa'], [10, 'AAAAAAAAAAAa'], [9, 'AAAAAAAAAAAAAa'], [8, 'AAAaaaaaaaaAAAAa'], [8, 'AAAaAAAAAAaAAAAa'], [8, 'AAAaAAAAAAaAAAAa'], [8, 'AAAaaaaaaaaAAAAa'], [8, 'AAAAAAAAAAAAAAAa'], [8, 'AAAAAAAAAAAAAAAa'], [8, 'AAAAAAAAAAAAAAAa'], [8, 'aaaaaaaaaaaaaaaa']]);
// Seen from behind, for the cinema: hair, collar and shoulders.
const BACK = grid(0, [
  ...HAIR,
  [4, 'hhhhHhJJhhHhjjJJJJjhHHHH'],
  [5, 'hhhjJjhhHHhhjjJJjhhHHHH'],
  [5, 'HhJJjjhhhhHhhjJjhHhJHH'],
  [5, 'hhjjjjjhhhHhjjjhHjjjHH'],
  [6, 'sjjjjjhhHjjjhHhjjjjS'],
  [6, 'sjjjjhhhjjjhHhjjjjjS'],
  [7, 'shhhHhhhhhHHhhhhhS'],
  [8, 'hhhhhhhhhhHHhhhh'],
  [9, 'ShhShhShhSHhSh'],
  [11, 'SSSSSSSSSS'],
  [9, 'WWWWWWWWWWWWWV'],
  [6, 'PPPWWWWWWWWWWWWVPPPQ'],
  [4, 'PPPPPPPPPPPPPPPPPPPPPPPQ'],
  [3, 'PPPPPPPPPPPPPPPPPPPPPPPPPQ'],
  [3, 'NNNNNNNNNNNNNNNNNNNNNNNNNn'],
  [3, 'NNNNNNNNNNNNNNNNNNNNNNNNNn'],
  [3, 'PPPPPPPPPPPPPPPPPPPPPPPPPQ'],
  [3, 'PPPPPPPPPPPPPPPPPPPPPPPPPQ'],
  [3, 'PPPPPPPPPPPPPPPPPPPPPPPPPQ'],
]);

const layer = (rows, x, y, px) => sprite(outlined(rows), ME, x - px, y - px, px);
const at = (x, y, px) => (c, r, w, h, fill) => `<rect x="${x + c * px}" y="${y + r * px}" width="${w * px}" height="${h * px}" fill="${fill}"/>`;

const shut = (x, y, px) => { const b = at(x, y, px); return [10, 19].map((c) => b(c, 14, 4, 2, ME.l) + b(c, 15, 4, 1, ME.H)).join(''); };
export const head = (x, y, px, asleep = false) =>
  asleep ? layer(HEAD, x, y, px) + shut(x, y, px) : `<g class="nod">${layer(HEAD, x, y, px)}<g class="blinkeyes">${shut(x, y, px)}</g></g>`;
export const ME_STYLE = `.blinkeyes{opacity:0;animation:blinkeyes 4.6s steps(1,end) infinite}@keyframes blinkeyes{0%{opacity:0}94%{opacity:1}97.5%{opacity:0}}` +
  `.nod{animation:nod .6s steps(2,jump-none) infinite alternate}@keyframes nod{to{transform:translateY(3px)}}`;

/** Standing, 32 x 60 pixels. */
export const standing = (x, y, px, { bag = true } = {}) =>
  layer(LEGS, x, y, px) + layer(ARM_L, x, y, px) + layer(ARM_R, x, y, px) + layer(TORSO, x, y, px) + (bag ? layer(BAG, x, y, px) : '') + head(x, y, px);

/* ---- the bass: a StingRay SUB in blue-cyan ------------------------------ */

const FRETS = 'nnnnnnNnnnnNnnnnNnnnNnnnNnnNnnNnn'; // N = fret, 33 columns from the body to the nut
const inlaid = [...FRETS].map((ch, i) => ([3, 8, 13, 18, 22].includes(i) ? 'i' : ch)).join('');
const FLAT_BASS = [
  '.....CCCCCCC',
  '...CCcccccccCC',
  '..CccccccccccccC....CCCCC',
  '.CccccccccccccccCCCCcccccCC',
  '.cccccccccccccccccccccccccC' + '.'.repeat(30) + 't..t..t',
  'Cccccccccccccccccwwwwwcccc' + '.'.repeat(30) + 'TT.TT.TT',
  'ccccccckkkkkccccwwwwwwwc' + '.'.repeat(32) + 'hhhhhhhh',
  'cbbcccckskskccccwwwwwwwc' + '.'.repeat(32) + 'hkhhkhhkh',
  'cbbbccckkkkkcccwwwwwwww' + 'E'.repeat(33) + 'uhhhhhhhhhh',
  'cbbbccckskskcccwwwwwwww' + inlaid + 'uhhhhhhhhhh',
  'cbbbccckkkkkcccwwwwwwww' + FRETS + 'uhhhhkhhhhh',
  'cbbbccckskskcccwwwwwwww' + 'e'.repeat(33) + 'uHHHHHHHHH',
  'cbbcccckkkkkccccwwwwwwwc' + '.'.repeat(32) + 'HHHHHHH',
  'ccccccckskskccccwwwwwwwcc' + '.'.repeat(34) + 'TT',
  'cccccccckkkccccccwwwwwcccc' + '.'.repeat(33) + 'tt',
  'xcccccccczzzzzccccwwccccccx',
  '.xccccccczqzzqzqzccccccccx',
  '.xccccccccczzzzcccxxxxxxx',
  '..xxccccccccccxxx',
  '....xxxxxxxxxx',
];
const BASS_COLORS = {
  o: INK, c: '#1FB4D8', C: '#7FE6F5', x: '#0F7FA6', // body
  w: '#FFFFFF', k: '#23262F', s: '#DDE3EA', b: '#AEB8C6', z: '#DDE3EA', q: '#5B6478', // pickguard, pickup, bridge, control plate, knobs
  E: '#F6DDAA', n: '#E3B877', N: '#A87B45', i: '#3A2A20', e: '#B98A52', u: '#FFFFFF', // maple neck, frets, dots, nut
  h: '#EBC98D', H: '#C99D5C', t: '#DDE3EA', T: '#8A94A6', // headstock and tuners
};
/** Tilts pixel art by moving whole columns up, so every pixel stays on the grid. */
function shear(rows, slope) {
  const w = Math.max(...rows.map((r) => r.length)), lift = Array.from({ length: w }, (_, c) => Math.round(c * slope)), extra = lift[w - 1];
  return Array.from({ length: rows.length + extra }, (_, y) => Array.from({ length: w }, (_, c) => rows[y - extra + lift[c]]?.[c] ?? '.').join(''));
}
export const BASS_W = 67, BASS_SLOPE = 0.3;
const TILTED = outlined(shear(FLAT_BASS, BASS_SLOPE)), FLAT = outlined(FLAT_BASS);
/** The bass alone; (x, y) is the top left of its box. `flat` lays it horizontally. */
export function bass(x, y, px, { flat = false } = {}) {
  const slope = flat ? 0 : BASS_SLOPE, extra = Math.round((BASS_W - 1) * slope);
  const pt = (c, r) => `${(x + c * px).toFixed(1)} ${(y + (r + extra - c * slope) * px).toFixed(1)}`;
  const strings = [0, 1, 2, 3].map((i) => `M${pt(2.5, 7.9 + i * 1.4)}L${pt(56, 8.55 + i * 0.97)}`).join('');
  return sprite(flat ? FLAT : TILTED, BASS_COLORS, x - px, y - px, px) + `<path d="${strings}" stroke="#F4F7FA" stroke-width="${(px * 0.28).toFixed(2)}" opacity=".85" fill="none" shape-rendering="auto"/>`;
}

/** Slapping the bass. Same box as standing(); the bass sticks out to the right. */
export function slapping(x, y, px) {
  const q = px * 0.8;
  return (
    `<g class="groove">${layer(LEGS, x, y, px)}${layer(TORSO, x, y, px)}${layer(FRET_ARM, x, y, px)}${bass(x + 0.5 * px, y + 17.5 * px, q)}` +
    `${layer(FRET_HAND, x + 33 * px, y + 28 * px, px)}${head(x, y, px)}<g class="slap">${layer(SLAP_ARM, x, y, px)}</g></g>`
  );
}

/** Cooking: apron on, spoon hand stretched out to the right. */
export const cooking = (x, y, px) => layer(LEGS, x, y, px) + layer(ARM_L, x, y, px) + layer(TORSO, x, y, px) + layer(APRON, x, y, px) + head(x, y, px) + layer(COOK_ARM, x, y, px);
/** Sitting on an edge at row 39, asleep. */
export const napping = (x, y, px) => layer(LEGS_SIT, x, y, px) + layer(ARM_L, x, y, px) + layer(ARM_R, x, y, px) + layer(TORSO.slice(0, 39), x, y, px) + head(x, y + px, px, true);
/** From behind, down to the shoulders. */
export const fromBehind = (x, y, px) => layer(BACK, x, y, px);
