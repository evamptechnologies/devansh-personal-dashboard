# Planner-Todo

A TanStack Start (React 19 + Vite 8 + Tailwind v4) planner/to-do app.

- **Routing:** file-based under `src/routes/` (see `src/routes/README.md`). `src/routeTree.gen.ts` is auto-generated — never edit by hand.
- **Package manager:** Bun (`bun install`, `bun run dev`, `bun run build`).
- **Deployment:** Vercel via the Nitro vite plugin (`nitro({ preset: "vercel" })` in `vite.config.ts`).
- **Backend:** Supabase (auth + `tasks` table + realtime). Client in `src/lib/supabase.ts`; env vars `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` in `.env.local` (not committed).
- **UI:** shadcn/ui components in `src/components/ui/`, `@/*` alias maps to `src/*`.
