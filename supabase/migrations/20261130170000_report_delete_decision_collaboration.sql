-- School-scoped report retirement and decision consultation/copy. No approval authority is delegated.
alter table public.khpos_report_types add column if not exists deleted_at timestamptz;

create or replace function public.khpos_report_delete_type_server(p_actor uuid,p_school uuid,p_type uuid,p_version integer,p_note text)
returns uuid language plpgsql security definer set search_path='' as $$
declare t public.khpos_report_types%rowtype;
begin
 if not khpos_private.ops_hpd_has_membership(p_actor,p_school) then raise exception 'Active school membership is required.'; end if;
 select * into t from public.khpos_report_types where id=p_type and school_id=p_school for update;
 if not found or not khpos_private.announcements_publish_scope(p_actor,p_school,t.campus_id,t.unit_id) then raise exception 'Report type is outside your management authority.'; end if;
 if t.deleted_at is not null or t.version is distinct from p_version then raise exception 'Report type changed. Refresh before deleting.'; end if;
 if length(btrim(coalesce(p_note,''))) not between 5 and 3000 then raise exception 'Explain why the schedule is being deleted.'; end if;
 if exists(select 1 from public.khpos_reports where type_id=t.id) then
   update public.khpos_report_types set status='archived',deleted_at=now(),version=version+1,updated_at=now() where id=t.id;
   insert into public.khpos_report_events(school_id,type_id,actor_id,action,snapshot,note) values(p_school,t.id,p_actor,'type_delete_preserve_history',to_jsonb(t),btrim(p_note));
 else
   update public.khpos_report_events set type_id=null where type_id=t.id and school_id=p_school;
   insert into public.khpos_report_events(school_id,actor_id,action,snapshot,note) values(p_school,p_actor,'type_delete',to_jsonb(t)||jsonb_build_object('deletedTypeId',t.id),btrim(p_note));
   delete from public.khpos_report_types where id=t.id and school_id=p_school;
 end if;
 return t.id;
end; $$;
revoke all on function public.khpos_report_delete_type_server(uuid,uuid,uuid,integer,text) from public,anon,authenticated;
grant execute on function public.khpos_report_delete_type_server(uuid,uuid,uuid,integer,text) to service_role;

create or replace function khpos_private.guard_deleted_report_type() returns trigger language plpgsql set search_path='' as $$
begin
 if old.deleted_at is not null then raise exception 'Deleted schedules cannot be edited or reactivated.'; end if;
 return new;
end; $$;
revoke all on function khpos_private.guard_deleted_report_type() from public,anon,authenticated;
create trigger khpos_guard_deleted_report_type before update on public.khpos_report_types for each row execute function khpos_private.guard_deleted_report_type();

create table public.khpos_ops_decision_shares (
 id uuid primary key default gen_random_uuid(),
 organisation_id uuid not null references public.organisations(id) on delete cascade,
 decision_id uuid not null references public.khpos_ops_decisions(id) on delete cascade,
 sender_user_id uuid not null references auth.users(id),
 recipient_assignment_id uuid not null references public.khpos_ops_role_assignments(id),
 recipient_user_id uuid not null references auth.users(id),
 kind text not null check(kind in ('consult','copy')),
 status text not null default 'pending' check(status in ('pending','responded','acknowledged','cancelled')),
 note text not null check(length(note) between 1 and 3000),
 response text,
 guidance text check(guidance in ('endorse','return','reject','clarify')),
 created_at timestamptz not null default now(),
 responded_at timestamptz,
 sender_seen_at timestamptz,
 check(sender_user_id<>recipient_user_id)
);
alter table public.khpos_ops_decision_shares enable row level security;
revoke all on public.khpos_ops_decision_shares from public,anon,authenticated;
grant select on public.khpos_ops_decision_shares to service_role;
create unique index khpos_decision_share_pending_unique on public.khpos_ops_decision_shares(decision_id,recipient_assignment_id,kind) where status='pending';
create index khpos_decision_shares_recipient on public.khpos_ops_decision_shares(organisation_id,recipient_user_id,status);
create index khpos_decision_shares_parent on public.khpos_ops_decision_shares(decision_id,status);

-- A leader must cover the full scope of the source decision, not merely overlap it.
create or replace function khpos_private.decision_share_leader(p_actor uuid,p_decision uuid,p_authority_only boolean)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(
  select 1 from public.khpos_ops_decisions d
  join public.khpos_ops_role_assignments a on a.user_id=p_actor
  join public.khpos_ops_roles r on r.id=a.role_id and r.organisation_id=d.organisation_id and r.status='active'
  where d.id=p_decision and d.sensitivity='standard' and r.role_level<=4
  and khpos_private.report_assignment_active(a.id,d.organisation_id)
  and (a.campus_id is null or a.campus_id=d.campus_id)
  and (a.unit_id is null or a.unit_id=d.unit_id)
  and ((a.role_id=d.authority_role_id and d.requested_by<>p_actor)
       or (not p_authority_only and d.requested_by=p_actor and a.id=d.requester_assignment_id))
 );
