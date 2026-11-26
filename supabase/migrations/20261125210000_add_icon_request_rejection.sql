alter table public.icon_request_moderation
  add column rejected_at timestamptz,
  add column rejection_reason text check (char_length(rejection_reason) between 1 and 500);

update public.icon_request_moderation
  set rejected_at = now(), hidden = false
  where removed and rejected_at is null;

create or replace view public.icon_request_queue as
select votes.package_name,
       coalesce(moderation.display_name, (array_agg(votes.app_name order by votes.requested_at desc))[1]) as app_name,
       case when moderation.rejected_at is not null and max(votes.requested_at) > moderation.rejected_at
         then count(*) filter (where votes.requested_at > moderation.rejected_at)::integer
         else count(*)::integer end as request_count,
       max(votes.requested_at) as last_requested_at,
       icons.package_name as catalog_key,
       coalesce(not icons.hidden, false) as fulfilled,
       coalesce(moderation.hidden, false) as hidden,
       coalesce(moderation.removed and max(votes.requested_at) <= moderation.rejected_at, false) as removed,
       moderation.rejection_reason
  from public.icon_request_votes as votes
  left join public.published_icons as icons
    on coalesce(icons.launch_package_name, icons.package_name) = votes.package_name
  left join public.icon_request_moderation as moderation on moderation.package_name = votes.package_name
 group by votes.package_name, icons.package_name, icons.hidden, moderation.display_name,
          moderation.hidden, moderation.removed, moderation.rejected_at, moderation.rejection_reason;

create function public.get_icon_request_rejections(p_install_id uuid)
returns table (package_name text, rejection_reason text)
language sql
stable
security definer
set search_path = ''
as $$
  select votes.package_name, moderation.rejection_reason
    from public.icon_request_votes as votes
    join public.icon_request_moderation as moderation using (package_name)
   where votes.install_id = p_install_id and moderation.removed
     and votes.requested_at <= moderation.rejected_at;
$$;

create function public.retry_app_icon_request(p_package_name text, p_app_name text, p_install_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(p_install_id::text, 0));
  delete from public.icon_request_votes as votes
    using public.icon_request_moderation as moderation
    where votes.package_name = p_package_name and votes.install_id = p_install_id
      and moderation.package_name = votes.package_name and moderation.removed
      and votes.requested_at <= moderation.rejected_at;
  perform public.request_app_icon(p_package_name, p_app_name, p_install_id);
end;
$$;

revoke all on function public.get_icon_request_rejections(uuid) from public;
revoke all on function public.retry_app_icon_request(text, text, uuid) from public;
grant execute on function public.get_icon_request_rejections(uuid) to anon, authenticated;
grant execute on function public.retry_app_icon_request(text, text, uuid) to anon, authenticated;
