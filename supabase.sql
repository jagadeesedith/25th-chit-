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

create table if not exists public.chit_shares (
  chit_id uuid primary key references public.chits(id) on delete cascade,
  share_token uuid not null default gen_random_uuid() unique,
  is_enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.chit_shares enable row level security;
revoke all on public.chit_shares from anon;
revoke all on public.chit_shares from authenticated;
grant select, insert, update on public.chit_shares to authenticated;

drop policy if exists "Read own chit shares" on public.chit_shares;
create policy "Read own chit shares" on public.chit_shares
  for select to authenticated
  using (
    exists (
      select 1 from public.chits
      where public.chits.id = chit_shares.chit_id
        and public.chits.owner_id = auth.uid()
    )
  );

drop policy if exists "Manage own chit shares" on public.chit_shares;
create policy "Manage own chit shares" on public.chit_shares
  for insert to authenticated
  with check (
    exists (
      select 1 from public.chits
      where public.chits.id = chit_shares.chit_id
        and public.chits.owner_id = auth.uid()
    )
  );

drop policy if exists "Update own chit shares" on public.chit_shares;
create policy "Update own chit shares" on public.chit_shares
  for update to authenticated
  using (
    exists (
      select 1 from public.chits
      where public.chits.id = chit_shares.chit_id
        and public.chits.owner_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.chits
      where public.chits.id = chit_shares.chit_id
        and public.chits.owner_id = auth.uid()
    )
  );

create or replace function public.get_public_chit_history(p_token uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'name', c.name,
    'settings', coalesce(c.state->'settings', '{}'::jsonb),
    'history', coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'month', record->'month',
            'startingPrice', record->'startingPrice',
            'groupBids', record->'groupBids',
            'group1Bid', record->'group1Bid',
            'group2Bid', record->'group2Bid',
            'commission', record->'commission',
            'actualGivenPerPerson', record->'actualGivenPerPerson',
            'settingsSnapshot', coalesce(record->'settingsSnapshot', c.state->'settings')
          )
          order by nullif(record->>'month', '')::integer
        )
        from jsonb_array_elements(coalesce(c.state->'history', '[]'::jsonb)) record
      ),
      '[]'::jsonb
    )
  )
  from public.chit_shares s
  join public.chits c on c.id = s.chit_id
  where s.share_token = p_token
    and s.is_enabled = true;
$$;

revoke all on function public.get_public_chit_history(uuid) from public;
grant execute on function public.get_public_chit_history(uuid) to anon, authenticated;
