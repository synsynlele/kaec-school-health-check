-- Carry forward actual teaching assignment identities into a new term as drafts.
-- No curriculum targets, evidence, approval, timetable periods or attendance are copied.
create function public.khpos_teaching_assignment_rollover_preview(p_actor uuid,p_school uuid,p_campus uuid,p_source uuid,p_target uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare source_info jsonb; target_info jsonb; rows jsonb; d_start date; d_end date;
begin
 perform khpos_private.timetable_rollover_scope(p_actor,p_school,p_campus,p_source,p_target);
 if not khpos_private.ops_academic_can_plan(p_actor,p_school) then
   raise exception 'Only current academic planning authority may prepare assignments.' using errcode='42501';
 end if;
 select jsonb_build_object('id',id,'name',term_name,'session',session_label,'start',start_date,'end',end_date,'status',status)
 into source_info from public.khpos_ops_academic_terms where id=p_source;
 select jsonb_build_object('id',id,'name',term_name,'session',session_label,'start',start_date,'end',end_date,'status',status),start_date,end_date
 into target_info,d_start,d_end from public.khpos_ops_academic_terms where id=p_target;
 if (select count(*) from public.khpos_ops_academic_delivery_streams s where s.organisation_id=p_school and s.campus_id=p_campus and s.term_id=p_source)>500 then
   raise exception 'This campus has over 500 assignments; review a smaller scope.' using errcode='22023';
 end if;
 with candidates as (
   select s.id,s.class_label,s.section_label,s.subject_label,s.subject_code,s.unit_id,s.teacher_assignment_id,s.status,
     a.user_id,a.status assignment_status,a.campus_id assignment_campus,a.unit_id assignment_unit,a.start_date,a.end_date,
     r.status role_status,r.code role_code,r.organisation_id role_school,
     coalesce((select st.display_name from public.khpos_ops_staff st where st.organisation_id=p_school and st.user_id=a.user_id and st.status='active' limit 1),'Assigned teacher') teacher,
     dest.n,dest.target_id,dest.target_status
   from public.khpos_ops_academic_delivery_streams s
   join public.khpos_ops_role_assignments a on a.id=s.teacher_assignment_id
   join public.khpos_ops_roles r on r.id=a.role_id
   cross join lateral (
     select count(*) n,(array_agg(d.id order by d.id))[1] target_id,(array_agg(d.status order by d.id))[1] target_status
     from public.khpos_ops_academic_delivery_streams d
     where d.organisation_id=p_school and d.campus_id=p_campus and d.term_id=p_target
       and lower(d.class_label)=lower(s.class_label) and lower(coalesce(d.section_label,''))=lower(coalesce(s.section_label,''))
       and lower(d.subject_label)=lower(s.subject_label)
   ) dest
   where s.organisation_id=p_school and s.campus_id=p_campus and s.term_id=p_source
 ), reviewed as (
 select x.*,
    case
      when n>1 then 'Multiple destination assignments need review'
      when n=1 and target_status in ('draft','approved','active') then 'Already exists in destination; never overwritten'
      when n=1 then 'Existing destination record must be reviewed'
      when status not in ('approved','active','closed') then 'Previous assignment was not approved'
      when assignment_status is distinct from 'active' or role_status is distinct from 'active'
        or role_code is distinct from 'TEACHER' or role_school is distinct from p_school
        or (assignment_campus is not null and assignment_campus<>p_campus)
        or (assignment_unit is not null and assignment_unit is distinct from unit_id)
        or start_date is null or start_date>d_start or start_date>(now() at time zone 'Africa/Lagos')::date
        or (end_date is not null and (end_date<d_end or end_date<(now() at time zone 'Africa/Lagos')::date))
        or not khpos_private.ops_academic_has_membership(user_id,p_school)
        or not exists(select 1 from public.khpos_ops_staff st where st.organisation_id=p_school and st.user_id=x.user_id and st.status='active')
        then 'Teacher appointment or staff access needs checking'
      when unit_id is not null and not exists(select 1 from public.khpos_ops_units u where u.id=x.unit_id and u.organisation_id=p_school and u.campus_id=p_campus and u.status='active')
        then 'Section appointment needs checking'
      when not exists(select 1 from public.khpos_class_subject_catalog c where c.organisation_id=p_school and c.campus_id=p_campus and c.available
        and lower(c.label)=lower(x.class_label) and lower(c.section)=lower(coalesce(x.section_label,'')))
        then 'Class or section catalogue mapping needs checking'
      when not exists(select 1 from public.khpos_class_subject_catalog c where c.organisation_id=p_school and c.campus_id is null and c.available and lower(c.label)=lower(x.subject_label))
        then 'Subject catalogue mapping needs checking'
      else 'Ready to create draft' end reason
 from candidates x)
 select coalesce(jsonb_agg(jsonb_build_object('sourceId',id,'destinationId',target_id,'destinationStatus',target_status,
  'class',class_label,'section',section_label,'subject',subject_label,'teacher',teacher,
  'teacherAssignmentId',teacher_assignment_id,'unitId',unit_id,'subjectCode',subject_code,
  'sourceStatus',status,'reason',reason,'status',case when reason='Ready to create draft' then 'ready' when reason='Already exists in destination; never overwritten' then 'already' else 'review' end)
  order by class_label,section_label,subject_label,id),'[]') into rows from reviewed;
 return jsonb_build_object('source',source_info,'target',target_info,'rows',rows,
 'token',md5(jsonb_build_object('campus',p_campus,'source',source_info,'target',target_info,'rows',rows)::text));
end $$;

create table khpos_private.teaching_assignment_rollover_receipts(
 school_id uuid not null,campus_id uuid not null,source_term uuid not null,target_term uuid not null,
 request_id uuid not null,actor_id uuid not null,preview_token text not null,source_ids uuid[] not null,
 setup jsonb not null,result jsonb not null,created_at timestamptz not null default clock_timestamp(),
 primary key(school_id,request_id)
);
alter table khpos_private.teaching_assignment_rollover_receipts enable row level security;
revoke all on khpos_private.teaching_assignment_rollover_receipts from public,anon,authenticated,service_role;

create function public.khpos_teaching_assignment_rollover_apply(p_actor uuid,p_school uuid,p_campus uuid,p_source uuid,p_target uuid,p_request uuid,p_token text,p_ids uuid[],p_scheme_source text,p_scheme_reference text,p_timetable_reference text,p_expected_weeks integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare selection uuid[]; preview jsonb; prior khpos_private.teaching_assignment_rollover_receipts; row record; created_id uuid; created_ids uuid[]:='{}'; result jsonb; setup jsonb;
begin
 if p_request is null or p_token is null or p_token !~ '^[0-9a-f]{32}$' or p_ids is null or cardinality(p_ids) not between 1 and 25 or array_position(p_ids,null::uuid) is not null then
  raise exception 'Choose a reviewed batch of up to 25 assignments.' using errcode='22023'; end if;
 if p_scheme_source is null or p_scheme_source not in ('KSI','SIS','external','manual') or char_length(btrim(coalesce(p_scheme_reference,''))) not between 3 and 1000
  or char_length(btrim(coalesce(p_timetable_reference,''))) not between 3 and 1000 or p_expected_weeks is null or p_expected_weeks not between 1 and 24 then
  raise exception 'Supply the real destination scheme and timetable references and teaching weeks.' using errcode='22023'; end if;
 setup:=jsonb_build_object('schemeSource',p_scheme_source,'schemeReference',btrim(p_scheme_reference),'timetableReference',btrim(p_timetable_reference),'expectedWeeks',p_expected_weeks);
 select array_agg(distinct id order by id) into selection from unnest(p_ids) id;
 if cardinality(selection)<>cardinality(p_ids) then raise exception 'Duplicate assignment in batch.' using errcode='22023'; end if;
 perform pg_advisory_xact_lock(hashtextextended('academic-term:'||p_school::text,0));
 perform pg_advisory_xact_lock(hashtextextended('khpos-teaching-assignment-rollover:'||p_school::text,0));
 perform khpos_private.timetable_rollover_scope(p_actor,p_school,p_campus,p_source,p_target);
 if not khpos_private.ops_academic_can_plan(p_actor,p_school) then raise exception 'Academic planning authority required.' using errcode='42501'; end if;
 select * into prior from khpos_private.teaching_assignment_rollover_receipts where school_id=p_school and request_id=p_request;
 if found then
  if (prior.actor_id,prior.campus_id,prior.source_term,prior.target_term,prior.preview_token,prior.source_ids,prior.setup)
    is distinct from (p_actor,p_campus,p_source,p_target,p_token,selection,setup) then
    raise exception 'Request already used for another assignment batch.' using errcode='22023'; end if;
  return prior.result;
 end if;
 -- Same exact scope as preview; lock current assignment and catalogue rows.
 perform 1 from public.khpos_ops_academic_delivery_streams s where s.organisation_id=p_school and s.campus_id=p_campus and s.term_id in (p_source,p_target) for share;
 perform 1 from public.khpos_ops_role_assignments a where (a.user_id=p_actor and exists(select 1 from public.khpos_ops_roles r where r.id=a.role_id and r.organisation_id=p_school)) or a.id in (
  select s.teacher_assignment_id from public.khpos_ops_academic_delivery_streams s where s.organisation_id=p_school and s.campus_id=p_campus and s.term_id in (p_source,p_target)) for share;
 perform 1 from public.khpos_ops_roles r where r.organisation_id=p_school for share;
 perform 1 from public.organisation_memberships m where m.organisation_id=p_school and (m.user_id=p_actor or m.user_id in (
  select a.user_id from public.khpos_ops_role_assignments a join public.khpos_ops_academic_delivery_streams s on s.teacher_assignment_id=a.id
  where s.organisation_id=p_school and s.campus_id=p_campus and s.term_id in (p_source,p_target))) for share;
 perform 1 from public.khpos_ops_staff st where st.organisation_id=p_school and st.user_id in(
  select a.user_id from public.khpos_ops_role_assignments a join public.khpos_ops_academic_delivery_streams s on s.teacher_assignment_id=a.id where s.organisation_id=p_school and s.campus_id=p_campus and s.term_id=p_source) for share;
 perform 1 from public.khpos_ops_units u where u.organisation_id=p_school and u.campus_id=p_campus for share;
 perform 1 from public.khpos_class_subject_catalog c where c.organisation_id=p_school and (c.campus_id is null or c.campus_id=p_campus) for share;
 preview:=public.khpos_teaching_assignment_rollover_preview(p_actor,p_school,p_campus,p_source,p_target);
 if preview->>'token' is distinct from p_token then raise exception 'Assignments changed. Refresh the preview.' using errcode='22023'; end if;
 if (select count(*) from jsonb_to_recordset(preview->'rows') as r("sourceId" uuid,status text) where r."sourceId"=any(selection) and r.status='ready')<>cardinality(selection) then
  raise exception 'Only ready rows from the exact preview may be reused.' using errcode='22023'; end if;
 for row in select s.* from public.khpos_ops_academic_delivery_streams s where s.organisation_id=p_school and s.campus_id=p_campus and s.term_id=p_source and s.id=any(selection) order by s.id loop
  created_id:=public.khpos_ops_create_academic_stream_server(p_actor,p_school,p_target,p_campus,row.unit_id,row.class_label,row.section_label,row.subject_label,
   row.subject_code,row.teacher_assignment_id,p_scheme_source,btrim(p_scheme_reference),null,btrim(p_timetable_reference),p_expected_weeks);
  created_ids:=array_append(created_ids,created_id);
 end loop;
 if cardinality(created_ids)<>cardinality(selection) then raise exception 'Draft creation did not match reviewed batch.' using errcode='22023'; end if;
 result:=jsonb_build_object('created',cardinality(created_ids),'createdIds',created_ids,'requestId',p_request);
 insert into khpos_private.teaching_assignment_rollover_receipts(school_id,campus_id,source_term,target_term,request_id,actor_id,preview_token,source_ids,setup,result)
 values(p_school,p_campus,p_source,p_target,p_request,p_actor,p_token,selection,setup,result);
 return result;
end $$;

revoke all on function public.khpos_teaching_assignment_rollover_preview(uuid,uuid,uuid,uuid,uuid),
 public.khpos_teaching_assignment_rollover_apply(uuid,uuid,uuid,uuid,uuid,uuid,text,uuid[],text,text,text,integer) from public,anon,authenticated;
grant execute on function public.khpos_teaching_assignment_rollover_preview(uuid,uuid,uuid,uuid,uuid),
 public.khpos_teaching_assignment_rollover_apply(uuid,uuid,uuid,uuid,uuid,uuid,text,uuid[],text,text,text,integer) to service_role;
