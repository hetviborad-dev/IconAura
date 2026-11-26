create or replace view public.icon_request_queue as
select votes.package_name,
       coalesce(moderation.display_name, (array_agg(votes.app_name order by votes.requested_at desc))[1]) as app_name,
       count(*)::integer as request_count,
       max(votes.requested_at) as last_requested_at,
       icons.package_name as catalog_key,
       coalesce(not icons.hidden, false) as fulfilled,
       coalesce(moderation.hidden, false) as hidden,
       coalesce(moderation.removed, false) as removed
  from public.icon_request_votes as votes
  left join public.published_icons as icons
    on coalesce(icons.launch_package_name, icons.package_name) = votes.package_name
  left join public.icon_request_moderation as moderation
    on moderation.package_name = votes.package_name

 group by votes.package_name, icons.package_name, icons.hidden, moderation.display_name, moderation.hidden, moderation.removed;
