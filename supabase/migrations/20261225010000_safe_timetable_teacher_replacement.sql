-- An operationally prepared timetable remains usable when a real replacement
-- teacher joins. Keep the timetable periods and recorded attendance intact.
alter table khpos_private.prepared_term_streams add column teacher_replaced_on date;
alter table khpos_private.prepared_term_streams add column teacher_replaced_by uuid;
do $migration$
declare src text; revised text;
begin
 src:=pg_get_functiondef('khpos_private.is_schedule_prepared(uuid)'::regprocedure);
 revised:=replace(src,$old$a.start_date<=least(t.start_date,(now() at time zone 'Africa/Lagos')::date)$old$,
 $new$a.start_date<=case when m.teacher_replaced_on is not null then greatest(t.start_date,m.teacher_replaced_on) else least(t.start_date,(now() at time zone 'Africa/Lagos')::date) end$new$);
 if revised=src then raise exception 'Prepared teacher date hook changed';end if;execute revised;
 src:=pg_get_functiondef('public.khpos_ops_get_academic_delivery_server(uuid,uuid)'::regprocedure);
 revised:=replace(src,$old$'schedulePrepared',khpos_private.is_schedule_prepared(s.id),$old$,
 $new$'schedulePrepared',khpos_private.is_schedule_prepared(s.id),
    'scheduleManaged',exists(select 1 from khpos_private.prepared_term_streams m where m.stream_id=s.id),$new$);
 if revised=src then raise exception 'Prepared timetable workspace hook changed';end if;execute revised;
 -- The check-in/out path holds a shared stream lock until its actual record is
 -- saved. A replacement cannot race against a just-opened class.
 src:=pg_get_functiondef('public.khpos_ops_presence_action_server(uuid,uuid,text,jsonb)'::regprocedure);
 revised:=replace(src,$old$select * into v_stream from public.khpos_ops_academic_delivery_streams s where s.id=v_period.stream_id and s.organisation_id=p_org;$old$,
 $new$select * into v_stream from public.khpos_ops_academic_delivery_streams s where s.id=v_period.stream_id and s.organisation_id=p_org for share;$new$);
 if revised=src then raise exception 'Class check-in lock hook changed';end if;execute revised;
 -- Do not accidentally invalidate a prepared assignment via the older draft
 -- edit form. A teacher swap goes through the audited replacement action.
 src:=pg_get_functiondef('public.khpos_ops_update_academic_draft_stream_server(uuid,uuid,uuid,jsonb)'::regprocedure);
 revised:=replace(src,$old$v_teacher := nullif(p_input->>'teacherAssignmentId','')::uuid;$old$,
 $new$v_teacher := nullif(p_input->>'teacherAssignmentId','')::uuid;
  if v_teacher is distinct from v_stream.teacher_assignment_id and (exists(select 1 from public.khpos_ops_class_periods p where p.organisation_id=p_organisation_id and p.stream_id=v_stream.id) or exists(select 1 from khpos_private.prepared_term_streams m where m.stream_id=v_stream.id)) then
    raise exception 'Use Change teacher to keep the existing timetable and history.' using errcode='22023';
  end if;$new$);
 if revised=src then raise exception 'Draft teacher edit hook changed';end if;execute revised;
end $migration$;

create or replace function public.khpos_ops_update_academic_stream_assignment_server(
 p_actor_user_id uuid,p_organisation_id uuid,p_stream_id uuid,p_teacher_assignment_id uuid,p_timetable_reference text,p_note text
) returns void language plpgsql security definer set search_path='' as $$
declare s public.khpos_ops_academic_delivery_streams;t public.khpos_ops_academic_terms; m khpos_private.prepared_term_streams;
 replacement public.khpos_ops_role_assignments; prior_user uuid; today date:=(now() at time zone 'Africa/Lagos')::date; note text:=nullif(btrim(p_note),''); reference text:=nullif(btrim(p_timetable_reference),'');
