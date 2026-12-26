# Cyber-Grid website: setup

The website lives at `/` (source in `src/site/`) and the game at `/play/` (source in `src/app/`).
Both are built together by `npm run build` into `dist/` and deployed to GitHub Pages by
`.github/workflows/deploy.yml` on every push to `main`.

Address once deployed: **https://ghierromelo-ui.github.io/cyber-grid/**

Until accounts are set up, everything still works: players play as guests, progress saves in
their browser, and the leaderboard shows its empty state. Guest progress moves to the player's
account the first time they sign in.

## 1. GitHub Pages (done)

The repository is public and Pages deploys from GitHub Actions. To set it up again elsewhere:

1. GitHub → the `cyber-grid` repository → **Settings → Pages**.
2. Under **Build and deployment → Source**, choose **GitHub Actions**.
3. Open the **Actions** tab and run **Deploy website** (or push any commit). When it finishes,
   the site is live at the address above.

## 2. Accounts backend (done)

The Supabase project `cyxwrjvexitgjfbsehvo` is set up: the `profiles` and `leaderboard` tables,
their row-level security rules and table access from `supabase/schema.sql` are applied, and the
project address and publishable key are in the committed `.env` file. The publishable key is
designed to be public; never put the `service_role` or secret key in this repository.

Dashboard settings (done; not reachable from code):

- **Authentication → URL Configuration**: Site URL and Redirect URLs point at
  `https://ghierromelo-ui.github.io/cyber-grid/`.
- **Confirm email is off**, so new players are signed in straight away. Supabase's built-in
  email only reaches your own Supabase team, so password-reset emails won't reach players until
  you add an email service under **Authentication → Emails → SMTP Settings**.

Optional:

- **Google / Discord sign-in.** Enable them under Authentication → Providers with a
   client ID and secret from Google Cloud Console or the Discord developer portal. The buttons
   appear on the site automatically once a provider is enabled.

## Local development

```sh
npm install
npm run dev            # site at http://localhost:5173/, game at /play/
```

Local builds use the live project from `.env`. To point at a different project, put the two
`VITE_SUPABASE_*` values in `.env.local` (git-ignored). Tests never contact Supabase.

`npm run build:artifact` builds the game alone (no accounts, no website) into `dist-artifact/`
for the Claude artifact version.

## Known limits of this first version

- Leaderboard rows are written by the player's own browser after each match. The database only
  lets a player write their own row and checks the numbers are in range, but a determined player
  could still post a fake rank. Before running prizes or a public competition, move match
  results to a server-side check (a Supabase Edge Function).
- Profiles sync when a player signs in and on every save; if the same account plays on two
  devices at the same time, the last save wins.

## Adding a new bot frame

The website's Frames section, frame tabs and leaderboard icons list every Rig in `RIGS`
(src/engine/content.ts) by themselves, in that order. For a new Rig, the game needs:

- its entry in `RIGS`, plus `RIG_INFO` and `RIG_COLOR` (src/app/rigInfo.ts);
- its stand and victory pictures in `RIG_PORTRAIT` (src/app/rigArt.ts).

TypeScript and `src/app/rigArt.test.ts` refuse to build or pass until all of these exist.
The "Free" or "Unlock with Cred" label comes from the Shop: a Rig sold there shows as an unlock.
Optional: add a trailer still for its panel background in `RIG_SCENE` (src/site/Site.tsx);
without one it uses the general battle shot.

## Logo

The logo art lives in src/app/assets/brand/ (full logo, emblem, lettering) and is shared by the
game and the site through src/app/brand.ts. Browser and app icons are in public/ (icon-48.png,
icon-192.png, icon-512.png, icon-maskable-512.png, apple-touch-icon.png); og.jpg is the link preview.
