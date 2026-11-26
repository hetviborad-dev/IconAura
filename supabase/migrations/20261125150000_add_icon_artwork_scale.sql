alter table public.published_icons
  add column artwork_scale integer not null default 100 check (artwork_scale between 60 and 130);

grant select (artwork_scale) on public.published_icons to anon, authenticated;
