-- Only an explicit parent-facing reply enters this outbox; it has no path to
-- private case notes or safeguarding records.
create table khpos_private.parent_feedback_reply_outbox (
  school_id uuid not null, campus_id uuid not null, workspace_id uuid not null, source_id uuid not null,
  body text not null check (char_length(btrim(body)) between 2 and 2000),
  approved_by uuid not null, approved_at timestamptz not null default clock_timestamp(),
  delivered_at timestamptz,
  primary key (school_id,campus_id,workspace_id,source_id),
  foreign key(school_id,campus_id,workspace_id,source_id)
    references khpos_private.parent_feedback_inbox(school_id,campus_id,workspace_id,source_id)
);
alter table khpos_private.parent_feedback_reply_outbox enable row level security;
revoke all on khpos_private.parent_feedback_reply_outbox from public,anon,authenticated,service_role;

create function public.khpos_parent_feedback_inbox(p_actor uuid,p_school uuid,p_campus uuid,
  p_after_at timestamptz default null,p_after_id uuid default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare workspace uuid:=public.khpos_parent_feedback_scope(p_actor,p_school,p_campus);
begin
  return (select coalesce(jsonb_agg(to_jsonb(q) order by q."submittedAt" desc,q.id desc),'[]'::jsonb)
  from (
    select f.source_id as id, f.category, f.body, f.submitted_at as "submittedAt",
      o.body as "reply", o.delivered_at as "deliveredAt"
    from khpos_private.parent_feedback_inbox f
    left join khpos_private.parent_feedback_reply_outbox o using(school_id,campus_id,workspace_id,source_id)
    where f.school_id=p_school and f.campus_id=p_campus and f.workspace_id=workspace
      and (p_after_at is null or (f.submitted_at,f.source_id)<(p_after_at,p_after_id))
    order by f.submitted_at desc,f.source_id desc limit 25
  ) q);
end $$;

create function public.khpos_parent_feedback_prepare_reply(p_actor uuid,p_school uuid,p_campus uuid,p_source uuid,p_body text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare workspace uuid:=public.khpos_parent_feedback_scope(p_actor,p_school,p_campus);
declare saved khpos_private.parent_feedback_reply_outbox%rowtype;
begin
  if p_body is null or char_length(btrim(p_body)) not between 2 and 2000 then
    raise exception 'Invalid reply' using errcode='22023';
  end if;
  if not exists (select 1 from khpos_private.parent_feedback_inbox f
    where f.school_id=p_school and f.campus_id=p_campus and f.workspace_id=workspace and f.source_id=p_source)
  then raise exception 'Feedback not available' using errcode='42501'; end if;
  insert into khpos_private.parent_feedback_reply_outbox(school_id,campus_id,workspace_id,source_id,body,approved_by)
    values(p_school,p_campus,workspace,p_source,btrim(p_body),p_actor)
    on conflict (school_id,campus_id,workspace_id,source_id) do nothing;
  select * into strict saved from khpos_private.parent_feedback_reply_outbox r
    where r.school_id=p_school and r.campus_id=p_campus and r.workspace_id=workspace and r.source_id=p_source;
  if saved.body<>btrim(p_body) then
    raise exception 'A different reply has already been confirmed' using errcode='22023';
  end if;
  return jsonb_build_object('workspace',workspace,'body',saved.body,'deliveredAt',saved.delivered_at);
end $$;

create function public.khpos_parent_feedback_finish_reply(p_actor uuid,p_school uuid,p_campus uuid,p_workspace uuid,p_source uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
  if public.khpos_parent_feedback_scope(p_actor,p_school,p_campus) is distinct from p_workspace then
    raise exception 'Feedback pairing has changed' using errcode='42501';
  end if;
  update khpos_private.parent_feedback_reply_outbox
    set delivered_at=coalesce(delivered_at,clock_timestamp())
    where school_id=p_school and campus_id=p_campus and workspace_id=p_workspace and source_id=p_source;
  if not found then raise exception 'Feedback not available' using errcode='42501'; end if;
end $$;

revoke all on function public.khpos_parent_feedback_inbox(uuid,uuid,uuid,timestamptz,uuid) from public,anon,authenticated;
revoke all on function public.khpos_parent_feedback_prepare_reply(uuid,uuid,uuid,uuid,text) from public,anon,authenticated;
revoke all on function public.khpos_parent_feedback_finish_reply(uuid,uuid,uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.khpos_parent_feedback_inbox(uuid,uuid,uuid,timestamptz,uuid) to service_role;
grant execute on function public.khpos_parent_feedback_prepare_reply(uuid,uuid,uuid,uuid,text) to service_role;
grant execute on function public.khpos_parent_feedback_finish_reply(uuid,uuid,uuid,uuid,uuid) to service_role;
