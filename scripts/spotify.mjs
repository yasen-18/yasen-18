/**
 * What is playing on Spotify right now (or was playing last), plus the top artists of the last four weeks.
 * Needs SPOTIFY_CLIENT_ID, SPOTIFY_CLIENT_SECRET and SPOTIFY_REFRESH_TOKEN (scripts/spotify-login.mjs makes the last one).
 */
import CONFIG from './config.mjs';

let token = { value: null, until: 0 }; // kept while the function stays warm, so most visits skip the login step

async function accessToken({ SPOTIFY_CLIENT_ID: id, SPOTIFY_CLIENT_SECRET: secret, SPOTIFY_REFRESH_TOKEN: refresh }) {
  if (!id || !secret || !refresh) throw new Error('the SPOTIFY_ variables are not set');
  if (Date.now() < token.until) return token.value;
  const res = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString('base64')}` },
    body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: refresh }),
  });
  const json = await res.json().catch(() => ({}));
  // invalid_grant = the login ran out (Spotify ends them after 180 days): run scripts/spotify-login.mjs again
  if (!res.ok) throw new Error(`login refused: ${json.error ?? res.status}`);
  token = { value: json.access_token, until: Date.now() + (json.expires_in - 60) * 1000 };
  return token.value;
}

/** "Roundabout - 2024 Remaster" -> "Roundabout", "MSG (feat. SZA)" -> "MSG" */
export const cleanTitle = (title) =>
  title.replace(/\s*[([](feat|ft|with)\b[^)\]]*[)\]]/i, '').replace(/\s+-\s+[^-]*\b(remaster(ed)?|edit|version|mix|mono|stereo|live)\b.*$/i, '').trim() || title;

export async function loadMusic(env = process.env) {
  const headers = { Authorization: `Bearer ${await accessToken(env)}` };
  const get = async (path) => {
    const res = await fetch(`https://api.spotify.com/v1/me/${path}`, { headers });
    if (res.status === 204) return null; // nothing is playing
    if (!res.ok) throw new Error(`${path.split('?')[0]} answered ${res.status}`);
    return res.json();
  };
  // The song matters most, so a request that fails only costs its own part of the picture.
  const optional = (path) => get(path).catch((err) => (console.error(`Spotify: ${err.message}`), null));
  const [now, top] = await Promise.all([optional('player/currently-playing?additional_types=track,episode'), optional('top/artists?time_range=short_term&limit=4')]);
  const track = now?.item ?? (await get('player/recently-played?limit=1'))?.items?.[0]?.track;
  if (!track) throw new Error('no songs yet');
  const names = (top?.items ?? []).map((a) => a.name);
  return {
    status: now?.is_playing && now.item ? 'playing' : 'last',
    title: cleanTitle(track.name),
    artist: track.artists?.map((a) => a.name).join(', ') ?? track.show?.name ?? '', // a podcast has a show instead of artists
    progress: now?.item ? (now.progress_ms ?? 0) : 0,
    duration: track.duration_ms,
    url: track.external_urls?.spotify,
    artists: names.length ? names : CONFIG.music.artists,
    topArtists: names.length > 0,
  };
}
