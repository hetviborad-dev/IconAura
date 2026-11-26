create or replace function public.request_app_icon(p_package_name text, p_app_name text, p_install_id uuid)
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
  if (
    select count(*)
      from public.icon_request_votes as votes
      left join public.icon_request_moderation as moderation using (package_name)
     where votes.install_id = p_install_id
       and not coalesce(moderation.removed and votes.requested_at <= moderation.rejected_at, false)
       and not exists (
         select 1 from public.published_icons as icon
          where coalesce(icon.launch_package_name, icon.package_name) = votes.package_name
            and not icon.hidden
       )
  ) >= 3 then
    raise exception 'You can have up to 3 pending icon requests.';
  end if;
  insert into public.icon_request_votes (package_name, app_name, install_id)
    values (p_package_name, trim(p_app_name), p_install_id)
    on conflict do nothing;
end;
$$;
