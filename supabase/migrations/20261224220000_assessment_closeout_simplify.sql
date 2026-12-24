-- End school operations independently of the academic assurance certification.
-- The new marker records ONLY a deliberate operational end. No results, assessment
-- cycles, close-outs or finance are certified, synthesised, removed or overwritten.
alter table public.khpos_ops_academic_terms add column if not exists operational_end_at timestamptz;

-- A missing historical invigilator checkout is not an actual checkout. Keep the
-- original null time and record a separately reviewed, explicitly unverified exception.
create table khpos_private.historical_invigilation_reviews(
 duty_id uuid primary key references public.khpos_school_plan_entries(id) on delete restrict,
 term_id uuid not null references public.khpos_ops_academic_terms(id) on delete restrict,
 school_id uuid not null references public.organisations(id) on delete restrict,
 reviewed_by uuid not null references auth.users(id) on delete restrict,
 reviewed_at timestamptz not null default now(),
 review_note text not null check(length(btrim(review_note))>0)
);
alter table khpos_private.historical_invigilation_reviews enable row level security;
revoke all on khpos_private.historical_invigilation_reviews from public,anon,authenticated,service_role;

create function khpos_private.term_historical_invigilation(p_school uuid,p_term uuid)
returns table(duty_id uuid,title text,exam_day date,reviewed_at timestamptz,review_note text)
language sql stable set search_path='' as $$
 select e.id,a.title,(a.ends_at at time zone 'Africa/Lagos')::date,r.reviewed_at,r.review_note
 from public.khpos_school_plan_entries e
 join public.khpos_assessment_slots a on a.id=e.assessment_id and a.organisation_id=e.organisation_id
 join public.khpos_ops_academic_delivery_streams s on s.id=a.stream_id and s.term_id=p_term
 left join khpos_private.historical_invigilation_reviews r on r.duty_id=e.id and r.term_id=p_term and r.school_id=p_school
 where e.organisation_id=p_school and e.kind='invigilation'
 and e.invigilator_checked_in_at is not null and e.invigilator_checked_out_at is null
 and (a.checked_in_at is null or a.checked_out_at is not null) and a.ends_at<now()-interval '24 hours'
$$;
create function khpos_private.term_blocking_exam_count(p_school uuid,p_term uuid)
returns integer language sql stable set search_path='' as $$
 select count(*)::integer from public.khpos_assessment_slots a
 join public.khpos_ops_academic_delivery_streams s on s.id=a.stream_id
 where s.term_id=p_term and a.organisation_id=p_school
 and ((a.checked_in_at is not null and a.checked_out_at is null)
   or (a.cancelled_at is null and a.ends_at+interval '30 minutes'>=now())
   or exists(select 1 from public.khpos_school_plan_entries e where e.organisation_id=p_school and e.assessment_id=a.id
     and e.kind='invigilation' and e.invigilator_checked_in_at is not null and e.invigilator_checked_out_at is null
     and not exists(select 1 from khpos_private.term_historical_invigilation(p_school,p_term) h where h.duty_id=e.id)))
$$;
revoke all on function khpos_private.term_historical_invigilation(uuid,uuid),khpos_private.term_blocking_exam_count(uuid,uuid) from public,anon,authenticated,service_role;

create function public.khpos_ops_review_historical_invigilation_server(p_actor_user_id uuid,p_organisation_id uuid,p_term_id uuid,p_duty_id uuid,p_note text)
returns void language plpgsql security definer set search_path='' as $$
declare t public.khpos_ops_academic_terms; inserted uuid;
begin
 t:=khpos_private.term_scope_record(p_actor_user_id,p_organisation_id,p_term_id,array['SCHOOL_GUARDIAN','ACADEMIC_INSPECTOR'],false);
 if t.end_date>=(now() at time zone 'Africa/Lagos')::date or t.status not in ('active','closed') then
  raise exception 'Only historical records from an ended term can be reviewed here.';
 end if;
 if nullif(btrim(coalesce(p_note,'')),'') is null then raise exception 'Document why the actual checkout could not be verified.'; end if;
 if not exists(select 1 from khpos_private.term_historical_invigilation(p_organisation_id,t.id) h where h.duty_id=p_duty_id)
 then raise exception 'This missing checkout is not a historical ended-schedule duty for this term.'; end if;
 insert into khpos_private.historical_invigilation_reviews(duty_id,term_id,school_id,reviewed_by,review_note)
 values(p_duty_id,t.id,p_organisation_id,p_actor_user_id,left(btrim(p_note),4000))
 on conflict(duty_id) do nothing returning duty_id into inserted;
 if inserted is not null then
  insert into public.khpos_ops_academic_assurance_events(organisation_id,term_id,actor_user_id,event_type,note)
  values(p_organisation_id,t.id,p_actor_user_id,'historical_invigilation_checkout_unverified',p_duty_id::text||': '||left(btrim(p_note),3900));
 end if;
