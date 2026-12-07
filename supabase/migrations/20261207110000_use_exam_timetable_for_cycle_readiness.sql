-- Existing scheduled papers can establish internal exam readiness.
create or replace function khpos_private.assessment_cycle_exam_count(
  p_school uuid, p_term uuid, p_campus uuid, p_start date, p_end date
) returns integer language sql stable set search_path = '' as $$
  select count(*)::integer
  from public.khpos_assessment_slots paper
  join public.khpos_ops_academic_delivery_streams stream
    on stream.id = paper.stream_id and stream.organisation_id = paper.organisation_id
  where paper.organisation_id = p_school and stream.term_id = p_term
    and (p_campus is null or stream.campus_id = p_campus)
    and paper.kind = 'exam' and paper.cancelled_at is null
    and paper.starts_at >= (p_start::timestamp at time zone 'Africa/Lagos')
    and paper.starts_at < ((p_end + 1)::timestamp at time zone 'Africa/Lagos');
$$;
revoke all on function khpos_private.assessment_cycle_exam_count(uuid,uuid,uuid,date,date)
  from public,anon,authenticated,service_role;

do $migration$
declare
  action_sql text := pg_get_functiondef('public.khpos_ops_assessment_cycle_action_server(uuid,uuid,uuid,text,text)'::regprocedure);
  workspace_sql text := pg_get_functiondef('public.khpos_ops_get_academic_assurance_server(uuid,uuid)'::regprocedure);
  begin_gate text := $anchor$    if not exists(
      select 1
      from public.khpos_ops_exam_readiness_items ri
      where ri.cycle_id=v_cycle.id
        and ri.mandatory
    ) then$anchor$;
  mandatory_gate text := $anchor$        and ri.status not in ('verified','exception_accepted')
    ) then
      raise exception 'Resolve every mandatory examination-readiness control before marking the cycle ready.';$anchor$;
  workspace_anchor text := $anchor$'startsOn',c.starts_on,'endsOn',c.ends_on,$anchor$;
  close_gate text := $anchor$        and ri.status not in ('verified','exception_accepted')
    ) then
      raise exception 'Assessment cycle cannot close with unresolved mandatory readiness controls.';$anchor$;
  package_gate text := $anchor$if v_cycle.cycle_type<>'external_exam'
       and$anchor$;
begin
  if strpos(action_sql,'v_has_exam_timetable') > 0 and strpos(workspace_sql,'examTimetableCount') > 0 then return; end if;
  if strpos(action_sql,begin_gate)=0 or strpos(action_sql,mandatory_gate)=0
     or strpos(action_sql,close_gate)=0 or strpos(action_sql,package_gate)=0 or strpos(action_sql,'  v_to text;')=0
     or strpos(workspace_sql,workspace_anchor)=0 then
    raise exception 'Assessment-cycle readiness SQL has changed';
  end if;

  action_sql := replace(action_sql,'  v_to text;', '  v_to text;' || E'\n  v_has_exam_timetable boolean;');
  action_sql := replace(action_sql, begin_gate, $sql$    v_has_exam_timetable := v_cycle.cycle_type <> 'external_exam'
      and khpos_private.assessment_cycle_exam_count(
        p_organisation_id, v_cycle.term_id, v_cycle.campus_id, v_cycle.starts_on, v_cycle.ends_on
      ) > 0;

$sql$ || replace(begin_gate,'if not exists','if not v_has_exam_timetable and not exists'));
  action_sql := replace(action_sql,mandatory_gate,
    $sql$        and (not v_has_exam_timetable or ri.category <> 'timetable')
$sql$ || mandatory_gate);
  action_sql := replace(action_sql,close_gate, $sql$        and ri.status not in ('verified','exception_accepted')
        and not (ri.category = 'timetable' and v_cycle.cycle_type <> 'external_exam'
          and khpos_private.assessment_cycle_exam_count(
            p_organisation_id, v_cycle.term_id, v_cycle.campus_id, v_cycle.starts_on, v_cycle.ends_on
          ) > 0)
    ) then
      raise exception 'Assessment cycle cannot close with unresolved mandatory readiness controls.';$sql$);
  action_sql := replace(action_sql,
    'Approve at least one moderated assessment package before marking an internal cycle ready.',
    'Schedule an exam paper within this cycle or approve an assessment package before confirming readiness.');
  action_sql := replace(action_sql,package_gate,
    $sql$if v_cycle.cycle_type<>'external_exam' and not v_has_exam_timetable
       and$sql$);
  workspace_sql := replace(workspace_sql,workspace_anchor,workspace_anchor || $sql$
      'examTimetableCount',case when c.cycle_type <> 'external_exam' and v_can_manage then
        khpos_private.assessment_cycle_exam_count(c.organisation_id,c.term_id,c.campus_id,c.starts_on,c.ends_on)
      else 0 end,$sql$);
  execute action_sql;
  execute workspace_sql;
end;
$migration$;
