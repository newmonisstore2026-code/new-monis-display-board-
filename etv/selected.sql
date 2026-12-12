create function public.nm_etv_maggona_selected_v11() returns jsonb
language sql stable security definer set search_path='' as $$
 with latest as (
 select p.id,s.items from display_private.playlists p
 join display_private.nm_v11_schedules s on s.playlist_id=p.id
 join display_private.publish_history h on h.playlist_id=p.id
 where p.id='d38f6eb4-c806-413b-a500-29a79ea3e2a3' and p.branch_id='test-v11' and p.name='Maggona'
 order by h.published_at desc limit 1)
 select coalesce(jsonb_agg(jsonb_build_object('path',x->>'path','seconds',i.duration_seconds,'end',x->>'end') order by i.position),'[]'::jsonb)
 from latest l cross join lateral jsonb_array_elements(l.items) with ordinality a(x,n)
 join display_private.playlist_items i on i.playlist_id=l.id and i.position=n-1
 join display_private.media m on m.id=i.media_id and m.object_path='test-v11/'||(x->>'path')
 where (x->>'path') ~ '^[a-f0-9]{64}[.](jpg|png|webp|mp4)$'
 and coalesce(nullif(x->>'start','')::timestamp,'-infinity') <= now() at time zone 'Asia/Colombo'
 and coalesce(nullif(x->>'end','')::timestamp,'infinity') > now() at time zone 'Asia/Colombo'
$$;
revoke all on function public.nm_etv_maggona_selected_v11() from public,anon,authenticated;
grant execute on function public.nm_etv_maggona_selected_v11() to service_role;
