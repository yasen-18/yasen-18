#!/usr/bin/env node
/**
 * Builds preview.html: a look at the profile before you push it.
 *
 * README.md is rendered by GitHub's own Markdown API (the same rendering and sanitizing as your profile page),
 * the images come from assets/ on this computer, and the page has light/dark and desktop/phone switches.
 *
 *   node scripts/preview.mjs     then open preview.html in a browser (double-click it)
 *
 * Run it again after editing README.md. After `node scripts/doom.mjs`, just refresh the page.
 * Tip: preview.html#dark-phone opens straight into dark mode at phone width.
 */
import { readFile, writeFile } from 'node:fs/promises';
import CONFIG from './config.mjs';

const README = 'README.md';
const OUT = 'preview.html';

const markdown = await readFile(README, 'utf8');
const res = await fetch('https://api.github.com/markdown', {
  method: 'POST',
  headers: {
    Accept: 'application/vnd.github+json',
    'Content-Type': 'application/json',
    'User-Agent': 'doom-profile-preview',
    ...(process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}),
  },
  body: JSON.stringify({ text: markdown, mode: 'gfm', context: `${CONFIG.user}/${CONFIG.user}` }),
});
if (!res.ok) {
  console.error(`GitHub's Markdown API answered ${res.status}. Are you online? (Without a token it allows 60 requests an hour.)`);
  process.exit(1);
}

let body = await res.text();
// GitHub routes outside images through its camo proxy: .../camo.githubusercontent.com/<digest>/<hex of the real URL>.
body = body.replace(/https:\/\/camo\.githubusercontent\.com\/[0-9a-f]+\/([0-9a-f]+)/g, (_, hex) =>
  Buffer.from(hex, 'hex').toString('utf8').replaceAll('&', '&amp;'),
);
// Your own images: use the copies in assets/ instead of the pushed ones, so you see local changes.
body = body.replaceAll(`https://raw.githubusercontent.com/${CONFIG.user}/${CONFIG.user}/main/assets/`, 'assets/');
// Every load of the real counter adds a profile view, so the preview shows a stand-in badge.
body = body.replace(
  /https:\/\/komarev\.com\/ghpvc\/\?[^"]+/g,
  'https://img.shields.io/badge/SUBJECTS_WHO_KNELT-preview-1B5E20?style=for-the-badge&amp;labelColor=555555',
);

const built = new Date().toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
const page = `<!doctype html>
<html lang="en" data-theme="light" data-width="desktop">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Profile preview: ${CONFIG.user}</title>
<link id="css-light" rel="stylesheet" href="https://cdn.jsdelivr.net/npm/github-markdown-css@5.8.1/github-markdown-light.css">
<link id="css-dark" rel="stylesheet" href="https://cdn.jsdelivr.net/npm/github-markdown-css@5.8.1/github-markdown-dark.css" disabled>
<style>
  :root { --page: #ffffff; --bar: #f6f8fa; --line: #d1d9e0; --text: #1f2328; --muted: #59636e; --on: #1B5E20; --on-text: #ffffff; }
  :root[data-theme="dark"] { --page: #0d1117; --bar: #151b23; --line: #3d444d; --text: #f0f6fc; --muted: #9198a1; --on: #39FF14; --on-text: #0d1117; }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--page); color: var(--text);
    font: 14px/1.5 -apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans", Helvetica, Arial, sans-serif; }
  .bar { position: sticky; top: 0; z-index: 10; display: flex; flex-wrap: wrap; gap: 12px 20px; align-items: center;
    padding: 10px 16px; background: var(--bar); border-bottom: 1px solid var(--line); }
  .bar strong { font-size: 14px; }
  .bar .note { color: var(--muted); font-size: 12px; flex: 1 1 260px; }
  .seg { display: inline-flex; border: 1px solid var(--line); border-radius: 6px; overflow: hidden; }
  .seg button { font: inherit; font-size: 12px; padding: 5px 12px; border: 0; background: transparent; color: var(--text); cursor: pointer; }
  .seg button + button { border-left: 1px solid var(--line); }
  .seg button[aria-pressed="true"] { background: var(--on); color: var(--on-text); font-weight: 600; }
  main { padding: 24px 16px 48px; }
  .box { max-width: 896px; margin: 0 auto; border: 1px solid var(--line); border-radius: 6px; background: var(--page); }
  :root[data-width="phone"] .box { max-width: 390px; }
  .box > header { padding: 10px 16px; border-bottom: 1px solid var(--line); font-size: 12px; color: var(--muted);
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
  .markdown-body { padding: 24px; background: transparent; }
  :root[data-width="phone"] .markdown-body { padding: 16px; }
</style>
</head>
<body>
<div class="bar">
  <strong>Profile preview</strong>
  <span class="seg" role="group" aria-label="Theme">
    <button type="button" data-theme-btn="light">Light</button><button type="button" data-theme-btn="dark">Dark</button>
  </span>
  <span class="seg" role="group" aria-label="Width">
    <button type="button" data-width-btn="desktop">Desktop</button><button type="button" data-width-btn="phone">Phone</button>
  </span>
  <span class="note">Rendered by GitHub's Markdown API on ${built}; images from assets/ on this computer. The view counter is a stand-in.</span>
</div>
<main>
  <div class="box">
    <header>${CONFIG.user} / README.md</header>
    <article class="markdown-body">
${body}
    </article>
  </div>
</main>
<script>
  // GitHub swaps <picture> images to match your GitHub theme; do the same for the buttons, not the OS setting.
  const pictures = [...document.querySelectorAll('picture')].map((p) => {
    const img = p.querySelector('img');
    const dark = p.querySelector('source[media*="dark"]');
    const item = { img, light: img.getAttribute('src'), dark: dark ? dark.getAttribute('srcset') : null };
    p.querySelectorAll('source').forEach((s) => s.remove());
    return item;
  });
  const root = document.documentElement;
  function apply(theme, width) {
    root.dataset.theme = theme;
    root.dataset.width = width;
    document.getElementById('css-light').disabled = theme === 'dark';
    document.getElementById('css-dark').disabled = theme === 'light';
    for (const p of pictures) if (p.dark) p.img.src = theme === 'dark' ? p.dark : p.light;
    document.querySelectorAll('[data-theme-btn]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.themeBtn === theme));
    document.querySelectorAll('[data-width-btn]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.widthBtn === width));
    history.replaceState(null, '', '#' + theme + '-' + width);
  }
  const hash = location.hash;
  let theme = /dark/.test(hash) ? 'dark' : /light/.test(hash) ? 'light' : matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  let width = /phone/.test(hash) ? 'phone' : 'desktop';
  document.querySelectorAll('[data-theme-btn]').forEach((b) => b.addEventListener('click', () => apply((theme = b.dataset.themeBtn), width)));
  document.querySelectorAll('[data-width-btn]').forEach((b) => b.addEventListener('click', () => apply(theme, (width = b.dataset.widthBtn))));
  apply(theme, width);
</script>
</body>
</html>
`;

await writeFile(OUT, page);
console.log(`Wrote ${OUT}. Open it in a browser to see the profile (light/dark and desktop/phone switches at the top).`);