end $$;
revoke all on function public.khpos_ops_review_historical_invigilation_server(uuid,uuid,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.khpos_ops_review_historical_invigilation_server(uuid,uuid,uuid,uuid,text) to service_role;

create function public.khpos_ops_end_school_term_server(p_actor_user_id uuid,p_organisation_id uuid,p_term_id uuid,p_note text,p_acknowledge_missing_invigilation boolean default false)
returns void language plpgsql security definer set search_path='' as $$
declare t public.khpos_ops_academic_terms; v_missing integer;
begin
 t:=khpos_private.term_scope_record(p_actor_user_id,p_organisation_id,p_term_id,array['SCHOOL_GUARDIAN'],false);
 if t.status='closed' and t.operational_end_at is not null then return; end if;
 if t.status<>'active' or t.archived_at is not null or t.removed_at is not null then
  raise exception 'Only an active academic term can end school operations.';
 end if;
 if (now() at time zone 'Africa/Lagos')::date <= t.end_date then
  raise exception 'School operations can end only after the scheduled final day.';
 end if;
 if exists(select 1 from public.khpos_ops_class_sessions x join public.khpos_ops_academic_delivery_streams s on s.id=x.stream_id where s.term_id=t.id and x.organisation_id=p_organisation_id and x.checked_out_at is null) then
  raise exception 'Reconcile unfinished class sessions in Teaching Presence before ending the term.';
 end if;
 -- The entire check-in grace window is treated as live, so an in-flight
 -- exam start cannot turn a permitted historical carry-over into an open exam.
 -- A schedule insert/change acquires this same academic-term advisory lock.
 if khpos_private.term_blocking_exam_count(p_organisation_id,t.id)>0 then
  raise exception 'Reconcile current or unfinished examination/invigilation sessions in the exam timetable before ending the term.';
 end if;
 select count(*) into v_missing from khpos_private.term_historical_invigilation(p_organisation_id,t.id) h where h.reviewed_at is null;
 if v_missing>0 and not coalesce(p_acknowledge_missing_invigilation,false) then
  raise exception 'Acknowledge the historical missing invigilation checkouts that will remain pending academic review.';
 end if;
 if nullif(btrim(coalesce(p_note,'')),'') is null then raise exception 'Confirm that the school term has ended and academic review remains separate.'; end if;
 update public.khpos_ops_academic_terms set status='closed',operational_end_at=now(),closed_by=p_actor_user_id,closed_at=now(),updated_at=now()
 where id=t.id;
 update public.khpos_ops_academic_delivery_streams set status='closed',updated_at=now()
 where term_id=t.id and status='active';
 insert into public.khpos_ops_academic_assurance_events(organisation_id,term_id,actor_user_id,event_type,from_state,to_state,note)
 values(p_organisation_id,t.id,p_actor_user_id,'school_term_operations_ended','active','closed',left(btrim(p_note)||' Historical unverified invigilation checkouts carried forward: '||v_missing::text,4000));
end $$;
revoke all on function public.khpos_ops_end_school_term_server(uuid,uuid,uuid,text,boolean) from public,anon,authenticated;
grant execute on function public.khpos_ops_end_school_term_server(uuid,uuid,uuid,text,boolean) to service_role;

-- Coordinate new/changed timetable rows with the operational-end term lock.
-- Past historical corrections remain possible; a future or current slot must
-- never be inserted into an operationally ended term (including a racing insert).
create function khpos_private.term_exam_schedule_guard()
returns trigger language plpgsql security definer set search_path='' as $$
declare t public.khpos_ops_academic_terms;
begin
 perform pg_advisory_xact_lock(hashtextextended('academic-term:'||new.organisation_id::text,0));
 select at.* into t from public.khpos_ops_academic_delivery_streams s
 join public.khpos_ops_academic_terms at on at.id=s.term_id
 where s.id=new.stream_id and at.organisation_id=new.organisation_id;
 if t.operational_end_at is not null and t.status='closed' and new.ends_at+interval '30 minutes'>=now()
 then raise exception 'This school term has ended. Schedule the paper in the correct active or draft term.'; end if;
 return new;
end $$;
revoke all on function khpos_private.term_exam_schedule_guard() from public,anon,authenticated,service_role;
create trigger khpos_term_exam_schedule_guard
before insert or update of stream_id,starts_at,ends_at on public.khpos_assessment_slots
for each row execute function khpos_private.term_exam_schedule_guard();

-- Reuse exactly the same close-out validation after a recorded operational end.
create or replace function khpos_private.khpos_ops_create_academic_closeout_server(
  p_actor_user_id uuid,
  p_organisation_id uuid,
  p_term_id uuid,
  p_curriculum_summary text,
  p_assessment_summary text,
  p_learner_support_summary text,
  p_integrity_summary text,
  p_external_exam_summary text,
  p_lessons_summary text,
  p_carryover_reference text,
  p_evidence_reference text
)
returns uuid
language plpgsql
security definer
set search_path = public,auth,khpos_private,pg_temp
as $$
declare
  v_id uuid;
  v_ref text;
begin
  if not khpos_private.ops_assurance_actor_has_role(
    p_actor_user_id,p_organisation_id,array['ACADEMIC_INSPECTOR','SCHOOL_GUARDIAN']
  ) then
    raise exception 'Academic close-out must be prepared by the Academic Inspector or School Guardian.';
  end if;

  if not exists(
    select 1
    from public.khpos_ops_academic_terms t
    where t.id=p_term_id
      and t.organisation_id=p_organisation_id
      and (t.status='active' or (t.status='closed' and t.operational_end_at is not null))
  ) then
    raise exception 'Academic close-out requires an active or operationally ended academic term.';
  end if;

  if nullif(btrim(coalesce(p_curriculum_summary,'')),'') is null
     or nullif(btrim(coalesce(p_assessment_summary,'')),'') is null
     or nullif(btrim(coalesce(p_learner_support_summary,'')),'') is null
     or nullif(btrim(coalesce(p_integrity_summary,'')),'') is null
     or nullif(btrim(coalesce(p_lessons_summary,'')),'') is null then
    raise exception 'Curriculum, assessment, learner-support, integrity and institutional-learning summaries are required.';
  end if;

  v_ref := 'CLO-'||upper(substr(gen_random_uuid()::text,1,8));

  insert into public.khpos_ops_academic_closeouts(
    organisation_id,term_id,closeout_reference,curriculum_summary,
    assessment_summary,learner_support_summary,integrity_summary,
    external_exam_summary,lessons_summary,carryover_reference,
    evidence_reference,status,prepared_by
  ) values (
    p_organisation_id,p_term_id,v_ref,left(btrim(p_curriculum_summary),8000),
    left(btrim(p_assessment_summary),8000),
    left(btrim(p_learner_support_summary),8000),
    left(btrim(p_integrity_summary),8000),
    left(nullif(btrim(coalesce(p_external_exam_summary,'')),''),8000),
    left(btrim(p_lessons_summary),8000),
    left(nullif(btrim(coalesce(p_carryover_reference,'')),''),1000),
    left(nullif(btrim(coalesce(p_evidence_reference,'')),''),1000),
    'draft',p_actor_user_id
  ) returning id into v_id;

  insert into public.khpos_ops_academic_assurance_events(
    organisation_id,term_id,closeout_id,actor_user_id,event_type,to_state,note
  ) values (
    p_organisation_id,p_term_id,v_id,p_actor_user_id,
    'academic_closeout_created','draft',v_ref
  );

  return v_id;
end;
$$;
create or replace function khpos_private.khpos_ops_academic_closeout_action_server(
  p_actor_user_id uuid,
  p_organisation_id uuid,
  p_closeout_id uuid,
  p_action text,
  p_note text default null
)
returns void
language plpgsql
security definer
set search_path = public,auth,khpos_private,pg_temp
as $$
declare
  v_closeout public.khpos_ops_academic_closeouts%rowtype;
  v_to text;
  v_open_debt integer;
  v_open_p2 integer;
  v_open_support integer;
  v_note text := nullif(btrim(coalesce(p_note,'')),'');
begin
  select * into v_closeout
  from public.khpos_ops_academic_closeouts
  where id=p_closeout_id and organisation_id=p_organisation_id
  for update;

  if v_closeout.id is null then raise exception 'Academic close-out not found.'; end if;

  if p_action in ('submit','approve','close_term') and exists(
    select 1 from khpos_private.term_historical_invigilation(p_organisation_id,v_closeout.term_id) h where h.reviewed_at is null
  ) then
    raise exception 'Review each historical missing invigilation checkout before academic close-out.';
  end if;

  if p_action='submit' then
    if v_closeout.prepared_by<>p_actor_user_id then
      raise exception 'Only the person who prepared this close-out can submit it.';
    end if;
    if v_closeout.status<>'draft' then raise exception 'Only draft close-out can be submitted.'; end if;

    if not exists(
      select 1
      from public.khpos_ops_assessment_cycles c
      where c.term_id=v_closeout.term_id
    ) then
      raise exception 'Academic term close-out requires at least one governed assessment cycle for the term.';
    end if;

    if exists(
      select 1
      from public.khpos_ops_assessment_cycles c
      where c.term_id=v_closeout.term_id
        and c.status not in ('closed','cancelled')
    ) then
      raise exception 'Close or cancel every assessment cycle before submitting academic term close-out.';
    end if;

    if exists(
      select 1
      from public.khpos_ops_academic_integrity_cases ic
      where ic.term_id=v_closeout.term_id
        and ic.severity in ('high','critical')
        and ic.status<>'closed'
    ) then
      raise exception 'Resolve every high/critical academic-integrity case before term close-out.';
    end if;

    if exists(
      select 1
      from public.khpos_ops_result_corrections rc
      where rc.term_id=v_closeout.term_id
        and rc.status not in ('verified','rejected','cancelled')
    ) then
      raise exception 'Resolve every result-correction workflow before term close-out.';
    end if;

    select count(*) into v_open_debt
    from public.khpos_ops_academic_debt d
    join public.khpos_ops_academic_delivery_streams s on s.id=d.stream_id
    where s.term_id=v_closeout.term_id
      and d.status<>'closed';

    select count(*) into v_open_p2
    from public.khpos_ops_academic_debt d
    join public.khpos_ops_academic_delivery_streams s on s.id=d.stream_id
    where s.term_id=v_closeout.term_id
      and d.status<>'closed'
      and d.severity='P2'
      and d.linked_issue_id is null;

    select count(*) into v_open_support
    from public.khpos_ops_learner_support_cases lc
    where lc.term_id=v_closeout.term_id
      and lc.status<>'closed';

    if v_open_p2>0 then
      raise exception 'Open P2 academic debt requires an institutional issue/escalation reference before close-out.';
    end if;

    if (v_open_debt>0 or v_open_support>0)
       and nullif(btrim(coalesce(v_closeout.carryover_reference,'')),'') is null then
      raise exception 'Open academic debt/learner support requires an explicit carry-over reference before close-out.';
    end if;

    v_to := 'in_review';
    update public.khpos_ops_academic_closeouts
    set status=v_to,submitted_at=now(),updated_at=now()
    where id=v_closeout.id;

  elsif p_action='return_to_draft' then
    if not khpos_private.ops_assurance_is_school_guardian(
      p_actor_user_id,p_organisation_id
    ) then
      raise exception 'Only School Guardian can return an academic close-out for revision.';
    end if;
    if v_closeout.status<>'in_review' then
      raise exception 'Only an in-review academic close-out can be returned for revision.';
    end if;
    if v_note is null then raise exception 'State the close-out revisions required.'; end if;

    v_to := 'draft';
    update public.khpos_ops_academic_closeouts
    set status=v_to,submitted_at=null,approval_note=left(v_note,8000),updated_at=now()
    where id=v_closeout.id;

  elsif p_action='approve' then
    if not khpos_private.ops_assurance_is_school_guardian(
      p_actor_user_id,p_organisation_id
    ) then
      raise exception 'Only School Guardian can approve academic term close-out.';
    end if;
    if v_closeout.status<>'in_review' then
      raise exception 'Only submitted academic close-out can be approved.';
    end if;
    if v_closeout.prepared_by=p_actor_user_id then
      raise exception 'Academic close-out requires independent School Guardian approval.';
    end if;
    if v_note is null then raise exception 'Close-out approval note is required.'; end if;

    v_to := 'approved';
    update public.khpos_ops_academic_closeouts
    set status=v_to,approved_by=p_actor_user_id,approved_at=now(),
        approval_note=left(v_note,8000),updated_at=now()
    where id=v_closeout.id;

  elsif p_action='close_term' then
    if not khpos_private.ops_assurance_is_school_guardian(
      p_actor_user_id,p_organisation_id
    ) then
      raise exception 'Only School Guardian can close an approved academic term.';
    end if;
    if v_closeout.status<>'approved' then
      raise exception 'Academic term can close only after approved close-out.';
    end if;

    update public.khpos_ops_academic_terms
    set status='closed',closed_by=p_actor_user_id,closed_at=now(),updated_at=now()
    where id=v_closeout.term_id and status='active';

    if not found and not exists(select 1 from public.khpos_ops_academic_terms t where t.id=v_closeout.term_id and t.status='closed' and t.operational_end_at is not null) then
      raise exception 'Academic term is no longer active or operationally ended.';
    end if;

    update public.khpos_ops_academic_delivery_streams
    set status='closed',updated_at=now()
    where term_id=v_closeout.term_id and status='active';

    v_to := 'closed';
    update public.khpos_ops_academic_closeouts
    set status=v_to,closed_by=p_actor_user_id,closed_at=now(),updated_at=now()
    where id=v_closeout.id;

  elsif p_action='cancel' then
    if not khpos_private.ops_assurance_can_manage(
      p_actor_user_id,p_organisation_id
    ) then
      raise exception 'Only Academic Inspector or School Guardian can cancel a draft close-out.';
    end if;
    if v_closeout.status not in ('draft','in_review') then
      raise exception 'Only draft/in-review close-out can be cancelled.';
    end if;
    if v_note is null then raise exception 'Close-out cancellation reason is required.'; end if;

    v_to := 'cancelled';
    update public.khpos_ops_academic_closeouts
    set status=v_to,updated_at=now()
    where id=v_closeout.id;

  else
    raise exception 'Unsupported academic close-out action.';
  end if;

  insert into public.khpos_ops_academic_assurance_events(
    organisation_id,term_id,closeout_id,actor_user_id,event_type,
    from_state,to_state,note
  ) values (
    p_organisation_id,v_closeout.term_id,v_closeout.id,p_actor_user_id,
    'academic_closeout_'||p_action,v_closeout.status,v_to,left(v_note,4000)
  );
end;
$$;
create or replace function public.khpos_ops_create_academic_closeout_server(p_actor_user_id uuid,p_organisation_id uuid,p_term_id uuid,p_curriculum_summary text,p_assessment_summary text,p_learner_support_summary text,p_integrity_summary text,p_external_exam_summary text,p_lessons_summary text,p_carryover_reference text,p_evidence_reference text)
returns uuid language plpgsql security definer set search_path='' as $$
declare t public.khpos_ops_academic_terms; term uuid;
begin
 t:=khpos_private.term_scope_record(p_actor_user_id,p_organisation_id,p_term_id,array['ACADEMIC_INSPECTOR','SCHOOL_GUARDIAN'],false);
 return khpos_private.khpos_ops_create_academic_closeout_server(p_actor_user_id,p_organisation_id,p_term_id,p_curriculum_summary,p_assessment_summary,p_learner_support_summary,p_integrity_summary,p_external_exam_summary,p_lessons_summary,p_carryover_reference,p_evidence_reference);
end $$;
create or replace function public.khpos_ops_update_academic_closeout_server(p_actor_user_id uuid,p_organisation_id uuid,p_closeout_id uuid,p_curriculum_summary text,p_assessment_summary text,p_learner_support_summary text,p_integrity_summary text,p_external_exam_summary text,p_lessons_summary text,p_carryover_reference text,p_evidence_reference text)
returns void language plpgsql security definer set search_path='' as $$
declare t public.khpos_ops_academic_terms; term uuid;
begin
 select c.term_id into term from public.khpos_ops_academic_closeouts c where c.id=p_closeout_id and c.organisation_id=p_organisation_id;
 t:=khpos_private.term_scope_record(p_actor_user_id,p_organisation_id,term,array['ACADEMIC_INSPECTOR','SCHOOL_GUARDIAN'],false);
 perform khpos_private.khpos_ops_update_academic_closeout_server(p_actor_user_id,p_organisation_id,p_closeout_id,p_curriculum_summary,p_assessment_summary,p_learner_support_summary,p_integrity_summary,p_external_exam_summary,p_lessons_summary,p_carryover_reference,p_evidence_reference);
end $$;
create or replace function public.khpos_ops_academic_closeout_action_server(p_actor_user_id uuid,p_organisation_id uuid,p_closeout_id uuid,p_action text,p_note text default null)
returns void language plpgsql security definer set search_path='' as $$
declare t public.khpos_ops_academic_terms; term uuid;
begin
 select c.term_id into term from public.khpos_ops_academic_closeouts c where c.id=p_closeout_id and c.organisation_id=p_organisation_id;
 t:=khpos_private.term_scope_record(p_actor_user_id,p_organisation_id,term,
  case when p_action='submit' then array['ACADEMIC_INSPECTOR','SCHOOL_GUARDIAN'] when p_action='cancel' then array['ACADEMIC_INSPECTOR','SCHOOL_GUARDIAN'] else array['SCHOOL_GUARDIAN'] end,false);

 perform khpos_private.khpos_ops_academic_closeout_action_server(p_actor_user_id,p_organisation_id,p_closeout_id,p_action,p_note);
end $$;

-- Scoped status: show exact blockers without exposing learner or staff records.
create function public.khpos_ops_term_closeout_status_server(p_actor_user_id uuid,p_organisation_id uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object(
 'termId',t.id,'canPrepare',true,
 'canEnd',khpos_private.term_scope_allowed(p_actor_user_id,p_organisation_id,t.campus_id,array['SCHOOL_GUARDIAN'],false,true)
  and t.status='active' and t.end_date<(now() at time zone 'Africa/Lagos')::date,
 'canApprove',khpos_private.term_scope_allowed(p_actor_user_id,p_organisation_id,t.campus_id,array['SCHOOL_GUARDIAN'],false,true),
 'operationalEndAt',t.operational_end_at,
 'academicReviewPending',t.operational_end_at is not null and not exists(select 1 from public.khpos_ops_academic_closeouts c where c.term_id=t.id and c.status='closed'),
 'openClassSessions',(select count(*) from public.khpos_ops_class_sessions x join public.khpos_ops_academic_delivery_streams s on s.id=x.stream_id where s.term_id=t.id and x.organisation_id=p_organisation_id and x.checked_out_at is null),
 'openExamSessions',khpos_private.term_blocking_exam_count(p_organisation_id,t.id),
 'historicalInvigilation',coalesce((select jsonb_agg(jsonb_build_object('dutyId',h.duty_id,'title',h.title,'examDay',h.exam_day,'reviewedAt',h.reviewed_at,'reviewNote',h.review_note) order by h.exam_day,h.duty_id) from khpos_private.term_historical_invigilation(p_organisation_id,t.id) h),'[]'::jsonb),
 'cycleCount',(select count(*) from public.khpos_ops_assessment_cycles c where c.term_id=t.id),
 'openCycles',(select count(*) from public.khpos_ops_assessment_cycles c where c.term_id=t.id and c.status not in ('closed','cancelled')),
 'highIntegrity',(select count(*) from public.khpos_ops_academic_integrity_cases c where c.term_id=t.id and c.severity in ('high','critical') and c.status<>'closed'),
 'openCorrections',(select count(*) from public.khpos_ops_result_corrections c where c.term_id=t.id and c.status not in ('verified','rejected','cancelled')),
 'openDebt',(select count(*) from public.khpos_ops_academic_debt d join public.khpos_ops_academic_delivery_streams s on s.id=d.stream_id where s.term_id=t.id and d.status<>'closed'),
 'unlinkedPriorityDebt',(select count(*) from public.khpos_ops_academic_debt d join public.khpos_ops_academic_delivery_streams s on s.id=d.stream_id where s.term_id=t.id and d.status<>'closed' and d.severity='P2' and d.linked_issue_id is null),
 'openSupport',(select count(*) from public.khpos_ops_learner_support_cases c where c.term_id=t.id and c.status<>'closed')
 )), '[]'::jsonb)
 from public.khpos_ops_academic_terms t
 where t.organisation_id=p_organisation_id and t.archived_at is null and t.removed_at is null
 and khpos_private.term_scope_allowed(p_actor_user_id,p_organisation_id,t.campus_id,array['ACADEMIC_INSPECTOR','SCHOOL_GUARDIAN'],false,true)
