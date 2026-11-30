-- Let teachers share their own standard requests through the existing approval workflow.
create or replace function khpos_private.decision_share_leader(p_actor uuid,p_decision uuid,p_authority_only boolean)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(
  select 1 from public.khpos_ops_decisions d
  join public.khpos_ops_role_assignments a on a.user_id=p_actor
  join public.khpos_ops_roles r on r.id=a.role_id and r.organisation_id=d.organisation_id and r.status='active'
  where d.id=p_decision and d.sensitivity='standard'
  and khpos_private.report_assignment_active(a.id,d.organisation_id)
  and (
    (r.role_level<=4 and a.role_id=d.authority_role_id and d.requested_by<>p_actor
      and khpos_private.sectional_authority_covers(d.organisation_id,a.id,d.campus_id,d.unit_id))
    or (not p_authority_only and d.requested_by=p_actor and a.id=d.requester_assignment_id
      and (r.code='TEACHER' or (r.role_level<=4
        and khpos_private.sectional_authority_covers(d.organisation_id,a.id,d.campus_id,d.unit_id))))
  )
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
  'canConsult',d.status in ('submitted','under_review') and khpos_private.ops_role_is_ancestor(p_school,d.authority_role_id,r.id))
  order by r.role_level,r.title,a.id) as options
  from manageable d join public.khpos_ops_role_assignments a on a.user_id<>p_actor
  join public.khpos_ops_roles r on r.id=a.role_id and r.organisation_id=p_school and r.status='active' and r.role_level<=4
  join auth.users u on u.id=a.user_id
  where khpos_private.sectional_authority_covers(p_school,a.id,d.campus_id,d.unit_id)
  group by d.id
 ), visible as (
  select s.*,d.title,d.context,d.recommendation,d.status decision_status,
    coalesce(su.raw_user_meta_data->>'full_name',su.raw_user_meta_data->>'name',su.email,'Staff member') sender_name,
    coalesce(ru.raw_user_meta_data->>'full_name',ru.raw_user_meta_data->>'name',ru.email,'Leader')||' · '||r.title recipient_name,
    (s.recipient_user_id=p_actor and a.user_id=p_actor and r.role_level<=4
       and khpos_private.sectional_authority_covers(p_school,a.id,d.campus_id,d.unit_id)) as is_recipient,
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
   'isRecipient',v.is_recipient,'canManage',v.is_authority or v.is_sender,'needsSenderReview',v.kind='consult' and v.status='responded' and v.sender_seen_at is null and v.is_authority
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
   if not khpos_private.decision_share_leader(p_actor,d.id,false) then raise exception 'Your role cannot share this decision.'; end if;
   if p_action='consult' and d.status not in ('submitted','under_review') then raise exception 'Only an active approval can be sent for guidance.'; end if;
   if length(v_note) not between 1 and 3000 then raise exception 'Add a short forwarding note.'; end if;
   select * into a from public.khpos_ops_role_assignments where id=(p_input->>'recipientAssignmentId')::uuid;
   select * into r from public.khpos_ops_roles where id=a.role_id and organisation_id=p_school and status='active' and role_level<=4;
   if r.id is null or a.user_id=p_actor or not khpos_private.sectional_authority_covers(p_school,a.id,d.campus_id,d.unit_id) then raise exception 'Select an active leader covering this decision.'; end if;
   if p_action='consult' and not khpos_private.ops_role_is_ancestor(p_school,d.authority_role_id,r.id) then raise exception 'Guidance must come from a higher role in the reporting chain.'; end if;
   insert into public.khpos_ops_decision_shares(organisation_id,decision_id,sender_user_id,recipient_assignment_id,recipient_user_id,kind,note)
    values(p_school,d.id,p_actor,a.id,a.user_id,p_action,v_note) returning * into s;
 else
   select * into s from public.khpos_ops_decision_shares where id=(p_input->>'shareId')::uuid and decision_id=d.id and organisation_id=p_school for update;
   if not found then raise exception 'Shared decision not found.'; end if;
   select * into a from public.khpos_ops_role_assignments where id=s.recipient_assignment_id;
   v_recipient:=s.recipient_user_id=p_actor and a.user_id=p_actor and khpos_private.sectional_authority_covers(p_school,a.id,d.campus_id,d.unit_id)
    and exists(select 1 from public.khpos_ops_roles sr where sr.id=a.role_id and sr.role_level<=4);
   v_manage:=khpos_private.decision_share_leader(p_actor,d.id,true) or (s.sender_user_id=p_actor and khpos_private.decision_share_leader(p_actor,d.id,false));
   if p_action='respond' and v_recipient and s.kind='consult' and s.status='pending' and d.status in ('submitted','under_review') then
     if length(v_note) not between 1 and 3000 or coalesce(p_input->>'guidance','') not in ('endorse','return','reject','clarify') then raise exception 'Choose your recommendation and add a reason.'; end if;
     update public.khpos_ops_decision_shares set status='responded',guidance=p_input->>'guidance',response=v_note,responded_at=now() where id=s.id;
   elsif p_action='acknowledge' and v_recipient and s.kind='copy' and s.status='pending' then
     update public.khpos_ops_decision_shares set status='acknowledged',responded_at=now() where id=s.id;
   elsif p_action='cancel' and v_manage and s.status='pending' then
     if length(v_note) not between 5 and 3000 then raise exception 'Explain why the consultation or copy is being cancelled.'; end if;
     update public.khpos_ops_decision_shares set status='cancelled',response=v_note,responded_at=now() where id=s.id;
   elsif p_action='seen' and khpos_private.decision_share_leader(p_actor,d.id,true) and s.kind='consult' and s.status='responded' then
     update public.khpos_ops_decision_shares set sender_seen_at=now() where id=s.id;
   else raise exception 'This collaboration action is not available to your role.'; end if;
 end if;
 insert into public.khpos_ops_decision_events(organisation_id,decision_id,actor_user_id,event_type,from_status,to_status,metadata)
 values(p_school,d.id,p_actor,'collaboration_'||p_action,d.status,d.status,jsonb_build_object('shareId',s.id));
 return s.id;
end; $$;
revoke all on function public.khpos_decision_share_action_server(uuid,uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.khpos_decision_share_action_server(uuid,uuid,uuid,text,jsonb) to service_role;
