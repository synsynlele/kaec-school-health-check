-- Teacher absence is a derived status, not a reason to delete sign-in or review evidence.
-- Match the term/calendar guard used by academic routines, preserving school attendance
-- for legacy campuses without a recorded calendar and dates before their first term.
-- School Plan explicitly labels no_lessons as staff working; it pauses lessons,
-- not staff attendance. Holidays and midterm breaks must use closure.
create function khpos_private.teacher_attendance_day_allowed(p_school uuid,p_campus uuid,p_day date,p_current boolean,p_lessons boolean default false)
returns boolean language sql stable security definer set search_path='' as $$
 select not khpos_private.school_plan_blocks(p_school,p_campus,p_day,p_lessons)
 and (
   not exists(select 1 from public.khpos_ops_academic_terms t
     where t.organisation_id=p_school and (t.campus_id is null or t.campus_id=p_campus)
       and t.status in ('active','closed','archived','removed') and (p_current or t.start_date<=p_day))
   or exists(select 1 from public.khpos_ops_academic_terms t
     where t.organisation_id=p_school and (t.campus_id is null or t.campus_id=p_campus)
       and p_day between t.start_date and t.end_date
       and (case when p_current then t.status='active' else t.status in ('active','closed','archived','removed') end))
 )
$$;
revoke all on function khpos_private.teacher_attendance_day_allowed(uuid,uuid,date,boolean,boolean) from public,anon,authenticated,service_role;

-- Reuse the live functions rather than overwriting the existing minute boundary,
-- escalation cutoff, access rules, historical snapshots or reviewed records.
do $migration$
declare original text; changed text;
begin
 original:=pg_get_functiondef('public.khpos_teacher_attendance_server(uuid,uuid,text,jsonb)'::regprocedure);
 changed:=replace(original,$old$and not exists (select 1 from public.khpos_school_plan_entries cal
              where cal.organisation_id=school and (cal.campus_id is null or cal.campus_id=c.id)
                and cal.kind='closure' and cal.published and cal.archived_at is null and cal.deleted_at is null
                and attendance_day between cal.start_day and cal.end_day)$old$,$new$and khpos_private.teacher_attendance_day_allowed(school,c.id,attendance_day,true)$new$);
 if changed=original then raise exception 'Teacher daily calendar hook absent'; end if;
 original:=changed;
 changed:=replace(original,$old$'lateMinutes',case when date_trunc('minute',presence.checked_in_at)>cutoff.due then$old$,$new$'lateMinutes',case when date_trunc('minute',presence.checked_in_at)>cutoff.due and expected.on_campus then$new$);
 if changed=original and strpos(original,$check$'lateMinutes',case when date_trunc('minute',presence.checked_in_at)>cutoff.due and expected.on_campus then$check$)=0 then raise exception 'Teacher daily lateness hook absent'; end if;
 original:=changed;
 changed:=replace(original,$old$    if input->>'outcome' <> 'clear' and not exists ($old$,$new$    if input->>'outcome'='absent' and not khpos_private.teacher_attendance_day_allowed(school,campus,attendance_day,true) then
      raise exception 'Teachers are not expected during a school break or outside the academic term.' using errcode='22023';
    end if;
    if input->>'outcome' <> 'clear' and not exists ($new$);
 if changed=original then raise exception 'Teacher absence review hook absent'; end if;
 execute changed;

 original:=pg_get_functiondef('public.khpos_teacher_attendance_history_server(uuid,uuid,jsonb)'::regprocedure);
 changed:=replace(original,$old$when exists(select 1 from public.khpos_school_plan_entries cal where cal.organisation_id=p_school and (cal.campus_id is null or cal.campus_id=d.campus_id) and cal.kind in ('closure','no_lessons') and cal.published and cal.archived_at is null and cal.deleted_at is null and d.school_day between cal.start_day and cal.end_day) then 'excused'$old$,$new$when not khpos_private.teacher_attendance_day_allowed(p_school,d.campus_id,d.school_day,d.school_day=today,true) then 'excused'$new$);
 if changed=original then raise exception 'Teacher historical class calendar hook absent'; end if;
 original:=changed;
 changed:=replace(original,$old$    when e.expected is null then null
    when not e.expected then false
    when exists(select 1 from public.khpos_school_plan_entries cal where cal.organisation_id=p_school and (cal.campus_id is null or cal.campus_id=e.campus_id) and cal.kind='closure' and cal.published and cal.archived_at is null and cal.deleted_at is null and e.school_day between cal.start_day and cal.end_day) then false$old$,$new$    when not khpos_private.teacher_attendance_day_allowed(p_school,e.campus_id,e.school_day,e.school_day=today) then false
    when e.expected is null then null
    when not e.expected then false$new$);
 if changed=original then raise exception 'Teacher historical attendance calendar hook absent'; end if;
 execute changed;
end $migration$;
