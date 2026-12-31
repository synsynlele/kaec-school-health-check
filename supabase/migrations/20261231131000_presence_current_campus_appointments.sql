-- Use the current Lagos date, not merely an assignment's active status.
-- Active staff retain their independently authorised home-campus arrival
-- access, including explicitly worked pre-term dates.
do $migration$
declare target regprocedure; src text; revised text;
begin
 foreach target in array array[
  'public.khpos_ops_presence_action_server(uuid,uuid,text,jsonb)'::regprocedure,
  'public.khpos_ops_presence_workspace_server(uuid,uuid)'::regprocedure,
  'public.khpos_attendance_campuses_server(uuid,uuid,boolean)'::regprocedure,
  'khpos_private.ops_presence_leader(uuid,uuid,uuid,uuid,text[])'::regprocedure
 ] loop
  src:=pg_get_functiondef(target);
  -- Direct actor checks in these four routines all concern current appointment
  -- authority, not historical teaching/attendance attribution.
  revised:=replace(src,$old$a.user_id=p_actor and a.status='active'$old$,
    $new$a.user_id=p_actor and a.status='active'
      and a.start_date <= (now() at time zone 'Africa/Lagos')::date
      and (a.end_date is null or a.end_date >= (now() at time zone 'Africa/Lagos')::date)$new$);
  if revised=src then raise exception 'Current presence actor scope hook changed: %',target;end if;
  execute revised;
 end loop;
end $migration$;