$$;
revoke all on function khpos_private.decision_share_leader(uuid,uuid,boolean) from public,anon,authenticated;

create or replace function public.khpos_decision_collaboration_server(p_actor uuid,p_school uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if not khpos_private.ops_hpd_has_membership(p_actor,p_school) then raise exception 'Active school membership is required.'; end if;
 with manageable as (
  select d.id,d.authority_role_id,d.campus_id,d.unit_id,d.status
  from public.khpos_ops_decisions d where d.organisation_id=p_school and d.sensitivity='standard'
    and khpos_private.decision_share_leader(p_actor,d.id,false)
  order by d.created_at desc limit 250
 ), choices as (
  select d.id,jsonb_agg(jsonb_build_object('assignmentId',a.id,'label',coalesce(nullif(u.raw_user_meta_data->>'full_name',''),nullif(u.raw_user_meta_data->>'name',''),u.email,'Leader')||' · '||r.title,
  'canConsult',d.status in ('submitted','under_review') and khpos_private.decision_share_leader(p_actor,d.id,true) and khpos_private.ops_role_is_ancestor(p_school,d.authority_role_id,r.id))
  order by r.role_level,r.title,a.id) as options
  from manageable d join public.khpos_ops_role_assignments a on a.user_id<>p_actor
  join public.khpos_ops_roles r on r.id=a.role_id and r.organisation_id=p_school and r.status='active' and r.role_level<=4
  join auth.users u on u.id=a.user_id
  where khpos_private.report_assignment_active(a.id,p_school)
    and (a.campus_id is null or a.campus_id=d.campus_id) and (a.unit_id is null or a.unit_id=d.unit_id)
  group by d.id
 ), visible as (
  select s.*,d.title,d.context,d.recommendation,d.status decision_status,
    coalesce(su.raw_user_meta_data->>'full_name',su.raw_user_meta_data->>'name',su.email,'Leader') sender_name,
    coalesce(ru.raw_user_meta_data->>'full_name',ru.raw_user_meta_data->>'name',ru.email,'Leader')||' · '||r.title recipient_name,
    (s.recipient_user_id=p_actor and a.user_id=p_actor and khpos_private.report_assignment_active(a.id,p_school)
       and (a.campus_id is null or a.campus_id=d.campus_id) and (a.unit_id is null or a.unit_id=d.unit_id)) as is_recipient,
    khpos_private.decision_share_leader(p_actor,d.id,true) as is_authority,
    (s.sender_user_id=p_actor and khpos_private.decision_share_leader(p_actor,d.id,false)) as is_sender
  from public.khpos_ops_decision_shares s join public.khpos_ops_decisions d on d.id=s.decision_id and d.organisation_id=s.organisation_id
  join public.khpos_ops_role_assignments a on a.id=s.recipient_assignment_id
  join public.khpos_ops_roles r on r.id=a.role_id and r.organisation_id=p_school
  join auth.users su on su.id=s.sender_user_id join auth.users ru on ru.id=s.recipient_user_id
  where s.organisation_id=p_school and d.sensitivity='standard'
 )
 select jsonb_build_object(
  'options',coalesce((select jsonb_object_agg(id,options) from choices),'{}'::jsonb),
  'shares',coalesce((select jsonb_agg(jsonb_build_object(
   'id',v.id,'decisionId',v.decision_id,'title',v.title,'context',v.context,'recommendation',v.recommendation,
   'decisionStatus',v.decision_status,'kind',v.kind,'status',v.status,'note',v.note,'response',v.response,'guidance',v.guidance,
   'senderName',v.sender_name,'recipientName',v.recipient_name,'createdAt',v.created_at,'respondedAt',v.responded_at,
   'isRecipient',v.is_recipient,'canManage',v.is_authority or v.is_sender,'needsSenderReview',v.kind='consult' and v.status='responded' and v.sender_seen_at is null and (v.is_authority or v.is_sender)
  ) order by v.created_at desc) from visible v where v.is_recipient or v.is_authority or v.is_sender),'[]'::jsonb)
 ) into result;
 return result;
end; $$;
revoke all on function public.khpos_decision_collaboration_server(uuid,uuid) from public,anon,authenticated;
grant execute on function public.khpos_decision_collaboration_server(uuid,uuid) to service_role;

create or replace function public.khpos_decision_share_action_server(p_actor uuid,p_school uuid,p_decision uuid,p_action text,p_input jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare d public.khpos_ops_decisions%rowtype; s public.khpos_ops_decision_shares%rowtype; a public.khpos_ops_role_assignments%rowtype; r public.khpos_ops_roles%rowtype;
 v_note text:=btrim(coalesce(p_input->>'note','')); v_kind text; v_recipient boolean; v_manage boolean;
begin
 if not khpos_private.ops_hpd_has_membership(p_actor,p_school) then raise exception 'Active school membership is required.'; end if;
 select * into d from public.khpos_ops_decisions where id=p_decision and organisation_id=p_school and sensitivity='standard' for update;
 if not found then raise exception 'Decision not found.'; end if;
 if p_action in ('consult','copy') then
   if not khpos_private.decision_share_leader(p_actor,d.id,p_action='consult') then raise exception 'Your role cannot share this decision.'; end if;
   if p_action='consult' and d.status not in ('submitted','under_review') then raise exception 'Only an active approval can be sent for guidance.'; end if;
   if length(v_note) not between 1 and 3000 then raise exception 'Add a short forwarding note.'; end if;
   select * into a from public.khpos_ops_role_assignments where id=(p_input->>'recipientAssignmentId')::uuid;
   select * into r from public.khpos_ops_roles where id=a.role_id and organisation_id=p_school and status='active' and role_level<=4;
   if r.id is null or a.user_id=p_actor or not khpos_private.report_assignment_active(a.id,p_school)
     or (a.campus_id is not null and a.campus_id is distinct from d.campus_id)
     or (a.unit_id is not null and a.unit_id is distinct from d.unit_id) then raise exception 'Select an active leader covering this decision.'; end if;
   if p_action='consult' and not khpos_private.ops_role_is_ancestor(p_school,d.authority_role_id,r.id) then raise exception 'Guidance must come from a higher role in the reporting chain.'; end if;
   insert into public.khpos_ops_decision_shares(organisation_id,decision_id,sender_user_id,recipient_assignment_id,recipient_user_id,kind,note)
    values(p_school,d.id,p_actor,a.id,a.user_id,p_action,v_note) returning * into s;
 else
   select * into s from public.khpos_ops_decision_shares where id=(p_input->>'shareId')::uuid and decision_id=d.id and organisation_id=p_school for update;
   if not found then raise exception 'Shared decision not found.'; end if;
   select * into a from public.khpos_ops_role_assignments where id=s.recipient_assignment_id;
   v_recipient:=s.recipient_user_id=p_actor and a.user_id=p_actor and khpos_private.report_assignment_active(a.id,p_school)
    and (a.campus_id is null or a.campus_id=d.campus_id) and (a.unit_id is null or a.unit_id=d.unit_id);
   v_manage:=khpos_private.decision_share_leader(p_actor,d.id,true) or (s.sender_user_id=p_actor and khpos_private.decision_share_leader(p_actor,d.id,false));
   if p_action='respond' and v_recipient and s.kind='consult' and s.status='pending' and d.status in ('submitted','under_review') then
     if length(v_note) not between 1 and 3000 or coalesce(p_input->>'guidance','') not in ('endorse','return','reject','clarify') then raise exception 'Choose your recommendation and add a reason.'; end if;
     update public.khpos_ops_decision_shares set status='responded',guidance=p_input->>'guidance',response=v_note,responded_at=now() where id=s.id;
   elsif p_action='acknowledge' and v_recipient and s.kind='copy' and s.status='pending' then
     update public.khpos_ops_decision_shares set status='acknowledged',responded_at=now() where id=s.id;
   elsif p_action='cancel' and v_manage and s.status='pending' then
     if length(v_note) not between 5 and 3000 then raise exception 'Explain why the consultation or copy is being cancelled.'; end if;
     update public.khpos_ops_decision_shares set status='cancelled',response=v_note,responded_at=now() where id=s.id;
   elsif p_action='seen' and v_manage and s.kind='consult' and s.status='responded' then
     update public.khpos_ops_decision_shares set sender_seen_at=now() where id=s.id;
   else raise exception 'This collaboration action is not available to your role.'; end if;
 end if;
 insert into public.khpos_ops_decision_events(organisation_id,decision_id,actor_user_id,event_type,from_status,to_status,metadata)
 values(p_school,d.id,p_actor,'collaboration_'||p_action,d.status,d.status,jsonb_build_object('shareId',s.id));
 return s.id;
end; $$;
revoke all on function public.khpos_decision_share_action_server(uuid,uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.khpos_decision_share_action_server(uuid,uuid,uuid,text,jsonb) to service_role;

-- Lock the original decision in every collaboration mutation. A final approval
-- cannot race past a pending consultation, even via older clients.
create or replace function khpos_private.guard_decision_consultation() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.status='approved' and old.status in ('submitted','under_review') and exists(
  select 1 from public.khpos_ops_decision_shares where decision_id=old.id and organisation_id=old.organisation_id and kind='consult' and status='pending'
 ) then raise exception 'Senior guidance is pending. Receive the response or cancel the consultation with a reason before approving.'; end if;
 if new.status in ('returned','rejected','withdrawn','closed') and new.status is distinct from old.status then
  update public.khpos_ops_decision_shares set status='cancelled',response='Original request changed status before guidance was received.',responded_at=now()
  where decision_id=old.id and organisation_id=old.organisation_id and kind='consult' and status='pending';
 end if;
 return new;
end; $$;
revoke all on function khpos_private.guard_decision_consultation() from public,anon,authenticated;
create trigger khpos_guard_decision_consultation before update of status on public.khpos_ops_decisions for each row execute function khpos_private.guard_decision_consultation();
