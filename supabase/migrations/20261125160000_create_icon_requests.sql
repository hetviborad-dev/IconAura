create table public.icon_request_votes (
  package_name text not null check (char_length(package_name) <= 255 and package_name ~ '^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z][A-Za-z0-9_]*)+$'),
  install_id uuid not null,
  app_name text not null check (char_length(app_name) between 1 and 100),
  requested_at timestamptz not null default now(),
  primary key (package_name, install_id)
);

create index icon_request_votes_install_time on public.icon_request_votes (install_id, requested_at);
alter table public.icon_request_votes enable row level security;
revoke all on public.icon_request_votes from anon, authenticated;
grant select on public.icon_request_votes to service_role;

create function public.request_app_icon(p_package_name text, p_app_name text, p_install_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(p_install_id::text, 0));
  if exists (
    select 1 from public.icon_request_votes
      where package_name = p_package_name and install_id = p_install_id
  ) then
    return;
  end if;
  if (
    select count(*) from public.icon_request_votes
      where install_id = p_install_id and requested_at >= now() - interval '24 hours'
  ) >= 30 then
    raise exception 'Daily icon request limit reached.';
  end if;
  insert into public.icon_request_votes (package_name, app_name, install_id)
    values (p_package_name, trim(p_app_name), p_install_id)
    on conflict do nothing;
end;
$$;

revoke all on function public.request_app_icon(text, text, uuid) from public;
grant execute on function public.request_app_icon(text, text, uuid) to anon, authenticated;

create view public.icon_request_queue as
select votes.package_name,
       (array_agg(votes.app_name order by votes.requested_at desc))[1] as app_name,
       count(*)::integer as request_count,
       max(votes.requested_at) as last_requested_at,
       icons.package_name as catalog_key,
       coalesce(not icons.hidden, false) as fulfilled
  from public.icon_request_votes as votes
  left join public.published_icons as icons
    on coalesce(icons.launch_package_name, icons.package_name) = votes.package_name
 group by votes.package_name, icons.package_name, icons.hidden;

revoke all on public.icon_request_queue from anon, authenticated;
grant select on public.icon_request_queue to service_role;
