#!/usr/bin/env node
/**
 * Draws every image in assets/ for README.md, using live data. The pictures themselves are in scenes.mjs.
 *
 * Daily (.github/workflows/profile.yml): banner, stats-*, languages-*, weeks-*, repo-<name>-*, and the marker blocks in README.md
 * With --static: everything else (titles, setlist, games, kitchen, jam, footer ...). Run that after editing config.mjs.
 *
 * No dependencies; Node 20+ (global fetch).
 *   GITHUB_TOKEN=... node scripts/draw.mjs [--static] [--out assets] [--readme README.md]
 *   --weather snow,night   preview another sky: clear | partly | overcast | fog | rain | snow | storm, day | night
 *   --cache data.json      save the fetched data and reuse it on the next run (handy while tweaking the art)
 *   --base URL             where README.md loads the images from (default: raw files on the main branch)
 */
import { mkdir, readFile, readdir, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import CONFIG from './config.mjs';
import { THEMES, esc } from './art.mjs';
import {
  TITLES, bannerSvg, cinemaSvg, footerSvg, gameSvg, jamButtonSvg, jamSvg, kitchenSvg, languagesSvg, linesSvg, portraitSvg, repoSvg, setlistSvg, statsSvg, ticketSvg, titleSvg, weeksSvg,
} from './scenes.mjs';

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
  'User-Agent': 'profile-generator',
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
  const languageBytes = Object.entries(bytes).sort((a, b) => b[1] - a[1]);
  const languages = languageBytes.map(([lang]) => lang);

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
  return { profile, repos, languages, languageBytes, commits: all.filter((c) => !CONFIG.hidden.includes(c.repo)).slice(0, CONFIG.commits), lastCommit, ...stats };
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

/** Contributions added up per week, oldest first; the last week ends today. */
function weekly(days, today, count) {
  const perDay = new Map(days.map((d) => [d.date, d.count]));
  return Array.from({ length: count }, (_, i) => {
    const end = addDays(today, -7 * (count - 1 - i));
    return { end, count: [0, 1, 2, 3, 4, 5, 6].reduce((sum, k) => sum + (perDay.get(addDays(end, -k)) ?? 0), 0) };
  });
}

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

/* =================================================================== main */

async function main() {
  await mkdir(OUT_DIR, { recursive: true });
  const files = {}, modes = Object.keys(THEMES);
  const both = (name, draw) => modes.forEach((mode) => (files[`${name}-${mode}.svg`] = draw(THEMES[mode])));

  if (flag('static')) {
    for (const t of TITLES) both(`title-${t[0]}`, (theme) => titleSvg(t, theme));
    both('lines', (theme) => linesSvg(CONFIG.lines, theme));
    CONFIG.games.forEach((g, i) => both(`game-${i + 1}`, (theme) => gameSvg(g, i, theme)));
    files['portrait.svg'] = portraitSvg();
    // --music file.json draws the setlist from saved Spotify data, to preview it. The live one is api/setlist.mjs.
    files['setlist.svg'] = setlistSvg(arg('music') ? JSON.parse(await readFile(arg('music'), 'utf8')) : CONFIG.music);
    files['cinema.svg'] = cinemaSvg();
    CONFIG.tickets.forEach((t, i) => (files[`ticket-${i + 1}.svg`] = ticketSvg(t)));
    files['kitchen.svg'] = kitchenSvg(CONFIG.signatureDish);
    files['jam.svg'] = jamSvg(CONFIG.openingRiff, JSON.parse(await readFile('data/jam.json', 'utf8')), CONFIG.jamSong);
    files['footer.svg'] = footerSvg();
    for (const [key, label, pop] of [['e', 'SLAP THE E', false], ['a', 'SLAP THE A', false], ['d', 'POP THE D', true], ['g', 'POP THE G', true]]) files[`jam-${key}.svg`] = jamButtonSvg(label, pop);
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
  const newest = [...visible].sort((a, b) => activeAt(b).localeCompare(activeAt(a)));
  const repos = CONFIG.repos.length ? CONFIG.repos.map((name) => byName.get(name.toLowerCase())).filter(Boolean) : newest.slice(0, 4);
  const working = (CONFIG.workingOn && byName.get(CONFIG.workingOn.toLowerCase())) || newest[0];

  const stars = gh.repos.reduce((sum, r) => sum + r.stargazers_count, 0);
  const best = bestStreak(gh.days, now.date);
  const updated = new Date(`${now.date}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).toUpperCase();

  files['banner.svg'] = bannerSvg({ weather, month: now.month, commits: gh.commits, languages: gh.languages });
  both('stats-1', (theme) => statsSvg([[gh.commitTotal, 'COMMITS', 'commit'], [gh.prTotal, 'PULL REQUESTS', 'pull']], theme));
  both('stats-2', (theme) => statsSvg([[stars, 'STARS', 'star'], [best, 'BEST STREAK', 'flame', best === 1 ? 'DAY' : 'DAYS']], theme));
  both('languages', (theme) => languagesSvg(gh.languageBytes, theme));
  both('weeks', (theme) => weeksSvg(weekly(gh.days, now.date, CONFIG.weeks), theme, updated));
  for (const repo of repos) both(`repo-${repo.name.toLowerCase()}`, (theme) => repoSvg(repo, theme));

  // Remove cards of repos that are no longer featured, then write everything.
  for (const old of await readdir(OUT_DIR)) if (old.startsWith('repo-') && !files[old]) await unlink(join(OUT_DIR, old));
  await Promise.all(Object.entries(files).map(([name, content]) => writeFile(join(OUT_DIR, name), content)));

  // README: the project grid (two cards per source line, so GitHub never puts a <br> between them) and the "working on" line.
  const readme = await readFile(README, 'utf8').catch(() => null);
  if (readme) {
    const card = (r) =>
      `<a href="${r.html_url}"><picture><source media="(prefers-color-scheme: dark)" srcset="${IMAGE_BASE}/repo-${r.name.toLowerCase()}-dark.svg">` +
      `<img src="${IMAGE_BASE}/repo-${r.name.toLowerCase()}-light.svg" alt="${esc(r.name)}: ${esc(r.description || 'work in progress')}" width="410"></picture></a>`;
    const grid = [];
    for (let i = 0; i < repos.length; i += 2) grid.push(repos.slice(i, i + 2).map(card).join(' '));
    const workingLine = working ? `🛠️ **Working on:** [${working.name}](${working.html_url})${working.description ? `. ${working.description}` : ''}` : '🛠️ **Working on:** something new.';
    const fill = (src, name, content) => src.replace(new RegExp(`<!-- ${name}:start -->[\\s\\S]*?<!-- ${name}:end -->`), () => `<!-- ${name}:start -->\n${content}\n<!-- ${name}:end -->`);
    const next = fill(fill(readme, 'repos', grid.join('\n')), 'working', workingLine);
    if (next !== readme) await writeFile(README, next);
  }
  console.log(`Wrote ${Object.keys(files).length} images to ${OUT_DIR}: ${weather.day ? 'day' : 'night'}, ${weather.kind}, ${weather.temperature ?? '?'}°C; ${gh.commitTotal} commits, ${gh.prTotal} PRs, ${stars} stars, best streak ${best}; repos: ${repos.map((r) => r.name).join(', ')}.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
