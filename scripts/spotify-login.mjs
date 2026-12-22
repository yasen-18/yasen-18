#!/usr/bin/env node
/**
 * Connects your Spotify once (and again every 180 days, when Spotify ends the login).
 *
 * 1. Make an app at https://developer.spotify.com/dashboard with the redirect address http://127.0.0.1:8888/callback
 * 2. Put its two keys in a file called .env next to README.md (git ignores that file):
 *      SPOTIFY_CLIENT_ID=...
 *      SPOTIFY_CLIENT_SECRET=...
 * 3. node --env-file=.env scripts/spotify-login.mjs
 *
 * It opens nothing by itself and never prints the token: open the link it shows, press Agree, and the token lands in .env.
 */
import { randomBytes } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';

const { SPOTIFY_CLIENT_ID: id, SPOTIFY_CLIENT_SECRET: secret } = process.env;
if (!id || !secret) {
  console.error('Put SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET in .env first, then run: node --env-file=.env scripts/spotify-login.mjs');
  process.exit(1);
}
const redirect = 'http://127.0.0.1:8888/callback';
const state = randomBytes(16).toString('hex');
const scope = 'user-read-currently-playing user-read-recently-played user-top-read'; // reading only, it cannot change anything

const server = createServer(async (req, res) => {
  const url = new URL(req.url, redirect);
  if (url.pathname !== '/callback') return res.writeHead(404).end();
  const done = (message, code) => {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', Connection: 'close' }).end(message);
    console.log(message);
    server.close();
    process.exitCode = code;
  };
  if (url.searchParams.get('state') !== state || !url.searchParams.get('code')) return done('Spotify did not connect. Run the command again.', 1);
  const answer = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString('base64')}` },
    body: new URLSearchParams({ grant_type: 'authorization_code', code: url.searchParams.get('code'), redirect_uri: redirect }),
  });
  const json = await answer.json().catch(() => ({}));
  if (!json.refresh_token) return done(`Spotify said no: ${json.error_description ?? json.error ?? answer.status}`, 1);
  const env = (await readFile('.env', 'utf8')).split(/\r?\n/).filter((line) => line && !line.startsWith('SPOTIFY_REFRESH_TOKEN='));
  await writeFile('.env', `${[...env, `SPOTIFY_REFRESH_TOKEN=${json.refresh_token}`].join('\n')}\n`);
  done('Connected. The token is in .env, and you can close this tab.', 0);
});
server.listen(8888, '127.0.0.1', () =>
  console.log(`Open this link and press Agree:\n\nhttps://accounts.spotify.com/authorize?${new URLSearchParams({ response_type: 'code', client_id: id, scope, redirect_uri: redirect, state })}\n`));
