-- Term-bound school routines respect the *date range* of a current active
-- academic term. Calendar closure and no-lessons (midterm / holidays) pause
-- these routines. Manual work and deliberately scheduled nonacademic work
-- are not converted to term-bound work.
create or replace function khpos_private.school_plan_blocks(p_org uuid,p_campus uuid,p_day date,p_lessons boolean)
returns boolean language sql stable set search_path='' as $$
 select exists(
  select 1 from public.khpos_school_plan_entries e
  where e.organisation_id=p_org and e.published and e.archived_at is null and e.deleted_at is null
   and p_day between e.start_day and e.end_day and (e.campus_id is null or e.campus_id=p_campus)
   and (e.kind='closure' or (p_lessons and e.kind='no_lessons'))
 )
$$;

create function khpos_private.is_term_routine(p_code text,p_mode text)
returns boolean language sql immutable set search_path='' as $$
 select coalesce(p_mode='teaching' or p_code in (
  'RCR-ACD-004-TEACHER','RCR-ACD-009-AI','RCR-HPD-004-SI','RCR-IPA-007-SG','RCR-IPA-008-VC'
 ),false)
$$;

-- A campus-specific routine must match that campus or an organisation-wide
-- term. Organisation-wide routines can run if at least one campus is open.
-- For historic correction only, a date inside an ended term stays valid.
create function khpos_private.term_routine_day_allowed(p_school uuid,p_campus uuid,p_day date,p_current boolean)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(
  select 1 from public.khpos_ops_campuses c
  where c.organisation_id=p_school and (p_campus is null or c.id=p_campus)
   and (not p_current or c.status='active')
   and exists(
    select 1 from public.khpos_ops_academic_terms t
    where t.organisation_id=p_school and (t.campus_id is null or t.campus_id=c.id)
     and p_day between t.start_date and t.end_date
     and (case when p_current then t.status='active' else t.status in ('active','closed','archived','removed') end)
   )
   and not khpos_private.school_plan_blocks(p_school,c.id,p_day,true)
 )
$$;

