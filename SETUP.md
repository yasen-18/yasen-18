# Setup

The pictures, the daily redraw and the jam work as soon as this is on GitHub. Only the live setlist needs setting up.

## Live setlist

You need Spotify Premium (Spotify asks for it before an app may use its data), a free Vercel account and Node 20 or newer.

**1. Make a Spotify app**

1. Open the [Spotify dashboard](https://developer.spotify.com/dashboard) and click **Create app**.
2. Pick any name and description. Set the redirect URI to exactly `http://127.0.0.1:8888/callback`, and tick **Web API** if it asks.
3. Save. The app's settings show the **Client ID** and, behind **View client secret**, the secret.

**2. Connect your account**

1. In this folder, copy `.env.example` to a new file called `.env` and paste the two keys into it.
2. Run `node --env-file=.env scripts/spotify-login.mjs`
3. Open the link it prints and press **Agree**. A third key, `SPOTIFY_REFRESH_TOKEN`, is saved in `.env`.

Git ignores `.env`. Never share it or paste it anywhere except Vercel.

**3. Put the setlist online** (after this is on GitHub)

1. On [Vercel](https://vercel.com/new), import the `yasen-18` repository.
2. Under **Environment Variables**, add the three lines from `.env`. Leave the other settings alone and deploy.
3. Open `https://<your project>.vercel.app/api/setlist`. You should see your song.
4. In `README.md`, replace the address of `setlist.svg` with that one.

**Every 180 days** Spotify ends the login and the setlist goes back to your favourite bands. Repeat part 2, update `SPOTIFY_REFRESH_TOKEN` on Vercel and redeploy.

## How the jam works

A button opens a new issue with a title like `jam: E3 T`: string, fret, then T for thumb or P for pop. When the visitor submits it, [jam.yml](.github/workflows/jam.yml) checks the title, adds the note to `data/jam.json`, redraws the tab, replies and closes the issue. The picture can take a few minutes to change, because GitHub keeps a copy of it.

To remove a note, delete its line in `data/jam.json` and run the command below.

## Changing things

Words are in `README.md`; games, tickets, the signature dish and the song are in `scripts/config.mjs`. After editing `config.mjs`, run `node scripts/draw.mjs --static` and commit the result.
