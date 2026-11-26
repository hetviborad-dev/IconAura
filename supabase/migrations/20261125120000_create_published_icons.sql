create table public.published_icons (
  package_name text primary key check (package_name ~ '^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z][A-Za-z0-9_]*)+$'),
  name text not null check (char_length(name) between 1 and 100),
  icon text not null check (icon ~ '^#[[:xdigit:]]{6}$'),
  background text not null check (background ~ '^#[[:xdigit:]]{6}$'),
  mask text not null check (char_length(mask) between 1 and 12288),
  source_svg text not null check (octet_length(source_svg) <= 65536)
);

alter table public.published_icons enable row level security;
revoke all on public.published_icons from anon, authenticated;
grant select (package_name, name, icon, background, mask) on public.published_icons to anon, authenticated;
grant all on public.published_icons to service_role;
create policy "Read published icons" on public.published_icons for select to anon, authenticated using (true);
