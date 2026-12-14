/**
 * Settings for scripts/doom.mjs — the things you are most likely to change.
 * Social links, the bio and the tech badges live in README.md itself.
 */
export default {
  user: 'yasen-18',

  // The weather in the banner window comes from here (Open-Meteo, free, no API key).
  city: 'Sofia',
  latitude: 42.6977,
  longitude: 23.3219,
  timeZone: 'Europe/Sofia',

  // DOOM'S CONQUESTS: the repos shown as cards, in this order (2 to 6 works best; an even number fills the grid).
  // Leave the list empty to pick automatically: most stars first, then the repo you committed to last.
  conquests: ['Upgraded-File-Explorer', 'quiet-knight', 'IT-homework-flashcards', 'IT-homework-iron-man-site'],

  // "Currently conquering" in the About section: a repo name, or null for the repo you committed to last.
  workingOn: null,

  // Never shown as a conquest or as "currently conquering".
  hidden: ['yasen-18', 'test1'],

  commits: 8, // commit lines scrolling on the console
  tomes: 7, // books on the shelves, one per language (most bytes first)
};
