create table khpos_private.parent_feedback_sync_receipt (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  campus_id uuid not null,
  workspace_id uuid not null,
  actor_id uuid not null,
  completed_at timestamptz not null default clock_timestamp(),
  inserted integer not null check (inserted between 0 and 25),
  received integer not null check (received between inserted and 25),
  acknowledged boolean not null
);
create index parent_feedback_sync_receipt_recent
  on khpos_private.parent_feedback_sync_receipt (school_id,campus_id,completed_at desc);
alter table khpos_private.parent_feedback_sync_receipt enable row level security;
revoke all on khpos_private.parent_feedback_sync_receipt from public,anon,authenticated,service_role;

create function public.khpos_parent_feedback_controls(p_actor uuid,p_school uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare c record; scope uuid; receipt jsonb; result jsonb:='[]'::jsonb;
begin
  for c in select campus_id from khpos_private.parent_feedback_pair where school_id=p_school and enabled loop
    begin
      scope:=public.khpos_parent_feedback_scope(p_actor,p_school,c.campus_id);
    exception when insufficient_privilege then
      continue;
    end;
    select jsonb_build_object('completedAt', r.completed_at, 'inserted', r.inserted,
      'received', r.received, 'acknowledged', r.acknowledged, 'mine', r.actor_id=p_actor)
    into receipt from khpos_private.parent_feedback_sync_receipt r
    where r.school_id=p_school and r.campus_id=c.campus_id and r.workspace_id=scope
    order by r.completed_at desc, r.id desc limit 1;
    result:=result||jsonb_build_array(jsonb_build_object('campus',c.campus_id,'receipt',receipt));
  end loop;
  return result;
end $$;

create function public.khpos_parent_feedback_record_sync(p_actor uuid,p_school uuid,p_campus uuid,p_workspace uuid,
  p_inserted integer,p_received integer,p_acknowledged boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
  if public.khpos_parent_feedback_scope(p_actor,p_school,p_campus) is distinct from p_workspace then
    raise exception 'Feedback pairing has changed' using errcode='42501';
  end if;
  insert into khpos_private.parent_feedback_sync_receipt
    (school_id,campus_id,workspace_id,actor_id,inserted,received,acknowledged)
  values (p_school,p_campus,p_workspace,p_actor,p_inserted,p_received,p_acknowledged);
end $$;
revoke all on function public.khpos_parent_feedback_controls(uuid,uuid) from public,anon,authenticated;
revoke all on function public.khpos_parent_feedback_record_sync(uuid,uuid,uuid,uuid,integer,integer,boolean) from public,anon,authenticated;
grant execute on function public.khpos_parent_feedback_controls(uuid,uuid) to service_role;
grant execute on function public.khpos_parent_feedback_record_sync(uuid,uuid,uuid,uuid,integer,integer,boolean) to service_role;
