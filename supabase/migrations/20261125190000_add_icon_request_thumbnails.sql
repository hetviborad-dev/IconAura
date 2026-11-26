alter table public.icon_request_votes add column thumbnail_png text
  check (length(thumbnail_png) <= 65536 and thumbnail_png ~ '^iVBORw0KGgo[A-Za-z0-9+/]*={0,2}$');

create function public.request_app_icon_with_thumbnail(
  p_package_name text, p_app_name text, p_install_id uuid, p_thumbnail_png text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.request_app_icon(p_package_name, p_app_name, p_install_id);
  update public.icon_request_votes
     set thumbnail_png = p_thumbnail_png
   where package_name = p_package_name and install_id = p_install_id and thumbnail_png is null;
end;
$$;

revoke all on function public.request_app_icon_with_thumbnail(text, text, uuid, text) from public;
grant execute on function public.request_app_icon_with_thumbnail(text, text, uuid, text) to anon, authenticated;

create or replace view public.icon_request_queue as
select votes.package_name,
       coalesce(moderation.display_name, (array_agg(votes.app_name order by votes.requested_at desc))[1]) as app_name,
       count(*)::integer as request_count,
       max(votes.requested_at) as last_requested_at,
       icons.package_name as catalog_key,
       coalesce(not icons.hidden, false) as fulfilled,
       coalesce(moderation.hidden, false) as hidden,
       coalesce(moderation.removed, false) as removed,
       (array_agg(votes.thumbnail_png order by votes.requested_at desc)
         filter (where votes.thumbnail_png is not null))[1] as thumbnail_png
  from public.icon_request_votes as votes
  left join public.published_icons as icons
    on coalesce(icons.launch_package_name, icons.package_name) = votes.package_name
  left join public.icon_request_moderation as moderation
    on moderation.package_name = votes.package_name

 group by votes.package_name, icons.package_name, icons.hidden, moderation.display_name, moderation.hidden, moderation.removed;
