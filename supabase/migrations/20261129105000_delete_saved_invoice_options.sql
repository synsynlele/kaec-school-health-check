alter table public.khpos_finance_schedules add column retired_at timestamptz;

do $migration$
declare
  original text;
  updated text;
begin
  original := pg_get_functiondef('public.khpos_finance_ledger_server(uuid,uuid,uuid,text,jsonb)'::regprocedure);
  updated := replace(original,
    'where s.period_id=p.id order by s.class_id,s.label,s.fee_category,s.version desc offset page_offset limit 51',
    'where s.period_id=p.id and s.retired_at is null order by s.class_id,s.label,s.fee_category,s.version desc offset page_offset limit 51');
  if updated=original then raise exception 'Saved options listing hook missing'; end if;
  original := updated;
  updated := replace(original,$old$    when 'saveSchedule','billSchedule','billLearner' then$old$,$new$    when 'deleteSchedule' then
      declare
        option_row public.khpos_finance_schedules;
      begin
        select s.* into option_row from public.khpos_finance_schedules s
          where s.id=(p_input->>'schedule')::uuid and s.period_id=p.id
            and s.school_id=p_school and s.campus_id=p_campus and s.retired_at is null;
        if not found or exists(select 1 from public.khpos_finance_schedules newer
          where newer.period_id=p.id and newer.class_id=option_row.class_id and newer.label=option_row.label
            and newer.fee_category=option_row.fee_category and newer.version>option_row.version) then
          raise exception 'Refresh and select the current invoice option.' using errcode='22023';
        end if;
        update public.khpos_finance_schedules s set retired_at=now()
          where s.period_id=p.id and s.class_id=option_row.class_id and s.label=option_row.label
            and s.fee_category=option_row.fee_category and s.retired_at is null;
        found_id := option_row.id;
        audit_desc := coalesce(option_row.display_label,option_row.label);
      end;
    when 'saveSchedule','billSchedule','billLearner' then$new$);
  if updated=original then raise exception 'Saved option deletion hook missing'; end if;
  execute updated;

  original := pg_get_functiondef('khpos_private.finance_billing(uuid,uuid,uuid,public.khpos_finance_periods,jsonb,text)'::regprocedure);
  updated := replace(original,$old$and s.period_id=period.id;
    if not found then raise exception 'Choose a fee schedule from this period.'$old$,
    $new$and s.period_id=period.id and s.retired_at is null;
    if not found then raise exception 'Choose an available invoice option from this period.'$new$);
  if updated=original then raise exception 'Retired option billing guard missing'; end if;
  original := updated;
  updated := replace(original,$old$  if action='saveSchedule' then$old$,$new$  if action='saveSchedule' then
    if item ? 'editingSchedule' and not exists (
      select 1 from public.khpos_finance_schedules s
      where s.id=(item->>'editingSchedule')::uuid and s.period_id=period.id and s.retired_at is null
        and s.class_id=(item->>'class')::uuid and s.label=billing.label and s.fee_category=billing.fee_category
        and not exists(select 1 from public.khpos_finance_schedules newer
          where newer.period_id=s.period_id and newer.class_id=s.class_id and newer.label=s.label
            and newer.fee_category=s.fee_category and newer.version>s.version)
    ) then
      raise exception 'This invoice option changed. Refresh before editing it.' using errcode='22023';
    end if;$new$);
  if updated=original then raise exception 'Retired option edit guard missing'; end if;
  execute updated;
end
$migration$;
