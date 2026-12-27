create table if not exists public.chits (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users(id) on delete cascade,
 name text not null check (length(trim(name)) > 0),
 state jsonb not null check (jsonb_typeof(state) = 'object'),
 revision integer not null default 0,
 created_at timestamptz not null default now()
);
alter table public.chits enable row level security;
revoke all on public.chits from anon;
grant select, insert, update on public.chits to authenticated;
create policy "Read own chits" on public.chits for select to authenticated using (auth.uid() = owner_id);
create policy "Create own chits" on public.chits for insert to authenticated with check (auth.uid() = owner_id);
create policy "Update own chits" on public.chits for update to authenticated using (auth.uid() = owner_id) with check (auth.uid() = owner_id);
