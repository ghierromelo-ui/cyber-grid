# Cyber-Grid website: setup

The website lives at `/` (source in `src/site/`) and the game at `/play/` (source in `src/app/`).
Both are built together by `npm run build` into `dist/` and deployed to GitHub Pages by
`.github/workflows/deploy.yml` on every push to `main`.

Address once deployed: **https://ghierromelo-ui.github.io/cyber-grid/**

Until accounts are set up, everything still works: players play as guests, progress saves in
their browser, and the leaderboard shows its empty state. Guest progress moves to the player's
account the first time they sign in.

## 1. Turn on GitHub Pages (2 minutes)

1. GitHub → the `cyber-grid` repository → **Settings → Pages**.
2. Under **Build and deployment → Source**, choose **GitHub Actions**.
3. Open the **Actions** tab and run **Deploy website** (or push any commit). When it finishes,
   the site is live at the address above.

## 2. Create the accounts backend on Supabase (10 minutes, free tier)

1. Sign up at supabase.com and create a new project. Pick a region close to your players.
2. **SQL Editor → New query**: paste all of `supabase/schema.sql` and press **Run**.
   This creates the `profiles` table (private cloud saves) and the `leaderboard` table
   (public top players), each protected by row-level security.
3. **Authentication → URL Configuration**:
   - **Site URL**: `https://ghierromelo-ui.github.io/cyber-grid/`
   - **Redirect URLs**: add `https://ghierromelo-ui.github.io/cyber-grid/**`
     (and `http://localhost:5173/**` if you also test locally).
4. **Authentication → Providers**:
   - **Email** is on by default. Keep "Confirm email" on so accounts are verified.
   - **Google** (optional): create an OAuth client in Google Cloud Console
     (APIs & Services → Credentials → OAuth client ID → Web application), add the callback URL
     Supabase shows you, then paste the client ID and secret into Supabase.
   - **Discord** (optional): same idea at discord.com/developers → New Application → OAuth2.
   - A provider you don't enable just shows an error if someone clicks its button, so either
     enable both or tell me and I'll hide the ones you don't use.
5. **Project Settings → API**: copy the **Project URL** and the **anon public** key.

## 3. Connect the site to Supabase

GitHub → repository → **Settings → Secrets and variables → Actions → Variables** tab →
**New repository variable**, twice:

| Name | Value |
| --- | --- |
| `VITE_SUPABASE_URL` | the Project URL, like `https://abcd1234.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | the **anon public** key |

The anon key is designed to be public: it ships inside the web page, and the row-level security
rules in `schema.sql` are what keep each player's save private. Never use the `service_role` key
here. (Secrets with the same names work too.)

Then re-run **Deploy website** in the Actions tab. Sign-in, cloud saves and the leaderboard
switch on automatically.

## Local development

```sh
npm install
npm run dev            # site at http://localhost:5173/, game at /play/
```

To test accounts locally, create `.env.local` (git-ignored) with the two `VITE_SUPABASE_*`
values.

`npm run build:artifact` builds the game alone (no accounts, no website) into `dist-artifact/`
for the Claude artifact version.

## Known limits of this first version

- Leaderboard rows are written by the player's own browser after each match. The database only
  lets a player write their own row and checks the numbers are in range, but a determined player
  could still post a fake rank. Before running prizes or a public competition, move match
  results to a server-side check (a Supabase Edge Function).
- Profiles sync when a player signs in and on every save; if the same account plays on two
  devices at the same time, the last save wins.
