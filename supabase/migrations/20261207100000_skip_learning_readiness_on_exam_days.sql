-- Exam periods and active exam papers pause regular daily teacher readiness.
create or replace function khpos_private.learning_readiness_exam_day(
  p_school uuid, p_campus uuid, p_day date
) returns boolean language sql stable set search_path = '' as $$
  select exists (
    select 1 from public.khpos_school_plan_entries e
    where e.organisation_id = p_school and e.kind = 'exam_period' and e.published
      and e.archived_at is null and e.deleted_at is null
      and (e.campus_id is null or e.campus_id = p_campus)
      and p_day between e.start_day and e.end_day
  ) or exists (
    select 1 from public.khpos_assessment_slots paper
    join public.khpos_ops_academic_delivery_streams stream
      on stream.id = paper.stream_id and stream.organisation_id = paper.organisation_id
    where paper.organisation_id = p_school and stream.campus_id = p_campus
      and paper.kind = 'exam' and paper.cancelled_at is null
      and paper.starts_at >= (p_day::timestamp at time zone 'Africa/Lagos')
      and paper.starts_at < ((p_day + 1)::timestamp at time zone 'Africa/Lagos')
  );
$$;
revoke all on function khpos_private.learning_readiness_exam_day(uuid,uuid,date)
from public,anon,authenticated;

do $migration$
declare
  source text := pg_get_functiondef('public.khpos_ops_materialize_due_work_server(uuid,uuid)'::regprocedure);
  old_guard text := $old$if r.code = 'RCR-ACD-004-TEACHER' and not exists ($old$;
  anchor text := $anchor$and period.weekday = extract(isodow from v_occurrence_date)::integer$anchor$;
begin
  if strpos(source, 'khpos_private.learning_readiness_exam_day(') > 0 then return; end if;
  if strpos(source, old_guard) = 0 or strpos(source, anchor) = 0 then
    raise exception 'Daily Learning Readiness scheduling guard has changed';
  end if;
  execute replace(source, anchor, anchor || $exam$
          and not khpos_private.learning_readiness_exam_day(
            p_organisation_id, stream.campus_id, v_occurrence_date
          )$exam$);
end;
$migration$;
