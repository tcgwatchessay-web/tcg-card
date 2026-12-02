-- Jalankan sekali di Supabase SQL Editor untuk sinkronisasi Collection, List Sold, Keuangan & Batch antar perangkat (Laptop & HP)
create table if not exists public.user_vault (
  vault_id text primary key,
  cards jsonb not null default '[]'::jsonb,
  sales jsonb not null default '[]'::jsonb,
  transactions jsonb not null default '[]'::jsonb,
  batches jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.user_vault enable row level security;

drop policy if exists "Allow public read user_vault" on public.user_vault;
create policy "Allow public read user_vault"
  on public.user_vault for select
  using (true);

drop policy if exists "Allow public write user_vault" on public.user_vault;
create policy "Allow public write user_vault"
  on public.user_vault for all
  using (true)
  with check (true);
