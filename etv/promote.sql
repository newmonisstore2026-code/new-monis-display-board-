-- A TEST publication cannot move the live pointer. Only explicit promotions do.
create table display_private.nm_maggona_releases (
 seq bigint generated always as identity primary key,
 revision uuid not null references display_private.nm_v11_schedules(playlist_id),
 approved_by uuid not null,
 approved_at timestamptz not null default clock_timestamp()
);
revoke all on display_private.nm_maggona_releases from public,anon,authenticated;
alter table display_private.nm_maggona_releases enable row level security;

create function public.nm_promote_maggona(candidate uuid default null, expected_live uuid default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare
 live uuid;
 latest uuid;
 entries jsonb;
begin
 if auth.uid() is null or (auth.jwt()->'app_metadata'->>'nm_display_role') is distinct from 'admin'
 then raise exception 'Admin required'; end if;
 perform pg_advisory_xact_lock(hashtext('test-v11/Maggona'));
 select coalesce((select revision from display_private.nm_maggona_releases order by seq desc limit 1),
 'd38f6eb4-c806-413b-a500-29a79ea3e2a3'::uuid) into live;
 if candidate is null then return live; end if;
 if live is distinct from expected_live or candidate=live then raise exception 'Duplicate or stale promotion'; end if;
 select p.id,s.items into latest,entries from display_private.playlists p
 join display_private.nm_v11_schedules s on s.playlist_id=p.id
 join display_private.publish_history h on h.playlist_id=p.id
 where p.branch_id='test-v11' and p.name='Maggona' order by h.published_at desc limit 1;
 if latest is distinct from candidate or jsonb_array_length(entries)=0 or entries=(
 select items from display_private.nm_v11_schedules where playlist_id=live)
 then raise exception 'Duplicate, empty or stale TEST playlist'; end if;
 if exists(select from jsonb_array_elements(entries) x where
  not ((x->>'seconds')::int between 1 and 3600) or not exists(
   select from storage.objects o where o.bucket_id='nm-display-media' and o.name='test-v11/'||(x->>'path')))
 then raise exception 'Check media and duration'; end if;
 if not exists(select from jsonb_array_elements(entries) x where
 coalesce(nullif(x->>'end','')::timestamp,'infinity') > now() at time zone 'Asia/Colombo'
 and coalesce(nullif(x->>'start','')::timestamp,'-infinity') <= now() at time zone 'Asia/Colombo')
 then raise exception 'Include an active advertisement'; end if;
 insert into display_private.nm_maggona_releases(revision,approved_by) values(candidate,auth.uid());
 return candidate;
end $$;
revoke all on function public.nm_promote_maggona(uuid,uuid) from public,anon;
grant execute on function public.nm_promote_maggona(uuid,uuid) to authenticated;
create or replace function public.nm_etv_maggona_selected_v11() returns jsonb
language sql stable security definer set search_path='' as $$
 with latest as (
 select p.id,s.items from display_private.playlists p
 join display_private.nm_v11_schedules s on s.playlist_id=p.id
 join display_private.publish_history h on h.playlist_id=p.id
 where p.id=coalesce((select revision from display_private.nm_maggona_releases order by seq desc limit 1),'d38f6eb4-c806-413b-a500-29a79ea3e2a3'::uuid) and p.branch_id='test-v11' and p.name='Maggona'
 order by h.published_at desc limit 1)
 select coalesce(jsonb_agg(jsonb_build_object('path',x->>'path','seconds',i.duration_seconds,'end',x->>'end') order by i.position),'[]'::jsonb)
 from latest l cross join lateral jsonb_array_elements(l.items) with ordinality a(x,n)
 join display_private.playlist_items i on i.playlist_id=l.id and i.position=n-1
 join display_private.media m on m.id=i.media_id and m.object_path='test-v11/'||(x->>'path')
 where (x->>'path') ~ '^[a-f0-9]{64}[.](jpg|png|webp|mp4)$'
 and coalesce(nullif(x->>'start','')::timestamp,'-infinity') <= now() at time zone 'Asia/Colombo'
 and coalesce(nullif(x->>'end','')::timestamp,'infinity') > now() at time zone 'Asia/Colombo'
$$;
