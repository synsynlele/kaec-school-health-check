-- Match the minute-based attendance history rule in live status and sign-in feedback.
do $migration$
declare
  source text := pg_get_functiondef('public.khpos_teacher_attendance_server(uuid,uuid,text,jsonb)'::regprocedure);
begin
  if strpos(source, 'date_trunc(''minute'',presence.checked_in_at)>cutoff.due and expected.on_campus') > 0 then
    return;
  end if;
  if strpos(source, 'presence.checked_in_at>cutoff.due and expected.on_campus') = 0
    or strpos(source, 'presence.checked_in_at > cutoff.due') = 0 then
    raise exception 'Live teacher attendance cutoff expressions have changed';
  end if;
  source := replace(source, 'presence.checked_in_at>cutoff.due and expected.on_campus',
    'date_trunc(''minute'',presence.checked_in_at)>cutoff.due and expected.on_campus');
  source := replace(source, 'presence.checked_in_at > cutoff.due',
    'date_trunc(''minute'',presence.checked_in_at)>cutoff.due and expected.on_campus');
  execute source;
end;
$migration$;
