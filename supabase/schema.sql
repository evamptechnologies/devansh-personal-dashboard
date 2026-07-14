-- Planner-Todo schema — run this in the Supabase SQL editor.
-- Matches the app's Row type (src/routes/index.tsx) in snake_case.

create table public.tasks (
  id          uuid primary key,
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  board_id    text not null,
  column_id   text not null,
  "values"    jsonb not null default '{}'::jsonb,
  remind_at_ms  bigint,
  remind_at_ist text not null default '',
  done        boolean not null default false,
  notified    boolean not null default false,
  created_at  bigint not null,
  sound       boolean not null default true
);

create index tasks_user_created_idx on public.tasks (user_id, created_at desc);

-- Row Level Security: each user can only touch their own rows.
alter table public.tasks enable row level security;

create policy "select own tasks" on public.tasks
  for select using (auth.uid() = user_id);

create policy "insert own tasks" on public.tasks
  for insert with check (auth.uid() = user_id);

create policy "update own tasks" on public.tasks
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "delete own tasks" on public.tasks
  for delete using (auth.uid() = user_id);

-- Realtime: broadcast changes on this table so other devices update live.
alter publication supabase_realtime add table public.tasks;
