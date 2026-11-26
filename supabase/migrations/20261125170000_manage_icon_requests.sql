create table public.icon_request_moderation (
  package_name text primary key check (char_length(package_name) <= 255 and package_name ~ '^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z][A-Za-z0-9_]*)+$'),
  display_name text check (char_length(display_name) between 1 and 100),
  hidden boolean not null default false,
  removed boolean not null default false
);

alter table public.icon_request_moderation enable row level security;
revoke all on public.icon_request_moderation from anon, authenticated;
grant select, insert, update on public.icon_request_moderation to service_role;

create or replace view public.icon_request_queue as
select votes.package_name,
       coalesce(moderation.display_name, (array_agg(votes.app_name order by votes.requested_at desc))[1]) as app_name,
       count(*)::integer as request_count,
       max(votes.requested_at) as last_requested_at,
       icons.package_name as catalog_key,
       coalesce(not icons.hidden, false) as fulfilled,
       coalesce(moderation.hidden, false) as hidden
  from public.icon_request_votes as votes
  left join public.published_icons as icons
    on coalesce(icons.launch_package_name, icons.package_name) = votes.package_name
  left join public.icon_request_moderation as moderation
    on moderation.package_name = votes.package_name
 where not coalesce(moderation.removed, false)
 group by votes.package_name, icons.package_name, icons.hidden, moderation.display_name, moderation.hidden;
