#!/usr/bin/env node
/**
 * Jam with me: visitors add notes to the bass tab by opening an issue called "jam: E3 T" (string, fret, thumb or pop).
 * .github/workflows/jam.yml runs this in two steps, with the commit in between:
 *   node scripts/jam.mjs play    adds the notes from every open jam issue to data/jam.json and redraws assets/jam.svg
 *   node scripts/jam.mjs reply   thanks the players and closes their issues
 *
 * Issue titles are written by strangers, so only an exact match of TITLE is used and nothing else is kept.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import CONFIG from './config.mjs';
import { jamSvg } from './scenes.mjs';

const TITLE = /^jam: ?([GDAE])(\d{1,2}) ([TP])$/i;
const FRETS = 20;
const NOTES = 'data/jam.json';
const DONE = join(process.env.RUNNER_TEMP ?? tmpdir(), 'jam-done.json'); // what "play" did, for "reply"
const API = `${process.env.GITHUB_API_URL ?? 'https://api.github.com'}/repos/${process.env.GITHUB_REPOSITORY}/issues`;

async function github(path, method = 'GET', body) {
  const res = await fetch(API + path, {
    method,
    headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${process.env.GITHUB_TOKEN}`, 'User-Agent': 'profile-generator' },
    body: body && JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status}`);
  return res.json();
}

/** "jam: E3 T" -> { string: 'E', fret: '3', how: 'T' }, or null when it is not a note. */
export function parseNote(title) {
  const m = TITLE.exec(title.trim());
  return m && Number(m[2]) <= FRETS ? { string: m[1].toUpperCase(), fret: String(Number(m[2])), how: m[3].toUpperCase() } : null;
}

async function play() {
  // Every open jam issue, not only the one that started this run: GitHub drops waiting runs when several arrive at once.
  const open = await github('?state=open&sort=created&direction=asc&per_page=100');
  const event = process.env.GITHUB_EVENT_PATH ? JSON.parse(await readFile(process.env.GITHUB_EVENT_PATH, 'utf8')) : {};
  const number = event.issue?.number;
  if (number && !open.some((i) => i.number === number)) {
    const issue = await github(`/${number}`).catch(() => null); // the list can lag behind by a moment, or the issue was deleted
    if (issue) open.push(issue);
  }

  const notes = JSON.parse(await readFile(NOTES, 'utf8'));
  const done = [];
  for (const issue of open) {
    if (issue.pull_request || issue.state !== 'open' || !/^jam:/i.test(issue.title)) continue;
    const note = parseNote(issue.title);
    if (note && !notes.some((n) => n.issue === issue.number)) notes.push({ ...note, by: issue.user.login, issue: issue.number });
    done.push({ number: issue.number, note });
  }
  await writeFile(NOTES, `[${notes.map((n) => `\n  ${JSON.stringify(n)}`).join(',')}${notes.length ? '\n' : ''}]\n`);
  await writeFile('assets/jam.svg', jamSvg(CONFIG.openingRiff, notes, CONFIG.jamSong));
  await writeFile(DONE, JSON.stringify(done));
  console.log(`${done.filter((d) => d.note).length} notes played, ${done.filter((d) => !d.note).length} titles not understood.`);
}

async function reply() {
  for (const { number, note } of JSON.parse(await readFile(DONE, 'utf8'))) {
    const body = note
      ? `🎶 Nice one! You ${note.how === 'P' ? 'popped' : 'slapped'} the ${note.string} string at fret ${note.fret}. Your note shows up on [my profile](https://github.com/${CONFIG.user}) in a few minutes.`
      : `I couldn't read that note. A title looks like \`jam: E3 T\`: a string (G, D, A or E), a fret from 0 to ${FRETS}, then T for thumb or P for pop. Try again from [my profile](https://github.com/${CONFIG.user}).`;
    await github(`/${number}/comments`, 'POST', { body });
    await github(`/${number}`, 'PATCH', { state: 'closed', state_reason: note ? 'completed' : 'not_planned' });
  }
}

const step = { play, reply }[process.argv[2]];
if (step) await step();
