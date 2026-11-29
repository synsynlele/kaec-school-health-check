do $migration$
declare
  original text := pg_get_functiondef('public.khpos_finance_ledger_server(uuid,uuid,uuid,text,jsonb)'::regprocedure);
  updated text;
begin
  updated := replace(original,$old$            khpos_private.finance_invoice_balance(i.id) as balance
          from public.khpos_finance_invoices i where i.school_id=p_school and i.campus_id=p_campus$old$,$new$            khpos_private.finance_invoice_balance(i.id) as balance,
            coalesce(s.class_label,a.class_label) as class_label,
            case when s.id is null then a.section_label else s.arm end as arm
          from public.khpos_finance_invoices i
          left join public.khpos_finance_schedules s on s.id=i.schedule_id and s.school_id=i.school_id
          left join public.khpos_ops_learner_anchors a on a.id=i.learner_id and a.organisation_id=i.school_id
          where i.school_id=p_school and i.campus_id=p_campus$new$);
  if updated=original then raise exception 'Invoice class projection hook missing'; end if;
  original := updated;
  updated := regexp_replace(original,'order by i.number desc offset page_offset limit 51',
    $new$order by case when p_input->>'groupByClass'='true' then coalesce(s.class_label,a.class_label) end,
          case when p_input->>'groupByClass'='true' then case when s.id is null then a.section_label else s.arm end end,
          i.number desc offset page_offset limit 51$new$);
  if updated=original then raise exception 'Invoice class sorting hook missing'; end if;
  execute updated;
end
$migration$;
