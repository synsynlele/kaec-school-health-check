alter table public.khpos_assessment_slots
  add column if not exists department text check (department is null or length(btrim(department)) between 1 and 80);

do $migration$
declare
  single_source text := pg_get_functiondef('public.khpos_assessment_timetable_server(uuid,uuid,text,jsonb)'::regprocedure);
  batch_source text := pg_get_functiondef('public.khpos_assessment_timetable_add_batch_server(uuid,uuid,jsonb)'::regprocedure);
  edit_anchor text := $edit$kind=p_input->>'kind',title=btrim(p_input->>'title'),$edit$;
  insert_anchor text := 'khpos_assessment_slots(organisation_id,stream_id,teacher_user_id,kind,title,starts_at,ends_at)';
  value_anchor text := $value$(p_input->>'startsAt')::timestamptz,(p_input->>'endsAt')::timestamptz);$value$;
  list_anchor text := 'as can_edit, s.class_label,s.subject_label,';
  batch_anchor text := $batch$'title',paper->>'title'$batch$;
begin
  if strpos(single_source,'a.department, s.campus_id') > 0 then return; end if;
  if strpos(single_source,edit_anchor) = 0 or strpos(single_source,insert_anchor) = 0
    or strpos(single_source,value_anchor) = 0 or strpos(single_source,list_anchor) = 0
    or strpos(batch_source,batch_anchor) = 0 then
    raise exception 'Assessment timetable SQL has changed';
  end if;
  single_source := replace(single_source, edit_anchor, edit_anchor ||
    $sql$ department=case when p_input ? 'department' then nullif(btrim(p_input->>'department'),'') when stream.id=slot.stream_id then slot.department end,$sql$);
  single_source := replace(single_source, insert_anchor,
    'khpos_assessment_slots(organisation_id,stream_id,teacher_user_id,kind,title,starts_at,ends_at,department)');
  single_source := replace(single_source, value_anchor,
    $sql$(p_input->>'startsAt')::timestamptz,(p_input->>'endsAt')::timestamptz,nullif(btrim(p_input->>'department'),''));$sql$);
  single_source := replace(single_source, list_anchor, list_anchor || ' a.department, s.campus_id,');
  batch_source := replace(batch_source, batch_anchor, batch_anchor || $sql$,'department',paper->>'department'$sql$);
  execute single_source;
  execute batch_source;
end;
$migration$;
