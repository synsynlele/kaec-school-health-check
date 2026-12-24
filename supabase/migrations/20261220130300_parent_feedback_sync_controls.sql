create table khpos_private.parent_feedback_sync_receipt (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  campus_id uuid not null,
  workspace_id uuid not null,
  actor_id uuid not null,
  completed_at timestamptz not null default clock_timestamp(),
  inserted integer not null check (inserted between 0 and 25),
  received integer not null check (received between inserted and 25),
  acknowledged boolean not null,
  source_ids uuid[] not null default '{}'::uuid[]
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

-- One durable outstanding acknowledgement per exact pilot binding. The inbox
-- and receipt commit together; replay uses stored IDs before exporting again.
create unique index parent_feedback_pending_ack on khpos_private.parent_feedback_sync_receipt(school_id,campus_id,workspace_id)
where not acknowledged and cardinality(source_ids)>0;

create function public.khpos_parent_feedback_pending_sync(p_actor uuid,p_school uuid,p_campus uuid,p_workspace uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare saved jsonb;
begin
  if public.khpos_parent_feedback_scope(p_actor,p_school,p_campus) is distinct from p_workspace then
    raise exception 'Feedback pairing has changed' using errcode='42501';
  end if;
  select jsonb_build_object('receiptId',r.id,'ids',r.source_ids,'inserted',r.inserted,'received',r.received,'acknowledged',r.acknowledged)
    into saved from khpos_private.parent_feedback_sync_receipt r
    where r.school_id=p_school and r.campus_id=p_campus and r.workspace_id=p_workspace and not r.acknowledged
      and cardinality(r.source_ids)>0;
  return saved;
end $$;

create function public.khpos_parent_feedback_receive_recorded(p_actor uuid,p_school uuid,p_campus uuid,p_workspace uuid,p_rows jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare received jsonb; saved jsonb; ids uuid[]; receipt_id uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended('parent-feedback:'||p_school::text||':'||p_campus::text,0));
  saved:=public.khpos_parent_feedback_pending_sync(p_actor,p_school,p_campus,p_workspace);
  if saved is not null then return saved; end if;
  received:=public.khpos_parent_feedback_receive(p_actor,p_school,p_campus,p_workspace,p_rows);
  select coalesce(array_agg(value::uuid),'{}'::uuid[]) into ids from jsonb_array_elements_text(received->'ids');
  insert into khpos_private.parent_feedback_sync_receipt(school_id,campus_id,workspace_id,actor_id,inserted,received,acknowledged,source_ids)
    values(p_school,p_campus,p_workspace,p_actor,(received->>'inserted')::int,cardinality(ids),cardinality(ids)=0,ids)
    returning id into receipt_id;
  return received||jsonb_build_object('receiptId',receipt_id,'received',cardinality(ids),'acknowledged',cardinality(ids)=0);
end $$;

create function public.khpos_parent_feedback_finish_sync(p_actor uuid,p_school uuid,p_campus uuid,p_workspace uuid,p_receipt uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
  if public.khpos_parent_feedback_scope(p_actor,p_school,p_campus) is distinct from p_workspace then
    raise exception 'Feedback pairing has changed' using errcode='42501';
  end if;
  update khpos_private.parent_feedback_sync_receipt set acknowledged=true
    where id=p_receipt and school_id=p_school and campus_id=p_campus and workspace_id=p_workspace;
  if not found then raise exception 'Feedback receipt not available' using errcode='42501'; end if;
end $$;

revoke all on function public.khpos_parent_feedback_pending_sync(uuid,uuid,uuid,uuid),
  public.khpos_parent_feedback_receive_recorded(uuid,uuid,uuid,uuid,jsonb),
  public.khpos_parent_feedback_finish_sync(uuid,uuid,uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.khpos_parent_feedback_pending_sync(uuid,uuid,uuid,uuid),
  public.khpos_parent_feedback_receive_recorded(uuid,uuid,uuid,uuid,jsonb),
  public.khpos_parent_feedback_finish_sync(uuid,uuid,uuid,uuid,uuid) to service_role;
