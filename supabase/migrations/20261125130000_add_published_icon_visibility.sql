alter table public.published_icons
  add column hidden boolean not null default false;

grant select (hidden) on public.published_icons to anon, authenticated;
