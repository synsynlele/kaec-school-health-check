alter table public.khpos_finance_schedules
  add column display_label text check (display_label is null or length(btrim(display_label)) between 1 and 140);

do $migration$
declare
  original text := pg_get_functiondef('khpos_private.finance_billing(uuid,uuid,uuid,public.khpos_finance_periods,jsonb,text)'::regprocedure);
  updated text;
begin
  updated := replace(original,
    $old$    returning * into schedule;
    return jsonb_build_object('id',schedule.id,'version',schedule.version);$old$,
    $new$    returning * into schedule;
    if item ? 'displayLabel' then
      if coalesce(length(btrim(item->>'displayLabel')),0) not between 1 and 140 then
        raise exception 'Enter an invoice name of up to 140 characters.' using errcode='22023';
      end if;
      update public.khpos_finance_schedules s set display_label=btrim(item->>'displayLabel') where s.id=schedule.id;
    end if;
    return jsonb_build_object('id',schedule.id,'version',schedule.version);$new$);
  if updated=original then raise exception 'Invoice option naming hook missing'; end if;
  original := updated;
  updated := replace(original,'    label := schedule.label;','    label := coalesce(schedule.display_label,schedule.label);');
  if updated=original then raise exception 'Invoice name issuance hook missing'; end if;
  execute updated;
end
$migration$;
