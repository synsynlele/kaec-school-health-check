-- A school can plan three terms in one atomic action and carry unchanged
-- academic operations into the first term of the next consecutive session.
-- No learner is promoted, no term activated/closed, no finance or results copied.
create function khpos_private.session_start_year(p_label text)
returns int language sql immutable set search_path='' as $$
 select case when p_label ~ '^[0-9]{4}/[0-9]{4}$' then
  case when right(p_label,4)::int=left(p_label,4)::int+1 and left(p_label,4)::int between 2000 and 9998
       then left(p_label,4)::int else null end else null end
$$;
revoke all on function khpos_private.session_start_year(text) from public,anon,authenticated,service_role;

create function public.khpos_prepare_academic_session_server(p_actor uuid,p_school uuid,p_campus uuid,p_session text,p_dates jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare yr int:=khpos_private.session_start_year(p_session); i int; starts date[]; ends date[]; names text[]:=array['First Term','Second Term','Third Term']; codes text[]:=array['TERM-1','TERM-2','TERM-3']; ids uuid[]:=array[]::uuid[]; existing public.khpos_ops_academic_terms; n int; created int:=0;
begin
 if p_campus is null then raise exception 'Choose one campus.' using errcode='22023';end if;
 perform pg_advisory_xact_lock(hashtextextended('academic-term:'||p_school::text,0));
 perform khpos_private.term_require_scope(p_actor,p_school,p_campus,array['SCHOOL_CUSTODIAN','SCHOOL_GUARDIAN','ACADEMIC_INSPECTOR'],true,false);
 if not khpos_private.ops_academic_can_plan(p_actor,p_school) then raise exception 'Academic planning authority required.' using errcode='42501'; end if;
 if yr is null or jsonb_typeof(p_dates) is distinct from 'array' or jsonb_array_length(p_dates)<>3 then raise exception 'Enter a session as YYYY/YYYY and all three term dates.' using errcode='22023';end if;
 for i in 0..2 loop
  if jsonb_typeof(p_dates->i) is distinct from 'object' or not coalesce(p_dates->i->>'start' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$',false) or not coalesce(p_dates->i->>'end' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$',false) then raise exception 'Enter complete term dates.' using errcode='22023';end if;
  begin
   starts:=array_append(starts,(p_dates->i->>'start')::date);ends:=array_append(ends,(p_dates->i->>'end')::date);
  exception when datetime_field_overflow or invalid_datetime_format then raise exception 'Enter valid calendar dates.' using errcode='22023';end;
 end loop;
 if extract(year from starts[1])<>yr or extract(year from ends[3])<>yr+1 or starts[1]>ends[1] or starts[2]>ends[2] or starts[3]>ends[3] or ends[1]>=starts[2] or ends[2]>=starts[3] then
  raise exception 'Use chronological, non-overlapping term dates within the chosen session.' using errcode='22023';
 end if;
 -- Replay only exact existing terms. If any term is changed, do not alter it.
 for i in 1..3 loop
  select count(*) into n from public.khpos_ops_academic_terms t where t.organisation_id=p_school and t.campus_id=p_campus and t.session_label=p_session
    and lower(btrim(t.term_name))=lower(names[i]) and t.status<>'cancelled';
  if n>1 then raise exception 'Multiple terms already have this name; review the existing session.' using errcode='22023'; end if;
  select * into existing from public.khpos_ops_academic_terms t where t.organisation_id=p_school and t.campus_id=p_campus and t.session_label=p_session and lower(btrim(t.term_name))=lower(names[i]) and t.status<>'cancelled';
  if n=1 and (existing.status not in ('draft','active','closed') or (existing.start_date,existing.end_date) is distinct from (starts[i],ends[i])) then raise exception 'Existing term dates differ. Review that term instead of overwriting it.' using errcode='22023';end if;
  if n=0 and starts[i]<=(now() at time zone 'Africa/Lagos')::date then raise exception 'Session preparation can only create future terms.' using errcode='22023';end if;
  if exists(select 1 from public.khpos_ops_academic_terms t where t.organisation_id=p_school and (t.campus_id=p_campus or t.campus_id is null)
    and t.status<>'cancelled' and t.id is distinct from existing.id and t.start_date<=ends[i] and t.end_date>=starts[i]) then raise exception 'These dates overlap another term. Review the existing calendar first.' using errcode='22023';end if;
  if n=0 and exists(select 1 from public.khpos_ops_academic_terms t where t.organisation_id=p_school and t.campus_id=p_campus and lower(t.session_label)=lower(p_session) and lower(t.term_code)=lower(codes[i])) then raise exception 'A saved term code needs review; no records changed.' using errcode='22023';end if;
  ids:=array_append(ids,existing.id);
 end loop;
 for i in 1..3 loop
  if ids[i] is null then
   ids[i]:=public.khpos_ops_create_academic_term_server(p_actor,p_school,p_campus,p_session,codes[i],names[i],starts[i],ends[i]);created:=created+1;
  end if;
 end loop;
 return jsonb_build_object('session',p_session,'termIds',to_jsonb(ids),'created',created,'existing',3-created);
end $$;
revoke all on function public.khpos_prepare_academic_session_server(uuid,uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.khpos_prepare_academic_session_server(uuid,uuid,uuid,text,jsonb) to service_role;

-- Widen only the reviewed complete timetable workflow, not legacy batch
-- operations. A session crossover is explicitly consecutive and respects all
-- current role, campus, date and teacher appointment checks in the preview.
create function khpos_private.complete_session_timetable_scope(p_actor uuid,p_school uuid,p_campus uuid,p_source uuid,p_target uuid)
returns void language plpgsql stable set search_path='' as $$
declare s public.khpos_ops_academic_terms;t public.khpos_ops_academic_terms;
begin
 select * into s from public.khpos_ops_academic_terms where id=p_source and organisation_id=p_school;
 select * into t from public.khpos_ops_academic_terms where id=p_target and organisation_id=p_school;
 if s.session_label=t.session_label then
  perform khpos_private.timetable_rollover_scope(p_actor,p_school,p_campus,p_source,p_target);return;
 end if;
 if p_campus is null then raise exception 'Choose one campus.' using errcode='22023';end if;
 perform khpos_private.term_require_scope(p_actor,p_school,p_campus,array['SCHOOL_GUARDIAN','ACADEMIC_INSPECTOR'],false,false);
 if not coalesce((select enabled from public.khpos_ops_teaching_pilot_settings where organisation_id=p_school),false) then raise exception 'School Attendance pilot is disabled.' using errcode='42501';end if;
 if s.id is null or t.id is null or s.id=t.id or (s.campus_id is not null and s.campus_id<>p_campus) or t.campus_id is distinct from p_campus
   or s.status not in ('active','closed') or t.status not in ('draft','active') or s.end_date>=t.start_date
   or khpos_private.session_start_year(t.session_label) is distinct from khpos_private.session_start_year(s.session_label)+1
   or khpos_private.session_start_year(t.session_label) is null
   or lower(btrim(t.term_name))<>'first term'
   or lower(btrim(s.term_name))<>'third term'
   or exists(select 1 from public.khpos_ops_academic_terms a where a.organisation_id=p_school and (a.campus_id=p_campus or a.campus_id is null)
    and a.session_label=s.session_label and a.status<>'cancelled' and a.id<>s.id and a.end_date>=s.end_date)
   or exists(select 1 from public.khpos_ops_academic_terms a where a.organisation_id=p_school and (a.campus_id=p_campus or a.campus_id is null)
    and a.session_label=t.session_label and a.status<>'cancelled' and a.id<>t.id and a.start_date<=t.start_date)
 then raise exception 'For a new session, choose the last Third Term and the next session First Term in the same campus.' using errcode='22023';end if;
end $$;
revoke all on function khpos_private.complete_session_timetable_scope(uuid,uuid,uuid,uuid,uuid) from public,anon,authenticated,service_role;
do $migration$
declare signature regprocedure; src text; revised text;
begin
 foreach signature in array array['public.khpos_complete_term_timetable_preview(uuid,uuid,uuid,uuid,uuid)'::regprocedure,'public.khpos_complete_term_timetable_apply(uuid,uuid,uuid,uuid,uuid,uuid,text)'::regprocedure] loop
  src:=pg_get_functiondef(signature);
  revised:=replace(src,'perform khpos_private.timetable_rollover_scope(p_actor,p_school,p_campus,p_source,p_target);','perform khpos_private.complete_session_timetable_scope(p_actor,p_school,p_campus,p_source,p_target);');
  if revised=src then raise exception 'Complete timetable session scope hook changed';end if;
  execute revised;
 end loop;
end $migration$;