begin
 perform pg_advisory_xact_lock(hashtextextended('academic-term:'||p_organisation_id::text,0));
 perform pg_advisory_xact_lock(hashtextextended('khpos-weekly-timetable:'||p_organisation_id::text,0));
 select * into s from public.khpos_ops_academic_delivery_streams where id=p_stream_id and organisation_id=p_organisation_id for update;
 if s.id is null then raise exception 'Teaching assignment not found.' using errcode='42501';end if;
 if s.campus_id is null then raise exception 'Choose an exact campus teaching assignment.' using errcode='22023';end if;
 perform khpos_private.term_require_scope(p_actor_user_id,p_organisation_id,s.campus_id,array['SCHOOL_CUSTODIAN','SCHOOL_GUARDIAN','ACADEMIC_INSPECTOR'],true,false);
 if not khpos_private.ops_academic_can_plan(p_actor_user_id,p_organisation_id) then raise exception 'Academic planning authority required.' using errcode='42501';end if;
 select * into t from public.khpos_ops_academic_terms where id=s.term_id and organisation_id=p_organisation_id;
 select * into m from khpos_private.prepared_term_streams where stream_id=s.id for update;
 if t.id is null or t.status not in ('draft','active') or t.end_date<today or (t.campus_id is not null and t.campus_id<>s.campus_id)
  or (s.status not in ('approved','active') and not(s.status='draft' and m.stream_id is not null))
 then raise exception 'Select a current or future scheduled teaching assignment, not historical records.' using errcode='22023';end if;
 if s.archived_at is not null or s.removed_at is not null or t.archived_at is not null or t.removed_at is not null then raise exception 'Restore the archived record before changing a teacher.' using errcode='22023';end if;
 if m.stream_id is not null and (m.school_id,m.campus_id,m.term_id,m.teacher_assignment_id,m.unit_id,m.class_label,m.section_label,m.subject_label,m.subject_code) is distinct from
  (s.organisation_id,s.campus_id,s.term_id,s.teacher_assignment_id,s.unit_id,s.class_label,s.section_label,s.subject_label,s.subject_code)
 then raise exception 'The prepared assignment identity changed; review the timetable first.' using errcode='22023';end if;
 if note is null or reference is null then raise exception 'Give a short reason and keep the timetable reference.' using errcode='22023';end if;
 perform 1 from public.khpos_ops_role_assignments a join public.khpos_ops_roles r on r.id=a.role_id where r.organisation_id=p_organisation_id for share of a,r;
 perform 1 from public.organisation_memberships a where a.organisation_id=p_organisation_id for share;
 perform 1 from public.khpos_ops_staff a where a.organisation_id=p_organisation_id for share;
 select a.* into replacement from public.khpos_ops_role_assignments a join public.khpos_ops_roles r on r.id=a.role_id where a.id=p_teacher_assignment_id
  and a.status='active' and r.organisation_id=p_organisation_id and r.status='active' and r.code='TEACHER'
  and (a.campus_id is null or a.campus_id=s.campus_id) and (a.unit_id is null or a.unit_id=s.unit_id)
  and a.start_date<=greatest(today,t.start_date) and (a.end_date is null or a.end_date>=t.end_date)
  and khpos_private.ops_academic_has_membership(a.user_id,p_organisation_id)
  and exists(select 1 from public.khpos_ops_staff st where st.organisation_id=p_organisation_id and st.user_id=a.user_id and st.status='active');
 if replacement.id is null then raise exception 'Choose a current teacher appointed to this campus and section through the term.' using errcode='22023';end if;
 select a.user_id into prior_user from public.khpos_ops_role_assignments a where a.id=s.teacher_assignment_id;
 if p_teacher_assignment_id is distinct from s.teacher_assignment_id then
  if exists(select 1 from public.khpos_ops_class_sessions x where x.organisation_id=p_organisation_id and x.stream_id=s.id and x.checked_out_at is null) then
    raise exception 'An actual class session is still open. Complete or review it before replacing the teacher.' using errcode='22023';
  end if;
  -- Existing periods remain unchanged. Recheck the new teacher across all
  -- campuses and future weeks, not merely the currently displayed class.
  if exists(select 1 from public.khpos_ops_class_periods p join public.khpos_ops_class_periods e on e.organisation_id=p_organisation_id and e.is_active and e.weekday=p.weekday and e.starts_at<p.ends_at and e.ends_at>p.starts_at and e.id<>p.id
    join public.khpos_ops_academic_delivery_streams es on es.id=e.stream_id and es.organisation_id=p_organisation_id
    join public.khpos_ops_academic_terms et on et.id=es.term_id and et.organisation_id=p_organisation_id
    join public.khpos_ops_role_assignments ea on ea.id=es.teacher_assignment_id
    where p.organisation_id=p_organisation_id and p.stream_id=s.id and p.is_active
     and et.status in ('draft','active') and et.archived_at is null and et.removed_at is null
     and (es.status in ('approved','active') or khpos_private.is_schedule_prepared(es.id) or es.id=s.id)
     and (ea.user_id=replacement.user_id or es.id=s.id)
     and khpos_private.weekly_term_dates_overlap(greatest(t.start_date,today),t.end_date,greatest(et.start_date,today),et.end_date,p.weekday))
  then raise exception 'This teacher has an overlapping weekly lesson. Change the timetable or choose another teacher.' using errcode='22023';end if;
 end if;
 update public.khpos_ops_academic_delivery_streams set teacher_assignment_id=p_teacher_assignment_id,timetable_reference=left(reference,1000),updated_at=now() where id=s.id;
 if m.stream_id is not null and p_teacher_assignment_id is distinct from s.teacher_assignment_id then
  update khpos_private.prepared_term_streams set teacher_assignment_id=p_teacher_assignment_id,teacher_replaced_on=today,teacher_replaced_by=p_actor_user_id where stream_id=s.id;
  if not khpos_private.is_schedule_prepared(s.id) then raise exception 'The replacement cannot use this timetable; review the assignment.' using errcode='22023'; end if;
 end if;
 insert into public.khpos_ops_academic_events(organisation_id,term_id,stream_id,actor_user_id,event_type,note,metadata)
 values(p_organisation_id,s.term_id,s.id,p_actor_user_id,'delivery_stream_assignment_updated',left(note,4000),
 jsonb_build_object('fromTeacherAssignmentId',s.teacher_assignment_id,'toTeacherAssignmentId',p_teacher_assignment_id,
  'fromTeacherUserId',prior_user,'toTeacherUserId',replacement.user_id,'effectiveOn',today,
  'fromTimetableReference',s.timetable_reference,'toTimetableReference',left(reference,1000)));
end $$;
revoke all on function public.khpos_ops_update_academic_stream_assignment_server(uuid,uuid,uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.khpos_ops_update_academic_stream_assignment_server(uuid,uuid,uuid,uuid,text,text) to service_role;
