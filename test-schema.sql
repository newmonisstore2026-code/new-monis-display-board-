-- All store names are rehearsal lanes under one test branch.
create table display_private.nm_v11_schedules(playlist_id uuid primary key references display_private.playlists(id),items jsonb not null);
 revoke all on display_private.nm_v11_schedules from public,anon,authenticated;
create function public.nm_v11_test(target text, playlist jsonb default null, expected text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  previous uuid;
  prior jsonb;
  pid uuid;
  mid uuid;
  entry jsonb;
  pos integer := 0;
  path text;
  mime text;
begin
  if auth.uid() is null or (auth.jwt()->'app_metadata'->>'nm_display_role') is distinct from 'admin'
  then raise exception 'Admin required'; end if;
  if target is null or target not in ('Maggona','Panadura','Welipanna')
  then raise exception 'Invalid test lane'; end if;
  if playlist is not null then
    perform pg_advisory_xact_lock(hashtext('test-v11/'||target));
  end if;
  select p.id, s.items into previous,prior
    from display_private.playlists p
    join display_private.nm_v11_schedules s on s.playlist_id=p.id
    join display_private.publish_history h on h.playlist_id=p.id
    where p.branch_id='test-v11' and p.name=target
    order by h.published_at desc limit 1;
  if playlist is null then
    return jsonb_build_object('items',coalesce(prior,'[]'::jsonb),'revision',previous);
  end if;
  if previous::text is distinct from expected or prior=playlist then raise exception 'Duplicate or stale publication'; end if;
  if jsonb_typeof(playlist)<>'array' or jsonb_array_length(playlist)>500 then raise exception 'Invalid playlist'; end if;
  insert into display_private.playlists(branch_id,name) values('test-v11',target) returning id into pid;
  for entry in select jsonb_array_elements(playlist) loop
    path:=entry->>'path';
    if path is null or path !~ '^[0-9a-f]{64}[.](jpg|png|webp|mp4)$'
      or jsonb_typeof(entry->'seconds') is distinct from 'number'
      or coalesce(entry->>'start','') !~ '^([0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2})?$'
      or coalesce(entry->>'end','') !~ '^([0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2})?$'
      or nullif(entry->>'start','')::timestamp >= nullif(entry->>'end','')::timestamp
    then raise exception 'Invalid test item'; end if;
    select metadata->>'mimetype' into strict mime from storage.objects
      where bucket_id='nm-display-media' and name='test-v11/'||path;
    insert into display_private.media(object_path,name,mime_type,created_by)
      values('test-v11/'||path,path,mime,auth.uid()) on conflict(object_path) do nothing;
    select id into strict mid from display_private.media where object_path='test-v11/'||path;
    insert into display_private.playlist_items(playlist_id,media_id,position,duration_seconds)
      values(pid,mid,pos,(entry->>'seconds')::int);
    pos:=pos+1;
  end loop;
  insert into display_private.nm_v11_schedules values(pid,playlist);
  insert into display_private.publish_history(playlist_id,published_by,published_at)
    values(pid,auth.uid(),clock_timestamp());
  return jsonb_build_object('items',playlist,'revision',pid);
end $$;
revoke all on function public.nm_v11_test(text,jsonb,text) from public,anon;
grant execute on function public.nm_v11_test(text,jsonb,text) to authenticated;