-- Do not dismiss human work, evidence, manually created tasks, coaching or
-- linked management actions. Requirements alone are generated metadata.
create function khpos_private.unstarted_recurring_work(p_work uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(
  select 1 from public.khpos_ops_work_items w where w.id=p_work and w.status='pending'
   and w.recurring_rule_id is not null and w.occurrence_key is not null and w.due_at is not null
   and w.started_at is null and w.completed_at is null and w.submitted_for_verification_at is null
   and w.verified_at is null and w.verified_by is null and w.source_decision_id is null and w.source_trigger_event_id is null
   and nullif(btrim(coalesce(w.blocked_reason,'')),'') is null
   and not exists(select 1 from public.khpos_ops_work_records x where x.work_item_id=w.id)
   and not exists(select 1 from public.khpos_ops_checklist_responses x where x.work_item_id=w.id)
   and not exists(select 1 from public.khpos_ops_evidence x where x.work_item_id=w.id)
   and not exists(select 1 from public.khpos_ops_issues x where x.source_work_item_id=w.id)
   and not exists(select 1 from public.khpos_meeting_actions x where x.work_item_id=w.id)
   and not exists(select 1 from public.khpos_ops_trigger_events x where x.work_item_id=w.id)
   and not exists(select 1 from public.khpos_ops_hqls_fidelity_observations x where x.coaching_work_id=w.id)
 )
$$;

-- Hold a row lock before rechecking all evidence and status. A concurrent
-- edit/submit or FK evidence insert must not be dismissed by this maintenance.
create function khpos_private.excuse_unstarted_recurring_work(p_work uuid,p_reason text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if p_reason not in ('Automatically excused: outside the academic term or on a published school break.','Automatically excused: no eligible teaching period.') then return false; end if;
 perform 1 from public.khpos_ops_work_items w where w.id=p_work for update skip locked;
 if not found then return false; end if;
 update public.khpos_ops_work_items w set status='cancelled',blocked_reason=p_reason,updated_at=now()
 where w.id=p_work and khpos_private.unstarted_recurring_work(w.id);
 return found;
end $$;

-- Scoped to the signed-in owner's recurring items (or an explicit privileged
-- maintenance invocation). Do not cancel before the school's recorded term
-- history starts, or on dates inside a previously active/closed term.
create function khpos_private.excuse_invalid_term_routines(p_school uuid,p_actor uuid,p_since date)
returns integer language plpgsql security definer set search_path='' as $$
declare n integer:=0; candidate record;
begin
 if p_school is null or p_since is null then raise exception 'Choose an exact school and date floor.' using errcode='22023'; end if;
 for candidate in
 select w.id,w.campus_id,(w.due_at at time zone r.timezone)::date due_day,(now() at time zone r.timezone)::date local_day
 from public.khpos_ops_work_items w
 join public.khpos_ops_recurring_rules r on r.id=w.recurring_rule_id
 join public.khpos_ops_role_assignments a on a.id=w.owner_assignment_id and a.role_id=r.owner_role_id
 where w.organisation_id=p_school and r.organisation_id=p_school
  and (p_actor is null or a.user_id=p_actor) and r.status='active'
  and w.status='pending' and w.recurring_rule_id is not null and w.due_at is not null and w.occurrence_key is not null
  and khpos_private.is_term_routine(r.code,r.calendar_day_mode)
  and (w.due_at at time zone r.timezone)::date between p_since and (now() at time zone r.timezone)::date
  and (case r.cadence
   when 'daily' then w.occurrence_key='D:'||to_char((w.due_at at time zone r.timezone)::date,'YYYY-MM-DD')
   when 'weekly' then w.occurrence_key='W:'||to_char((w.due_at at time zone r.timezone)::date,'IYYY-IW')
    and extract(isodow from (w.due_at at time zone r.timezone)::date)::integer=r.weekday
   when 'monthly' then w.occurrence_key='M:'||to_char((w.due_at at time zone r.timezone)::date,'YYYY-MM')
    and extract(day from (w.due_at at time zone r.timezone)::date)::integer=least(r.day_of_month,extract(day from (date_trunc('month',(w.due_at at time zone r.timezone)::date::timestamp)+interval '1 month - 1 day'))::integer)
   else false end)
  and exists(select 1 from public.khpos_ops_academic_terms t where t.organisation_id=p_school
    and (t.campus_id is null or w.campus_id is null or t.campus_id=w.campus_id)
    and t.status in ('active','closed','archived','removed') and t.start_date<=(w.due_at at time zone r.timezone)::date)
  and not khpos_private.term_routine_day_allowed(p_school,w.campus_id,(w.due_at at time zone r.timezone)::date,
    (w.due_at at time zone r.timezone)::date=(now() at time zone r.timezone)::date)
  and khpos_private.unstarted_recurring_work(w.id)
 loop
  if not khpos_private.term_routine_day_allowed(p_school,candidate.campus_id,candidate.due_day,candidate.due_day=candidate.local_day)
    and khpos_private.excuse_unstarted_recurring_work(candidate.id,'Automatically excused: outside the academic term or on a published school break.')
  then n:=n+1; end if;
 end loop;
 return n;
end $$;

revoke all on function khpos_private.is_term_routine(text,text),
 khpos_private.term_routine_day_allowed(uuid,uuid,date,boolean),
 khpos_private.unstarted_recurring_work(uuid),
 khpos_private.excuse_unstarted_recurring_work(uuid,text),
 khpos_private.excuse_invalid_term_routines(uuid,uuid,date)
 from public,anon,authenticated,service_role;

-- Preserve the exact latest materializer (including prepared timetable and
-- exam-day behavior) and change only the reviewed recurring/calendar gates.
do $migration$
declare original text; changed text;
begin
 original:=pg_get_functiondef('public.khpos_ops_materialize_due_work_server(uuid,uuid)'::regprocedure);
 changed:=replace(original,$old$  for a in
    select ra.*$old$,$new$  perform khpos_private.excuse_invalid_term_routines(p_organisation_id,p_actor_user_id,(now() at time zone 'Africa/Lagos')::date-45);
  for a in
    select ra.*$new$);
 if changed=original then raise exception 'Term routines actor hook absent'; end if;
 original:=changed;
 changed:=replace(original,$old$      if v_occurrence_date < r.start_date or (r.end_date is not null and v_occurrence_date > r.end_date) then$old$,$new$      if v_occurrence_date < r.start_date or (r.end_date is not null and v_occurrence_date > r.end_date)
        or a.start_date is null or a.start_date>v_occurrence_date or a.start_date>v_local_date
        or (a.end_date is not null and (a.end_date<v_occurrence_date or a.end_date<v_local_date)) then$new$);
 if changed=original then raise exception 'Term routines appointment date hook absent'; end if;
 original:=changed;
 changed:=replace(original,$old$      if r.calendar_day_mode <> 'scheduled' and khpos_private.school_plan_blocks(
        p_organisation_id,coalesce(r.campus_id,a.campus_id),v_occurrence_date,r.calendar_day_mode='teaching'
      ) then continue; end if;$old$,$new$      if khpos_private.is_term_routine(r.code,r.calendar_day_mode) then
        if not khpos_private.term_routine_day_allowed(p_organisation_id,coalesce(r.campus_id,a.campus_id),v_occurrence_date,true)
          or not khpos_private.term_routine_day_allowed(p_organisation_id,coalesce(r.campus_id,a.campus_id),v_local_date,true) then continue; end if;
      elsif r.calendar_day_mode <> 'scheduled' and khpos_private.school_plan_blocks(
        p_organisation_id,coalesce(r.campus_id,a.campus_id),v_occurrence_date,r.calendar_day_mode='teaching'
      ) then continue; end if;$new$);
 if changed=original then raise exception 'Term routines calendar hook absent'; end if;
 original:=changed;
 changed:=replace(original,$old$          and (stream.status = 'active' or (stream.status='draft' and khpos_private.is_schedule_prepared(stream.id) and exists(select 1 from public.khpos_ops_academic_terms t where t.id=stream.term_id and t.organisation_id=p_organisation_id and t.status='active' and v_occurrence_date between t.start_date and t.end_date)))$old$,$new$          and (stream.status = 'active' or (stream.status='draft' and khpos_private.is_schedule_prepared(stream.id)))
          and exists(select 1 from public.khpos_ops_academic_terms t where t.id=stream.term_id and t.organisation_id=p_organisation_id and t.status='active'
            and (t.campus_id is null or t.campus_id=stream.campus_id) and v_occurrence_date between t.start_date and t.end_date)
          and (coalesce(r.campus_id,a.campus_id) is null or stream.campus_id=coalesce(r.campus_id,a.campus_id))
          and khpos_private.term_routine_day_allowed(p_organisation_id,stream.campus_id,v_occurrence_date,true)$new$);
 if changed=original then raise exception 'Term routines prepared-stream and date hook absent'; end if;
 original:=changed;
 changed:=replace(original,$old$        update public.khpos_ops_work_items work
        set status = 'cancelled', updated_at = now()
        where work.organisation_id = p_organisation_id
          and work.recurring_rule_id = r.id
          and work.owner_assignment_id = a.id
          and work.occurrence_key = v_occurrence_key
          and work.status = 'pending';$old$,$new$        perform khpos_private.excuse_unstarted_recurring_work(work.id,'Automatically excused: no eligible teaching period.')
        from public.khpos_ops_work_items work
        where work.organisation_id = p_organisation_id
          and work.recurring_rule_id = r.id
          and work.owner_assignment_id = a.id
          and work.occurrence_key = v_occurrence_key
          and work.status = 'pending';$new$);
 if changed=original then raise exception 'Term routines evidence-protected cancellation hook absent'; end if;
 execute changed;
end $migration$;
