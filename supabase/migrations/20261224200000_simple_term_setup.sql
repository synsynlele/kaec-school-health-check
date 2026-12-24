-- Operational timetable approval is deliberately separate from curriculum approval.
-- A private marker records the reviewed prior assignment identity; it never claims
-- that a new-term scheme or weekly target has been approved.
create table khpos_private.prepared_term_streams(
 stream_id uuid primary key references public.khpos_ops_academic_delivery_streams(id) on delete restrict,
 school_id uuid not null,campus_id uuid not null,term_id uuid not null,source_stream_id uuid not null,
 teacher_assignment_id uuid not null,unit_id uuid,class_label text not null,section_label text,subject_label text not null,subject_code text,
 prepared_by uuid not null,prepared_at timestamptz not null default clock_timestamp()
);
alter table khpos_private.prepared_term_streams enable row level security;
revoke all on khpos_private.prepared_term_streams from public,anon,authenticated,service_role;
create function khpos_private.is_schedule_prepared(p_stream uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(
  select 1 from khpos_private.prepared_term_streams m
  join public.khpos_ops_academic_delivery_streams s on s.id=m.stream_id and s.organisation_id=m.school_id and s.campus_id=m.campus_id and s.term_id=m.term_id
  join public.khpos_ops_academic_terms t on t.id=s.term_id and t.organisation_id=s.organisation_id
  join public.khpos_ops_campuses c on c.id=s.campus_id and c.organisation_id=s.organisation_id and c.status='active'
  join public.khpos_ops_role_assignments a on a.id=s.teacher_assignment_id
  join public.khpos_ops_roles r on r.id=a.role_id and r.organisation_id=s.organisation_id
  where s.id=p_stream and s.status in ('draft','approved','active','closed') and t.status in ('draft','active','closed')
   and (s.teacher_assignment_id,s.unit_id,s.class_label,s.section_label,s.subject_label,s.subject_code)
    is not distinct from (m.teacher_assignment_id,m.unit_id,m.class_label,m.section_label,m.subject_label,m.subject_code)
   and a.status='active' and r.status='active' and r.code='TEACHER'
   and (a.campus_id is null or a.campus_id=s.campus_id) and (a.unit_id is null or a.unit_id=s.unit_id)
   and a.start_date<=least(t.start_date,(now() at time zone 'Africa/Lagos')::date)
   and (a.end_date is null or a.end_date>=greatest(t.end_date,(now() at time zone 'Africa/Lagos')::date))
   and khpos_private.ops_academic_has_membership(a.user_id,s.organisation_id)
   and exists(select 1 from public.khpos_ops_staff st where st.organisation_id=s.organisation_id and st.user_id=a.user_id and st.status='active')
   and (s.unit_id is null or exists(select 1 from public.khpos_ops_units u where u.id=s.unit_id and u.organisation_id=s.organisation_id and u.campus_id=s.campus_id and u.status='active'))
   and exists(select 1 from public.khpos_class_subject_catalog c where c.organisation_id=s.organisation_id and c.campus_id=s.campus_id and c.available and lower(c.label)=lower(s.class_label) and lower(c.section)=lower(coalesce(s.section_label,'')))
   and exists(select 1 from public.khpos_class_subject_catalog c where c.organisation_id=s.organisation_id and c.campus_id is null and c.available and lower(c.label)=lower(s.subject_label))
 )
$$;
revoke all on function khpos_private.is_schedule_prepared(uuid) from public,anon,authenticated,service_role;

-- Exact campus and dates, plus current teaching assignment, no guessing changed class labels.
create function khpos_private.simple_setup_assignment_reason(p_school uuid,p_campus uuid,p_source uuid,p_target uuid,p_old uuid,p_dest uuid)
returns text language plpgsql stable security definer set search_path='' as $$
declare old public.khpos_ops_academic_delivery_streams; dest public.khpos_ops_academic_delivery_streams; t public.khpos_ops_academic_terms;
begin
 select * into old from public.khpos_ops_academic_delivery_streams where id=p_old and organisation_id=p_school and campus_id=p_campus and term_id=p_source;
 select * into t from public.khpos_ops_academic_terms where id=p_target and organisation_id=p_school;
 if old.id is null or t.id is null then return 'Assignment or target term unavailable'; end if;
 if old.status not in ('approved','active','closed') and not khpos_private.is_schedule_prepared(old.id) then return 'Old assignment was cancelled or not approved'; end if;
 if not exists(select 1 from public.khpos_ops_role_assignments a join public.khpos_ops_roles r on r.id=a.role_id and r.organisation_id=p_school
  where a.id=old.teacher_assignment_id and a.status='active' and r.status='active' and r.code='TEACHER'
   and (a.campus_id is null or a.campus_id=p_campus) and (a.unit_id is null or a.unit_id=old.unit_id)
   and a.start_date<=least(t.start_date,(now() at time zone 'Africa/Lagos')::date)
   and (a.end_date is null or a.end_date>=greatest(t.end_date,(now() at time zone 'Africa/Lagos')::date))
   and khpos_private.ops_academic_has_membership(a.user_id,p_school)
   and exists(select 1 from public.khpos_ops_staff st where st.organisation_id=p_school and st.user_id=a.user_id and st.status='active'))
 then return 'Teacher appointment needs review'; end if;
 if old.unit_id is not null and not exists(select 1 from public.khpos_ops_units u where u.id=old.unit_id and u.organisation_id=p_school and u.campus_id=p_campus and u.status='active') then return 'Section needs review'; end if;
 if not exists(select 1 from public.khpos_class_subject_catalog c where c.organisation_id=p_school and c.campus_id=p_campus and c.available and lower(c.label)=lower(old.class_label) and lower(c.section)=lower(coalesce(old.section_label,'')))
 then return 'Class or section name needs review'; end if;
 if not exists(select 1 from public.khpos_class_subject_catalog c where c.organisation_id=p_school and c.campus_id is null and c.available and lower(c.label)=lower(old.subject_label))
 then return 'Subject name needs review'; end if;
 if p_dest is not null then
  select * into dest from public.khpos_ops_academic_delivery_streams where id=p_dest and organisation_id=p_school and campus_id=p_campus and term_id=p_target;
  if dest.id is null or dest.status not in ('draft','approved','active') or (dest.teacher_assignment_id,dest.unit_id,dest.subject_code) is distinct from (old.teacher_assignment_id,old.unit_id,old.subject_code)
  then return 'Destination assignment changed; review it instead of overwriting'; end if;
  if dest.status in ('approved','active') or khpos_private.is_schedule_prepared(dest.id) then return 'Prepared'; end if;
  -- An invalidated marker is never overwritten; require manual review of the change.
  if exists(select 1 from khpos_private.prepared_term_streams m where m.stream_id=dest.id) then return 'Previously prepared assignment changed; review it manually'; end if;
 end if;
 return 'Ready';
end $$;
revoke all on function khpos_private.simple_setup_assignment_reason(uuid,uuid,uuid,uuid,uuid,uuid) from public,anon,authenticated,service_role;

create function public.khpos_simple_term_setup_preview(p_actor uuid,p_school uuid,p_campus uuid,p_source uuid,p_target uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare baseline jsonb; rows jsonb; slots integer; slot_digest text;
begin
 perform khpos_private.timetable_rollover_scope(p_actor,p_school,p_campus,p_source,p_target);
 if not khpos_private.ops_academic_can_plan(p_actor,p_school) then raise exception 'Academic planning authority required.' using errcode='42501'; end if;
 if not exists(select 1 from public.khpos_ops_academic_terms where id=p_target and organisation_id=p_school and status='draft') then
  raise exception 'Prepare the next term while it is still a draft.' using errcode='22023'; end if;
 baseline:=public.khpos_teaching_assignment_rollover_preview(p_actor,p_school,p_campus,p_source,p_target);
 select coalesce(jsonb_agg(r || jsonb_build_object('reason',reason,'status',case reason when 'Ready' then 'ready' when 'Prepared' then 'prepared' else 'review' end)
  order by r->>'class',r->>'section',r->>'subject',r->>'sourceId'),'[]') into rows
 from jsonb_array_elements(baseline->'rows') r cross join lateral (
  select case when r->>'reason'='Multiple destination assignments need review' then r->>'reason'
    else khpos_private.simple_setup_assignment_reason(p_school,p_campus,p_source,p_target,(r->>'sourceId')::uuid,nullif(r->>'destinationId','')::uuid) end reason
 ) x;
 select count(*)::int,md5(coalesce(jsonb_agg(to_jsonb(p) order by p.id),'[]')::text) into slots,slot_digest
 from public.khpos_ops_class_periods p join public.khpos_ops_academic_delivery_streams s on s.id=p.stream_id and s.organisation_id=p_school
 where p.organisation_id=p_school and s.campus_id=p_campus and s.term_id=p_source and p.is_active;
 if slots>500 then raise exception 'Too many timetable slots for one controlled preparation.' using errcode='22023'; end if;
 return jsonb_build_object('source',baseline->'source','target',baseline->'target','rows',rows,'sourceSlots',slots,
 'ready',(select count(*) from jsonb_array_elements(rows) r where r->>'status'='ready'),
 'prepared',(select count(*) from jsonb_array_elements(rows) r where r->>'status'='prepared'),
 'review',(select count(*) from jsonb_array_elements(rows) r where r->>'status'='review'),
 'token',md5(jsonb_build_object('baseline',baseline->>'token','rows',rows,'slots',slot_digest)::text));
end $$;

create table khpos_private.simple_term_setup_receipts(
 school_id uuid not null,campus_id uuid not null,source_term uuid not null,target_term uuid not null,
 request_id uuid not null,actor_id uuid not null,preview_token text not null,result jsonb not null,created_at timestamptz not null default now(),
 primary key(school_id,request_id)
);
alter table khpos_private.simple_term_setup_receipts enable row level security;
revoke all on khpos_private.simple_term_setup_receipts from public,anon,authenticated,service_role;

create function public.khpos_simple_term_setup_apply(p_actor uuid,p_school uuid,p_campus uuid,p_source uuid,p_target uuid,p_request uuid,p_token text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare prior khpos_private.simple_term_setup_receipts; preview jsonb; entry jsonb; old public.khpos_ops_academic_delivery_streams; dest public.khpos_ops_academic_delivery_streams;
 target_id uuid; created int:=0; prepared int:=0; copied int:=0; ids uuid[]; slot_preview jsonb; copy_result jsonb; result jsonb; weeks int;
begin
 if p_request is null or p_token is null or p_token !~ '^[0-9a-f]{32}$' then raise exception 'Review the exact next-term preview first.' using errcode='22023'; end if;
 perform pg_advisory_xact_lock(hashtextextended('academic-term:'||p_school::text,0));
 perform pg_advisory_xact_lock(hashtextextended('khpos-teaching-assignment-rollover:'||p_school::text,0));
 perform pg_advisory_xact_lock(hashtextextended('khpos-weekly-timetable:'||p_school::text,0));
 perform khpos_private.timetable_rollover_scope(p_actor,p_school,p_campus,p_source,p_target);
 if not khpos_private.ops_academic_can_plan(p_actor,p_school) then raise exception 'Academic planning authority required.' using errcode='42501'; end if;
 select * into prior from khpos_private.simple_term_setup_receipts where school_id=p_school and request_id=p_request;
 if found then
  if (prior.actor_id,prior.campus_id,prior.source_term,prior.target_term,prior.preview_token) is distinct from (p_actor,p_campus,p_source,p_target,p_token) then
   raise exception 'Request already used for another term preparation.' using errcode='22023'; end if;
  return prior.result;
 end if;
 -- Lock current source / existing destination rows and authority before recomputing.
 perform 1 from public.khpos_ops_academic_delivery_streams s where s.organisation_id=p_school and s.campus_id=p_campus and s.term_id in (p_source,p_target) for update;
 perform 1 from public.khpos_ops_role_assignments a join public.khpos_ops_roles r on r.id=a.role_id where r.organisation_id=p_school for share of a,r;
 perform 1 from public.organisation_memberships m where m.organisation_id=p_school for share;
 perform 1 from public.khpos_ops_staff st where st.organisation_id=p_school for share;
 perform 1 from public.khpos_ops_units u where u.organisation_id=p_school and u.campus_id=p_campus for share;
 perform 1 from public.khpos_class_subject_catalog c where c.organisation_id=p_school and (c.campus_id=p_campus or c.campus_id is null) for share;
 perform 1 from public.khpos_ops_class_periods p join public.khpos_ops_academic_delivery_streams s on s.id=p.stream_id where p.organisation_id=p_school and s.campus_id=p_campus and s.term_id in(p_source,p_target) for share of p;
 preview:=public.khpos_simple_term_setup_preview(p_actor,p_school,p_campus,p_source,p_target);
 if preview->>'token' is distinct from p_token then raise exception 'The term setup changed. Refresh the preview.' using errcode='22023'; end if;
 select greatest(1,least(24,ceil((end_date-start_date+1)/7.0)::int)) into weeks from public.khpos_ops_academic_terms where id=p_target;
 for entry in select r from jsonb_array_elements(preview->'rows') r where r->>'status'='ready' loop
  select * into old from public.khpos_ops_academic_delivery_streams where id=(entry->>'sourceId')::uuid and organisation_id=p_school and campus_id=p_campus and term_id=p_source;
  target_id:=nullif(entry->>'destinationId','')::uuid;
  if khpos_private.simple_setup_assignment_reason(p_school,p_campus,p_source,p_target,old.id,target_id)<>'Ready' then raise exception 'Assignment changed; refresh the preview.' using errcode='22023'; end if;
  if target_id is null then
   -- Explicit pending reference is not a curriculum approval. A future actual scheme is supplied separately.
   target_id:=public.khpos_ops_create_academic_stream_server(p_actor,p_school,p_target,p_campus,old.unit_id,old.class_label,old.section_label,old.subject_label,old.subject_code,
    old.teacher_assignment_id,'manual','[Pending approved new-term scheme]',null,'Operational timetable reused from previous term; not published',weeks);
   created:=created+1;
  end if;
  select * into dest from public.khpos_ops_academic_delivery_streams where id=target_id and organisation_id=p_school and term_id=p_target and campus_id=p_campus;
  insert into khpos_private.prepared_term_streams(stream_id,school_id,campus_id,term_id,source_stream_id,teacher_assignment_id,unit_id,class_label,section_label,subject_label,subject_code,prepared_by)
  values(dest.id,p_school,p_campus,p_target,old.id,dest.teacher_assignment_id,dest.unit_id,dest.class_label,dest.section_label,dest.subject_label,dest.subject_code,p_actor);
  prepared:=prepared+1;
 end loop;
 -- Existing, fully guarded timetable copier still skips conflicting/parallel slots.
 -- Batch limits are internal; user only confirms the entire unchanged setup once.
 loop
  slot_preview:=public.khpos_timetable_rollover_preview(p_actor,p_school,p_campus,p_source,p_target);
  select array_agg(s.id) into ids from (select (r->>'sourceId')::uuid id from jsonb_array_elements(slot_preview->'rows') r where r->>'status'='ready' limit 25) s;
  exit when ids is null;
  copy_result:=public.khpos_timetable_rollover_apply(p_actor,p_school,p_campus,p_source,p_target,gen_random_uuid(),slot_preview->>'token',ids);
  if coalesce((copy_result->>'copied')::int,0)<1 then raise exception 'Timetable did not advance; refresh.' using errcode='22023'; end if;
  copied:=copied+(copy_result->>'copied')::int;
  if copied>500 then raise exception 'Timetable exceeds safe preparation size.' using errcode='22023'; end if;
 end loop;
 result:=jsonb_build_object('createdAssignments',created,'preparedAssignments',prepared,'copiedSlots',copied,
 'readyOrExistingSlots',(select count(*) from jsonb_array_elements(slot_preview->'rows') r where r->>'status'='already'),
 'reviewSlots',coalesce((select jsonb_agg(r) from jsonb_array_elements(slot_preview->'rows') r where r->>'status'='review'),'[]'::jsonb),
 'reviewAssignments',coalesce((select jsonb_agg(r) from jsonb_array_elements(preview->'rows') r where r->>'status'='review'),'[]'::jsonb),'requestId',p_request);
 insert into khpos_private.simple_term_setup_receipts(school_id,campus_id,source_term,target_term,request_id,actor_id,preview_token,result)
 values(p_school,p_campus,p_source,p_target,p_request,p_actor,p_token,result);
 return result;
end $$;
revoke all on function public.khpos_simple_term_setup_preview(uuid,uuid,uuid,uuid,uuid),
 public.khpos_simple_term_setup_apply(uuid,uuid,uuid,uuid,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.khpos_simple_term_setup_preview(uuid,uuid,uuid,uuid,uuid),
 public.khpos_simple_term_setup_apply(uuid,uuid,uuid,uuid,uuid,uuid,text) to service_role;

-- Extend only the operational paths. Exams, academic observation and target approval retain their own gates.
do $migration$
declare original text; changed text;
begin
 original:=pg_get_functiondef('khpos_private.khpos_ops_academic_term_action_server(uuid,uuid,uuid,text,text)'::regprocedure);
 changed:=replace(original,$old$      where s.term_id=v_term.id and s.status='approved'$old$,$new$      where s.term_id=v_term.id and (s.status='approved' or (s.status='draft' and khpos_private.is_schedule_prepared(s.id) and exists(select 1 from public.khpos_ops_class_periods p where p.stream_id=s.id and p.organisation_id=p_organisation_id and p.is_active)))$new$);
 if changed=original then raise exception 'Term setup hook 1 not found; abort'; end if;
 execute changed;
 original:=pg_get_functiondef('khpos_private.khpos_ops_academic_term_action_server(uuid,uuid,uuid,text,text)'::regprocedure);
 changed:=replace(original,$old$Approve at least one curriculum delivery stream before activating the term.$old$,$new$Prepare at least one timetable assignment or approve a curriculum stream before activating the term.$new$);
 if changed=original then raise exception 'Term setup hook 2 not found; abort'; end if;
 execute changed;
 original:=pg_get_functiondef('public.khpos_ops_academic_stream_action_server(uuid,uuid,uuid,text,text)'::regprocedure);
 changed:=replace(original,$old$    if v_stream.status<>'draft' then$old$,$new$    if v_term_status not in ('draft','active') then raise exception 'Only a draft or active term can approve a curriculum stream.'; end if;
    if v_stream.scheme_reference='[Pending approved new-term scheme]' then raise exception 'Link the actual approved scheme before curriculum approval.'; end if;
    if v_stream.status<>'draft' then$new$);
 if changed=original then raise exception 'Term setup hook 3 not found; abort'; end if;
 execute changed;
 original:=pg_get_functiondef('public.khpos_ops_presence_action_server(uuid,uuid,text,jsonb)'::regprocedure);
 changed:=replace(original,$old$    if v_stream.status not in ('approved','active') then raise exception 'Approve the Academic Delivery stream first.'; end if;$old$,$new$    if v_stream.status not in ('approved','active') and not (v_stream.status='draft' and khpos_private.is_schedule_prepared(v_stream.id)) then raise exception 'Prepare the teaching assignment or approve its curriculum first.'; end if;$new$);
 if changed=original then raise exception 'Term setup hook 4 not found; abort'; end if;
 execute changed;
 original:=pg_get_functiondef('public.khpos_ops_presence_action_server(uuid,uuid,text,jsonb)'::regprocedure);
 changed:=replace(original,$old$        and s.status in ('approved','active') and old_term.status in ('draft','active')$old$,$new$        and (s.status in ('approved','active') or (s.status='draft' and khpos_private.is_schedule_prepared(s.id))) and old_term.status in ('draft','active')$new$);
 if changed=original then raise exception 'Term setup hook 5 not found; abort'; end if;
 execute changed;
 original:=pg_get_functiondef('public.khpos_ops_presence_action_server(uuid,uuid,text,jsonb)'::regprocedure);
 changed:=replace(original,$old$    if v_term.status<>'active' or v_stream.status<>'active' or v_day not between v_term.start_date and v_term.end_date$old$,$new$    if v_term.status<>'active' or (v_stream.status<>'active' and not (v_stream.status='draft' and khpos_private.is_schedule_prepared(v_stream.id))) or v_day not between v_term.start_date and v_term.end_date$new$);
 if changed=original then raise exception 'Term setup hook 6 not found; abort'; end if;
 execute changed;
 original:=pg_get_functiondef('public.khpos_ops_presence_workspace_server(uuid,uuid)'::regprocedure);
 changed:=replace(original,$old$      where s.organisation_id=p_org and s.campus_id is not null and s.status in ('approved','active')$old$,$new$      where s.organisation_id=p_org and s.campus_id is not null and (s.status in ('approved','active') or (s.status='draft' and khpos_private.is_schedule_prepared(s.id)))$new$);
 if changed=original then raise exception 'Term setup hook 7 not found; abort'; end if;
 execute changed;
 original:=pg_get_functiondef('public.khpos_ops_presence_workspace_server(uuid,uuid)'::regprocedure);
 changed:=replace(original,$old$       'termActive',t.status='active' and s.status='active',$old$,$new$       'termActive',t.status='active' and (s.status='active' or (s.status='draft' and khpos_private.is_schedule_prepared(s.id))),$new$);
 if changed=original then raise exception 'Term setup hook 8 not found; abort'; end if;
 execute changed;
 original:=pg_get_functiondef('khpos_private.capture_teacher_attendance_day(uuid)'::regprocedure);
 changed:=replace(original,$old$and p.is_active and s.status='active' and t.status='active'$old$,$new$and p.is_active and (s.status='active' or (s.status='draft' and khpos_private.is_schedule_prepared(s.id))) and t.status='active'$new$);
 if changed=original then raise exception 'Term setup hook 9 not found; abort'; end if;
 execute changed;
 original:=pg_get_functiondef('public.khpos_ops_materialize_due_work_server(uuid,uuid)'::regprocedure);
 changed:=replace(original,$old$          and stream.status = 'active'$old$,$new$          and (stream.status = 'active' or (stream.status='draft' and khpos_private.is_schedule_prepared(stream.id) and exists(select 1 from public.khpos_ops_academic_terms t where t.id=stream.term_id and t.organisation_id=p_organisation_id and t.status='active' and v_occurrence_date between t.start_date and t.end_date)))$new$);
 if changed=original then raise exception 'Term setup hook 10 not found; abort'; end if;
 execute changed;
 original:=pg_get_functiondef('public.khpos_publish_learner_timetable(uuid,uuid,text,uuid)'::regprocedure);
 changed:=replace(original,$old$    where id=source_stream and organisation_id=p_school and campus_id is not null and status in ('active','approved');$old$,$new$    where id=source_stream and organisation_id=p_school and campus_id is not null and (status in ('active','approved') or (p_kind='lesson' and status='draft' and khpos_private.is_schedule_prepared(source_stream) and exists(select 1 from public.khpos_ops_academic_terms t join public.khpos_ops_academic_delivery_streams s on s.term_id=t.id and s.id=source_stream where t.organisation_id=p_school and t.status='active' and (now() at time zone 'Africa/Lagos')::date between t.start_date and t.end_date)));$new$);
 if changed=original then raise exception 'Term setup hook 11 not found; abort'; end if;
 execute changed;
 original:=pg_get_functiondef('public.khpos_publish_learner_timetable_batch(uuid,uuid,text,uuid,date,date)'::regprocedure);
 changed:=replace(original,$old$    where s.status in ('active','approved') and s.campus_id is not null$old$,$new$    where (s.status in ('active','approved') or (p_kind='lesson' and s.status='draft' and khpos_private.is_schedule_prepared(s.id))) and s.campus_id is not null$new$);
 if changed=original then raise exception 'Term setup hook 12 not found; abort'; end if;
 execute changed;
 original:=pg_get_functiondef('public.khpos_publish_learner_timetable_batch(uuid,uuid,text,uuid,date,date)'::regprocedure);
 changed:=replace(original,$old$      and (p_kind='assessment' or (t.status='active' and s.status='active'$old$,$new$      and (p_kind='assessment' or (t.status='active' and (s.status='active' or (s.status='draft' and khpos_private.is_schedule_prepared(s.id)))$new$);
 if changed=original then raise exception 'Term setup hook 13 not found; abort'; end if;
 execute changed;
 original:=pg_get_functiondef('public.khpos_timetable_rollover_preview(uuid,uuid,uuid,uuid,uuid)'::regprocedure);
 changed:=replace(original,$old$and p.is_active and s.status in ('active','approved','closed'))>500$old$,$new$and p.is_active and (s.status in ('active','approved','closed') or (s.status='draft' and khpos_private.is_schedule_prepared(s.id))))>500$new$);
 if changed=original then raise exception 'Term setup hook 14 not found; abort'; end if;
 execute changed;
 original:=pg_get_functiondef('public.khpos_timetable_rollover_preview(uuid,uuid,uuid,uuid,uuid)'::regprocedure);
 changed:=replace(original,$old$  where p.organisation_id=p_school and p.is_active and old.status in ('active','approved','closed')$old$,$new$  where p.organisation_id=p_school and p.is_active and (old.status in ('active','approved','closed') or (old.status='draft' and khpos_private.is_schedule_prepared(old.id)))$new$);
 if changed=original then raise exception 'Term setup hook 15 not found; abort'; end if;
 execute changed;
 original:=pg_get_functiondef('public.khpos_timetable_rollover_preview(uuid,uuid,uuid,uuid,uuid)'::regprocedure);
 changed:=replace(original,$old$    when target_status not in ('approved','active') then 'Approve destination teaching stream first'$old$,$new$    when target_status not in ('approved','active') and not (target_status='draft' and khpos_private.is_schedule_prepared(target_id)) then 'Prepare destination teaching assignment first'$new$);
 if changed=original then raise exception 'Term setup hook 16 not found; abort'; end if;
 execute changed;
 original:=pg_get_functiondef('public.khpos_timetable_rollover_preview(uuid,uuid,uuid,uuid,uuid)'::regprocedure);
 changed:=replace(original,$old$     where e.organisation_id=p_school and e.is_active and s.status in ('approved','active') and t.status in ('draft','active')$old$,$new$     where e.organisation_id=p_school and e.is_active and (s.status in ('approved','active') or (s.status='draft' and khpos_private.is_schedule_prepared(s.id))) and t.status in ('draft','active')$new$);
 if changed=original then raise exception 'Term setup hook 17 not found; abort'; end if;
 execute changed;
 original:=pg_get_functiondef('public.khpos_ops_get_academic_delivery_server(uuid,uuid)'::regprocedure);
 changed:=replace(original,$old$    'status',s.status,
    'isTeacher',$old$,$new$    'status',s.status,
    'schedulePrepared',khpos_private.is_schedule_prepared(s.id),
    'isTeacher',$new$);
 if changed=original then raise exception 'Term setup hook 18 not found; abort'; end if;
 execute changed;
 original:=pg_get_functiondef('public.khpos_read_learner_timetable(uuid,uuid,text,text,text[],text)'::regprocedure);
 changed:=replace(original,$old$      and ((l.is_active and t.status='active')$old$,$new$      and ((l.is_active and t.status='active' and (not exists(select 1 from khpos_private.prepared_term_streams m where m.stream_id=l.stream_id) or exists(select 1 from public.khpos_ops_academic_delivery_streams s where s.id=l.stream_id and s.organisation_id=p.school_id and (s.status='active' or (s.status='draft' and khpos_private.is_schedule_prepared(s.id))))))$new$);
 if changed=original then raise exception 'Term setup hook 19 not found; abort'; end if;
 execute changed;
end $migration$;
