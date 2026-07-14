# Planner-Todo — Devansh Personal Dashboard

**Plan it. Do it. Done.** A multi-board planner & to-do app with pop-up reminders at exact IST (Asia/Kolkata) times, realtime multi-device sync, and PWA install support for Android/iOS/desktop.

Built with **TanStack Start** (React 19), **Vite 8**, **Tailwind CSS v4**, **shadcn/ui**, and **Supabase** (auth + Postgres + realtime). Deploys to **Vercel** via Nitro.

## Features

- **5 boards**: 2026 Objectives, Opportunities Pipeline, Top Ideas, Departments, Weekly Sync — plus a Dashboard overview with upcoming reminders.
- **Reminders**: pop-up alarm dialog + browser notification + looping beep at the exact IST time you set, with snooze and per-task sound toggle.
- **Multi-device sync**: tasks live in a Supabase `tasks` table (row-level security per user) with a realtime subscription — edits on one device appear live on another.
- **Auth**: email/password sign-in via Supabase; each user sees only their own tasks. Tasks saved in localStorage by older versions are imported automatically on first sign-in.
- **PWA**: installable on Android (Chrome → Install app), iOS (Safari → Share → Add to Home Screen), and desktop Chrome.
- **Light/dark gradient theme.**

## Local development

Requires [Bun](https://bun.sh).

```sh
bun install
cp .env.example .env.local   # then fill in your Supabase values
bun run dev                  # http://localhost:8080
```

### Environment variables

| Variable | Where to find it |
| --- | --- |
| `VITE_SUPABASE_URL` | Supabase dashboard → Project Settings → Data API → Project URL |
| `VITE_SUPABASE_ANON_KEY` | Supabase dashboard → Project Settings → API Keys → anon public |

`.env*` files are gitignored — never commit keys.

## Supabase setup (one-time)

1. Create a free project at [supabase.com](https://supabase.com).
2. In the **SQL Editor**, run [`supabase/schema.sql`](supabase/schema.sql) — creates the `tasks` table, row-level-security policies, and enables realtime.
3. In **Authentication → Sign In / Providers**, make sure **Email** is enabled (optionally disable "Confirm email" for frictionless signup).
4. Copy the Project URL + anon key into `.env.local` (locally) and into Vercel project env vars (for deploys).

## Build & deploy (Vercel)

```sh
bun run build   # outputs .vercel/output (Vercel Build Output API) via the Nitro "vercel" preset
```

Deploy by importing this repo at [vercel.com/new](https://vercel.com/new):

1. Framework is auto-detected via Nitro; build command `bun run build`.
2. Add env vars `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (Production + Preview).
3. Deploy. The service worker (`sw.js`) and `manifest.webmanifest` are served from the static output, so the deployed site is installable as a PWA.

## Project layout

```
src/
  routes/          file-based routes (__root.tsx = shell, index.tsx = the whole app)
  components/      auth screen + shadcn/ui primitives (components/ui/)
  lib/             supabase client, error helpers, cn()
  assets/          logo
public/            favicon, PWA manifest + icons
supabase/          schema.sql (tasks table + RLS + realtime)
scripts/           postbuild-pwa.mjs (copies sw.js into .vercel/output/static)
```
