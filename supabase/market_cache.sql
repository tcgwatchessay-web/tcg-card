-- Jalankan sekali di Supabase SQL Editor untuk mengaktifkan cache harga & Last Sold (12 jam)
create table if not exists public.market_cache (
  cache_key text primary key,
  payload jsonb not null,
  updated_at timestamptz not null default now()
);

create index if not exists idx_market_cache_updated_at
  on public.market_cache (updated_at desc);

alter table public.market_cache enable row level security;

create policy "Allow public read market_cache"
  on public.market_cache for select
  using (true);

create policy "Allow service insert/update market_cache"
  on public.market_cache for all
  using (true)
  with check (true);
