alter table public.published_icons
  add column launch_package_name text
  check (launch_package_name ~ '^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z][A-Za-z0-9_]*)+$');

create unique index published_icons_launch_package_unique
  on public.published_icons (coalesce(launch_package_name, package_name));

grant select (launch_package_name) on public.published_icons to anon, authenticated;
