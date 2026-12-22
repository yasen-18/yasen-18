/**
 * The live setlist picture, drawn again whenever somebody opens the profile. Vercel runs this file at /api/setlist.
 * /api/setlist?open sends the visitor to the song on Spotify.
 */
import CONFIG from '../scripts/config.mjs';
import { setlistSvg } from '../scripts/scenes.mjs';
import { loadMusic } from '../scripts/spotify.mjs';

export async function GET(request) {
  const music = await loadMusic().catch((err) => {
    console.error(`Spotify: ${err.message}`);
    return CONFIG.music; // the favourites, so the profile never shows a broken image
  });
  if (new URL(request.url).searchParams.has('open')) return new Response(null, { status: 302, headers: { Location: music.url ?? 'https://open.spotify.com' } });
  return new Response(setlistSvg(music), {
    headers: {
      'Content-Type': 'image/svg+xml; charset=utf-8',
      'Cache-Control': 'no-cache', // tells GitHub to ask again on every visit
      'Vercel-CDN-Cache-Control': 'max-age=15', // but a crowd of visitors shares one answer for 15 seconds
    },
  });
}
