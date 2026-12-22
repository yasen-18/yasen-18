/** Everything you are likely to change. The words of the page are in README.md, the pictures in scenes.mjs. */
export default {
  user: 'yasen-18',
  name: 'Yasen', // the neon sign

  // The weather in the banner window comes from here (Open-Meteo, free, no API key).
  city: 'Sofia',
  latitude: 42.6977,
  longitude: 23.3219,
  timeZone: 'Europe/Sofia',

  // Side quests: the repos shown as cards, in this order. Leave empty to show the four you worked on last.
  repos: ['petmaker', 'Upgraded-File-Explorer', 'quiet-knight', 'IT-homework-flashcards'],
  workingOn: null, // a repo name, or null for the repo you committed to last
  hidden: ['yasen-18', 'test1'], // never shown as a card, as "working on", or on the banner's screen

  commits: 8, // commit lines scrolling on the banner's screen
  weeks: 8, // bars in the weekly contributions chart

  /* ---- After changing anything below, run: node scripts/draw.mjs --static ---- */

  // The typing line under the banner.
  lines: ['STUDENT DEVELOPER BY DAY.', 'SLAP BASS BY NIGHT.', 'BOSS FIGHTS AND GOOD FOOD IN BETWEEN.'],

  // The setlist shows this until Spotify is connected, and whenever Spotify cannot be reached.
  music: { status: 'house', title: 'PRIMUS', artist: 'LOUDEST AMP IN THE ROOM', artists: ['Jamiroquai', 'Tyler, The Creator', 'SZA', 'Steve Lacy'] },

  // Movie night: one ticket each, up to four lines.
  tickets: [
    { title: 'STAR WARS', seat: 'ROW 4 SEAT 6', color: '#7FB2DD', dark: '#2B3652', lines: ['ALL OF IT, EXCEPT', 'EPISODES VII,', 'VIII AND IX'] },
    { title: 'MARVEL', seat: 'ROW 1 SEAT 8', color: '#F08A8C', dark: '#8A2F3A', lines: ['INFINITY WAR, DOOMSDAY', 'WANDAVISION', 'AGATHA ALL ALONG', 'VISIONQUEST'] },
    { title: 'ANIME', seat: 'ROW 2 SEAT 2', color: '#FFD97A', dark: '#7A4E3E', lines: ['DEATH NOTE', 'ONE PIECE'] },
  ],

  // item: tree | blade | coal | lantern | needle | potion | planet | moons
  games: [
    { name: 'Elden Ring', item: 'tree' },
    { name: 'Sekiro', item: 'blade' },
    { name: 'Dark Souls III', item: 'coal' },
    { name: 'Hollow Knight', item: 'lantern' },
    { name: 'Hollow Knight: Silksong', item: 'needle' },
    { name: 'Hogwarts Legacy', item: 'potion' },
    { name: 'Star Wars Jedi: Fallen Order', item: 'planet' },
    { name: 'Star Wars Jedi: Survivor', item: 'moons' },
  ],

  // Your signature dish in quotes, for the menu board in the kitchen. null hides the board.
  signatureDish: null,

  // The shared bass tab. It opens with the first two bars of the verse, a short credited quote. The full tab:
  // https://www.songsterr.com/a/wsa/jamiroquai-jamiroquai-emergency-on-planet-earth-bass-tab-s699028
  // string: G D A E, how: T (thumb) or P (pop), bar: true draws a bar line before the note. Visitors' notes are in data/jam.json.
  jamSong: { title: 'Emergency on Planet Earth', artist: 'Jamiroquai' },
  openingRiff: [
    { string: 'E', fret: '3', how: 'T' }, { string: 'D', fret: '5', how: 'P' }, { string: 'E', fret: '1', how: 'T' }, { string: 'D', fret: '3', how: 'P' }, { string: 'A', fret: '6', how: 'T' },
    { string: 'G', fret: '8', how: 'P', bar: true }, { string: 'A', fret: '5', how: 'T' }, { string: 'A', fret: '5', how: 'T' },
  ],
};