$$;
revoke all on function public.khpos_ops_term_closeout_status_server(uuid,uuid) from public,anon,authenticated;
grant execute on function public.khpos_ops_term_closeout_status_server(uuid,uuid) to service_role;

-- Existing historical periods can still be reconciled; a real period not yet recorded
-- may be entered against an operationally ended term, only inside that term's dates.
do $migration$
declare source text; changed text;
begin
 source:=pg_get_functiondef('public.khpos_ops_create_assessment_cycle_server(uuid,uuid,uuid,uuid,text,text,text,date,date,date,text,text)'::regprocedure);
 changed:=replace(source,$old$and status in ('draft','active');$old$,$new$and (status in ('draft','active') or (status='closed' and operational_end_at is not null));$new$);
 changed:=replace(changed,$old$  if p_cycle_type not in ($old$,$new$  v_term:=khpos_private.term_scope_record(p_actor_user_id,p_organisation_id,p_term_id,array['SCHOOL_GUARDIAN','ACADEMIC_INSPECTOR'],false);
  if v_term.status not in ('draft','active') and not (v_term.status='closed' and v_term.operational_end_at is not null) then raise exception 'Assessment period requires an active, draft or operationally ended term.'; end if;
  perform khpos_private.term_require_scope(p_actor_user_id,p_organisation_id,p_campus_id,array['SCHOOL_GUARDIAN','ACADEMIC_INSPECTOR'],false,true);
  if v_term.status='closed' and (p_starts_on<v_term.start_date or p_ends_on>v_term.end_date) then
    raise exception 'A historical assessment period must fit within the ended term dates.';
  end if;
  if p_cycle_type not in ($new$);
 if source=changed or strpos(changed,'operational_end_at')=0 or strpos(changed,'term_scope_record')=0 then raise exception 'Assessment period function anchor changed'; end if;
 execute changed;
 -- Close-cycle/cancel actions are now directly accessible from the close-term
 -- screen; apply the same exact appointment/campus gate server-side.
 source:=pg_get_functiondef('public.khpos_ops_assessment_cycle_action_server(uuid,uuid,uuid,text,text)'::regprocedure);
 changed:=replace(source,$old$  if p_action='approve_plan' then$old$,$new$  perform khpos_private.term_scope_record(p_actor_user_id,p_organisation_id,v_cycle.term_id,array['SCHOOL_GUARDIAN','ACADEMIC_INSPECTOR'],false);
  perform khpos_private.term_require_scope(p_actor_user_id,p_organisation_id,v_cycle.campus_id,array['SCHOOL_GUARDIAN','ACADEMIC_INSPECTOR'],false,true);
  if p_action='approve_plan' then$new$);
 if source=changed then raise exception 'Assessment action scope anchor changed'; end if;
 execute changed;
 -- Existing package evidence can be registered against closed teaching streams
 -- for a genuine recorded historical assessment, not a cancelled/ordinary closed term.
 source:=pg_get_functiondef('public.khpos_ops_create_assessment_package_server(uuid,uuid,uuid,uuid,text,text,text,boolean)'::regprocedure);
 changed:=replace(source,$old$and status in ('approved','active');$old$,$new$and (status in ('approved','active') or (status='closed' and exists(select 1 from public.khpos_ops_academic_terms t where t.id=v_cycle.term_id and t.status='closed' and t.operational_end_at is not null)));$new$);
 if source=changed then raise exception 'Assessment package history anchor changed'; end if;
 source:=changed;
 changed:=replace(source,$old$  if p_assessment_source not in ($old$,$new$  if v_stream.status='closed' then
    perform khpos_private.term_scope_record(p_actor_user_id,p_organisation_id,v_cycle.term_id,array['SCHOOL_GUARDIAN','ACADEMIC_INSPECTOR'],false);
    perform khpos_private.term_require_scope(p_actor_user_id,p_organisation_id,v_stream.campus_id,array['SCHOOL_GUARDIAN','ACADEMIC_INSPECTOR'],false,true);
  end if;
  if p_assessment_source not in ($new$);
 if source=changed then raise exception 'Historical package scope anchor changed'; end if;
 execute changed;
end $migration$;
